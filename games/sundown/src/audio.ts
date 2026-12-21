// Original score. Four looping arrangements have 250 ms of guard audio at
// each end so the loop is inside the MP3, clear of decoder padding.
const loops = { title: 40, chart: 96, battle: 96, away: 51.2 };
type Track = keyof typeof loops | 'win' | 'loss';
export type Scene = Track | 'pause';

// signals.mp3 — first take (s), duration (s), level, pitch spread, retrigger
// interval (s), take count. Adjacent takes are separated by 100 ms.
const clips = {
	move:    [ 0.10, 0.16, 0.29, 0.03, 0.05, 1],
	select:  [ 0.36, 0.48, 0.38, 0.00, 0.07, 1],
	back:    [ 0.94, 0.41, 0.37, 0.00, 0.07, 1],
	deny:    [ 1.45, 0.43, 0.43, 0.00, 0.18, 1],
	pay:     [ 1.98, 1.13, 0.56, 0.00, 0.13, 1],
	jump:    [ 3.21, 1.94, 0.64, 0.03, 0.41, 1],
	charge:  [ 5.25, 2.00, 0.39, 0.00, 0.00, 1],
	cannon:  [ 7.35, 1.51, 0.85, 0.09, 0.08, 2],
	beam:    [10.57, 1.19, 0.67, 0.07, 0.12, 1],
	torpedo: [11.86, 1.21, 0.69, 0.08, 0.10, 1],
	shield:  [13.17, 0.94, 0.63, 0.10, 0.06, 1],
	hit:     [14.21, 0.89, 0.65, 0.13, 0.05, 3],
	breach:  [17.18, 1.31, 0.79, 0.04, 0.21, 1],
	explode: [18.59, 2.67, 0.89, 0.05, 0.25, 1],
	power:   [21.36, 0.44, 0.44, 0.04, 0.06, 1],
	alert:   [21.90, 1.06, 0.43, 0.00, 0.78, 1],
	shot:    [23.06, 0.62, 0.60, 0.10, 0.07, 2],
	level:   [24.50, 1.59, 0.56, 0.00, 0.26, 1],
	scatter: [26.19, 0.88, 0.65, 0.11, 0.09, 1],
	rail:    [27.17, 1.94, 0.89, 0.06, 0.22, 1],
	plasma:  [29.21, 1.67, 0.74, 0.07, 0.16, 1],
} as const;
export type Cue = keyof typeof clips;

const decode = async function (ctx: AudioContext, file: Track | 'signals', signal: AbortSignal) {
	try {
		const response = await fetch(`./audio/${file}.mp3`, { signal });
		if (response.ok) return await ctx.decodeAudioData(await response.arrayBuffer());
	} catch {
		// A cancelled fetch or unavailable codec should only silence this layer.
	}
	return undefined;
};

