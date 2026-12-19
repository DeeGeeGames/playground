import type { Actor } from './contract';
import { type Ink, black, clamp, gold, ivory, slash } from './ink';
import { arm, katana } from './rig';
import { action } from './yokai';

const ink = '#29213c';
const wine = '#9b1836';
const scarlet = '#ff4439';
const plum = '#713b68';
const jade = '#49ebac';
const amber = '#b36a42';

const bell = function(p: Ink, x: number, y: number, angle: number) {
	p.part(x, y, angle);
	p.shape(gold, 'M-1 0 L1 0 2 9 5 11 7 19 9 21 -9 21 -7 19 -5 11 -2 9 Z', black);
	p.shape(amber, 'M-2 10 L1 10 -1 18 5 19 -5 19Z');
	p.dot(0, 23, 2.5, scarlet);
	p.end();
};

const antler = function(p: Ink, shade: string) {
	p.shape(shade, 'M-3 0 L-12 -16 -28 -22 -44 -39 -48 -55 -35 -39 -21 -31 -23 -48 -18 -60 -17 -40 -11 -26 1 -14 7 -33 7 -49 15 -65 14 -44 21 -27 33 -34 41 -49 41 -31 37 -25 19 -16 6 1Z', black, 2.5);
	p.shape('#fff5c165', 'M-2 -3 L-10 -19 -26 -26 -40 -41 -23 -33 -15 -31 0 -13 14 -38 7 -9Z');
};

