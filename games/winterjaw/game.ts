import { createSpatialIndex } from 'ecspresso/plugins/spatial/spatial-index';
import { biteCost, dodgeCost, dodgeDuration, evadeWindow, landing, leapDuration, pounceCost, radius, reaches } from './combat';
import { abilities, echoes, packs, type Strike } from './lore';
import { level, maxBreath, maxLife, refuge, type Journey } from './progress';
import type { Cue } from './sound';
import { canListen, canRead, crossings, echoWindow, homecoming, objective, reached, type Song } from './song';
import { height, obstacles, randomStream } from './terrain';
import { angle, arch, breadth, caches, clamp, distance, edge, fenLevel, heading, hide, home, neck, offset, pillars, region, rim, source, stones, throat, waters, type Point } from './world';

type Species = 'hare' | 'boar' | 'deer';
type Kind = 'hero' | 'alpha' | 'guard' | 'sister' | 'elder' | 'pup' | 'stag' | Species;
type Motion = 'idle' | 'bite' | 'leap' | 'dodge' | 'howl' | 'feed' | 'dead';
export type Body = Point & {
	kind: Kind; yaw: number; speed: number; turn: number; hp: number; max: number; move: Motion; elapsed: number; duration: number;
	wound: number; stun: number; wait: number; windup: number; tell: number; strike: Strike; aim: Point; start: Point;
	sequence: number; hostile: boolean; follow: boolean; nest: Point; respawn: number;
};
export const idle = {
	dx: 0, dz: 0, sprint: false, bite: false, leap: false, dodge: false, howl: false, use: false, scent: false, lock: false,
};
export type Input = typeof idle;
type PointEffect = 'burst' | 'wave' | 'evade' | 'heal';
export type Event =
	| { type: 'sound'; cue: Cue }
	| { type: 'notice'; text: string }
	| { type: 'fx'; effect: 'slash'; at: Body; label: string }
	| { type: 'fx'; effect: PointEffect; at: Point; label: string }
	| { type: 'song' | 'cache' | 'claim' | 'memory' | 'vow' | 'ending' | 'trial' | 'fall' | 'level' | 'battle'; index: number };
