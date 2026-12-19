import type { Cue } from './contract';

interface Score {
	name: string;
	bpm: number;
	root: number;
}

const title = { name: 'title', bpm: 75, root: 38 };
const stages = [
	{ name: '0', bpm: 140, root: 38 },
	{ name: '1', bpm: 152, root: 40 },
	{ name: '2', bpm: 126, root: 43 },
	{ name: '3', bpm: 158, root: 45 },
];
const duel = { name: 'boss', bpm: 173, root: 37 };
const empress = { name: 'empress', bpm: 164, root: 38 };

const createMixer = function(ctx: AudioContext) {
	const limiter = ctx.createDynamicsCompressor();
	limiter.threshold.value = -9;
	limiter.knee.value = 5;
	limiter.ratio.value = 16;
	limiter.attack.value = 0.002;
	limiter.release.value = 0.13;
	limiter.connect(ctx.destination);
	const music = ctx.createGain();
	const effects = ctx.createGain();
	music.connect(limiter);
	effects.connect(limiter);
	const air = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
	const samples = air.getChannelData(0);
	for (let i = 0; i < samples.length; ++i) samples[i] = Math.random() * 2 - 1;
	return { ctx, music, effects, air };
};

type Mixer = ReturnType<typeof createMixer>;
interface Track {
	score: Score;
	source: AudioBufferSourceNode;
	fade: GainNode;
}

const playMusic = function(mixer: Mixer, score: Score, buffer: AudioBuffer): Track {
	const { ctx, music } = mixer;
	const source = ctx.createBufferSource();
	source.buffer = buffer;
	source.loop = true;
	// The renderer prints a quarter second of wrapped audio at each end.
	// Center the loop so encoder padding doesn't introduce a pause.
	const span = Math.min(buffer.duration, (score === title ? 12 : 32) * 240 / score.bpm);
	source.loopStart = (buffer.duration - span) * 0.5;
	source.loopEnd = source.loopStart + span;
	const fade = ctx.createGain();
	fade.gain.value = 0;
	fade.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.32);
	source.connect(fade).connect(music);
	source.start(ctx.currentTime, source.loopStart);
	return { score, source, fade };
};

