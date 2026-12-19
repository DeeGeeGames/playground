import type { BattleConfig } from './model';
import type { Battle, Move, Phase, Section, Side, Strike } from './combat-types';
import { hex, mapTiles, roll, same, tileAt } from './combat-map';
import { crits, legDamage, legsLost, mobile, moves, mp } from './combat-move';
import { check, deploy, endHeat, event, fall, log, resolveChecks } from './combat-damage';
import { availableClub, submitOrder, impacts, meleeOptions, resolveImpacts, resolveOrders, shots } from './combat-attacks';
import { bestMove, bestSalvo, bestStrike } from './combat-ai';

export type * from './combat-types';
export { distance, bearing, COLUMNS, ROWS } from './combat-map';
export { moves, mp } from './combat-move';
export { sinks, integrity, outcomes } from './combat-damage';
export { shots, meleeOptions, impacts, evasion } from './combat-attacks';
export { isBattle } from './combat-save';

export const goal = function (b: Battle): string {
	switch (b.objective) {
		case 'destroy': return 'Eliminate all hostiles';
		case 'assassinate': return 'Eliminate ' + (b.units.find(u => u.id === b.vip)?.pilot ?? 'enemy lead');
		case 'capture': return `Occupy the beacon · ${b.progress}/${b.required} consecutive rounds`;
		case 'hold': return `Defend for ${b.limit} rounds · Enemy capture ${b.progress}/${b.required}`;
	}
};
const finish = function (b: Battle, won: boolean, reason: string) {
	b.phase = 'end';
	b.active = '';
	b.queue = [];
	b.result = won ? 'win' : 'loss';
	b.reason = reason;
	log(b, reason);
};

const victory = function (b: Battle) {
	if (!b.units.some(u => u.side === 'ally' && !u.dead)) finish(b, false, 'All friendly units lost');
	else if (!b.units.some(u => u.side === 'enemy' && !u.dead)) finish(b, true, 'All hostiles neutralized');
	else if (b.objective === 'assassinate' && b.units.find(u => u.id === b.vip)?.dead) finish(b, true, 'Enemy leader eliminated');
	return !!b.result;
};

const phase = function (b: Battle, name: Phase) {
	b.phase = name;
	const available = b.units.filter(u => mobile(u) && !b.impacts.some(p => p.source === u.id)
		&& (name !== 'physical' || b.units.some(d => meleeOptions(b, u, d).length)));
	const remaining = {
		ally: available.filter(u => u.side === 'ally'),
		enemy: available.filter(u => u.side === 'enemy'),
	};
	b.queue = [];
	const first: Side = b.initiative === 'ally' ? 'enemy' : 'ally';
	while (remaining.ally.length || remaining.enemy.length) {
		const divisor = Math.max(1, Math.min(remaining.ally.length, remaining.enemy.length));
		for (const side of [first, b.initiative]) {
			const n = Math.floor(remaining[side].length / divisor);
			b.queue.push(...remaining[side].splice(0,n).map(u => u.id));
		}
	}
	b.active = b.queue[0] ?? '';
};

const startRound = function (b: Battle) {
	b.round++;
	let first = roll(b);
	let second = roll(b);
	while (first === second) {
		first = roll(b);
		second = roll(b);
	}
	b.initiative = first > second ? 'ally' : 'enemy';
	log(b, `Round ${b.round} · Initiative ${first} vs ${second} · ${b.initiative === 'ally' ? 'You move last' : 'Enemy moves last'}`);
	for (const u of b.units) {
		u.mode = 'hold';
		u.distance = 0;
		u.twist = 0;
		u.gathered = false;
		u.heatGain = u.shutdown ? 0 : 5 * crits(u,'Engine');
		for (const m of u.mounts) m.fired = false;
	}
	phase(b, 'move');
};

