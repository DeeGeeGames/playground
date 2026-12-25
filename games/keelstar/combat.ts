export type Side = 0 | 1;
export type Theater = 'space' | 'ground';
export type Kind = 'frigate' | 'cruiser' | 'scout' | 'titan';

interface Profile {
	name: string;
	theater: Theater;
	hp: number;
	move: number;
	range: number;
	power: number;
}

export const stats: Record<Kind, Profile> = {
	frigate: { name: 'Frigate', theater: 'space', hp: 7, move: 3, range: 3, power: 4 },
	cruiser: { name: 'Cruiser', theater: 'space', hp: 10, move: 2, range: 3, power: 5 },
	scout: { name: 'Scout', theater: 'ground', hp: 7, move: 3, range: 2, power: 3 },
	titan: { name: 'Titan', theater: 'ground', hp: 11, move: 1, range: 3, power: 5 },
};

export interface Hex {
	q: number;
	r: number;
}

export interface Unit extends Hex {
	id: number;
	kind: Kind;
	side: Side;
	hp: number;
	facing: number;
	moved: boolean;
	done: boolean;
	guard: boolean;
}

export interface Battle {
	theater: Theater;
	units: Unit[];
	cover: Hex[];
	round: number;
	turn: Side;
	winner: Side | null;
}

export type Action =
	| { type: 'move'; id: number; to: Hex }
	| { type: 'rotate'; id: number; step: -1 | 1 }
	| { type: 'fire'; id: number; target: number }
	| { type: 'guard'; id: number }
	| { type: 'end' };

export interface Shot {
	damage: number;
	base: number;
	broadside: boolean;
	flank: boolean;
	adjacent: number;
	guard: number;
	cover: number;
	armor: number;
}

export const roundLimit = 8;
export const dirs: Hex[] = [
	{ q: 1, r: 0 }, { q: 0, r: 1 }, { q: -1, r: 1 },
	{ q: -1, r: 0 }, { q: 0, r: -1 }, { q: 1, r: -1 },
];

export const distance = function (a: Hex, b: Hex): number {
	const dq = b.q - a.q;
	const dr = b.r - a.r;
	return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
};

const origin = { q: 0, r: 0 };
const axes = [-3, -2, -1, 0, 1, 2, 3];

export const cells = axes.flatMap(r => axes.map(q => ({ q, r }))).filter(h => distance(origin, h) <= 3);

// Clockwise from east. Snap a course exactly between two facings clockwise.
export const bearing = function (from: Hex, to: Hex): number {
	const q = to.q - from.q;
	const r = to.r - from.r;
	return Math.floor(Math.atan2(Math.sqrt(3) * r, 2 * q + r) * 3 / Math.PI + 6.500001) % 6;
};

const mirror = function (p: Hex): Hex {
	return { q: -p.q, r: -p.r };
};

// A supported heavy unit can brace for the opening salvo. Normal Guard
// rules clear the stance when the defender takes its first turn.
export const startsGuarded = function (kind: Kind, defenders: readonly Kind[]) {
	return (kind === 'cruiser' || kind === 'titan')
		&& defenders.filter(k => stats[k].theater === stats[kind].theater).length > 1;
};

const deploy = function (kinds: readonly Kind[], side: Side, startId: number, row: number): Unit[] {
	const slots = [
		{ q: -2, r: 0 },
		{ q: -2.5 - row / 2, r: row },
		{ q: -2.5 + row / 2, r: -row },
		{ q: -3, r: 0 },
	];
	return kinds.map((kind, i) => {
		const slot = slots[i];
		if (!slot) throw new Error('Only four units may deploy per side');
		const guard = side === 1 && startsGuarded(kind, kinds);
		return {
			...(side === 0 ? slot : mirror(slot)),
			id: startId + i, kind, side, hp: stats[kind].hp,
			facing: side === 0 ? 0 : 3, moved: false, done: guard, guard,
		};
	});
};

export const createBattle = function (
	theater: Theater, attackers: readonly Kind[], defenders: readonly Kind[], seed: number,
): Battle {
	const row = seed & 1 ? 1 : -1;
	const ridge = { q: (seed >>> 1) % 3, r: -2 };
	const rocks = { q: (seed >>> 4) % 2, r: -1 };
	return {
		theater,
		units: [...deploy(attackers, 0, 0, row), ...deploy(defenders, 1, attackers.length, row)],
		cover: theater === 'space' ? [] : [ridge, mirror(ridge), rocks, mirror(rocks), origin],
		round: 1,
		turn: 0,
		winner: attackers.length === 0 ? 1 : defenders.length === 0 ? 0 : null,
	};
};

