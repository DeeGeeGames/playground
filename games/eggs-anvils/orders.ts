import type { Kind } from './cargo';

export const cols = 12;
export const rows = 6;

export interface Cell { x: number; y: number }
export interface Parcel extends Cell {
	kind: Kind;
	turn: number;
	wrap: boolean;
}

export interface Card extends Cell {
	type: 'cut' | 'fold';
	turn: number;
	length: number;
}
export interface Layout { cargo: Parcel[]; cards: Card[] }

export const goods = {
	egg: { name: 'Egg', w: 1, h: 1, mass: 1, limit: 6.9 },
	hammer: { name: 'Hammer', w: 3, h: 1, mass: 10, limit: 0 },
	ball: { name: 'Bowling ball', w: 1, h: 1, mass: 8, limit: 0 },
	anvil: { name: 'Anvil', w: 3, h: 2, mass: 24, limit: 0 },
	plant: { name: 'Orchid', w: 2, h: 2, mass: 3, limit: 7 },
	vase: { name: 'Porcelain', w: 1, h: 2, mass: 2, limit: 5.8 },
	chandelier: { name: 'Chandelier', w: 3, h: 2, mass: 4, limit: 4.9 },
	idol: { name: 'Cat relic', w: 1, h: 2, mass: 5, limit: 5.6 },
	machine: { name: 'Seismograph', w: 2, h: 2, mass: 5, limit: 4.2 },
	bottle: { name: 'Soda', w: 1, h: 2, mass: 1.5, limit: 6.5 },
};

export const money = function(cents: number) {
	return '$' + (cents / 100).toFixed(2);
};

export const size = function(p: Parcel) {
	const { w, h } = goods[p.kind];
	return p.turn % 2 ? { w: h, h: w } : { w, h };
};

export const onFloor = function(p: Parcel) {
	return p.y + size(p).h === rows;
};

export const inside = function(p: Cell) {
	return p.x >= 0 && p.y >= 0 && p.x < cols && p.y < rows;
};

export const same = function(a: Cell, b: Cell) {
	return a.x === b.x && a.y === b.y;
};

export const cells = function(piece: Parcel | Card): Cell[] {
	const { x, y, turn } = piece;
	if ('kind' in piece) {
		const { w, h } = size(piece);
		return Array.from({ length: w * h }, (_, i) => ({ x: x + i % w, y: y + Math.floor(i / w) }));
	}
	if (piece.type === 'fold') {
		const dx = turn === 1 || turn === 2 ? -1 : 1;
		const dy = turn >= 2 ? -1 : 1;
		return [{ x, y }, { x: x + dx, y }, { x, y: y + dy }];
	}
	return Array.from({ length: piece.length }, (_, i) => ({ x: x + (turn ? 0 : i), y: y + (turn ? i : 0) }));
};

export const fits = function(plan: Layout) {
	const occupied = new Set<number>();
	for (const piece of [...plan.cargo, ...plan.cards]) {
		for (const cell of cells(piece)) {
			const id = cell.y * cols + cell.x;
			if (!inside(cell) || occupied.has(id)) return false;
			occupied.add(id);
		}
	}
	return true;
};

export const cardCost = function(c: Card) {
	return c.type === 'cut' ? c.length * 15 : 40;
};

export const wrapCost = function(kind: Kind) {
	const { w, h, limit } = goods[kind];
	return limit ? 45 + w * h * 15 : 145;
};

export const cost = function(layout: Layout) {
	return layout.cards.reduce((sum, c) => sum + cardCost(c), 0)
		+ layout.cargo.reduce((sum, p) => sum + (p.wrap ? wrapCost(p.kind) : 0), 0);
};

const row = function(kind: Kind, x: number, y: number, count = 1): Parcel[] {
	return Array.from({ length: count }, (_, i) => ({ kind, x: x + i * goods[kind].w, y, turn: 0, wrap: false }));
};

export interface Order {
	name: string;
	client: string;
	quote: string;
	tip: string;
	cargo: Parcel[];
	fee: number;
	par: number;
	// Box-relative kick on the belt, two truck jolts, then the porch toss.
	hits: [number, number, number, number];
}

