import type { Actor } from './contract';
import { type Ink, black, clamp, ease, gold, ivory, mix, slash } from './ink';
import { arm, leg, katana } from './rig';

const red = '#ff3045';
const scarlet = '#a71c3c';
const iron = '#474264';
const bone = '#fae4bf';
const voidSilk = '#25213d';

export const action = function(actor: Actor) {
	const t = actor.progress;
	const striking = actor.move === 'attack';
	const recovering = actor.move === 'recover';
	const strike = striking ? ease(t * 2.65) : recovering ? 1 - ease((t - 0.16) / 0.76) : 0;
	const wind = actor.move === 'windup' ? ease(t * 1.24) : striking ? 1 - strike : 0;
	const arc = striking ? clamp(t * 5) : recovering ? 1 - ease(t * 3.8) : 0;
	const stagger = actor.move === 'hurt' ? 1 - ease(t) : 0;
	return { strike, wind, arc, stagger };
};

const wisp = function(p: Ink, actor: Actor, time: number) {
	const { strike, wind, stagger } = action(actor);
	p.part(0, -53 + Math.sin(time * 5) * 6, -stagger * 0.6, 1 + wind * 0.2 - strike * 0.14);
	for (let i = 0; i < 3; i++) {
		p.part(-7 + i * 6, -10, -0.6 + 0.53 * i + Math.sin(time * 7 + i) * 0.22);
		p.shape('#bb41ff', 'M-9 10 Q-18 -7 -5 -22 Q1 -29 -6 -42 Q10 -32 6 -18 L11 -23 Q14 -1 4 8Z');
		p.shape('#ffabef', 'M-6 -1 Q-10 -11 1 -25 L-1 -9 5 -13 4 4Z');
		p.end();
	}
	p.shape('#5d2379', 'M-20 0 L-25 -14 -11 -9 1 -20 9 -10 26 -13 18 -2 23 14 10 15 3 26 -9 16 -20 16Z', black, 2);
	p.shape('#ee8cff', 'M-20 -11 L-10 -7 -1 -17 7 -10 2 -11 -8 -1Z M-16 10 L0 17 13 9 3 23Z');
	p.dot(5, 2, 15, black);
	p.dot(6, 2, 11, wind ? gold : red);
	p.dot(7, 2, 8, ivory);
	p.shape('#6f143b', 'M9 -6 L13 1 9 10 6 1Z');
	for (let i = 0; i < 4; i++) {
		const a = i * 1.57 + time * 2;
		p.part(32 * Math.cos(a), Math.sin(a) * 24, a);
		p.shape(gold, 'M-3 0 L0 -8 3 0 0 8Z', black, 1);
		p.end();
	}
	p.end();
};

const hound = function(p: Ink, actor: Actor, time: number) {
	const { strike, wind, stagger } = action(actor);
	const run = clamp(Math.abs(actor.vx) / 200);
	const step = Math.sin(time * 20) * run;
	const y = -31 + wind * 10 - strike * 11 + step * 3;
	p.part(-23, y - 3, 0.28 * Math.cos(time * 6));
	p.shape(scarlet, 'M0 6 Q-27 7 -34 -13 L-32 -8 Q-52 -8 -50 -39 Q-45 -26 -39 -33 Q-42 -22 -29 -26 L-32 -21 Q-9 -19 2 -4Z', black);
	p.shape('#ff5c38', 'M0 0 Q-40 -8 -35 -20 L-28 -11 -24 -13Z');
	p.end();
	for (const side of [-1, 1]) {
		for (const pair of [-1, 1]) {
			const x = 17 * pair + side * 7;
			const dx = x + step * pair * side * 17 + strike * 14 * side;
			const dy = -3 - 12 * Math.max(0, side * pair * Math.cos(time * 20)) * run - strike * 18;
			p.bone(x, y, dx, dy, 32);
			p.shape(side === 1 ? iron : voidSilk, 'M-9 -1 L8 -3 4 13 -1 18 0 28 5 32 -5 32 -9 19 -5 15Z', black, 2);
			p.shape(bone, 'M-7 18 L-2 21 1 29 6 32 -3 31Z');
			p.end();
		}
	}
	p.part(0, y, 0.24 * wind - 0.5 * stagger);
	p.shape(voidSilk, 'M-30 3 L-23 -9 -8 -11 -17 -22 -4 -18 -13 -31 13 -23 18 -28 29 -8 19 13 -4 7 -13 6 -24 12Z', black, 2);
	p.shape(scarlet, 'M-29 -6 L-11 -9 0 -7 -13 -19 0 -13 -10 -28 19 -17 25 -6 8 -9 16 3 -6 -3Z');
	p.shape('#ff6846', 'M-6 -26 L17 -18 0 -18Z M-9 -15 L7 -11 2 -8Z');
	p.part(19, -9, -0.27 * strike);
	p.shape(bone, 'M-9 -18 L5 -11 21 -19 17 -6 22 0 31 4 27 11 14 10 7 16 -5 9 -13 -3 -6 -2Z', black, 2);
	p.shape('#a88083', 'M-6 -12 L3 -6 -3 -7 1 -2 0 7 11 12 6 16 -5 9 -10 0 -4 1Z');
	p.shape(black, 'M2 -7 L21 0 14 4 7 2Z M23 4 L31 4 28 9Z');
	p.shape(red, 'M6 -4 L18 0 11 1Z');
	p.shape(ivory, 'M16 10 L22 10 19 17Z', black, 1);
	p.part(7, 10, 0.6 * strike + 0.2 * wind);
	p.shape(scarlet, 'M0 0 L21 0 19 4 4 6Z', black);
	p.shape(ivory, 'M9 2 L12 -3 14 2Z');
	p.end();
	p.end();
	p.end();
	slash(p, 16, y, 0.6, 59, 1.7, red, actor.move === 'attack' ? 1 - actor.progress : 0);
};

