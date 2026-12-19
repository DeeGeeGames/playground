export interface SoundFrame {
	scene: 'title' | 'story' | 'battle' | 'clash' | 'victory' | 'defeat' | 'credits' | 'pause';
	stage: number;
	energy: number;
	life: number;
	speed: number;
	charging: boolean;
	beam: number;
	pushing: boolean;
	music: number;
	sfx: number;
}

const battles = ['orun', 'veya', 'sether', 'nim', 'sola'] as const;
type Track = typeof battles[number] | 'asha' | 'names' | 'roofs';

// Offsets and durations (seconds), mix level, pitch spread and minimum interval
// for the one-shots in spark.mp3. Repeated impacts rotate through three takes.
const cues = {
	move:      [.06, .21, .36, .021, .04],
	accept:    [.32, .56, .45, 0, .08],
	back:      [.94, .46, .44, 0, .08],
	start:     [1.45, 1.5, .63, 0, .4],
	boost:     [3, 1.21, .75, .045, .14],
	quick:     [4.3, .65, .8, .092, .09],
	land:      [5, .65, .56, .12, .15],
	strike:    [5.7, .45, .69, .14, .085],
	hit:       [6.21, .64, .85, .087, .07],
	hurt:      [6.9, .85, .91, .075, .13],
	dodge:     [7.82, .74, .68, 0, .19],
	fire:      [8.61, .96, .77, .043, .18],
	warning:   [9.63, .71, .67, 0, .22],
	volley:    [10.4, .65, .68, .086, .084],
	clash:     [11.1, 1.47, .89, .025, .27],
	surge:     [12.62, 1.36, .76, 0, .23],
	sacrifice: [14.04, 1.07, .89, .042, .38],
	impact:    [15.16, 2.36, 1, .036, .51],
	break:     [17.61, 1.32, .76, .07, .22],
	win:       [22, 2.94, .77, 0, .97],
	loss:      [25, 2.93, .74, 0, .97],
} as const;
export type Cue = keyof typeof cues;

const unit = function (n: number) { return Math.min(1, Math.max(0, n)); };
const decode = async function (ctx: AudioContext, file: Track | 'spark', signal: AbortSignal) {
	try {
		const response = await fetch(`./audio/${file}.mp3`, { signal });
		if (response.ok) return await ctx.decodeAudioData(await response.arrayBuffer());
	} catch {
		// Cancelling a scene load or losing one track leaves the other buses live.
	}
	return undefined;
};

