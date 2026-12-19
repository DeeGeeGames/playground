import type { Battle, BattleEvent, Part, Section, Side, Unit } from './combat-types';
import { die, heading, random, roll, tileAt } from './combat-map';
import { crits, hardware, working } from './combat-move';
import { frames, weapons, type Deployment, type Frame, type Outcome, type Weapon } from './model';

export const sections: Section[] = ['HD', 'CT', 'LT', 'RT', 'LA', 'RA', 'LL', 'RL'];
const stations: Section[] = ['RA', 'LA', 'RT', 'LT', 'CT', 'RA'];
// Internal points depend on weight. The leg and side-torso ratings coincide
// for every chassis in this fleet. Plating comes out of the frame's armor budget.
const skeleton: Record<Frame, {center:number; side:number; arm:number}> = {
	kite: {center:10, side:7, arm:5}, adder: {center:12, side:10, arm:6},
	rook: {center:16, side:12, arm:8}, anvil: {center:21, side:15, arm:10},
	mortar: {center:22, side:15, arm:11}, crown: {center:29, side:19, arm:15},
};
const transfer: Partial<Record<Section, Section>> = {RA:'RT', RL:'RT', LA:'LT', LL:'LT', LT:'CT', RT:'CT'};

export const deploy = function (d: Deployment, side: Side, i: number): Unit {
	const frame = frames[d.frame];
	const armor = frame.armor;
	const {center, side: torso, arm} = skeleton[d.frame];
	const total = center + 4 * torso + 2 * arm + 3;
	const head = Math.min(9, Math.round(armor * 0.09));
	const fraction = d.condition / 100;
	const body = Math.min(1, fraction * (armor + total) / total);
	const plating = Math.max(0, (fraction * (armor + total) - total) / armor);
	const limbs = Math.round((armor - head) * 0.10);
	const legs = Math.round((armor - head) * 0.14);
	const sides = Math.min(2 * torso, Math.round((armor - head) * 0.16));
	const core = armor - head - 2 * (limbs + legs + sides);
	// Carry rounding across locations: taking the same unit in and out of a
	// sortie without damage should never erode its condition.
	let plateSum = 0;
	let bodySum = 0;
	const scale = function (amount: number) {
		const previous = Math.round(plateSum);
		plateSum += amount * plating;
		return Math.round(plateSum) - previous;
	};
	const part = function (maxStructure: number, amount: number, split = false): Part {
		const previous = Math.round(bodySum);
		bodySum += maxStructure * body;
		const maxRear = split ? Math.round(amount / 4) : 0;
		const maxArmor = amount - maxRear;
		return {
			maxArmor, armor: scale(maxArmor), maxRear, rear: scale(maxRear),
			maxStructure, structure: Math.max(1, Math.round(bodySum) - previous), crits: [],
		};
	};
	return {
		...d, x: side === 'ally' ? 1 : 11, y: [4,2,6,7][i] ?? 1,
		facing: side === 'ally' ? 0 : 3, twist: 0, side, dead: false, prone: false,
		unconscious: false, shutdown: false, powerDown: false, club: null, gathered: false, injuries: 0, kills: 0, heat: 0, heatGain: 0,
		parts: {
			HD: part(3, head), CT: part(center, core, true), LT: part(torso, sides, true), RT: part(torso, sides, true),
			LA: part(arm, limbs), RA: part(arm, limbs), LL: part(torso, legs), RL: part(torso, legs),
		},
		mounts: d.loadout.map((weapon, index) => ({
			weapon, section: stations[index] ?? 'CT', ammo: weapons[weapon].ammo, broken: false, fired: false,
		})),
		mode: 'hold', distance: 0, damage: 0, checks: [],
	};
};
export const integrity = function (u: Unit) {
	if (u.dead) return 0;
	let max = 0;
	let left = 0;
	for (const p of Object.values(u.parts)) {
		max += p.maxArmor + p.maxRear + p.maxStructure;
		left += p.armor + p.rear + p.structure;
	}
	return Math.max(1, Math.min(u.condition, Math.round(100 * left / max)));
};
export const outcomes = function (b: Battle): Outcome[] {
	return b.units.filter(u => u.side === 'ally').map(u => ({
		id: u.id, condition: integrity(u), injuries: u.injuries, kills: u.kills,
	}));
};

export const log = function (b: Battle, text: string) {
	b.log.push(text);
	if (b.log.length > 200) b.log.shift();
};

