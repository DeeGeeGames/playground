import { scene } from './encounters';
import { moveFoes } from './foes';

// World units are pixels in a 960 × 540 stage. Step once per 1/60s.
// Coordinates describe sprite centres; timers are in seconds.
export type Difficulty = 'story' | 'normal' | 'encore';

export const pairs = [
	[
		{ id: 'petal', name: 'Rose Fan', text: 'Cast two extra petals in a wide fan.' },
		{ id: 'ribbon', name: 'Silk Ribbon', text: 'A stronger bolt weaves through whole rows.' },
	],
	[
		{ id: 'ballet', name: 'Ballet Shoes', text: 'Twirl twice as often and reflect in a wider circle.' },
		{ id: 'nectar', name: 'Honey Charm', text: 'Draw in distant stars. Every burst mends a heart.' },
	],
	[
		{ id: 'fairy', name: 'Firefly', text: 'A little light follows you and fires seeking stars.' },
		{ id: 'comet', name: 'Comet Tail', text: 'Every fifth cast unleashes a piercing comet.' },
	],
	[
		{ id: 'dawn', name: 'Daybreak', text: 'Bursts deal double damage and charge faster.' },
		{ id: 'wish', name: 'Last Wish', text: 'Rise with full hearts once per episode.' },
	],
] as const;
export type Upgrade = (typeof pairs)[number][number]['id'];
export type Minion = 'bat' | 'bee' | 'ghost' | 'flower' | 'knight';
export type Boss = 'toad' | 'moth' | 'boar' | 'snake' | 'sticky';
export const bosses: readonly Boss[] = ['toad', 'moth', 'boar', 'snake', 'sticky'];
export interface Point { x: number; y: number }
interface Motion extends Point { vx: number; vy: number }
export interface Enemy extends Motion {
	id: number;
	kind: Minion | Boss;
	boss: boolean;
	hp: number;
	maxHp: number;
	r: number;
	age: number;
	hit: number;
	// In the last moments before firing, telegraph rises 0 → 1.
	telegraph: number;
	home: number;
	clock: number;
	turn: number;
}
export interface Bullet extends Motion {
	kind: 'bolt' | 'petal' | 'ribbon' | 'comet' | 'firefly' | 'mirror'
		| 'thorn' | 'orb' | 'seed' | 'bubble';
	friendly: boolean;
	r: number;
	age: number;
	damage: number;
	hits: number[];
}
export interface Pickup extends Motion {
	kind: 'star' | 'heart' | 'note';
	age: number;
}
export interface Strike extends Point {
	// Draw from (x,y) to (endX,endY) with diameter 2r. Warning until live.
	kind: 'tongue' | 'charge' | 'beam';
	endX: number;
	endY: number;
	r: number;
	live: boolean;
	// Warning fills 0 → 1, then active length extends 0 → 1 → 0.
	progress: number;
	age: number;
	windup: number;
	duration: number;
}
export interface CombatEvent extends Point {
	kind: 'cast' | 'dash' | 'reflect' | 'burst' | 'hurt' | 'heal' | 'hit' | 'pop' | 'star'
		| 'upgrade' | 'warning' | 'tongue' | 'roar' | 'win' | 'lose' | 'ready';
}
export interface Input {
	dx: number; dy: number;
	cast: boolean; twirl: boolean; burst: boolean;
}
export interface Hero extends Motion {
	hp: number;
	maxHp: number;
	safe: number;
	dash: number;
	cooldown: number;
	recharge: number;
	charge: number;
	mend: number;
	cast: number;
	casts: number;
	wishUsed: boolean;
}
export interface Bloom extends Point { age: number; radius: number; delay: number }
export interface Combat {
	bloom: Bloom | null;
	notes: number;
	duel: boolean;
	episode: number;
	difficulty: Difficulty;
	upgrades: readonly Upgrade[];
	status: 'playing' | 'won' | 'lost';
	time: number;
	progress: number;
	hero: Hero;
	fairy: Point | null;
	enemies: Enemy[];
	bullets: Bullet[];
	pickups: Pickup[];
	strikes: Strike[];
	events: CombatEvent[];
	score: number;
	kills: number;
	reflections: number;
	damage: number;
	bursts: number;
	boss: Enemy | null;
	chain: number;
	bestChain: number;
	chainTime: number;
	frame: number;
	spawnIndex: number;
	nextId: number;
	prevTwirl: boolean;
	prevBurst: boolean;
}

