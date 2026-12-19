import type { Art, Controls, Cue } from './contract';
import { clamp, floor, type Enemy } from './encounters';
import { cue, focus, heal, motion, projectile, stacks, stagger, strike, type Fight } from './impact';

interface Cut {
	duration: number;
	contact: number;
	reach: number;
	damage: number;
	sound: Cue;
}

const cuts: Record<string, Cut> = {
	light1: { duration: .247, contact: .28, reach: 145, damage: 17, sound: 'light' },
	light2: { duration: .235, contact: .28, reach: 151, damage: 19, sound: 'light' },
	light3: { duration: .395, contact: .28, reach: 166, damage: 31, sound: 'heavy' },
	air1: { duration: .23, contact: .28, reach: 152, damage: 18, sound: 'light' },
	air2: { duration: .23, contact: .28, reach: 157, damage: 21, sound: 'light' },
	air3: { duration: .33, contact: .28, reach: 163, damage: 30, sound: 'heavy' },
	sweep: { duration: .335, contact: .27, reach: 182, damage: 22, sound: 'light' },
	launch: { duration: .398, contact: .38, reach: 153, damage: 26, sound: 'launch' },
	thrust: { duration: .385, contact: .38, reach: 163, damage: 32, sound: 'heavy' },
	slam: { duration: .51, contact: .18, reach: 175, damage: 43, sound: 'slam' },
	riposte: { duration: .374, contact: .2, reach: 200, damage: 63, sound: 'heavy' },
	burst: { duration: .794, contact: .1, reach: 350, damage: 29, sound: 'burst' },
	dash: { duration: .178, contact: 0, reach: 63, damage: 0, sound: 'dash' },
	parry: { duration: .43, contact: 1, reach: 0, damage: 0, sound: 'light' },
};

export const specialCost = 25;
export const specialNames = { moon: 'Moon Volley', gale: 'Updraft', thorn: 'Thorn Snare' };
const opener = { moon: 'thrust', gale: 'launch', thorn: 'parry' };

export const burstBeat = .18;
export const getContact = function(move: string) {
	return cuts[move]?.contact;
};

const target = function(b: Fight, direction: number) {
	const h = b.hero;
	let best: Enemy | undefined;
	let distance = 286;
	for (const e of b.enemies) {
		const gap = Math.abs(e.x - h.x) + Math.abs(e.y - h.y) * .6;
		if (gap > distance || e.hp <= 0 || (e.x - h.x) * direction < -45) continue;
		best = e;
		distance = gap;
	}
	return best;
};

const perform = function(b: Fight, name: string, direction: number, special: Art | null = null) {
	const h = b.hero;
	const cut = cuts[name];
	if (!cut) return;
	h.move = name;
	h.progress = 0;
	b.special = special;
	b.duration = cut.duration;
	if (special === 'moon') b.duration = .48;
	if (special === 'gale') {
		b.duration = name === 'launch' ? .26 : .21;
		if (name === 'launch') h.guard = Math.max(h.guard, .21);
	}
	if (special === 'thorn') b.duration = name === 'parry' ? .68 : cut.duration * .77;
	b.struck.clear();
	b.pulse = 0;
	if (name === 'dash') {
		b.slipped = false;
		h.face = direction || h.face;
		h.guard = Math.max(h.guard, .235);
		h.vy = 0;
		b.dashCooldown = .58 * (1 - .15 * stacks(b, 'mist'));
	} else if (name === 'burst') {
		b.focus = 0;
		h.guard = Math.max(h.guard, .93);
		h.vy = 0;
		heal(b, 10 * stacks(b, 'lotus'));
	} else {
		const foe = target(b, direction);
		h.face = (foe ? Math.sign(foe.x - h.x) : direction) || h.face;
	}
	if (name.startsWith('air') && h.vy > 0) h.vy = 0;
	if (name === 'slam') h.vy = 0;
	cue(b, h, cut.sound, special && name === opener[special] ? specialNames[special] : '');
};

const jump = function(b: Fight, drop: boolean) {
	const h = b.hero;
	const chase = h.move === 'launch' && b.struck.size > 0;
	if (drop && h.grounded && h.y < floor) {
		b.drop = .14;
		h.vy = 171;
	} else {
		if (!h.grounded && b.coyote <= 0) {
			if (b.jumps >= 1 + Number(b.options.art === 'gale') + stacks(b, 'spring')) return;
			b.jumps++;
		}
		h.vy = chase ? -879 : -977;
		cue(b, h, 'jump');
	}
	b.coyote = 0;
	if (h.move === 'dash') h.vx = h.face * 525;
	h.grounded = false;
	h.move = 'idle';
	h.progress = 0;
	b.buffer.delete('jump');
};

