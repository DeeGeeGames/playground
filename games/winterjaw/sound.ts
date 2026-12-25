import { motherCalls } from './song';

export type Theme = 'title' | 'gorge' | 'fen' | 'forest' | 'mountain' | 'beach' | 'battle' | 'alpha' | 'victory' | 'defeat';
type Ambience = 'pine' | 'ridge' | 'surf';

// Playback offset, length per variation, variation count, pitch spread and
// shortest time between triggers. The effects bank is built by music/foley.py.
const bank = {
	move:   [ .15, .30, 1, .02, .04],
	select: [ .45, .70, 1, 0, .06],
	back:   [1.15, .60, 1, 0, .06],
	open:   [1.75, .90, 1, 0, .15],
	level:  [2.65, 1.7, 1, 0, .50],
	heal:   [4.35, 1.4, 1, 0, .35],
	claim:  [5.75, 3.7, 1, 0, 1],
	call:   [9.45, 3.2, 1, 0, 1],
	chorus: [9.45, 3.2, 1, .015, 1],
	answer: [9.45, 3.2, 1, .015, 1],
	chime:  [4.35, 1.4, 1, .025, .34],
	howl:   [9.45, 3.2, 1, .035, 1],
	frost:  [9.68, .86, 1, 0, .4],
	growl: [12.65, 1.1, 2, .13, .35],
	warn:  [14.85, .70, 1, .05, .22],
	bite:  [15.55, .43, 3, .12, .10],
	hit:   [16.84, .31, 3, .13, .08],
	hurt:  [17.77, .65, 2, .15, .16],
	kill:  [19.07, 1.2, 1, .05, .21],
	leap:  [20.27, .80, 1, .06, .16],
	dodge: [21.07, .47, 2, .10, .14],
	eat:   [22.01, .77, 1, .08, .23],
	drink: [22.78, .92, 1, .07, .22],
	pine:  [23.70, .23, 4, .16, .08],
	ridge: [24.62, .23, 4, .16, .08],
	surf:  [25.54, .23, 4, .16, .08],
} as const;
export type Cue = Exclude<keyof typeof bank, Ambience> | 'step' | 'sprint';

const decode = async function(ctx: AudioContext, file: string, signal: AbortSignal) {
	try {
		const response = await fetch(`./audio/${file}.mp3`, { signal });
		if (response.ok) return await ctx.decodeAudioData(await response.arrayBuffer());
	} catch {
		// Superseded tracks, missing codecs and network failures are nonfatal.
	}
	return undefined;
};

const combat = function(name: string) { return name === 'battle' || name === 'alpha'; };

const loopPlayer = function(ctx: AudioContext, bus: AudioNode) {
	const positions = new Map<string, number>();
	let loading: AbortController | undefined;
	let requested = '';
	let playing: { name: string; source: AudioBufferSourceNode; gain: GainNode; origin: number } | undefined;
	const change = async function(name: Theme | Ambience) {
		if (name === requested) return;
		requested = name;
		loading?.abort();
		if (name === playing?.name) return;
		loading = new AbortController();
		const { signal } = loading;
		const buffer = await decode(ctx, name, signal);
		if (signal.aborted) return;
		if (!buffer) {
			requested = '';
			return;
		}

		const now = ctx.currentTime;
		const fade = combat(name) || name === 'defeat' || name === 'victory' ? .081 : .31;
		const previous = playing;
		if (previous) {
			positions.set(previous.name, now - previous.origin);
			previous.gain.gain.setTargetAtTime(0, now, fade);
			previous.source.stop(now + 6 * fade);
		}

		// Keep the bar and beat across a duel. Resume exploration pieces
		// where they left off so hunts and border crossings don't reset them.
		const elapsed = previous && combat(previous.name) && combat(name)
			? now - previous.origin : positions.get(name) ?? 0;
		const source = ctx.createBufferSource();
		source.buffer = buffer;
		source.loop = true;
		source.loopStart = .25;
		source.loopEnd = buffer.duration - .25;
		const gain = ctx.createGain();
		gain.gain.value = 0;
		gain.gain.setTargetAtTime(1, now, previous ? fade : .06);
		source.connect(gain).connect(bus);
		source.start(now, .25 + elapsed % (buffer.duration - .5));
		playing = { name, source, gain, origin: now - elapsed };
	};
	return { change, dispose: function() { loading?.abort(); } };
};