export const event = function (b: Battle, kind: BattleEvent['kind'], source: Unit, target: Unit,
	text: string, fields: Partial<BattleEvent> = {}) {
	b.events.push({kind, source: source.id, target: target.id, weapon: null, hit: true, damage: 0,
		text, path: [], mode: source.mode, ...(kind === 'move' ? {facing: source.facing} : {}), ...fields});
	log(b, text);
};

const kill = function (b: Battle, u: Unit, attacker: Unit, reason: string) {
	if (u.dead) return;
	u.dead = true;
	if (attacker.side !== u.side) attacker.kills++;
	event(b, 'kill', attacker, u, `${u.pilot} down · ${reason}`);
};

const wakeTarget = function (u: Unit) { return [2,3,5,7,10,11][u.injuries] ?? 13; };
const wound = function (b: Battle, u: Unit, attacker: Unit, count = 1) {
	for (let i = 0; i < count && !u.dead; i++) {
		u.injuries++;
		if (u.injuries >= 6) return kill(b, u, attacker, 'Pilot lost');
		if (!u.unconscious && roll(b) < wakeTarget(u)) {
			u.unconscious = true;
			u.checks.push(99);
		}
		log(b, `${u.pilot} wounded · ${u.injuries}/6${u.unconscious ? ' · Unconscious' : ''}`);
	}
};

const sever = function (b: Battle, u: Unit, attacker: Unit, key: Section, detached = false) {
	const tile = tileAt(b, u);
	if (detached && tile && ['LA','RA','LL','RL'].includes(key)) tile.limb = true;
	if (key === 'LA' || key === 'RA') u.club = null;
	const p = u.parts[key];
	p.structure = p.armor = p.rear = 0;
	for (const m of u.mounts) {
		if (m.section !== key) continue;
		m.broken = true;
		m.ammo = 0;
	}
	if (key === 'HD' || key === 'CT') {
		if (key === 'HD') u.injuries = 6;
		kill(b, u, attacker, key === 'HD' ? 'Cockpit lost' : 'Core breached');
		return;
	}
	event(b, 'critical', attacker, u, `${u.pilot} · ${key} destroyed`);
	if (key === 'LT' && u.parts.LA.structure) sever(b, u, attacker, 'LA', true);
	if (key === 'RT' && u.parts.RA.structure) sever(b, u, attacker, 'RA', true);
	if (key === 'LL' || key === 'RL') u.checks.push(99);
};

const explode = function (b: Battle, u: Unit, attacker: Unit, index: number) {
	const m = u.mounts[index];
	if (!m || !m.ammo) return;
	const w = weapons[m.weapon];
	const amount = m.ammo * w.damage * Math.max(1, w.rack);
	m.ammo = 0;
	m.broken = true;
	event(b, 'critical', attacker, u, `${u.pilot} · ${w.name} ammo cooked off`, {damage: amount});
	wound(b, u, attacker, 2);
	hit(b, u, attacker, m.section, amount, false, false, true);
};

const footprints: Record<Weapon,number> = {
	spark:1, beam:1, lance:2, ion:3, slug:4, gun:7, maul:10, swarm:3, needle:1, breach:2,
};

type Slot = {name:string; mount?:number; ammo?:number};
const slots = function (u: Unit, key: Section) {
	const options: Slot[] = [];
	const add = function (slot: Slot, count: number) {
		for (let i = 0; i < count; i++) options.push(slot);
	};
	if (key === 'HD') {
		add({name:'Cockpit'}, 1); add({name:'Sensors'}, 2); add({name:'Life support'}, 2);
	} else if (key === 'CT') {
		add({name:'Engine'}, 6); add({name:'Gyro'}, 4);
	} else if (key === 'LL' || key === 'RL') {
		add({name:'Hip'}, 1); add({name:'Leg'}, 2); add({name:'Foot'}, 1);
	} else if (key === 'LA' || key === 'RA') {
		add({name:'Shoulder'}, 1); add({name:'Arm'}, 2); add({name:'Hand'}, 1);
	}
	add({name:'Sink'},hardware(u,key,'Sink'));
	add({name:'Jet'},hardware(u,key,'Jet'));
	u.mounts.forEach((m, i) => {
		if (m.section !== key) return;
		add({name:weapons[m.weapon].name + ' #' + (i+1), mount:i}, footprints[m.weapon]);
		if (weapons[m.weapon].ammo) add({name:'Magazine #' + (i+1), ammo:i}, 1);
	});
	// A weapon is disabled by the first hit but its other slots can still
	// absorb criticals. Numbered hardpoints distinguish identical weapons.
	for (const name of u.parts[key].crits) {
		const index = options.findIndex(slot => slot.name === name);
		if (index >= 0) options.splice(index,1);
	}
	return options;
};