const dt = 1 / 60;
const clamp = function (n: number, low: number, high: number) { return Math.max(low, Math.min(n, high)); };
const distance = function (p: Point, q: Point) { return Math.hypot(p.x - q.x, p.y - q.y); };
const countdown = function (n: number) { return n - dt < 1e-8 ? 0 : n - dt; };

export const createCombat = function (episode: number, difficulty: Difficulty, upgrades: readonly Upgrade[] = []): Combat {
	return {
		episode, difficulty, upgrades, bloom: null, notes: 0, duel: false, status: 'playing', time: 0, frame: 0, progress: 0,
		hero: {
			x: 154, y: 270, vx: 0, vy: 0, hp: 5, maxHp: 5, safe: 0, dash: 0, cooldown: 0,
			recharge: upgrades.includes('ballet') ? 0.625 : 1.25,
			charge: 0, mend: 0, cast: 0, casts: 0, wishUsed: false,
		},
		fairy: upgrades.includes('fairy') ? { x: 94, y: 239 } : null,
		enemies: [], bullets: [], pickups: [], strikes: [], events: [],
		score: 0, kills: 0, reflections: 0, damage: 0, bursts: 0, boss: null,
		chain: 0, bestChain: 0, chainTime: 0,
		spawnIndex: 0, nextId: 0, prevTwirl: false, prevBurst: false,
	};
};

export const createDuel = function (episode: number, difficulty: Difficulty, upgrades: readonly Upgrade[] = []) {
	const c = createCombat(episode, difficulty, upgrades);
	const level = scene(episode);
	c.duel = true;
	c.spawnIndex = level.enemies.length;
	c.frame = level.frames - 1;
	c.progress = 1;
	return c;
};

// Each missing heart costs 12% of full bolt power. At one heart the
// princess still has enough punch to rescue herself with a good reflection.
export const power = function (c: Combat) { return 1 - 0.12 * (c.hero.maxHp - c.hero.hp); };
export const goal = function (episode: number) { return [12200, 14800, 14300, 19200, 22900][episode] ?? 12200; };
export const medals = function (c: Combat) {
	if (c.status !== 'won') return 0;
	if (c.score < goal(c.episode)) return 1;
	return c.damage <= 2 ? 3 : 2;
};

const emit = function (c: Combat, kind: CombatEvent['kind'], point: Point) {
	c.events.push({ kind, x: point.x, y: point.y });
};
const replenish = function (c: Combat, amount: number) {
	const h = c.hero;
	if (h.charge === 100) return;
	h.charge = Math.min(100, h.charge + amount * (c.upgrades.includes('dawn') ? 1.5 : 1));
	if (h.charge === 100) emit(c, 'ready', h);
};
const heal = function (c: Combat) {
	if (c.hero.hp >= c.hero.maxHp) return;
	c.hero.hp++;
	emit(c, 'heal', c.hero);
};
const reflect = function (c: Combat, p: Point) {
	c.reflections++;
	emit(c, 'reflect', p);
	replenish(c, 11);
	if (++c.hero.mend >= 3) {
		c.hero.mend = 0;
		heal(c);
	}
};
const hurt = function (c: Combat) {
	const h = c.hero;
	if (h.safe > 0 || h.dash > 0 || c.status !== 'playing') return;
	emit(c, 'hurt', h);
	h.safe = c.difficulty === 'story' ? 2.25 : 1.42;
	h.hp--;
	c.damage++;
	c.chain = 0;
	c.chainTime = 0;
	if (h.hp > 0) return;
	if (!h.wishUsed && c.upgrades.includes('wish')) {
		h.wishUsed = true;
		h.hp = h.maxHp;
		emit(c, 'heal', h);
		return;
	}
	c.status = 'lost';
	emit(c, 'lose', h);
};

