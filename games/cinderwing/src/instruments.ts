// Bake short, non-pitched voices once. Each playback only needs a buffer source
// and a level envelope, even when a salvo sets off several explosions at once.
const sin = function (cycles: number) { return Math.sin(cycles * 2 * Math.PI); };
const impact = function (t: number, hz: number, sweep: number, decay: number) {
	return sin(hz * t + sweep * (1 - Math.exp(-decay * t)));
};

const samples = function (ctx: AudioContext) {
	const bake = function (seconds: number, wave: (t: number, air: number, grit: number, rumble: number) => number) {
		const rate = 24000;
		const sound = ctx.createBuffer(1, Math.ceil(rate * seconds), rate);
		const data = sound.getChannelData(0);
		let mid = 0;
		let low = 0;
		for (let i = 0; i < data.length; i++) {
			const white = Math.random() * 2 - 1;
			mid += (white - mid) * 0.23;
			low += (mid - low) * 0.052;
			const fade = Math.min(1, i / 15, (data.length - i) / 240);
			data[i] = fade * wave(i / rate, white - mid, mid - low, low);
		}
		return sound;
	};

	return {
		kick: bake(0.36, function (t, air) {
			return impact(t, 48, 3.6, 56) * Math.exp(-11 * t) + air * 0.25 * Math.exp(-270 * t);
		}),
		snare: bake(0.32, function (t, air, grit) {
			const head = impact(t, 177, 1.3, 68) * Math.exp(-24 * t);
			return head * 0.7 + (air * 0.5 + grit) * Math.exp(-14 * t);
		}),
		hat: bake(0.14, function (t, air) { return air * Math.exp(-44 * t); }),
		crash: bake(1.5, function (t, air, grit) {
			return (air + grit) * (0.76 + 0.24 * sin(t * 17)) * Math.exp(-3.6 * t);
		}),
		gun: bake(0.13, function (t, air, grit) {
			const breech = impact(t, 100, 2.8, 105) + 0.34 * impact(t, 338, 6, 70);
			return (breech + grit * 1.3) * Math.exp(-34 * t) + air * Math.exp(-122 * t);
		}),
		spark: bake(0.12, function (t, air, grit) {
			return (grit + 0.44 * air + 0.5 * impact(t, 762, 7, 110)) * Math.exp(-38 * t);
		}),
		boom: bake(1.1, function (t, air, grit, rumble) {
			const crack = (air * 0.5 + grit * 1.9 + impact(t, 67, 4.7, 42)) * Math.exp(-19 * t);
			const blast = (rumble * 3.3 + grit * 0.53 + sin(t * 49) * 0.3) * Math.exp(-4.3 * t);
			return Math.tanh(crack + blast);
		}),
		jet: bake(1.5, function (t, air, grit, rumble) {
			const engines = sin(94 * t + 180 * t * t) + sin(102 * t + 180 * t * t);
			return (air * 0.12 + grit * 0.74 + rumble * 2 + engines * 0.09) * Math.min(1, t * 4) * Math.exp(-2.2 * t);
		}),
		charge: bake(0.55, function (t, air, grit) {
			const core = sin(192 * t + 1300 * t * t + 0.13 * sin(303 * t));
			return (core + grit + air * 0.14) * Math.min(1, 63 * t) * Math.exp(-6 * t);
		}),
		beam: bake(0.76, function (t, air, grit) {
			const zap = impact(t, 134, 68, 14) + 0.53 * impact(t, 67, 54, 14);
			return (zap + air * 0.24 + grit) * Math.exp(-5 * t);
		}),
	};
};

