import type { Battle, Mode, Move, Strike, Unit } from './combat-types';
import { arc, evasion, meleeOptions, shots } from './combat-attacks';
import { integrity, sinks } from './combat-damage';
import { bearing, distance, heading, same, sight, tileAt, trees } from './combat-map';
import { moves } from './combat-move';
import { frames, weapons } from './model';

const plans: Mode[] = ['hold','walk','run','jump'];
const cost = {hold: 0, walk: 1, run: 2, jump: 3};
const enemies = function (b: Battle, u: Unit) {
	return b.units.filter(d => d.side !== u.side && !d.dead);
};
const priority = function (b: Battle, d: Unit) {
	if (b.objective === 'assassinate' && b.vip === d.id) return 2;
	if ((b.objective === 'capture' || b.objective === 'hold') && same(b.beacon,d)) return 2;
	return 1 + (100 - integrity(d)) / 150;
};

export const bestMove = function (b: Battle, u: Unit) {
	const targets = enemies(b, u);
	const task = b.objective === 'hold' || b.objective === 'capture';
	const seize = task && (b.objective === 'capture' ? u.side === 'ally' : u.side === 'enemy');
	const priorities = targets.map(d => ({d, weight: priority(b, d)}));
	const leader = b.objective === 'assassinate' && b.vip === u.id;
	const preferred = leader ? 6 : u.frame === 'mortar' ? 7 : u.frame === 'rook' || u.frame === 'crown' ? 4 : 1;
	const others = b.units.filter(t => t.side === u.side && t.id !== u.id && !t.dead);
	const occupied = others.some(t => same(b.beacon,t));
	let best = -Infinity;
	let chosen: Move | undefined;
	for (const mode of plans) {
		const available = moves(b, u, mode);
		for (const m of available) {
			const proxy = {...u, ...m, prone: u.prone && mode === 'hold'};
			const tile = tileAt(b,m);
			const cover = trees(tile);
			let attack = -Infinity;
			let risk = 0;
			for (const {d,weight} of priorities) {
				const range = distance(m, d);
				const turn = heading(bearing(m, d) - m.facing);
				const rear = arc(d, m) === 'rear';
				const angle = Math.min(turn,6-turn);
				const line = sight(b,proxy,d);
				const advantage = (rear ? 4 : 0) + (line.blocked ? -8 : -line.modifier)
					- 1.25 * Math.abs(preferred - range) - angle * 2 + (range === 1 && preferred === 1 ? 4 : 0);
				attack = Math.max(attack, advantage + weight * 4);
				if (!line.blocked && angle === 3) risk += 3;
				if (leader) risk += Math.max(0, 5 - range) * 3 + (line.blocked ? 0 : 3);
				if (range === 1 && frames[d.frame].tons > frames[u.frame].tons) risk += 3;
			}
			const objective = task && !occupied ? -distance(b.beacon,m) * (seize ? 3.5 : 1.5) + (same(m,b.beacon) ? 22 : 0) : 0;
			const score = attack + objective - risk + cover * 1.8 + evasion(proxy) * 1.45 - cost[mode] * 1.7
				- Number(tile?.terrain === 'water') - (proxy.prone ? 25 : 0) - m.cost * 0.02;
			if (score > best) { chosen = m; best = score; }
		}
	}
	return chosen;
};

const weight = function (weapon: keyof typeof weapons) {
	const w = weapons[weapon];
	return w.damage * (w.rack ? w.rack * 0.62 : 1);
};
export const bestSalvo = function (b: Battle, u: Unit) {
	let best = 0;
	let chosen = {target:'', indices: Array<number>(), twist:0};
	const budget = sinks(b,u) - u.heat - u.heatGain;
	for (const d of enemies(b,u)) {
		for (const twist of [0,-1,1]) {
			const options = shots(b,u,d,twist).filter(s => !s.reason);
			// Six sockets at most. Exhaustively weigh the heat cost of each subset.
			for (let mask = 1; mask < 2 ** options.length; mask++) {
				const group = options.filter((_, i) => mask & (1 << i));
				const heat = group.reduce((n,s) => n + weapons[s.weapon].heat, 0);
				const after = Math.max(0, heat - budget);
				const yieldValue = group.reduce((n,s) => n + weight(s.weapon) * s.chance / 100, 0);
				const score = yieldValue * priority(b,d) - Math.max(0, after - 4) ** 1.5 * 0.45;
				if (score > best) {
					best = score;
					chosen = {target:d.id, indices:group.map(s => s.index), twist};
				}
			}
		}
	}
	return chosen;
};

export const bestStrike = function (b: Battle, u: Unit) {
	let best = 0;
	let result: {target:string;kind:Strike} = {target:'',kind:'pass'};
	for (const d of enemies(b,u)) {
		for (const m of meleeOptions(b,u,d)) {
			const value = m.kind === 'push' && same(b.beacon,d) ? 2 * frames[u.frame].tons / 5 : m.damage;
			const expected = m.fists?.reduce((sum, f) => sum + f.damage * f.chance / 100, 0) ?? value * m.chance / 100;
			const score = expected * priority(b,d) - (m.kind === 'kick' && m.chance < 50 ? 3 : 0);
			if (score > best) { best = score; result = {target:d.id,kind:m.kind}; }
		}
	}
	return result;
};
