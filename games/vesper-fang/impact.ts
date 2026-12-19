import type { Commands } from './commands';
import type { Route } from './techniques';
import type { Actor, Art, Battle, Cue, Relic, Shot } from './contract';
import { clamp, floor, type Enemy } from './encounters';

interface Mark {
	x: number;
	vy: number;
	source: Enemy;
	delay: number;
	damage: number;
}

interface Missile extends Shot {
	volley?: { remaining: number; pierced: Set<Enemy> };
	damage: number;
	source: Enemy | null;
}

export interface Fight extends Battle {
	enemies: Enemy[];
	shots: Missile[];
	marks: Mark[];
	input: Commands;
	confirm: { move: string; face: number; expires: number } | null;
	validPrefix: boolean;
	finalHit: boolean;
	dashLink: number;
	struck: Set<Enemy>;
	duration: number;
	pulse: number;
	coyote: number;
	jumps: number;
	drop: number;
	riposte: number;
	chain: number;
	link: number;
	respawn: number;
	juggle: Map<Enemy, 'lift' | 'air'>;
	skyfalls: number;
	slipped: boolean;
	special: Art | null;
}

export const stacks = function(b: Fight, relic: Relic) {
	return b.options.relics[relic] ?? 0;
};

export const cue = function(b: Fight, a: Actor, event: Cue, label = '', value = 0, route?: Route) {
	b.events.push({ cue: event, x: a.x, y: a.y - 58, face: a.face, label, value, ...(route ? { route } : {}) });
};

export const motion = function(b: Fight, a: Actor, dt: number, gravity = 2440, drop = false) {
	a.x = clamp(a.x + a.vx * dt, 31, b.width - 31);
	a.vy = Math.min(1670, a.vy + gravity * dt);
	const start = a.y;
	a.y = Math.max(131, start + a.vy * dt);
	if (a.y === 131) a.vy = Math.max(0, a.vy);
	let ground = floor;
	if (!drop && a.vy >= 0) {
		for (const p of b.platforms) {
			if (start <= p.y && a.x >= p.x && a.x <= p.x + p.w) ground = Math.min(ground, p.y);
		}
	}
	a.grounded = a.y >= ground;
	if (a.grounded) {
		a.y = ground;
		a.vy = 0;
	}
};

export const heal = function(b: Fight, amount: number) {
	const h = b.hero;
	const recovered = Math.min(amount, h.maxHp - h.hp);
	if (recovered <= 0) return;
	h.hp += recovered;
	cue(b, h, 'heal', '', recovered);
};

export const focus = function(b: Fight, amount: number) {
	if (b.focus >= 100) return;
	b.focus = Math.min(100, b.focus + amount * (1 + .4 * stacks(b, 'echo')));
	if (b.focus >= 100) cue(b, b.hero, 'ready');
};

export const stagger = function(e: Enemy, duration: number) {
	e.wall = null;
	e.move = 'hurt';
	e.progress = 0;
	e.duration = duration;
	e.vx = 0;
	e.wait = .09;
};

export const projectile = function(
	b: Fight, source: Enemy | null, angle: number, speed: number, damage: number, ground = false,
) {
	const a = source ?? b.hero;
	b.shots.push({
		x: a.x, y: a.y - (ground ? 19 : source?.boss ? 90 : 59), radius: ground ? 18 : 12,
		vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
		friendly: !source, damage, source,
	});
};

// Secondary damage (fire and lightning) can kill, but cannot trigger
// other relics recursively or count as another blade contact.
export const wound = function(b: Fight, e: Enemy, amount: number, label = '', route?: Route) {
	if (e.hp <= 0) return;
	e.hp = Math.max(0, e.hp - amount);
	e.flash = .082;
	cue(b, e, 'hit', label, amount, route);
	if (e.hp > 0) return;
	b.kills++;
	b.hitstop = Math.max(b.hitstop, e.boss ? .16 : .058);
	cue(b, e, 'kill');
	if (b.hero.hp > 0) heal(b, stacks(b, 'leech'));
};