const body = function(kind: Kind, point: Point, hp: number, yaw = Math.PI): Body {
	const { x, z } = point;
	return {
		kind, x, z, hp, max: hp, yaw, speed: 0, turn: 0, move: 'idle', elapsed: 0, duration: 1, wound: 0, stun: 0,
		wait: 0, windup: 0, tell: 1, strike: 'snap', aim: { x, z }, start: { x, z }, sequence: 0,
		hostile: false, follow: false, nest: { x, z }, respawn: 0,
	};
};
export const progress = function(a: Body) { return Math.min(1, a.elapsed / a.duration); };
const act = function(a: Body, move: Motion, duration: number) {
	a.move = move;
	a.elapsed = 0;
	a.duration = duration;
	a.speed = 0;
	a.start = { x: a.x, z: a.z };
};
const updateBody = function(a: Body, dt: number) {
	a.wait = Math.max(0, a.wait - dt);
	a.wound = Math.max(0, a.wound - dt);
	a.stun = Math.max(0, a.stun - dt);
	a.elapsed += dt;
	a.turn = 0;
	a.speed = 0;
	if (a.elapsed >= a.duration && a.move !== 'dead') a.move = 'idle';
};
// Each push can move the body into the next obstacle. Keep the full 3×3
// neighborhood of 10 m cells in terrain survey order throughout the move.
const cell = function(meters: number) { return Math.floor(meters / 10); };
const obstacleIndex = createSpatialIndex<number>(1);
obstacleIndex.rebuild(obstacles.map(({ x, z }, id) => ({ id, x: cell(x), y: cell(z) })));
const nearby: number[] = [];
const denWalls = [
	{ x: 0, z: 22, radius: 2.1 },
	...[-1, 1].flatMap(side => [
		{ x: 2.2 * side, z: 21.2, radius: 1.6 },
		{ x: 3.8 * side, z: 19.9, radius: 1.14 },
	]),
];
const cairnRadius = 1.12;
const place = function(a: Body, dest: Point) {
	const before = Math.abs(a.x);
	a.x = dest.x;
	a.z = dest.z;
	const cx = cell(a.x), cz = cell(a.z);
	obstacleIndex.queryRectInto(cx - 1, cz - 1, cx + 1, cz + 1, nearby);
	for (const id of nearby) {
		const o = obstacles[id];
		if (!o) continue;
		const r = o.radius + 0.46;
		if (Math.abs(a.x - o.x) >= r || Math.abs(a.z - o.z) >= r) continue;
		if (distance(a, o) < r) Object.assign(a, offset(o, heading(o, a), r));
	}
	// Keep the cairn and the den solid, including when a pounce lands on them.
	if (Math.abs(a.x) < 5 && a.z > 17 && a.z < 24) {
		for (const wall of denWalls) {
			if (distance(a, wall) < wall.radius) Object.assign(a, offset(wall, heading(wall, a), wall.radius));
		}
	}
	if (a.x > neck) {
		for (const pillar of pillars) {
			if (distance(a, pillar) < pillar.radius + .5) Object.assign(a, offset(pillar, heading(pillar, a), pillar.radius + .5));
		}
	}
	const cairn = closest(a, packs, cairnRadius);
	if (cairn) Object.assign(a, offset(cairn, heading(cairn, a), cairnRadius));
	// Slide along the cliff on either side of each passage, even during leaps.
	if (Math.abs(a.z) > throat && Math.abs(a.x) > rim && Math.abs(a.x) < neck) {
		if (before <= rim) a.x = Math.sign(a.x) * rim;
		else if (before >= neck) a.x = Math.sign(a.x) * neck;
	}
	const span = Math.abs(a.x) <= rim ? rim : Math.abs(a.x) >= neck ? breadth : throat;
	a.x = clamp(a.x, -edge, edge);
	a.z = clamp(a.z, -span, span);
	// Animals cannot flee through a blocked pass and strand a hunt on the other side.
	if (preyType(a.kind)) {
		if (Math.abs(a.nest.x) <= rim) a.x = clamp(a.x, -rim, rim);
		else if (Math.abs(a.x) < neck) a.x = Math.sign(a.nest.x) * neck;
	}
};
const walk = function(a: Body, yaw: number, speed: number, dt: number) {
	const turn = angle(yaw - a.yaw);
	a.turn = clamp(turn, -1, 1);
	a.yaw += turn * Math.min(1, dt * 15);
	a.speed = speed;
	place(a, offset(a, yaw, speed * dt));
};
export const closest = function<T extends Point>(from: Point, group: readonly T[], within = Infinity) {
	let found: T | undefined;
	for (const item of group) {
		const d = distance(from, item);
		if (d < within) {
			found = item;
			within = d;
		}
	}
	return found;
};
export const preyType = function(kind: Kind): kind is Species { return kind === 'hare' || kind === 'deer' || kind === 'boar'; };
const wildlife = function() {
	const rand = randomStream(792);
	const animals = [body('hare', { x: 1, z: 4 }, 12), body('deer', { x: -14, z: -3 }, 32)];
	const kinds = ['hare', 'deer', 'boar', 'deer', 'hare'] as const;
	for (let x = -160; x < 173; x += 36) {
		for (let z = -160; z < 165; z += 36) {
			const p = { x: x + rand() * 21 - 10, z: z + rand() * 21 - 10 };
			if (distance(p, home) < 20 || closest(p, packs, 20)) continue;
			const k = kinds[Math.floor(rand() * kinds.length)] ?? 'hare';
			const a = body(k, p, k === 'hare' ? 12 : k === 'deer' ? 35 : 61, rand() * 6.28);
			place(a, p);
			animals.push(a);
		}
	}
	for (const [x, z, kind] of [
		[-242, 21, 'deer'], [-276, 43, 'deer'], [-282, 45, 'deer'], [-304, -38, 'deer'],
		[-312, -41, 'deer'], [-320, 32, 'hare'], [-269, -52, 'boar'],
		[237, 37, 'hare'], [259, -38, 'boar'], [305, 54, 'deer'], [327, -22, 'hare'],
	] as const) {
		const a = body(kind, { x, z }, kind === 'hare' ? 12 : kind === 'deer' ? 35 : 61, rand() * 6.28);
		place(a, a.nest);
		animals.push(a);
	}
	return animals;
};
const family = [
	body('elder', { x: -3.5, z: 19 }, 1, 2.3), body('pup', { x: -2, z: 19 }, 1, 2.8),
	body('sister', { x: 3, z: 18 }, 1, -2.2),
];
const stagRoute = [arch, { x: -311, z: -13 }, { x: -295, z: 10 }, { x: -247, z: 2 }] as const;
export class Game {
	readonly s: Journey;
	readonly hero: Body;
	readonly wildlife = wildlife();
	readonly stag = body('stag', arch, 1, 1.27);
	stalking = 0;
	private bolt = 0;
	note = 0;
	echoTime = 0;
	skim = 0;
	readonly family = family.map(a => body(a.kind, a, 1, a.yaw));
	readonly events: Event[] = [];
	enemies: Body[] = [];
	locked: Body | undefined;
	site = -1;
	breath: number;
	pounce = 0;
	howl = 0;
	evade = 0;
	immune = 0;
	counter = 0;
	hitStop = 0;
	scent = false;
	fallen = false;
	celebration = 0;
	trial = false;
	streak = 0;
	unlocked: string[] = [];
	private exhausted = false;
	private combo = 0;
	private chain = 0;
	private struck = false;
	private attempted = false;
	private refill = 0;
	private wave = 0;
	private savedAt = -1;
	private foot = 0;
	private guardTimer = 0;
	private request = '';
	private buffer = 0;

