import type { Effect, Expedition, Fighter } from './away';

export const awayWidth = 840;
export const awayHeight = 580;
const pitch = 116;
const depth = 106;
const xAt = function(i: number) { return 72 + (i % 7) * pitch; };
const yAt = function(i: number) { return 78 + Math.floor(i / 7) * depth; };
export const tileAt = function(x: number, y: number) {
	const col = Math.floor((x - 14) / pitch);
	const row = Math.floor((y - 25) / depth);
	if (col < 0 || col >= 7 || row < 0 || row >= 5) return;
	return row * 7 + col;
};

type Context = CanvasRenderingContext2D;
const ink = '#091522';
const cream = '#fff1d6';
const gold = '#ffc15c';
const red = '#ff654c';
const aqua = '#60e6d6';
const mint = '#84f591';

const shape = function(ctx: Context, path: string, fill: string, edge = ink, weight = 3) {
	const figure = new Path2D(path);
	ctx.fillStyle = fill;
	ctx.fill(figure);
	if (weight) {
		ctx.lineWidth = weight;
		ctx.strokeStyle = edge;
		ctx.stroke(figure);
	}
};
const oval = function(ctx: Context, x: number, y: number, w: number, h: number, fill: string) {
	ctx.fillStyle = fill;
	ctx.beginPath();
	ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
	ctx.fill();
};
const rect = function(ctx: Context, x: number, y: number, w: number, h: number, fill: string) {
	ctx.fillStyle = fill;
	ctx.fillRect(x, y, w, h);
};

const revolver = function(ctx: Context) {
	shape(ctx, 'M-4 4L6 -5L30 -5L30 -8L46 -8L46 4L33 4L29 9L13 9L4 19L-7 16Z', '#364359');
	shape(ctx, 'M1 -4L18 -9H32V-2H7Z', '#c4bbac', ink, 1.7);
	shape(ctx, 'M14 0H27L26 6H14Z', '#896047', ink, 1.6);
	rect(ctx, 42, -5, 3, 6, gold);
	rect(ctx, 19, 1, 2, 4, '#f3b85b');
};