const critical = function (b: Battle, u: Unit, attacker: Unit, key: Section, destroyed = false): void {
	const n = roll(b);
	if (n < 8 || u.dead) return;
	let options = slots(u,key);
	while (!destroyed && !options.length) {
		const next = transfer[key];
		if (!next) return;
		key = next;
		options = slots(u,key);
	}
	if (n === 12 && !key.endsWith('T')) {
		if (!destroyed) sever(b, u, attacker, key, true);
		return;
	}
	const count = n === 12 ? 3 : n >= 10 ? 2 : 1;
	for (let i = 0; i < count && !u.dead && options.length; i++) {
		const [slot] = options.splice(Math.floor(random(b) * options.length),1);
		if (!slot) break;
		if (slot.ammo !== undefined && u.mounts[slot.ammo]?.ammo) {
			explode(b, u, attacker, slot.ammo);
			break;
		}
		if (destroyed) continue;
		const name = slot.name;
		const mount = slot.mount === undefined ? undefined : u.mounts[slot.mount];
		if (mount) mount.broken = true;
		u.parts[key].crits.push(name);
		if (name === 'Hand' || name === 'Shoulder') u.club = null;
		event(b, 'critical', attacker, u, `${u.pilot} · ${key} · ${name} hit`);
		if (name === 'Cockpit') {
			u.injuries = 6;
			kill(b, u, attacker, 'Pilot lost');
		}
		if (name === 'Engine' && !u.shutdown) u.heatGain += 5;
		if (name === 'Engine' && crits(u, name) >= 3) kill(b, u, attacker, 'Engine failure');
		if (name === 'Gyro' || name === 'Hip' || name === 'Leg' || name === 'Foot') u.checks.push(crits(u, 'Gyro') >= 2 ? 99 : 0);
	}
};

// Internal damage continues inwards. Explosions skip all plating, even on transfer.
export const hit = function (b: Battle, u: Unit, attacker: Unit, key: Section, amount: number,
	rear = false, bypass = false, internal = false): void {
	if (u.dead || amount <= 0) return;
	const p = u.parts[key];
	const armor = rear && key.endsWith('T') ? 'rear' : 'armor';
	const absorbed = internal ? 0 : Math.min(amount, p[armor]);
	p[armor] -= absorbed;
	const penetration = Math.min(p.structure, amount - absorbed);
	p.structure -= penetration;
	u.damage += penetration + absorbed;
	if (key === 'HD') wound(b, u, attacker);
	if (!p.structure && penetration) {
		u.damage += p.armor + p.rear;
		if (u.mounts.some(m => m.section === key && m.ammo > 0)) critical(b, u, attacker, key, true);
		if (internal && key === 'CT') u.injuries = 6;
		sever(b, u, attacker, key);
	} else {
		if (p.structure && penetration) critical(b, u, attacker, key);
		if (p.structure && bypass) critical(b, u, attacker, key);
	}
	const next = transfer[key];
	if (next) hit(b, u, attacker, next, amount - penetration - absorbed, rear, false, internal);
};

export type Arc = 'front' | 'rear' | 'right' | 'left';
const centerTable: Section[] = ['CT','RA','RA','RL','RT','CT','LT','LL','LA','LA','HD'];
const sideTable: Section[] = ['RT','RL','RA','RA','RL','RT','CT','LT','LA','LL','HD'];
const punches: Section[] = ['LA','LT','CT','RT','RA','HD'];
const sidePunches: Section[] = ['RT','RT','CT','RA','RA','HD'];
const mirror: Record<Section, Section> = {LA:'RA',RA:'LA',LL:'RL',RL:'LL',LT:'RT',RT:'LT',CT:'CT',HD:'HD'};

export const location = function (b: Battle, arc: Arc, table: 'normal' | 'punch' | 'kick' = 'normal') {
	const side = arc === 'right' || arc === 'left';
	const n = table === 'normal' ? roll(b) : die(b);
	const part = table === 'kick' ? (side || n <= 3 ? 'RL' : 'LL') :
		table === 'punch' ? (side ? sidePunches : punches)[n - 1] : (side ? sideTable : centerTable)[n - 2];
	const key = part ?? 'CT';
	return {key: arc === 'left' ? mirror[key] : key, bypass: n === 2 && table === 'normal'};
};

