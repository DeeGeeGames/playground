export type Cue = 'start' | 'fire' | 'clash' | 'surge' | 'sacrifice' | 'impact' | 'win' | 'loss';

const wave = function (cycles: number) { return Math.sin(2 * Math.PI * cycles); };
const noise = function () { return Math.random() * 2 - 1; };
const thump = function (t: number, pitch: number, decay: number) {
	if (t < 0) return 0;
	return wave(pitch * t + 1.8 * (1 - Math.exp(-65 * t))) * Math.exp(-decay * t);
};
const chime = function (t: number, pitch: number) {
	if (t < 0) return 0;
	return (wave(t * pitch) + 0.24 * wave(t * pitch * 2.01)) * Math.exp(-4 * t);
};

const createMixer = function (context: AudioContext) {
	const clip = function (seconds: number, sample: (t: number) => number) {
		const buffer = context.createBuffer(1, seconds * 16000, 16000);
		const data = buffer.getChannelData(0);
		for (let i = 0; i < data.length; i++) {
			const t = i / buffer.sampleRate;
			data[i] = sample(t) * Math.min(1, t * 650, (seconds - t) * 160);
		}
		return buffer;
	};

	const cues: Record<Cue, AudioBuffer> = {
		start: clip(0.75, t => 0.36 * (chime(t, 220) + chime(t - 0.09, 330))),
		fire: clip(0.65, t => thump(t, 58, 7) + (0.5 * noise() + 0.38 * wave(890 * t - 680 * t * t)) * Math.exp(-10 * t)),
		clash: clip(0.55, t => thump(t, 86, 12) + 0.7 * noise() * Math.exp(-19 * t) + 0.18 * chime(t, 1175)),
		surge: clip(0.55, t => 0.38 * wave(220 * t + 940 * t * t) * Math.exp(-6 * t) + 0.65 * thump(t - 0.14, 88, 12)),
		sacrifice: clip(0.9, t => thump(t, 60, 8) + thump(t - 0.18, 48, 6) + 0.26 * (chime(t, 440) - chime(t, 466))),
		impact: clip(1.1, t => thump(t, 42, 4) + 0.8 * thump(t - 0.09, 56, 6) + 0.85 * noise() * Math.exp(-8 * t)),
		win: clip(1.6, t => 0.34 * (chime(t, 330) + chime(t - 0.12, 440) + chime(t - 0.24, 554) + chime(t - 0.36, 660))),
		loss: clip(1.5, t => 0.36 * (chime(t, 220) + chime(t - 0.19, 165) + chime(t - 0.38, 104)) + thump(t - 0.38, 52, 4)),
	};

	const compressor = context.createDynamicsCompressor();
	compressor.threshold.value = -13;
	compressor.knee.value = 6;
	compressor.ratio.value = 6;
	compressor.attack.value = 0.003;
	const output = context.createGain();
	output.gain.value = 0;
	compressor.connect(output).connect(context.destination);

	const play = function (buffer: AudioBuffer, loop = false) {
		const source = context.createBufferSource();
		const gain = context.createGain();
		source.buffer = buffer;
		source.loop = loop;
		gain.gain.value = loop ? 0 : 1;
		source.connect(gain).connect(compressor);
		source.onended = function () {
			source.disconnect();
			gain.disconnect();
		};
		source.start();
		return { source, gain: gain.gain };
	};

	// Smooth level and pitch transitions on the audio clock, even at low frame rates.
	const layer = function (buffer: AudioBuffer) {
		let voice: ReturnType<typeof play> | undefined;
		let level = 0;
		let rate = 1;
		return function (volume: number, speed: number) {
			const now = context.currentTime;
			if (volume <= 0) {
				if (voice) {
					voice.gain.setTargetAtTime(0, now, 0.018);
					voice.source.stop(now + 0.12);
					voice = undefined;
				}
				return;
			}
			if (!voice) {
				voice = play(buffer, true);
				voice.source.playbackRate.value = speed;
				rate = speed;
				level = 0;
			}
			if (volume !== level) voice.gain.setTargetAtTime(volume, now, 0.025);
			if (speed !== rate) voice.source.playbackRate.setTargetAtTime(speed, now, 0.045);
			level = volume;
			rate = speed;
		};
	};

	let grit = 0;
	const beam = layer(clip(2, function (t) {
		grit += 0.12 * (noise() - grit);
		return grit + 0.43 * wave(54 * t + 0.13 * wave(7 * t)) + 0.26 * wave(111 * t);
	}));
	const whine = layer(clip(2, t => 0.4 * noise() + 0.48 * wave(212 * t) + 0.35 * wave(217 * t + 0.3 * wave(12 * t))));
	const heart = layer(clip(0.72, t => thump(t, 61, 27) + 0.76 * thump(t - 0.18, 74, 30)));

	return {
		cue(name: Cue) { play(cues[name]); },
		mute(value: boolean) { output.gain.setTargetAtTime(value ? 0 : 0.56, context.currentTime, 0.008); },
		update(charge: boolean, firing: boolean, power: number, strain: number, danger: number) {
			const active = charge || firing;
			const urgency = Math.max(strain, danger * 0.75);
			beam(firing ? 0.32 + power * 0.1 : 0, 0.92 + power * 0.16);
			whine(active ? (charge ? 0.1 : 0.05) + power * 0.03 : 0, 0.8 + 0.87 * power);
			heart(active ? (urgency - 0.34) * 0.96 : 0, 0.75 + urgency * 0.94);
		},
	};
};

export const createAudio = function () {
	let context: AudioContext | undefined;
	let mixer: ReturnType<typeof createMixer> | undefined;
	let muted = false;
	let disposed = false;
	return {
		unlock() {
			if (disposed || typeof AudioContext !== 'function') return;
			try {
				context ??= new AudioContext();
				if (context.state !== 'running') void context.resume().catch(() => {});
				if (!mixer) {
					mixer = createMixer(context);
					mixer.mute(muted);
				}
			} catch {
				// Web Audio can be disabled even when the constructor is present.
				mixer = undefined;
				void context?.close().catch(() => {});
				context = undefined;
			}
		},
		cue(name: Cue) {
			if (!muted && context?.state === 'running') mixer?.cue(name);
		},
		update(charge: boolean, firing: boolean, power: number, strain: number, danger: number) {
			if (!muted && context?.state === 'running') mixer?.update(charge, firing, power, strain, danger);
		},
		mute(value: boolean) {
			if (muted === value) return;
			muted = value;
			mixer?.mute(value);
			if (value) mixer?.update(false, false, 0, 0, 0);
		},
		dispose() {
			disposed = true;
			mixer = undefined;
			void context?.close().catch(() => {});
			context = undefined;
		},
	};
};