const mixer = function (ctx: AudioContext) {
	const limiter = ctx.createDynamicsCompressor();
	limiter.threshold.value = -6;
	limiter.knee.value = 6;
	limiter.ratio.value = 15;
	limiter.attack.value = 0.002;
	limiter.release.value = 0.15;
	const bus = function (out: AudioNode, level = 1) {
		const node = ctx.createGain();
		node.gain.value = level;
		node.connect(out);
		return node;
	};
	const master = bus(ctx.destination);
	limiter.connect(master);
	const music = bus(limiter, 0.58);
	const duck = bus(music);
	const filter = ctx.createBiquadFilter();
	filter.frequency.value = 20000;
	filter.Q.value = -3;
	filter.connect(duck);
	const effects = bus(limiter);
	const action = bus(effects);
	// Two slightly detuned drive harmonics beat slowly beneath the score.
	const engine = bus(action,0);
	const motors = [48,49.1,96].map(function (hz) {
		const motor=ctx.createOscillator();
		motor.type=hz>90?'sine':'triangle';
		motor.frequency.value=hz;
		motor.connect(engine);
		motor.start();
		return {motor,hz};
	});

	let track: Track | undefined;
	let playing: Track | undefined;
	let score: AudioBufferSourceNode | undefined;
	let fade: GainNode | undefined;
	let request: AbortController | undefined;
	let start = 0;
	let chartOffset = 0;
	let battles = 0;
	let missions = 0;
	const playScore = async function (name: Track) {
		if (track === name) return;
		request?.abort();
		track = name;
		if (playing === name && score?.loop) return;
		request = new AbortController();
		const { signal } = request;
		const buffer = await decode(ctx, name, signal);
		if (signal.aborted || !buffer) return;
		// Keep the outgoing cue audible through network and decode latency.
		if (score) {
			if (playing === 'chart') chartOffset = (ctx.currentTime - start) % loops.chart;
			fade?.gain.setTargetAtTime(0, ctx.currentTime, 0.09);
			score.stop(ctx.currentTime + 0.56);
		}
		playing = name;
		score = ctx.createBufferSource();
		score.buffer = buffer;
		fade = bus(filter, 0);
		score.connect(fade);
		if (name === 'win' || name === 'loss') {
			score.start();
		} else {
			// Continue the long travel theme, and vary the opening eight bars
			// between engagements without accelerating the music.
			let offset = 0;
			if (name === 'chart') offset = chartOffset;
			if (name === 'battle') offset = battles++ % 5 * loops.battle / 5;
			if (name === 'away') offset = missions++ % 2 * loops.away / 2;
			start = ctx.currentTime - offset;
			score.loop = true;
			score.loopStart = 0.25;
			score.loopEnd = 0.25 + loops[name];
			score.start(0, 0.25 + offset);
		}
		fade.gain.setTargetAtTime(1, ctx.currentTime, score.loop ? 0.071 : 0.018);
	};

	let bank: AudioBuffer | undefined;
	let pending: { name: Cue; seconds: number; time: number } | undefined;
	let charging: { source: AudioBufferSourceNode; level: GainNode; rate: number } | undefined;
	let paused = false;
	const cancelCharge = function () {
		if (pending?.name === 'charge') pending = undefined;
		charging?.level.gain.setTargetAtTime(0, ctx.currentTime, 0.006);
		charging?.source.stop(ctx.currentTime + 0.04);
		charging = undefined;
	};
	const played = new Map<Cue, { take: number; time: number }>();
	const cue = function (name: Cue, seconds = 2) {
		if (document.hidden || (ctx.state !== 'running' && !navigator.userActivation?.isActive)) return;
		const now = ctx.currentTime;
		if (!bank) {
			pending = { name, seconds, time: now };
			return;
		}
		const [offset, duration, gain, spread, interval, takes] = clips[name];
		const last = played.get(name);
		if (last && now - last.time < interval) return;
		const take = ((last?.take ?? -1) + 1) % takes;
		played.set(name, { time: now, take });
		const source = ctx.createBufferSource();
		source.buffer = bank;
		const heavy = name === 'rail' || name === 'cannon' || name === 'plasma';
		const battle = heavy || name === 'beam' || name === 'torpedo' || name === 'scatter'
			|| name === 'shield' || name === 'hit' || name === 'breach' || name === 'shot' || name === 'charge';
		const level = bus(battle ? action : effects, gain);
		source.connect(level);
		if (name === 'explode') cancelCharge();
		if (name === 'charge') {
			cancelCharge();
			charging = { source, level, rate: duration / Math.max(0.25, seconds) };
			source.playbackRate.value = paused ? 0 : charging.rate;
		} else {
			source.playbackRate.value = 1 + spread * (Math.random() * 2 - 1);
		}
		source.start(now, offset + take * (duration + 0.1), duration);
		if (heavy || name === 'explode' || name === 'breach' || name === 'alert' || name === 'level') {
			duck.gain.cancelScheduledValues(now);
			duck.gain.setTargetAtTime(0.54, now, 0.013);
			duck.gain.setTargetAtTime(1, now + duration * 0.29, 0.15);
		}
	};
	const loading = new AbortController();
	void decode(ctx, 'signals', loading.signal).then(function (buffer) {
		if (loading.signal.aborted || !buffer) return;
		bank = buffer;
		if (pending) {
			const elapsed = ctx.currentTime - pending.time;
			if (elapsed < 0.32) cue(pending.name, pending.seconds - elapsed);
			pending = undefined;
		}
	});

	return {
		cue, cancelCharge,
		// Two short pulls and one long pull on the water train's whistle.
		whistle() {
			for (const [at, duration] of [[0, 0.19], [0.29, 0.19], [0.62, 0.91]] as const) {
				const start = ctx.currentTime + at;
				for (const [hz, strength] of [[392, 0.085], [494, 0.045], [781, 0.018]] as const) {
					const pipe = ctx.createOscillator();
					const envelope = bus(effects, 0);
					pipe.connect(envelope);
					pipe.frequency.setValueAtTime(hz * 0.94, start);
					pipe.frequency.exponentialRampToValueAtTime(hz, start + 0.08);
					pipe.frequency.setTargetAtTime(hz * 0.95, start + duration, 0.15);
					envelope.gain.setValueAtTime(0, start);
					envelope.gain.linearRampToValueAtTime(strength, start + 0.07);
					envelope.gain.setTargetAtTime(0, start + duration, 0.1);
					pipe.start(start);
					pipe.stop(start + duration + 0.55);
				}
			}
		},
		drive(speed:number, spool:number) {
			const thrust=Math.min(1,Math.abs(speed)/70);
			engine.gain.setTargetAtTime(.022*thrust+.012*spool,ctx.currentTime,.16);
			for (const {motor,hz} of motors) motor.frequency.setTargetAtTime(hz*(1+.33*thrust+.45*spool),ctx.currentTime,.24);
		},
		volume(level: number) {
			master.gain.setTargetAtTime(level, ctx.currentTime, 0.015);
		},
		scene(name: Track, pause: boolean) {
			if (track !== name) cancelCharge();
			void playScore(name);
			if (paused === pause) return;
			paused = pause;
			// Freeze the weapon windup with simulation time in tactical pause.
			if (charging) charging.source.playbackRate.value = paused ? 0 : charging.rate;
			action.gain.setTargetAtTime(paused ? 0 : 1, ctx.currentTime, 0.015);
			filter.frequency.setTargetAtTime(paused ? 1100 : 20000, ctx.currentTime, 0.05);
			music.gain.setTargetAtTime(paused ? 0.24 : 0.58, ctx.currentTime, 0.036);
		},
		dispose() {
			request?.abort();
			loading.abort();
			for (const {motor} of motors) motor.stop();
			master.disconnect();
		},
	};
};

