import { model } from './roster';
import type { Cue } from './audio';

export type Attack = 'jab' | 'heavy' | 'special' | 'super';
export type Move = Attack | 'dash';
type Action = Move | 'idle' | 'walk' | 'guard' | 'hurt' | 'stagger' | 'ko' | 'victory';
export interface Command {
	dir: number;
	guard: boolean;
	move?: Move;
}
export const neutral: Command = { dir: 0, guard: false };

interface Strike {
	windup: number;
	length: number;
	reach: number;
	lunge: number;
	damage: number;
	strain: number;
}

const jab: Strike = { windup: 7, length: 22, reach: 139, lunge: 10, damage: 17, strain: 16 };
const heavy: Strike = { windup: 26, length: 48, reach: 160, lunge: 23, damage: 48, strain: 66 };
const surge: Strike = { windup: 27, length: 54, reach: 188, lunge: 108, damage: 89, strain: 110 };
const specials: readonly Strike[] = [
	{ windup: 19, length: 43, reach: 151, lunge: 77, damage: 39, strain: 110 },
	{ windup: 18, length: 43, reach: 141, lunge: 14, damage: 51, strain: 0 },
	{ windup: 16, length: 40, reach: 147, lunge: 160, damage: 34, strain: 30 },
	{ windup: 30, length: 62, reach: 154, lunge: 36, damage: 49, strain: 110 },
	{ windup: 22, length: 49, reach: 339, lunge: 9, damage: 36, strain: 48 },
	{ windup: 20, length: 44, reach: 149, lunge: 56, damage: 37, strain: 48 },
];

export const isAttack = function(action: Action): action is Attack {
	return action === 'jab' || action === 'heavy' || action === 'special' || action === 'super';
};

export const strike = function(id: number, action: Attack): Strike {
	switch (action) {
		case 'special': return specials[id] ?? heavy;
		case 'super': return surge;
		case 'heavy': return heavy;
		case 'jab': return jab;
	}
};

const stance = function(): { action: Action; pending: Move | undefined } {
	return { action: 'idle', pending: undefined };
};

const fighter = function(id: number, side: 1 | -1) {
	const spec = model(id);
	return {
		id, side, spec, x: 320 - side * 134, push: 0, hp: spec.hp, trail: spec.hp, meter: 0,
		...stance(), extension: 0, frame: 0, length: 1, stride: 0, dash: 0, dashInput: 0, held: false, parried: 0, flash: 0,
		buffer: 0, guard: 100, parry: 0, lock: 0, cooldown: 0,
		chain: 0, linked: false, hits: 0, combo: 0, best: 0, parries: 0, counter: 0,
	};
};

export type Fighter = ReturnType<typeof fighter>;
export interface Impact {
	cue: Cue;
	source: Fighter;
	x: number;
	damage: number;
}

export const duel = function(left: number, right: number) {
	const events: Impact[] = [];
	return { p: fighter(left, 1), q: fighter(right, -1), time: 75 * 60, freeze: 0, events, ticks: 0 };
};
export type Duel = ReturnType<typeof duel>;

export const ready = function(f: Fighter) {
	return f.action === 'idle' || f.action === 'walk' || f.action === 'guard';
};

const begin = function(f: Fighter, action: Action, length: number) {
	f.action = action;
	f.length = length;
	f.frame = 0;
	f.linked = false;
	f.parry = 0;
};

const event = function(d: Duel, f: Fighter, cue: Cue, x = f.x, damage = 0) {
	d.events.push({ cue, source: f, x, damage });
};

const charge = function(d: Duel, f: Fighter, amount: number) {
	if (f.meter === 100) return;
	f.meter = Math.min(100, f.meter + amount);
	if (f.meter === 100) event(d, f, 'charge');
};

const advance = function(d: Duel, f: Fighter, c: Command) {
	f.frame++;
	f.counter = Math.max(0, f.counter - 1);
	f.parried = Math.max(0, f.parried - 1);
	if (f.combo > 0 && --f.combo === 0) f.hits = 0;
	f.cooldown = Math.max(0, f.cooldown - 1);
	f.parry = Math.max(0, f.parry - 1);
	f.lock = Math.max(0, f.lock - 1);
	f.flash = Math.max(0, f.flash - .18);
	f.x += f.push;
	f.push *= .84;
	f.trail = Math.max(f.hp, f.trail - 1.35);
	if (f.action !== 'guard') f.guard = Math.min(100, f.guard + .46);
	if (!ready(f) && f.frame >= f.length) begin(f, 'idle', 1);

	// A connected jab can be cancelled into the next hit, including a heavy finisher.
	const link = f.linked && f.action === 'jab' && f.chain < 3 && f.frame >= 10;
	const move = f.pending;
	if (move && (ready(f) || link) && !(move === 'special' && f.cooldown) && !(move === 'super' && f.meter < 100)) {
		f.pending = undefined;
		f.chain = link && move === 'jab' ? f.chain + 1 : 1;
		if (move === 'dash') {
			begin(f, 'dash', 22);
			f.dash = f.dashInput;
		} else {
			begin(f, move, strike(f.id, move).length);
			if (move === 'special') f.cooldown = 240;
			if (move === 'super') f.meter = 0;
		}
		event(d, f, move);
	}
	if (f.buffer > 0 && --f.buffer === 0) f.pending = undefined;

	if (ready(f)) {
		if (c.guard || f.parry) {
			if (f.action !== 'guard') {
				begin(f, 'guard', 1);
				if (!f.lock && !f.held) {
					f.parry = 12;
					f.lock = 38;
				}
			}
		} else {
			f.parry = 0;
			f.action = c.dir ? 'walk' : 'idle';
			f.x += f.spec.speed * c.dir;
			f.stride += c.dir * f.side * f.spec.speed / 68;
		}
	} else if (f.action === 'dash') {
		f.x += f.dash * Math.max(0, 12 - f.frame * .75);
	} else if (isAttack(f.action)) {
		const { windup, lunge, reach } = strike(f.id, f.action);
		const steps = Math.min(12, windup);
		if (f.frame > windup - steps && f.frame <= windup) {
			const gap = d.q.x - d.p.x;
			const travel = Math.min(lunge / steps, Math.max(0, gap - Math.min(152, reach - 12)));
			f.x += f.side * travel;
		}
	}
};

