export type Score = 'title' | 'endless' | number;
export type Cue = 'move' | 'select' | 'back' | 'launch' | 'hit' | 'bell' | 'bumper'
	| 'burst' | 'bomb' | 'split' | 'relay' | 'catch' | 'miss' | 'win' | 'lose'
	| 'star' | 'unlock' | 'finale';

// The score renderer wraps 250 ms of music around both ends of each loop.
// Center the loop in the decoded file to tolerate codec padding and resampling.
const tracks = [
	{ name: '0', root: 55, pulses: 384, tempo: 218 },
	{ name: '1', root: 53, pulses: 384, tempo: 202 },
	{ name: '2', root: 57, pulses: 288, tempo: 206 },
	{ name: '3', root: 63, pulses: 384, tempo: 153 },
	{ name: '4', root: 60, pulses: 384, tempo: 188 },
	{ name: '5', root: 57, pulses: 384, tempo: 198 },
];
const title = { name: 'title', root: 62, pulses: 288, tempo: 186 };
const endless = { name: 'endless', root: 58, pulses: 384, tempo: 252 };
type Track = typeof title;
type Player = { source: AudioBufferSourceNode; fade: GainNode; track: Track };

const setLoop = function (source: AudioBufferSourceNode, buffer: AudioBuffer, track: Track) {
	const frames = Math.round(track.pulses * 60 * 44100 / track.tempo);
	const span = Math.min(buffer.length, Math.round(frames * buffer.sampleRate / 44100));
	const center = Math.floor((buffer.length - span) / 2);
	// MP3 and 48 kHz resampling can leave small differences in the guard
	// audio. Find a matching stereo seam within a few milliseconds.
	const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
	const radius = Math.min(192, center - 1);
	let start = center;
	let best = Infinity;
	for (let i = center - radius; i <= center + radius; ++i) {
		let error = 0;
		for (const data of channels) error += Math.abs((data[i] ?? 0) - (data[i + span] ?? 0));
		if (error < best) {
			best = error;
			start = i;
		}
	}
	source.buffer = buffer;
	source.loop = true;
	source.loopStart = start / buffer.sampleRate;
	source.loopEnd = (start + span) / buffer.sampleRate;
};

const volume = function (amount: number) {
	return Number.isFinite(amount) ? Math.max(0, Math.min(amount, 1)) : 0;
};

const mix = function (context: AudioContext) {
	const limiter = context.createDynamicsCompressor();
	limiter.threshold.value = -7;
	limiter.knee.value = 6;
	limiter.ratio.value = 12;
	limiter.attack.value = 0.003;
	limiter.release.value = 0.12;
	// A single Ring can trigger several chimes, an explosion and a win
	// before the compressor has time to react. Round only those peaks.
	const ceiling = context.createWaveShaper();
	const curve = new Float32Array(2049);
	for (let i = 0; i < curve.length; ++i) {
		const x = (i - 1024) / 1024;
		const excess = Math.max(0, Math.abs(x) - 0.75);
		curve[i] = x - Math.sign(x) * (excess - 0.2 * Math.tanh(excess / 0.2));
	}
	ceiling.curve = curve;
	limiter.connect(ceiling);
	ceiling.connect(context.destination);
	const music = context.createGain();
	const effects = context.createGain();
	music.connect(limiter);
	effects.connect(limiter);
	const air = context.createBuffer(1, context.sampleRate, context.sampleRate);
	const samples = air.getChannelData(0);
	for (let i = 0; i < samples.length; ++i) samples[i] = 2 * Math.random() - 1;
	return { context, effects, music, air };
};

// Use a major pentatonic ladder in the current piece's key. A burst can
// strike many pegs in one tick, so give simultaneous hits a single attack.
const interval = function (combo: number) {
	const index = Math.min(10, Math.max(0, Math.floor(combo) - 1));
	return ([0, 2, 4, 7, 9][index % 5] ?? 0) + Math.floor(index / 5) * 12;
};

export class Soundtrack {
	private mixer?: ReturnType<typeof mix>;
	private desired = title;
	private active: Player | undefined;
	private pending: AbortController | undefined;
	private music = 0.75;
	private effects = 0.8;
	private paused = false;
	private disposed = false;
	private resuming = false;
	private lastAttack = new Map<Cue, number>();
	private retryAt = 0;