const mixer = function (ctx: AudioContext) {
	const output = ctx.createDynamicsCompressor();
	output.threshold.value = -9;
	output.knee.value = 6;
	output.ratio.value = 9;
	output.attack.value = .002;
	output.release.value = .145;
	const bus = function (parent: AudioNode, level = 0) {
		const node = ctx.createGain();
		node.gain.value = level;
		node.connect(parent);
		return node;
	};
	output.connect(bus(ctx.destination, .87));
	const music = bus(output);
	const fx = bus(output);
	const world = bus(fx);
	const lifetime = new AbortController();
	const cooldown = new Map<Cue, number>();
	let hit = 0;
	let bank: AudioBuffer | undefined;
	let queued: { cue: Cue; expires: number } | undefined;
	let track: Track | undefined;
	let request: AbortController | undefined;
	let song: { fade: GainNode; accents: GainNode; parts: AudioBufferSourceNode[] } | undefined;
	let last: SoundFrame | undefined;
	let nextMix = 0;

	const loop = function (buffer: AudioBuffer, target: AudioNode, offset: number, duration: number, start: number) {
		const src = ctx.createBufferSource();
		src.buffer = buffer;
		src.loop = true;
		src.loopStart = offset;
		src.loopEnd = offset + duration;
		src.connect(target);
		src.start(start, offset);
		return src;
	};
	const change = async function (next: Track | undefined, combat: boolean) {
		if (track === next) return;
		track = next;
		request?.abort();
		if (song) {
			const now = ctx.currentTime;
			song.fade.gain.setTargetAtTime(0, now, next ? .095 : .035);
			for (const part of song.parts) part.stop(now + .62);
			song = undefined;
		}
		if (!next) return;
		const loading = new AbortController();
		request = loading;
		const clip = await decode(ctx, next, loading.signal);
		if (!clip || loading.signal.aborted) return;
		const fade = bus(music);
		const accents = bus(fade);
		const start = ctx.currentTime + .015;
		// Each guardian's 32-bar score is followed by eight bars of extra
		// drums and ostinato. Both loops stay in phase through pauses and clashes.
		const duration = combat ? clip.duration * .8 : clip.duration;
		const parts = [loop(clip, fade, 0, duration, start)];
		if (combat) parts.push(loop(clip, accents, duration, clip.duration - duration, start));
		fade.gain.setTargetAtTime(1, start, .062);
		song = { fade, accents, parts };
	};
	const play = function (cue: Cue) {
		if (document.hidden || (ctx.state !== 'running' && !navigator.userActivation?.isActive)) return;
		if (!bank) {
			queued = { cue, expires: performance.now() + 260 };
			return;
		}
		const now = ctx.currentTime;
		if ((cooldown.get(cue) ?? 0) > now) return;
		const [offset, duration, gain, spread, interval] = cues[cue];
		cooldown.set(cue, now + interval);
		const start = cue === 'hit' ? [offset, 19, 19.65][hit++ % 3] ?? offset
			: cue === 'strike' && Math.random() < .5 ? 20.6 : offset;
		const menu = cue === 'move' || cue === 'accept' || cue === 'back' || cue === 'start';
		const src = ctx.createBufferSource();
		src.buffer = bank;
		src.playbackRate.value = 1 + (2 * Math.random() - 1) * spread;
		src.connect(bus(menu ? fx : world, gain));
		src.start(now, start, duration);
	};

	const layer = function (offset: number, duration: number) {
		let voice: { source: AudioBufferSourceNode; level: GainNode } | undefined;
		return function (gain: number, pitch: number) {
			if (!bank) return;
			const now = ctx.currentTime;
			if (gain < .001) {
				if (!voice) return;
				voice.level.gain.setTargetAtTime(0, now, .026);
				voice.source.stop(now + .17);
				voice = undefined;
				return;
			}
			if (!voice) {
				const level = bus(world);
				voice = { level, source: loop(bank, level, offset, duration, now) };
			}
			voice.level.gain.setTargetAtTime(gain, now, .033);
			voice.source.playbackRate.setTargetAtTime(pitch, now, .069);
		};
	};
	const wind = layer(28, 3);
	const charge = layer(31.2, 2);
	const beam = layer(33.4, 2);
	const arc = layer(35.6, 2);
	const heart = layer(37.8, .8);
	void decode(ctx, 'spark', lifetime.signal).then(function (clip) {
		if (!clip || lifetime.signal.aborted) return;
		bank = clip;
		if (queued && queued.expires > performance.now()) play(queued.cue);
		queued = undefined;
	});

	const update = function (frame: SoundFrame) {
		const { scene } = frame;
		const now = ctx.currentTime;
		if (last?.scene === scene && last.stage === frame.stage && last.music === frame.music &&
			last.sfx === frame.sfx && now < nextMix) return;
		nextMix = now + .033;
		last = frame;
		const clash = scene === 'clash';
		const active = scene === 'battle' || clash;
		const pause = scene === 'pause';
		if (!pause) {
			const title = scene === 'title' ? 'asha' : scene === 'story' ? 'names' : scene === 'credits' ? 'roofs' : undefined;
			void change(active ? battles[frame.stage] : title, active);
		}
		music.gain.setTargetAtTime(unit(frame.music) * (pause ? .16 : clash ? .56 : .71), now, .051);
		fx.gain.setTargetAtTime(unit(frame.sfx), now, .017);
		world.gain.setTargetAtTime(pause ? 0 : .68, now, .021);
		const motion = active ? unit(frame.speed / 100) : 0;
		const danger = active ? unit(1 - frame.life / 35) : 0;
		const power = active ? unit(frame.beam / 2.5) : 0;
		const push = active && frame.pushing;
		const pressure = clash ? 1 : unit(.61 * motion + .78 * danger + (push ? .84 : power));
		song?.accents.gain.setTargetAtTime(pressure * .78, now, .14);
		wind(.33 * motion, .48 + .93 * motion);
		charge(active && frame.charging ? .17 : 0, .68 + .9 * unit(frame.energy / 100));
		beam(power ? .31 + power * .41 : 0, .79 + power * .48);
		arc(push ? .13 + power * .32 : 0, 1.1 + power * 1.06);
		heart(.38 * Math.max(danger, push ? power : 0), .88 + .59 * Math.max(danger, power));
	};

	return {
		update, play,
		dispose() {
			request?.abort();
			lifetime.abort();
			output.disconnect();
		},
	};
};

export const createAudio = function () {
	let ctx: AudioContext | undefined;
	let output: ReturnType<typeof mixer> | undefined;
	let frame: SoundFrame | undefined;
	let pending = false;
	let disposed = false;
	const unlock = function () {
		if (disposed || document.hidden || typeof AudioContext !== 'function') return;
		try {
			ctx ??= new AudioContext();
			// A gamepad-only attempt may still be waiting for a browser gesture.
			if (ctx.state !== 'running' && (!pending || navigator.userActivation?.isActive)) {
				pending = true;
				void ctx.resume().catch(() => {}).finally(function () { pending = false; });
			}
			if (output) return;
			output = mixer(ctx);
			if (frame) output.update(frame);
		} catch {
			// Some embedded players deny access even when AudioContext exists.
		}
	};
	const visibility = function () {
		if (!ctx) return;
		if (!document.hidden) return unlock();
		void ctx.suspend().then(function () {
			if (!document.hidden) unlock();
		}).catch(() => {});
	};
	document.addEventListener('visibilitychange', visibility);
	// On a touchscreen the first allowed gesture can be release, after pointerdown.
	window.addEventListener('pointerup', unlock);
	return {
		unlock,
		locked() { return !!ctx && ctx.state !== 'running'; },
		update(next: SoundFrame) {
			frame = next;
			output?.update(next);
		},
		play(cue: Cue) { if (frame?.sfx !== 0) output?.play(cue); },
		dispose() {
			disposed = true;
			document.removeEventListener('visibilitychange', visibility);
			window.removeEventListener('pointerup', unlock);
			output?.dispose();
			output = undefined;
			void ctx?.close().catch(() => {});
			ctx = undefined;
		},
	};
};