	constructor(s: Journey) {
		this.s = s;
		this.savedAt = s.wins.at(-1) ?? -1;
		this.hero = body('hero', s, s.health);
		this.hero.max = maxLife(s);
		this.breath = maxBreath(s);
	}
	get mode() { return this.s.mode === 0 ? 0.63 : this.s.mode === 2 ? 1.42 : 1; }
	get companion() { return !this.trial && this.s.wins.length >= 2 && this.s.stores > 0; }
	get safe() { return !this.trial && this.site < 0 && !this.wildlife.some(a => a.kind === 'boar' && a.hp > 0 && a.hostile && distance(this.hero, a) < 14); }
	get target() {
		return this.locked ?? closest(this.hero, this.enemies.filter(a => a.hp > 0))
			?? closest(this.hero, this.wildlife.filter(a => a.hp > 0), 18);
	}
	private sound(cue: Cue) { this.events.push({ type: 'sound', cue }); }
	private notice(text: string) { this.events.push({ type: 'notice', text }); }
	private fx(effect: PointEffect, at: Point, label = '') {
		this.events.push({ type: 'fx', effect, at: { x: at.x, z: at.z }, label });
	}
	private heal(amount: number) {
		this.s.health = this.hero.hp = clamp(this.s.health + amount, 0, maxLife(this.s));
	}
	private award(amount: number) {
		const before = level(this.s);
		this.s.xp += amount;
		if (level(this.s) === before) return;
		this.sound('level');
		this.fx('burst', this.hero);
		this.events.push({ type: 'level', index: level(this.s) });
		this.heal(12);
		this.breath = maxBreath(this.s);
		const learned = abilities.filter(a => a.level > before && a.level <= level(this.s)).map(a => a.title);
		if (this.site >= 0) this.unlocked.push(...learned);
		this.notice('Level ' + level(this.s) + (learned.length ? '  ·  ' + learned.join(' & ') + ' learned' : '  ·  Trait point earned'));
	}
	get story() {
		if (this.s.hunts) return objective(this.s, undefined, this.stag, this.note);
		const meat = closest(this.hero, this.wildlife.filter(a => a.hp <= 0 && a.respawn > 14));
		const prey = meat ?? closest(this.hero, this.wildlife.filter(a => a.hp > 0 && Math.abs(a.x) <= rim));
		const next = objective(this.s, prey, this.stag, this.note);
		return meat ? { ...next, task: 'Share the meat' } : next;
	}
	get stone() { return stones.findIndex(p => distance(p, this.hero) < 5); }
	get flooded() { return this.hero.x > neck && height(this.hero.x, this.hero.z) < fenLevel; }
	get cut() {
		return crossings.find(c => distance(this.hero, { x: Math.sign(c.point.x) * rim, z: 0 }) < 17 && !reached(this.s, c.key));
	}
	private advance(beat: Song) {
		this.s.trail = beat;
		this.s.following = true;
		this.sound(beat === 'river' ? 'chorus' : 'answer');
		this.events.push({ type: 'song', index: 0 });
	}
	get cost() { return this.s.mode === 0 ? 0 : Math.max(0, 18 - 3 * this.s.wins.length); }
	get waterSupply() { return this.s.mode === 0 || this.s.trail === 'river' ? 100 : clamp(20 * (this.s.wins.length - 2), 0, 100); }
	get ready() { return homecoming(this.s); }
	get spring() { return this.s.trail === 'river' && distance(this.hero, source) < 4 || waters.some(w => distance(w, this.hero) < w.radius + 1.2); }
	get interaction() {
		if (this.trial || this.celebration > 0) return;
		const h = this.hero;
		if (this.ready && !this.s.ended && distance(home, h) < 6) return { action: 'Lead the pack' } as const;
		if (this.s.trail === 'summit' && this.s.thaw && distance(source, h) < 4) return { action: 'Answer Mother' } as const;
		if (canListen(this.s) && distance(home, h) < 6) return { action: 'Listen to Pip' } as const;
		if (canRead(this.s) && distance(h, hide) < 4) return { action: 'Inspect red fur' } as const;
		const cache = caches.findIndex((c, i) => !this.s.caches.includes(i) && distance(h, c) < 4);
		if (cache >= 0) return { action: 'Unearth cache', cache } as const;
		const meal = closest(h, this.wildlife.filter(a => a.hp <= 0 && a.respawn > 14), 3.2);
		if (meal) return { action: 'Feast & share', meal } as const;
		const memory = echoes.findIndex((e, i) => !this.s.memories.includes(i) && distance(e, h) < 4);
		if (memory >= 0) return { action: 'Remember', memory } as const;
		if (this.spring) return { action: 'Drink' } as const;
		const rest = this.s.stores < this.cost || this.s.hunger > 90 ? 'Rest' : this.cost ? 'Rest & eat · ' + this.cost + ' stores' : 'Rest & replenish';
		if (this.s.wins.some(i => {
			const p = packs[i];
			return p && distance(h, p) < 7;
		})) return { action: rest } as const;
		if (distance(home, h) < 5) return { action: rest } as const;
		return;
	}
	private interact() {
		const use = this.interaction;
		const s = this.s;
		if (!use) {
			this.notice('Follow a scent to food, water or a memory');
			return;
		}
		if (use.action === 'Lead the pack') {
			s.ended = true;
			this.sound('howl');
			this.events.push({ type: 'ending', index: 0 });
			return;
		}
		if (use.action === 'Answer Mother') {
			this.advance('river');
			s.thirst = 100;
			return;
		}
		if (use.action === 'Listen to Pip' || use.action === 'Inspect red fur') {
			this.advance(use.action === 'Listen to Pip' ? 'gorge' : 'fen');
			return;
		}
		if ('cache' in use) {
			s.caches.push(use.cache);
			this.breath = maxBreath(s);
			this.sound('heal');
			this.events.push({ type: 'cache', index: use.cache });
			return;
		}
		if ('memory' in use) {
			s.memories.push(use.memory);
			this.award(45);
			this.heal(3);
			this.sound('open');
			this.events.push({ type: 'memory', index: use.memory });
			return;
		}
		if (this.refill > 0) return;
		this.refill = 1;
		act(this.hero, 'feed', 0.95);
		if ('meal' in use) {
			const food = use.meal.kind === 'hare' ? 34 : use.meal.kind === 'deer' ? 58 : 78;
			use.meal.respawn = 14;
			s.hunts++;
			s.hunger = Math.min(100, s.hunger + food);
			s.stores = Math.min(100, s.stores + food * 0.78);
			this.heal(food * 0.6);
			this.sound('eat');
			this.award(food);
			this.notice('Meat shared  ·  Den stores ' + Math.ceil(s.stores) + '%');
			if (s.hunts === 1) this.events.push({ type: 'vow', index: 0 });
		} else if (use.action === 'Drink') {
			s.thirst = 100;
			s.drinks++;
			this.sound('drink');
			this.breath = maxBreath(s);
			this.notice('Thirst quenched  ·  Breath restored');
			if (!s.salt && region(this.hero) === 'beach') {
				s.salt = true;
				this.award(60);
				this.events.push({ type: 'vow', index: 1 });
			}
		} else {
			const fed = s.stores >= this.cost && s.hunger <= 90;
			if (fed) {
				s.stores -= this.cost;
				s.hunger = 100;
			}
			s.thirst = Math.max(s.thirst, this.waterSupply);
			this.heal(200);
			this.breath = maxBreath(s);
			this.sound('heal');
			this.notice(fed ? 'Fed and rested' : s.stores < this.cost ? 'Rested  ·  Hunt to stock the den' : 'Rested');
		}
		this.fx('heal', this.hero);
	}
	travel(index: number) {
		const p = refuge(this.s, index);
		if (!p || !this.safe || this.hero.hp <= 0) return false;
		act(this.hero, 'idle', 1);
		this.buffer = this.chain = 0;
		this.resetEchoes();
		this.stalking = 0;
		place(this.hero, index < 0 ? p : offset(p, Math.PI * 0.25, 2.6));
		this.s.x = this.hero.x;
		this.s.z = this.hero.z;
		this.hero.yaw = index < -1 ? Math.sign(p.x) * Math.PI / 2 : Math.PI;
		this.locked = undefined;
		this.sound('open');
		return true;
	}
	recover() {
		if (!this.fallen) return;
		const s = this.s;
		s.falls++;
		s.stores = Math.max(0, s.stores - 10);
		s.thirst = 75;
		s.hunger = 65;
		this.heal(300);
		this.breath = maxBreath(s);
		this.enemies = [];
		this.site = -1;
		this.fallen = false;
		this.locked = undefined;
		act(this.hero, 'idle', 1);
		for (const a of this.wildlife) {
			if (a.hostile && a.hp > 0) Object.assign(a, body(a.kind, a.nest, a.max));
		}
		this.travel(this.savedAt);
		this.hero.wound = 0;
		this.immune = 2;
	}
	beginTrial() {
		if (!this.s.ended || !this.safe) return false;
		this.resetEchoes();
		this.trial = true;
		this.streak = 0;
		this.nextDuel();
		this.heal(250);
		this.breath = maxBreath(this.s);
		this.howl = this.pounce = this.evade = 0;
		return true;
	}
	private nextDuel() {
		this.site = this.streak;
		const pack = packs[this.site];
		if (!pack) return;
		const hp = Math.round((440 + this.site * 60) * Math.sqrt(this.mode));
		const shade = body('alpha', offset(pack, 0, 1.6), hp, 0);
		shade.wait = 1.1;
		this.enemies = [shade];
		place(this.hero, offset(pack, 0, 10));
		this.hero.yaw = Math.PI;
		this.locked = shade;
		this.buffer = 0;
		act(this.hero, 'idle', 1);
		this.sound('growl');
		this.notice('Night watch  ·  ' + (this.streak + 1) + ' / 9  ·  ' + pack.alpha);
	}
	stopTrial() {
		if (!this.trial) return;
		this.trial = false;
		this.celebration = 0;
		this.fallen = false;
		this.site = -1;
		this.enemies = [];
		this.heal(250);
		this.travel(-1);
		this.hero.wound = 0;
		this.events.push({ type: 'trial', index: this.streak });
	}
	private territory(dt: number) {
		if (this.trial) {
			const p = packs[this.site];
			if (p && distance(this.hero, p) > 27) place(this.hero, offset(p, heading(p, this.hero), 27));
			return;
		}
		const s = this.s;
		const h = this.hero;
		const land = packs[this.site];
		if (land && (distance(h, land) > 32 || s.wins.includes(this.site))) {
			this.enemies = [];
			this.site = -1;
			this.locked = undefined;
			if (!s.wins.includes(packs.indexOf(land))) this.notice('Withdrew  ·  Defeated guards stay down');
		}
		if (this.site < 0) {
			this.site = packs.findIndex((p, i) => !s.wins.includes(i) && distance(p, h) < 20);
			if (this.site < 0) return;
			this.unlocked = [];
			this.events.push({ type: 'battle', index: this.site });
			this.wave = 0;
			this.locked = undefined;
		}
		this.wave -= dt;
		if (this.wave > 0 || this.enemies.some(a => a.hp > 0)) return;
		const p = packs[this.site];
		if (!p) return;
		const left = p.guards - (s.guards[this.site] ?? 0);
		const n = Math.min(left, this.site >= 7 && s.mode !== 0 ? 3 : 2);
		const count = Math.max(n, 1);
		const hp = this.s.mode === 0 ? (left ? 39 + this.site * 7 : 112 + this.site * 34)
			: left ? 43 + 12 * this.site : 124 + 58 * this.site + 5 * this.site ** 2;
		for (let j = 0; j < count; j++) {
			const at = offset(p, heading(p, h) + (j - (count - 1) / 2) * 1.5, n ? 6 : 2);
			const a = body(left ? 'guard' : 'alpha', at, Math.round(hp * (0.65 + this.mode * 0.35)), heading(at, h));
			if (distance(a, h) < 5) place(a, offset(h, heading(h, p), 7));
			a.wait = 1 + 0.5 * j;
			this.enemies.push(a);
		}
		this.sound('growl');
		this.notice(left ? p.clan + '  ·  ' + left + ' guards remain' : p.alpha + '  ·  ' + p.tactic);
	}
	private damage(a: Body, value: number, stun: number, byCompanion = false) {
		const minimum = byCompanion && a.kind === 'alpha' ? 1 : 0;
		if (a.hp <= minimum) return;
		const s = this.s;
		const critical = this.counter > 0 && !byCompanion;
		const amount = Math.round(value * (critical ? 2 : 1));
		if (critical) this.counter = 0;
		a.hp = Math.max(minimum, a.hp - amount);
		a.wound = 0.27;
		if (stun && a.move !== 'leap') {
			a.stun = stun;
			a.windup = 0;
			a.follow = false;
			a.wait = stun + 0.3;
		}
		this.sound('hit');
		this.events.push({ type: 'fx', effect: 'slash', at: a, label: (critical ? '✦ ' : '') + amount });
		if (!byCompanion) this.hitStop = 0.045;
		if (a.hp > 0) {
			if (a.kind === 'boar') a.hostile = true;
			return;
		}
		act(a, 'dead', 0.76);
		a.windup = 0;
		if (this.locked === a) this.locked = undefined;
		this.sound('kill');
		if (preyType(a.kind)) {
			a.respawn = 55;
			this.notice('Hunt successful  ·  Feast to feed the den');
			return;
		}
		if (level(s) >= 7) this.heal(8);
		this.wave = 2;
		if (a.kind === 'guard') {
			s.guards[this.site] = (s.guards[this.site] ?? 0) + 1;
			this.award(25);
			return;
		}
		this.celebration = 2.1;
		this.locked = undefined;
		this.buffer = 0;
		this.fx('burst', a);
		this.sound('claim');
		if (this.trial) {
			this.streak++;
			s.best = Math.max(s.best, this.streak);
			this.heal(24);
			return;
		}
		this.award(100 + 12 * this.site);
		s.wins.push(this.site);
		this.savedAt = this.site;
		s.stores = Math.min(100, s.stores + 2 + s.wins.length);
		if (s.following || s.tracked === this.site) {
			s.following = true;
			s.tracked = packs.findIndex((_, i) => !s.wins.includes(i));
		}
	}
	private hurt(a: Body) {
		const h = this.hero;
		const s = this.s;
		const dodging = h.move === 'dodge' && h.elapsed < evadeWindow;
		// A timely sidestep can clear the whole attack. Count the space the
		// wolf dodged out of, too, but never reward a dodge from safety.
		if (!reaches(a, h) && !(dodging && reaches(a, h.start))) return false;
		if (this.celebration > 0) return true;
		if (dodging) {
			if (!this.attempted) {
				this.attempted = true;
				s.dodges++;
				this.breath = Math.min(maxBreath(s), this.breath + 15);
				this.counter = level(s) >= 5 ? 2.2 : 0;
				this.fx('evade', h, this.counter ? 'Riposte' : 'Evaded');
				this.sound(this.counter ? 'chime' : 'select');
			}
			return true;
		}
		if (this.immune > 0 || h.hp <= 0) return true;
		if (a.strike === 'frost') this.breath *= 0.45;
		const amount = Math.round(this.mode * (a.kind === 'alpha' ? 17 + this.site * 3 : a.kind === 'guard' ? 9 + this.site * 1.5 : 12)
			* (a.strike === 'quake' ? 1.3 : a.strike === 'flurry' ? 0.7 : 1));
		s.health = h.hp = Math.max(0, s.health - amount);
		h.wound = 0.34;
		this.immune = 0.34;
		this.sound('hurt');
		this.events.push({ type: 'fx', effect: 'slash', at: h, label: '−' + amount });
		return true;
	}
	private opponent(a: Body, dt: number) {
		const h = this.hero;
		const d = distance(h, a);
		const pack = packs[this.site];
		const boss = a.kind === 'alpha';
		const swift = boss && a.hp < a.max / 2;
		const face = heading(a, h);
		if (a.stun > 0) return;
		if (a.move === 'leap') {
			const t = a.strike === 'quake' ? Math.min(1, progress(a) / landing) : progress(a);
			place(a, { x: a.start.x + (a.aim.x - a.start.x) * t, z: a.start.z + (a.aim.z - a.start.z) * t });
			if (a.follow) return;
			if (a.strike === 'rush') a.follow = this.hurt(a);
			else if (t === 1) {
				this.fx('wave', a);
				this.hurt(a);
				a.follow = true;
			}
			return;
		}
		if (a.windup > 0) {
			a.windup = Math.max(0, a.windup - dt);
			if (a.windup > 0) return;
			const jump = a.strike === 'rush' || a.strike === 'quake';
			act(a, jump ? 'leap' : a.strike === 'frost' ? 'howl' : 'bite', jump ? leapDuration : 0.34);
			a.wait = (boss ? swift ? 0.71 : 0.96 : 1.7) + a.duration;
			this.sound(jump ? 'leap' : a.strike === 'frost' ? 'frost' : 'bite');
			if (!jump) {
				if (a.strike === 'frost') this.fx('wave', a);
				this.hurt(a);
				if (a.strike === 'flurry' && !a.follow) {
					a.follow = true;
					a.yaw = face;
					a.windup = a.tell = 0.43;
					return;
				}
			}
			a.follow = false;
			return;
		}
		if (a.move !== 'idle') return;
		const moves = boss && pack ? pack.moves : a.kind === 'boar' || (this.site > 3 && a.sequence % 3 === 1) ? ['rush'] as const : ['snap'] as const;
		const strike = moves[a.sequence % moves.length] ?? 'snap';
		const jump = strike === 'rush' || strike === 'quake';
		if (a.wait <= 0 && d < (jump ? 10 : radius(strike) - 0.5) && (boss || this.guardTimer <= 0)) {
			a.strike = strike;
			a.sequence++;
			a.yaw = face;
			a.windup = a.tell = ((jump ? 0.88 : strike === 'frost' ? 1.08 : 0.69) - (swift ? 0.12 : 0)) / Math.sqrt(this.mode);
			a.aim = offset(a, face, strike === 'rush' ? d + 3 : d);
			a.follow = false;
			this.guardTimer = 0.58;
			this.sound('warn');
		} else if (d > 1.9) {
			// Reinforcements can spawn directly across the cairn from the wolf.
			// Take a tangent instead of pushing straight into the stone forever.
			let course = face;
			if (pack && distance(a, pack) < cairnRadius + 0.5) {
				const inward = heading(a, pack);
				const turn = angle(face - inward);
				if (Math.abs(turn) < Math.PI / 2) course = inward + (turn < 0 ? -1 : 1) * Math.PI / 2;
			}
			walk(a, course, boss ? 5.4 : 4.5, dt);
		} else a.yaw = face;
	}
	private resetEchoes() {
		this.note = this.echoTime = this.skim = 0;
	}
	private answer(stone: number): 'chapter' | undefined {
		if (stone !== this.note) {
			this.notice('Follow the gold light to stone ' + (this.note + 1));
			return;
		}
		if (!this.note) this.echoTime = echoWindow(this.s);
		this.breath = maxBreath(this.s);
		this.skim = 5;
		this.s.following = true;
		this.note++;
		if (this.note < stones.length) {
			this.sound('chime');
			this.notice('Answer ' + this.note + ' / 3  ·  Sprint across the water');
			return;
		}
		const seconds = Math.ceil((echoWindow(this.s) - this.echoTime) * 10) / 10;
		this.resetEchoes();
		if (!this.s.bestRun || seconds < this.s.bestRun) this.s.bestRun = seconds;
		if (this.s.trail === 'fen') {
			this.advance('summit');
			return 'chapter';
		}
		this.sound('answer');
		this.notice('Three answers  ·  ' + seconds + 's  ·  Best ' + this.s.bestRun + 's');
		return;
	}
	private followSong(dt: number) {
		if (this.note > 0) {
			this.skim = Math.max(0, this.skim - dt);
			this.echoTime -= dt;
			if (this.echoTime <= 0 || this.hero.x < rim) {
				this.resetEchoes();
				this.notice('Echo faded  ·  Howl at the first stone to retry');
			}
		}
		const stag = this.stag;
		if (this.s.trail !== 'gorge') return;
		updateBody(stag, dt);
		const d = distance(stag, this.hero);
		const dest = stagRoute[this.bolt] ?? arch;
		if (distance(stag, dest) > 1) {
			walk(stag, heading(stag, dest), 12, dt);
			this.stalking = 0;
			return;
		}
		if (d < 10 && (!this.scent || this.hero.move !== 'idle') && stag.wait <= 0) {
			this.bolt = (this.bolt + 1) % stagRoute.length;
			stag.wait = 2;
			this.notice('Spooked  ·  Hold Scent before you approach');
		}
		this.stalking = d < 7 && this.scent && this.hero.move === 'idle' ? this.stalking + dt : 0;
		if (this.stalking >= 2) {
			this.stalking = 0;
			this.advance('coast');
		}
	}
	private fauna(dt: number) {
		const h = this.hero;
		for (const a of this.wildlife) {
			const d = distance(a, h);
			if (a.hp <= 0) {
				a.elapsed += dt;
				a.respawn -= dt;
				if (a.respawn <= 0 && distance(h, a.nest) > 10) Object.assign(a, body(a.kind, a.nest, a.max));
				continue;
			}
			if (d > 50) continue;
			updateBody(a, dt);
			if (a.kind === 'boar' && a.hostile && d < 14) {
				this.opponent(a, dt);
				continue;
			}
			a.hostile = a.follow = false;
			a.windup = 0;
			if (a.stun > 0) continue;
			const fear = a.kind === 'boar' ? 0 : this.scent ? 2.4 : h.speed > 6 ? 9 : 5;
			if (d < fear || a.wait > 0) {
				if (a.wait === 0) a.wait = 1.7;
				walk(a, heading(h, a) + Math.sin(this.s.time * 2) * 0.36, a.kind === 'hare' ? 6.1 : 7, dt);
			} else if (distance(a, a.nest) > 4) walk(a, heading(a, a.nest), 1.5, dt);
			else if (Math.sin(this.s.time * 0.5 + a.nest.x) > 0.66) walk(a, a.yaw + 0.32 * dt, 0.62, dt);
		}
		for (const a of this.family) {
			updateBody(a, dt);
			if (a.kind === 'pup' && this.s.hunts && distance(home, h) < 9 && distance(h, a) > 1.95) {
				walk(a, heading(a, h), 3.6, dt);
				continue;
			}
			if (a.kind !== 'sister' || !this.companion) {
				if (a.kind === 'pup' && distance(home, h) >= 9 && distance(a, a.nest) > 0.8) walk(a, heading(a, a.nest), 2.9, dt);
				if (a.kind === 'sister') place(a, a.nest);
				a.yaw += angle(heading(a, h) - a.yaw) * dt;
				continue;
			}
			if (distance(a, h) > 18) place(a, offset(h, h.yaw + 2.4, 4));
			const foe = closest(a, this.enemies.filter(e => e.hp > 0), 13);
			const dest = foe ?? offset(h, h.yaw + 2.4, 2.9);
			if (foe && distance(a, foe) < 2.1) {
				if (a.wait <= 0) {
					a.yaw = heading(a, foe);
					this.damage(foe, 6 + this.s.wins.length, 0, true);
					act(a, 'bite', 0.45);
					a.wait = 2.8;
				}
			} else if (distance(a, dest) > 1.15) walk(a, heading(a, dest), clamp(distance(a, dest) * 2, 4, 11), dt);
		}
	}
	clearInput() {
		this.buffer = 0;
	}
	private player(input: Input, dt: number) {
		const h = this.hero;
		const speed = Math.min(1, Math.hypot(input.dx, input.dz));
		const yaw = speed > 0 ? Math.atan2(input.dx, input.dz) : h.yaw;
		const rank = level(this.s);
		this.scent = input.scent;
		if (this.locked && (this.locked.hp <= 0 || distance(h, this.locked) > 24)) this.locked = undefined;
		if (input.lock) {
			this.locked = this.locked ? undefined : this.target;
			this.sound(this.locked ? 'select' : 'back');
			this.notice(this.locked ? 'Tracking ' + (this.locked.kind === 'alpha' ? packs[this.site]?.alpha : this.locked.kind) : 'Free look');
		}
		if (input.leap || input.howl || input.dodge || input.use || input.bite) {
			const next = input.dodge ? 'dodge' : input.leap ? 'leap' : input.howl ? 'howl' : input.use ? 'use' : 'bite';
			if (next !== 'bite' || this.buffer <= 0 || this.request === 'bite') {
				this.request = next;
				this.buffer = next === 'use' ? 0.6 : 0.18;
			}
		}
		if (this.buffer > 0 && (h.move === 'idle' || (this.request === 'dodge' && h.move === 'bite'))) {
			const target = this.target;
			const req = this.request;
			this.buffer = 0;
			const cost = req === 'dodge' ? dodgeCost : req === 'leap' ? pounceCost : req === 'bite' ? biteCost : 0;
			if (req === 'use') this.interact();
			else if ((req === 'leap' && rank < 2) || (req === 'howl' && rank < 3)) this.notice(req === 'leap' ? 'Pounce unlocks at level 2' : 'Howl unlocks at level 3');
			else if (this.breath < cost) {
				if (req !== 'bite') this.notice('Out of breath');
			} else if (req === 'dodge' && this.evade <= 0) {
				h.yaw = speed ? yaw : target ? heading(target, h) : yaw;
				this.evade = 0.78;
				this.attempted = false;
				act(h, 'dodge', dodgeDuration);
				this.sound('dodge');
				this.breath -= cost;
			} else if (req === 'howl' && (this.howl <= 0 || this.stone >= 0)) {
				const stone = this.stone;
				// The chapter plays the last howl. Don't restart it on return.
				this.sound('howl');
				if (stone >= 0 && this.answer(stone) === 'chapter') return;
				if (stone < 0) this.howl = (rank >= 13 ? 9 : 18) * (reached(this.s, 'summit') ? .7 : 1);
				if (!this.trial && !this.s.thaw && this.spring && region(h) === 'mountain') {
					this.s.thaw = true;
					this.award(80);
					this.events.push({ type: 'vow', index: 2 });
				}
				act(h, 'howl', 0.84);
				if (stone < 0) this.heal(28 + this.s.heart * 3);
				this.fx('wave', h);
				for (const a of this.enemies) {
					if (a.hp <= 0 || distance(h, a) > 9) continue;
					a.stun = 1.7;
					a.windup = 0;
					a.wait = 2;
				}
			} else if (req === 'bite' || (req === 'leap' && this.pounce <= 0)) {
				const leap = req === 'leap';
				const reach = leap ? 8 : 3.8;
				const aim = target && distance(h, target) < reach + 1.5 ? target : undefined;
				h.yaw = aim ? heading(h, aim) : yaw;
				this.combo = leap || this.chain <= 0 ? 1 : this.combo % 3 + 1;
				this.chain = 0.89;
				h.sequence = this.combo;
				this.struck = false;
				if (leap) this.pounce = 4;
				act(h, leap ? 'leap' : 'bite', leap ? 0.5 : this.combo === 3 ? 0.55 : 0.35);
				h.aim = offset(h, h.yaw, aim ? clamp(distance(h, aim) - 1.3, 0, reach) : leap ? 7 : 0.9);
				this.sound(leap ? 'leap' : 'bite');
				this.breath -= cost;
			}
		}
		if (h.move === 'dodge') {
			place(h, offset(h, h.yaw, 15 * (1 - progress(h) * 0.7) * dt));
		} else if (h.move === 'bite' || h.move === 'leap') {
			const leap = h.move === 'leap';
			const t = Math.min(1, progress(h) / (leap ? landing : 0.44));
			place(h, { x: h.start.x + (h.aim.x - h.start.x) * t, z: h.start.z + (h.aim.z - h.start.z) * t });
			if (t >= 1 && !this.struck) {
				this.struck = true;
				const area = leap && rank >= 10;
				const sweep = this.combo === 3;
				const foes = (this.trial ? this.enemies : [...this.enemies, ...this.wildlife]).filter(a => a.hp > 0 &&
					distance(a, h) <= (area ? 4 : leap || sweep ? 3.3 : 2.85) && (area || Math.abs(angle(heading(h, a) - h.yaw)) < (sweep ? 2.5 : 1.36)));
				const first = closest(h, foes);
				for (const a of foes) {
					if (a !== first && !area && !sweep) continue;
					this.damage(a, (16 + this.s.fang * 4) * (leap ? 1.8 : sweep ? 1.55 : 1), leap ? 0.72 : 0);
				}
			}
		} else if (h.move === 'idle') {
			if (this.breath <= 1) this.exhausted = true;
			if (this.breath >= maxBreath(this.s) * 0.28) this.exhausted = false;
			const running = input.sprint && speed > 0 && !this.exhausted && !this.scent;
			if (speed) {
				const wading = this.flooded && !this.skim;
				walk(h, yaw, speed * (this.scent ? 3.1 : running ? 10.8 : 6.15) * (wading ? .54 : 1), dt);
				this.foot += h.speed * dt;
				if (this.foot >= (running ? 2.05 : 1.6)) {
					this.foot = 0;
					this.sound(running ? 'sprint' : 'step');
				}
			}
			if (running) this.breath = Math.max(0, this.breath - 11 * dt * (reached(this.s, 'coast') ? .7 : 1));
			else {
				const rate = (23 + this.s.wind * 3) * (this.s.thirst < 20 ? 0.5 : 1) * (this.s.stores > 0 ? 1 : 0.68);
				this.breath = Math.min(maxBreath(this.s), this.breath + rate * dt);
			}
		}
		if (Math.abs(h.x) > rim && !reached(this.s, h.x < 0 ? 'gorge' : 'fen')) h.x = Math.sign(h.x) * rim;
		if (distance(h, this.stag) < 1.55) {
			place(h, offset(this.stag, heading(this.stag, h), 1.55));
		}
		this.s.x = h.x;
		this.s.z = h.z;
	}
	step(input: Input, dt: number) {
		if (this.fallen) return;
		const h = this.hero;
		const s = this.s;
		if (this.celebration > 0) {
			this.celebration = Math.max(0, this.celebration - dt);
			s.time += dt;
			updateBody(h, dt);
			for (const a of [...this.enemies, ...this.family]) updateBody(a, dt);
			if (this.celebration < 1.7 && h.move !== 'howl') {
				act(h, 'howl', 1.75);
				const sister = this.family.find(a => a.kind === 'sister');
				if (this.companion && sister) act(sister, 'howl', 1.75);
				this.sound('howl');
			}
			if (!this.celebration) {
				if (!this.trial) this.events.push({ type: 'claim', index: this.site });
				else if (this.streak === packs.length) this.stopTrial();
				else this.nextDuel();
			}
			return;
		}
		if (h.move === 'dead') {
			h.elapsed += dt;
			if (progress(h) >= 1) {
				if (this.trial) { this.stopTrial(); return; }
				this.fallen = true;
				this.events.push({ type: 'fall', index: this.site });
			}
			return;
		}
		if (this.hitStop > 0) {
			this.hitStop -= dt;
			if (!input.dodge && !input.howl && !input.use && !input.leap && !input.lock) return;
		}
		s.time += dt;
		h.max = maxLife(s);
		h.hp = s.health;
		updateBody(h, dt);
		for (const k of ['pounce', 'howl', 'evade', 'immune', 'counter'] as const) this[k] = Math.max(0, this[k] - dt);
		this.guardTimer -= dt;
		this.refill -= dt;
		this.chain -= dt;
		this.buffer -= dt;
		this.player(input, dt);
		if (this.celebration > 0) return;
		if (!this.trial) this.followSong(dt);
		this.territory(dt);
		if (!this.trial) this.fauna(dt);
		for (const a of this.enemies) {
			updateBody(a, dt);
			if (a.hp <= 0) continue;
			this.opponent(a, dt);
			if (a.move === 'leap') continue;
			for (const other of [h, ...this.enemies]) {
				if (a === other || other.hp <= 0) continue;
				if (distance(a, other) < 1.45) place(a, offset(other, heading(other, a), 1.45));
			}
		}
		this.enemies = this.enemies.filter(a => a.hp > 0 || a.elapsed < 1.85);
		if (this.celebration > 0) return;
		const effort = this.trial ? 0 : (h.speed > 7 ? 1.65 : h.speed > 0 || this.site >= 0 ? 1 : 0.5) * dt * this.mode / (1 + s.wins.length * 0.105);
		s.hunger = Math.max(0, s.hunger - effort * 0.56);
		s.thirst = Math.max(0, s.thirst - effort * (s.salt ? 0.55 : 0.72));
		if (!this.trial) s.stores = clamp(s.stores + (s.wins.length * 0.055 - 0.27 * this.mode) * dt, 0, 100);
		if (!this.trial && (!s.hunger || !s.thirst)) this.heal(-dt * 3);
		else if (s.hunger > 65 && s.thirst > 55 && this.safe && h.wound <= 0 && h.hp > 0) this.heal(dt * (s.thaw ? 3 : 1.5));
		if (h.hp <= 0) {
			act(h, 'dead', 1.35);
			this.sound('hurt');
		}
	}
}
