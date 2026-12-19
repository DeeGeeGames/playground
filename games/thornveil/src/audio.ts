type Scene = 'title' | 'journey' | 'puzzle' | 'date' | 'ending';
type Cue = 'focus' | 'accept' | 'back' | 'bloom' | 'note' | 'erase' | 'solved' | 'whistle' | 'answer' | 'heart' | 'hint';

// Cello, two inner string parts, and two harp strings. Keep a common D-minor /
// F-major palette so the paths can play their own counterpoint in any scene.
const voicings = {
	dawn: [38, 45, 53, 62, 69],
	water: [34, 46, 53, 62, 65],
	pine: [43, 50, 58, 62, 69],
	rose: [41, 48, 57, 60, 65],
	wind: [36, 48, 55, 64, 67],
	ash: [33, 45, 52, 60, 67],
	light: [33, 48, 53, 57, 65],
} as const;

// Six eighths to a bar. Flute notes give the entrance, MIDI pitch and length.
type Bar = readonly [keyof typeof voicings, ...Array<readonly [number, number, number]>];
const phrases = {
	call: [
		['dawn', [1, 69, 1], [2, 74, 3], [5, 76, 1]],
		['water', [0, 77, 2.7], [3, 74, 2]],
		['rose', [0, 72, 1], [1, 69, 3], [4.5, 67, 0.5], [5, 69, 1]],
		['wind', [0, 67, 4]],
	],
	glade: [
		['pine', [0, 67, 1.6], [2, 69, 1], [3, 70, 2]],
		['dawn', [0, 69, 3], [3, 65, 1], [4, 62, 1.8]],
		['water', [2, 65, 1], [3, 70, 1.5], [4.5, 69, 0.5], [5, 67, 1]],
		['wind', [0, 64, 2], [2, 67, 3.2]],
	],
	waltz: [
		['rose', [0, 69, 2.6], [3, 72, 1], [4, 77, 2]],
		['ash', [0, 76, 1.5], [1.5, 74, 0.5], [2, 72, 3]],
		['dawn', [0.5, 69, 0.5], [1, 72, 1], [2, 74, 2], [4, 69, 2]],
		['water', [0, 65, 3.2], [4, 62, 1]],
	],
	thorns: [
		['dawn', [3, 65, 1], [4, 64, 1], [5, 62, 1]],
		['wind', [0, 67, 4.5]],
		['water', [1, 70, 1], [2, 69, 2], [4, 65, 2]],
		['ash', [0, 64, 2], [2, 60, 2]],
	],
	vow: [
		['water', [0, 74, 2], [2, 77, 1], [3, 81, 2.4]],
		['light', [0, 79, 1], [1, 77, 3.5]],
		['pine', [0, 74, 1.5], [1.5, 72, 0.5], [2, 70, 1], [3, 69, 1], [4, 67, 2]],
		['dawn', [0, 69, 4.6]],
	],
	home: [
		['pine', [1, 70, 1], [2, 74, 2], [4, 72, 1], [5, 70, 1]],
		['wind', [0, 67, 2], [2, 72, 1], [3, 76, 2.8]],
		['rose', [0, 77, 2.5], [3, 72, 2], [5, 69, 1]],
		['rose', [0, 65, 4.5]],
	],
} as const satisfies Record<string, readonly Bar[]>;

const score = {
	title: { eighth: 0.38, level: 1, order: ['call', 'glade', 'vow', 'home'] },
	journey: { eighth: 0.34, level: 0.83, order: ['glade', 'call', 'waltz', 'thorns', 'home'] },
	puzzle: { eighth: 0.47, level: 0.67, order: ['thorns', 'glade', 'call', 'waltz', 'home', 'vow'] },
	date: { eighth: 0.43, level: 0.87, order: ['waltz', 'vow', 'call', 'home'] },
	ending: { eighth: 0.36, level: 1, order: ['vow', 'home', 'call', 'waltz', 'vow', 'home'] },
} as const;

const trail = [62, 65, 67, 69, 72, 74, 77, 79, 81, 79, 77, 74, 72, 69, 67, 65];
const rate = function (note: number) { return 2 ** ((note - 69) / 12); };
const noise = function () { return Math.random() * 2 - 1; };

