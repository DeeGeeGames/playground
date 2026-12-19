import { arrange, type Song } from './score';
import { instruments, type Band } from './voices';

export type Cue = 'move' | 'confirm' | 'cancel' | 'ready' | 'fight' | 'jab' | 'heavy'
	| 'super' | 'special' | 'dash' | 'hit' | 'smash' | 'block' | 'parry' | 'break'
	| 'ko' | 'win' | 'lose' | 'charge' | 'splash';

const effect = function ({ note, sweep, drum }: Band, cue: Cue, at: number, key: number, mech: number) {
	const vary = 0.94 + Math.random() * 0.12;
	const chime = function (offsets: readonly number[], spacing: number, volume = 0.22) {
		offsets.forEach(function (offset, i) {
			note('keys', key + offset, at + i * spacing, i === offsets.length - 1 ? 0.44 : 0.15, volume);
		});
	};
	const steel = function (hz: number, volume: number, length: number) {
		[1, 1.49, 2.38, 3.8].forEach(function (ratio, i) {
			const pitch = hz * ratio * vary;
			sweep('sine', at, pitch, pitch * 0.985, length, volume / (i + 1));
		});
	};
	const slam = function (power: number, when = at) {
		sweep('air', when, 3600, 200, 0.28, power * 1.47);
		sweep('triangle', when, 328 * vary, 49, 0.19, power * 0.78);
		sweep('sine', when + 0.032, 103, 32, 0.53, power);
	};
	switch (cue) {
		case 'move':
			note('keys', key + 14, at, 0.08, 0.36);
			sweep('air', at, 4500, 750, 0.051, 0.46);
			break;
		case 'confirm': chime([7, 14, 19], 0.059); break;
		case 'cancel': chime([12, 7], 0.065); break;
		case 'ready':
			for (const delay of [0, 0.18]) {
				note('drive', key, at + delay, 0.104, 0.23);
				note('brass', key + 7, at + delay, 0.104, 0.22);
			}
			break;
		case 'fight':
			drum('crash', at, 0.34);
			slam(0.57);
			chime([0, 7, 12], 0.046, 0.33);
			break;
		case 'jab':
			sweep('air', at, 450 * vary, 3300, 0.203, 0.8, 0.058);
			sweep('triangle', at, 214, 84, 0.176, 0.23, 0.019);
			break;
		case 'heavy':
			sweep('air', at, 230, 2200, 0.424, 1.16, 0.187);
			sweep('sawtooth', at, 75, 244, 0.34, 0.136, 0.11);
			sweep('sine', at + 0.17, 159, 46, 0.294, 0.37);
			break;
		case 'super':
			sweep('air', at, 180, 5100, 0.68, 1.24, 0.34);
			sweep('sawtooth', at, 54, 447, 0.57, 0.15, 0.28, -0.4);
			sweep('triangle', at, 107, 894, 0.57, 0.18, 0.28, 0.4);
			chime([0, 7, 12, 14, 19, 24], 0.048);
			slam(0.66, at + 0.35);
			break;
		case 'special':
			sweep('air', at, 470, 3900, 0.36, 1, 0.14);
			switch (mech) {
				case 1: // Ratcheting grappling claw
					steel(290, 0.25, 0.26);
					for (let i = 0; i < 5; i++) drum('snare', at + 0.053 * i, 0.13, 0.72 + i * 0.17);
					break;
				case 2: // Twin jets
					for (const pan of [-0.55, 0.55]) sweep('air', at, 4200, 165, 0.55, 1, 0.046, pan);
					break;
				case 3: // Furnace ignition
					sweep('air', at, 118, 550, 0.76, 1.55, 0.36);
					sweep('sawtooth', at, 43, 107, 0.59, 0.21, 0.23);
					break;
				case 4: // Energy blade
					steel(889, 0.25, 0.47);
					sweep('triangle', at + 0.19, 1080, 120, 0.35, 0.23);
					break;
				case 5: // Drain
					chime([19, 12, 7, 0], 0.065);
					sweep('triangle', at, 357, 52, 0.58, 0.33, 0.19);
					break;
				default:
					sweep('triangle', at, 140, 818, 0.4, 0.21, 0.136);
					for (const delay of [0.12, 0.18, 0.24]) sweep('sine', at + delay, 437, 108, 0.2, 0.28);
			}
			break;
		case 'dash':
			sweep('air', at, 1600, 188, 0.42, 1.26, 0.025);
			sweep('sawtooth', at, 172 * vary, 61, 0.33, 0.18, 0.012);
			break;
		case 'hit':
			slam(0.53);
			steel(286, 0.23, 0.225);
			break;
		case 'smash':
			slam(0.88);
			steel(185, 0.39, 0.59);
			sweep('air', at + 0.069, 670, 82, 0.83, 1.21);
			break;
		case 'block':
			steel(452, 0.36, 0.34);
			sweep('air', at, 4500, 500, 0.152, 0.89);
			sweep('sine', at, 151, 89, 0.22, 0.44);
			break;
		case 'parry':
			steel(660, 0.42, 0.82);
			sweep('air', at, 7200, 1200, 0.28, 0.76);
			sweep('triangle', at + 0.016, 250, 1350, 0.36, 0.21);
			chime([12, 19, 24], 0.058);
			break;
		case 'break':
			steel(275, 0.31, 0.62);
			sweep('sawtooth', at, 320, 57, 0.47, 0.22);
			for (let i = 0; i < 7; i++) {
				sweep('air', at + i * 0.039, 5400, 1600, 0.164, 0.83 / (i + 1), 0.002, Math.sin(i * 2));
			}
			break;
		case 'ko':
			slam(0.8);
			slam(0.64, at + 0.245);
			sweep('air', at, 850, 115, 1.92, 1.54, 0.117);
			sweep('sawtooth', at + 0.092, 122, 31, 1.51, 0.22);
			break;
		case 'win':
			drum('crash', at, 0.34);
			chime([0, 4, 7, 12, 16, 19, 24], 0.087, 0.26);
			for (const step of [-12, 0, 4, 7, 12]) note('brass', key + step, at + 0.52, 1.01, 0.147);
			break;
		case 'lose':
			chime([12, 10, 7, 3, 0], 0.19);
			for (const step of [-12, -5, 3]) note('pad', key + step, at + 0.32, 1.39, 0.19);
			break;
		case 'charge': chime([7, 12, 14, 19], 0.061, 0.18); break;
		case 'splash':
			sweep('air', at, 860 * vary, 3700, 0.52, 0.47, 0.087, -0.25);
			sweep('air', at + 0.068, 1450, 345, 0.56, 0.35, 0.063, 0.25);
			break;
	}
};

