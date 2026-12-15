import { WINDUP, type Flight } from './flight';

const createMixer = function (context: AudioContext) {
	const master = context.createGain();
	master.gain.value = 0;
	master.connect(context.destination);

	const clip = function (seconds: number, sample: (t: number) => number) {
		const buffer = context.createBuffer(1, seconds * 24000, 24000);
		const data = buffer.getChannelData(0);
		for (let i = 0; i < data.length; i++) data[i] = sample(i / buffer.sampleRate);
		return buffer;
	};

	const layer = function (buffer: AudioBuffer) {
		const source = context.createBufferSource();
		source.buffer = buffer;
		source.loop = true;
		const gain = context.createGain();
		gain.gain.value = 0;
		source.connect(gain).connect(master);
		source.start();
		return function (volume: number, rate: number) {
			gain.gain.setTargetAtTime(volume, context.currentTime, 0.04);
			source.playbackRate.setTargetAtTime(rate, context.currentTime, 0.07);
		};
	};

	const wave = function (cycles: number) { return Math.sin(2 * Math.PI * cycles); };
	const noise = function () { return Math.random() * 2 - 1; };
	let air = 0;
	const wind = layer(clip(3, function (t) {
		air += 0.11 * (noise() - air);
		return air * Math.min(1, t * 40, (3 - t) * 40);
	}));
	const thrust = layer(clip(1, t => wave(74 * t + 0.07 * wave(6 * t)) + 0.35 * wave(150 * t)));
	const charge = layer(clip(1, t => wave(138 * t) + 0.48 * wave(207 * t) + 0.3 * wave(280 * t)));
	const burst = clip(0.4, function (t) {
		const kick = wave(48 * t + 3 * (1 - Math.exp(-60 * t)));
		return Math.min(1, t * 500) * (0.27 * kick * Math.exp(-19 * t) + 0.15 * noise() * Math.exp(-13 * t));
	});

	let wasBoosting = false;
	return function (flight: Flight, muted: boolean) {
		const speed = Math.min(1, flight.velocity.length() / 100);
		master.gain.setTargetAtTime(muted ? 0 : 0.75, context.currentTime, 0.008);
		wind(speed * 0.4, 0.45 + speed);
		thrust(flight.boosting || flight.quickTime ? 0.1 : flight.powered ? 0.06 : flight.skating ? 0.025 : 0, 1 + speed * 0.7);
		if (flight.windup) charge(0.09, 2.6 - 1.8 * flight.windup / WINDUP);
		else charge(flight.charging ? 0.065 : 0, 0.8 + flight.energy * 0.008);
		if (!muted && !wasBoosting && flight.boosting) {
			const source = context.createBufferSource();
			source.buffer = burst;
			source.connect(master);
			source.start();
		}
		wasBoosting = flight.boosting;
	};
};

export const createAudio = function () {
	let context: AudioContext | undefined;
	let mix: ReturnType<typeof createMixer> | undefined;
	let resuming = false;
	return {
		unlock() {
			if (typeof AudioContext !== 'function' || context?.state === 'closed') return;
			// A gamepad-only resume may still be pending when a valid gesture arrives.
			if (resuming && !navigator.userActivation?.isActive) return;
			try {
				context ??= new AudioContext();
				mix ??= createMixer(context);
				if (context.state === 'suspended') {
					resuming = true;
					void context.resume().catch(() => {}).finally(function () { resuming = false; });
				}
			} catch {
				// Some browsers expose Web Audio but disallow context creation.
				void context?.close().catch(() => {});
				context = undefined;
				mix = undefined;
			}
		},
		update(flight: Flight, muted: boolean) {
			if (context?.state === 'running') mix?.(flight, muted);
		},
		dispose() {
			void context?.close().catch(() => {});
			mix = undefined;
		},
	};
};
