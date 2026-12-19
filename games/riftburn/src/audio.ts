// arcs.mp3: offset and length in seconds, gain, minimum retrigger interval,
// pitch variation and number of takes. Consecutive takes have 70 ms guards.
const clips = {
	select:  [ 0.08, 0.21, 0.34, 0.045, 0.01, 1],
	accept:  [ 0.36, 0.58, 0.49, 0.075, 0,    1],
	back:    [ 1.01, 0.42, 0.39, 0.075, 0,    1],
	jump:    [ 1.50, 0.36, 0.34, 0.064, 0.08, 1],
	dash:    [ 1.93, 0.61, 0.53, 0.12,  0.05, 1],
	fly:     [ 2.61, 0.71, 0.44, 0.15,  0.03, 1],
	swing:   [ 3.39, 0.29, 0.37, 0.095, 0.08, 3],
	hit:     [ 4.47, 0.35, 0.61, 0.074, 0.08, 3],
	heavy:   [ 5.73, 0.89, 0.84, 0.17,  0.06, 1],
	shot:    [ 6.69, 0.29, 0.20, 0.13,  0.11, 3],
	beam:    [ 7.77, 0.86, 0.59, 0.24,  0.04, 1],
	burst:   [ 8.70, 0.89, 0.63, 0.23,  0.04, 1],
	shield:  [ 9.66, 0.98, 0.41, 0.22,  0.02, 1],
	burn:    [10.71, 1.25, 0.71, 0.46,  0.03, 1],
	hurt:    [12.03, 0.63, 0.70, 0.22,  0.05, 1],
	deplete: [12.73, 0.89, 0.81, 0.33,  0.02, 1],
	crash:   [13.69, 0.99, 0.85, 0.31,  0.04, 1],
	pickup:  [14.75, 0.29, 0.24, 0.068, 0,    1],
	level:   [15.11, 1.24, 0.61, 0.4,   0,    1],
	kill:    [16.42, 0.45, 0.30, 0.092, 0.11, 2],
	warning: [17.46, 0.59, 0.53, 0.4,   0,    1],
	enemy:   [18.12, 0.43, 0.26, 0.14,  0.06, 2],
	clash:   [19.12, 1.11, 0.68, 0.42,  0.04, 1],
	break:   [20.30, 1.47, 0.86, 0.5,   0.03, 1],
	boss:    [21.84, 1.87, 0.61, 0.85,  0.02, 1],
	wave:    [23.78, 1.21, 0.51, 0.57,  0,    1],
} as const;
export type Cue = keyof typeof clips;
type Scene = 'title' | 'fight' | 'boss' | 'pause' | 'clear' | 'defeat';

// Offset of each 2.5 s loop, base pitch and depth of the power modulation.
const layers = {
	charge: [25.14, 0.67, 0.82],
	beam:   [27.87, 0.89, 0.31],
	shield: [30.60, 0.95, 0.08],
	burn:   [33.33, 0.84, 0.34],
} as const;
type Mode = keyof typeof layers | 'none';
const notes = [0, 3, 7, 10, 12, 10, 7, 3];

const unit = function(value: number) { return Math.min(1, Math.max(0, value)); };

const load = async function(ctx: AudioContext, file: string, signal: AbortSignal) {
	try {
		const response = await fetch(`./audio/${file}.mp3`, { signal });
		if (response.ok && !signal.aborted) return await ctx.decodeAudioData(await response.arrayBuffer());
	} catch {
		// A cancelled request or unavailable track must leave the other sounds playable.
	}
	return undefined;
};