const stag = function(p: Ink, a: Actor, time: number) {
	const { wind, strike, arc, stagger } = action(a);
	const charge = a.technique === 'antlers';
	const run = clamp(Math.abs(a.vx) / 210);
	const step = time * (12 + run * 6);
	const bow = charge ? 0.34 * wind + 0.72 * strike : strike * 0.55 - wind * 0.58;
	const hipY = -69 + 3 * Math.sin(time * 4) + 6 * Math.cos(step * 2) * run;
	const shoulderY = hipY + 33 * bow - 11;
	for (const front of [1, -1]) {
		const x = front > 0 ? 26 : -36;
		const y = front > 0 ? shoulderY : hipY;
		for (const side of [-1, 1]) {
			const phase = step + side * 1.25 + front;
			const reach = Math.sin(phase) * 42 * run;
			const footX = x + 14 * side + reach;
			const rise = 31 * run * Math.max(0, Math.cos(phase)) + (!charge && front > 0 ? 52 * wind : 0);
			const footY = -7 - rise;
			const kneeX = x + reach * 0.5 + side * 8 + front * (11 + rise * 0.3);
			const kneeY = (y + footY) * 0.5;
			p.bone(x + side * 5, y, kneeX, kneeY, 32);
			p.shape(side > 0 ? wine : ink, 'M-12 -10 L10 -12 15 2 7 26 5 34 -8 34 -12 17Z', black, 2);
			p.shape(amber, 'M-8 20 L9 16 7 23 -7 26Z');
			p.end();
			p.bone(kneeX, kneeY, footX, footY, 32);
			p.shape(black, 'M-7 -5 L7 -6 4 32 -6 32Z', black);
			p.shape(side > 0 ? gold : amber, 'M-8 -6 L8 -4 4 5 -7 1Z M-4 8 L4 11 2 27Z');
			p.end();
			p.part(footX, footY);
			p.shape(black, 'M-7 -3 L5 -3 12 6 -8 6Z');
			p.shape(amber, 'M-6 0 L3 1 9 5 -5 4Z');
			p.end();
		}
	}
	p.part(-44, hipY - 7, Math.cos(time * 6) * 0.16);
	p.shape(scarlet, 'M5 9 Q-24 6 -30 -19 L-28 -5 Q-47 -25 -29 -49 Q-32 -33 -21 -31 L-20 -39 -16 -24 -7 -33Z', black);
	p.shape(gold, 'M2 4 L-17 -8 -20 -21 -13 -14 -11 -22Z');
	p.end();
	p.part(-8, hipY, Math.atan2(shoulderY - hipY, 62));
	p.shape(ink, 'M-44 2 L-41 -16 -29 -23 29 -28 51 -13 41 14 29 26 2 18 -21 14 -37 22 Z', black, 3);
	p.shape(wine, 'M-47 -12 L-34 -27 13 -26 28 5 -8 20 -39 13 -36 5Z', black, 2);
	p.shape(gold, 'M-45 -13 L-34 -27 18 -27 22 -22 -33 -22Z M-37 4 L-9 13 19 0 20 4 -8 18 -36 8Z');
	p.shape(amber, 'M-34 -20 L-7 -18 9 -22 5 -14 -23 -12 -12 -9 6 -12 -5 6 -22 -3 -31 -2Z');
	p.shape(black, 'M-18 -10 L-10 -17 0 -10 -10 2Z');
	p.shape(gold, 'M-14 -9 L-10 -14 -6 -9 -10 -3Z');
	bell(p, -31, 9, 0.26 * Math.sin(time * 6) + run * 0.7);
	p.end();
	p.part(21, shoulderY, bow - 0.36 * stagger);
	p.shape(ink, 'M-10 8 L-22 -8 -15 -25 -31 -34 -21 -36 -29 -53 -15 -46 -14 -64 -4 -54 16 -56 35 -43 29 -14 22 11 11 32Z', black, 3);
	p.shape(wine, 'M-17 -7 L-8 -20 -24 -32 -14 -32 -24 -46 -11 -40 -10 -56 19 -45 -1 -17 12 -21 -7 3Z');
	p.shape(scarlet, 'M-23 -48 L-9 -41 -11 -57 10 -47 -8 -46 -6 -34Z M-26 -32 L-2 -23 -10 -21Z');
	p.shape(gold, 'M-12 -8 L16 3 32 -15 28 -5 15 9 -12 -2Z');
	bell(p, 19, 5, -bow + 0.2 * Math.cos(time * 8));
	p.part(20, -47, 0.12 + bow * 0.67);
	p.part(9, -12, 0.23, 0.82);
	antler(p, amber);
	p.end();
	p.part(-7, -12, -0.29);
	antler(p, a.hp < a.maxHp / 2 ? scarlet : gold);
	p.end();
	p.shape(ivory, 'M-6 -19 L15 -16 22 -4 40 13 35 24 24 24 13 17 3 17 -8 7 -17 9 -14 -6 -32 -16 -10 -12Z', black, 2);
	p.shape('#c79577', 'M-29 -15 L-8 -8 3 -13 0 7 13 16 22 17 31 23 13 19 -3 14 -12 6 -9 -4Z');
	p.shape(black, 'M-3 -11 L19 -1 17 8 8 8 0 2Z M23 17 L39 13 35 23Z');
	p.shape(scarlet, 'M0 -8 L17 0 13 5 6 2Z M14 -15 L20 -4 12 -9Z');
	p.dot(11, 0, 2, ivory);
	p.end();
	p.end();
	if (charge) slash(p, 44, shoulderY, 0.8, 86, 2.2, gold, arc * 0.65);
	else slash(p, 0, -18, 0.4, 170, 5.6, scarlet, arc, 0.19);
};