export const strike = function(b: Fight, e: Enemy, damage: number, label: string, kind: 'light' | 'heavy' | 'meter', poise = 1, route?: Route) {
	const strong = kind !== 'light';
	const h = b.hero;
	const blocked = e.kind === 'guard' && !strong && e.grounded && e.move !== 'recover'
		&& e.move !== 'hurt' && (h.x - e.x) * e.face > 0;
	const bonus = 1 + .02 * Math.min(15, b.combo) * stacks(b, 'wolf')
		+ (e.hp < .35 * e.maxHp ? .35 * stacks(b, 'sickle') : 0)
		+ (h.hp < h.maxHp / 2 ? .35 * stacks(b, 'fury') : 0)
		+ (b.options.art === 'moon' ? .12 : 0);
	const dealt = Math.round(damage * bonus * (blocked ? .18 : 1));
	if (!blocked) {
		b.combo++;
		b.best = Math.max(b.best, b.combo);
		b.comboTime = 1;
		// Meter attacks build the chain but cannot pay for themselves.
		if (kind !== 'meter') focus(b, strong ? 7 : 5);
		e.frost = stacks(b, 'frost') ? 1 : 0;
		if (stacks(b, 'ember')) {
			if (!e.burn) e.burnTick = .25;
			e.burn = 1;
		}
	}
	wound(b, e, dealt, blocked ? 'Block' : label, blocked ? undefined : route);
	if (blocked) return 'blocked';
	if (b.combo % 5 === 0 && stacks(b, 'storm')) {
		for (const other of b.enemies) {
			if (Math.hypot(other.x - e.x, other.y - e.y) < 355) wound(b, other, 20 * stacks(b, 'storm'), 'Storm');
		}
	}
	if (!e.boss) {
		const armored = e.kind === 'brute' || e.elite;
		return armored && !strong && (e.move === 'windup' || e.move === 'attack') ? 'armor' : 'stagger';
	}
	e.poise += dealt * poise;
	if (e.poise < e.maxHp * .25) return 'armor';
	e.poise = 0;
	stagger(e, .75);
	return 'armor';
};

export const incoming = function(b: Fight, e: Enemy, damage: number, shot?: Missile) {
	const h = b.hero;
	const snare = b.special === 'thorn';
	const window = snare ? .5 : b.options.art === 'thorn' ? .27 : .18;
	if (h.move === 'parry' && h.progress * b.duration <= window) {
		b.hitstop = .087;
		b.riposte = snare ? 0 : .83;
		h.guard = Math.max(h.guard, snare ? .73 : .47);
		h.move = 'idle';
		h.face = Math.sign(e.x - h.x) || h.face;
		b.parries++;
		if (!snare) focus(b, 22);
		cue(b, h, 'parry', 'Parry');
		if (shot) {
			shot.friendly = true;
			shot.damage *= 3;
			const angle = Math.atan2(e.y - 58 - shot.y, e.x - shot.x);
			shot.vx = Math.cos(angle) * 810;
			shot.vy = Math.sin(angle) * 810;
		} else {
			stagger(e, e.boss ? .51 : .79);
		}
		if (stacks(b, 'mirror')) {
			projectile(b, null, Math.atan2(e.y - h.y, e.x - h.x), 790, 32 * stacks(b, 'mirror'));
		}
		heal(b, 3 * stacks(b, 'thorn'));
		return;
	}
	if (h.move === 'dash' && !b.slipped && h.progress * b.duration <= .1) {
		b.slipped = true;
		b.hitstop = .044;
		focus(b, 10);
		cue(b, h, 'dash', 'Slip');
	}
	if (h.guard > 0 || h.hp <= 0) return;
	const scale = 1 + b.options.stage * .07 + b.options.threat * .23 + (e.elite ? .28 : 0);
	const dealt = Math.round(damage * scale * (1 - .15 * stacks(b, 'ward')));
	h.hp = b.options.mode === 'dojo' ? h.maxHp : Math.max(0, h.hp - dealt);
	h.guard = .93;
	h.flash = .11;
	b.special = null;
	delete h.technique;
	b.confirm = b.input.roll = null;
	b.input.attacks.length = 0;
	h.move = 'hurt';
	h.progress = 0;
	h.vy = -228;
	h.vx = (Math.sign(h.x - e.x) || -h.face) * 389;
	b.duration = .24;
	b.hitstop = .068;
	b.combo = b.chain = b.comboTime = b.riposte = 0;
	b.juggle.clear();
	cue(b, h, 'hurt', '', dealt);
	focus(b, 9);
};