const mixer = function(ctx: AudioContext, scoreLevel: number, effectsLevel: number) {
	const output = ctx.createDynamicsCompressor();
	output.threshold.value = -6;
	output.knee.value = 4;
	output.ratio.value = 14;
	output.attack.value = 0.002;
	output.release.value = 0.14;
	output.connect(ctx.destination);
	const gain = function(parent: AudioNode, level = 1) {
		const volume = ctx.createGain();
		volume.gain.value = level;
		volume.connect(parent);
		return volume;
	};
	const effects = gain(output, effectsLevel);
	const action = gain(effects);
	const music = gain(output, scoreLevel);
	const duck = gain(music);
	const curtain = gain(duck);
	const filter = ctx.createBiquadFilter();
	filter.frequency.value = 20000;
	filter.Q.value = -3;
	filter.connect(curtain);

	const loop = function(buffer: AudioBuffer, bus: AudioNode, offset = 0, end = buffer.duration) {
		const source = ctx.createBufferSource();
		const volume = gain(bus, 0);
		source.buffer = buffer;
		source.loop = true;
		source.loopStart = offset;
		source.loopEnd = end;
		source.connect(volume);
		source.start(0, offset);
		const fade = function(time: number) {
			volume.gain.setTargetAtTime(0, ctx.currentTime, time);
			source.stop(ctx.currentTime + time * 6);
		};
		return { source, volume, fade };
	};

	let track = '';
	let request: AbortController | undefined;
	let song: ReturnType<typeof loop> | undefined;
	const change = async function(file: string) {
		if (track === file) return;
		track = file;
		request?.abort();
		song?.fade(0.086);
		song = undefined;
		request = new AbortController();
		const { signal } = request;
		const buffer = await load(ctx, file, signal);
		if (!buffer || signal.aborted) return;
		song = loop(buffer, filter);
		song.volume.gain.setTargetAtTime(0.68, ctx.currentTime, 0.028);
	};

	const lifetime = new AbortController();
	const played = new Map<Cue, { time: number; index: number }>();
	let bank: AudioBuffer | undefined;
	let pending: { cue: Cue; until: number } | undefined;
	const play = function(cue: Cue) {
		if (document.hidden || (ctx.state !== 'running' && !navigator.userActivation?.isActive)) return;
		if (!bank) {
			pending = { cue, until: performance.now() + 350 };
			return;
		}
		const now = ctx.currentTime;
		const [offset, duration, level, interval, spread, takes] = clips[cue];
		const last = played.get(cue);
		const elapsed = now - (last?.time ?? -10);
		if (elapsed < interval) return;
		const index = cue === 'pickup' && elapsed > 0.91 ? 0 : (last?.index ?? -1) + 1;
		played.set(cue, { time: now, index });
		const transpose = cue === 'pickup' ? notes[index % notes.length] ?? 0 : 0;
		const rate = 2 ** (transpose / 12) * (1 + spread * (2 * Math.random() - 1));
		const menu = cue === 'select' || cue === 'accept' || cue === 'back' || cue === 'level';
		const source = ctx.createBufferSource();
		source.buffer = bank;
		source.playbackRate.value = rate;
		source.connect(gain(menu ? effects : action, level));
		source.start(now, offset + index % takes * (duration + 0.07), duration);
		if (cue === 'break' || cue === 'heavy' || cue === 'deplete' || cue === 'crash' || cue === 'boss' || cue === 'burn') {
			duck.gain.cancelScheduledValues(now);
			duck.gain.setTargetAtTime(cue === 'heavy' ? 0.74 : 0.48, now, 0.014);
			duck.gain.setTargetAtTime(1, now + duration * 0.24, 0.12);
		}
	};
	void load(ctx, 'arcs', lifetime.signal).then(function(buffer) {
		if (!buffer || lifetime.signal.aborted) return;
		bank = buffer;
		if (pending && pending.until > performance.now()) play(pending.cue);
		pending = undefined;
	});

	let tone: ReturnType<typeof loop> | undefined;
	let mode: Mode = 'none';
	let power = 0;
	const sustain = function(next: Mode, intensity: number) {
		if (!bank) return;
		const amount = unit(intensity);
		if (next === mode && Math.abs(amount - power) < 0.01) return;
		if (next !== mode) {
			tone?.fade(0.023);
			tone = undefined;
			mode = next;
		}
		power = amount;
		if (next === 'none') return;
		const [offset, base, depth] = layers[next];
		tone ??= loop(bank, action, offset, offset + 2.5);
		tone.volume.gain.setTargetAtTime(0.15 + power * 0.19, ctx.currentTime, 0.038);
		tone.source.playbackRate.setTargetAtTime(base + depth * power, ctx.currentTime, 0.053);
	};

	return {
		play, sustain,
		mix(score: number, sfx: number) {
			music.gain.setTargetAtTime(score, ctx.currentTime, 0.018);
			effects.gain.setTargetAtTime(sfx, ctx.currentTime, 0.018);
		},
		scene(file: string, paused: boolean) {
			void change(file);
			// Keep the same playhead under the pause and upgrade menus.
			filter.frequency.setTargetAtTime(paused ? 940 : 20000, ctx.currentTime, 0.047);
			curtain.gain.setTargetAtTime(paused ? 0.34 : 1, ctx.currentTime, 0.036);
			action.gain.setTargetAtTime(paused ? 0 : 1, ctx.currentTime, 0.018);
			sustain('none', 0);
		},
		dispose() {
			request?.abort();
			lifetime.abort();
			output.disconnect();
		},
	};
};

export const createAudio = function() {
	let ctx: AudioContext | undefined;
	let audio: ReturnType<typeof mixer> | undefined;
	let track = 'title';
	let paused = false;
	let music = 0.8;
	let effects = 0.8;
	let disposed = false;
	let resuming = false;

	const unlock = function() {
		if (disposed || document.hidden || typeof AudioContext !== 'function') return;
		try {
			ctx ??= new AudioContext({ latencyHint: 'interactive' });
			// A gamepad can expose the controls before the browser allows sound.
			if (ctx.state !== 'running' && (!resuming || navigator.userActivation?.isActive !== false)) {
				resuming = true;
				void ctx.resume().catch(function() {}).finally(function() { resuming = false; });
			}
			if (audio) return;
			audio = mixer(ctx, music, effects);
			audio.scene(track, paused);
		} catch {
			// Audio can be unavailable in an embedded browser.
		}
	};
	const visibility = function() {
		if (!ctx) return;
		if (!document.hidden) return unlock();
		void ctx.suspend().then(function() {
			if (!document.hidden) unlock();
		}).catch(function() {});
	};
	document.addEventListener('visibilitychange', visibility);
	// Some mobile browsers grant the initial activation on release.
	window.addEventListener('pointerup', unlock);
	return {
		unlock,
		locked() {
			return !!ctx && ctx.state !== 'running' && !document.hidden && (music > 0 || effects > 0);
		},
		mix(score: number, sfx: number) {
			if (music === score && effects === sfx) return;
			music = unit(score);
			effects = unit(sfx);
			audio?.mix(music, effects);
		},
		scene(name: Scene, stage = 0) {
			const pause = name === 'pause';
			const next = name === 'fight' || name === 'boss' ? name + stage : pause ? track : name;
			if (next === track && pause === paused) return;
			track = next;
			paused = pause;
			audio?.scene(track, paused);
		},
		play(cue: Cue) {
			if (effects) audio?.play(cue);
		},
		sustain(mode: Mode, intensity: number) {
			audio?.sustain(paused || !effects ? 'none' : mode, intensity);
		},
		dispose() {
			disposed = true;
			document.removeEventListener('visibilitychange', visibility);
			window.removeEventListener('pointerup', unlock);
			audio?.dispose();
			audio = undefined;
			void ctx?.close().catch(function() {});
			ctx = undefined;
		},
	};
};