const spider = function(p: Ink, a: Actor, time: number) {
	const { strike, wind, arc, stagger } = action(a);
	const leaping = a.technique === 'talon';
	const stride = clamp(Math.abs(a.vx) / 270);
	const breath = Math.sin(time * 4);
	const y = -55 + 4 * breath + 23 * wind - (leaping ? 27 : 6) * strike;
	const rear = a.hp < a.maxHp / 2 ? scarlet : jade;
	for (let i = 0; i < 8; i++) {
		const side = i % 2 ? 1 : -1;
		const spread = Math.floor(i / 2);
		const phase = time * 15 + i * 1.93;
		const reach = 47 + spread * 21;
		const kneeX = side * (reach - 17 + wind * 13);
		const kneeY = y - 26 - 11 * spread + 5 * Math.sin(phase);
		const thrust = leaping ? strike * 31 : 0;
		const footX = side * reach + Math.cos(phase) * stride * 23 + thrust;
		const footY = -17 * Math.max(0, Math.sin(phase)) * stride - thrust;
		p.bone(side * 17, y, kneeX, kneeY, 65);
		p.shape(plum, 'M-7 0 L-5 54 -13 70 4 69 10 31 4 6Z', black, 2);
		p.shape('#ff8b9c', 'M-4 0 L-3 49 3 10Z M-4 56 L-8 66 6 61 6 54Z');
		p.end();
		p.bone(kneeX, kneeY, footX, footY, 90);
		p.shape(ink, 'M-8 -6 L3 -8 12 19 8 53 0 90 -4 42Z', black, 2.4);
		p.shape(i < 4 ? plum : '#cc5575', 'M-5 -3 L0 -5 10 22 2 70 4 29Z');
		p.shape(rear, 'M-5 10 L6 5 7 10 -4 17Z M-2 44 L9 33 4 58 1 76Z');
		p.end();
	}
	p.part(0, y, -0.29 * stagger + 0.25 * strike);
	p.shape(ink, 'M-49 -23 L-24 -45 5 -28 28 -25 46 -13 43 5 26 23 -4 25 -17 13 -36 12 -49 -6Z', black, 3);
	p.shape(plum, 'M-45 -19 L-26 -40 3 -22 -9 11 -32 9Z M-4 -8 L18 -23 34 -11 13 16Z');
	p.shape(rear, 'M-41 -21 L-24 -37 -14 -26 -25 -21 -16 -7 -34 4 -36 -5 -28 -12Z');
	p.shape(ivory, 'M8 6 L19 12 15 29 6 20Z M31 8 L41 5 36 23 28 30Z', black, 2);
	for (let i = 0; i < 6; i++) {
		const x = i * 8 - 2;
		const y = -8 + 8 * Math.sin(i * 0.64);
		p.dot(x, y, 6, black);
		p.dot(x, y, i === 3 || i === 2 ? 4 : 2.6, rear);
	}
	p.part(0, -26, -0.22 * wind + strike * 0.37);
	p.shape(black, 'M-6 -60 Q-33 -54 -29 -37 L-42 -13 -35 -17 -47 -2 Q-26 4 -16 -13 L-21 12 2 6 26 -19 18 -61Z');
	for (const side of [-1, 1]) {
		p.part(0, -28, side * (0.15 * breath - 0.77 * wind + strike * 0.45), side, 1);
		p.shape(plum, 'M0 -6 L22 -9 45 -3 36 12 29 31 17 6 3 6Z', black, 2);
		p.shape('#ef7389', 'M5 -4 L23 -7 40 -2 34 0 26 -1 12 2Z M24 4 L33 9 30 23Z');
		p.shape(ivory, 'M36 -3 L56 -16 51 -10 61 -12 54 -5 45 0 38 7Z', black, 1.5);
		p.end();
	}
	p.shape(wine, 'M-9 -42 L12 -40 19 -22 12 -7 25 6 -23 7 -9 -11 -17 -27Z', black, 2);
	p.shape(gold, 'M-14 -31 L8 -17 14 -34 17 -27 10 -14 16 -9 -11 -9 -10 -15 3 -13Z');
	p.part(5, -52, -0.15 * breath);
	p.shape(black, 'M-17 -17 L-3 -26 12 -22 20 -8 17 7 -7 19 -20 5Z');
	p.shape(ivory, 'M-8 -12 L11 -13 16 -4 14 4 9 13 2 12 -8 6Z', black);
	p.shape(wine, 'M-7 -7 L5 -2 0 1Z M10 -2 L16 -7 14 -1Z M5 6 L12 5 9 8Z');
	p.shape(gold, 'M-28 -21 L-12 -16 -21 -31 -3 -19 3 -35 9 -19 24 -27 15 -13 -5 -11Z', black);
	p.dot(4, -14, 5, black);
	p.dot(4, -14, 3, rear);
	p.end();
	p.end();
	p.end();
	if (a.technique === 'talon') slash(p, 20, y, 0.57, 125, 2.88, jade, arc, 0.7);
	if (a.technique === 'web' && arc > 0) {
		p.part(0, -87, a.progress * 0.6, 1, 0.47);
		p.ctx.globalAlpha *= arc * 0.85;
		for (let i = 0; i < 12; i++) {
			p.shape('', 'M0 0 L225 0 Q174 22 195 112 M163 0 Q132 22 141 81 M100 0 Q79 22 87 50', i % 2 ? ivory : jade, 2);
			p.ctx.rotate(Math.PI / 6);
		}
		p.end();
	}
};

