const wave = function (cycles: number) { return Math.sin(Math.PI * 2 * cycles); };
const bell = function (t: number, pitch: number) {
	return t < 0 ? 0 : Math.min(1, t * 240) * Math.exp(-4 * t) * (wave(pitch * t) + 0.24 * wave(pitch * 2.01 * t));
};

// Bake the noise bands and pitch envelopes once. The twin guns keep their
// own stereo rhythm on the audio clock, independent of the rendered frames.
const createBank = function (context: AudioContext) {
	const sample = function (
		seconds: number,
		synth: (t: number, hiss: number, grit: number, bass: number, channel: number) => number,
		channels = 1,
	) {
		const rate = 20000;
		const buffer = context.createBuffer(channels, Math.round(seconds * rate), rate);
		for (let channel = 0; channel < channels; channel++) {
			const data = buffer.getChannelData(channel);
			let mid = 0;
			let low = 0;
			for (let i = 0; i < data.length; i++) {
				const noise = 2 * Math.random() - 1;
				mid += (noise - mid) * 0.18;
				low += (mid - low) * 0.036;
				const envelope = Math.min(1, i / 16, (data.length - i) / 180);
				data[i] = envelope * synth(i / rate, noise - mid, mid - low, low, channel);
			}
		}
		return buffer;
	};

	const engine = sample(2, function (t, _hiss, grit, bass, side) {
		const turbine = wave(52 * t) + 0.53 * wave((104 + side) * t) + 0.19 * wave((364 + side) * t);
		return turbine * 0.055 + (bass * 0.62 + grit * 0.07) * (1 + 0.34 * wave(t / 2 + side * 0.25));
	}, 2);
	const twins = sample(1.2, function (time, hiss, grit, bass, side) {
		const beat = time * 10 + side * 0.5;
		const t = (beat % 1) / 10;
		const accent = Math.floor(beat) % 3 === 0 ? 1 : 0.75;
		const knock = wave((76 + side * 15) * t + 1.6 * (1 - Math.exp(-164 * t)));
		const snap = (hiss * 0.19 + wave(740 * t) * 0.09) * Math.exp(-182 * t);
		const body = (grit * 0.38 + bass * 0.85 + knock * 0.21) * Math.exp(-37 * t);
		return accent * Math.min(1, t * 2200, (0.1 - t) * 420) * (snap + body);
	}, 2);

	const cues = {
		shoulder: sample(0.18, function (t, hiss, grit) {
			const zap = wave(270 * t + 9 * (1 - Math.exp(-62 * t)));
			return (zap * 0.18 + hiss * 0.12 + grit * 0.31) * Math.exp(-39 * t);
		}),
		missile: sample(0.42, function (t, hiss, grit, bass) {
			const jet = hiss * 0.1 + grit * 0.44 + bass + 0.09 * wave(274 * t + 950 * t * t);
			return jet * Math.min(1, 36 * t) * Math.exp(-10 * t);
		}),
		bomb: sample(0.49, function (t, hiss, grit) {
			const latch = (hiss * 0.28 + grit * 0.38 + wave(138 * t) * 0.5) * Math.exp(-65 * t);
			return latch + wave(195 * t - 150 * t * t) * 0.16 * Math.exp(-6 * t);
		}),
		impact: sample(0.63, function (t, hiss, grit, bass) {
			const crack = (hiss * 0.28 + grit * 0.62) * Math.exp(-38 * t);
			return crack + (bass * 2.4 + grit * 0.17) * Math.exp(-8 * t);
		}),
		trace: sample(0.38, t => 0.19 * (bell(t, 440) + bell(t - 0.075, 660))),
		armed: sample(0.47, t => 0.2 * (bell(t, 880) + bell(t - 0.085, 880))),
		incoming: sample(0.52, function (t, hiss, grit) {
			const whistle = wave(1400 * t - 1190 * t * t) + 0.41 * wave(1420 * t - 1180 * t * t);
			return (whistle * 0.4 + 0.3 * hiss + grit * 0.65) * t;
		}),
		barrage: sample(1.06, function (t, hiss, grit, bass) {
			const thunder = wave(45 * t + 3.2 * (1 - Math.exp(-67 * t)));
			const shock = (thunder * 0.43 + grit * 0.89 + hiss * 0.22) * Math.exp(-19 * t);
			const tail = (bass * 2.25 + grit * 0.26) * Math.exp(-4 * t);
			return shock + tail + bell(t, 161) * 0.052;
		}),
		breach: sample(0.55, t => 0.24 * wave(360 * t + 0.65 * wave(5 * t)) * Math.exp(-4 * t)),
		won: sample(1.95, t => 0.24 * (bell(t, 330) + bell(t - 0.17, 440) + bell(t - 0.34, 660) + bell(t - 0.51, 880))),
		lost: sample(1.8, t => 0.3 * (bell(t, 220) + bell(t - 0.26, 164) + bell(t - 0.54, 110))),
	};
	return { engine, twins, cues };
};

