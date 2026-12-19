type Track = 'title' | 'port' | 'combat' | 'boss' | 'victory' | 'defeat' | 'ending';
export type AudioScene = Track | 'pause' | 'silent';

// Original synthesized machinery and signals in a single mono file.
// [start (s), length (s), level, pitch variation, minimum repeat interval (s)]
const cues = {
	select:  [0.08, 0.19, 0.41, 0.025, 0.042],
	confirm: [0.35, 0.51, 0.53, 0, 0.075],
	back:    [0.94, 0.39, 0.46, 0, 0.075],
	buy:     [1.41, 1.14, 0.66, 0, 0.16],
	deny:    [2.63, 0.37, 0.51, 0, 0.15],
	cast:    [3.08, 0.98, 0.91, 0.07, 0.1],
	reel:    [4.14, 0.64, 0.62, 0.08, 0.1],
	dock:    [4.86, 0.62, 0.51, 0.09, 0.1],
	hit:     [5.56, 0.84, 0.91, 0.14, 0.054],
	sink:    [6.48, 1.95, 0.72, 0.12, 0.091],
	hurt:    [8.51, 1.11, 0.99, 0.05, 0.145],
	gun:     [9.70, 0.61, 0.43, 0.14, 0.068],
	boost:   [10.39, 1.13, 0.79, 0.05, 0.15],
	collect: [11.60, 0.63, 0.44, 0, 0.081],
	alarm:   [12.31, 0.96, 0.55, 0, 0.65],
	wave:    [13.35, 1.78, 0.62, 0, 0.6],
	repair:  [15.21, 0.94, 0.64, 0, 0.21],
	special: [16.23, 2.08, 1, 0, 0.3],
	splash:  [18.39, 0.78, 0.31, 0.13, 0.11],
} as const;

export type SoundEvent = keyof typeof cues;

const decode = async function (ctx: AudioContext, name: Track | 'shipyard', signal: AbortSignal) {
	try {
		const file = await fetch(`./audio/${name}.mp3`, { signal });
		if (file.ok) return await ctx.decodeAudioData(await file.arrayBuffer());
	} catch {
		// Navigation can cancel a fetch. A missing codec or file only mutes that layer.
	}
	return undefined;
};

const unit = function (n: number) { return Math.max(0, Math.min(1, n)); };