export const createAudio = function () {
	let ctx: AudioContext | undefined;
	let mix: ReturnType<typeof mixer> | undefined;
	let track: Track = 'title';
	let paused = false;
	let level = 0.8;
	let disposed = false;
	let resuming = false;
	const unlock = function () {
		if (disposed || document.hidden || typeof AudioContext !== 'function') return;
		try {
			ctx ??= new AudioContext({ latencyHint: 'interactive' });
			// Some browsers accept the pad but require a separate activation for audio.
			if (ctx.state !== 'running' && (!resuming || navigator.userActivation?.isActive)) {
				resuming = true;
				void ctx.resume().catch(function () {}).finally(function () { resuming = false; });
			}
			if (mix) return;
			mix = mixer(ctx);
			mix.volume(level);
			mix.scene(track, paused);
		} catch {
			// Audio may be disabled by browser policy.
		}
	};
	const visibility = function () {
		if (!ctx) return;
		if (!document.hidden) return unlock();
		void ctx.suspend().then(function () {
			if (!document.hidden) unlock();
		}).catch(function () {});
	};
	document.addEventListener('visibilitychange', visibility);
	window.addEventListener('pointerup', unlock);
	return {
		unlock,
		locked() {
			return !!ctx && ctx.state !== 'running' && !document.hidden && level > 0;
		},
		scene(name: Scene) {
			const pause = name === 'pause';
			const next = pause ? track : name;
			if (track === next && pause === paused) return;
			track = next;
			paused = pause;
			mix?.scene(track, paused);
		},
		drive(speed:number,spool:number) { mix?.drive(speed,spool); },
		volume(value: number) {
			level = Math.max(0, Math.min(1, value));
			mix?.volume(level);
		},
		cue(name: Cue, seconds?: number) { mix?.cue(name, seconds); },
		cancelCharge() { mix?.cancelCharge(); },
		whistle() { mix?.whistle(); },
		dispose() {
			disposed = true;
			document.removeEventListener('visibilitychange', visibility);
			window.removeEventListener('pointerup', unlock);
			mix?.dispose();
			mix = undefined;
			void ctx?.close().catch(function () {});
			ctx = undefined;
		},
	};
};