const mixer = function(ctx: AudioContext) {
	const limiter = ctx.createDynamicsCompressor();
	limiter.threshold.value = -7;
	limiter.ratio.value = 12;
	limiter.knee.value = 4;
	limiter.attack.value = .003;
	limiter.release.value = .14;
	limiter.connect(ctx.destination);
	const music = ctx.createGain();
	const effects = ctx.createGain();
	const score = ctx.createGain();
	score.connect(music).connect(limiter);
	effects.connect(limiter);
	const song = loopPlayer(ctx, score);
	const weather = loopPlayer(ctx, effects);
	let ground: Ambience = 'pine';
	const theme = function(name: Theme, region?: Theme) {
		if (region && combat(name)) ground = region === 'mountain' ? 'ridge' : region === 'beach' ? 'surf' : 'pine';
		if (name === 'mountain' || name === 'gorge') ground = 'ridge';
		if (name === 'beach' || name === 'fen') ground = 'surf';
		if (name === 'forest' || name === 'title') ground = 'pine';
		void song.change(name);
		void weather.change(ground);
	};

	const life = new AbortController();
	const cooldown = new Map<Cue, number>();
	let sounds: AudioBuffer | undefined;
	let pending: { cue: Cue; until: number } | undefined;
	const play = function(cue: Cue) {
		if (!sounds) {
			pending = { cue, until: performance.now() + 350 };
			return;
		}
		const at = ctx.currentTime;
		if (at < (cooldown.get(cue) ?? 0)) return;
		const foot = cue === 'step' || cue === 'sprint';
		const [offset, length, count, spread, delay] = bank[foot ? ground : cue];
		cooldown.set(cue, at + delay);
		if (cue === 'call' || cue === 'chorus') {
			// Mother only manages two calls. Pip completes the pattern at the spring.
			const calls = cue === 'call' ? motherCalls : [1.45, 2.3, 3.15];
			for (const [i, start] of calls.entries()) {
				const voice = ctx.createBufferSource();
				voice.buffer = sounds;
				voice.playbackRate.value = cue === 'call' ? 1.14 - .04 * i : 1.48 - .09 * i;
				const gain = ctx.createGain();
				const when = at + start;
				gain.gain.setValueAtTime(0, when);
				gain.gain.linearRampToValueAtTime(cue === 'call' ? .63 : .33, when + .24);
				gain.gain.linearRampToValueAtTime(0, when + (cue === 'call' ? 1.35 : .81));
				voice.connect(gain).connect(effects);
				voice.start(when, offset + .12, 1.6);
			}
			if (cue === 'call') return;
		}
		const src = ctx.createBufferSource();
		src.buffer = sounds;
		src.playbackRate.value = (cue === 'answer' ? 1.17 : 1) + spread * (Math.random() * 2 - 1);
		if (cue === 'frost') {
			// Drop the opening of the pack howl into a short, low pulse.
			const gain = ctx.createGain();
			src.playbackRate.value = .72;
			gain.gain.setValueAtTime(0, at);
			gain.gain.linearRampToValueAtTime(.9, at + .045);
			gain.gain.linearRampToValueAtTime(0, at + 1.05);
			src.connect(gain).connect(effects);
		} else if (foot || cue === 'answer') {
			const gain = ctx.createGain();
			gain.gain.value = cue === 'answer' ? .58 : cue === 'step' ? .61 : 1;
			src.connect(gain).connect(effects);
		} else {
			src.connect(effects);
		}
		src.start(at + (cue === 'answer' ? .53 : 0), offset + Math.floor(Math.random() * count) * length, length);
		if (cue === 'chorus' || cue === 'answer' || cue === 'howl' || cue === 'claim' || cue === 'hurt' || cue === 'kill') {
			score.gain.cancelScheduledValues(at);
			score.gain.setTargetAtTime(.49, at, .026);
			score.gain.setTargetAtTime(1, at + (cue === 'chorus' ? 3.4 : cue === 'answer' || cue === 'howl' || cue === 'claim' ? 1.6 : .23), .27);
		}
	};
	void decode(ctx, 'effects', life.signal).then(function(buffer) {
		if (life.signal.aborted) return;
		sounds = buffer;
		if (pending && pending.until > performance.now()) play(pending.cue);
		pending = undefined;
	});
	return {
		theme, play,
		volume(song: number, fx: number) {
			music.gain.setTargetAtTime(song, ctx.currentTime, .018);
			effects.gain.setTargetAtTime(fx, ctx.currentTime, .018);
		},
		dispose() {
			life.abort();
			song.dispose();
			weather.dispose();
		},
	};
};

const unit = function(n: number) { return Number.isFinite(n) ? Math.max(0, Math.min(n, 1)) : 0; };

export const createSound = function() {
	let ctx: AudioContext | undefined;
	let channels: ReturnType<typeof mixer> | undefined;
	let music = .68;
	let effects = .85;
	let scene: Theme = 'title';
	let location: Theme = 'forest';
	let paused = false;
	let disposed = false;
	let resuming = false;

	// A controller-only session can spend its entire lifetime suspended.
	// Don't decode music or accumulate frozen cues until playback is possible.
	const sync = function() {
		if (!ctx || paused || ctx.state !== 'running') return;
		channels ??= mixer(ctx);
		channels.volume(music, effects);
		channels.theme(scene, location);
	};
	const resume = function() {
		if (!ctx || paused || ctx.state === 'running') return;
		// A gamepad button alone can leave resume pending. A browser gesture
		// must still be able to unlock audio after such a request.
		if (resuming && navigator.userActivation?.isActive === false) return;
		resuming = true;
		void ctx.resume().catch(function() {}).finally(function() { resuming = false; });
	};
	return {
		blocked() {
			return !paused && (music > 0 || effects > 0) && ctx?.state === 'suspended';
		},
		unlock() {
			if (disposed || paused || typeof AudioContext === 'undefined') return;
			if (!ctx) {
				try {
					ctx = new AudioContext();
				} catch {
					return;
				}
				ctx.onstatechange = sync;
				sync();
			}
			resume();
		},
		theme(name: Theme, region: Theme = name) {
			if (scene === name && location === region) return;
			location = region;
			scene = name;
			if (!paused && ctx?.state === 'running') channels?.theme(name, region);
		},
		play(cue: Cue) { if (!paused && ctx?.state === 'running') channels?.play(cue); },
		volume(song: number, fx: number) {
			music = unit(song);
			effects = unit(fx);
			channels?.volume(music, effects);
		},
		pause(value: boolean) {
			if (value === paused) return;
			paused = value;
			if (paused) void ctx?.suspend().catch(function() {});
			else if (ctx?.state === 'running') sync();
			else resume();
		},
		dispose() {
			if (disposed) return;
			disposed = true;
			channels?.dispose();
			channels = undefined;
			if (ctx) ctx.onstatechange = null;
			void ctx?.close().catch(function() {});
			ctx = undefined;
		},
	};
};