const createMixer = function (ctx: AudioContext, song: number, fx: number) {
	const output = ctx.createDynamicsCompressor();
	output.threshold.value = -12;
	output.knee.value = 9;
	output.ratio.value = 7;
	output.attack.value = 0.003;
	output.release.value = 0.23;
	output.connect(ctx.destination);

	// A shared stereo impulse with a short predelay and a darkening decay.
	const room = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * 1.42), ctx.sampleRate);
	for (let side = 0; side < 2; side++) {
		const data = room.getChannelData(side);
		let air = 0;
		for (let i = Math.floor(ctx.sampleRate * 0.023); i < data.length; i++) {
			const t = i / data.length;
			air += (noise() - air) * (0.6 - 0.53 * t);
			data[i] = air * (1 - t) * (1 - t) * (1 - t);
		}
	}
	const bus = function (amount: number, initial: number) {
		const input = ctx.createGain();
		const level = ctx.createGain();
		const reverb = ctx.createConvolver();
		const wet = ctx.createGain();
		reverb.buffer = room;
		wet.gain.value = amount;
		level.gain.value = initial;
		input.connect(reverb).connect(wet).connect(level);
		input.connect(level).connect(output);
		return { input, volume: level.gain };
	};
	const music = bus(0.62, song);
	const effects = bus(0.43, fx);

	// Bake two plucked attacks once at A4. Upper partials die away before
	// the fundamental. The glass has a second, slightly offset resonance.
	const sample = function (glass: boolean) {
		const buffer = ctx.createBuffer(1, 24000, 16000);
		const data = buffer.getChannelData(0);
		for (let i = 0; i < data.length; i++) {
			const age = i / buffer.sampleRate;
			const phase = 2 * Math.PI * 440 * age;
			const fall = Math.exp(-3.7 * age);
			const shine = glass
				? 0.3 * Math.sin(phase * 2.007) + 0.14 * Math.sin(phase * 4.15) * fall
				: 0.4 * Math.sin(phase * 2.001) + 0.28 * Math.sin(phase * 3.003) * fall;
			const pick = noise() * Math.max(0, 0.11 - age * 6);
			const envelope = fall * Math.min(1, age * 350, (1.5 - age) * 15);
			data[i] = (0.73 * Math.sin(phase) + shine * fall + pick) * envelope;
		}
		return buffer;
	};
	const harp = sample(false);
	const crystal = sample(true);
	const strings = ctx.createPeriodicWave(new Float32Array(10), [0, 1, 0.58, 0.39, 0.18, 0.16, 0.11, 0.065, 0.045, 0.021]);
	const flute = ctx.createPeriodicWave(new Float32Array(5), [0, 1, 0.14, 0.085, 0.02]);
	const connect = function (source: AudioNode, target: AudioNode, pan: number) {
		const balance = ctx.createStereoPanner();
		balance.pan.value = pan;
		const gain = ctx.createGain();
		source.connect(gain).connect(balance).connect(target);
		return gain.gain;
	};
	const pluck = function (target: AudioNode, buffer: AudioBuffer, note: number, at: number, level: number, pan: number, length = 2.4) {
		const source = ctx.createBufferSource();
		source.buffer = buffer;
		source.playbackRate.value = rate(note);
		const gain = connect(source, target, pan);
		gain.setValueAtTime(level, at);
		gain.setTargetAtTime(0, at + length * 0.55, length * 0.05);
		source.start(at);
		source.stop(at + length);
	};
	const sing = function (target: AudioNode, wave: PeriodicWave, note: number, at: number, length: number, level: number, pan: number) {
		const voice = ctx.createOscillator();
		voice.setPeriodicWave(wave);
		voice.frequency.value = 440 * rate(note);
		const solo = wave === flute;
		const attack = Math.min(length * 0.35, solo ? 0.105 : 0.75);
		const detune = solo ? 0 : pan * 10;
		voice.detune.setValueAtTime(solo ? -24 : detune, at);
		voice.detune.linearRampToValueAtTime(detune, at + attack);
		// A little vibrato after the note has had time to speak.
		const depth = solo ? 9 : 3;
		for (let i = 1; i * 0.105 + attack < length; i++) {
			voice.detune.linearRampToValueAtTime(detune + (i % 2 ? depth : -depth), at + attack + i * 0.105);
		}
		const gain = connect(voice, target, pan);
		gain.setValueAtTime(0, at);
		gain.linearRampToValueAtTime(level, at + attack);
		gain.linearRampToValueAtTime(level * 0.73, at + length * (solo ? 0.72 : 0.63));
		gain.linearRampToValueAtTime(0, at + length);
		voice.start(at);
		voice.stop(at + length);
	};

	// Leaves under the orchestra, with a slow gust that swells and recedes.
	const wind = ctx.createBufferSource();
	wind.buffer = ctx.createBuffer(1, 72000, 16000);
	const leaves = wind.buffer.getChannelData(0);
	for (let i = 0; i < leaves.length; i++) leaves[i] = noise();
	wind.loop = true;
	const filter = ctx.createBiquadFilter();
	filter.type = 'bandpass';
	filter.frequency.value = 850;
	filter.Q.value = 0.72;
	const breeze = ctx.createOscillator();
	breeze.frequency.value = 0.086;
	const swell = ctx.createGain();
	swell.gain.value = 410;
	breeze.connect(swell).connect(filter.frequency);
	wind.connect(filter);
	connect(filter, music.input, 0.18).value = 0.025;
	breeze.start();
	wind.start();

	// Only after the final knot is unpicked can the firebird and the finch
	// answer one another from opposite sides of the oak.
	const birdsong = function (at: number, pan: number, transpose: number) {
		for (const [i, pitch] of [74, 77, 81, 77].entries()) {
			const start = at + i * 0.15;
			const hz = 440 * rate(pitch + transpose);
			const voice = ctx.createOscillator();
			voice.frequency.setValueAtTime(hz * 0.86, start);
			voice.frequency.exponentialRampToValueAtTime(hz, start + 0.062);
			voice.frequency.exponentialRampToValueAtTime(hz * 0.94, start + 0.13);
			const gain = connect(voice, music.input, pan);
			gain.setValueAtTime(0, start);
			gain.linearRampToValueAtTime(0.025, start + 0.038);
			gain.linearRampToValueAtTime(0, start + 0.13);
			voice.start(start);
			voice.stop(start + 0.13);
		}
	};

	const measure = function (scene: Scene, grove: number, bar: number, at: number) {
		const { eighth, level, order } = score[scene];
		const phrase = Math.floor(bar / 4);
		const offset = scene === 'puzzle' || scene === 'journey' ? grove : 0;
		const passage = order[(phrase + offset) % order.length] ?? 'call';
		const [harmony, ...melody] = phrases[passage][bar % 4] ?? phrases.call[0];
		const [bass, low, mid, high, top] = voicings[harmony];
		const span = eighth * 6;
		const playLead = scene !== 'puzzle' || phrase % 3 === 1;
		sing(music.input, strings, bass, at, span + 0.65, 0.082 * level, -0.07);
		for (const [i, pitch] of [low, mid, high].entries()) {
			const pan = 0.23 + i * 0.19;
			sing(music.input, strings, pitch, at, span + 0.94, 0.033 * level, -pan);
			sing(music.input, strings, pitch, at + 0.035, span + 0.85, 0.028 * level, pan);
		}
		const figure = (bar + grove) % 2
			? [bass + 12, mid, high, top, high, mid]
			: [bass + 12, low + 12, high, mid + 12, top, high];
		for (const [i, pitch] of figure.entries()) {
			if (scene === 'puzzle' && (i === 1 || i === 4)) continue;
			if (scene === 'date' && i === 5) continue;
			const accent = i === 0 ? 0.14 : i === 3 ? 0.105 : 0.068;
			pluck(music.input, harp, pitch, at + i * eighth + Math.random() * 0.018, accent * level, (i - 2) * 0.15);
		}
		if (playLead) {
			for (const [beat, note, duration] of melody) {
				const volume = duration < 1 ? 0.046 : 0.071;
				sing(music.input, flute, note, at + beat * eighth, duration * eighth + 0.04, volume * level, 0.17);
			}
		}
		if (scene === 'ending' || (bar + grove) % 5 === 3) {
			pluck(music.input, crystal, top + 12, at + 3.5 * eighth, 0.042 * level, -0.6);
			pluck(music.input, crystal, high + 12, at + 4.5 * eighth, 0.034 * level, 0.63);
		}
		if (scene === 'ending' && bar % 12 === 0) {
			birdsong(at + 0.13, -0.61, 12);
			birdsong(at + 1.12, 0.65, 19);
		}
		return span;
	};

	const recent = new Map<Cue, number>();
	const play = function (cue: Cue, step: number) {
		const now = ctx.currentTime;
		if (now - (recent.get(cue) ?? -1) < (cue === 'note' ? 0.036 : 0.065)) return;
		recent.set(cue, now);
		const chime = function (notes: readonly number[], spacing: number, volume: number, length = 1.6) {
			for (const [i, note] of notes.entries()) {
				pluck(effects.input, crystal, note, now + i * spacing, volume, (i % 2 ? -1 : 1) * 0.22, length);
			}
		};
		switch (cue) {
			case 'focus': chime([74], 0, 0.059, 0.115); break;
			case 'accept': chime([69, 76], 0.069, 0.13, 0.52); break;
			case 'back': chime([67, 62], 0.057, 0.09, 0.44); break;
			case 'bloom': chime([74, 77, 81], 0.082, 0.143); break;
			case 'note': {
				const note = trail[Math.abs(Math.trunc(step)) % trail.length] ?? 62;
				pluck(effects.input, harp, note, now, 0.148, (note - 72) * 0.034, 0.65);
				break;
			}
			case 'erase': pluck(effects.input, harp, 50, now, 0.085, 0, 0.17); break;
			case 'hint': chime([81, 74, 79, 77], 0.106, 0.101); break;
			case 'heart':
				chime([65, 72, 77, 79, 81], 0.124, 0.11);
				sing(effects.input, flute, 69, now + 0.12, 1.5, 0.09, 0.04);
				break;
			case 'answer':
				sing(effects.input, flute, 74, now + 0.12, 0.68, 0.12, -0.22);
				break;
			case 'whistle':
				sing(effects.input, flute, 81, now + 0.32, 0.28, 0.12, 0.23);
				sing(effects.input, flute, 86, now + 0.65, 0.61, 0.11, 0.23);
				break;
			case 'solved':
				for (const [i, note] of [41, 48, 57, 60, 65, 69].entries()) {
					sing(effects.input, strings, note, now + 0.034 * i, 2.7, 0.094, (i - 2) * 0.17);
				}
				chime([53, 60, 65, 69, 72, 77, 81, 84], 0.088, 0.17);
				sing(effects.input, flute, 77, now + 0.52, 1.46, 0.082, -0.12);
				break;
		}
	};
	return {
		measure, play,
		volumes(song: number, fx: number) {
			music.volume.setTargetAtTime(song, ctx.currentTime, 0.025);
			effects.volume.setTargetAtTime(fx, ctx.currentTime, 0.025);
		},
	};
};

