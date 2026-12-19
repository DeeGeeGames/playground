import type { Battle, Mode, Move, Unit, Section } from './combat-types';
import { distance, heading, hex, line, neighbor, same, tileAt, trees } from './combat-map';
import { frames } from './model';

export const crits = function (u: Unit, part: string) {
	return Object.values(u.parts).reduce((n, p) => n + p.crits.filter(c => c === part).length, 0);
};
export const legsLost = function (u: Unit) {
	return Number(!u.parts.RL.structure) + Number(!u.parts.LL.structure);
};
export const mobile = function (u: Unit) { return !u.dead && !u.shutdown && !u.unconscious; };

// One cooler and (on jumping frames) one jet per shin. Remaining external
// hardware alternates between the side torsos. Engine sinks cannot be hit.
export const hardware = function (u: Unit, key: Section, type: 'Sink' | 'Jet') {
	const frame = frames[u.frame];
	const total = type === 'Jet' ? frame.jump : Math.max(0, frame.sinks - Math.floor(frame.tons * frame.walk / 25));
	if (key === 'LL' || key === 'RL') return Number(total > 0);
	const extra = Math.max(0, total - 2);
	return key === 'LT' ? Math.ceil(extra / 2) : key === 'RT' ? Math.floor(extra / 2) : 0;
};
export const working = function (u: Unit, key: Section, type: 'Sink' | 'Jet') {
	if (!u.parts[key].structure) return 0;
	return Math.max(0, hardware(u, key, type) - u.parts[key].crits.filter(c => c === type).length);
};
export const legDamage = function (u: Unit) {
	return [u.parts.LL,u.parts.RL].reduce((n,p) =>
		n + (p.structure ? p.crits.filter(c => c === 'Leg' || c === 'Foot').length : 0), 0);
};
export const mp = function (u: Unit, mode: Mode, b?: Battle) {
	if (!mobile(u) || mode === 'hold' || crits(u, 'Gyro') > 1 || legsLost(u) > 1) return 0;
	const frame = frames[u.frame];
	const hip = crits(u, 'Hip');
	if (hip >= 2 || (u.prone && legsLost(u) && !u.parts.LA.structure && !u.parts.RA.structure)) return 0;
	if (mode === 'jump') {
		if (u.prone) return 0;
		const torso = working(u,'LT','Jet') + working(u,'RT','Jet');
		return b && tileAt(b,u)?.terrain === 'water' ? torso : torso + working(u,'LL','Jet') + working(u,'RL','Jet');
	}
	const base = legsLost(u) ? 1 : hip ? Math.ceil(frame.walk / 2) : frame.walk;
	const walk = Math.max(0, base - legDamage(u) - Math.min(5, Math.floor(u.heat / 5)));
	return mode === 'run' ? (legsLost(u) ? 0 : Math.ceil(walk * 1.5)) : walk;
};

export const moves = function (b: Battle, u: Unit, mode: Mode): Move[] {
	const start: Move = {
		...hex(u), facing: u.facing, mode, cost: 0, path: [hex(u)], distance: 0, heat: 0,
	};
	if (mode === 'hold') return [start];
	const budget = mp(u, mode, b);
	if (!budget) return [];
	const hostile = u.side === 'ally' ? 'enemy' : 'ally';
	const blockers = b.units.filter(other => !other.dead && other.id !== u.id);
	const present = function (h: {x: number; y: number}) { return blockers.find(other => same(h, other)); };
	const origin = tileAt(b, u);
	if (!origin) return [];
	if (mode === 'jump') {
		return b.tiles.flatMap(tile => {
			const cost = distance(u, tile);
			if (!cost || cost > budget || tile.terrain === 'rock' || present(tile)) return [];
			const clear = function (path: ReturnType<typeof line>) {
				return path.every(h => (tileAt(b, h)?.height ?? Infinity) <= origin.height + budget);
			};
			const first = line(u, tile);
			const path = clear(first) ? first : line(u, tile, -0.0001);
			if (!clear(path)) return [];
			return Array.from({length: 6}, (_, facing): Move => ({
				...hex(tile), facing, mode, cost, path, distance: cost, heat: Math.max(3, cost),
			}));
		});
	}

	// Integer-cost buckets give shortest routes for each (cell, orientation).
	// A 60° turn is a real step even though it does not change position.
	type Node = Move & {reverse: boolean};
	const routes = new Map<number, Node>();
	const queue: Node[][] = Array.from({length: budget + 1}, () => []);
	const key = function (m: Move) { return 1000 * m.y + 10 * m.x + m.facing; };
	const add = function (m: Node) {
		if (m.cost > budget || (routes.get(key(m))?.cost ?? Infinity) <= m.cost) return;
		routes.set(key(m), m);
		queue[m.cost]?.push(m);
	};
	start.heat = mode === 'walk' ? 1 : 2;
	if (u.prone) {
		for (let facing = 0; facing < 6; facing++) {
			add({...start, facing, heat: start.heat + 1, reverse: false, cost: Math.min(budget, legsLost(u) ? 4 : 2)});
		}
	} else add({...start, reverse: false});

	for (const bucket of queue) {
		for (const m of bucket) {
			if (routes.get(key(m)) !== m || m.cost >= budget) continue;
			for (const turn of [-1, 1]) add({...m, facing: heading(m.facing + turn), cost: m.cost + 1});
			for (const reverse of [false, true]) {
				if (reverse && mode === 'run') continue;
				const next = neighbor(m, reverse ? heading(m.facing + 3) : m.facing);
				const tile = tileAt(b, next);
				if (!tile || tile.terrain === 'rock' || present(next)?.side === hostile) continue;
				// Running cannot enter water. A risky ford cannot share its landing
				// hex with another unit, even on the way to a farther destination.
				if (tile.terrain === 'water' && (mode === 'run' || present(next))) continue;
				const step = Math.abs(tile.height - (tileAt(b, m)?.height ?? 0));
				if (step > 2 || (reverse && step)) continue;
				const extra = tile.terrain === 'rough' || tile.terrain === 'water' ? 1 : trees(tile);
				const cost = m.cost + step + 1 + extra;
				add({...m, ...next, cost: !m.cost && mode === 'walk' && !reverse ? Math.min(budget, cost) : cost,
					path: [...m.path, {...next, entryFacing: m.facing}], reverse,
					distance: m.reverse === reverse ? m.distance + 1 : 1});
			}
		}
	}
	return Array.from(routes.values()).filter(m => m.cost > 0 && !present(m));
};
