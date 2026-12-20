import type { Sound } from './campaign';

const cues = {
	select: [76], denied: [45, 42], undo: [71, 64],
	build: [64, 71, 76], move: [52, 59, 64], attack: [40, 39, 38],
	held: [59, 64, 67], loss: [52, 48, 47], stalled: [59, 64, 71, 76],
	counter: [64, 71, 64, 74], liberated: [64, 67, 71, 78, 83],
	won: [52, 59, 64, 67, 71, 76, 78, 83, 88], lost: [52, 47, 43, 42, 35, 28],
};

type Cue = keyof typeof cues;
type Phase = 'orders' | 'pressure' | 'menu' | 'end';

// Eight bars in E minor. The command signal (E–B–E) returns over a moving bass.
const bass = [40, 36, 43, 38, 40, 36, 33, 35];
const theme = [
	[64, 71, 76], [67, 71], [62, 67, 71], [69],
	[76, 71, 64], [72, 67], [69, 64, 59], [66, 63],
];
const beat = 0.36;

const note = function (bus: GainNode, at: number, pitch: number, length: number, level: number,
	shape: OscillatorType = 'sine', attack = 0.008) {
	const ctx = bus.context;
	const tone = ctx.createOscillator();
	const envelope = ctx.createGain();
	tone.type = shape;
	tone.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
	envelope.gain.setValueAtTime(0, at);
	envelope.gain.linearRampToValueAtTime(level, at + attack);
	envelope.gain.exponentialRampToValueAtTime(0.0001, at + length);
	tone.connect(envelope).connect(bus);
	tone.start(at);
	tone.stop(at + length);
};

const score = function (bus: GainNode, at: number, tick: number, phase: Phase) {
	const bar = Math.floor(tick / 8) % bass.length;
	const step = tick % 8;
	const root = bass[bar] ?? 40;
	if (step === 0) {
		note(bus, at, root, 4.5, 0.085, 'triangle', 0.23);
		note(bus, at, root + 7, 3.8, 0.04, 'sine', 0.35);
	}
	if (phase === 'menu') return;
	const melody = step === 1 || step === 3 || step === 5 ? theme[bar]?.[(step - 1) / 2] : undefined;
	if (melody) note(bus, at, melody, 2.1, 0.037, 'sine', 0.06);
	if (phase === 'pressure') {
		note(bus, at, root - (step % 2 ? 0 : 12), 0.32, 0.083, 'triangle');
		if (step === 6) note(bus, at, root + 19, 0.65, 0.04);
	} else if (step % 4 === 0) note(bus, at, root - 12, 0.65, 0.075);
};

export const createAudio = function () {
	let ctx: AudioContext | undefined;
	let music: GainNode | undefined;
	let effects: GainNode | undefined;
	let phase: Phase = 'orders';
	let mode: Sound = 'full';
	let volume = 100;
	let tick = 0;
	let next = 0;
	let timer = 0;

	const mix = function () {
		if (!ctx || !music || !effects) return;
		const audible = !document.hidden && mode !== 'muted' ? volume / 100 : 0;
		const playing = audible && mode === 'full' && phase !== 'end';
		music.gain.setTargetAtTime(playing ? audible * (phase === 'menu' ? 0.45 : 1) : 0, ctx.currentTime, 0.09);
		effects.gain.setTargetAtTime(audible, ctx.currentTime, 0.015);
	};
	const schedule = function () {
		if (!music || !ctx || ctx.state !== 'running' || document.hidden || mode !== 'full' || phase === 'end') return;
		next = Math.max(ctx.currentTime, next);
		while (next < ctx.currentTime + 0.16) {
			score(music, next, tick++, phase);
			next += beat;
		}
	};
	document.addEventListener('visibilitychange', mix);
	return {
		unlock() {
			if (!window.AudioContext || mode === 'muted') return;
			if (!ctx) {
				ctx = new AudioContext();
				music = ctx.createGain();
				effects = ctx.createGain();
				music.connect(ctx.destination);
				effects.connect(ctx.destination);
				mix();
				timer = window.setInterval(schedule, 85);
			}
			if (ctx.state === 'suspended' && navigator.userActivation.isActive) void ctx.resume().catch(() => {});
		},
		get blocked() {
			return mode !== 'muted' && ctx?.state === 'suspended' && !navigator.userActivation.hasBeenActive;
		},
		update(sound: Sound, level: number, scene: Phase) {
			if (mode === sound && phase === scene && level === volume) return;
			volume = level;
			if (phase === 'end') tick = 0;
			phase = scene;
			mode = sound;
			mix();
		},
		play(name: Cue) {
			if (!effects || !ctx || document.hidden || mode === 'muted' || this.blocked) return;
			const ending = name === 'won' || name === 'lost';
			const pace = ending ? 0.165 : name === 'move' ? 0.115 : 0.08;
			const length = ending ? 1.35 : name === 'select' ? 0.13 : 0.41;
			const low = name === 'attack' || name === 'lost' || name === 'loss' || name === 'denied';
			const bus = effects;
			const now = ctx.currentTime;
			cues[name].forEach(function (pitch, i) {
				const at = now + i * pace;
				note(bus, at, pitch, length, name === 'select' ? 0.06 : 0.13, low ? 'triangle' : 'sine');
				if (ending || name === 'build') note(bus, at, pitch - 12, length, 0.07, 'triangle');
			});
		},
		async dispose() {
			document.removeEventListener('visibilitychange', mix);
			window.clearInterval(timer);
			await ctx?.close();
		},
	};
};