const gunslinger = function(ctx: Context, color: string, sway: number, portrait: number) {
	const coat = ['#c34535', '#386082', cream, '#bb8c49', '#537146', '#385587'][portrait] ?? color;
	const skin = ['#ec995e', '#975133', '#ffca91', '#d99863', '#e8a871', '#ad5939'][portrait] ?? '#ec995e';
	// Slit riding coat behind the boots and the holster.
	shape(ctx, `M-17 -7Q-18 16 ${-40 + sway} 32L-19 30L-4 20L-9 35L19 28L12 -6Z`, '#224356');
	shape(ctx, `M-18 -2Q-24 15 ${-36 + sway} 28L-27 24L-9 3Z`, color, ink, 0);
	shape(ctx, 'M-14 9L12 8L17 28L24 31L25 37H9L2 22L-5 27L-6 34L-19 38L-26 34L-19 26Z', '#413745');
	shape(ctx, 'M-18 21L-7 23M10 23L18 21', ink, '#c28b58', 2.4);
	shape(ctx, 'M-21 -8L-5 -14L11 -10L17 5L11 16L-14 17L-22 5Z', coat);
	shape(ctx, 'M-18 -2L-12 12L9 16L15 3L2 8Z', '#14233899', ink, 0);
	shape(ctx, 'M-20 9L11 13L12 18L-19 16Z', '#865137', ink, 2);
	rect(ctx, -6, 13, 6, 4, gold);
	shape(ctx, 'M-10 -12L-4 4L9 6L18 -13Z', '#864336', ink, 2);
	revolver(ctx);
	shape(ctx, 'M-22 -5L-11 -3L-6 7L3 5L6 13L-12 17L-23 8Z', coat);
	shape(ctx, 'M-7 6L1 2L7 4L7 11L-4 14Z', '#e6a15d', ink, 2.5);
	shape(ctx, 'M-24 -18L-15 -2L4 -4L-6 -13Z', color, ink, 2);
	// Face in the hat shadow, lit only along the front.
	shape(ctx, 'M-16 -26L15 -30L21 -14L14 -8L-1 -7L-13 -13Z', skin);
	shape(ctx, 'M11 -24L17 -23L19 -15L14 -12L8 -13Z', '#ffd39666', ink, 0);
	shape(ctx, 'M-13 -20L18 -23L19 -17L6 -15L-9 -16Z', ink, ink, 2);
	shape(ctx, 'M4 -20L16 -21L14 -18L5 -18Z', aqua, ink, 0);
	shape(ctx, 'M-13 -14L14 -12L10 -7L0 -3L-10 -8Z', color, ink, 2);
	if (portrait === 1) {
		shape(ctx, 'M-19 -13L-24 -22L-22 -31L-17 -34L-14 -41L-8 -40L0 -45L8 -40L16 -40L22 -28L-9 -23Z', '#342b37');
		shape(ctx, 'M-21 -23L-3 -30M-4 -15L8 -11L17 -14L14 -6L4 -6Z', '#2c2230', ink, 3);
		for (const x of [-2, 14]) {
			oval(ctx, x, -31, 10, 9, ink);
			oval(ctx, x, -31, 8, 7, gold);
			oval(ctx, x, -31, 5, 5, '#233348');
			oval(ctx, x + 2, -33, 2, 1.6, cream);
		}
		return;
	}
	if (portrait === 2) {
		shape(ctx, 'M-6 -18L-13 -9L-20 -9L-19 -1L-26 7L-31 5L-35 15L-36 1L-33 -7L-26 -11L-24 -26Z', '#bda69f');
		shape(ctx, 'M-23 -12L-24 -32L-11 -42L10 -45L22 -32L21 -24L8 -36L-1 -25L-12 -21L-15 -12Z', '#f3dcca');
		shape(ctx, 'M-12 -38L-19 -28L-7 -34L3 -39', 'transparent', '#b59a9c', 3);
		return;
	}
	if (portrait === 3) {
		shape(ctx, 'M-16 -16L-19 -30L-9 -41L7 -41L16 -32L18 -23L1 -22L-8 -18Z', skin);
		shape(ctx, 'M-16 -32L-8 -38L4 -38L-8 -34Z', '#ffcb8a', ink, 0);
		shape(ctx, 'M-8 -17L-2 -10L14 -15L24 -7L13 -9L5 -4L3 0L-8 -4L-14 -13Z', '#d6c4b2', ink, 2);
		return;
	}
	if (portrait === 0 || portrait === 4) {
		shape(ctx, 'M-18 -15L-28 -21L-24 -34L-13 -36L-14 -44L1 -40L13 -47L15 -38L23 -35L19 -22L8 -29L2 -23L-10 -22Z', '#2d2637');
		if (portrait === 0) {
			shape(ctx, 'M-23 -27L-16 -35L16 -36L22 -29L-11 -24Z', '#fa7636', ink, 2);
			shape(ctx, 'M-21 -26L-38 -19L-28 -19L-33 -13L-20 -19Z', '#fa7636', ink, 2);
		} else {
			shape(ctx, 'M-22 -17Q-25 -41 -4 -44M-15 -16Q-5 -7 8 -12', 'transparent', ink, 4);
			oval(ctx, -17, -22, 10, 12, ink);
			oval(ctx, -17, -22, 7, 9, cream);
			rect(ctx, -19, -26, 4, 8, '#bf5038');
		}
		return;
	}
	shape(ctx, 'M-32 -29Q-30 -18 -12 -19L28 -25L36 -32Q30 -35 17 -34L-5 -36Z', '#744633');
	shape(ctx, 'M-34 -30L-20 -28L-16 -44L-6 -40L6 -45L14 -41L19 -30L35 -32L19 -25L-13 -21L-28 -23Z', cream);
	shape(ctx, 'M-19 -34L-7 -32L12 -35L16 -40L19 -30L-17 -26Z', '#a45c36', ink, 0);
	shape(ctx, 'M-18 -32L15 -36L17 -31L-19 -27Z', '#503136', ink, 1.5);
	shape(ctx, 'M-31 -29L-16 -26L25 -31L15 -27L-15 -22Z', '#ffdc8f', ink, 0);
	rect(ctx, 4, -35, 5, 5, gold);
};

