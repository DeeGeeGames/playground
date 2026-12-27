import { monster, type Rule } from './roster';

export type Move = 'jab' | 'hook' | 'kick' | 'slam' | 'dash' | 'grab' | 'special' | 'ultimate';
export type Action = Move | 'flight';
export interface Command {
	x: number;
	z: number;
	guard: boolean;
	action?: Action;
}
export const idle: Command = { x: 0, z: 0, guard: false };
export type Side = 0 | 1;
export interface Build {
	id: number;
	skin: number;
	genes?: readonly number[];
	health?: number;
	boost?: number;
}

interface Strike {
	readonly start: number;
	readonly end: number;
	readonly damage: number;
	readonly reach: number;
	readonly travel: number;
	readonly stun: number;
	readonly push: number;
}
const strikes: Record<Move, Strike> = {
	jab:      { start: 8,  end: 23, damage: 7,  reach: 4.4, travel: .75, stun: 15, push: 1.1 },
	hook:     { start: 17, end: 40, damage: 16, reach: 4.9, travel: 1.3, stun: 21, push: 6 },
	kick:     { start: 13, end: 34, damage: 10, reach: 5.2, travel: 1.2, stun: 25, push: 2.2 },
	slam:     { start: 24, end: 62, damage: 21, reach: 5.1, travel: 1.6, stun: 24, push: 7 },
	grab:     { start: 15, end: 48, damage: 17, reach: 3.9, travel: .55, stun: 26, push: 8 },
	special:  { start: 20, end: 47, damage: 22, reach: 5.4, travel: 0, stun: 24, push: 5 },
	ultimate: { start: 37, end: 84, damage: 49, reach: 11, travel: 3, stun: 38, push: 12 },
	dash:     { start: 6,  end: 15, damage: 0,  reach: 0, travel: 0, stun: 0, push: 0 },
};
const initial: { attack: Move | ''; intent: Action | undefined; last: Move | ''; streak: number } = {
	attack: '', intent: undefined, last: '', streak: 0,
};
export const fighter = function(loadout: Build, side: Side) {
	const spec = monster(loadout.id);
	const genes = loadout.genes ?? [];
	const max = Math.round((spec.hp + (genes.includes(2) ? 20 : 0)) * (loadout.boost ?? 1));
	return {
		id: loadout.id, skin: loadout.skin, genes, side, max, hp: max * (loadout.health ?? 1),
		x: side === 0 ? -5 : 5, z: 0, y: 0, yaw: side === 0 ? Math.PI / 2 : -Math.PI / 2,
		vx: 0, vz: 0, vy: 0, flight: false, fatigue: 0, stamina: 100, charge: genes.includes(0) ? 25 : 0,
		move: 0, stun: 0, invincible: 0, guard: false, parry: 0, recover: 0, flash: 0,
		...initial, frame: 0, connected: false, diving: false, buffer: 0,
		combo: 0, timer: 0, chain: 0, label: '', show: 0,
		stats: { hits: 0, jabs: 0, dives: 0, aerial: 0, maxCombo: 0, parries: 0, guarded: 0, throws: 0, specials: 0, supers: 0, dodges: 0, launches: 0 },
	};
};
export type Fighter = ReturnType<typeof fighter>;
type Impact = 'hit' | 'heavy' | 'guard' | 'parry' | 'break' | 'ko' | 'land' | 'charge' | 'blast';
type Effect = Impact | Action;
export interface FightEvent {
	kind: Effect;
	x: number;
	y: number;
	z: number;
	id: number;
}
interface Shot {
	readonly airborne: boolean;
	x: number;
	y: number;
	z: number;
	color: string;
	size: number;
	dx: number;
	dy: number;
	dz: number;
	life: number;
	owner: Fighter;
}
export interface Fight {
	pair: [Fighter, Fighter];
	shots: Shot[];
	events: FightEvent[];
	frame: number;
	stop: number;
	winner: Side | 'draw' | undefined;
	practice: boolean;
	rule: Rule;
}

export const createFight = function(a: Build, b: Build, practice = false, rule: Rule = 'Classic'): Fight {
	const pair: [Fighter, Fighter] = [fighter(a, 0), fighter(b, 1)];
	for (const unit of pair) {
		if (rule === 'Blitz') {
			unit.max = Math.ceil(unit.max / 2);
			unit.hp = unit.max;
		}
		if (rule === 'Meltdown') unit.charge = 100;
	}
	return { pair, shots: [], events: [], frame: 0, stop: 0, winner: undefined, practice, rule };
};