export const survivors = function (b: Battle, side: Side): Kind[] {
	return b.units.filter(u => u.side === side && u.hp > 0).map(u => u.kind);
};

const active = function (b: Battle, u: Unit): boolean {
	return b.winner === null && u.side === b.turn && u.hp > 0 && !u.done;
};

const contains = function (hexes: readonly Hex[], cell: Hex): boolean {
	return hexes.some(h => h.q === cell.q && h.r === cell.r);
};

export const reachable = function (b: Battle, u: Unit): Hex[] {
	if (!active(b, u) || u.moved) return [];
	const occupied = b.units.filter(v => v.hp > 0);
	return cells.filter(h => distance(h, u) <= stats[u.kind].move && !contains(occupied, h));
};

// Twice the signed projection on the unit's bow. Comparing with hex distance
// includes the bounding rays at exactly 60° and 120° without rounding angles.
const forward = function (u: Unit, v: Hex): number {
	const d = dirs[u.facing];
	if (!d) throw new Error('Invalid facing');
	const q = v.q - u.q;
	const r = v.r - u.r;
	return d.q * (2 * q + r) + d.r * (q + 2 * r);
};

export const shot = function (b: Battle, u: Unit, v: Unit): Shot | null {
	const range = distance(u, v);
	const { power, range: reach } = stats[u.kind];
	if (!active(b, u) || v.side === u.side || v.hp <= 0 || range > reach) return null;
	const broadside = b.theater === 'space' && Math.abs(forward(u, v)) <= range;
	const flank = forward(v, u) <= -range;
	const base = b.theater === 'space' && !broadside ? Math.floor(power / 2) : power;
	const adjacent = u.kind === 'scout' && range === 1 ? 1 : 0;
	const guard = v.guard ? 2 : 0;
	const cover = range > 1 && contains(b.cover, v) ? 2 : 0;
	const armor = guard + cover;
	const damage = Math.max(1, base + (flank ? 2 : 0) + adjacent - armor);
	return { damage, base, broadside, flank, adjacent, guard, cover, armor };
};

const endTurn = function (b: Battle): Battle {
	if (b.turn === 1 && b.round === roundLimit) return { ...b, winner: 1 };
	const units = b.units.map(u => u.side === b.turn
		? { ...u, guard: u.guard || !u.done, done: true }
		: { ...u, moved: false, done: false, guard: false });
	return { ...b, turn: b.turn === 0 ? 1 : 0, round: b.round + b.turn, units };
};

const maneuver = function (u: Unit, a: Extract<Action, { type: 'move' | 'rotate' }>): Unit {
	if (a.type === 'rotate') return { ...u, moved: true, facing: (u.facing + a.step + 6) % 6 };
	return { ...u, moved: true, q: a.to.q, r: a.to.r, facing: bearing(u, a.to) };
};

export const act = function (b: Battle, a: Action): Battle {
	if (b.winner !== null) return b;
	if (a.type === 'end') return endTurn(b);
	const u = b.units[a.id];
	if (!u || !active(b, u)) return b;
	const units = b.units.slice();
	if (a.type === 'fire') {
		const v = b.units[a.target];
		if (!v) return b;
		const hit = shot(b, u, v);
		if (!hit) return b;
		units[u.id] = { ...u, done: true, facing: b.theater === 'space' ? u.facing : bearing(u, v) };
		units[v.id] = { ...v, hp: Math.max(0, v.hp - hit.damage) };
		const victory = !units.some(t => t.side === v.side && t.hp > 0);
		return { ...b, units, winner: victory ? u.side : null };
	}
	if (a.type === 'guard') {
		units[u.id] = { ...u, guard: true, done: true };
	} else {
		if (u.moved || (a.type === 'move' && !contains(reachable(b, u), a.to))) return b;
		units[u.id] = maneuver(u, a);
	}
	return { ...b, units };
};

const maneuvers = function (b: Battle, u: Unit) {
	const id = u.id;
	const plans: Extract<Action, { type: 'move' | 'rotate' }>[] = [];
	if (!u.moved) {
		plans.push({ type: 'rotate', id, step: -1 }, { type: 'rotate', id, step: 1 });
		for (const to of reachable(b, u)) plans.push({ type: 'move', id, to });
	}
	return [null, ...plans];
};

