// Original mono sound bank. Each tuple describes the start and duration in
// seconds, pitch spread and minimum retrigger time. Calls and signatures
// occupy ten consecutive slots each, in roster order.
const cues = {
	move:     [.101, .192, .019, .04],
	choose:   [.359, .472, 0, .063],
	back:     [.897, .402, 0, .061],
	ready:    [1.365, .842, 0, .15],
	fight:    [2.273, 1.052, 0, .22],
	jab:      [3.391, .292, .11, .058],
	hook:     [3.749, .442, .097, .07],
	kick:     [4.257, .402, .11, .068],
	slam:     [4.725, .522, .1, .078],
	dash:     [5.313, .432, .091, .087],
	flight:   [5.811, .672, .077, .14],
	grab:     [6.549, .492, .076, .083],
	land:     [7.107, .502, .099, .075],
	blast:    [7.675, .882, .053, .109],
	ultimate: [8.623, 1.342, .037, .23],
	hit:      [10.031, .412, .14, .041],
	heavy:    [10.509, .622, .108, .06],
	guard:    [11.197, .462, .093, .049],
	parry:    [11.725, .712, .035, .066],
	break:    [12.503, .792, .064, .099],
	charge:   [13.361, .782, 0, .23],
	ko:       [14.209, 1.412, .034, .25],
	reward:   [15.687, 1.142, 0, .21],
	roar:     [16.895, 1.212, .05, .28],
	special:  [29.675, .832, .059, .11],
} as const;
const callStride = 1.278;
const signatureStride = .898;

export type Sound = keyof typeof cues;
type Track = 'menu' | 'battle' | 'victory' | 'defeat' | 'finale';

const decode = async function(ctx: AudioContext, file: string, signal: AbortSignal) {
	try {
		const response = await fetch(`./audio/${file}.mp3`, { signal });
		if (response.ok) return await ctx.decodeAudioData(await response.arrayBuffer());
	} catch {
		// A navigation, a new track or an unavailable codec can interrupt loading.
	}
	return undefined;
};

const unit = function(n: number) { return Math.max(0, Math.min(1, n)); };

const mixer = function(ctx: AudioContext) {
	const lifetime = new AbortController();
	const limiter = ctx.createDynamicsCompressor();
	limiter.threshold.value = -7;
	limiter.knee.value = 4;
	limiter.ratio.value = 14;
	limiter.attack.value = .002;
	limiter.release.value = .112;
	limiter.connect(ctx.destination);
	const music = ctx.createGain();
	const effects = ctx.createGain();
	music.gain.value = 0;
	effects.gain.value = 0;
	music.connect(limiter);
	effects.connect(limiter);
	const bed = ctx.createGain();
	bed.connect(music);
	const mix = function(song: number, sounds: number) {
		music.gain.setTargetAtTime(song, ctx.currentTime, .016);
		effects.gain.setTargetAtTime(sounds, ctx.currentTime, .016);
	};

	// Retain only the playing cue and the short fade of its predecessor.
	let request: AbortController | undefined;
	let current = '';
	let playing: { source: AudioBufferSourceNode; gain: GainNode } | undefined;
	const visits = new Map<string, number>();
	const track = async function(name: Track, arena: number) {
		const file = name === 'battle' ? 'battle' + arena : name;
		if (file === current) return;
		current = file;
		request?.abort();
		request = new AbortController();
		const { signal } = request;
		if (playing) {
			playing.gain.gain.setTargetAtTime(0, ctx.currentTime, .054);
			playing.source.stop(ctx.currentTime + .32);
			playing = undefined;
		}
		const data = await decode(ctx, file, signal);
		if (signal.aborted) return;
		if (!data) {
			current = '';
			return;
		}
		const source = ctx.createBufferSource();
		const gain = ctx.createGain();
		source.connect(gain).connect(bed);
		source.buffer = data;
		source.loop = name !== 'victory' && name !== 'defeat';
		gain.gain.value = 0;
		gain.gain.setTargetAtTime(1, ctx.currentTime, .024);
		// Arena pieces share a 40-bar form. Start rematches at a different
		// verse or chorus without cutting a phrase in half.
		const count = visits.get(file) ?? 0;
		const bar = [0, 12, 20, 4, 32][count % 5] ?? 0;
		visits.set(file, count + 1);
		source.start(ctx.currentTime, name === 'battle' ? data.duration * bar / 40 : 0);
		playing = { source, gain };
	};

	let bank: AudioBuffer | undefined;
	let queued: { name: Sound; id: number; x: number; until: number } | undefined;
	const due = new Map<Sound, number>();
	const play = function(name: Sound, id: number, x: number) {
		const buffer = bank;
		if (!buffer) {
			queued = { name, id, x, until: performance.now() + 250 };
			return;
		}
		const now = ctx.currentTime;
		if (now < (due.get(name) ?? 0)) return;
		const [start, duration, spread, interval] = cues[name];
		due.set(name, now + interval);
		const pan = ctx.createStereoPanner();
		pan.pan.value = Math.min(.58, Math.max(-.58, x / 23));
		pan.connect(effects);
		const voice = function(offset: number, length: number, rate: number, volume: number) {
			const source = ctx.createBufferSource();
			source.buffer = buffer;
			source.playbackRate.value = rate;
			const gain = ctx.createGain();
			gain.gain.value = volume;
			source.connect(gain).connect(pan);
			source.start(now, offset, length);
		};
		const slot = Number.isInteger(id) && id >= 0 && id < 10 ? id : 0;
		const stride = name === 'roar' ? callStride : name === 'special' ? signatureStride : 0;
		voice(start + stride * slot, duration, 1 + spread * (2 * Math.random() - 1), 1);
		if (name === 'ultimate') voice(cues.roar[0] + callStride * slot, cues.roar[1], .85, .63);
		if (name === 'ultimate' || name === 'ko' || name === 'parry') {
			bed.gain.cancelScheduledValues(now);
			bed.gain.setTargetAtTime(.46, now, .021);
			bed.gain.setTargetAtTime(1, now + (name === 'parry' ? .09 : .41), .17);
		}
	};
	void decode(ctx, 'effects', lifetime.signal).then(function(data) {
		if (lifetime.signal.aborted || !data) return;
		bank = data;
		if (queued && queued.until > performance.now()) play(queued.name, queued.id, queued.x);
		queued = undefined;
	});

	return {
		mix, play, track,
		dispose() {
			lifetime.abort();
			request?.abort();
		},
	};
};

