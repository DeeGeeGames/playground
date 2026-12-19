import { scene } from './encounters';
import type { Boss, Bullet, Combat, Enemy, Minion, Point, Strike } from './combat';

const dt = 1 / 60;
const stats: Record<Minion | Boss, [baseHp: number, radius: number]> = {
	bat: [19, 22], bee: [29, 23], ghost: [34, 25], flower: [48, 30], knight: [58, 33],
	toad: [1630, 76], moth: [2260, 70], boar: [2570, 79], snake: [3260, 75], sticky: [4910, 90],
};

const spawn = function (c: Combat, kind: Minion | Boss, y: number, boss = false) {
	const [base, r] = stats[kind];
	const factor = c.difficulty === 'story' ? 0.72 : c.difficulty === 'encore' ? 1.17 : 1;
	const hp = Math.round(base * factor * (boss ? 1 : 1 + c.episode * 0.12));
	const e: Enemy = {
		id: ++c.nextId, x: 960 + r, y, home: y, kind, r, hp, maxHp: hp, boss,
		vx: 0, vy: 0, age: 0, hit: 0, telegraph: 0, turn: 0,
		clock: boss ? 2.3 : kind === 'knight' ? 2.04 : kind === 'bat' ? Infinity : 1.43 - c.episode * 0.137,
	};
	c.enemies.push(e);
	if (boss) {
		c.boss = e;
		c.events.push({ kind: 'roar', x: e.x - r, y });
	}
};

const speed = function (c: Combat) {
	return c.difficulty === 'story' ? 0.74 : c.difficulty === 'encore' ? 1.23 : 1;
};

const fan = function (
	c: Combat, from: Point, kind: Bullet['kind'], count: number, gap: number, velocity: number,
	angle = Math.atan2(c.hero.y - from.y, c.hero.x - from.x),
) {
	const r = kind === 'bubble' ? 15 : kind === 'thorn' ? 7 : 10;
	const v = velocity * speed(c);
	for (let i = 0; i < count; i++) {
		const a = angle + (i - (count - 1) / 2) * gap;
		c.bullets.push({
			x: from.x, y: from.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
			kind, r, age: 0, friendly: false, hits: [], damage: 1,
		});
	}
};

// Stationary warnings mark the entire hit area. Only the length that has
// unfurled can hurt the player, including while the tongue retracts.
const line = function (c: Combat, kind: Strike['kind'], from: Point, end: Point, r: number) {
	const windup = (kind === 'tongue' ? 0.95 : 1.25) / speed(c);
	const duration = kind === 'tongue' ? 0.65 : kind === 'charge' ? 1.44 : 0.56;
	c.strikes.push({
		kind, x: from.x, y: from.y, endX: end.x, endY: end.y, r, duration, windup,
		age: 0, live: false, progress: 0,
	});
	c.events.push({ kind: 'warning', x: from.x, y: from.y });
	return windup + duration;
};

export const emitter = function (e: Enemy, at: Point = e) {
	return e.kind === 'sticky' ? { x: at.x - e.r * 0.46, y: at.y - e.r * 0.52 }
		: { x: at.x - e.r * 0.62, y: at.y + e.r * 0.16 };
};

