import type { Weapon } from './types';

export type Cue = 'move' | 'select' | 'back' | 'deploy' | 'boost' | 'step' | 'hit' | 'kill' | 'hurt'
	| 'pickup' | 'rank' | 'install' | 'warning' | 'boom' | 'heal' | 'pulse' | Weapon;
type Sound = Cue | 'kick' | 'snare' | 'hat' | 'crash';

// Bake a transient once, then replay with a little pitch variation. Noise uses
// a moving band of frequencies for the jet exhaust, metal cracks and drums.
export const renderSound = function (ctx: AudioContext, name: Sound) {
	const rate = 24000;
	const data = new Float32Array(rate * 2);
	let length = 0;
	const layer = function (noise: boolean, at: number, duration: number, level: number,
		from: number, to = from, attack = .0015) {
		const offset = Math.round(at * rate);
		const samples = Math.round(duration * rate);
		length = Math.max(length, offset + samples);
		let phase = 0;
		let low = 0;
		let high = 0;
		let hz = from;
		const ratio = (to / from) ** (1 / samples);
		for (let i = 0; i < samples; i++) {
			const decay = 1 - i / samples;
			const envelope = Math.min(1, i / (rate * attack)) * decay * decay * Math.sqrt(decay);
			hz *= ratio;
			let wave: number;
			if (noise) {
				const input = Math.random() * 2 - 1;
				const width = hz / (hz + 3600);
				low += width * (input - low);
				high += width * .21 * (low - high);
				wave = (low - high) * 1.55 / Math.sqrt(width);
			} else {
				phase += hz * 2 * Math.PI / rate;
				wave = Math.sin(phase);
			}
			const index = i + offset;
			data[index] = (data[index] ?? 0) + level * envelope * wave;
		}
	};
	const tone = layer.bind(null, false);
	const air = layer.bind(null, true);
	const chord = function (notes: readonly number[], spacing: number, at = 0) {
		for (const [i, note] of notes.entries()) {
			const time = at + i * spacing;
			tone(time, .41, .38, note, note, .006);
			tone(time, .22, .12, note * 2.005);
		}
	};
	const latch = function (at: number, power: number) {
		air(at, .06, power * .45, 8100, 2100);
		tone(at, .13, power * .48, 320, 94);
		tone(at + .012, .09, power * .16, 1523, 1340);
	};
	const blast = function (at: number, power: number, time: number) {
		air(at, time * .24, power * .62, 6000, 300);
		tone(at, time * .14, power * .8, 210, 64);
		air(at + .018, time, power * .66, 740, 95);
		tone(at + .01, time * .78, power * .7, 94, 31);
	};
	switch (name) {
		case 'move':
			latch(0, .5);
			tone(0, .085, .3, 915, 721);
			break;
		case 'select':
			latch(0, .9);
			chord([440, 587], .056);
			break;
		case 'back':
			latch(0, .7);
			tone(0, .24, .4, 587, 190);
			break;
		case 'deploy':
			latch(0, 1);
			latch(.125, 1);
			air(.1, 1.5, .45, 210, 5200, .38);
			tone(.2, .6, .4, 64, 320, .2);
			blast(.44, .9, 1.15);
			break;
		case 'boost':
			tone(0, .28, .6, 152, 42);
			air(0, .52, .53, 360, 3600, .085);
			air(.05, .78, .52, 1700, 105, .14);
			tone(.025, .45, .2, 430, 1110, .1);
			break;
		case 'step':
			air(0, .16, .3, 580, 3600);
			tone(.04, .17, .55, 109, 42);
			latch(.04, .6);
			break;
		case 'hit':
			air(0, .1, .45, 5100, 210);
			tone(0, .092, .31, 1795, 1150);
			break;
		case 'kill':
			blast(0, .72, .48);
			latch(.047, .7);
			air(.082, .2, .27, 7200, 250);
			break;
		case 'hurt':
			blast(0, 1, .65);
			for (const time of [.04, .17]) {
				tone(time, .22, .38, 288, 117);
				tone(time, .21, .24, 471, 186);
			}
			break;
		case 'pickup':
			tone(0, .095, .31, 740, 1175);
			tone(.037, .16, .22, 1319);
			break;
		case 'rank':
			chord([294, 349, 440, 587, 880], .069);
			air(0, .7, .2, 600, 8600, .24);
			break;
		case 'install':
			latch(0, .85);
			latch(.112, 1.15);
			tone(.11, .54, .55, 135, 49);
			chord([440, 587, 698], .045, .13);
			break;
		case 'warning':
			for (const time of [0, .22, .44]) {
				tone(time, .2, .45, 622, 610, .02);
				tone(time, .2, .21, 932, 915, .02);
			}
			break;
		case 'boom': blast(0, 1, 1.45); break;
		case 'heal': chord([587, 740, 880, 1175], .09); break;
		case 'pulse':
			tone(0, .57, .68, 192, 34);
			tone(0, .49, .24, 146, 970);
			air(.01, .8, .45, 160, 2100, .09);
			break;
		case 'vulcan':
			blast(0, .72, .23);
			tone(.008, .079, .43, 740, 320);
			latch(.024, .63);
			break;
		case 'salvo':
			for (const time of [0, .078, .153]) {
				latch(time, .86);
				air(time + .008, .49, .44, 580, 3800, .045);
				tone(time, .38, .15, 490, 1410, .04);
			}
			break;
		case 'rocket':
			blast(0, .85, .38);
			air(.04, .85, .57, 1400, 4400, .04);
			tone(.04, .55, .22, 210, 780, .035);
			break;
		case 'rail':
			air(0, .3, .62, 8800, 1400);
			blast(0, .86, .72);
			tone(.01, .39, .4, 1880, 61);
			tone(.014, .32, .34, 1970, 83);
			break;
		case 'arc':
			for (const time of [0, .04, .088, .16]) {
				tone(time, .085, .32, 1100 - time * 3000, 55);
				air(time, .09, .51, 8100, 600);
			}
			break;
		case 'scatter':
			blast(0, 1.12, .44);
			blast(.038, .8, .38);
			latch(.171, .95);
			latch(.242, .75);
			break;
		case 'drone':
			air(0, .26, .45, 7200, 960);
			for (const hz of [321, 703, 1171, 2150]) tone(0, .18, .23, hz, hz * 1.45);
			break;
		case 'nova':
			tone(0, 1.05, .8, 136, 27);
			air(0, 1.15, .75, 190, 6700, .18);
			tone(.03, .55, .26, 720, 60);
			break;
		case 'kick':
			tone(0, .058, .95, 196, 56);
			tone(.012, .38, .92, 67, 41, .013);
			air(0, .035, .4, 4200, 500);
			break;
		case 'snare':
			tone(0, .24, .65, 219, 112);
			air(0, .25, .62, 6800, 1600);
			air(.023, .31, .36, 6200, 430);
			break;
		case 'hat': air(0, .1, .48, 10500, 7200); break;
		case 'crash':
			air(0, 1.92, .41, 10000, 5100);
			for (const hz of [3310, 4712, 5163, 7520]) tone(0, 1.28, .045, hz);
			break;
	}
	const clip = ctx.createBuffer(1, length, rate);
	const wave = clip.getChannelData(0);
	for (let i = 0; i < length; i++) wave[i] = Math.tanh(data[i] ?? 0);
	return clip;
};