export const createAudio = function () {
	let context: AudioContext | undefined;
	let mixer: ReturnType<typeof createMixer> | undefined;
	let scheduler: number | undefined;
	let disposed = false;
	let current: Scene = 'title';
	let wood = 0;
	let song = 0.7;
	let fx = 0.8;
	const bars: Record<Scene, number> = { title: 0, journey: 0, puzzle: 0, date: 0, ending: 0 };
	let next = 0;

	// Schedule full bars on the audio clock. A screen change takes effect
	// on the next downbeat without cutting the previous harmony's release.
	const schedule = function () {
		if (!mixer || !context || document.hidden || context.state !== 'running' || !song) return;
		const now = context.currentTime;
		if (next > now + 0.24) return;
		const at = Math.max(now + 0.016, next);
		next = at + mixer.measure(current, wood, bars[current]++, at);
	};
	const visibility = function () {
		if (!context) return;
		if (document.hidden) void context.suspend().catch(() => {});
		else void context.resume().catch(() => {});
	};
	const close = function () {
		document.removeEventListener('visibilitychange', visibility);
		window.clearInterval(scheduler);
		void context?.close().catch(() => {});
		context = undefined;
		mixer = undefined;
	};
	return {
		unlock() {
			if (disposed || document.hidden || typeof AudioContext !== 'function') return;
			try {
				context ??= new AudioContext({ latencyHint: 'interactive' });
				if (context.state !== 'running') void context.resume().catch(() => {});
				if (mixer) return;
				mixer = createMixer(context, song, fx);
				document.addEventListener('visibilitychange', visibility);
				scheduler = window.setInterval(schedule, 120);
				schedule();
			} catch {
				// Some embedded players deny audio, even inside a user gesture.
				close();
			}
		},
		scene(name: Scene, grove: number) {
			if (name === 'ending' && current !== name) bars.ending = 0;
			current = name;
			wood = grove;
		},
		volumes(music: number, effects: number) {
			song = music;
			fx = effects;
			mixer?.volumes(song, fx);
		},
		play(cue: Cue, step = 0) {
			if (!document.hidden && fx && context?.state === 'running') mixer?.play(cue, step);
		},
		dispose() {
			disposed = true;
			close();
		},
	};
};