const endRound = function (b: Battle) {
	for (const u of b.units) {
		endHeat(b, u);
		if (u.powerDown && mobile(u)) {
			u.shutdown = true;
			event(b, 'heat', u, u, u.pilot + ' · Reactor offline by order');
		}
		u.powerDown = false;
	}
	resolveChecks(b);
	if (victory(b)) return;
	if (b.objective === 'capture' || b.objective === 'hold') {
		const taking = b.objective === 'capture' ? 'ally' : 'enemy';
		const occupant = b.units.find(u => mobile(u) && !u.prone && u.side === taking && same(u, b.beacon));
		b.progress = occupant ? b.progress + 1 : 0;
		if (occupant) log(b, `${occupant.pilot} on beacon · ${b.progress}/${b.required}`);
		if (b.progress >= b.required) return finish(b, taking === 'ally', taking === 'ally' ? 'Beacon secured' : 'Beacon lost');
	}
	if (b.round >= b.limit) return finish(b, b.objective === 'hold', b.objective === 'hold' ? 'Relief force arrived' : 'Operation timed out');
	startRound(b);
};

// Resolve declarations together, without removing orders from fallen attackers.
// Empty phases and stunned rounds advance until there is a real decision.
const advance = function (b: Battle) {
	b.queue.shift();
	b.active = b.queue[0] ?? '';
	while (!b.active && !b.result) {
		resolveOrders(b, b.orders);
		b.orders = [];
		if (b.phase === 'physical') resolveImpacts(b);
		resolveChecks(b);
		if (victory(b)) return;
		if (b.phase === 'move') phase(b, 'fire');
		else if (b.phase === 'fire') phase(b, 'physical');
		else endRound(b);
	}
};

export const createBattle = function (config: BattleConfig): Battle {
	const {seed, biome, objective, allies, enemies} = config;
	const b: Battle = {
		seed, biome, objective, tiles: mapTiles(biome, seed), units: [
			...allies.map((d,i) => deploy(d, 'ally', i)), ...enemies.map((d,i) => deploy(d, 'enemy', i)),
		],
		round: 0, limit: objective === 'hold' ? 8 : 16, phase:'move', active:'', initiative:'ally',
		queue:[], orders:[], impacts:[], log:[], events:[], result:null, reason:'',
		beacon:{x:6,y:4}, progress:0, required:2, vip: enemies[0]?.id ?? '',
	};
	if (!victory(b)) startRound(b);
	return b;
};

const current = function (b: Battle) { return b.units.find(u => u.id === b.active); };
export const activate = function (b: Battle, id: string) {
	const u = current(b);
	const i = b.queue.indexOf(id);
	if (!u || i <= 0 || !b.units.some(t => t.id === id && t.side === u.side)) return;
	b.queue[i] = u.id;
	b.active = b.queue[0] = id;
};

export const move = function (b: Battle, m: Move) {
	const u = current(b);
	if (!u || b.phase !== 'move') return;
	const match = function (choice: Move) { return same(choice, m) && choice.facing === m.facing; };
	const impact = 'target' in m ? impacts(b, u, m.mode).find(match) : undefined;
	const plan = impact ?? moves(b, u, m.mode).find(match);
	if (!plan) return;
	b.events = [];
	const {mode, facing, heat, distance} = plan;
	u.mode = mode;
	u.heatGain += heat;
	if (mode !== 'hold' && u.prone) {
		if (!check(b, u, 0, 'Stand')) {
			fall(b, u, 0);
			resolveChecks(b);
			if (!victory(b)) advance(b);
			return;
		}
		u.prone = false;
	}
	u.distance = distance;
	u.facing = facing;
	const path = impact ? plan.path.slice(0,-1) : [...plan.path];
	const jumping = mode === 'jump';
	// An early slip ends the route at that crossing, never at the originally
	// ordered destination. Airborne units only check their landing hex.
	const slip = path.findIndex((h, i) => i > 0 && (!jumping || i === path.length - 1)
		&& tileAt(b, h)?.terrain === 'water' && !check(b,u,jumping ? 0 : -1,'Water'));
	if (slip >= 0) {
		path.length = slip + 1;
		u.distance = slip;
	}
	const end = path.at(-1);
	if (end) Object.assign(u, hex(end));
	const action = impact ? (jumping ? 'Drop attack' : 'Charge') : mode;
	event(b, 'move', u, u, `${u.pilot} · ${action} · ${slip >= 0 ? 'Interrupted' : plan.cost + ' MP'}`, {path});
	if (slip >= 0) fall(b, u, jumping ? 0 : -1, jumping ? 1 : 0);
	const unstable = crits(u, 'Gyro') + crits(u, 'Hip');
	if ((mode === 'run' && unstable) || (jumping && (unstable || legDamage(u) || legsLost(u)))) u.checks.push(0);
	resolveChecks(b);
	if (impact && !u.prone && mobile(u)) b.impacts.push({source:u.id, impact});
	if (!victory(b)) advance(b);
};