const drop = function (c: Combat, e: Enemy, kind: Pickup['kind']) {
	c.pickups.push({ x: e.x, y: e.y, vx: -155, vy: -36, age: 0, kind });
};
const hit = function (c: Combat, e: Enemy, amount: number, source: Point) {
	if (e.hp <= 0 || c.status !== 'playing') return;
	const hp = e.hp;
	e.hp = Math.max(0, hp - amount);
	e.hit = 0.085;
	if (e.hp > 0) {
		emit(c, 'hit', source);
		if (e.boss) {
			// Damage thresholds keep a long boss fight supplied with stars
			// without rewarding the player for indefinitely stalling the fight.
			const step = Math.ceil(20 * e.hp / e.maxHp);
			if (step < Math.ceil(20 * hp / e.maxHp)) {
				drop(c, e, step % 5 === 0 && c.hero.hp < c.hero.maxHp ? 'heart' : 'star');
			}
			if (hp > e.maxHp / 2 && e.hp <= e.maxHp / 2) emit(c, 'roar', e);
		}
		return;
	}
	emit(c, 'pop', e);
	c.kills++;
	c.chain++;
	c.bestChain = Math.max(c.chain, c.bestChain);
	c.chainTime = 3.2;
	if (e.boss) {
		c.score += 2000 + 200 * c.hero.hp;
		c.status = 'won';
		emit(c, 'win', e);
		return;
	}
	c.score += (e.kind === 'bat' ? 75 : 130) + Math.min(10, c.chain - 1) * 9;
	drop(c, e, c.kills % 10 === 0 && c.hero.hp < c.hero.maxHp ? 'heart' : 'star');
};

const targetable = function (e: Enemy) { return e.hp > 0 && e.x <= 960; };
const aim = function (c: Combat, from: Point, guided: boolean) {
	let best = Infinity;
	let angle = 0;
	for (const e of c.enemies) {
		if (!targetable(e)) continue;
		const dx = e.x - from.x;
		const dy = e.y - from.y;
		if (!guided && (dx < -12 || Math.abs(dy) > 22 + e.r + 0.069 * dx)) continue;
		const value = distance(e, from) + Math.abs(dy) * (guided ? 0 : 2);
		if (value >= best) continue;
		best = value;
		const lead = clamp(dx / 830, 0, 0.36);
		const a = Math.atan2(dy + e.vy * lead, dx + Math.max(-215, e.vx) * lead);
		angle = guided ? a : clamp(a, -0.43, 0.43);
	}
	return angle;
};
const cast = function (c: Combat) {
	const h = c.hero;
	const tip = { x: h.x + 39, y: h.y - 8 };
	emit(c, 'cast', tip);
	h.casts++;
	h.cast = 8 / 60;
	const direction = aim(c, tip, false);
	const bolt = function (kind: Bullet['kind'], angle: number, damage: number, r: number, origin = tip) {
		const v = kind === 'firefly' ? 601 : 830;
		c.bullets.push({
			kind, x: origin.x, y: origin.y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
			age: 0, friendly: true, r, damage: damage * power(c), hits: [],
		});
	};
	if (c.upgrades.includes('ribbon')) bolt('ribbon', direction, 13, 10);
	else bolt('bolt', direction, 10, 8);
	if (c.upgrades.includes('petal')) {
		bolt('petal', direction - 0.27, 4, 6);
		bolt('petal', direction + 0.27, 4, 6);
	}
	if (c.upgrades.includes('comet') && h.casts % 5 === 0) bolt('comet', direction, 32, 19);
	if (c.fairy && h.casts % 2 === 0) bolt('firefly', aim(c, c.fairy, true), 11, 7, c.fairy);
};
const burst = function (c: Combat) {
	const h = c.hero;
	emit(c, 'burst', h);
	h.charge = 0;
	h.safe = Math.max(h.safe, 0.95);
	c.bursts++;
	if (c.upgrades.includes('nectar')) heal(c);
	c.bullets = c.bullets.filter(function (b) { return b.friendly; });
	for (const e of c.enemies) {
		if (targetable(e)) hit(c, e, c.upgrades.includes('dawn') ? 360 : 180, e);
	}
};
const moveHero = function (c: Combat, input: Input) {
	const h = c.hero;
	const norm = Math.max(1, Math.hypot(input.dx, input.dy));
	const dx = input.dx / norm;
	const dy = input.dy / norm;
	h.safe = countdown(h.safe);
	h.dash = countdown(h.dash);
	h.cast = countdown(h.cast);
	h.cooldown = countdown(h.cooldown);
	if (input.twirl && !c.prevTwirl && h.cooldown === 0) {
		h.cooldown = h.recharge;
		h.dash = 0.25;
		h.safe = Math.max(h.safe, 0.37);
		h.vx = 682 * dx;
		h.vy = 682 * dy;
		emit(c, 'dash', h);
	}
	if (h.dash > 0) {
		h.vx *= 0.966;
		h.vy *= 0.966;
	} else {
		h.vx += (dx * 318 - h.vx) * 0.42;
		h.vy += (dy * 318 - h.vy) * 0.42;
	}
	h.x = clamp(h.x + h.vx * dt, 48, 902);
	h.y = clamp(h.y + h.vy * dt, 80, 486);
	if (c.fairy) {
		c.fairy.x += (Math.max(26, h.x - 52) - c.fairy.x) * 0.13;
		c.fairy.y += (h.y - 31 + Math.sin(c.time * 4.8) * 13 - c.fairy.y) * 0.13;
	}
	if (input.cast && h.cast === 0) cast(c);
	if (input.burst && !c.prevBurst && h.charge >= 100) burst(c);
	c.prevBurst = input.burst;
	c.prevTwirl = input.twirl;
};