// Pitch drops put weight behind a blow. A narrow moving band of air
// carries blade direction, with separate metal transients for contact.
const effect = function(mixer: Mixer, cue: Cue, key: number) {
	const { ctx, effects, air } = mixer;
	const now = ctx.currentTime;
	const detune = 0.94 + Math.random() * 0.12;
	const contour = function(node: AudioNode, start: number, peak: number, duration: number, attack: number) {
		const envelope = ctx.createGain();
		envelope.gain.setValueAtTime(0, start);
		envelope.gain.linearRampToValueAtTime(peak, start + attack);
		envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
		node.connect(envelope).connect(effects);
	};
	const tone = function(f: number, end: number, peak: number, duration: number, delay = 0, type: OscillatorType = 'sine') {
		const source = ctx.createOscillator();
		const start = now + delay;
		source.type = type;
		source.frequency.setValueAtTime(f, start);
		source.frequency.exponentialRampToValueAtTime(end, start + duration * 0.6);
		contour(source, start, peak, duration, 0.003);
		source.start(start);
		source.stop(start + duration);
	};
	const sweep = function(f: number, end: number, peak: number, duration: number, attack = 0.013, delay = 0) {
		const source = ctx.createBufferSource();
		source.buffer = air;
		source.loop = true;
		const start = now + delay;
		const filter = ctx.createBiquadFilter();
		filter.type = 'bandpass';
		filter.Q.value = 1.1;
		filter.frequency.setValueAtTime(f * detune, start);
		filter.frequency.exponentialRampToValueAtTime(end, start + duration * 0.52);
		source.connect(filter);
		contour(filter, start, peak, duration, attack);
		source.start(start, Math.random());
		source.stop(start + duration);
	};
	const steel = function(f: number, peak: number, duration: number, delay = 0) {
		tone(f, f * 0.991, peak, duration, delay);
		tone(f * 2.71, f * 2.7, peak * 0.51, duration * 0.6, delay);
		tone(f * 4.15, f * 4.13, peak * 0.24, duration * 0.35, delay);
	};
	const chimes = function(steps: number[], spacing: number, peak = 0.21) {
		steps.forEach(function(semitones, i) {
			const f = 440 * 2 ** ((key + 24 + semitones - 69) / 12);
			steel(f, peak, 0.78, i * spacing);
			tone(f / 2, f / 2, peak * 0.65, 0.46, i * spacing, 'triangle');
		});
	};
	const crash = function(f: number, power: number, length: number, delay = 0) {
		sweep(4500, 390, power, length * 0.56, 0.002, delay);
		sweep(1250, 85, power, length, 0.012, delay);
		tone(f * 3.4, f * 0.8, power * 0.72, length, delay, 'triangle');
		tone(f * 1.72, f * 0.5, power * 0.55, length * 1.26, delay);
	};
	switch (cue) {
		case 'jump':
			sweep(380, 1780, 0.48, 0.32, 0.029);
			tone(211, 490, 0.082, 0.23);
			break;
		case 'dash':
			sweep(1320, 180, 1.17, 0.43, 0.035);
			sweep(6200, 450, 0.37, 0.38, 0.047);
			tone(148, 65, 0.25, 0.34);
			break;
		case 'light':
			sweep(4400, 380, 0.74, 0.21, 0.026);
			sweep(1600, 210, 0.83, 0.25, 0.034);
			steel(1570 * detune, 0.071, 0.24, 0.039);
			break;
		case 'heavy':
		case 'launch':
			sweep(550, 3900, 0.96, 0.35, 0.042);
			sweep(2300, 170, 1.12, 0.42, 0.061);
			tone(168, cue === 'launch' ? 712 : 71, 0.22, 0.36, 0.046, 'triangle');
			break;
		case 'slam':
			crash(70, 1.04, 0.66);
			sweep(360, 74, 1.17, 0.88, 0.05);
			break;
		case 'hit':
			crash(116 * detune, 0.82, 0.25);
			steel(872 * detune, 0.09, 0.28);
			break;
		case 'hurt':
			crash(78, 0.89, 0.53);
			tone(271, 69, 0.24, 0.63, 0.015, 'sawtooth');
			break;
		case 'parry':
			sweep(7300, 2400, 0.78, 0.26, 0.002);
			steel(1328, 0.28, 1.4);
			steel(1992, 0.12, 0.97, 0.042);
			tone(247, 85, 0.45, 0.43);
			break;
		case 'burst':
		case 'boss':
			sweep(280, 4620, 0.86, 0.76, 0.13);
			crash(68, 1.02, 1.06, 0.14);
			steel(cue === 'burst' ? 587 : 136, 0.31, 2.75, 0.16);
			tone(163, 57, 0.28, 1.52, 0.23, 'triangle');
			break;
		case 'kill':
			sweep(2360, 225, 0.92, 0.41);
			steel(368 * detune, 0.16, 0.52);
			break;
		case 'shoot':
			sweep(2980, 532, 0.46, 0.27);
			tone(819, 294, 0.09, 0.22, 0, 'triangle');
			break;
		case 'warn':
			tone(203, 601, 0.095, 0.39, 0, 'triangle');
			steel(671, 0.082, 0.33);
			break;
		case 'clear':
			chimes([0, 7, 12, 15], 0.092);
			break;
		case 'defeat':
			crash(58, 0.82, 1.23);
			chimes([0, -2, -5, -12], 0.22);
			break;
		case 'select':
			steel(698, 0.16, 0.18);
			sweep(1600, 860, 0.31, 0.09, 0.001);
			break;
		case 'confirm':
			chimes([0, 7], 0.066);
			break;
		case 'cancel':
			chimes([0, -5], 0.059, 0.14);
			break;
		case 'reward':
			chimes([7, 10, 12, 19], 0.067);
			break;
		case 'win':
			chimes([0, 3, 7, 12, 15, 19, 24], 0.155);
			steel(294, 0.26, 3.48, 0.93);
			break;
		case 'heal':
			chimes([7, 12, 19], 0.1, 0.16);
			break;
		case 'ready':
			chimes([12, 19], 0.068, 0.13);
			break;
	}
};

