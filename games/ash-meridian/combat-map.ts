import type { Battle, Hex, Tile, Unit } from './combat-types';
import type { Biome } from './model';

export const COLUMNS = 13;
export const ROWS = 9;

export const random = function (state: {seed: number}) {
	state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
	return state.seed / 4294967296;
};
export const die = function (b: Battle) { return Math.floor(random(b) * 6) + 1; };
export const roll = function (b: Battle) { return die(b) + die(b); };
export const same = function (a: Hex, b: Hex) { return a.x === b.x && a.y === b.y; };
export const hex = function ({x, y}: Hex): Hex { return {x, y}; };
export const tileAt = function (b: Battle, h: Hex): Tile | undefined {
	if (h.x < 0 || h.x >= COLUMNS || h.y < 0 || h.y >= ROWS) return;
	return b.tiles[h.y * COLUMNS + h.x];
};

const q = function (h: Hex) { return h.x - Math.floor(h.y / 2); };
export const distance = function (a: Hex, b: Hex) {
	const dx = q(b) - q(a);
	const dy = b.y - a.y;
	return Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dx + dy));
};
export const heading = function (n: number) { return (n + 12) % 6; };
export const bearing = function (a: Hex, b: Hex) {
	const y = b.y - a.y;
	return heading(Math.round(Math.atan2(y * Math.sqrt(3), 2 * (q(b) - q(a)) + y) * 3 / Math.PI));
};
export const neighbor = function (h: Hex, facing: number): Hex {
	const dy = Math.sign(3 - facing) * (facing === 0 ? 0 : 1);
	const dx = facing === 0 ? 1 : facing === 3 ? -1 : h.y % 2 - Number(facing === 2 || facing === 4);
	return {x: h.x + dx, y: h.y + dy};
};

// Embedded axial coordinates allow interpolation without offset-row zigzags.
const point = function (a: Hex, b: Hex, t: number, bias: number): Hex {
	const x = q(a) + (q(b) - q(a)) * t + bias;
	const y = a.y + (b.y - a.y) * t + bias * 2;
	const z = -x - y;
	let u = Math.round(x);
	let v = Math.round(y);
	const w = Math.round(z);
	const dx = Math.abs(u - x);
	const dy = Math.abs(v - y);
	const dz = Math.abs(w - z);
	if (dx > dy && dx > dz) u = -v - w;
	else if (dy > dz) v = -u - w;
	return {x: u + Math.floor(v / 2), y: v};
};

export const line = function (a: Hex, b: Hex, bias = 0.0001): Hex[] {
	const length = distance(a, b);
	return Array.from({length: length + 1}, (_, i) => point(a, b, i / Math.max(1, length), bias));
};

export const trees = function (tile?: Tile) {
	return tile?.terrain === 'woods' ? 1 : tile?.terrain === 'forest' ? 2 : 0;
};

const trace = function (b: Battle, a: Unit, d: Unit, bias: number) {
	const start = tileAt(b, a);
	const end = tileAt(b, d);
	const eye = (start?.height ?? 0) + (a.prone ? 1 : 2);
	const top = (end?.height ?? 0) + (d.prone ? 1 : 2);
	let blocked = eye <= 0 || top <= 0;
	let cover = end?.terrain === 'water';
	let woods = 0;

	const length = distance(a, d);
	for (let i = 1; i < length; i++) {
		const tile = tileAt(b, point(a, d, i / length, bias));
		if (!tile) continue;
		const intervenes = function (height: number) {
			return height >= Math.max(eye, top) || (i === 1 && height >= eye) || (i === length - 1 && height >= top);
		};
		if (intervenes(tile.height)) blocked = true;
		if (intervenes(tile.height + 2)) woods += trees(tile);
		if (i === length - 1 && tile.height === top - 1 && eye <= top && !d.prone) cover = true;
	}
	return {blocked: blocked || woods >= 3, cover, modifier: woods + trees(end) + Number(cover)};
};

export const sight = function (b: Battle, a: Unit, d: Unit) {
	// An exact edge crossing lets the defender use the more protective side.
	const left = trace(b, a, d, 0.0001);
	const right = trace(b, a, d, -0.0001);
	return left.blocked || (!right.blocked && left.modifier >= right.modifier) ? left : right;
};

// Authored terrain anchors leave a central approach and two flanking lanes.
// Mirroring and seeding the remaining dressing varies routes within each biome.
const layouts: Record<Biome, string[]> = {
	desert: [
		'...11...11...',
		'..12...x.1...',
		'....r..r.....',
		'...x.....21..',
		'..r.......r..',
		'..12.....x...',
		'.....r..r....',
		'...1.x...21..',
		'...11...11...',
	],
	marsh: [
		'..w.~~~...w..',
		'....~...F.w..',
		'...w....w....',
		'..F..~~...w..',
		'...w.....w...',
		'..w...~~..F..',
		'....w....w...',
		'..w.F...~....',
		'..w...~~~.w..',
	],
	tundra: [
		'...w..2..w...',
		'....1.x.1....',
		'..11.....11..',
		'....w...w....',
		'...~.....~...',
		'....w...w....',
		'..11.....11..',
		'....1.x.1....',
		'...w..2..w...',
	],
};

export const mapTiles = function (biome: Biome, seed: number): Tile[] {
	const rng = {seed};
	return Array.from({length: ROWS * COLUMNS}, (_, i): Tile => {
		const x = i % COLUMNS;
		const y = Math.floor(i / COLUMNS);
		const mark = layouts[biome][seed & 1 ? ROWS - y - 1 : y]?.[seed & 2 ? COLUMNS - x - 1 : x];
		const noise = random(rng);
		const fixed = x < 2 || x > COLUMNS - 3 || (y === 4 && x >= 4 && x <= 8);
		const cell = fixed ? '.' : noise < 0.2 ? '.' : noise > 0.93 ? (biome === 'desert' ? 'r' : 'w') : mark;
		switch (cell) {
			case 'x': return {x, y, terrain: 'rock', height: 3};
			case '~': return {x, y, terrain: 'water', height: -1};
			case 'r': return {x, y, terrain: 'rough', height: 0};
			case 'w': return {x, y, terrain: 'woods', height: 0};
			case 'F': return {x, y, terrain: 'forest', height: 0};
			default: return {x, y, terrain: 'clear', height: cell === '2' ? 2 : cell === '1' ? 1 : 0};
		}
	});
};