export const orders: [Order, ...Order[]] = [
	{
		name: 'Hard Boiled', client: 'Sunny Side Diner', quote: 'Six eggs and a hammer. Our cook likes a crisp crust.',
		tip: 'Move the hammer to the floor on the right. Cut a divider in the gap to stop it sliding into breakfast.',
		cargo: [...row('egg', 0, 5, 6), ...row('hammer', 2, 1)],
		fee: 350, par: 15, hits: [-3, -10, 2, 2],
	},
	{
		name: 'Soda Strike', client: 'Orbit Lanes', quote: 'The ball return leads straight to the soda fountain. Long story.',
		tip: 'Trap the ball low. A folded corner takes three squares and keeps it from hopping a divider.',
		cargo: [...row('bottle', 1, 2, 3), ...row('ball', 2, 0), ...row('bottle', 8, 3, 2), ...row('ball', 11, 1)],
		fee: 475, par: 45, hits: [-4, 5, -5, 3],
	},
	{
		name: 'Green Thumb', client: 'Petal Pushers', quote: 'Two prize orchids, one little weight to keep the stall from blowing away.',
		tip: 'Orchids spill if they tip past 55°. Keep their pots upright and leave them no room to roll.',
		cargo: [...row('plant', 2, 3), ...row('plant', 9, 1), ...row('anvil', 0, 0)],
		fee: 575, par: 30, hits: [5, -7, 6, -6],
	},
	{
		name: 'Royal Service', client: 'The Grand Hotel', quote: 'Vases for the penthouse. Hammers for the piano tuner.',
		tip: 'Thin porcelain can ride on its side. Rotate a piece while holding it. Pad the most exposed items.',
		cargo: [...row('vase', 2, 4, 3), ...row('vase', 7, 2, 3), ...row('hammer', 1, 0), ...row('hammer', 7, 0)],
		fee: 675, par: 60, hits: [-6, 7, -6, 6],
	},
	{
		name: 'The Meowseum', client: 'City Antiquities', quote: 'Each sun cat is insured for more than this entire building.',
		tip: 'The truck hits a pothole. Build a low cardboard ceiling to keep the relics from taking flight.',
		cargo: [...row('idol', 0, 3, 4), ...row('ball', 2, 1, 2), ...row('anvil', 8, 1), ...row('egg', 10, 5, 2)],
		fee: 800, par: 90, hits: [5, -6, 6, -5],
	},
	{
		name: 'High Society', client: 'Avalon Theatre', quote: 'Two crystal chandeliers. For once, we’d like a quiet opening night.',
		tip: 'Crystal is delicate. Shelter the lamps between rigid walls or pad each one to absorb impacts.',
		cargo: [...row('chandelier', 1, 4), ...row('chandelier', 6, 2), ...row('anvil', 1, 0), ...row('ball', 8, 0)],
		fee: 950, par: 75, hits: [-6, 8, -6, 7],
	},
	{
		name: 'Fault Line', client: 'Quake Lab', quote: 'We want to record the earthquake, not the ride over.',
		tip: 'Seismographs barely tolerate a knock. With the office press, use Pad to strap heavy freight to the floor.',
		cargo: [...row('machine', 2, 3, 2), ...row('hammer', 3, 1), ...row('anvil', 8, 1), ...row('bottle', 9, 4, 3)],
		fee: 1150, par: 105, hits: [6, -6, 6, -6],
	},
	{
		name: 'Garden Party', client: 'Royal Conservatory', quote: 'Mind the flowers. And the heirlooms. And the eggs for the tiny sandwiches.',
		tip: 'Stack on shelves. Separate the floor into bays, then add a second tier with its own dividers.',
		cargo: [...row('plant', 0, 4, 3), ...row('idol', 6, 1, 3), ...row('egg', 7, 5, 5), ...row('ball', 0, 0, 3), ...row('hammer', 9, 2)],
		fee: 1350, par: 330, hits: [-6, 7, -7, 6],
	},
	{
		name: 'Rush Hour', client: 'Avalon Theatre', quote: 'Our chandelier shook during the matinee. Sending up some instruments.',
		tip: 'Fast turns both ways. Fill gaps above and beside delicate instruments to stop them gaining speed.',
		cargo: [...row('chandelier', 0, 3, 2), ...row('machine', 7, 4, 2), ...row('hammer', 1, 0), ...row('anvil', 8, 0), ...row('ball', 5, 1, 3)],
		fee: 1525, par: 210, hits: [7, -8, 7, -6],
	},
	{
		name: 'Eggs & Anvils', client: 'Sunny Side Diner', quote: 'We’re opening a second location. You remember how we like our eggs?',
		tip: 'The last run has two anvils, a dozen eggs and a bumpy road. Lock down the iron and make a snug nest.',
		cargo: [...row('egg', 0, 5, 12), ...row('anvil', 1, 1), ...row('anvil', 8, 1), ...row('machine', 5, 0), ...row('plant', 5, 3)],
		fee: 1850, par: 240, hits: [-7, 8, -7, 8],
	},
];

export const orderAt = function(index: number) {
	return orders[index] ?? orders[0];
};

export const unpack = function(order: Order): Layout {
	return { cargo: order.cargo, cards: [] };
};