	private readonly visibility = () => {
		const ctx = this.mixer?.context;
		if (!ctx) return;
		if (document.hidden) void ctx.suspend().catch(() => {});
		else this.unlock();
	};

	get blocked() {
		return this.mixer?.context.state === 'suspended' && !navigator.userActivation?.hasBeenActive;
	}

	unlock() {
		if (this.disposed || document.hidden || typeof AudioContext === 'undefined') return;
		if (!this.mixer) {
			try {
				this.mixer = mix(new AudioContext({ latencyHint: 'interactive' }));
			} catch {
				// Some devices refuse a context until a direct gesture.
				return;
			}
			document.addEventListener('visibilitychange', this.visibility);
			this.adjust(true);
		}
		const ctx = this.mixer.context;
		// Controller input can precede browser activation. Avoid collecting
		// pending promises while still allowing the next gesture to resume.
		if (ctx.state !== 'running' && (!this.resuming || navigator.userActivation?.isActive)) {
			this.resuming = true;
			void ctx.resume().catch(() => {}).finally(() => { this.resuming = false; });
		}
		if (!this.pending && this.active?.track !== this.desired && performance.now() >= this.retryAt) {
			void this.load(this.desired);
		}
	}

	play(score: Score) {
		const track = score === 'endless' ? endless : score === 'title' ? title : tracks[score] ?? title;
		if (this.desired === track) return;
		this.desired = track;
		this.pending?.abort();
		this.pending = undefined;
		this.retryAt = 0;
		if (this.mixer && this.active?.track !== track) void this.load(track);
	}

	private async load(track: Track) {
		if (!this.mixer || this.disposed) return;
		const { context, music } = this.mixer;
		const request = new AbortController();
		this.pending = request;
		try {
			const response = await fetch('./audio/' + track.name + '.mp3', { signal: request.signal });
			if (!response.ok) throw new Error('Music unavailable');
			const buffer = await context.decodeAudioData(await response.arrayBuffer());
			if (request.signal.aborted) return;
			const source = context.createBufferSource();
			const fade = context.createGain();
			setLoop(source, buffer, track);
			source.connect(fade);
			fade.connect(music);
			const now = context.currentTime;
			if (this.active) {
				this.active.fade.gain.setTargetAtTime(0, now, 0.115);
				this.active.source.stop(now + 0.65);
			}
			fade.gain.value = 0;
			fade.gain.setTargetAtTime(1, now, this.active ? 0.135 : 0.035);
			source.start(now, source.loopStart);
			this.active = { source, fade, track };
		} catch {
			// Keep the previous track and the effects bus alive on a failed fetch.
			if (!request.signal.aborted) this.retryAt = performance.now() + 5000;
		} finally {
			if (this.pending === request) this.pending = undefined;
		}
	}

	volume(music: number, effects: number) {
		this.music = volume(music);
		this.effects = volume(effects);
		this.adjust();
	}

	pause(paused: boolean) {
		if (paused === this.paused) return;
		this.paused = paused;
		this.adjust();
	}

	private adjust(immediate = false) {
		if (!this.mixer) return;
		const { context, music, effects } = this.mixer;
		const gain = this.music * (this.paused ? 0.19 : 0.63);
		if (immediate) {
			music.gain.value = gain;
			effects.gain.value = this.effects;
		} else {
			music.gain.setTargetAtTime(gain, context.currentTime, 0.035);
			effects.gain.setTargetAtTime(this.effects, context.currentTime, 0.012);
		}
	}