const helms = function(p: Ink, actor: Actor, time: number) {
	const { kind } = actor;
	const charge = actor.move === 'windup';
	p.shape(black, 'M-13 -7 L-3 -15 9 -10 14 -2 9 13 -7 12 -14 6Z', black);
	if (kind === 'ronin') {
		p.shape('#76354a', 'M-12 -9 L-22 -4 -21 9 -14 5 -19 17 -6 10 -1 0Z', black);
		p.part(0, -4, 0.07 + Math.sin(time * 3) * 0.04);
		p.shape('#8c4946', 'M-32 2 L0 -15 31 2 1 5Z', black, 2);
		p.shape('#cf8052', 'M-30 2 L0 -15 -8 1 -4 -6 -18 3Z M0 -15 L12 0 6 -1Z');
		p.shape(gold, 'M-32 2 L0 -16 7 -11 0 -13Z M-25 1 L30 1 25 3 -28 3Z');
		p.end();
	} else if (kind === 'brute') {
		p.shape(scarlet, 'M-18 -5 L-8 -16 13 -11 17 -1 14 4 17 10 3 13 -11 11 -17 6Z', black);
		p.shape('#ff6546', 'M-17 -8 L-6 -14 13 -11 16 -3 10 -6 -4 -5Z M7 1 L15 2 12 7Z');
		p.shape(bone, 'M-7 -7 Q-18 -10 -14 -25 L-9 -17 -3 -11Z M9 -10 L19 -23 15 -6Z M0 11 L-1 4 4 8 14 6 15 2 16 10Z', black, 1.4);
	} else if (kind === 'guard') {
		p.shape(iron, 'M-19 -4 Q-10 -21 8 -13 L17 -3 -5 -2 -9 11 -23 8Z', black);
		p.shape(gold, 'M-15 -22 L-3 -9 6 -7 18 -22 15 -9 6 -3 -8 -5Z', black);
		p.shape('#bea07c', 'M1 4 L15 4 10 13 3 11Z');
		p.shape(black, 'M3 4 L5 4 6 11Z M8 4 L10 4 9 10Z');
	} else if (kind === 'monk') {
		p.shape('#e19550', 'M-13 -2 Q-11 -21 6 -11 L13 -3Z', black);
		p.shape(bone, 'M-7 3 L3 6 13 3 11 14 4 12 1 18 -5 11Z');
		p.dot(4, -8, 2.5, scarlet);
	} else if (kind === 'archer') {
		p.shape('#803369', 'M-20 -4 L-6 -19 7 -14 16 -4 3 -6 -4 12 -19 13Z', black);
		p.shape(bone, 'M-4 -7 L15 -4 22 2 13 3 13 11 5 13 0 7Z', black);
		p.shape(black, 'M0 -4 L15 -2 9 4 4 4Z M7 7 L8 12 6 9Z');
		p.shape(gold, 'M-5 -10 L-16 -25 -11 -15 -22 -19 -15 -11 -6 -5Z', black);
	} else {
		p.shape('#425288', 'M-23 -3 L-10 -20 7 -14 16 -4 1 -8 -5 1 -4 10 -20 12 -14 -1Z', black);
		p.shape('#7388da', 'M-21 -4 L-10 -19 6 -14 -8 -15Z M-11 -7 L0 -10 12 -5 -1 -7 -6 3Z');
		p.shape(bone, 'M-2 4 L6 7 12 3 11 10 6 14 -1 10Z');
	}
	p.shape(charge ? gold : red, 'M0 -3 L14 -1 8 2 4 2Z');
	p.shape(ivory, 'M5 -1 L12 -1 8 1Z');
	if (charge) p.shape('#ff442e', 'M6 -1 L44 -2 11 0Z');
};

