import { branch } from './commands';
import { confirm, techniqueHit } from './technique-effects';
import { technique, type Technique } from './techniques';
import type { Actor, Art, Controls, Cue, Weapon } from './contract';
import { clamp, floor, type Enemy } from './encounters';
import { cue, focus, heal, motion, projectile, stacks, stagger, strike, type Fight } from './impact';

export { possibleRoutes } from './commands';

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

const burstBeat = .18;

const tune = function(time: number, reach: number, damage: number) {
	const adjusted: Record<string, Cut> = {};
	for (const [name, cut] of Object.entries(cuts)) {
		const fixed = ['riposte', 'parry', 'dash', 'burst'].includes(name);
		adjusted[name] = fixed ? cut : {
			...cut, duration: cut.duration * time, reach: cut.reach * reach, damage: cut.damage * damage,
		};
	}
	return adjusted;
};
const basics: Record<Weapon, Record<string, Cut>> = {
	katana: cuts,
	twins: tune(.8, .8, .85),
	glaive: tune(1.25, 1.3, 1.2),
};

const basic = function(h: Actor, special: boolean, name: string) {
	return special ? cuts[name] : basics[h.weapon ?? 'katana'][name];
};

// Both the actor's sword pose and the hit window use this exact clock.
const stroke = function(progress: number, hit: Pick<Technique, 'contact' | 'reach' | 'hits'>) {
	const index = Math.min(hit.hits - 1, Math.floor(progress * hit.hits));
	return { phase: progress * hit.hits - index, contact: hit.contact, reach: hit.reach, index };
};