export const piloting = function (u: Unit) {
	const leg = function (part: Part) {
		if (!part.structure) return 5;
		const hip = part.crits.indexOf('Hip');
		return (hip < 0 ? 0 : 2) + part.crits.slice(hip + 1).filter(c => c === 'Leg' || c === 'Foot').length;
	};
	return u.piloting + leg(u.parts.LL) + leg(u.parts.RL) + 3 * crits(u, 'Gyro');
};
export const check = function (b: Battle, u: Unit, mod: number, action: 'Stand' | 'Water' | 'Balance' | 'Restraints') {
	const required = piloting(u) + mod;
	const n = roll(b);
	const success = n >= required && !u.unconscious && (!u.shutdown || (action === 'Balance' && mod === 3))
		&& (action === 'Restraints' || crits(u, 'Gyro') < 2);
	log(b, `${u.pilot} · ${action} · ${n} / ${required > 12 ? '—' : required + '+'} · ${success ? 'Pass' : 'Fail'}`);
	return success;
};
export const fall = function (b: Battle, u: Unit, mod: number, levels = 0) {
	if (u.dead) return;
	u.prone = true;
	const turn = die(b) - 1;
	const arc = turn === 0 ? 'front' : turn === 3 ? 'rear' : turn < 3 ? 'right' : 'left';
	u.facing = heading(u.facing + turn);
	const force = Math.ceil(frames[u.frame].tons / 10) * (levels + 1);
	const damage = tileAt(b,u)?.terrain === 'water' ? Math.floor(force / 2) : force;
	const seat = (mod === 99 ? 0 : mod) + Math.max(0,levels - 1);
	if (!check(b,u,seat,'Restraints')) wound(b,u,u);
	event(b, 'fall', u, u, `${u.pilot} fell · ${damage} damage`, {damage});
	for (let n = damage; n > 0; n -= 5) {
		const {key, bypass} = location(b, arc);
		hit(b, u, u, key, Math.min(5, n), arc === 'rear', bypass);
	}
};
export const resolveChecks = function (b: Battle) {
	for (const u of b.units) {
		if (u.damage >= 20) u.checks.push(1);
		const mod = u.checks.includes(99) ? 99 : u.checks.reduce((n,v) => n + v, 0);
		for (let i = 0; i < u.checks.length && !u.dead && !u.prone; i++) {
			if (!check(b, u, mod, 'Balance')) fall(b, u, mod);
		}
		u.checks = [];
		u.damage = 0;
	}
};

export const sinks = function (b: Battle, u: Unit) {
	const frame = frames[u.frame];
	const legs = working(u,'LL','Sink') + working(u,'RL','Sink');
	const integral = Math.min(frame.sinks, Math.floor(frame.walk * frame.tons / 25));
	const total = integral + legs + working(u,'LT','Sink') + working(u,'RT','Sink');
	if (tileAt(b, u)?.terrain !== 'water') return total;
	return total + (u.prone ? Math.min(total, 6) : legs);
};
export const endHeat = function (b: Battle, u: Unit) {
	if (u.dead) return;
	const old = u.heat;
	u.heat = Math.max(0, old + u.heatGain - sinks(b, u));
	u.heatGain = 0;
	const h = u.heat;
	const shutdown = h >= 30 || (h >= 14 && (u.unconscious || roll(b) < 4 + 2 * Math.floor((h - 14) / 4)));
	if (shutdown !== u.shutdown) {
		u.shutdown = shutdown;
		event(b, 'heat', u, u, `${u.pilot} · ${shutdown ? 'Reactor shutdown' : 'Reactor online'}`);
		if (shutdown) u.checks.push(3);
	} else if (h >= 5 || old >= 5) log(b, `${u.pilot} · Heat ${old} → ${h}`);
	if (crits(u, 'Life support') && h >= 15) wound(b, u, u, h >= 26 ? 2 : 1);
	if (crits(u, 'Life support') && u.prone && tileAt(b,u)?.terrain === 'water') wound(b,u,u);
	if (h >= 19 && u.mounts.some(m => m.ammo) && roll(b) < (h >= 28 ? 8 : h >= 23 ? 6 : 4)) {
		let strongest = 0;
		let rounds = 0;
		let bins: number[] = [];
		u.mounts.forEach((m, i) => {
			if (!m.ammo) return;
			const w = weapons[m.weapon];
			const power = w.damage * Math.max(1, w.rack);
			if (power > strongest || (power === strongest && m.ammo > rounds)) {
				bins = [i];
				strongest = power;
				rounds = m.ammo;
			} else if (power === strongest && m.ammo === rounds) bins.push(i);
		});
		const bin = bins[bins.length === 1 ? 0 : Math.floor(random(b) * bins.length)];
		if (bin !== undefined) explode(b, u, u, bin);
	}
	if (!u.dead && u.unconscious && roll(b) >= wakeTarget(u)) {
		u.unconscious = false;
		log(b, `${u.pilot} regained consciousness`);
	}
};