// Fundamental and upper partials. Keep a distinct register for each section,
// especially the round bass under the brighter pulse-like lead.
const partials = {
	bass: [1, 0.46, 0.23, 0.13, 0.08, 0.06],
	strings: [1, 0.38, 0.21, 0.12, 0.05, 0.035],
	brass: [1, 0.66, 0.45, 0.4, 0.19, 0.17, 0.09, 0.05],
	pulse: [1, 0.14, 0.52, 0.08, 0.21, 0, 0.1, 0, 0.06],
	keys: [1, 0.2, 0, 0.22, 0, 0.06],
	bell: [1, 0.04, 0.14, 0, 0, 0, 0.07],
};
export type Voice = keyof typeof partials;
type Sample = keyof ReturnType<typeof samples>;

export const createInstruments = function (ctx: AudioContext) {
	const bank = samples(ctx);
	const waves = new Map<Voice, PeriodicWave>();
	const waveFor = function (voice: Voice) {
		const cached = waves.get(voice);
		if (cached) return cached;
		const harmonics = [0, ...partials[voice]];
		const wave = ctx.createPeriodicWave(new Float32Array(harmonics.length), harmonics);
		waves.set(voice, wave);
		return wave;
	};

	const channel = function (output: AudioNode, delay: number) {
		const dry = ctx.createGain();
		dry.connect(output);
		// Two finite, alternating taps. Percussion and bass bypass the delay.
		const wet = ctx.createGain();
		wet.connect(dry);
		for (const tap of [1, 2]) {
			const echo = ctx.createDelay(2);
			echo.delayTime.value = delay * tap;
			const side = ctx.createStereoPanner();
			side.pan.value = tap === 1 ? 0.67 : -0.67;
			const level = ctx.createGain();
			level.gain.value = tap === 1 ? 0.24 : 0.1;
			wet.connect(echo).connect(level).connect(side).connect(dry);
		}

		const volume = function (pan: number, target: AudioNode) {
			const gain = ctx.createGain();
			if (pan === 0) {
				gain.connect(target);
			} else {
				const side = ctx.createStereoPanner();
				side.pan.value = pan;
				gain.connect(side).connect(target);
			}
			return gain;
		};

		const note = function (voice: Voice, midi: number, start: number, length: number, power: number, pan = 0) {
			const tone = ctx.createOscillator();
			tone.setPeriodicWave(waveFor(voice));
			tone.frequency.value = 440 * 2 ** ((midi - 69) / 12);
			const pluck = voice === 'keys' || voice === 'bell';
			const pad = voice === 'strings';
			const lead = voice === 'brass' || voice === 'pulse';
			const attack = Math.min(length * 0.4, pad ? 0.23 : lead ? 0.019 : 0.004);
			const release = pad ? 0.41 : pluck ? 0.14 : 0.053;
			const hold = start + length;
			const end = hold + release;
			const amp = volume(pan, pad || voice === 'bass' ? dry : wet);
			amp.gain.setValueAtTime(0, start);
			amp.gain.linearRampToValueAtTime(power, start + attack);
			amp.gain.exponentialRampToValueAtTime(power * (pluck ? 0.05 : pad ? 0.9 : 0.56), hold);
			amp.gain.linearRampToValueAtTime(0, end);
			if (lead && length > 0.18) {
				tone.detune.setValueAtTime(-38, start);
				tone.detune.linearRampToValueAtTime(0, start + 0.041);
				for (let i = 0.2; i < length; i += 0.16) {
					tone.detune.linearRampToValueAtTime(10, start + i);
					tone.detune.linearRampToValueAtTime(-10, start + i + 0.08);
				}
			}
			tone.connect(amp);
			tone.start(start);
			tone.stop(end);
		};

		const clip = function (kind: Sample, start: number, power: number, pitch = 1, pan = 0) {
			const sound = ctx.createBufferSource();
			sound.buffer = bank[kind];
			sound.playbackRate.value = pitch;
			const amp = volume(pan, dry);
			amp.gain.value = power;
			sound.connect(amp);
			sound.start(start);
		};

		return {
			clip,
			note,
			fade() { dry.gain.setTargetAtTime(0, ctx.currentTime, 0.056); },
		};
	};
	return channel;
};

export type Channel = ReturnType<ReturnType<typeof createInstruments>>;