export const getStroke = function(h: Actor) {
	const move = technique(h.weapon ?? 'katana', h.move);
	if (move) return stroke(h.progress, move);
	const cut = basic(h, !!h.technique, h.move);
	if (!cut) return;
	if (h.move === 'burst') {
		const index = Math.min(4, Math.floor(h.progress / burstBeat));
		return {
			phase: clamp(h.progress / burstBeat - index, 0, 1),
			contact: cut.contact / burstBeat, reach: cut.reach, index,
		};
	}
	return { phase: h.progress, contact: cut.contact, reach: cut.reach, index: 0 };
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

const previousHit: Record<string, string> = { light2: 'light1', light3: 'light2', air2: 'air1', air3: 'air2' };

const begin = function(b: Fight, name: string, duration: number) {
	const previous = previousHit[name];
	// Interruptions start a fresh string. An uninterrupted whiff may
	// chain lights, but cannot unlock the finisher for a missed opener.
	if (!previous && name !== 'light1' && name !== 'air1') b.chain = b.link = 0;
	if (name !== 'dash' && name !== 'parry') b.riposte = 0;
	b.validPrefix = !previous || !!(b.validPrefix && b.confirm?.move === previous && b.confirm.expires >= b.time);
	b.confirm = null;
	b.finalHit = false;
	b.dashLink = 0;
	b.hero.move = name;
	b.hero.progress = 0;
	b.duration = duration;
	b.struck.clear();
	b.pulse = 0;
};

const execute = function(b: Fight, move: Technique, face: number) {
	b.focus -= move.cost;
	begin(b, move.route, move.duration);
	b.hero.face = face;
	if (move.route === 'airY') b.hero.vy = -115;
	cue(b, b.hero, move.hits > 1 ? 'light' : move.effect === 'launch' ? 'launch' : 'heavy');
};

const perform = function(b: Fight, name: string, direction: number, special: Art | null = null) {
	const h = b.hero;
	const cut = basic(h, !!special, name);
	if (!cut) return;
	begin(b, name, cut.duration);
	b.special = special;
	if (special) h.technique = special;
	else delete h.technique;
	if (special === 'moon') b.duration = .48;
	if (special === 'gale') {
		b.duration = name === 'launch' ? .26 : .21;
		if (name === 'launch') h.guard = Math.max(h.guard, .21);
	}
	if (special === 'thorn') b.duration = name === 'parry' ? .68 : cut.duration * .77;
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
	const chase = b.confirm && (h.move === 'launch' || technique(h.weapon ?? 'katana', h.move)?.effect === 'launch');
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
	b.confirm = null;
	b.chain = 0;
	b.input.keys.delete('jump');
};

// Resolve a single queued command at each cancel window. An intentional
// press always takes precedence over the hold-to-repeat light string.
const command = function(b: Fight, input: Controls, current: Technique | undefined) {
	const h = b.hero;
	const q = b.input.keys;
	const free = h.move === 'idle';
	const contact = b.confirm?.move === h.move && h.move !== 'dash';
	if (h.move === 'hurt' || h.move === 'burst') return;
	if (b.special) {
		// A successful stance returns to idle on the contact frame.
		if (b.special === 'thorn' && free) perform(b, 'riposte', h.face, 'thorn');
		return;
	}
	if (q.has('burst') && b.focus >= 100) {
		q.clear();
		b.input.attacks.length = 0;
		perform(b, 'burst', h.face);
		return;
	}
	// A committed technique can branch after its last swing. On a miss,
	// the vulnerable recovery is deliberate, even if dash is available.
	if (current) {
		const final = (current.hits - 1 + current.contact) / current.hits;
		if (h.progress < (contact ? final : .86)) return;
	}
	if (h.move === 'parry' && h.progress < .86) return;
	const dash = q.get('dash');
	if (dash && b.dashCooldown <= 0) {
		q.delete('dash');
		perform(b, 'dash', dash.x);
		return;
	}
	const attack = b.input.attacks[0];
	const next = attack && branch(b, attack);
	const available = next && b.focus >= next.cost;
	if (h.move === 'dash' && h.progress < (available ? .36 : .62)) return;
	const parry = q.get('parry');
	if (parry && (free || contact || h.progress > .56)) {
		q.delete('parry');
		perform(b, 'parry', parry.x);
		return;
	}
	const leap = q.get('jump');
	if (leap && (free || contact || h.progress > .7)) {
		jump(b, leap.y > 0);
		return;
	}
	if (!attack && !input.held.has('light')) return;
	const heavy = attack?.button === 'heavy';
	const airCancel = contact && heavy && h.move.startsWith('air');
	const delay = current ? .9 : contact ? (h.move.endsWith('3') ? .76 : .63) : .9;
	const cancel = available && (h.move === 'dash' || (contact && (current || h.progress >= .46)));
	if (!free && !cancel && !airCancel && h.progress < delay) return;
	if (attack) b.input.attacks.shift();
	const direction = attack?.x ?? (Math.abs(input.x) > .32 ? Math.sign(input.x) : 0);
	const y = attack?.y ?? input.y;
	if (attack && next && available) {
		const foe = next.route === 'dashY' && !attack.x ? target(b, 0) : undefined;
		const face = foe ? Math.sign(foe.x - h.x) || h.face : b.confirm?.face ?? h.face;
		execute(b, next, attack.roll ? attack.face : face);
	} else if (heavy && y > .52 && h.grounded && b.focus >= specialCost) {
		const art = b.options.art;
		b.focus -= specialCost;
		perform(b, opener[art], direction, art);
	} else if (b.riposte > 0 && !(heavy && y < -.5)) {
		perform(b, 'riposte', direction);
	} else if (heavy) {
		perform(b, !h.grounded ? 'slam' : direction && y >= -.5 ? 'thrust' : 'launch', direction);
	} else if (y > .52 && h.grounded) {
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
	if (interrupt === 'blocked') return;
	if (!b.special) confirm(b);
	if (interrupt !== 'stagger' || e.hp <= 0) return;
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

const flourish = function(b: Fight, move: Technique) {
	const hit = stroke(b.hero.progress, move);
	if (hit.phase < hit.contact || hit.phase > hit.contact + .29) return;
	if (b.pulse !== hit.index + 1) {
		b.struck.clear();
		b.pulse = hit.index + 1;
		if (hit.index) cue(b, b.hero, 'light');
	}
	for (const e of b.enemies) {
		if (e.hp > 0 && !b.struck.has(e)) techniqueHit(b, e, move, hit.index === move.hits - 1);
	}
};

const footwork = function(b: Fight, move: Technique, dt: number) {
	const h = b.hero;
	const travel = function(t: number) { return Math.min(1, t / .71); };
	const part = travel(h.progress + dt / b.duration) - travel(h.progress);
	const retreat = move.effect === 'retreat' && b.finalHit;
	h.vx = h.face * (retreat ? -735 : move.travel * part / dt);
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
	command(b, input, technique(h.weapon ?? 'katana', h.move));
	const move = technique(h.weapon ?? 'katana', h.move);
	const cut = basic(h, !!b.special, h.move);
	let gravity = 2440;
	if (move) {
		footwork(b, move, dt);
		if (move.route === 'airY') gravity = 512;
	} else if (h.move === 'idle') {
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
	if (move) flourish(b, move);
	else if (cut) swing(b, cut);
	if (h.move === 'slam' && h.grounded && h.progress < .74) h.progress = .74;
	if (h.progress >= .68 && b.special === 'gale' && h.move !== 'air2') {
		perform(b, h.move === 'launch' ? 'air1' : 'air2', h.face, b.special);
	} else if (h.progress >= .68 && b.special === 'thorn' && (h.move === 'riposte' || h.move === 'light2')) {
		perform(b, h.move === 'riposte' ? 'light2' : 'light3', h.face, b.special);
	} else if (h.progress >= 1) {
		b.special = null;
		delete h.technique;
		// End a dash at a predictable distance, even with a neutral stick.
		if (h.move === 'dash') {
			h.vx = input.x * 525;
			b.dashLink = b.time + .095;
		}
		h.move = 'idle';
		h.progress = 0;
	}
};