const raider = function(ctx: Context, role: Fighter['role']) {
	const heavy = role === 'warden';
	const knife = role === 'blade';
	shape(ctx, 'M-16 9L17 9L19 26L27 31V37H8L2 25L-6 27L-9 37H-25L-21 26Z', '#392936');
	shape(ctx, 'M-21 -12L13 -13L22 -2L14 18L-13 18L-23 3Z', '#813237');
	shape(ctx, 'M-12 6L11 2L18 8L9 15L-12 12Z', '#ed5939', ink, 1.8);
	shape(ctx, 'M-18 21L-8 23M8 23L18 21', ink, '#ed5939', 3);
	if (knife) {
		shape(ctx, 'M2 9L35 -15L48 -20L41 -6L20 10L24 15L11 15Z', '#ff984a');
		shape(ctx, 'M18 4L45 -17L38 -7L21 5Z', cream, ink, 0);
	} else {
		revolver(ctx);
	}
	shape(ctx, 'M-22 -4L-11 -4L-4 6L5 5L9 13L-11 16L-23 10Z', '#4f4052');
	shape(ctx, 'M-26 -18L-12 -16L-7 -7L-11 1L-27 -2L-32 -7Z', '#cd4236');
	shape(ctx, 'M-27 -14L-13 -14L-25 -10L-30 -9Z', '#ff9a62', ink, 0);
	if (heavy) {
		shape(ctx, 'M-36 -23L-19 -18L-9 -9L-10 1L-32 3L-39 -7Z', '#753839');
		shape(ctx, 'M-35 -10L-29 -19L-23 -10L-14 -9L-28 -6Z', '#ffb953', ink, 0);
	}
	shape(ctx, 'M-20 -25L-13 -39L7 -43L18 -33L23 -17L12 -4L-4 -8L-13 -13Z', '#893139');
	shape(ctx, 'M-17 -24L-10 -37L7 -40L17 -32L13 -25Z', '#ed5437', ink, 0);
	shape(ctx, 'M-9 -37L3 -38L-8 -34L-14 -28Z', '#ffac65', ink, 0);
	shape(ctx, 'M-4 -25L20 -28L20 -18L11 -11L-1 -15Z', ink, ink, 2);
	shape(ctx, 'M-1 -24L19 -24L15 -20L8 -19Z', '#ff763c', ink, 0);
	rect(ctx, 10, -23, 7, 2, cream);
	shape(ctx, 'M1 -13L12 -16L19 -13L16 -5L8 -3L-1 -7Z', '#86717a', ink, 2);
	shape(ctx, 'M6 -12L5 -7M11 -13V-6M15 -12V-8', ink, ink, 2);
	if (knife) shape(ctx, 'M-14 -32L-21 -47L-6 -41L2 -48L13 -39L2 -37Z', '#d8c698');
	if (heavy) shape(ctx, 'M-19 -25L-15 -39L0 -46L16 -41L22 -30L4 -34Z', '#ab8890');
};

const drawFighter = function(ctx: Context, unit: Fighter, time: number, selected: boolean, hp: number) {
	const player = unit.role === 'hand';
	const accent = player ? aqua : red;
	const sway = Math.sin(time * 3 + unit.at * .8);
	oval(ctx, -2, 31, 36, 10, '#040b15a1');
	if (selected) {
		oval(ctx, -2, 31, 36, 10, aqua);
		oval(ctx, -2, 30, 33, 8, '#205355');
	}
	ctx.save();
	ctx.translate(-2, sway * 1.7);
	if (player) gunslinger(ctx, unit.vitals.color, sway * 3, unit.portrait);
	else {
		ctx.scale(-1, 1);
		raider(ctx, unit.role);
	}
	ctx.restore();
	if (unit.guard) {
		shape(ctx, 'M16 -1L31 -7L46 -1L43 16L31 25L19 16Z', '#286b7a', aqua);
		shape(ctx, 'M23 6L29 13L39 0', 'transparent', cream, 3);
	}
	if (unit.spent) {
		shape(ctx, 'M-39 -8L-31 1L-19 -14', 'transparent', ink, 9);
		shape(ctx, 'M-39 -8L-31 1L-19 -14', 'transparent', aqua, 4);
	}
	rect(ctx, -40, 38, 80, 12, ink);
	rect(ctx, -37, 41, 74, 6, '#491f29');
	rect(ctx, -37, 41, 74 * hp / unit.max, 6, accent);
	for (let n = 20; n < unit.max; n += 20) rect(ctx, -37 + 74 * n / unit.max, 41, 2, 7, ink);
};