const event = function(fight: Fight, unit: Fighter, kind: Effect, floor = false) {
	fight.events.push({ kind, x: unit.x, y: unit.y + (floor ? 0 : 2), z: unit.z, id: unit.id });
};
const say = function(unit: Fighter, label: string) {
	unit.label = label;
	unit.show = 46;
};
export const distance = function(a: Fighter, b: Fighter) {
	return Math.hypot(b.x - a.x, b.z - a.z);
};
const facing = function(a: Fighter, b: Fighter) {
	return Math.atan2(b.x - a.x, b.z - a.z);
};
export const windup = function(a: Fighter) {
	return a.attack ? Math.max(0, strikes[a.attack].start - a.frame) : 0;
};
export const canFollowJab = function(a: Fighter) {
	return a.connected && a.last === 'jab' && a.combo === 1 && a.timer > strikes.hook.start;
};
export const cost = function(a: Fighter) { return a.genes.includes(9) ? 18 : 25; };
export const projectile = function(id: number) { return [0, 2, 3, 6, 7].includes(id); };

const power = function(fight: Fight, a: Fighter, value: number) {
	const old = a.charge;
	a.charge = Math.min(100, old + Math.ceil(value * (fight.rule === 'Dynamo' ? 2 : 1) * (a.id === 0 ? 1.2 : 1) * (a.genes.includes(3) ? 1.25 : 1)));
	if (a.charge === 100 && old < 100) {
		event(fight, a, 'charge', true);
		say(a, 'Ultimate ready');
	}
};

const interrupt = function(a: Fighter, frames: number) {
	a.stun = frames;
	a.attack = '';
	a.guard = false;
	a.parry = 0;
	a.intent = undefined;
	a.chain = 0;
};

