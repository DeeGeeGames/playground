import type { Effect } from './simulation';

export const createSound = function () {
	let context: AudioContext | undefined;
	let master: GainNode | undefined;
	let noise: AudioBuffer | undefined;
	let muted = false;
	let latest = -1;
	let lastGun = -1;
	let lastImpact = -1;

	const unlock = function () {
		if (muted || typeof AudioContext !== 'function') return;
		try {
			if (!context) {
				context = new AudioContext();
				master = context.createGain();
				master.gain.value = 0.43;
				master.connect(context.destination);
				noise = context.createBuffer(1, Math.floor(context.sampleRate * 0.77), context.sampleRate);
				const data = noise.getChannelData(0);
				for (let index = 0; index < data.length; index++) data[index] = Math.random() * 2 - 1;
			}
			if (context.state === 'suspended') void context.resume().catch(() => {});
		} catch {
			// Sound is optional. The game can run when Web Audio is unavailable or blocked.
		}
	};

	const play = function (kind: Effect['kind']) {
		if (muted || !context || context.state !== 'running' || !master || !noise) return;
		const at = context.currentTime;
		const gun = kind === 'cannon';
		const heavy = kind === 'bomb';
		const leak = kind === 'leak';
		const duration = gun ? 0.091 : heavy ? 0.36 : leak ? 0.105 : 0.26;
		const source = context.createBufferSource();
		const filter = context.createBiquadFilter();
		const gain = context.createGain();
		source.buffer = noise;
		filter.type = gun ? 'bandpass' : 'lowpass';
		filter.frequency.value = gun ? 430 : heavy ? 190 : leak ? 820 : 310;
		filter.Q.value = gun ? 0.75 : 0.5;
		gain.gain.setValueAtTime(gun ? 0.18 : heavy ? 0.58 : leak ? 0.12 : 0.41, at);
		gain.gain.exponentialRampToValueAtTime(0.002, at + duration);
		source.connect(filter).connect(gain).connect(master);
		source.start(at, Math.random() * 0.22, duration);
		if (!gun && !leak) {
			const thump = context.createOscillator();
			const level = context.createGain();
			thump.type = 'sine';
			thump.frequency.setValueAtTime(heavy ? 87 : 112, at);
			thump.frequency.exponentialRampToValueAtTime(heavy ? 33 : 53, at + duration * 0.8);
			level.gain.setValueAtTime(heavy ? 0.23 : 0.13, at);
			level.gain.exponentialRampToValueAtTime(0.001, at + duration);
			thump.connect(level).connect(master);
			thump.start(at);
			thump.stop(at + duration);
		}
	};

	return {
		unlock,
		consume: function (effects: readonly Effect[]) {
			let consumed = latest;
			for (const effect of effects) {
				if (effect.born <= latest) continue;
				consumed = Math.max(consumed, effect.born);
				if (effect.kind === 'cannon') {
					if (effect.born - lastGun < 0.047) continue;
					lastGun = effect.born;
				} else {
					if (effect.born - lastImpact < 0.045) continue;
					lastImpact = effect.born;
				}
				play(effect.kind);
			}
			latest = consumed;
		},
		toggle: function () {
			muted = !muted;
			if (master) master.gain.value = muted ? 0 : 0.43;
			if (!muted) unlock();
			return muted;
		},
		reset: function () {
			latest = -1;
			lastGun = -1;
			lastImpact = -1;
		},
		dispose: function () { return context?.close().catch(() => {}); },
	};
};