const club = function(p: Ink) {
	p.shape('#793841', 'M-27 -3 L67 -3 67 3 -27 3Z', black, 2);
	p.shape(iron, 'M12 -8 L74 -15 82 -8 82 9 72 14 12 8Z', black, 2);
	p.shape(voidSilk, 'M14 0 L80 -5 80 8 73 14 13 7Z');
	p.shape(gold, 'M14 -8 L19 -9 19 9 14 8Z M71 -15 L77 -12 77 12 71 14Z');
	for (let i = 0; i < 3; i++) {
		p.part(29 + i * 16, 0, 0, 1 + i * 0.12);
		p.shape(bone, 'M-5 -9 L1 -16 5 -10Z M-5 9 L4 9 3 16Z M-4 -2 L0 -6 4 -2 0 2Z', black, 1.3);
		p.end();
	}
};

const bow = function(p: Ink, tension: number) {
	p.shape('#b7578e', 'M-18 -51 Q12 -31 3 -7 L3 7 Q12 31 -18 51 L-12 36 Q1 30 -3 10 L-3 -10 Q1 -30 -12 -36Z', black, 2);
	p.shape(bone, 'M-18 -51 L-4 -37 -10 -37 -6 -27 -16 -35Z M-18 51 L-4 37 -10 37 -6 27 -16 35Z M-4 -7 L4 -7 4 7 -4 7Z');
	const nock = -19 - 26 * tension;
	const string = new Path2D();
	string.moveTo(-16, -44);
	string.lineTo(nock, 1);
	string.lineTo(-16, 44);
	p.paint(string, '', ivory, 1);
	p.part(nock, 1);
	p.shape(tension > 0.5 ? red : ivory, 'M-5 -1 L46 -1 44 -5 58 0 44 5 46 1 -5 1Z', black, 1);
	p.end();
};

const shield = function(p: Ink) {
	p.shape(iron, 'M-18 -35 L5 -42 21 -31 19 18 9 34 -2 41 -16 27Z', black, 3);
	p.shape('#dab078', 'M-16 -32 L6 -39 20 -30 17 18 8 32 -2 39 -14 26 -10 23 0 33 11 19 13 -23 3 -32 -16 -25Z');
	p.shape(voidSilk, 'M-12 -22 L8 -27 10 12 1 28 -8 16Z');
	p.shape(gold, 'M-15 -20 L1 -3 14 -20 9 0 2 12 -10 3Z', black);
	p.shape(red, 'M-10 -9 L6 -3 1 2Z');
	p.shape(bone, 'M-6 6 L2 11 5 7 0 21Z');
};

const scythe = function(p: Ink) {
	p.shape('#504370', 'M-63 -3 L74 -4 79 0 -60 3Z', black, 2);
	p.shape('#6de4e7', 'M66 -19 Q101 7 69 82 Q73 31 59 9 L48 5 61 -4Z', black, 2);
	p.shape('#503c84', 'M67 -17 Q98 7 71 75 Q81 31 64 1Z');
	p.shape(ivory, 'M60 8 Q77 22 69 82 Q72 32 58 10Z');
	p.dot(65, 0, 7, black);
	p.dot(65, 0, 4, red);
};

