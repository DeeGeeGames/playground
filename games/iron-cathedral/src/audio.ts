export interface AudioFrame {
	playing: boolean;
	muted: boolean;
	rigs: readonly { pan: number; firing: boolean; alive: boolean }[];
	kills: number;
	integrity: number;
	remaining: number;
	outcome: 'won' | 'lost' | null;
	spread: boolean;
}

const wave = function (cycles: number) { return Math.sin(2 * Math.PI * cycles); };
const noise = function () { return Math.random() * 2 - 1; };
const bell = function (pitch: number, age: number) {
	return age < 0 ? 0 : (wave(pitch * age) + 0.25 * wave(pitch * 2.01 * age)) * Math.exp(-3 * age);
};

const createMixer = function (context: AudioContext) {
	// Bake the rhythms once. Sustained fire stays in time even on a slow frame,
	// and needs no per-shot nodes, timers or main-thread scheduling.
	const clip = function (seconds: number, sample: (t: number) => number, rate = 16000) {
		const buffer = context.createBuffer(1, Math.round(rate * seconds), rate);
		const data = buffer.getChannelData(0);
		for (let i = 0; i < data.length; i++) data[i] = sample(i / buffer.sampleRate);
		return buffer;
	};
	const volley = function (index: number) {
		const player = index <= 0;
		const interval = player ? 0.112 : 0.069 + (index * 7 % 11) * 0.005;
		const pitch = player ? 64 : 93 + index * 12;
		let grit = 0;
		return clip(interval * 3, function (time) {
			// Stagger the twins by half a beat. Each ally has its own accent and register.
			const phase = time / interval + (index === -1 ? 0.5 : 0);
			const t = (phase % 1) * interval;
			const accent = player || (Math.floor(phase) + index) % 3 === 0 ? 1 : 0.56;
			grit += (noise() - grit) * (player ? 0.27 : 0.43);
			const body = wave(pitch * t + 1.7 * (1 - Math.exp(-190 * t)));
			const crack = (noise() * 0.35 + wave(pitch * 9 * t) * 0.18) * Math.exp(-195 * t);
			const tail = (grit * 0.92 + body * 0.57) * Math.exp(-36 * t);
			return accent * (crack + tail) * Math.min(1, t * 1400, (interval - t) * 500);
		});
	};

	let rumble = 0;
	const turbine = clip(2, function (t) {
		rumble += (noise() - rumble) * 0.024;
		return rumble + 0.21 * wave(55 * t) + 0.09 * wave(110 * t + 0.3 * wave(t)) + 0.16 * wave(37 * t);
	}, 8000);
	const swarm = clip(2, function (t) {
		const whine = wave(213 * t + 19 * wave(0.5 * t)) + wave(229 * t + 12 * wave(t));
		return 0.21 * whine * (1 + 0.44 * wave(17 * t)) + 0.11 * noise();
	}, 8000);
	const shatter = clip(0.12, t => (noise() + 0.5 * wave(1580 * t - 2200 * t * t)) * Math.exp(-43 * t));
	const strike = clip(0.45, t => (0.8 * wave(82 * t + 1.2 * (1 - Math.exp(-95 * t))) +
		0.36 * wave(328 * t) + noise() * Math.exp(-38 * t)) * Math.exp(-13 * t));
	const collapse = clip(1.2, function (t) {
		// Falling whine, tearing metal, then the low impact of the wreck.
		const shear = (wave(680 * t - 430 * t * t) * 0.46 + noise() * 0.63) * Math.min(1, t * 200);
		const hit = t - 0.19;
		const crash = hit < 0 ? 0 : wave(42 * hit + 3 * (1 - Math.exp(-28 * hit))) + 0.39 * noise();
		return shear * Math.exp(-6 * t) + crash * Math.exp(-5 * hit);
	});
	const clear = clip(1.9, t => bell(220, t) + bell(330, t - 0.16) + bell(440, t - 0.32), 8000);

	const mix = context.createGain();
	const room = context.createDelay();
	const reflection = context.createBiquadFilter();
	const echo = context.createGain();
	room.delayTime.value = 0.146;
	reflection.frequency.value = 1550;
	echo.gain.value = 0.28;
	mix.connect(room).connect(reflection).connect(echo).connect(room);
	const output = context.createDynamicsCompressor();
	output.threshold.value = -12;
	output.knee.value = 8;
	output.ratio.value = 8;
	output.attack.value = 0.002;
	mix.connect(output);
	echo.connect(output);
	output.connect(context.destination);

	const play = function (buffer: AudioBuffer, volume: number, pan: number, speed = 1, loop = false) {
		const source = context.createBufferSource();
		const gain = context.createGain();
		const panner = context.createStereoPanner();
		source.buffer = buffer;
		source.loop = loop;
		source.playbackRate.value = speed;
		gain.gain.value = volume;
		panner.pan.value = pan;
		source.connect(gain).connect(panner).connect(mix);
		source.start();
		return { source, gain: gain.gain, pan: panner.pan };
	};

	const loop = function (buffer: AudioBuffer) {
		let voice: ReturnType<typeof play> | undefined;
		let level = 0;
		let position = 0;
		return function (volume: number, pan = 0) {
			const now = context.currentTime;
			if (!volume) {
				if (voice) {
					voice.gain.setTargetAtTime(0, now, 0.008);
					voice.source.stop(now + 0.05);
					voice = undefined;
				}
				return;
			}
			if (!voice) {
				voice = play(buffer, 0, pan, 1, true);
				level = 0;
				position = pan;
			}
			if (level !== volume) {
				voice.gain.setTargetAtTime(volume, now, 0.009);
				level = volume;
			}
			if (Math.abs(pan - position) > 0.005) {
				voice.pan.setTargetAtTime(pan, now, 0.025);
				position = pan;
			}
		};
	};

	const engine = loop(turbine);
	const buzz = loop(swarm);
	const twin = loop(volley(-1));
	const guns = Array.from({ length: 12 }, (_, index) => ({ fire: loop(volley(index)), alive: true }));
	let active = false;
	let audible = true;
	let outcome: AudioFrame['outcome'] = null;
	let ending: AudioBufferSourceNode | undefined;
	let kills = 0;
	let integrity = 100;
	let lastHit = -1;
	let lastStrike = -1;

	return function (frame: AudioFrame) {
		const now = context.currentTime;
		// A gamepad start may leave audio locked until the next key or tap.
		// Discard events while locked instead of replaying a backlog on unlock.
		const soundOn = context.state === 'running' && !frame.muted && (frame.playing || frame.outcome !== null);
		const playing = soundOn && !frame.outcome;
		const width = frame.spread ? 0.58 : 0.15;
		for (const [index, gun] of guns.entries()) {
			const rig = frame.rigs[index];
			if (!rig) {
				gun.fire(0);
				if (index === 0) twin(0);
				continue;
			}
			if (active && playing && gun.alive && !rig.alive) {
				play(collapse, 0.47, rig.pan, 0.89 + index * 0.02);
			}
			gun.alive = rig.alive;
			const firing = playing && rig.firing && rig.alive;
			if (index === 0) {
				gun.fire(firing ? 0.38 : 0, -width);
				twin(firing ? 0.38 : 0, width);
			} else {
				const distance = Math.min(index, guns.length - index);
				gun.fire(firing ? 0.21 - 0.016 * distance : 0, rig.pan);
			}
		}
		engine(playing ? 0.15 : 0);
		const urgency = Math.floor(Math.max(0, 90 - frame.remaining) / 3);
		buzz(playing ? 0.022 + urgency * 0.003 : 0);

		if (active && playing) {
			if (frame.kills > kills && now - lastHit > 0.065) {
				play(shatter, 0.098, noise() * 0.45, 1 + noise() * 0.29);
				lastHit = now;
			}
			// Group the constant trickle through open lanes into a reactor
			// heartbeat that accelerates as the last reserves drain.
			if (frame.integrity < integrity && now - lastStrike > 0.28 + frame.integrity * 0.005) {
				play(strike, 0.35, 0, 1 + noise() * 0.04);
				lastStrike = now;
			}
		}
		if (audible !== soundOn) {
			audible = soundOn;
			mix.gain.setTargetAtTime(audible ? 1 : 0, now, 0.01);
			echo.gain.setTargetAtTime(audible ? 0.28 : 0, now, 0.01);
		}
		if (frame.outcome !== outcome) {
			ending?.stop();
			ending = undefined;
			if (audible && frame.outcome === 'won') ending = play(clear, 0.21, 0).source;
			if (audible && frame.outcome === 'lost') ending = play(collapse, 0.49, 0, 0.63).source;
		}
		active = playing;
		outcome = frame.outcome;
		kills = frame.kills;
		integrity = frame.integrity;
	};
};

export const createAudio = function () {
	let context: AudioContext | undefined;
	let updateMix: ReturnType<typeof createMixer> | undefined;
	let disposed = false;
	return {
		unlock() {
			if (disposed || typeof AudioContext !== 'function') return;
			try {
				context ??= new AudioContext();
				if (context.state !== 'running') void context.resume().catch(() => {});
				updateMix ??= createMixer(context);
			} catch {
				// Web Audio may be disabled or unavailable. Gameplay can continue silently.
			}
		},
		update(frame: AudioFrame) { updateMix?.(frame); },
		dispose() {
			disposed = true;
			updateMix = undefined;
			void context?.close().catch(() => {});
			context = undefined;
		},
	};
};