export const drop = function (b: Battle) {
	const u = current(b);
	if (b.phase !== 'move' || !u || u.prone || !mp(u, 'walk')) return;
	b.events = [];
	u.mode = 'walk';
	u.heatGain++;
	u.prone = true;
	event(b, 'move', u, u, u.pilot + ' · Took cover prone', {path:[hex(u)]});
	advance(b);
};

export const gather = function (b: Battle) {
	const u = current(b);
	if (!u) return;
	const club = availableClub(b, u);
	if (!club) return;
	const tile = tileAt(b, u);
	if (club === 'limb' && tile) tile.limb = false;
	u.club = club;
	u.gathered = true;
	b.events = [];
	log(b, u.pilot + ' · Picked up a ' + club + ' club');
	advance(b);
};

export const salvo = function (b: Battle, choices: {target:string;indices:number[];aimed?: Section | undefined}[], twist = 0) {
	const u = current(b);
	if (!u || b.phase !== 'fire' || ![-1,0,1].includes(twist) || (u.prone && twist)) return;
	b.events = [];
	u.twist = twist;
	let primary = true;
	for (const {target, indices, aimed} of choices) {
		const d = b.units.find(t => t.id === target);
		if (!d) continue;
		const selected = shots(b, u, d, twist, !primary, aimed).filter(s => !s.reason && indices.includes(s.index));
		if (selected.length) {
			submitOrder(b, u, d, selected, null);
			primary = false;
		}
	}
	if (primary) log(b, u.pilot + ' · Held fire');
	advance(b);
};
export const fire = function (b: Battle, target: string, indices: number[], twist = 0) {
	salvo(b, [{target, indices}], twist);
};
export const strike = function (b: Battle, target: string, kind: Strike) {
	const u = current(b);
	if (!u || b.phase !== 'physical') return;
	b.events = [];
	const d = b.units.find(t => t.id === target);
	const attack = d && meleeOptions(b, u, d).find(a => a.kind === kind);
	if (attack && d) submitOrder(b, u, d, [], attack);
	else log(b, u.pilot + ' · Passed');
	advance(b);
};
export const pass = function (b: Battle) {
	const u = current(b);
	if (!u) return;
	const hold = moves(b,u,'hold')[0];
	if (b.phase === 'move' && hold) move(b, hold);
	else if (b.phase === 'fire') fire(b, '', []);
	else if (b.phase === 'physical') strike(b, '', 'pass');
};

export const auto = function (b: Battle) {
	const u = current(b);
	if (!u) return;
	if (b.phase === 'move') {
		const choice = bestMove(b,u);
		if (choice) move(b, choice);
		else pass(b);
	} else if (b.phase === 'fire') {
		const {target,indices,twist} = bestSalvo(b,u);
		fire(b, target, indices, twist);
	} else {
		const {target,kind} = bestStrike(b, u);
		strike(b, target, kind);
	}
};
