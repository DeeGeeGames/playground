const cycle = Math.PI * 2;

// Bake the transients, pitch falls and thunder tails once. Even at full fire
// a report only needs a buffer source, a level and a stereo position.
const createBank = function (context: AudioContext) {
	const sample = function (
		duration: number,
		wave: (time: number, crack: number, roar: number, rumble: number) => number,
		channels = 1,
		sampleRate = 24000,
	) {
		const buffer = context.createBuffer(channels, duration * sampleRate, sampleRate);
		for (let channel = 0; channel < channels; channel++) {
			const data = buffer.getChannelData(channel);
			let body = 0;
			let bass = 0;
			for (let i = 0; i < data.length; i++) {
				const noise = Math.random() * 2 - 1;
				body += (noise - body) * 0.23;
				bass += (body - bass) * 0.034;
				const envelope = Math.min(1, i / 26, (data.length - i) / 320);
				data[i] = envelope * wave(i / sampleRate, noise - body, body - bass, bass);
			}
		}
		return buffer;
	};

	const report = function (heavy: boolean) {
		const length = heavy ? 0.78 : 0.21;
		return sample(length, function (t, crack, roar, rumble) {
			const phase = cycle * ((heavy ? 47 : 92) * t + 2.6 * (1 - Math.exp(-t * 72)));
			const punch = Math.sin(phase) + Math.sin(phase * 1.97) * 0.34;
			const attack = (crack * 0.48 + roar * 1.1) * Math.exp(-t * 130);
			const tail = (roar * 0.42 + rumble * 1.9) * Math.exp(-5 * t / length);
			return Math.tanh(attack + punch * 0.63 * Math.exp(-10 * t / length) + tail);
		});
	};
	const impact = function (length: number) {
		return sample(length, function (t, crack, roar, rumble) {
			const debris = (crack * 0.14 + roar * 0.77) * Math.exp(-20 * t / length);
			const swell = 1 - Math.exp(-t * 70);
			return debris + swell * (rumble * 3 + roar * 0.21) * Math.exp(-4.5 * t / length);
		});
	};
	return {
		storm: sample(5, function (t, _crack, roar, rumble) {
			const engine = Math.sin(cycle * 43 * t) + Math.sin(cycle * 44.4 * t) * 0.48;
			const wind = (rumble * 0.63 + roar * 0.059) * (1 + Math.sin(cycle * t / 5) * 0.26);
			return engine * 0.042 + wind;
		}, 2, 8000),
		shot: report(false),
		volley: report(true),
		burst: impact(0.31),
		thunder: impact(1.34),
		breach: sample(0.47, function (t, _crack, roar, rumble) {
			const alarm = Math.sin(cycle * (325 - 235 * t) * t);
			return alarm * 0.43 * Math.exp(-t * 6) + (rumble * 2 + roar) * Math.exp(-t * 14);
		}),
		ready: sample(0.53, function (t) {
			const chime = function (time: number, frequency: number) {
				return Math.sin(cycle * frequency * time) * Math.exp(-time * 12);
			};
			return chime(t, 622) * 0.48 + (t > 0.095 ? chime(t - 0.095, 932) * 0.65 : 0);
		}),
	};
};

type Cue = keyof ReturnType<typeof createBank>;

const createMixer = function (context: AudioContext) {
	const bank = createBank(context);
	const limiter = context.createDynamicsCompressor();
	limiter.threshold.value = -12;
	limiter.knee.value = 8;
	limiter.ratio.value = 10;
	limiter.attack.value = 0.002;
	limiter.release.value = 0.14;
	const master = context.createGain();
	master.gain.value = 0;
	limiter.connect(master).connect(context.destination);
	const voices = new Set<AudioBufferSourceNode>();
	const next = new Map<Cue, number>();
	let playing = false;

	// Sample the dense streams independently so a cluster of hits can never
	// drown out the travelling broadside or block a warning.
	const play = function (cue: Cue, interval: number, volume: number, pan = 0, pitch = 1) {
		if (!playing || (context.state !== 'running' && cue !== 'storm')) return;
		const now = context.currentTime;
		if (now < (next.get(cue) ?? 0)) return;
		next.set(cue, now + interval);
		const source = context.createBufferSource();
		const level = context.createGain();
		const stereo = context.createStereoPanner();
		source.buffer = bank[cue];
		source.loop = cue === 'storm';
		source.playbackRate.value = pitch;
		level.gain.value = volume;
		stereo.pan.value = pan;
		source.connect(level).connect(stereo).connect(limiter);
		voices.add(source);
		source.onended = function () {
			voices.delete(source);
			source.disconnect();
			level.disconnect();
			stereo.disconnect();
		};
		source.start();
	};
	const enable = function (value: boolean) {
		if (value === playing) return;
		playing = value;
		master.gain.setTargetAtTime(playing ? 0.67 : 0, context.currentTime, 0.008);
		if (playing) play('storm', 0, 0.49);
		else {
			for (const voice of voices) voice.stop(context.currentTime + 0.05);
			voices.clear();
			next.clear();
		}
	};
	return { play, enable };
};

export const createSound = function () {
	let context: AudioContext | undefined;
	let mixer: ReturnType<typeof createMixer> | undefined;
	let active = false;
	let muted = false;
	let disposed = false;
	const sync = function () { mixer?.enable(active && !muted); };
	return {
		unlock: function () {
			if (disposed || typeof AudioContext !== 'function') return;
			try {
				context ??= new AudioContext();
				if (context.state !== 'running') void context.resume().catch(() => {});
				mixer ??= createMixer(context);
				sync();
			} catch {
				// Keep the game playable when the browser blocks Web Audio.
			}
		},
		setMuted: function (value: boolean) { muted = value; sync(); },
		setActive: function (value: boolean) { active = value; sync(); },
		fire: function (position: number, heavy: boolean) {
			const pan = 0.73 - position * 1.46;
			const pitch = 1.04 - position * 0.17 + Math.random() * 0.16;
			if (heavy) mixer?.play('volley', 0.064, 0.78 - position * 0.19, pan, pitch);
			else mixer?.play('shot', 0.034 + Math.random() * 0.019, 0.31 - position * 0.16, pan, pitch);
		},
		impact: function (x: number, heavy: boolean, kills: number) {
			const pan = (x - 0.5) * 1.62;
			const pitch = 0.84 + Math.random() * 0.29;
			if (heavy) mixer?.play('thunder', 0.13, 0.52, pan, pitch);
			else if (kills > 0) mixer?.play('burst', 0.075, Math.min(0.36, 0.2 + kills * 0.018), pan, pitch);
		},
		breach: function () { mixer?.play('breach', 0.8, 0.53); },
		ready: function () { mixer?.play('ready', 0.6, 0.29); },
		dispose: async function () {
			disposed = true;
			mixer?.enable(false);
			mixer = undefined;
			await context?.close().catch(() => {});
			context = undefined;
		},
	};
};