export const createAudio = function() {
	let ctx: AudioContext | undefined;
	let channels: ReturnType<typeof mixer> | undefined;
	let music = .6;
	let effects = .85;
	let scene: Track = 'menu';
	let stage = 0;
	let paused = false;
	let disposed = false;
	let resuming = false;
	const syncPlayback = function() {
		if (!ctx) return;
		if (paused || document.hidden) {
			void ctx.suspend().catch(function() {});
			return;
		}
		// Polling a gamepad may leave resume() pending. Retry on a real
		// gesture, including touch release on browsers that require it.
		if (ctx.state === 'running' || (resuming && navigator.userActivation?.isActive === false)) return;
		resuming = true;
		void ctx.resume().catch(function() {}).finally(function() { resuming = false; });
	};
	return {
		unlock() {
			if (disposed || typeof AudioContext !== 'function') return;
			try {
				if (!ctx) {
					ctx = new AudioContext();
					document.addEventListener('visibilitychange', syncPlayback);
				}
				syncPlayback();
				if (channels) return;
				channels = mixer(ctx);
				channels.mix(music, effects);
				void channels.track(scene, stage);
			} catch {
				// A device may refuse Web Audio until a later user gesture.
			}
		},
		mix(song: number, sounds: number) {
			music = unit(song);
			effects = unit(sounds);
			channels?.mix(music, effects);
		},
		track(name: Track, arena = 0) {
			scene = name;
			stage = Number.isInteger(arena) && arena >= 0 && arena < 5 ? arena : 0;
			void channels?.track(scene, stage);
		},
		fx(name: Sound, monsterId = 0, x = 0) {
			if (!ctx || paused || !effects || document.hidden || (ctx.state !== 'running' && !navigator.userActivation?.isActive)) return;
			channels?.play(name, monsterId, x);
		},
		pause(value: boolean) {
			paused = value;
			syncPlayback();
		},
		dispose() {
			disposed = true;
			channels?.dispose();
			if (ctx) document.removeEventListener('visibilitychange', syncPlayback);
			void ctx?.close().catch(function() {});
			channels = undefined;
			ctx = undefined;
		},
	};
};