	cue(name: Cue, combo = 1) {
		if (!this.mixer || this.disposed || !this.effects || document.hidden) return;
		const { context, effects, air } = this.mixer;
		if (context.state !== 'running' && !navigator.userActivation?.isActive) return;
		const now = context.currentTime;
		if (now - (this.lastAttack.get(name) ?? -1) < 0.032) return;
		this.lastAttack.set(name, now);
		const key = this.desired.root;
		const pitch = function (semitones: number) {
			return 440 * 2 ** ((key + semitones - 69) / 12);
		};
		const envelope = function (node: AudioNode, at: number, length: number, gain: number) {
			const level = context.createGain();
			level.gain.setValueAtTime(0, at);
			level.gain.linearRampToValueAtTime(gain, at + 0.005);
			level.gain.exponentialRampToValueAtTime(0.0001, at + length);
			node.connect(level);
			level.connect(effects);
		};
		const tone = function (hz: number, endHz: number, delay: number, length: number, gain: number, shape: OscillatorType = 'sine') {
			const osc = context.createOscillator();
			const at = now + delay;
			osc.type = shape;
			osc.frequency.setValueAtTime(hz, at);
			osc.frequency.exponentialRampToValueAtTime(endHz, at + length * 0.7);
			envelope(osc, at, length, gain);
			osc.start(at);
			osc.stop(at + length);
		};
		const chime = function (step: number, delay = 0, length = 0.5, level = 0.23) {
			const hz = pitch(step);
			tone(hz, hz, delay, length, level);
			tone(hz * 2.006, hz * 2, delay, length * 0.67, level * 0.38);
			tone(hz * 3.97, hz * 3.97, delay, length * 0.27, level * 0.16);
		};
		const roll = function (steps: number[], spacing: number, sustain = 0.6) {
			steps.forEach((step, i) => chime(step, i * spacing, sustain, 0.205));
		};
		const whoosh = function (hz: number, endHz: number, length: number, gain: number) {
			const source = context.createBufferSource();
			source.buffer = air;
			const sweep = context.createBiquadFilter();
			sweep.type = 'bandpass';
			sweep.frequency.setValueAtTime(hz, now);
			sweep.frequency.exponentialRampToValueAtTime(endHz, now + length * 0.58);
			sweep.Q.value = 0.85;
			source.connect(sweep);
			envelope(sweep, now, length, gain);
			source.start(now);
			source.stop(now + length);
		};
		const rung = interval(combo);
		switch (name) {
			case 'move': chime(12, 0, 0.107, 0.105); break;
			case 'select': roll([7, 16], 0.056, 0.29); break;
			case 'back': roll([12, 4], 0.048, 0.29); break;
			case 'launch':
				whoosh(700, 5500, 0.37, 0.38);
				tone(123, 760, 0, 0.288, 0.32, 'triangle');
				break;
			case 'hit':
				tone(pitch(rung) * 1.14, pitch(rung), 0, 0.15, 0.2, 'triangle');
				chime(rung + 12, 0, 0.195, 0.123);
				break;
			case 'bell':
				chime(rung, 0, 0.82, 0.29);
				chime(rung + 12, 0.019, 0.62, 0.137);
				break;
			case 'bumper':
				tone(243, 78, 0, 0.19, 0.28, 'triangle');
				tone(530, 258, 0, 0.085, 0.1);
				break;
			case 'burst':
				whoosh(4900, 330, 0.62, 0.46);
				tone(210, 55, 0, 0.54, 0.44);
				roll([0, 7, 12, 19, 24], 0.031, 0.87);
				break;
			case 'bomb':
				tone(166, 45, 0, 0.6, 0.45, 'triangle');
				whoosh(1400, 190, 0.49, 0.68);
				break;
			case 'split': roll([4, 12, 19], 0.042, 0.48); break;
			case 'relay': roll([12, 7, 16, 19], 0.038, 0.32); break;
			case 'catch': roll([7, 12, 16, 24], 0.068); break;
			case 'miss': tone(268, 106, 0, 0.275, 0.17, 'triangle'); break;
			case 'star': chime(12 + rung, 0, 0.9, 0.26); break;
			case 'unlock': roll([0, 4, 7, 12, 16, 19], 0.073, 0.85); break;
			case 'win':
				roll([0, 7, 12, 16, 14, 19, 24], 0.102, 0.93);
				chime(0, 0.612, 1.4, 0.28);
				break;
			case 'lose': roll([12, 9, 4, 2], 0.172, 0.93); break;
			case 'finale':
				roll([0, 7, 12, 14, 16, 19, 21, 19, 16, 14, 19, 24], 0.142, 1.14);
				chime(-12, 0, 1.3);
				chime(-5, 0.852, 1.14);
				chime(0, 1.562, 1.8);
				break;
		}
	}

	dispose() {
		this.disposed = true;
		document.removeEventListener('visibilitychange', this.visibility);
		this.pending?.abort();
		this.active?.source.stop();
		this.active = undefined;
		if (this.mixer) void this.mixer.context.close().catch(() => {});
	}
}