const moveBullet = function (c: Combat, b: Bullet) {
	const h = c.hero;
	b.age += dt;
	if (b.kind === 'firefly' || b.kind === 'mirror') {
		const a = aim(c, b, true);
		const velocity = b.kind === 'mirror' ? 775 : 601;
		b.vx += (velocity * Math.cos(a) - b.vx) * 0.16;
		b.vy += (velocity * Math.sin(a) - b.vy) * 0.16;
	}
	b.x += b.vx * dt;
	b.y += b.vy * dt;
	if (b.kind === 'bubble' && b.age < 6) {
		if (b.y < 49) b.vy = Math.abs(b.vy);
		if (b.y > 514) b.vy = -Math.abs(b.vy);
	}
	if (b.age > 8 || b.x < -40 || b.x > 1000 || b.y < -40 || b.y > 580) return false;
	if (b.friendly) {
		for (const e of c.enemies) {
			if (!targetable(e) || b.hits.includes(e.id) || distance(b, e) > b.r + e.r) continue;
			hit(c, e, b.damage, b);
			if (b.kind !== 'ribbon' && b.kind !== 'comet') return false;
			b.hits.push(e.id);
		}
		return true;
	}
	const d = distance(b, h);
	if (h.dash > 0 && d <= b.r + (c.upgrades.includes('ballet') ? 82 : 58)) {
		reflect(c, b);
		b.kind = 'mirror';
		b.friendly = true;
		b.damage = 43;
		b.age = 0;
		const angle = aim(c, b, true);
		b.vx = 775 * Math.cos(angle);
		b.vy = 775 * Math.sin(angle);
		return true;
	}
	if (d > b.r + 13) return true;
	hurt(c);
	return false;
};

const moveStrike = function (c: Combat, s: Strike) {
	s.age += dt;
	if (s.age < s.windup) {
		s.progress = s.age / s.windup;
		return true;
	}
	if (!s.live && s.kind === 'tongue') emit(c, 'tongue', s);
	s.live = true;
	const t = (s.age - s.windup) / s.duration;
	if (t >= 1) return false;
	if (s.kind === 'charge') {
		s.progress = Math.sin(Math.PI * t);
		return true; // The boar's own hitbox carries the blow.
	}
	s.progress = Math.min(1, t * 4, (1 - t) * 4);
	const dx = s.endX - s.x;
	const dy = s.endY - s.y;
	const h = c.hero;
	const u = clamp(((h.x - s.x) * dx + (h.y - s.y) * dy) / (dx * dx + dy * dy), 0, s.progress);
	const d = Math.hypot(h.x - s.x - u * dx, h.y - s.y - u * dy);
	if (s.kind === 'tongue' && h.dash > 0 && d <= s.r + 48 && c.boss) {
		reflect(c, h);
		hit(c, c.boss, 270, c.boss);
		return false;
	}
	if (d <= s.r + 13) hurt(c);
	return true;
};