export type SoundCue = keyof ReturnType<typeof createBank>['cues'];

const createMixer = function (context: AudioContext) {
	const { engine, twins, cues } = createBank(context);
	const compressor = context.createDynamicsCompressor();
	compressor.threshold.value = -12;
	compressor.ratio.value = 9;
	compressor.knee.value = 9;
	compressor.attack.value = 0.002;
	compressor.release.value = 0.13;
	compressor.connect(context.destination);
	const voices = new Map<AudioBufferSourceNode, GainNode>();
	const next = new Map<SoundCue | 'leftShoulder', number>();
	let turbine: AudioBufferSourceNode | undefined;
	let throttle = -1;
	let ending: AudioBufferSourceNode | undefined;

	const play = function (buffer: AudioBuffer, pan: number, pitch = 1, loop = false) {
		const source = context.createBufferSource();
		const gain = context.createGain();
		const panner = context.createStereoPanner();
		source.buffer = buffer;
		source.loop = loop;
		source.playbackRate.value = pitch;
		panner.pan.value = Math.max(-1, Math.min(1, pan));
		source.connect(gain).connect(panner).connect(compressor);
		voices.set(source, gain);
		source.onended = function () {
			voices.delete(source);
			if (source === ending) ending = undefined;
			source.disconnect();
			gain.disconnect();
			panner.disconnect();
		};
		source.start();
		return source;
	};

	return {
		update(playing: boolean, muted: boolean, speed: number) {
			const active = playing && !muted;
			const now = context.currentTime;
			if (active !== Boolean(turbine) || (muted && ending)) {
				if (active || muted) ending = undefined;
				for (const [source, gain] of voices) {
					if (source === ending) continue;
					gain.gain.setTargetAtTime(0, now, 0.006);
					source.stop(now + 0.036);
				}
				next.clear();
				turbine = active ? play(engine, 0, 1, true) : undefined;
				throttle = -1;
				if (active) play(twins, 0, 1, true);
			}
			if (turbine && Math.abs(throttle - speed) > 0.01) {
				throttle = speed;
				turbine.playbackRate.setTargetAtTime(0.92 + speed * 0.73, now, 0.1);
			}
		},
		cue(kind: SoundCue, pan: number) {
			if (!turbine || context.state !== 'running') return;
			const now = context.currentTime;
			// Coalesce clustered hits on slow frames. Both shoulders can fire
			// on the same simulation step and must keep separate stereo voices.
			const track = kind === 'shoulder' && pan < 0 ? 'leftShoulder' : kind;
			if (now < (next.get(track) ?? 0)) return;
			next.set(track, now + (kind === 'breach' ? 0.78 : 0.038));
			if (kind === 'won' || kind === 'lost') {
				ending = play(cues[kind], 0);
				return;
			}
			const vary = kind === 'shoulder' || kind === 'missile' || kind === 'impact' || kind === 'barrage';
			play(cues[kind], pan, vary ? 0.89 + Math.random() * 0.21 : 1);
		},
	};
};

export const createAudio = function () {
	let context: AudioContext | undefined;
	let mixer: ReturnType<typeof createMixer> | undefined;
	let disposed = false;
	return {
		unlock() {
			if (disposed || typeof AudioContext !== 'function') return;
			try {
				context ??= new AudioContext();
				if (context.state !== 'running') void context.resume().catch(() => {});
				mixer ??= createMixer(context);
			} catch {
				// Browsers may deny Web Audio. Keep the controls usable in silence.
			}
		},
		update(playing: boolean, muted: boolean, speed: number) { mixer?.update(playing, muted, speed); },
		cue(kind: SoundCue, pan: number) { mixer?.cue(kind, pan); },
		dispose() {
			disposed = true;
			mixer = undefined;
			void context?.close().catch(() => {});
			context = undefined;
		},
	};
};