// Each foe gets its own best legal shot from this position. This describes
// exposure, not a prediction of the AI's target or a combined damage total.
export const returnFire = function (b: Battle, id: number) {
	const unit = b.units[id];
	if (!unit?.hp || unit.side !== b.turn || b.winner !== null) return null;
	const next = endTurn(b);
	if (next.winner !== null) return null;
	let strongest: { kind: Kind; hit: Shot } | undefined;
	let count = 0;
	for (const foe of next.units) {
		if (!active(next, foe)) continue;
		let canHit = false;
		for (const plan of maneuvers(next, foe)) {
			// A move preview assumes an unguarded unit, even though ending
			// the turn without firing would automatically raise Guard.
			const hit = shot(next, plan ? maneuver(foe, plan) : foe, unit);
			if (!hit) continue;
			canHit = true;
			if (!strongest || hit.damage > strongest.hit.damage) strongest = { kind: foe.kind, hit };
		}
		if (canHit) count++;
	}
	return strongest ? { ...strongest, count } : null;
};

// Compare complete maneuver + shot plans, then issue one order. Re-evaluation
// after the maneuver gives the renderer and save system a real turn boundary.
export const aiAction = function (b: Battle): Action {
	const u = b.units.find(t => active(b, t));
	if (!u) return { type: 'end' };
	const id = u.id;
	const foes = b.units.filter(t => t.side !== u.side && t.hp > 0);
	let best = -Infinity;
	let order: Action = { type: 'guard', id };
	for (const plan of maneuvers(b, u)) {
		const p = plan ? maneuver(u, plan) : u;
		for (const v of foes) {
			const hit = shot(b, p, v);
			const range = distance(p, v);
			const score = hit
				? 10 + Math.min(v.hp, hit.damage) * 3 + (hit.damage >= v.hp ? 12 : 0)
				: -range * 2;
			const cover = contains(b.cover, p) && range > 1 ? 2 : 0;
			const danger = foes.filter(t => distance(p, t) <= stats[t.kind].range).length;
			const utility = score + cover - danger * 0.4;
			if (utility <= best) continue;
			best = utility;
			order = plan ?? (hit ? { type: 'fire', id, target: v.id } : { type: 'guard', id });
		}
	}
	return order;
};

export const autoBattle = function (b: Battle): Battle {
	while (b.winner === null) b = act(b, aiAction(b));
	return b;
};

export const isRecord = function (value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
};

const integer = function (n: unknown, min: number, max: number): n is number {
	return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
};

const isHex = function (h: unknown): h is Hex {
	return isRecord(h) && cells.some(c => c.q === h['q'] && c.r === h['r']);
};

const isKind = function (k: unknown): k is Kind {
	return typeof k === 'string' && Object.hasOwn(stats, k);
};

const isUnit = function (u: unknown, id: number): u is Unit {
	return isRecord(u) && isHex(u) && u['id'] === id && isKind(u['kind'])
		&& integer(u['hp'], 0, stats[u['kind']].hp) && integer(u['facing'], 0, 5)
		&& integer(u['side'], 0, 1) && typeof u['moved'] === 'boolean'
		&& typeof u['done'] === 'boolean' && typeof u['guard'] === 'boolean';
};

export const isBattle = function (data: unknown): data is Battle {
	if (!isRecord(data)) return false;
	const { theater, turn, round, units, cover, winner } = data;
	if ((theater !== 'ground' && theater !== 'space') || !integer(turn, 0, 1)
		|| !integer(round, 1, roundLimit) || (winner !== null && !integer(winner, 0, 1))
		|| !Array.isArray(cover) || cover.length !== (theater === 'ground' ? 5 : 0) || !cover.every(isHex)
		|| !Array.isArray(units) || units.length > 8 || !units.every(isUnit)) return false;
	const live = units.filter(u => u.hp > 0);
	if (units.some(u => stats[u.kind].theater !== theater || (u.guard && !u.done))
		|| cover.some((h, i) => contains(cover.slice(0, i), h))
		|| live.some((u, i) => contains(live.slice(0, i), u))) return false;
	const attackers = live.some(u => u.side === 0);
	const defenders = live.some(u => u.side === 1);
	if (winner === 0) return attackers && !defenders;
	if (winner === 1) return defenders && (!attackers || (turn === 1 && round === roundLimit));
	return attackers && defenders;
};