const dragon = function(p: Ink, a: Actor, time: number) {
	const { wind, strike, arc, stagger } = action(a);
	const breath = a.technique === 'fire';
	const coil = a.technique === 'tail';
	const wave = Math.sin(time * 4.5);
	const y = -105 + wave * 7 - 27 * wind + 32 * strike;
	const reach = 24 - 23 * wind + 32 * strike;
	const scales = '#097f81';
	const crest = a.hp < a.maxHp / 2 ? scarlet : '#ffb544';
	// Tail to neck. The travelling wave fades to zero at the head.
	for (let i = 0; i <= 18; i++) {
		const f = (i / 18) ** 1.15;
		const tip = 1 - f;
		const t = time * 4 + f * 6.3;
		const x = reach - tip * 164 + 23 * Math.sin(f * 6.28) + (coil ? 298 * strike * tip : 0);
		const dy = Math.sin(f * Math.PI) * 62 - tip * 42 + Math.sin(t) * 23 * tip;
		const scale = 0.55 + 0.46 * Math.sin(f * 2);
		const angle = -0.76 + 1.51 * tip + Math.cos(t) * 0.22;
		p.part(x, Math.min(-31, y + dy + (coil ? 90 * tip * strike : 0)), angle, scale);
		if (!i) {
			p.shape(crest, 'M10 0 Q-11 -55 -62 -43 L-42 -27 -65 -16 -27 -5 -51 13 -31 12 -33 37Z', black, 3);
		}
		p.shape(crest, 'M-16 -13 L-25 -43 -8 -34 -2 -46 15 -17Z', black, 2);
		p.shape(scales, 'M-22 -10 L-16 -22 6 -26 25 -14 21 13 7 25 -15 23 -24 12Z', black, 2);
		p.shape('#004453', 'M-20 -8 L-7 -16 -8 -2 7 -14 20 -3 17 10 2 16 -16 12Z');
		p.shape(jade, 'M-17 -13 L-13 -21 4 -23 1 -20 -10 -17Z M-18 -8 L-3 -13 -9 -7 -14 -3Z');
		p.shape(ivory, 'M-22 11 L-10 15 8 12 18 16 7 23 -12 23Z');
		p.end();
	}
	for (const side of [-1, 1]) {
		p.part(reach - 35 + 21 * side, y + 37, 0.22 * wave + 0.65 * wind + side * 0.34);
		p.shape(scales, 'M-11 -9 L5 -8 17 20 27 30 23 37 3 29 -5 17Z', black, 2);
		p.shape(gold, 'M2 14 L17 16 20 21 4 21Z');
		p.shape(ivory, 'M11 22 L31 24 43 32 30 30 38 42 26 35 26 47 16 34Z', black, 2);
		p.end();
	}
	p.part(reach, y, -0.33 * wind + strike * 0.25 - 0.47 * stagger);
	p.shape(crest, 'M1 -35 Q-48 -69 -73 -40 L-42 -35 -71 -30 -48 -22 -66 -12 -35 -9 -42 0 -62 8 -42 13 -60 28 -25 23 -38 41 7 26 13 37 22 8Z', black, 3);
	p.shape(wine, 'M-4 -23 L-47 -42 -28 -28 -52 -27 -30 -15 -44 -10 -19 -9 -35 13 -24 8 -28 24 16 14Z');
	p.shape(ivory, 'M-3 -18 L-44 -62 -25 -52 -22 -68 -11 -42 4 -33 14 -57 17 -39 11 -18Z', black, 2);
	p.part(7, 8, 0.12 + 0.52 * wind + (breath ? 0.79 : 0.29) * strike);
	p.shape(wine, 'M-14 0 L47 0 61 9 41 19 0 17Z', black, 3);
	p.shape(crest, 'M-6 14 L41 15 59 8 48 20 19 22 -16 32 0 19 -19 22Z');
	p.shape(ivory, 'M8 3 L18 -9 19 2 32 -6 32 3 47 -15 45 6 49 10Z', black);
	p.end();
	if (breath && wind) {
		p.dot(50, 17, 18 * wind, scarlet);
		p.dot(51, 16, 12 * wind, gold);
		p.dot(52, 17, 7 * wind, ivory);
	}
	p.shape(scales, 'M-25 -16 L-18 -29 7 -33 25 -13 39 -8 47 -18 64 -12 67 -1 58 9 14 8 2 15 -10 7 -35 17 -28 -2 -39 -12Z', black, 3);
	p.shape(jade, 'M5 -29 L24 -12 44 -6 46 -14 58 -12 50 -8 47 -1 26 -4 16 -10Z M-31 11 L-18 -7 1 6 -15 1Z');
	p.shape(black, 'M-23 -23 L20 -10 12 0 -3 -3Z M48 -7 L62 -7 56 -2Z');
	p.shape(scarlet, 'M-13 -17 L16 -10 8 -3 -1 -6Z');
	p.dot(7, -9, 3.5, ivory);
	p.shape(crest, 'M-4 -12 Q-27 -13 -41 -42 L-19 -28 -11 -32 12 -15Z', black);
	p.shape(ivory, 'M6 2 L58 5 52 21 48 10 38 17 36 9 22 13 20 9 14 23Z', black);
	p.part(45, 1, wave * 0.12);
	p.shape(gold, 'M6 2 Q-5 -8 -14 17 Q-33 60 -99 38 Q-29 67 -11 20 Q-4 -3 6 7Z');
	p.end();
	p.end();
	if (coil) slash(p, 0, -41, 0.5, 235, 5.5, jade, arc, 0.23);
	else if (!breath) slash(p, 42, -83, 1.07, 116, 2.54, crest, arc, 0.73);
};