const rocks = function(ctx: Context, variant: number) {
	oval(ctx, -3, 23, 48, 18, '#512934');
	shape(ctx, 'M-42 8L-29 -23L-12 -36L13 -33L30 -21L31 -6L42 6L39 26L21 37L-21 32L-39 23Z', '#85473b');
	shape(ctx, 'M-38 5L-30 -21L-12 -35L14 -31L28 -21L16 -9L-8 -8L-20 2Z', '#e2975d', ink, 1.8);
	shape(ctx, 'M-27 -21L-10 -32L13 -30L23 -24L-6 -28Z', '#ffd08a', ink, 0);
	shape(ctx, 'M-20 2L-8 -8L12 -7L5 9L-13 13Z', '#ae5c45', ink, 0);
	shape(ctx, 'M-15 20L-6 11L16 6L30 -7L42 8L37 15L19 22Z', '#b86b4b', ink, 1.6);
	shape(ctx, 'M-27 26L-23 10L-13 19L-18 30Z', '#512f38', ink, 0);
	if (variant % 2) {
		ctx.translate(-27, -11);
		const cactus = 'M0 18V-19M0 2L-11 -1L-12 -10M1 -4L11 -8L12 -17';
		shape(ctx, cactus, 'transparent', '#282c32', 13);
		shape(ctx, cactus, 'transparent', '#53725f', 8);
		shape(ctx, 'M-2 11V-19M9 -10L10 -16', 'transparent', '#aabd7a', 2);
	}
};

const crate = function(ctx: Context, hull: string) {
	shape(ctx, 'M-44 10L-32 -28L25 -35L44 -22L44 28L28 38L-31 36L-44 29Z', '#142134');
	shape(ctx, 'M-43 -18L-32 -33H31L43 -19L33 -7H-32Z', hull);
	shape(ctx, 'M-40 -19L-30 -30H29L38 -21L26 -27H-26Z', '#9aacaf', ink, 0);
	shape(ctx, 'M-41 -16L-33 -7H33L41 -14V26L33 34H-32L-41 27Z', '#314055', ink, 2);
	shape(ctx, 'M-32 -5H32V27L28 32H-28L-32 28Z', hull, ink, 2);
	shape(ctx, 'M-26 4L-17 -1H18L26 4V19L18 26H-18L-26 19Z', '#122131', ink, 1);
	for (const x of [-23, -11, 1, 13]) {
		ctx.save();
		ctx.translate(x, 6);
		shape(ctx, 'M0 0L7 0L14 11H7Z', '#bb7950', ink, 0);
		ctx.restore();
	}
	shape(ctx, 'M-21 -31L-29 -20L-24 -6V26M24 -31L29 -20L24 -6V26', 'transparent', ink, 3);
	rect(ctx, -12, -21, 24, 4, '#192535');
	rect(ctx, -11, -20, 14, 2, '#ff7847');
};

const palette = {
	planet: { base: '#ac6044', light: '#cc7952', dark: '#733c39', detail: '#d48859', edge: '#5a3433' },
	wreck: { base: '#273f4e', light: '#355866', dark: '#182833', detail: '#497080', edge: '#13202b' },
	boarding: { base: '#443144', light: '#593c4c', dark: '#2c2335', detail: '#81515c', edge: '#1c1727' },
	defense: { base: '#354664', light: '#3f5576', dark: '#1a273d', detail: '#556f86', edge: '#141d31' },
};