export const drawYokai = function(p: Ink, actor: Actor, time: number) {
	const { kind, technique } = actor;
	if (kind === 'wisp') return wisp(p, actor, time);
	if (kind === 'hound') return hound(p, actor, time);
	const { wind, strike, arc, stagger } = action(actor);
	const brute = kind === 'brute';
	const guard = kind === 'guard';
	const archer = kind === 'archer';
	const monk = kind === 'monk';
	const reaper = kind === 'reaper';
	const cloth = brute ? scarlet : monk ? '#c85b22' : archer ? '#833066' : reaper ? '#3f3e7a' : guard ? '#4c426d' : '#9e3046';
	const plate = brute ? '#ffc663' : guard ? '#ac805f' : archer ? '#d77b9a' : reaper ? '#8295ce' : '#ce7856';
	const scale = brute ? 1.28 : reaper ? 1.11 : guard ? 1.12 : 1;
	const speed = clamp(Math.abs(actor.vx) / 190) * (1 - wind - strike);
	const step = time * (brute ? 11 : 15);
	const stride = speed * Math.sin(step);
	const hipY = -40 + 1.5 * Math.sin(time * 5) + wind * 6 + strike * 5 + speed * 3 * Math.sin(2 * step);
	const lean = 0.14 + 0.31 * speed - 0.39 * wind + 0.54 * strike - stagger * 0.63;
	const sx = 24 * Math.sin(lean);
	const sy = hipY - 24 * Math.cos(lean);
	p.part(0, 0, 0, scale * (brute ? 1.16 : 1), scale);
	if (reaper) {
		p.part(0, hipY, speed * 0.47 + Math.cos(time * 4) * 0.12);
		p.shape(voidSilk, 'M-13 -3 Q-27 17 -47 28 L-31 26 -40 33 -11 28 -20 38 3 25 5 35 17 20 16 -2Z', black);
		p.shape('#8392df', 'M-8 11 L-42 32 -15 23 -13 28 4 13 -4 31 13 17 10 4Z');
		p.end();
	} else {
		for (const side of [1, -1]) {
			const reach = mix(18 + 9 * strike, 25 * stride, speed);
			leg(p, side * 6, hipY, side * reach, -5 - 20 * Math.max(0, side * speed * Math.cos(step)), voidSilk, iron, plate);
		}
	}
	p.part(0, hipY, lean, brute ? 1.25 : 1, 1);
	if (archer) {
		p.shape(bone, 'M-16 0 L-37 -44 -33 -39 -35 -47 -30 -43 -29 -39 -25 -45 -24 -38 -9 -2Z', black);
		p.shape(iron, 'M-25 5 L-35 -28 -20 -33 -10 3Z', black);
		p.shape(gold, 'M-36 -28 L-20 -33 -19 -29 -35 -24Z');
	}
	p.shape(cloth, 'M-24 -23 L-11 -30 13 -28 19 -16 12 0 22 14 9 12 7 18 -13 16 -26 12 -15 -4Z', black, 2);
	p.shape('#120f2c82', 'M-20 -19 L-3 -14 12 -26 2 -6 11 16 -7 12 -13 14 -25 11 -9 -4Z');
	p.shape(plate, 'M-21 -23 L-13 -30 14 -27 3 -23 -13 -25Z M13 -23 L16 -17 3 -7 -12 -16 1 -13Z M-19 8 L12 13 9 15 -24 11Z');
	p.shape(voidSilk, 'M-17 -7 L15 -6 15 2 -16 2Z', black);
	p.shape(gold, 'M-16 -6 L14 -4 14 -2 -16 -4Z M1 -6 L10 -6 9 2 1 2 Z');
	if (monk) {
		for (let i = 0; i < 7; i++) {
			const x = i * 5 - 16;
			const y = -16 - x * x * 0.04;
			p.dot(x, y, 4, black);
			p.dot(x - 1, y - 1, 2.1, '#b25f4f');
		}
	}
	p.end();
	p.part(sx + 4, sy - 12, -lean * 0.1);
	if (monk) {
		p.part(0, 0, time * 0.5);
		for (let i = 0; i < 9; i++) {
			p.shape(gold, 'M-2 -20 L0 -28 2 -20 Z');
			p.ctx.rotate(Math.PI * 2 / 9);
		}
		p.end();
	}
	helms(p, actor, time);
	p.end();
	const palm = monk && technique !== 'draw';
	const reach = archer ? 34 : 11 + 20 * strike + (palm ? 9 : -18) * wind;
	const hx = sx + reach;
	const hy = sy + (archer ? 5 : 21) - (archer || guard ? 0 : palm ? 20 : 34) * wind - 11 * strike;
	arm(p, sx - 8, sy + 3, hx, hy, cloth, iron, plate);
	p.part(sx - 11, sy + 4);
	p.shape(plate, 'M-13 5 L-10 -6 1 -9 9 -4 8 4 -1 7Z', black, 2);
	p.shape(voidSilk, 'M-11 4 L-6 -4 6 -4 2 2Z');
	p.end();
	if (guard) {
		p.part(hx + 14, hy - 2, 0.12 * strike - 0.14 * wind);
		shield(p);
		p.end();
	} else if (archer) {
		arm(p, sx + 6, sy + 3, hx - 19 - 26 * wind, hy, cloth, iron, plate, -1);
		p.part(hx, hy, -stagger * 0.82);
		bow(p, wind);
		p.end();
	} else if (palm) {
		p.part(hx, hy, -wind);
		p.shape(bone, 'M-5 -4 L1 -16 4 -17 6 -4 4 6 -2 5Z', black);
		p.end();
		if (wind > 0) {
			p.dot(hx + 10, hy, 11 * wind, red);
			p.dot(hx + 11, hy, 7 * wind, ivory);
		}
	} else if (brute || reaper) {
		const angle = -0.73 - 1.53 * wind + (reaper ? 0.42 : 1.08) * strike;
		p.part(hx, hy, angle);
		if (brute) club(p);
		else scythe(p);
		p.end();
	} else {
		katana(p, hx, hy, 0.34 - 2.62 * wind - 0.12 * strike, red);
	}
	if (arc && (technique === 'draw' || brute || reaper || guard || monk)) {
		const radius = reaper ? 175 : guard ? 81 : 126;
		slash(p, sx, sy + 7, 0.78, radius, reaper ? 5.6 : 2.45, red, arc, reaper ? 0.29 : 0.55);
	}
	p.end();
};