const attack = function (c: Combat, e: Enemy) {
	const from = emitter(e);
	const turn = e.turn++;
	const angry = e.hp <= e.maxHp * 0.5;
	const extra = c.difficulty === 'encore' ? 2 : 0;
	const beat = (angry ? 0.83 : 1) / speed(c);
	switch (e.kind) {
		case 'bat': return Infinity;
		case 'bee':
			fan(c, from, 'thorn', 1 + extra, 0.28, 205);
			return Infinity;
		case 'flower':
			fan(c, from, 'seed', 3 + extra, 0.4, 133, Math.PI + (turn ? 0.18 : -0.18));
			return turn === 0 ? 1.74 : Infinity;
		case 'ghost':
			fan(c, from, 'orb', 2, 0.32, 153);
			return Infinity;
		case 'knight':
			c.events.push({ kind: 'warning', x: from.x, y: from.y });
			return Infinity;
		case 'toad': {
			// Bubbles bounce off the top and bottom. Short, pointed spits in
			// between give the player a chance to send a shot straight back.
			if (turn % 3 === 0) {
				fan(c, from, 'bubble', (angry ? 6 : 4) + extra, 0.43, 141, Math.PI);
				return 2.78 * beat;
			}
			fan(c, from, 'seed', angry ? 3 : 1, 0.37, 212);
			return (turn % 3 === 1 ? 1.1 : 2.22) * beat;
		}
		case 'moth': {
			// Two alternating spirals and a locked horizontal ray.
			if (turn % 9 === 8) {
				return line(c, 'beam', from, { x: -20, y: from.y }, angry ? 45 : 33) + 1;
			}
			const phase = turn % 9;
			fan(c, from, 'orb', 3 + extra, 0.84, 167, Math.PI - 0.61 + Math.min(phase, 7 - phase) * 0.37);
			if (angry && phase === 3) fan(c, from, 'thorn', 3, 0.43, 234);
			return (phase === 7 ? 1.5 : 0.38) * beat;
		}
		case 'boar': {
			if (turn % 3 === 2) {
				return line(c, 'charge', e, { x: 72, y: e.y }, e.r) + 0.72;
			}
			fan(c, from, 'thorn', (angry ? 7 : 5) + extra, 0.28, 189);
			return 1.72 * beat;
		}
		case 'snake': {
			if (turn % 4 === 1) {
				const x = c.hero.x;
				if (angry) {
					const flank = x + (x > 475 ? -215 : 215);
					line(c, 'beam', { x: flank, y: -10 }, { x: flank, y: 550 }, 31);
				}
				// Her body can weave between the shafts of light.
				line(c, 'beam', { x, y: -10 }, { x, y: 550 }, 42);
				return 1.21 * beat;
			}
			if (turn % 4 === 2) fan(c, from, 'bubble', 3 + extra, 0.77, 152, Math.PI);
			else fan(c, from, 'seed', (angry ? 5 : 3) + extra, 0.28, 222);
			return 1.64 * beat;
		}
		case 'sticky': {
			const phase = turn % 6;
			if (phase === 1 || phase === 4 || (angry && phase === 5)) {
				// Lock in the direction when the tell begins. The tongue always
				// extends past the target, so dodging along the line won't help.
				const a = Math.atan2(c.hero.y - from.y, c.hero.x - from.x);
				const length = Math.hypot(c.hero.x - from.x, c.hero.y - from.y) + 140;
				const end = { x: from.x + Math.cos(a) * length, y: from.y + Math.sin(a) * length };
				return line(c, 'tongue', from, end, 24) + (angry ? 0.38 : 0.83);
			}
			if (phase === 2) fan(c, from, 'bubble', 5 + extra, 0.5, 154, Math.PI);
			else fan(c, from, phase === 0 ? 'seed' : 'thorn', (angry ? 7 : 5) + extra, 0.29, 204);
			return (phase === 0 ? 1.15 : 1.75) * beat;
		}
	}
};

const moveBoss = function (c: Combat, e: Enemy) {
	const strike = c.strikes.find(function (s) { return s.kind !== 'beam' || e.kind === 'moth'; });
	if (strike) {
		if (strike.kind === 'charge' && strike.live) {
			e.x = strike.x + (strike.endX - strike.x) * strike.progress;
		}
		return;
	}
	const t = e.age;
	const amplitude = e.kind === 'snake' ? 143 : e.kind === 'sticky' ? 107 : 124;
	const rate = e.kind === 'moth' ? 1.57 : e.kind === 'toad' ? 0.91 : 1.15;
	const target = 768 + Math.sin(t * 1.43) * 47;
	e.x += (target - e.x) * dt * 2.5;
	// Boar lines up with the princess before an otherwise fixed-lane rush.
	if (e.kind === 'boar' && e.turn % 3 === 2) {
		e.y += (Math.max(115, Math.min(c.hero.y, 422)) - e.y) * dt * 4;
	} else {
		e.y += (270 + Math.sin(t * rate) * amplitude - e.y) * dt * 4.2;
	}
};

const moveMinion = function (e: Enemy) {
	const t = e.age;
	switch (e.kind) {
		case 'bat':
			e.x -= 222 * dt;
			e.y = e.home + Math.sin(t * 3.12) * 45;
			break;
		case 'flower':
			e.x -= (t < 1.45 ? 177 : t < 3.83 ? 24 : 310) * dt;
			e.y = e.home + Math.sin(t * 3) * 11;
			break;
		case 'knight':
			e.x -= (e.turn ? 592 : t < 1.2 ? 202 : -33) * dt;
			break;
		case 'bee':
			e.x -= (t < 1.43 ? 251 : t < 2.14 ? 28 : 287) * dt;
			e.y = e.home + Math.sin(t * 4.1) * 29;
			break;
		case 'ghost':
			e.x -= 155 * dt;
			e.y = 270 + Math.sin(1.37 * t) * 112 + (e.home - 270) * 0.55;
			break;
	}
};

export const moveFoes = function (c: Combat, boss: Boss) {
	const level = scene(c.episode);
	c.progress = Math.min(1, c.frame / level.frames);
	while (c.spawnIndex < level.enemies.length) {
		const entry = level.enemies[c.spawnIndex];
		if (!entry || entry.frame > c.frame) break;
		spawn(c, entry.kind, entry.y);
		c.spawnIndex++;
	}
	if (c.progress === 1 && !c.boss) spawn(c, boss, 270, true);
	for (const e of c.enemies) {
		if (e.hp <= 0) continue;
		e.age += dt;
		e.hit = Math.max(0, e.hit - dt);
		const { x, y } = e;
		if (e.boss) moveBoss(c, e);
		else moveMinion(e);
		e.vx = (e.x - x) / dt;
		e.vy = (e.y - y) / dt;
		e.clock -= dt;
		if (e.clock <= 0) e.clock = attack(c, e);
		e.telegraph = Math.max(0, 1 - e.clock / (e.kind === 'knight' ? 0.82 : 0.45));
	}
};
