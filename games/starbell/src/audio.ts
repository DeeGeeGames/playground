// Start, length, minimum retrigger interval (seconds) and pitch variation.
// The five family calls occupy consecutive slots in episode order.
const clips = {
	move:    [0.073, 0.222, 0.055, 0.02],
	select:  [0.364, 0.500, 0.080, 0],
	back:    [0.933, 0.404, 0.080, 0],
	cast:    [1.406, 0.224, 0.103, 0.085],
	dash:    [1.699, 0.626, 0.160, 0.02],
	reflect: [2.394, 0.570, 0.114, 0.05],
	burst:   [3.033, 1.570, 0.600, 0],
	hurt:    [4.672, 0.717, 0.300, 0.028],
	heal:    [5.458, 1.010, 0.320, 0],
	hit:     [6.537, 0.168, 0.084, 0.14],
	pop:     [6.774, 0.388, 0.075, 0.13],
	star:    [7.231, 0.394, 0.095, 0],
	warning: [7.694, 0.704, 0.430, 0],
	tongue:  [8.467, 0.723, 0.460, 0.036],
	roar:    [9.259, 1.310, 0.770, 0.046],
	win:    [16.154, 2.186, 1.250, 0],
	lose:   [18.409, 1.966, 1.250, 0],
	upgrade: [20.444, 1.420, 0.450, 0],
	ready:  [21.933, 0.947, 0.500, 0],
} as const;
export type Cue = keyof typeof clips;
type Theme = 'title' | 'story' | 'flight' | 'boss' | 'ending' | 'pause' | 'off';
const keys = [0, -2, 2, -3, -1];
const ornament = [0, 5, 7, 5, 0, -5, -7, -5];

const decode = async function (ctx: AudioContext, file: string, signal: AbortSignal) {
	try {
		const response = await fetch(`./audio/${file}.mp3`, { signal });
		if (response.ok && !signal.aborted) return await ctx.decodeAudioData(await response.arrayBuffer());
	} catch {
		// Aborted transitions and missing audio must never interrupt play.
	}
	return undefined;
};

const mixer = function (ctx: AudioContext) {
	const lifetime = new AbortController();
	const limiter = ctx.createDynamicsCompressor();
	limiter.threshold.value = -6;
	limiter.knee.value = 5;
	limiter.ratio.value = 14;
	limiter.attack.value = 0.002;
	limiter.release.value = 0.14;
	limiter.connect(ctx.destination);
	const effects = ctx.createGain();
	const score = ctx.createGain();
	const duck = ctx.createGain();
	const curtain = ctx.createGain();
	const veil = ctx.createBiquadFilter();
	veil.frequency.value = 20000;
	veil.Q.value = -3;
	effects.connect(limiter);
	veil.connect(curtain).connect(duck).connect(score).connect(limiter);

	let current = '';
	let episode = 0;
	let loading: AbortController | undefined;
	let playing: { source: AudioBufferSourceNode; volume: GainNode } | undefined;
	let paused = false;
	const track = async function (theme: Theme, stage: number) {
		const now = ctx.currentTime;
		episode = stage;
		// Keep the current orchestra playing quietly behind the pause menu.
		if (paused !== (theme === 'pause')) {
			paused = theme === 'pause';
			veil.frequency.setTargetAtTime(paused ? 930 : 20000, now, 0.046);
			curtain.gain.setTargetAtTime(paused ? 0.38 : 1, now, 0.04);
		}
		if (paused) return;
		const file = theme === 'off' ? '' : theme === 'flight' || theme === 'boss' ? theme + stage : theme;
		if (file === current) return;
		current = file;
		loading?.abort();
		if (playing) {
			playing.volume.gain.setTargetAtTime(0, now, 0.079);
			playing.source.stop(now + 0.48);
			playing = undefined;
		}
		if (!file) return;
		loading = new AbortController();
		const { signal } = loading;
		const data = await decode(ctx, file, signal);
		if (signal.aborted) return;
		if (!data) {
			current = '';
			return;
		}
		const source = ctx.createBufferSource();
		const volume = ctx.createGain();
		volume.gain.value = 0;
		volume.gain.setTargetAtTime(1, ctx.currentTime, 0.023);
		source.buffer = data;
		source.loop = true;
		// The kidnapping is scored to picture. Continue with its quieter
		// underscore if the player lingers on the episode card.
		if (theme === 'story') source.loopStart = 11.5;
		source.connect(volume).connect(veil);
		const offset = theme === 'story' || theme === 'ending' ? ctx.currentTime - now : 0;
		source.start(0, offset);
		playing = { source, volume };
	};

	let bank: AudioBuffer | undefined;
	let deferred: { cue: Cue; until: number } | undefined;
	let star = 0;
	const last = new Map<Cue, number>();
	const play = function (cue: Cue) {
		if (!bank) {
			deferred = { cue, until: performance.now() + 300 };
			return;
		}
		const now = ctx.currentTime;
		const [start, duration, delay, spread] = clips[cue];
		const elapsed = now - (last.get(cue) ?? -10);
		if (elapsed < delay) return;
		last.set(cue, now);
		const source = ctx.createBufferSource();
		source.buffer = bank;
		const call = cue === 'roar' ? episode * 1.379 : 0;
		let transpose = 0;
		if (cue === 'star' || cue === 'heal' || cue === 'burst' || cue === 'ready' || cue === 'dash') {
			transpose = keys[episode] ?? 0;
			if (cue === 'star') {
				star = elapsed > 1.15 ? 0 : (star + 1) % ornament.length;
				transpose += ornament[star] ?? 0;
			}
		}
		source.playbackRate.value = 2 ** (transpose / 12) * (1 + spread * (2 * Math.random() - 1));
		source.connect(effects);
		source.start(now, start + call, duration);
		if (cue === 'burst' || cue === 'hurt' || cue === 'roar' || cue === 'win' || cue === 'lose') {
			const result = cue === 'win' || cue === 'lose';
			duck.gain.cancelScheduledValues(now);
			duck.gain.setTargetAtTime(result ? 0.18 : 0.54, now, 0.023);
			duck.gain.setTargetAtTime(1, now + duration * (result ? 0.7 : 0.35), 0.18);
		}
	};
	void decode(ctx, 'effects', lifetime.signal).then(function (data) {
		if (lifetime.signal.aborted || !data) return;
		bank = data;
		if (deferred && deferred.until > performance.now()) play(deferred.cue);
		deferred = undefined;
	});

	return {
		play, track,
		levels(music: number, sound: number) {
			score.gain.setTargetAtTime(music, ctx.currentTime, 0.016);
			effects.gain.setTargetAtTime(sound, ctx.currentTime, 0.016);
		},
		dispose() {
			lifetime.abort();
			loading?.abort();
		},
	};
};