const empress = function(p: Ink, a: Actor, time: number) {
	const { wind, strike, arc, stagger } = action(a);
	const crown = a.technique === 'crown';
	const blade = a.technique === 'flash';
	const enrage = a.hp <= a.maxHp / 2;
	const wave = Math.sin(time * 4);
	const y = -102 + 5 * wave + 21 * wind + 16 * strike;
	const x = -9 * wind + 16 * strike - 18 * stagger;
	const halo = enrage ? scarlet : gold;
	p.part(x + 4, y - 27, time * 0.42, 1 + wind * 0.2);
	p.dot(0, 0, 48, black);
	p.dot(0, 0, 46, halo);
	p.dot(0, 0, 41, '#75142e');
	p.dot(0, 0, 38, '#3c1534');
	for (let i = 0; i < 12; i++) {
		p.shape(halo, 'M-6 -44 L0 -61 6 -44 0 -37Z', black);
		p.shape(ivory, 'M0 -55 L2 -45 -2 -45Z');
		p.ctx.rotate(Math.PI / 6);
	}
	p.end();
	for (const side of [-1, 1]) {
		p.part(x + side * 10, y + 2, side * (0.14 * wave - 0.33 * wind + 0.18 * strike), side, 1);
		for (let i = 0; i < 5; i++) {
			p.part(0, i * 3, i * 0.3 - 0.28 + Math.sin(time * 4 + i) * 0.06, 1 - i * 0.054);
			p.shape(ink, 'M0 -10 Q52 5 109 -45 Q104 -15 85 -4 L94 -6 Q78 20 39 17 L49 22 Q21 29 0 12Z', black, 3);
			p.shape(plum, 'M17 0 Q65 -2 106 -41 Q77 -6 39 3 L52 5 17 13 34 5Z');
			p.shape(halo, 'M3 3 L74 -12 105 -39 85 -14 68 -6 70 -12Z');
			p.shape(wine, 'M0 -6 L48 -4 14 4 37 6 6 14Z');
			p.end();
		}
		p.end();
	}
	p.part(x, y, -0.19 * wind + 0.46 * strike - 0.38 * stagger);
	p.shape(black, 'M-13 -50 L15 -42 17 13 -8 26 -62 57 -43 31 -78 39 -49 11 -28 -1 -24 -32Z', black, 3);
	p.shape(plum, 'M-11 -46 L-20 2 -56 27 -30 17 -44 32 -8 10Z');
	p.shape(wine, 'M-18 -7 L15 -10 26 22 16 38 Q31 58 48 90 L28 82 12 102 4 73 -9 94 -26 85 -45 96 -40 78 -63 80 Q-20 35 -20 23Z', black, 3);
	p.shape(scarlet, 'M-14 24 L14 13 12 26 36 76 10 55 4 36 -2 62 -18 76 -9 41 -34 69Z');
	p.shape(gold, 'M-46 62 L-15 79 -4 67 2 71 -17 85 -51 69Z M11 96 L19 75 36 82 25 84Z');
	p.shape(ink, 'M-22 -9 L15 -13 23 9 16 22 21 35 13 71 0 53 -13 62 -24 42 -18 18Z', black, 2);
	p.shape(gold, 'M-19 -7 L7 6 12 -11 20 0 9 18 -19 0Z M-17 15 L19 17 17 23 -18 21Z M-18 27 L6 34 17 28 13 36 6 39 -18 32Z M-15 39 L9 46 14 41 12 53Z');
	p.shape(ivory, 'M-14 -36 L9 -43 17 -25 12 -12 1 -10 -11 -15Z', black, 2);
	p.shape(black, 'M-16 -24 L-18 -45 12 -45 17 -32 3 -35 9 -29 -8 -33 -8 -9 -19 1Z');
	p.shape(wine, 'M-6 -29 L5 -25 2 -22Z M10 -25 L18 -30 13 -22Z M4 -16 L12 -17 9 -13Z');
	p.shape(halo, 'M-28 -53 L-13 -44 -11 -60 0 -47 7 -69 13 -44 25 -56 20 -32 2 -39 -19 -37Z', black, 2);
	p.shape(scarlet, 'M0 -44 L6 -55 12 -43 5 -36Z', black);
	bell(p, -13, -26, 0.13 * wave);
	p.end();
	const hx = x + 18 + 28 * strike - 36 * wind;
	const hy = y + 29 - 16 * strike - 41 * wind;
	p.part(x - 14, y + 3, 0, 1.4);
	arm(p, 0, 0, (hx - x + 14) / 1.4, (hy - y - 3) / 1.4, wine, plum, gold);
	p.shape(gold, 'M-16 -3 L-9 -14 6 -9 10 -1 -3 7 -20 6Z', black, 2);
	p.shape(ink, 'M-16 1 L-9 -11 7 -4 -3 -3 0 1Z');
	p.end();
	if (blade || crown) {
		katana(p, hx, hy, 0.46 - 2.67 * wind - 0.29 * strike, scarlet, 1.27);
		slash(p, x, y + 4, 0.65, crown ? 213 : 156, crown ? 5.6 : 3.1, halo, arc, crown ? 0.48 : 0.66);
	} else {
		p.part(hx, hy, -0.48 - 1.52 * wind);
		for (let i = 0; i < 8; i++) {
			p.shape(i % 2 ? scarlet : wine, 'M-8 -48 L9 -49 2 -16 0 3Z', black, 1.2);
			p.shape(gold, 'M-2 -47 L0 -52 1 -40 1 0 -1 -1Z');
			p.ctx.rotate(0.32);
		}
		p.end();
	}
};

export const drawKeeper = function(p: Ink, a: Actor, time: number) {
	switch (a.kind) {
		case 'stag': return stag(p, a, time);
		case 'spider': return spider(p, a, time);
		case 'dragon': return dragon(p, a, time);
		case 'empress': return empress(p, a, time);
	}
};