const mixer = function (ctx: AudioContext, initialMusic: number, initialEffects: number) {
	const limiter = ctx.createDynamicsCompressor();
	limiter.threshold.value = -9;
	limiter.knee.value = 8;
	limiter.ratio.value = 12;
	limiter.attack.value = 0.002;
	limiter.release.value = 0.118;
	// A simultaneous smash and KO can overshoot the compressor attack.
	// Leave the body of the sound untouched and round only the peaks.
	const ceiling = ctx.createWaveShaper();
	ceiling.curve = Float32Array.from({ length: 1025 }, function (_, i) {
		const x = (i - 512) / 512;
		const extra = Math.abs(x) - 0.76;
		return extra <= 0 ? x : Math.sign(x) * (0.76 + 0.16 * Math.tanh(extra / 0.16));
	});
	limiter.connect(ceiling).connect(ctx.destination);
	const music = ctx.createGain();
	const sfx = ctx.createGain();
	const duck = ctx.createGain();
	music.gain.value = initialMusic;
	sfx.gain.value = initialEffects;
	music.connect(duck).connect(limiter);
	sfx.connect(limiter);
	const channel = instruments(ctx);
	const effects = channel(sfx, 0.088);
	const last = new Map<Cue, number>();
	let band: Band | undefined;
	let timer: number | undefined;
	let key = 57;

	const silence = function () {
		window.clearInterval(timer);
		timer = undefined;
		band?.fade();
		band = undefined;
	};
	const track = function (song: Song) {
		silence();
		if (song === 'silent') return;
		const score = arrange(song);
		key = score.key;
		const voices = channel(music, score.step * 3);
		band = voices;
		let at = ctx.currentTime + 0.016;
		let tick = 0;
		// A throttled tab can miss many bars. Jump to the current sixteenth
		// instead of synthesizing expired events in a burst.
		const schedule = function () {
			const now = ctx.currentTime;
			if (at < now) {
				const missed = Math.ceil((now - at) / score.step);
				tick += missed;
				at += missed * score.step;
			}
			while (at < now + 0.18) {
				score.perform(voices, tick++, at);
				at += score.step;
			}
		};
		schedule();
		timer = window.setInterval(schedule, 45);
	};

	return {
		silence, track,
		mix(song: number, level: number, paused: boolean) {
			music.gain.setTargetAtTime(song * (paused ? 0.27 : 1), ctx.currentTime, 0.026);
			sfx.gain.setTargetAtTime(level, ctx.currentTime, 0.014);
		},
		play(cue: Cue, mech = 0) {
			const now = ctx.currentTime;
			if ((last.get(cue) ?? -1) + (cue === 'splash' ? 0.125 : 0.035) > now) return;
			last.set(cue, now);
			if (cue === 'ko' || cue === 'super' || cue === 'win' || cue === 'lose' || cue === 'smash') {
				duck.gain.cancelScheduledValues(now);
				duck.gain.setTargetAtTime(0.35, now, 0.015);
				duck.gain.setTargetAtTime(1, now + (cue === 'smash' ? 0.098 : 0.67), 0.24);
			}
			effect(effects, cue, now, key, mech);
		},
	};
};