const terrain = function(ctx: Context, kind: Expedition, map: string, seed: number) {
	const p = palette[kind];
	const planet = kind === 'planet';
	ctx.lineJoin = 'round';
	ctx.lineCap = 'round';
	rect(ctx, 0, 0, awayWidth, awayHeight, ink);
	rect(ctx, 12, 14, 816, 552, p.edge);
	rect(ctx, 11, 21, 818, 535, p.edge);
	for (let i = 0; i < 35; i++) {
		const variant = Math.abs((i + 5) * 821 + seed * 71);
		ctx.save();
		ctx.translate(xAt(i), yAt(i));
		const base = (rowOf(i) + i % 7) % 2 ? p.base : p.light;
		rect(ctx, -57, -52, 114, 104, base);
		if (planet) {
			shape(ctx, 'M-57 22L-28 33L3 32L42 41L57 40V52H-57Z', '#6c323025', ink, 0);
			for (let n = 0; n < 11; n++) {
				const r = Math.cos(variant + 3 * n);
				const s = Math.sin(variant * n);
				rect(ctx, r * 45, s * 43, 4 + r * 3, 2, n % 2 ? '#8a463c' : '#de8962');
			}
			if (variant % 3 !== 1) {
				shape(ctx, 'M-55 -25L-32 -23L-15 -11L-21 4M-15 -11L10 -8', 'transparent', '#82413483', 2);
			}
		} else {
			shape(ctx, 'M-56 -42L-45 -51H45L56 -40M-55 45L-45 51H40L55 39', 'transparent', p.detail, 2);
			shape(ctx, 'M-51 27V-31L-40 -42H-23M52 -23V32L44 42H31', 'transparent', p.dark, 2);
			for (const x of [-46, 46]) {
				oval(ctx, x, -37, 2, 2, p.dark);
				oval(ctx, x, 37, 2, 2, p.dark);
			}
			if (variant % 3 === 0) {
				for (let y = -18; y < 20; y += 9) rect(ctx, -29, y, 58, 4, p.dark);
			}
			if (kind === 'wreck' && variant % 4 === 1) {
				shape(ctx, 'M-37 52Q-23 19 -48 7L-58 2M-47 52L-39 27L-56 16', 'transparent', '#14192a', 4);
				shape(ctx, 'M-26 52Q-14 17 -36 6L-58 -6', 'transparent', '#a95843', 3);
			}
		}
		if (map[i] === '#') {
			if (planet) rocks(ctx, variant);
			else crate(ctx, p.detail);
		}
		if (map[i] === '=') {
			shape(ctx, 'M-50 -31L-42 -42H42L50 -31V-15H-50Z', '#375266', ink, 3);
			shape(ctx, 'M-50 -31L-42 -42H42L50 -31Z', '#89a7a7', ink, 2);
			shape(ctx, 'M-42 -24H-15M15 -24H42', 'transparent', aqua, 3);
		}
		ctx.restore();
	}
	// Steel seams and lights built into the edge of the playing field.
	for (let i = 0; i < 7; i++) {
		for (const y of [3, 558]) {
			const x = xAt(i);
			rect(ctx, x - 53, y, 106, 18, p.dark);
			rect(ctx, x - 50, y + 3, 100, 3, p.detail);
			rect(ctx, x - 27, y + 9, 54, 4, ink);
			const light = kind === 'boarding' ? red : planet ? '#ea9b55' : '#68cbcf';
			if (i % 2 === 0) rect(ctx, x - 22, y + 9, 44, 3, light);
		}
	}
};
const rowOf = function(i: number) { return Math.floor(i / 7); };

const shield = function(ctx: Context) {
	shape(ctx, 'M-14 -7L0 -13L14 -7L12 6L0 16L-12 6Z', ink, aqua, 3);
	shape(ctx, 'M0 -7L8 -4L6 3L0 9Z', aqua, ink, 0);
};

const pickup = function(ctx: Context, type: 'kit' | 'helm' | 'case', pulse: number) {
	oval(ctx, 0, 29, 36, 8, '#06132377');
	ctx.translate(0, pulse * 3);
	if (type === 'kit') {
		shape(ctx, 'M-30 -9L-21 -17H21L30 -9V17L22 24H-22L-30 17Z', '#286554', ink, 4);
		shape(ctx, 'M-27 -8L-20 -15H20L27 -8Z', '#91ce94', ink, 0);
		shape(ctx, 'M-6 -12H6V-2H16V9H6V19H-6V9H-16V-2H-6Z', mint, ink, 2);
	} else {
		if (type === 'case') {
			shape(ctx, 'M-32 -8L-22 -18H22L32 -8V18L24 25H-24L-32 18Z', '#a65e2d', ink, 4);
			shape(ctx, 'M-30 -7L-20 -16H20L30 -7V4H-30Z', gold, ink, 2);
			shape(ctx, 'M-14 -15V22M14 -15V22', 'transparent', '#6f3c2f', 5);
			rect(ctx, -6, 1, 12, 11, cream);
		} else {
			shape(ctx, 'M-23 23L-16 4H16L23 23Z', '#333946');
			shape(ctx, 'M-36 10L-29 -17H29L36 10Z', '#14243a', gold, 3);
			for (let i = 0; i < 5; i++) rect(ctx, -20 + 9 * i, -6, 5, 9, i % 2 ? cream : gold);
		}
		shape(ctx, 'M-17 -41L0 -35L17 -41L0 -23Z', gold);
	}
};