export class Soundtrack {
	private mixer?: Mixer;
	private active?: Track;
	private desired: Score = title;
	private request: AbortController | undefined;
	private readonly last = new Map<Cue, number>();
	private music = 0.7;
	private effects = 0.8;
	private resuming = false;
	private disposed = false;
	private retry = 0;

	get blocked() {
		return this.mixer?.ctx.state === 'suspended' && !navigator.userActivation?.hasBeenActive;
	}

	unlock() {
		if (this.disposed || document.hidden || typeof AudioContext !== 'function') return;
		if (!this.mixer) {
			try {
				this.mixer = createMixer(new AudioContext({ latencyHint: 'interactive' }));
				this.set(this.music, this.effects);
			} catch {
				return;
			}
		}
		const ctx = this.mixer.ctx;
		if (ctx.state !== 'running' && (!this.resuming || navigator.userActivation?.isActive)) {
			this.resuming = true;
			void ctx.resume().catch(() => {}).finally(() => { this.resuming = false; });
		}
		if (!this.request && this.active?.score !== this.desired && performance.now() >= this.retry) {
			void this.load(this.mixer, this.desired);
		}
	}

	set(music: number, effects: number) {
		this.music = music;
		this.effects = effects;
		if (!this.mixer) return;
		const now = this.mixer.ctx.currentTime;
		this.mixer.music.gain.setTargetAtTime(music * 0.81, now, 0.013);
		this.mixer.effects.gain.setTargetAtTime(effects * 0.83, now, 0.013);
	}

	scene(stage: number, boss: boolean) {
		const next = stage < 0 ? title : boss ? stage === 3 ? empress : duel : stages[stage] ?? title;
		if (next === this.desired) return;
		this.desired = next;
		this.request?.abort();
		this.request = undefined;
		this.retry = 0;
		if (this.mixer && this.active?.score !== next) void this.load(this.mixer, next);
	}

	private async load(mixer: Mixer, score: Score) {
		const request = new AbortController();
		this.request = request;
		try {
			const response = await fetch('./music/' + score.name + '.mp3', { signal: request.signal });
			if (!response.ok) throw new Error('Unavailable score');
			const decoded = await mixer.ctx.decodeAudioData(await response.arrayBuffer());
			if (request.signal.aborted) return;
			const prior = this.active;
			this.active = playMusic(mixer, score, decoded);
			if (prior) {
				const now = mixer.ctx.currentTime;
				prior.fade.gain.cancelScheduledValues(now);
				prior.fade.gain.setTargetAtTime(0, now, 0.093);
				prior.source.stop(now + 0.57);
			}
		} catch {
			// Leave combat and effects available during an asset or network error.
			if (!request.signal.aborted) this.retry = performance.now() + 8000;
		} finally {
			if (this.request === request) this.request = undefined;
		}
	}

	cue(name: Cue) {
		if (!this.mixer || this.effects <= 0 || this.mixer.ctx.state !== 'running') return;
		const now = this.mixer.ctx.currentTime;
		// Collapsing simultaneous strikes prevents a crowd multiplying the level.
		if (now - (this.last.get(name) ?? -1) < 0.042) return;
		this.last.set(name, now);
		effect(this.mixer, name, this.desired.root);
	}

	suspend() {
		void this.mixer?.ctx.suspend().catch(() => {});
	}

	destroy() {
		this.disposed = true;
		this.request?.abort();
		void this.mixer?.ctx.close().catch(() => {});
	}
}