export const createAudio = function () {
	let ctx: AudioContext | undefined;
	let output: ReturnType<typeof mixer> | undefined;
	let song: Song = 'silent';
	let music = 0.7;
	let effects = 0.85;
	let paused = false;
	let disposed = false;
	return {
		unlock() {
			if (disposed || typeof AudioContext !== 'function') return;
			try {
				const first = !ctx;
				ctx ??= new AudioContext();
				// A held pad button can generate repeated unlock attempts while
				// autoplay is blocked. Only retry on a fresh browser gesture.
				if (ctx.state !== 'running' && (first || !navigator.userActivation || navigator.userActivation.isActive)) {
					void ctx.resume().catch(() => {});
				}
				if (output) return;
				output = mixer(ctx, paused ? music * 0.27 : music, effects);
				output.track(song);
			} catch {
				// Some embedded browsers deny audio entirely.
			}
		},
		locked() { return ctx !== undefined && ctx.state !== 'running'; },
		track(next: Song) {
			if (song === next) return;
			song = next;
			output?.track(song);
		},
		play(cue: Cue, mech = 0) {
			if (effects && (ctx?.state === 'running' || navigator.userActivation?.isActive)) output?.play(cue, mech);
		},
		mix(level: number, sfx: number) {
			if (music === level && effects === sfx) return;
			music = Math.max(0, Math.min(1, level));
			effects = Math.max(0, Math.min(1, sfx));
			output?.mix(music, effects, paused);
		},
		pause(value: boolean) {
			if (paused === value) return;
			paused = value;
			output?.mix(music, effects, paused);
		},
		stop() {
			disposed = true;
			output?.silence();
			output = undefined;
			void ctx?.close().catch(() => {});
			ctx = undefined;
		},
	};
};