type Board = {
	crew: Fighter[];
	raiders: Fighter[];
	targets: Set<number>;
	kits: Set<number>;
	carrier: Fighter | undefined;
	active: Fighter | undefined;
	cursor: number;
	reach: Map<number, number[]>;
	inRange: (at: number) => boolean;
	effects: Effect[];
};
const corners = 'M-50 -24V-45H-27M27 -45H50V-24M50 24V45H27M-27 45H-50V24';
const brackets = 'M-54 -30V-50H-30M30 -50H54V-30M54 30V50H30M-30 50H-54V30';

const impact = function(ctx: Context, effect: Effect, t: number) {
	if (t < 0 || effect.kind === 'stride') return;
	const heal = effect.kind === 'heal';
	const take = effect.kind === 'take';
	const color = heal ? mint : take ? gold : effect.unit.role === 'hand' ? aqua : red;
	const x = xAt(effect.end);
	const y = yAt(effect.end);
	ctx.save();
	ctx.translate(x, y);
	ctx.globalAlpha = Math.min(1, 2.3 - 4 * t);
	if (effect.kind === 'fire' && effect.unit.role === 'blade' && t < .22) {
		shape(ctx, 'M-37 40Q-21 -11 42 -39Q4 -9 -37 40Z', cream, red, 4);
	} else if (effect.kind === 'fire' && t < .18) {
		const dx = xAt(effect.start) - x;
		const dy = yAt(effect.start) - y;
		const muzzle = 1 - 32 / Math.hypot(dx, dy);
		ctx.beginPath();
		ctx.moveTo(dx * muzzle, dy * muzzle);
		ctx.lineTo(0, 0);
		ctx.strokeStyle = color;
		ctx.lineWidth = 9;
		ctx.stroke();
		ctx.strokeStyle = cream;
		ctx.lineWidth = 3;
		ctx.stroke();
	}
	for (let i = 0; i < 9; i++) {
		const a = i * 2.4;
		const r = 15 + t * (90 + (i % 3) * 42);
		oval(ctx, Math.cos(a) * r, Math.sin(a) * r, 6 - 8 * t, 4, i % 2 ? color : cream);
	}
	if (effect.amount) {
		ctx.font = '900 32px sans-serif';
		ctx.textAlign = 'center';
		ctx.strokeStyle = ink;
		ctx.lineWidth = 7;
		ctx.fillStyle = color;
		const text = (heal ? '+' : '−') + effect.amount;
		const offset = effect.kind === 'fire' && effect.unit.role !== 'hand' ? 32 * ((effect.start % 3) - 1) : 0;
		ctx.strokeText(text, offset, 8 - 66 * t);
		ctx.fillText(text, offset, 8 - 66 * t);
	}
	ctx.restore();
};

