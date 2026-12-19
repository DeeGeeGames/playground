import { ageCommands, capture, commands } from './commands';
import type { Controls, Options } from './contract';
import { body, clamp, encounter, floor, makeEnemy, type Enemy } from './encounters';
import { cue, incoming, motion, projectile, stacks, stagger, strike, wound, type Fight } from './impact';
import { sword } from './sword';
import { deflect, finishCarry } from './technique-effects';
import { styles, techniques, type Technique } from './tactics';

export const createBattle = function(options: Options): Fight {
	return {
		options, hero: { ...body(175, floor, options.hp, options.maxHp), weapon: options.weapon ?? 'katana' }, ...encounter(options),
		shots: [], marks: [], warnings: [], events: [], camera: 0, time: 0, hitstop: 0,
		focus: options.focus, combo: 0, comboTime: 0, best: 0, kills: 0,
		parries: 0, dashCooldown: 0, result: 'active', input: commands(), struck: new Set(),
		confirm: null, validPrefix: false, finalHit: false, dashLink: 0,
		duration: 0, pulse: 0, coyote: 0, jumps: 0, drop: 0, riposte: 0,
		chain: 0, link: 0, respawn: 0, juggle: new Map(), skyfalls: 0, slipped: false, special: null,
	};
};

const aim = function(b: Fight, e: Enemy) {
	e.face = Math.sign(b.hero.x - e.x) || e.face;
	e.aim = Math.atan2(b.hero.y - e.y + (e.boss ? 36 : 5), b.hero.x - e.x);
};

const consider = function(b: Fight, e: Enemy, dt: number) {
	const style = styles[e.kind];
	const dx = b.hero.x - e.x;
	const dy = b.hero.y - e.y;
	const distance = Math.abs(dx);
	const flying = e.kind === 'wisp';
	const sequence = e.enraged && style.enraged ? style.enraged : style.sequence;
	e.technique = sequence[e.attackIndex % sequence.length] ?? 'draw';
	const t: Technique = techniques[e.technique];
	aim(b, e);
	const range = t.projectiles ? style.distance : Math.min(style.distance, t.reach + t.travel - 17);
	const linedUp = t.projectiles || (dy < 87 && dy > -t.height);
	e.wait -= dt;
	e.vx = distance > range * .84 || !linedUp ? e.face * style.speed : 0;
	if (flying) {
		const target = clamp(b.hero.y - 118, 282, 468) + Math.sin(b.time * 2.8) * 36;
		e.vy = clamp((target - e.y) * 4.3, -265, 265);
	} else if (e.grounded && dy < -125 && distance < 358 && !t.projectiles) {
		e.vy = dy < -230 ? -1240 : -1097;
	}
	if (distance > range || !linedUp || e.wait > 0 || (!flying && !e.grounded)) return;
	// Stagger simultaneous threats; avoid starting attacks outside view.
	const crowded = b.enemies.some(other => other !== e && other.move === 'windup' && other.progress < .38);
	if (crowded || e.x < b.camera || e.x > b.camera + 1280) return;
	e.move = 'windup';
	e.duration = t.warning * (e.enraged ? .86 : 1);
	e.progress = 0;
	e.vx = e.vy = 0;
	e.hit = false;
	e.attackIndex++;
	cue(b, e, 'warn');
};

// A shadow on the floor precedes each separate eruption or falling blade.
// The spacing is wide enough to thread between adjacent columns on foot.
const ritual = function(b: Fight, e: Enemy) {
	const center = b.hero.x;
	const mark = function(x: number, delay: number, vy: number, damage: number) {
		if (x > 18 && x < b.width - 18) b.marks.push({ x, delay, vy, damage, source: e });
	};
	switch (e.technique) {
		case 'stomp':
			if (e.enraged) {
				for (const sign of [-1, 1]) {
					for (let i = 1; i <= 3; i++) mark(e.x + i * sign * 151, .58 + .18 * i, -595, 10);
				}
			}
			break;
		case 'web':
			for (let n = -3; n <= 3; n++) mark(center + n * 168, .54 + Math.abs(n) * .14, 659, 9);
			break;
		case 'venom':
			if (e.enraged) mark(center, .79, 800, 10);
			break;
		case 'tail':
			for (let i = 0; i < 5; i++) mark(center + e.face * (i - 1) * 149, .6 + i * .16, -787, 12);
			break;
		case 'crown':
			for (let i = -5; i <= 5; i++) {
				const time = .61 + .105 * (5 - Math.abs(i));
				mark(center + i * 145, time, i % 2 && e.enraged ? -875 : 882, 13);
			}
			break;
		case 'flash':
			if (e.enraged) {
				mark(center, .77, 943, 11);
				mark(center + 197 * e.face, .97, 943, 11);
			}
	}
};

