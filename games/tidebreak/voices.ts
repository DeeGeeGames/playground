// The small drum kit is synthesized once per session. Other voices follow
// the score's envelopes live, including pick bends and late vibrato.
const sine = function (cycles: number) { return Math.sin(2 * Math.PI * cycles); };
const kit = function (ctx: AudioContext) {
	const bake = function (length: number, signal: (t: number, noise: number, treble: number) => number) {
		const buffer = ctx.createBuffer(1, Math.ceil(length * ctx.sampleRate), ctx.sampleRate);
		const data = buffer.getChannelData(0);
		let last = 0;
		for (let i = 0; i < data.length; i++) {
			const t = i / ctx.sampleRate;
			const noise = Math.random() * 2 - 1;
			data[i] = Math.tanh(signal(t, noise, noise - last)) * Math.min(1, (length - t) * 140);
			last = noise;
		}
		return buffer;
	};
	return {
		kick: bake(0.31, function (t, noise) {
			return (2.1 * sine(54 * t - 2.1 * Math.exp(-69 * t)) + 0.6 * noise * Math.exp(-250 * t)) * Math.exp(-18 * t);
		}),
		snare: bake(0.26, function (t, noise, treble) {
			const body = sine(179 * t - 0.75 * Math.exp(-50 * t)) + 0.42 * sine(331 * t);
			return 1.3 * body * Math.exp(-31 * t) + (noise + 0.42 * treble) * Math.exp(-16 * t);
		}),
		tom: bake(0.32, function (t, noise) {
			return (1.6 * sine(118 * t - 1.8 * Math.exp(-26 * t)) + noise * Math.exp(-62 * t)) * Math.exp(-14 * t);
		}),
		hat: bake(0.12, function (t, noise, treble) {
			return (treble + noise * 0.12) * Math.exp(-53 * t);
		}),
		crash: bake(1.33, function (t, noise, treble) {
			return (treble * 0.47 + noise * 0.23) * (1 + 0.14 * sine(t * 11)) * Math.exp(-4.5 * t);
		}),
		air: bake(2, function (_, noise) { return noise; }),
	};
};

const partials = {
	bass: [1, 0.54, 0.2, 0.17, 0.06, 0.095, 0.05],
	drive: [1, 0.19, 0.73, 0.21, 0.41, 0.08, 0.28, 0.17, 0.09, 0.06, 0.03],
	brass: [1, 0.7, 0.49, 0.29, 0.32, 0.19, 0.08, 0.07, 0.04],
	reed: [1, 0.055, 0.43, 0.02, 0.25, 0.025, 0.12, 0, 0.04],
	pad: [1, 0.58, 0.2, 0.12, 0.17, 0.07],
	keys: [1, 0.21, 0.055, 0.28, 0, 0, 0, 0.04],
};
type Voice = keyof typeof partials;
export const instruments = function (ctx: AudioContext) {
	const drums = kit(ctx);
	const waves = new Map<Voice, PeriodicWave>();
	const wave = function (name: Voice) {
		const cached = waves.get(name);
		if (cached) return cached;
		const spectrum = [0, ...partials[name]];
		const value = ctx.createPeriodicWave(new Float32Array(spectrum.length), spectrum);
		waves.set(name, value);
		return value;
	};

	return function (bus: AudioNode, delay: number) {
		const output = ctx.createGain();
		output.connect(bus);
		const echo = ctx.createGain();
		echo.connect(output);
		for (const tap of [1, 2]) {
			const side = ctx.createStereoPanner();
			side.pan.value = tap === 1 ? 0.56 : -0.56;
			const repeat = ctx.createDelay(2);
			repeat.delayTime.value = tap * delay;
			const level = ctx.createGain();
			level.gain.value = tap === 1 ? 0.205 : 0.105;
			echo.connect(repeat).connect(side).connect(level).connect(output);
		}

		const voiceGain = function (source: AudioNode, dest: AudioNode, pan: number) {
			const gain = ctx.createGain();
			source.connect(gain);
			if (pan === 0) gain.connect(dest);
			else {
				const side = ctx.createStereoPanner();
				side.pan.value = pan;
				gain.connect(side).connect(dest);
			}
			return gain.gain;
		};

		const note = function (name: Voice, midi: number, at: number, duration: number, volume: number, pan = 0) {
			const osc = ctx.createOscillator();
			osc.setPeriodicWave(wave(name));
			osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
			const pad = name === 'pad';
			const keys = name === 'keys';
			const lead = name === 'reed' || name === 'brass';
			const gain = voiceGain(osc, lead || keys ? echo : output, pan);
			const cutoff = at + duration;
			const end = cutoff + (pad ? 0.24 : keys ? 0.15 : 0.039);
			gain.setValueAtTime(0, at);
			gain.linearRampToValueAtTime(volume, at + (pad ? 0.115 : lead ? 0.012 : 0.004));
			gain.exponentialRampToValueAtTime(volume * (keys ? 0.105 : pad ? 0.89 : 0.57), cutoff);
			gain.linearRampToValueAtTime(0, end);
			if (lead && duration > 0.21) {
				osc.detune.setValueAtTime(-47, at);
				osc.detune.linearRampToValueAtTime(0, at + 0.043);
				for (let t = at + 0.245; t < cutoff; t += 0.17) {
					osc.detune.linearRampToValueAtTime(13, t);
					osc.detune.linearRampToValueAtTime(-13, t + 0.085);
				}
			}
			osc.start(at);
			osc.stop(end);
		};
		const drum = function (name: keyof typeof drums, at: number, volume: number, pitch = 1) {
			const src = ctx.createBufferSource();
			src.buffer = drums[name];
			src.playbackRate.value = pitch;
			voiceGain(src, output, name === 'hat' ? -0.22 : 0).value = volume;
			src.start(at);
		};

		// Sweeping filtered steam, servo whine and pitched steel body resonances.
		const sweep = function (kind: 'air' | 'sine' | 'triangle' | 'sawtooth', at: number, start: number, end: number, duration: number, volume: number, attack = 0.002, pan = 0) {
			let src: AudioScheduledSourceNode;
			let pitch: AudioParam;
			let signal: AudioNode;
			if (kind === 'air') {
				const noise = ctx.createBufferSource();
				noise.buffer = drums.air;
				const filter = ctx.createBiquadFilter();
				filter.type = 'bandpass';
				filter.Q.value = 0.74;
				noise.connect(filter);
				pitch = filter.frequency;
				src = noise;
				signal = filter;
			} else {
				const osc = ctx.createOscillator();
				osc.type = kind;
				pitch = osc.frequency;
				src = signal = osc;
			}
			const gain = voiceGain(signal, output, pan);
			pitch.setValueAtTime(start, at);
			pitch.exponentialRampToValueAtTime(end, at + duration * 0.84);
			gain.setValueAtTime(0, at);
			gain.linearRampToValueAtTime(volume, at + attack);
			gain.exponentialRampToValueAtTime(0.0001, at + duration);
			src.start(at);
			src.stop(at + duration);
		};
		return {
			note, drum, sweep,
			fade() { output.gain.setTargetAtTime(0, ctx.currentTime, 0.033); },
		};
	};
};

export type Band = ReturnType<ReturnType<typeof instruments>>;
