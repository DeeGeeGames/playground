import type { Cue } from './playback';
import { weapons } from './model';

type Scene = 'title' | 'orbit' | 'combat';
export interface Mix { music: number; effects: number }
const hz = function (note: number) { return 440 * 2 ** ((note - 69) / 12); };

// Eight bars per phrase. Chord roots are in the bass register, top line
// enters in the second phrase, with a response an octave below.
const changes = {
	title: [38, 38, 34, 34, 41, 36, 31, 33],
	orbit: [34, 41, 36, 38, 34, 31, 33, 33],
	combat: [38, 38, 39, 36, 38, 34, 31, 33],
};
const lines = {
	title: [69, 72, 74, 76, 77, 74, 69, 65, 72, 77, 79, 76, 74, 70, 69, 64],
	orbit: [65, 69, 72, 69, 67, 76, 74, 69, 70, 65, 67, 74, 73, 76, 69, 64],
	combat: [62, 69, 74, 65, 70, 67, 63, 60, 62, 74, 77, 74, 70, 67, 69, 73],
};

const studio = function (ctx: AudioContext, mix: Mix) {
	const master = ctx.createDynamicsCompressor();
	master.threshold.value = -14;
	master.ratio.value = 5;
	master.connect(ctx.destination);
	const score = ctx.createGain();
	const fx = ctx.createGain();
	score.connect(master);
	fx.connect(master);
	const volumes = function () {
		score.gain.setTargetAtTime(mix.music / 100, ctx.currentTime, .035);
		fx.gain.setTargetAtTime(mix.effects / 100, ctx.currentTime, .035);
	};
	volumes();
	const tail = ctx.createConvolver();
	const impulse = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate);
	for (const channel of [0, 1]) {
		const data = impulse.getChannelData(channel);
		for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 4;
	}
	tail.buffer = impulse;
	const wet = ctx.createGain();
	wet.gain.value = .32;
	tail.connect(wet).connect(score);
	const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
	const wave = noise.getChannelData(0);
	for (let i = 0; i < wave.length; i++) wave[i] = Math.random() * 2 - 1;

	const voice = function (bus: GainNode, time: number, duration: number, level: number,
		type: OscillatorType | 'noise', start: number, end = start, attack = .008, cutoff = 1600) {
		const env = ctx.createGain();
		const filter = ctx.createBiquadFilter();
		filter.frequency.setValueAtTime(cutoff, time);
		filter.frequency.exponentialRampToValueAtTime(Math.max(140, cutoff * .28), time + duration);
		env.gain.setValueAtTime(0, time);
		env.gain.linearRampToValueAtTime(level, time + attack);
		env.gain.exponentialRampToValueAtTime(.0001, time + duration);
		env.connect(bus);
		if (bus === score) env.connect(tail);
		filter.connect(env);
		if (type === 'noise') {
			const source = ctx.createBufferSource();
			source.buffer = noise;
			source.loop = true;
			source.connect(filter);
			source.start(time);
			source.stop(time + duration);
		} else {
			const source = ctx.createOscillator();
			source.type = type;
			source.frequency.setValueAtTime(start, time);
			source.frequency.exponentialRampToValueAtTime(end, time + duration);
			source.connect(filter);
			source.start(time);
			source.stop(time + duration);
		}
	};
	const beat = function (scene: Scene, tick: number, time: number, step: number) {
		const bar = Math.floor(tick / 16) % 8;
		const count = tick % 16;
		const phrase = Math.floor(tick / 128) % 4;
		const root = changes[scene][bar] ?? 38;
		const attack = scene === 'combat';
		const third = [34, 36, 39, 41, 33].includes(root) ? 4 : 3;
		if (!count) {
			for (const interval of [0, 12, 12 + third, 19, 26]) {
				const pitch = hz(root + interval);
				voice(score, time, step * 27, interval ? .08 : .18, 'sawtooth', pitch, pitch * 1.004, step * 3, 620 + phrase * 175);
				voice(score, time, step * 24, .06, 'triangle', pitch * .994, pitch, step * 2);
			}
		}
		const accents = attack ? [0, 3, 6, 8, 10, 14] : [0, 6, 10];
		if (accents.includes(count)) {
			const pitch = hz(root + (count === 10 ? 7 : 0));
			voice(score, time, step * 6, .24, 'triangle', pitch, pitch, .016);
			if (attack || (scene === 'title' && phrase > 0)) {
				voice(score, time, .45, .35, 'sine', 142, 37);
				voice(score, time, .28, .18, 'noise', 1, 1, .002, 650);
			}
		}
		if (attack && count % 8 === 4) {
			voice(score, time, .48, .19, 'noise', 1, 1, .002, 5300);
			voice(score, time, .24, .18, 'triangle', 220, 92);
		}
		if (phrase === 2 || (scene === 'orbit' && phrase !== 3)) {
			if (count % 2 === 0) {
				const pitch = hz(root + ([24, 31, 36, 38, 31, 24 + third, 36, 31][count / 2] ?? 24));
				voice(score, time, step * 5, .078, 'sine', pitch);
			}
		}
		if ((phrase !== 0 || bar >= 4) && (count === 0 || count === 7 || (count === 12 && bar % 2))) {
			const note = lines[scene][bar * 2 + Number(count > 0)] ?? 69;
			const pitch = hz(note - (count === 12 || phrase === 3 ? 12 : 0));
			voice(score, time, step * 14, .14, 'triangle', pitch, pitch, .075);
			voice(score, time, step * 10, .045, 'sawtooth', pitch * .997, pitch, .13, 1250);
		}
	};
	let next = 0;
	let tick = 0;
	let current: Scene | undefined;
	return {
		volumes,
		play(scene: Scene) {
			if (current !== scene || next < ctx.currentTime) {
				if (current !== scene) tick = 0;
				current = scene;
				next = ctx.currentTime + .025;
			}
			const step = 15 / (scene === 'combat' ? 111 : scene === 'title' ? 82 : 72);
			while (next < ctx.currentTime + .18) {
				if (mix.music) beat(scene, tick, next, step);
				next += step;
				tick++;
			}
		},
		click(strong: boolean) {
			const t = ctx.currentTime;
			voice(fx, t, .11, .13, 'triangle', strong ? 700 : 480, 380);
			voice(fx, t, .06, .1, 'noise', 1, 1, .001, 3800);
			if (strong) voice(fx, t + .05, .38, .22, 'triangle', 108, 60);
		},
		resolve(won: boolean) {
			(won ? [50, 57, 62, 65, 69, 74] : [50, 48, 46, 45, 38]).forEach((note, i) => {
				voice(fx, ctx.currentTime + i * .15, 1.6, .2, 'triangle', hz(note), hz(note), .06);
			});
		},
		impact(cue: Cue) {
			if (!mix.effects) return;
			const t = ctx.currentTime;
			const boom = function (size: number) {
				voice(fx, t, .64 * size, .42, 'noise', 1, 1, .002, 2000);
				voice(fx, t, .51 * size, .39, 'sine', 115, 27);
			};
			if (cue.kind === 'kill') return boom(2.2);
			if (cue.kind === 'hit') return boom(.52 + Math.min(1, cue.damage / 25));
			if (cue.kind === 'fire') {
				const w = weapons[cue.weapon];
				if (!w.ammo) {
					voice(fx, t, .4, .105, 'sawtooth', 1000 + w.damage * 42, 75);
					voice(fx, t, .23, .19, 'sine', 330, 58);
				} else if (w.rack) {
					voice(fx, t, .5, .31, 'noise', 1, 1, .075, 4100);
					voice(fx, t, .24, .18, 'triangle', 90, 215, .03, 640);
				} else boom(.48 + w.damage / 50);
				return;
			}
			const mass = cue.tons / 90;
			const pitch = 1.25 - .45 * mass;
			if (cue.kind === 'launch') {
				voice(fx, t, .69, .58, 'noise', 1, 1, .1, 3100);
				voice(fx, t, .47, .26, 'triangle', 55, 195, .045);
				return;
			}
			// Compression, metal contact, then the return stroke of the hydraulics.
			if (cue.kind !== 'turn') {
				const force = cue.kind === 'land' ? 1.6 : .64 + mass * .46;
				voice(fx, t, .36 * force, .38 * force, 'sine', 117 * pitch, 37 * pitch, .004);
				voice(fx, t, .24 * force, .39 * force, 'noise', 1, 1, .003, 820);
				voice(fx, t + .017, .12, .15, 'triangle', 310 * pitch, 107 * pitch);
				if (cue.water) voice(fx, t + .012, .4, .22, 'noise', 1, 1, .056, 4100);
			}
			voice(fx, t + .029, .1, .13, 'noise', 1, 1, .003, 4800);
			voice(fx, t + .06, .21, .048, 'sawtooth', 175 * pitch, 350 * pitch, .04, 820);
			voice(fx, t + .06, .24, .095, 'noise', 1, 1, .042, 2450);
		},
	};
};

export const soundtrack = function (mix: Mix) {
	let context: AudioContext | undefined;
	let player: ReturnType<typeof studio> | undefined;
	return {
		unlock() {
			if (!window.AudioContext) return;
			context ??= new AudioContext();
			player ??= studio(context, mix);
			if (context.state === 'suspended' && navigator.userActivation?.hasBeenActive !== false) void context.resume();
		},
		get blocked() { return context?.state === 'suspended' && navigator.userActivation?.hasBeenActive === false; },
		pause() { if (context?.state === 'running') void context.suspend(); },
		tick(scene: Scene) { if (context?.state === 'running') player?.play(scene); },
		volumes() { player?.volumes(); },
		click(strong: boolean) { if (context?.state === 'running') player?.click(strong); },
		impact(cue: Cue) { if (context?.state === 'running') player?.impact(cue); },
		resolve(won: boolean) { if (context?.state === 'running') player?.resolve(won); },
		dispose() { return context?.close(); },
	};
};