const resolveMarks = function(b: Fight, dt: number) {
	if (!b.marks.length) return;
	b.marks = b.marks.filter(m => {
		m.delay -= dt;
		if (m.source.hp <= 0) return false;
		if (m.delay > 0) {
			if (m.delay < .6) {
				const h = m.vy > 0 ? 357 : 104;
				b.warnings.push({ x: m.x, y: floor - h / 2, w: 60, h, progress: 1 - m.delay / .6 });
			}
			return true;
		}
		b.shots.push({
			x: m.x, y: m.vy > 0 ? 190 : floor - 10, vx: 0, vy: m.vy, radius: 16,
			damage: m.damage, source: m.source, friendly: false,
		});
		return false;
	});
};

const telegraph = function(b: Fight, e: Enemy, t: Technique) {
	if (e.progress < .57 && !t.travel) aim(b, e);
	const reach = t.reach + t.travel;
	const ranged = !reach;
	b.warnings.push({
		x: e.x + (t.allAround || ranged ? 0 : e.face * reach / 2),
		y: e.y - (ranged ? 54 : t.height / 2),
		w: ranged ? 94 : t.allAround ? reach * 2 : reach,
		h: ranged ? 98 : t.height,
		progress: e.progress,
	});
	if (e.progress < 1) return;
	e.move = 'attack';
	e.duration = t.active;
	e.progress = 0;
	if (e.boss) ritual(b, e);
	if (t.projectiles) {
		const count = t.projectiles + (e.enraged || e.elite ? 2 : 0);
		for (let i = 0; i < count; i++) {
			const angle = e.aim + (i - (count - 1) / 2) * (t.spread ?? .2);
			projectile(b, e, angle, t.speed ?? 420, t.damage);
		}
		cue(b, e, 'shoot');
	}
	if (t.shockwave) {
		projectile(b, e, 0, 462, t.damage, true);
		projectile(b, e, Math.PI, 462, t.damage, true);
	}
};

const attack = function(b: Fight, e: Enemy, t: Technique) {
	e.vx = e.face * t.travel / t.active;
	if (e.technique === 'fire' && !e.hit && e.progress > .55) {
		// The second breath sweeps back toward the player's new position.
		e.hit = true;
		aim(b, e);
		for (let n = -2; n <= 2; n++) projectile(b, e, e.aim + n * .24, 479, t.damage);
	}
	const dx = (b.hero.x - e.x) * e.face;
	const dy = e.y - b.hero.y;
	if (!e.hit && t.reach && dx >= (t.allAround ? -t.reach : -28) && dx <= t.reach && dy > -88 && dy < t.height) {
		e.hit = true;
		incoming(b, e, t.damage);
	}
	if (e.progress < 1 || e.move === 'hurt') return;
	e.move = 'recover';
	e.duration = t.recovery * (e.enraged ? .65 : 1);
	e.progress = 0;
	e.vx = 0;
};

const enemy = function(b: Fight, e: Enemy, dt: number) {
	if (e.hp <= 0) return;
	e.flash = Math.max(0, e.flash - dt);
	if (!e.awake && Math.abs(e.x - b.hero.x) > 625 && e.hp === e.maxHp) return;
	e.awake = true;
	if (e.burn > 0) {
		e.burn = Math.max(0, e.burn - dt);
		e.burnTick -= dt;
		if (e.burnTick <= 1e-6) {
			wound(b, e, 2 * stacks(b, 'ember'));
			e.burnTick += .25;
		}
		if (!e.hp) return;
	}
	if (e.boss && !e.enraged && e.hp <= e.maxHp / 2) {
		e.enraged = true;
		e.attackIndex = 0;
		cue(b, e, 'boss', 'Enraged');
	}
	const pace = e.frost > 0 && e.move !== 'hurt' ? 1 - .15 * stacks(b, 'frost') : 1;
	e.frost = Math.max(0, e.frost - dt);
	const elapsed = pace * dt;
	const t: Technique = techniques[e.technique];
	if (e.move !== 'idle') e.progress = Math.min(1, e.progress + elapsed / e.duration);
	if (e.move === 'idle') consider(b, e, elapsed);
	else if (e.move === 'windup') telegraph(b, e, t);
	else if (e.move === 'attack') attack(b, e, t);
	else {
		if (!e.wall) e.vx *= Math.exp(-5.3 * dt);
		if (e.progress >= 1) {
			e.move = 'idle';
			e.progress = 0;
		}
	}
	const flying = e.kind === 'wisp' && e.move !== 'hurt';
	const drop = flying || (e.move === 'idle' && e.y < b.hero.y - 88 && !t.projectiles);
	motion(b, e, elapsed, flying ? 0 : 2440, drop);
	if (e.wall) finishCarry(b, e);
	if (e.bounce && e.grounded) {
		e.bounce = false;
		e.grounded = false;
		e.vy = -575;
		stagger(e, .36);
	}
};