const impact = function(fight: Fight, a: Fighter, b: Fighter, key: Move, shot?: Shot) {
	if (b.invincible > 0 || b.hp <= 0 || a.hp <= 0) return;
	const spec = strikes[key];
	const special = key === 'special';
	const grapple = key === 'grab' || (special && a.id === 1);
	const crush = key === 'slam' || (special && (a.id === 3 || a.id === 5));
	const superHit = key === 'ultimate';
	// A long-range signature can arrive after its owner lands or takes off.
	const airborne = shot?.airborne ?? (a.y > .7 || (a.attack === 'slam' && a.diving));
	const angle = facing(a, b);
	if (b.guard && !grapple && b.parry > 0) {
		if (!shot) interrupt(a, 38);
		b.stats.parries++;
		b.hp = Math.min(b.max, b.hp + (b.id === 8 ? 4 : 0) + (b.genes.includes(10) ? 9 : 0));
		b.stamina = Math.min(100, b.stamina + 18);
		power(fight, b, b.id === 9 ? 28 : 18);
		say(b, 'Perfect guard');
		event(fight, b, 'parry');
		fight.stop = 7;
		return;
	}
	const damage = spec.damage * monster(a.id).force
		* (1 + .1 * Math.floor(a.charge / 25))
		* (a.genes.includes(4) && (key === 'kick' || key === 'slam') ? 1.2 : 1)
		* (a.genes.includes(6) && (key === 'jab' || key === 'hook') ? 1.2 : 1)
		* (a.genes.includes(8) && a.hp <= a.max / 2 ? 1.18 : 1)
		* (airborne && a.id === 6 ? 1.18 : 1) * (airborne && a.genes.includes(11) ? 1.15 : 1)
		* (fight.rule === 'Jetstream' && airborne ? 1.25 : 1)
		* (fight.rule === 'Meltdown' && a.hp < a.max / 2 ? 1.5 : 1)
		* (special && a.id === 6 ? .66 : 1);
	let broken = false;
	if (b.guard && !grapple) {
		b.stamina = Math.max(0, b.stamina - (crush ? 100 : (superHit ? 75 : damage * 1.5) * (b.id === 5 ? .7 : 1)));
		if (b.stamina > 0) {
			b.stats.guarded++;
			b.hp = Math.max(1, b.hp - Math.round(damage * (a.id === 3 ? .2 : .1)));
			b.vx = Math.sin(angle) * 4;
			b.vz = Math.cos(angle) * 4;
			power(fight, a, 3);
			event(fight, b, 'guard');
			fight.stop = 3;
			return;
		}
		broken = true;
		b.fatigue = 55;
		b.flight = false;
		event(fight, b, 'break');
		say(b, 'Guard break');
	}
	const counter = b.attack && b.frame < strikes[b.attack].start && !broken;
	const armor = b.attack === 'ultimate' && !grapple && !superHit;
	if (!armor) interrupt(b, broken ? 42 : spec.stun);
	if (counter && !armor) say(a, 'Counter!');
	if (a.attack === key) a.connected = true;
	a.stats.hits++;
	if (key === 'jab') a.stats.jabs++;
	if (key === 'slam' && a.diving) a.stats.dives++;
	if (airborne) a.stats.aerial++;
	if (grapple) {
		a.stats.throws++;
		if (a.id === 7) a.hp = Math.min(a.max, a.hp + 5);
	}
	if (special) {
		a.stats.specials++;
		if (a.id === 2) a.hp = Math.min(a.max, a.hp + 9);
	}
	if (superHit) a.stats.supers++;
	a.combo = a.timer > 0 ? a.combo + 1 : 1;
	a.timer = 60;
	a.stats.maxCombo = Math.max(a.stats.maxCombo, a.combo);
	b.combo = b.timer = 0;
	const original = b.hp;
	b.hp = Math.max(0, b.hp - Math.round(damage * (counter ? 1.15 : 1) * Math.max(.68, 1 - .08 * (a.combo - 1))));
	if (fight.rule === 'Leech') a.hp = Math.min(a.max, a.hp + Math.round((original - b.hp) / 4));
	b.flash = 12;
	const launch = key === 'kick' || (special && (a.id === 1 || a.id === 8));
	const spike = key === 'slam' || (special && a.id === 9);
	if (!armor) {
		const speed = special && a.id === 7 ? -Math.min(95, Math.max(0, distance(a, b) - 3.4) * 7) : spec.push * 5;
		b.vx = Math.sin(angle) * speed;
		b.vz = Math.cos(angle) * speed;
		if (launch || spike || grapple || superHit) b.flight = false;
		if (launch) {
			b.vy = 14;
			a.stats.launches++;
		} else if (spike) b.vy = -20;
		else if (superHit || grapple) b.vy = 8;
	}
	if (!special && !superHit) power(fight, a, key === 'jab' ? 12 : key === 'slam' ? 24 : 18);
	event(fight, b, spec.damage >= 16 ? 'heavy' : 'hit');
	fight.stop = superHit ? 11 : spec.damage >= 16 ? 6 : 3;
};

const shoot = function(fight: Fight, a: Fighter, b: Fighter) {
	const pitch = Math.atan2(b.y - a.y, distance(a, b));
	const size = a.id === 3 ? 1.45 : .75;
	const speed = a.id === 0 ? .59 : a.id === 3 ? .32 : .45;
	for (const offset of a.id === 6 ? [-.34, 0, .34] : [0]) {
		const yaw = a.yaw + offset;
		fight.shots.push({ x: a.x, y: a.y + 2, z: a.z, airborne: a.y > .7, size, color: monster(a.id).color,
			dx: Math.sin(yaw) * speed * Math.cos(pitch), dy: Math.sin(pitch) * speed,
			dz: Math.cos(yaw) * speed * Math.cos(pitch), life: 100, owner: a });
	}
};

const strike = function(fight: Fight, a: Fighter, b: Fighter, move: Move) {
	if (move === 'dash') return;
	if (move === 'ultimate') event(fight, a, 'blast', true);
	const special = move === 'special';
	if (special && projectile(a.id)) return shoot(fight, a, b);
	const area = move === 'ultimate' || (special && a.id === 8) || a.diving;
	const reach = (special && a.id === 8 ? 9 : strikes[move].reach)
		+ (move === 'grab' && a.id === 1 ? 1.6 : 0) + (a.diving ? 1.5 : 0);
	const vertical = move === 'ultimate' ? 8 : move === 'kick' || a.diving ? 5.4 : move === 'slam' && !b.flight ? 3.65 : 2.65;
	if (distance(a, b) > reach || Math.abs(a.y - b.y) > vertical) return;
	if (area || Math.cos(a.yaw - facing(a, b)) > .35) impact(fight, a, b, move);
};