// Resolve a single queued command at each cancel window. An intentional
// press always takes precedence over the hold-to-repeat light string.
const command = function(b: Fight, input: Controls) {
	const h = b.hero;
	const q = b.buffer;
	const direction = Math.abs(input.x) > .32 ? Math.sign(input.x) : 0;
	const down = input.y > .52;
	const free = h.move === 'idle';
	const contact = b.struck.size > 0 && h.move !== 'dash';
	if (h.move === 'hurt' || h.move === 'burst') return;
	if (b.special) {
		// A successful stance returns to idle on the contact frame.
		if (b.special === 'thorn' && free) perform(b, 'riposte', h.face, 'thorn');
		return;
	}
	if (q.has('burst') && b.focus >= 100) {
		q.clear();
		perform(b, 'burst', direction);
		return;
	}
	if (h.move === 'parry' && h.progress < .86) return;
	if (q.has('dash') && b.dashCooldown <= 0) {
		q.delete('dash');
		perform(b, 'dash', direction);
		return;
	}
	if (h.move === 'dash' && h.progress < .62) return;
	if (q.has('parry') && (free || contact || h.progress > .56)) {
		q.delete('parry');
		perform(b, 'parry', direction);
		return;
	}
	if (q.has('jump') && (free || contact || h.progress > .7)) {
		jump(b, down);
		return;
	}
	const finisher = h.move.endsWith('3');
	const delay = contact ? (finisher ? .76 : .63) : .9;
	if (!free && h.progress < delay && !(contact && q.has('heavy') && h.move.startsWith('air'))) return;
	const heavy = q.has('heavy');
	if (!heavy && !q.has('light') && !input.held.has('light')) return;
	q.delete(heavy ? 'heavy' : 'light');
	if (heavy && down && h.grounded && b.focus >= specialCost) {
		const art = b.options.art;
		b.focus -= specialCost;
		b.chain = b.riposte = 0;
		perform(b, opener[art], direction, art);
	} else if (b.riposte > 0) {
		b.riposte = 0;
		perform(b, 'riposte', direction);
	} else if (heavy) {
		b.chain = 0;
		perform(b, !h.grounded ? 'slam' : direction && input.y >= -.5 ? 'thrust' : 'launch', direction);
	} else if (down && h.grounded) {
		perform(b, 'sweep', direction);
	} else {
		b.chain = b.link > 0 ? b.chain % 3 + 1 : 1;
		b.link = .56;
		perform(b, (h.grounded ? 'light' : 'air') + b.chain, direction);
	}
};

const connect = function(b: Fight, e: Enemy, cut: Cut) {
	const h = b.hero;
	const name = h.move;
	const burst = name === 'burst';
	const slam = name === 'slam';
	const air = name.startsWith('air');
	const finish = name.endsWith('3');
	const heavy = name === 'launch' || name === 'thrust' || slam;
	const strong = heavy || name === 'riposte' || burst || b.special !== null;
	const dx = (e.x - h.x) * h.face;
	const dy = h.y - e.y;
	const radius = e.boss ? 42 : 19;
	const around = burst || slam || finish || name === 'dash' || b.special !== null;
	if (Math.abs(dx) > cut.reach + radius || (!around && dx < -radius - 12)) return;
	const top = burst ? 286 : name === 'launch' ? 183 : name === 'sweep' ? 58 : 121;
	const bottom = burst ? 286 : (e.boss ? 155 : 92) + (slam || air ? 47 : 0);
	if (dy > top || dy < -bottom) return;
	b.struck.add(e);
	let damage = cut.damage;
	if (slam) damage += stacks(b, 'meteor') * 36;
	if (heavy) damage *= 1 + stacks(b, 'tiger') * .2;
	if (air || slam) damage *= 1 + (b.options.art === 'gale' ? .35 : 0) + stacks(b, 'sky') * .25;
	if (name.startsWith('light') || air || name === 'sweep') damage *= 1 + stacks(b, 'fang') * .18;
	if (name === 'riposte' && b.options.art === 'thorn') damage *= 2;
	if (name === 'dash') damage = stacks(b, 'ghost') * 16;
	if (burst) damage *= 1 + stacks(b, 'flame') * .35;
	const skyfall = slam && b.juggle.get(e) === 'air';
	if (skyfall) {
		b.skyfalls++;
		focus(b, 15);
		b.juggle.clear();
	}
	const label = skyfall ? 'Skyfall' : name === 'riposte' ? 'Riposte' : slam ? 'Dive' : name === 'launch' && !e.boss ? 'Lift' : '';
	const interrupt = strike(b, e, damage, label, burst || b.special ? 'meter' : strong ? 'heavy' : 'light');
	b.hitstop = Math.max(b.hitstop, burst ? .023 : strong || finish ? .056 : .032);
	if (!interrupt || e.hp <= 0) return;
	const lift = name === 'launch';
	if (lift) b.juggle.set(e, 'lift');
	if (air && b.juggle.has(e)) b.juggle.set(e, 'air');
	stagger(e, lift ? .6 : slam || finish || name === 'sweep' ? .448 : .279);
	e.vx = h.face * (finish ? 489 : strong && !lift ? 236 : 92);
	if (lift || slam || air || finish || !e.grounded) {
		e.grounded = false;
		e.bounce = slam && !h.grounded;
		if (lift) e.vy = -956;
		else if (slam) e.vy = h.grounded ? -622 : 1293;
		else if (air) {
			h.vy = b.special === 'gale' ? -246 : Math.min(-93, h.vy * .78);
			e.vy = h.vy - 115;
		} else e.vy = -184;
	}
};