// Keep grounded foes in distinct silhouettes. Dashes, attacks and
// launched victims may cross freely, without dragging nearby enemies.
const separate = function(b: Fight) {
	for (const a of b.enemies) {
		if (!a.awake || !a.grounded || a.move !== 'idle') continue;
		for (const other of b.enemies) {
			if (a === other || !other.awake || !other.grounded || Math.abs(other.y - a.y) > 72) continue;
			const gap = other.x - a.x;
			const force = clamp(72 - Math.abs(gap), 0, 6);
			a.x = clamp(a.x - Math.sign(gap || a.face) * force * .5, 31, b.width - 31);
		}
	}
};

const missiles = function(b: Fight, dt: number) {
	if (!b.shots.length) return;
	const active = b.shots;
	// Parrying a missile can emit a new one. Keep new spawns separate
	// so the mirror blade joins on the next tick exactly once.
	b.shots = [];
	const remaining = active.filter(s => {
		s.x += s.vx * dt;
		s.y += s.vy * dt;
		if (s.x < 0 || s.x > b.width || s.y < -20 || s.y > floor + 14) return false;
		if (s.friendly) {
			const wave = s.volley;
			if (wave) {
				wave.remaining -= dt;
				if (wave.remaining <= 0) return false;
			}
			const e = b.enemies.find(a => a.hp > 0 && !wave?.pierced.has(a) && Math.abs(s.x - a.x) < (a.boss ? 54 : 33)
				&& s.y > a.y - (a.boss ? 165 : 103) && s.y < a.y + 6);
			if (!e) return true;
			if (wave) {
				wave.pierced.add(e);
				if (strike(b, e, s.damage, '', 'meter') === 'stagger') stagger(e, .21);
				return wave.pierced.size < 3;
			}
			wound(b, e, s.damage);
			if (!e.boss) stagger(e, .23);
			return false;
		}
		const h = b.hero;
		if (deflect(b, s)) return true;
		if (s.source && Math.abs(h.x - s.x) < s.radius + 18 && Math.abs(h.y - 49 - s.y) < s.radius + 44) {
			incoming(b, s.source, s.damage, s);
			return s.friendly;
		}
		return true;
	});
	b.shots.push(...remaining);
};

const dojo = function(b: Fight, dt: number) {
	b.respawn += dt;
	if (b.respawn < .79) return;
	b.respawn = 0;
	const roster = ['ronin', 'guard', 'archer', 'brute', 'hound', 'monk', 'wisp', 'reaper'] as const;
	const kind = roster[b.kills % roster.length] ?? 'ronin';
	const x = b.hero.x < 640 ? 994 : 286;
	b.enemies.push(makeEnemy(b.options, kind, x, floor, false, .4));
};

// Called at a fixed 120 Hz. Preserve input even on frozen contact frames,
// but never replay a button edge across successive simulation ticks.
export const step = function(b: Fight, input: Controls, dt: number) {
	if (b.result !== 'active') return;
	capture(b, input, dt);
	if (b.hitstop > 0) {
		b.hitstop = Math.max(0, b.hitstop - dt);
		return;
	}
	b.time += dt;
	b.comboTime = Math.max(0, b.comboTime - dt / (1.65 + .6 * stacks(b, 'chain')));
	if (!b.comboTime) {
		b.combo = 0;
		b.juggle.clear();
	}
	sword(b, input, dt);
	ageCommands(b.input, dt);
	b.warnings.length = 0;
	for (const e of b.enemies) enemy(b, e, dt);
	separate(b);
	resolveMarks(b, dt);
	missiles(b, dt);
	b.enemies = b.enemies.filter(e => e.hp > 0);
	if (b.hero.hp <= 0) b.result = 'dead';
	else if (!b.enemies.length) {
		if (b.options.mode === 'dojo') dojo(b, dt);
		else b.result = 'clear';
	}
	// Follow deliberate movement, without snapping to each short slash.
	const lookAhead = input.x * 129;
	const desired = clamp(b.hero.x + lookAhead - 640, 0, b.width - 1280);
	b.camera += (desired - b.camera) * (1 - Math.exp(-7.5 * dt));
};