const begin = function(fight: Fight, a: Fighter, b: Fighter, cmd: Command, key: Action) {
	a.intent = undefined;
	if (key === 'flight') {
		if (!a.flight && (a.stamina < 18 || a.fatigue)) return say(a, 'Rest to fly');
		a.flight = !a.flight;
		a.vy = a.flight ? 11 : -9;
		if (a.flight) event(fight, a, key, true);
		return;
	}
	const energy = key === 'special' ? cost(a) : key === 'ultimate' ? 100 : 0;
	if (a.charge < energy) return say(a, 'Need ' + energy + ' charge');
	if (key === 'dash') {
		const price = a.id === 4 ? 12 : 22;
		if (a.stamina < price || a.fatigue) return say(a, 'Low stamina');
		a.stamina -= price;
		a.invincible = 10;
		a.stats.dodges++;
		a.yaw = cmd.x || cmd.z ? Math.atan2(cmd.x, cmd.z) : facing(a, b) + Math.PI;
	} else a.yaw = facing(a, b);
	if (key === 'special' || key === 'ultimate') say(a, key === 'special' ? monster(a.id).special : monster(a.id).ultimate);
	a.charge -= energy;
	if (key !== 'dash') {
		a.streak = a.last === key ? a.streak + 1 : 1;
		a.last = key;
	}
	a.attack = key;
	a.frame = 0;
	a.chain++;
	a.connected = false;
	a.guard = false;
	a.parry = 0;
	a.diving = key === 'slam' && a.y > .7;
	if (a.diving) {
		a.flight = false;
		a.vy = -16;
	}
	event(fight, a, key, key === 'dash');
};

const act = function(fight: Fight, a: Fighter, b: Fighter, cmd: Command) {
	for (const key of ['recover', 'fatigue', 'stun', 'flash', 'invincible', 'parry', 'timer', 'show'] as const) {
		if (a[key] > 0) a[key]--;
	}
	if (!a.timer) a.combo = 0;
	if (cmd.action) {
		a.intent = cmd.action;
		a.buffer = 12;
	} else if (--a.buffer <= 0) a.intent = undefined;
	const oldGuard = a.guard;
	a.guard = false;
	a.move = 0;
	if (a.stun) return;
	// Hit-confirmed links cut recovery. A repeated limb or a fourth link has to wait.
	if (a.attack && a.intent && a.intent !== 'flight' && a.connected && a.frame >= strikes[a.attack].start + 3
		&& a.chain < 3 && a.intent !== a.attack && (a.attack === 'jab' || a.attack === 'kick')) {
		// Let begin validate stamina and charge before replacing the current move.
		begin(fight, a, b, cmd, a.intent);
	}
	if (!a.attack) {
		a.yaw = facing(a, b);
		if (a.intent) begin(fight, a, b, cmd, a.intent);
	}
	if (a.attack) {
		const key = a.attack;
		const spec = strikes[key];
		a.frame++;
		const rush = key === 'special' && [4, 5, 9].includes(a.id);
		const travel = key === 'dash' ? 6 : rush ? 9 : a.diving ? 5 : spec.travel;
		const duration = key === 'dash' ? spec.end : spec.start;
		if (a.frame <= duration && (key === 'dash' || distance(a, b) > 3.2)) {
			a.x += Math.sin(a.yaw) * travel / duration;
			a.z += Math.cos(a.yaw) * travel / duration;
		}
		if (a.frame === spec.end) {
			a.attack = '';
			a.chain = 0;
		}
		return;
	}
	a.guard = cmd.guard && !a.fatigue && a.stamina > 0;
	if (a.guard && !oldGuard && !a.recover) {
		a.parry = 10;
		a.recover = 37;
	}
	const magnitude = Math.hypot(cmd.x, cmd.z);
	if (magnitude > 0) {
		const speed = monster(a.id).speed * (a.genes.includes(1) ? 1.12 : 1) * (a.flight ? 1.24 : 1) * (a.guard ? .37 : 1);
		a.move = Math.min(1, magnitude);
		a.x += speed * cmd.x / Math.max(1, magnitude) / 60;
		a.z += speed * cmd.z / Math.max(1, magnitude) / 60;
	}
};