const position = function(p: Fighter, q: Fighter) {
	p.x = Math.max(62, p.x);
	q.x = Math.min(578, q.x);
	if (q.x - p.x < 122) {
		const mid = Math.max(123, Math.min(517, (p.x + q.x) / 2));
		p.x = mid - 61;
		q.x = mid + 61;
	}
};

// Capture reach through contact. Recovery must not track a knocked-back opponent.
const aim = function(f: Fighter, target: Fighter) {
	if (!isAttack(f.action)) return;
	const attack = strike(f.id, f.action);
	if (f.frame > attack.windup) return;
	const blocked = target.action === 'guard' && !(f.action === 'special' && f.id === 1);
	const gap = Math.abs(target.x - f.x);
	f.extension = Math.max(60, gap - (blocked ? 77 : 33));
};

const connects = function(f: Fighter, target: Fighter) {
	if (!isAttack(f.action)) return false;
	const move = strike(f.id, f.action);
	if (f.frame !== move.windup || Math.abs(f.x - target.x) > move.reach) return false;
	if (target.action === 'dash' && target.frame < 11) return false;
	return !(target.action === 'special' && target.id === 2 && target.frame < 14);
};

const resolve = function(d: Duel, a: Fighter, b: Fighter) {
	const action = a.action;
	if (!isAttack(action)) return;
	const move = strike(a.id, action);
	const grab = action === 'special' && a.id === 1;
	const x = b.x - a.side * (b.action === 'guard' && !grab ? 65 : 19);
	const light = action === 'jab' && a.chain < 3;
	const blocking = b.action === 'guard' && !grab;
	if (blocking && b.parry) {
		begin(a, 'stagger', 53);
		a.pending = undefined;
		a.push = -a.side * 2;
		b.parry = 0;
		b.parries++;
		b.parried = 28;
		b.guard = 100;
		charge(d, b, 32);
		event(d, b, 'parry', x);
		d.freeze = 10;
		return;
	}
	if (blocking) {
		b.guard = Math.max(0, b.guard - move.strain);
		if (b.guard > 0) {
			b.push = a.side * (light ? 3 : 6);
			charge(d, a, 4);
			charge(d, b, 7);
			event(d, b, 'block', x);
			d.freeze = 4;
			return;
		}
	}
	const armored = b.action === 'special' && b.id === 3 && b.frame < strike(b.id, 'special').windup && !grab && action !== 'super';
	const counter = b.action === 'stagger' && action === 'heavy';
	const bonus = counter ? 1.5 : a.chain === 3 ? 1.4 : 1;
	const damage = Math.round(move.damage * a.spec.power * (blocking ? .55 : 1) * bonus);
	if (counter) a.counter = 38;
	b.hp = Math.max(0, b.hp - damage);
	if (action === 'special' && a.id === 5 && !blocking) {
		a.hp = Math.min(a.spec.hp, a.hp + 24);
	}
	b.flash = 1;
	if (!armored) {
		begin(b, blocking ? 'stagger' : 'hurt', blocking ? 55 : light ? 13 : 22);
		b.push = a.side * (blocking ? 1 : light ? 1.4 : action === 'super' || counter ? 26 : 12);
		if (blocking) b.guard = 70;
	}
	b.combo = b.hits = 0;
	a.linked = !armored;
	a.hits++;
	a.best = Math.max(a.hits, a.best);
	a.combo = 41;
	if (action !== 'super') charge(d, a, light ? 8 : 15);
	charge(d, b, Math.ceil(damage * .45));
	event(d, a, blocking ? 'break' : light ? 'hit' : 'smash', x, damage);
	d.freeze = light ? 4 : action === 'super' ? 15 : 8;
};

const buffer = function(f: Fighter, command: Command) {
	if (!command.move) return;
	f.pending = command.move;
	if (command.move === 'dash') f.dashInput = command.dir || f.side;
	f.buffer = 10;
};

// Fixed 60 Hz. Sample during impact freeze, but don't spend buffered inputs or round time.
export const step = function(d: Duel, left: Command, right: Command) {
	d.events.length = 0;
	buffer(d.p, left);
	buffer(d.q, right);
	if (d.freeze) {
		d.freeze--;
		return;
	}
	d.ticks++;
	d.time--;
	const { p, q } = d;
	advance(d, p, left);
	advance(d, q, right);
	p.held = left.guard;
	q.held = right.guard;
	position(p, q);
	aim(p, q);
	aim(q, p);
	const first = connects(p, q);
	const second = connects(q, p);
	if (first && second) {
		for (const f of [p, q]) {
			begin(f, 'hurt', 17);
			f.push = -f.side * 8;
			charge(d, f, 10);
		}
		event(d, p, 'block', (p.x + q.x) / 2);
		d.freeze = 7;
	} else if (first) resolve(d, p, q);
	else if (second) resolve(d, q, p);
};

export const finish = function(f: Fighter, won: boolean) {
	begin(f, won ? 'victory' : 'ko', 52);
	f.flash = 0;
};