const volley = function(b: Fight, contact: number) {
	const h = b.hero;
	if (b.pulse >= 3 || h.progress < contact + b.pulse * .22) return;
	const offset = (b.pulse - 1) * 18;
	b.shots.push({
		x: h.x, y: h.y - 58 + offset, radius: 18, friendly: true,
		vx: h.face * 1010, vy: 0, damage: 19, source: null,
		volley: { remaining: .705, pierced: new Set() },
	});
	b.pulse++;
	cue(b, h, 'shoot');
};

const swing = function(b: Fight, cut: Cut) {
	const h = b.hero;
	if (h.move === 'parry' || (h.move === 'dash' && !stacks(b, 'ghost'))) return;
	if (h.progress < cut.contact) return;
	if (b.special === 'moon') return volley(b, cut.contact);
	if (b.special === 'gale' && h.move === 'launch' && !b.pulse) {
		b.coyote = 0;
		h.grounded = false;
		h.vy = -956;
	}
	if (!b.pulse && h.move.endsWith('3') && stacks(b, 'crescent')) {
		projectile(b, null, h.face > 0 ? 0 : Math.PI, 938, 24 * stacks(b, 'crescent'));
	}
	const pulse = h.move === 'burst' ? Math.min(5, 1 + Math.floor((h.progress - cut.contact) / burstBeat)) : 1;
	if (b.pulse !== pulse) {
		b.struck.clear();
		b.pulse = pulse;
	}
	if (h.progress > cut.contact + .32 && h.move !== 'burst' && h.move !== 'dash' && h.move !== 'slam') return;
	for (const e of b.enemies) {
		if (e.hp > 0 && !b.struck.has(e)) connect(b, e, cut);
	}
};

export const sword = function(b: Fight, input: Controls, dt: number) {
	const h = b.hero;
	b.coyote = h.grounded ? .1 : Math.max(0, b.coyote - dt);
	if (h.grounded) b.jumps = 0;
	b.link -= dt;
	b.riposte -= dt;
	b.drop -= dt;
	b.dashCooldown = Math.max(0, b.dashCooldown - dt);
	h.guard = Math.max(0, h.guard - dt);
	h.flash = Math.max(0, h.flash - dt);
	command(b, input);
	const cut = cuts[h.move];
	let gravity = 2440;
	if (h.move === 'idle') {
		const delta = input.x * 525 - h.vx;
		const change = dt * (h.grounded ? 6290 : 4480);
		h.vx += clamp(delta, -change, change);
		if (Math.abs(input.x) > .23) h.face = Math.sign(input.x);
		if (h.vy < -420 && !input.held.has('jump')) h.vy = -420;
	} else if (h.move === 'hurt') {
		h.vx *= Math.exp(-7 * dt);
	} else if (h.move === 'dash') {
		h.vx = h.face * 1350;
		gravity = 0;
	} else if (h.move === 'slam') {
		h.vx = input.x * 241;
		h.vy = h.progress > .13 ? 1630 : -110;
	} else if (h.move === 'burst') {
		h.vx = 0;
		gravity = 0;
	} else {
		const thrust = h.move === 'thrust' || h.move === 'riposte';
		const air = h.move.startsWith('air');
		const foe = target(b, h.face);
		const close = foe && Math.abs(foe.x - h.x) < 78;
		const rush = thrust ? (b.special === 'thorn' ? 1350 : 861) : foe ? 382 : 163;
		const advance = !close && h.progress < (thrust ? .59 : .36) && h.move !== 'parry';
		const drift = input.x * (air ? 291 : 95);
		const overlap = foe && Math.abs(foe.x - h.x) < 52 && (foe.x - h.x) * drift > 0;
		h.vx = b.special === 'moon' ? 0 : advance ? h.face * rush : overlap ? 0 : drift;
		if (air && b.struck.size) gravity = 715;
	}
	motion(b, h, dt, gravity, b.drop > 0);
	if (h.move === 'idle') return;
	h.progress = Math.min(1, h.progress + dt / b.duration);
	if (cut) swing(b, cut);
	if (h.move === 'slam' && h.grounded && h.progress < .74) h.progress = .74;
	if (h.progress >= .68 && b.special === 'gale' && h.move !== 'air2') {
		perform(b, h.move === 'launch' ? 'air1' : 'air2', h.face, b.special);
	} else if (h.progress >= .68 && b.special === 'thorn' && (h.move === 'riposte' || h.move === 'light2')) {
		perform(b, h.move === 'riposte' ? 'light2' : 'light3', h.face, b.special);
	} else if (h.progress >= 1) {
		b.special = null;
		// End a dash at a predictable distance, even with a neutral stick.
		if (h.move === 'dash') h.vx = input.x * 525;
		h.move = 'idle';
		h.progress = 0;
	}
};