const movePickup = function (c: Combat, p: Pickup) {
	p.age += dt;
	const h = c.hero;
	const d = distance(h, p);
	if (d < 34) {
		if (p.kind === 'note') {
			c.notes++;
			c.score += 500;
			replenish(c, 20);
			emit(c, 'upgrade', p);
			return false;
		}
		if (p.kind === 'heart') heal(c);
		else emit(c, 'star', p);
		replenish(c, p.kind === 'heart' ? 14 : 9);
		c.score += 32;
		return false;
	}
	const radius = p.kind === 'note' ? 57 : c.upgrades.includes('nectar') ? 345 : p.kind === 'heart' ? 199 : 128;
	if (d < radius) {
		p.vx += ((h.x - p.x) * 540 / d - p.vx) * 0.25;
		p.vy += ((h.y - p.y) * 540 / d - p.vy) * 0.25;
	} else {
		p.vx += (-155 - p.vx) * 0.12;
		p.vy = Math.sin(p.age * 4.5) * 28;
	}
	p.x += p.vx * dt;
	p.y += p.vy * dt;
	return p.x > -24 && p.age < 9;
};

// Pip leaves three blue notes off the main path. The forest also marks
// the princess's position before thorn flowers root there for two seconds.
const notes = [[136, 423, 162], [419, 115, 390], [120, 425, 123], [427, 117, 395], [125, 424, 135]];
const forest = function (c: Combat) {
	if (!c.duel) {
		const index = (c.frame - 720) / ((23 + c.episode * 2) * 60);
		const y = notes[c.episode]?.[index];
		if (y !== undefined) c.pickups.push({ x: 985, y, vx: -155, vy: 0, age: 0, kind: 'note' });
	}
	if (c.difficulty === 'story') return;
	const start = c.duel ? 6 : 22;
	const period = c.difficulty === 'encore' ? 8 : 13 - c.episode;
	if (c.time >= start - dt && (Math.round(c.time * 60) - start * 60) % (period * 60) === 0) {
		c.bloom = {
			x: c.hero.x, y: c.hero.y, radius: 53, age: 0,
			delay: c.difficulty === 'encore' ? 1.15 : 1.55,
		};
		emit(c, 'warning', c.hero);
	}
	const bloom = c.bloom;
	if (!bloom) return;
	bloom.age += dt;
	if (bloom.age > bloom.delay + 2.25) c.bloom = null;
	else if (bloom.age >= bloom.delay && distance(bloom, c.hero) < bloom.radius + 13) hurt(c);
};

export const tick = function (c: Combat, input: Input) {
	c.events.length = 0;
	if (c.status !== 'playing') return;
	c.frame++;
	c.time += dt;
	c.chainTime = countdown(c.chainTime);
	if (c.chainTime === 0) c.chain = 0;
	moveHero(c, input);
	if (c.status === 'playing') forest(c);
	moveFoes(c, bosses[c.episode] ?? 'toad');
	c.bullets = c.bullets.filter(function (b) { return c.status !== 'playing' || moveBullet(c, b); });
	c.strikes = c.strikes.filter(function (s) { return c.status !== 'playing' || moveStrike(c, s); });
	c.enemies = c.enemies.filter(function (e) {
		if (e.hp <= 0 || e.x < -e.r) return false;
		if (distance(c.hero, e) <= e.r + 13) hurt(c);
		return true;
	});
	resolveFrame(c);
};

const resolveFrame = function (c: Combat) {
	if (c.status === 'won') {
		c.strikes = [];
		c.bullets = [];
		c.pickups = [];
		c.enemies = [];
		c.bloom = null;
	}
	if (c.status === 'playing') c.pickups = c.pickups.filter(function (p) { return movePickup(c, p); });
};