export const makeBoard = function(kind: Expedition, map: string, seed: number) {
	let backdrop: HTMLCanvasElement | undefined;
	let sequence: Effect[] = [];
	let since = 0;
	return function(ctx: Context, time: number, board: Board) {
		if (!backdrop) {
			backdrop = document.createElement('canvas');
			backdrop.width = awayWidth;
			backdrop.height = awayHeight;
			const bg = backdrop.getContext('2d');
			if (bg) terrain(bg, kind, map, seed);
		}
		if (board.effects.length) {
			sequence = board.effects.slice();
			since = time;
		}
		const age = time - since;
		if (age > 1.2) sequence = [];
		const pulse = Math.sin(time * 4);
		const { cursor, active } = board;
		ctx.save();
		ctx.lineJoin = 'round';
		ctx.lineCap = 'round';
		ctx.drawImage(backdrop, 0, 0);
		for (let i = 0; i < map.length; i++) {
			ctx.save();
			ctx.translate(xAt(i), yAt(i));
			if (board.reach.has(i) && active?.at !== i) {
				rect(ctx, -55, -50, 110, 100, '#007e9173');
				shape(ctx, corners, 'transparent', aqua, 4);
				oval(ctx, 0, 0, 5, 5, aqua);
			}
			if (map[i] === '=') {
				ctx.save();
				ctx.translate(0, -24);
				shield(ctx);
				ctx.restore();
			}
			if (board.kits.has(i)) pickup(ctx, 'kit', pulse);
			if (board.targets.has(i)) pickup(ctx, kind === 'boarding' ? 'helm' : 'case', pulse);
			if (i % 7 === 0 && board.carrier) {
				ctx.translate(pulse * 3, 0);
				shape(ctx, 'M-30 -18L-51 0L-30 18V8H-8V-8H-30Z', gold);
			}
			ctx.restore();
		}
		const path = board.reach.get(cursor);
		if (path && path.length > 1) {
			ctx.beginPath();
			path.forEach(function(at) { ctx.lineTo(xAt(at), yAt(at)); });
			ctx.strokeStyle = cream;
			ctx.setLineDash([2, 11]);
			ctx.lineWidth = 4;
			ctx.stroke();
			ctx.setLineDash([]);
		}
		for (const unit of [...board.raiders, ...board.crew]) {
			// Orders settle atomically. Replay the health changes in volley order.
			let hp = unit.vitals.hp;
			let impactAge = Infinity;
			for (const e of sequence) {
				if (e.kind !== 'fire' || e.victim !== unit) continue;
				if (age < e.delay) hp += e.amount;
				else impactAge = age - e.delay;
			}
			if (hp <= 0 && impactAge > .23) continue;
			const at = unit.at;
			const step = sequence.find(function(s) { return s.kind === 'stride' && s.unit === unit; });
			ctx.save();
			if (step?.kind === 'stride') {
				const progress = Math.min(1, Math.max(0, (age - step.delay) * 4)) * (step.path.length - 1);
				const part = Math.floor(progress);
				const f = progress - part;
				const prev = step.path[part] ?? at;
				const next = step.path[part + 1] ?? at;
				ctx.translate(xAt(prev) * (1 - f) + xAt(next) * f, yAt(prev) * (1 - f) + yAt(next) * f - 8 * Math.sin(f * Math.PI));
			} else ctx.translate(xAt(at), yAt(at));
			if (impactAge < .23) {
				const kick = Math.sin(Math.PI * impactAge / .23);
				ctx.translate(kick * (unit.role === 'hand' ? -9 : 9), -4 * kick);
				ctx.rotate(kick * (unit.role === 'hand' ? -.15 : .15));
				if (hp <= 0) ctx.globalAlpha = 1 - impactAge / .23;
			}
			if (unit === active) {
				shape(ctx, brackets, 'transparent', aqua, 4);
				shape(ctx, 'M-53 -49H-26L-53 -22Z', aqua, ink, 2);
			} else if (unit.role !== 'hand' && board.inRange(at)) {
				shape(ctx, corners, 'transparent', red, 5);
			}
			drawFighter(ctx, unit, time, unit === active, hp);
			if (map[at] === '=') {
				ctx.save();
				ctx.translate(35, -19);
				ctx.scale(.8, .8);
				shield(ctx);
				ctx.restore();
			}
			if (unit === board.carrier) shape(ctx, 'M-42 -20L-29 -7L-42 6L-55 -7Z', gold);
			ctx.restore();
		}
		ctx.save();
		ctx.translate(xAt(cursor), yAt(cursor));
		shape(ctx, brackets, 'transparent', ink, 10);
		shape(ctx, brackets, 'transparent', cream, 6 + pulse);
		ctx.restore();
		for (const effect of sequence) {
			const t = age - effect.delay;
			if (t < .55) impact(ctx, effect, t);
		}
		for (let i = 0; i < 30; i++) {
			const x = ((i + 1) * 137 + time * (kind === 'planet' ? 45 : 3)) % awayWidth;
			const y = (i * 67 + 31 + (time * (13 + i % 8)) % awayHeight) % awayHeight;
			ctx.globalAlpha = .22 * (1 + Math.sin(i + time * 2));
			if (kind === 'planet') rect(ctx, x, y, 7, 2, '#ffe692');
			else rect(ctx, x, y, 3, 3, '#9ec0d6');
		}
		ctx.restore();
	};
};