export const createAudio = function () {
	let ctx: AudioContext | undefined;
	let audio: ReturnType<typeof mixer> | undefined;
	let theme: Theme = 'title';
	let episode = 0;
	let music = 0.8;
	let sound = 0.8;
	let disposed = false;
	let resuming = false;
	const sync = function () {
		if (!ctx) return;
		if (document.hidden) {
			void ctx.suspend().catch(function () {});
			return;
		}
		if (ctx.state === 'running' || (resuming && !navigator.userActivation?.isActive)) return;
		resuming = true;
		void ctx.resume().catch(function () {}).finally(function () { resuming = false; });
	};
	return {
		blocked() { return ctx?.state === 'suspended' && !!(music || sound) && !document.hidden; },
		unlock() {
			if (disposed || typeof AudioContext !== 'function' || document.hidden) return;
			try {
				if (!ctx) {
					ctx = new AudioContext({ latencyHint: 'interactive' });
					document.addEventListener('visibilitychange', sync);
					// Some touch browsers grant activation only on release.
					document.addEventListener('pointerup', sync);
				}
				sync();
				if (audio) return;
				audio = mixer(ctx);
				audio.levels(music, sound);
				void audio.track(theme, episode);
			} catch {
				// A browser can deny audio creation even inside a gesture.
			}
		},
		music(name: Theme, stage: number) {
			theme = name;
			episode = Number.isInteger(stage) && stage >= 0 && stage < keys.length ? stage : 0;
			void audio?.track(theme, episode);
		},
		levels(song: number, effects: number) {
			music = Math.max(0, Math.min(1, song));
			sound = Math.max(0, Math.min(1, effects));
			audio?.levels(music, sound);
		},
		play(cue: Cue) {
			if (!sound || document.hidden || (ctx?.state !== 'running' && !navigator.userActivation?.isActive)) return;
			audio?.play(cue);
		},
		dispose() {
			disposed = true;
			document.removeEventListener('visibilitychange', sync);
			document.removeEventListener('pointerup', sync);
			audio?.dispose();
			void ctx?.close().catch(function () {});
			ctx = undefined;
			audio = undefined;
		},
	};
};