const integrate = function(fight: Fight, a: Fighter) {
	a.x += a.vx / 60;
	a.z += a.vz / 60;
	a.vx *= .88;
	a.vz *= .88;
	if (a.flight) {
		if (fight.rule !== 'Jetstream') a.stamina -= .34 * (a.id === 2 ? .5 : 1) * (a.genes.includes(7) ? .65 : 1);
		a.vy = Math.min(12, (4.6 - a.y) * 10);
	} else a.vy -= .48;
	if (a.guard) a.stamina -= .13;
	else if (!a.flight && a.y === 0 && !a.fatigue && a.attack !== 'dash') {
		a.stamina = Math.min(100, a.stamina + (a.genes.includes(5) ? .7 : .5));
	}
	if (a.stamina <= 0) {
		a.stamina = 0;
		if (a.flight || a.guard) a.fatigue = 40;
		a.flight = a.guard = false;
	}
	const y = a.y + a.vy / 60;
	if (y <= 0 && a.y > 0) event(fight, a, 'land', true);
	if (y <= 0 || y > 6) a.vy = 0;
	a.y = Math.max(0, Math.min(6, y));
};

export const limit = 90 * 60;
export const step = function(fight: Fight, a: Command, b: Command) {
	fight.events.length = 0;
	if (fight.winner !== undefined) return;
	if (fight.stop > 0) {
		fight.stop--;
		// Preserve taps during impact freeze.
		for (const unit of fight.pair) {
			const input = unit.side === 0 ? a : b;
			if (input.action) {
				unit.intent = input.action;
				unit.buffer = 12;
			}
		}
		return;
	}
	fight.frame++;
	const [left, right] = fight.pair;
	// Commit both defenses and movement before either impact. Alternate
	// priority only when both fighters reach a strike frame together.
	act(fight, left, right, a);
	act(fight, right, left, b);
	const first = fight.frame % 2 === 0 ? right : left;
	const second = first === left ? right : left;
	if (first.attack && first.frame === strikes[first.attack].start) strike(fight, first, second, first.attack);
	if (second.attack && second.frame === strikes[second.attack].start) strike(fight, second, first, second.attack);
	fight.shots = fight.shots.filter(function(shot) {
		shot.x += shot.dx;
		shot.y += shot.dy;
		shot.z += shot.dz;
		const target = shot.owner === left ? right : left;
		if (Math.hypot(target.x - shot.x, target.y + 2 - shot.y, target.z - shot.z) < 1.45 + shot.size) {
			impact(fight, shot.owner, target, 'special', shot);
			return false;
		}
		return --shot.life > 0 && Math.hypot(shot.x, shot.z) < 20;
	});
	for (const unit of fight.pair) integrate(fight, unit);
	const gap = 3.1 - distance(left, right);
	if (gap > 0 && Math.abs(left.y - right.y) < 3) {
		const yaw = facing(left, right);
		left.x -= Math.sin(yaw) * gap * .5;
		left.z -= Math.cos(yaw) * gap * .5;
		right.x += Math.sin(yaw) * gap * .5;
		right.z += Math.cos(yaw) * gap * .5;
	}
	for (const unit of fight.pair) {
		const clamp = Math.max(1, Math.hypot(unit.x, unit.z) / 17);
		unit.x /= clamp;
		unit.z /= clamp;
		if (fight.practice && (unit.hp <= 0 || (!unit.stun && !unit.flash && fight.frame % 300 === 0))) unit.hp = unit.max;
	}
	if (!fight.practice && (left.hp <= 0 || right.hp <= 0 || fight.frame >= limit)) {
		const difference = left.hp / left.max - right.hp / right.max;
		fight.winner = difference === 0 ? 'draw' : difference > 0 ? 0 : 1;
		if (fight.winner !== 'draw') event(fight, fight.winner === 0 ? right : left, 'ko');
	}
};

export const figure = function(a: Fighter, ko: number) {
	const spec = a.attack ? strikes[a.attack] : undefined;
	const phase = !spec ? 0 : a.frame <= spec.start ? .45 * a.frame / spec.start
		: .45 + .55 * (a.frame - spec.start) / (spec.end - spec.start);
	return { id: a.id, skin: a.skin, x: a.x, y: a.y, z: a.z, yaw: a.yaw, move: a.move,
		air: Math.min(1, a.y / 3), attack: a.attack, phase, guard: a.guard, hit: a.flash / 12, power: a.charge / 100, ko };
};