const mix = function (ctx: AudioContext) {
	const limiter = ctx.createDynamicsCompressor();
	limiter.threshold.value = -9;
	limiter.knee.value = 6;
	limiter.ratio.value = 12;
	limiter.attack.value = 0.002;
	limiter.release.value = 0.15;
	limiter.connect(ctx.destination);
	const channel = function (output: AudioNode, level = 0) {
		const gain = ctx.createGain();
		gain.gain.value = level;
		gain.connect(output);
		return gain;
	};
	const music = channel(limiter);
	const effects = channel(limiter);
	const lifetime = new AbortController();
	const due = new Map<SoundEvent, number>();
	let shipyard: AudioBuffer | undefined;
	let queued: { event: SoundEvent; pan: number; until: number } | undefined;
	let mode: AudioScene = 'silent';
	let musicVolume = 0;
	let effectsVolume = 0;

	const play = function (event: SoundEvent, pan: number) {
		if (mode === 'silent' || effectsVolume === 0 || (ctx.state !== 'running' && !navigator.userActivation?.isActive)) return;
		if (!shipyard) {
			queued = { event, pan, until: performance.now() + 180 };
			return;
		}
		const now = ctx.currentTime;
		if ((due.get(event) ?? 0) > now) return;
		const [offset, length, level, detune, cooldown] = cues[event];
		due.set(event, now + cooldown);
		const source = ctx.createBufferSource();
		source.buffer = shipyard;
		source.playbackRate.value = 1 + (Math.random() * 2 - 1) * detune;
		const position = ctx.createStereoPanner();
		position.pan.value = Math.min(0.85, Math.max(-0.85, pan));
		source.connect(position).connect(channel(effects, level));
		source.start(now, offset, length);
	};

	const diesel = channel(effects);
	const surf = channel(effects);
	const links = channel(effects);
	let motor: AudioBufferSourceNode | undefined;
	let throttle = 0;
	let towing = false;
	const updateEngine = function () {
		const active = mode === 'combat' || mode === 'boss';
		const now = ctx.currentTime;
		motor?.playbackRate.setTargetAtTime(0.73 + throttle * 0.84, now, 0.12);
		diesel.gain.setTargetAtTime(active ? 0.095 + throttle * 0.16 : 0, now, 0.065);
		links.gain.setTargetAtTime(active && towing ? 0.11 + throttle * 0.17 : 0, now, 0.045);
		surf.gain.setTargetAtTime(active ? 0.085 + throttle * 0.16 : 0.16, now, 0.16);
	};
	const engine = function (speed: number, extended: boolean) {
		const next = unit(speed);
		if (Math.abs(throttle - next) < 0.005 && towing === extended) return;
		throttle = next;
		towing = extended;
		updateEngine();
	};
	void decode(ctx, 'shipyard', lifetime.signal).then(function (buffer) {
		if (!buffer || lifetime.signal.aborted) return;
		shipyard = buffer;
		const loop = function (destination: AudioNode, offset: number, duration: number) {
			const source = ctx.createBufferSource();
			source.buffer = buffer;
			source.loop = true;
			source.loopStart = offset;
			source.loopEnd = offset + duration;
			source.connect(destination);
			source.start(ctx.currentTime, offset);
			return source;
		};
		motor = loop(diesel, 19.25, 2);
		loop(surf, 21.33, 8);
		loop(links, 29.41, 1.9);
		updateEngine();
		if (queued && queued.until > performance.now()) play(queued.event, queued.pan);
		queued = undefined;
	});

	let loading: AbortController | undefined;
	let score: { gain: GainNode; source: AudioBufferSourceNode } | undefined;
	let current: Track | undefined;
	let deployments = 0;
	const changeTrack = async function (track: Track) {
		if (current === track) return;
		current = track;
		loading?.abort();
		const request = new AbortController();
		loading = request;
		if (score) {
			score.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.082);
			score.source.stop(ctx.currentTime + 0.48);
			score = undefined;
		}
		const buffer = await decode(ctx, track, request.signal);
		if (request.signal.aborted || lifetime.signal.aborted) return;
		if (!buffer) {
			current = undefined;
			return;
		}
		const gain = channel(music);
		const source = ctx.createBufferSource();
		source.buffer = buffer;
		source.loop = track !== 'victory' && track !== 'defeat';
		source.connect(gain);
		gain.gain.setTargetAtTime(1, ctx.currentTime, source.loop ? 0.098 : 0.025);
		// The battle theme has four sixteen-bar sections. Rotate the opening
		// phrase on subsequent deployments, keeping pause/resume continuous.
		const section = track === 'combat' ? deployments++ % 4 : 0;
		source.start(ctx.currentTime, buffer.duration * section / 4);
		score = { gain, source };
	};
	const volume = function (song: number, sounds: number) {
		musicVolume = song;
		effectsVolume = sounds;
		const duck = mode === 'silent' ? 0 : mode === 'pause' ? 0.26 : 1;
		music.gain.setTargetAtTime(song * duck, ctx.currentTime, 0.035);
		effects.gain.setTargetAtTime(mode === 'silent' ? 0 : sounds, ctx.currentTime, 0.025);
	};
	return {
		play, volume, engine,
		scene(next: AudioScene) {
			if (mode === next) return;
			mode = next;
			volume(musicVolume, effectsVolume);
			throttle = 0;
			towing = false;
			updateEngine();
			if (next !== 'pause' && next !== 'silent') void changeTrack(next);
		},
		dispose() {
			lifetime.abort();
			loading?.abort();
		},
	};
};

export class Soundscape {
	private mixer: ReturnType<typeof mix> | undefined;
	private context: AudioContext | undefined;
	private mode: AudioScene = 'title';
	private music = 0.6;
	private effects = 0.8;
	private disposed = false;
	private attemptedResume = false;

	unlock() {
		if (this.disposed || typeof AudioContext !== 'function') return;
		try {
			this.context ??= new AudioContext();
			// A gamepad can move through the menu before the browser grants
			// autoplay. Avoid a pending resume promise per button press.
			if (this.context.state !== 'running' && (!this.attemptedResume || navigator.userActivation?.isActive)) {
				this.attemptedResume = true;
				void this.context.resume().catch(() => {}).finally(() => { this.attemptedResume = false; });
			}
			if (this.mixer) return;
			this.mixer = mix(this.context);
			this.mixer.volume(this.music, this.effects);
			this.mixer.scene(this.mode);
		} catch {
			// Device policy may block sound until another user gesture.
		}
	}

	volume(music: number, effects: number) {
		this.music = unit(music);
		this.effects = unit(effects);
		this.mixer?.volume(this.music, this.effects);
	}

	scene(mode: AudioScene) {
		this.mode = mode;
		this.mixer?.scene(mode);
	}

	engine(speed: number, towing: boolean) {
		this.mixer?.engine(speed, towing);
	}

	play(event: SoundEvent, pan = 0) {
		this.mixer?.play(event, pan);
	}

	dispose() {
		this.disposed = true;
		this.mixer?.dispose();
		void this.context?.close().catch(() => {});
		this.mixer = undefined;
		this.context = undefined;
	}
}
