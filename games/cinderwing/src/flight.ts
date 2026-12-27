import type { Cue } from './audio';
import { missionAt, modes, type Loadout } from './campaign';
import { craft, makeWaves, type Drone, type Spawn } from './waves';

export interface Point { x: number; y: number }
export interface Control extends Point { shield: boolean; target: Point | null }
export interface Enemy extends Point {
	kind: Drone | 'boss';
	hp: number;
	max: number;
	width: number;
	age: number;
	base: number;
	drift: number;
	flash: number;
	cooldown: number;
	attack: number;
	phase: number;
}
export interface Shot extends Point {
	vx: number;
	vy: number;
	damage: number;
	age: number;
	kind: 'slug' | 'missile' | 'guided' | 'plasma';
}
interface Beam extends Point {
	delay: number;
	vertical: boolean;
	source?: Enemy;
}
interface Pod extends Point { id: number; base: number }
export type Effect = Point & { kind: 'flash' | 'wreck' | 'spark' | 'catch' | 'save' | 'release' | 'hurt'; label?: string };
export interface Checkpoint { score: number; kills: number; rescued: number; caught: number; hits: number; best: number }
export interface Flight extends Checkpoint {
	level: number;
	loadout: Loadout;
	rush: boolean;
	time: number;
	duration: number;
	events: Spawn[];
	next: number;
	enemies: Enemy[];
	shots: Shot[];
	beams: Beam[];
	pods: Pod[];
	dropped: number;
	boss: Enemy | null;
	checkpoint: Checkpoint | null;
	continued: boolean;
	pilot: Point;
	roll: number;
	armor: number;
	maxArmor: number;
	immunity: number;
	gun: number;
	wingGun: number;
	cell: number;
	shield: boolean;
	exhausted: boolean;
	stored: number;
	reload: number;
	chain: number;
	best: number;
	chainTimer: number;
	state: 'flying' | 'clear' | 'down';
	lastHit?: 'collision' | 'plasma' | 'beam';
	effects: Effect[];
	sounds: Cue[];
}

export const launch = function (level: number, loadout: Loadout, rush = false, checkpoint: Checkpoint | null = null): Flight {
	const duration = rush ? 2.5 : missionAt(level).waves.length * 5 + 7;
	const armor = modes[loadout.mode].hp + (loadout.kit === 0 ? 2 : 0);
	return {
		level, loadout, rush, duration, time: checkpoint ? duration - 2 : 0,
		events: rush || checkpoint ? [] : makeWaves(level), next: 0, enemies: [], shots: [], beams: [], pods: [],
		boss: null, checkpoint, continued: !!checkpoint, dropped: 0,
		pilot: { x: 162, y: 270 }, roll: 0, armor, maxArmor: armor, immunity: 0,
		gun: 0, wingGun: 0, cell: 1, shield: false, exhausted: false, stored: 0, reload: 0,
		chain: 0, best: 0, chainTimer: 0, state: 'flying', effects: [], sounds: [],
		score: 0, kills: 0, rescued: 0, caught: 0, hits: 0, ...checkpoint,
	};
};

export const countCrew = function (mask: number) {
	return Number(!!(mask & 1)) + Number(!!(mask & 2)) + Number(!!(mask & 4));
};
export const grade = function (f: Flight) {
	const saved = countCrew(f.rescued);
	if (f.continued) return saved ? 'B' : 'C';
	if (saved === 3 && f.hits <= 2 && f.caught >= 12) return 'S';
	return saved >= 2 && f.hits <= 5 ? 'A' : saved > 0 ? 'B' : 'C';
};
export const multiplier = function (f: Flight) { return Math.min(5, 1 + Math.floor(f.chain / 5)); };
export const challenges = [
	{ name: 'Return fire', goal: 'Catch 50 shots', earned: (f: Flight) => f.caught >= 50 },
	{ name: 'Hot streak', goal: 'Chain 30 kills', earned: (f: Flight) => f.best >= 30 },
	{ name: 'Glass cannon', goal: 'Win with the Fan cannon', earned: (f: Flight) => f.loadout.gun === 1 },
	{ name: 'Night shift', goal: 'Bring all three aboard on Pilot or Ace', earned: (f: Flight) => f.loadout.mode > 0 && f.rescued === 7 },
	{ name: 'Lightning rod', goal: 'Take at most one hit', earned: (f: Flight) => f.hits <= 1 },
	{ name: 'Keeper', goal: 'Defeat Warden on Ace', earned: (f: Flight) => f.loadout.mode === 2 },
];

const addScore = function (f: Flight, n: number) { // Shut off repeatable points after a minute to prevent farming the boss summons.
	if (!f.boss || f.boss.age < 60 || f.boss.hp <= 0) f.score += Math.round(n * modes[f.loadout.mode].score); };
const clamp = function (n: number, low: number, high: number) { return Math.max(low, Math.min(n, high)); };
const distance = function (a: Point, b: Point) { return Math.hypot(a.x - b.x, a.y - b.y); };

const spawn = function (f: Flight, { kind, y, drift }: Spawn) {
	if (kind === 'pod') {
		f.pods.push({ x: 990, y, base: y, id: f.dropped++ });
		f.sounds.push('select');
		return;
	}
	if (kind === 'storm') {
		f.beams.push({ x: f.pilot.x, y: 0, vertical: true, delay: 1.35 });
		f.sounds.push('alarm');
		return;
	}
	const { width, hp } = craft[kind];
	f.enemies.push({
		kind, x: 960 + width / 2, y, width, hp, max: hp, age: 0, base: y, drift, flash: 0, cooldown: kind === 'rail' ? 0.85 : 1.13,
		attack: 0, phase: 0,
	});
};

const arrive = function (f: Flight) {
	const hp = [255, 310, 360, 415, 470, 610].at(f.level) ?? 255;
	f.boss = {
		kind: 'boss', x: 1120, y: 270, width: f.level === 5 ? 350 : 300, hp, max: hp,
		age: 0, base: 270, drift: 0, flash: 0, cooldown: 2.2, attack: 0, phase: 0,
	};
	f.checkpoint = { score: f.score, kills: f.kills, rescued: f.rescued, hits: f.hits, caught: f.caught, best: f.best };
	f.enemies.push(f.boss);
	f.sounds.push('alarm');
};

const fire = function (f: Flight, from: Point, count: number, width: number, speed: number, angle = Math.atan2(f.pilot.y - from.y, f.pilot.x - from.x)) {
	const v = speed * modes[f.loadout.mode].speed;
	for (let i = 0; i < count; i++) {
		const a = angle + (count > 1 ? width * (i / (count - 1) - 0.5) : 0);
		f.shots.push({ x: from.x, y: from.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, kind: 'plasma', damage: 1, age: 0 });
	}
	f.sounds.push('burst');
};

const barrage = function (f: Flight, e: Enemy) {
	const p = { x: e.x - e.width * 0.24, y: e.y };
	const n = e.attack++;
	const hard = e.phase > 0;
	const beams = function (...rows: number[]) {
		for (const y of rows) f.beams.push({ x: 960, y: clamp(y, 62, 483), delay: 1.12, vertical: false });
		f.sounds.push('alarm');
	};
	const ring = function (offset: number) {
		fire(f, p, hard ? 16 : 12, Math.PI * 1.25, 168, Math.PI + offset);
	};
	switch (f.level) {
		case 0: // Alternating aimed bursts and wide curtains.
			if (n % 4 === 3) ring(0);
			else fire(f, p, hard ? 7 : 5, 0.88, 187 + n % 3 * 18);
			e.cooldown = hard ? 1.18 : 1.58;
			break;
		case 1: // Mine layer, with pairs of crossing fans.
			if (n % 3 === 0) {
				for (const y of hard ? [105, 215, 325, 435] : [130, 270, 410]) spawn(f, { kind: 'mine', at: 0, y, drift: 0 });
			} else {
				fire(f, p, 6, 0.92, 228);
				fire(f, { ...p, y: p.y + 42 }, 4, 0.68, 159);
			}
			e.cooldown = hard ? 1.28 : 1.58;
			break;
		case 2:
			if (n % 3 === 0) {
				if (hard) beams(100, 270, 440);
				else beams(f.pilot.y);
			} else if (n % 3 === 1) ring(0);
			else fire(f, p, 7, 0.69, 248);
			e.cooldown = 1.28;
			break;
		case 3:
			if (n % 6 === 5) {
				for (const y of [140, 400]) spawn(f, { kind: 'blade', at: 0, y, drift: (270 - y) / 2 });
				e.cooldown = 1.45;
			} else {
				fire(f, p, hard ? 5 : 4, 0.65, 218, Math.PI + Math.sin(n * 1.35) * 0.33);
				e.cooldown = 0.51;
			}
			break;
		case 4:
			if (n % 4 === 0) {
				f.beams.push({ x: f.pilot.x, y: 0, vertical: true, delay: 1.18 });
				if (hard) beams(f.pilot.y);
				else f.sounds.push('alarm');
			} else if (n % 2) ring(Math.sin(n) * 0.28);
			else fire(f, p, 8, 0.9, 270);
			e.cooldown = hard ? 1.02 : 1.27;
			break;
		default:
			if (n % 5 === 0) {
				if (e.phase === 2) beams(75, 205, 335, 465);
				else beams(148, 395);
			} else if (n % 5 === 3) {
				if (hard) f.beams.push({ x: f.pilot.x, y: 0, vertical: true, delay: 1.15 });
				fire(f, p, 8, 1.2, 198);
			} else {
				ring(Math.sin(n * 0.91) * 0.4);
				if (e.phase === 2) fire(f, p, 3, 0.4, 270);
			}
			e.cooldown = 1.21 - e.phase * 0.16;
	}
};

const positionBoss = function (e: Enemy, level: number) {
	const a = e.age;
	const sin = Math.sin;
	let x = 775;
	let y = 270;
	switch (level) {
		case 0:
			x += sin(a * 1.5) * 32;
			y += sin(a * 0.86 + 0.7) * 126;
			break;
		case 1: // The Wyrm dives in a figure eight through the minefield.
			x += sin(a * 1.36) * 37 - 57;
			y += sin(a * 0.68) * 142;
			break;
		case 2: // The drill ship advances on its firing cycle.
			x -= Math.pow(Math.max(0, sin(a * 1.63)), 4) * 157;
			y += Math.tanh(3 * sin(a * 0.68)) * 104;
			break;
		case 3:
			x -= 55 + 64 * sin(a * 0.74);
			y += sin(a * 1.48 + 0.7) * 134;
			break;
		case 4: // Maw lunges farther as its armor breaks.
			x -= Math.pow(Math.max(0, sin(a * 1.32)), 3) * (e.phase ? 275 : 165);
			y += sin(a * 0.86 + 0.7) * 110 + sin(a * 2.1) * 26;
			break;
		default:
			x -= 25 + 29 * sin(a * 0.75) + 21 * e.phase;
			y += sin(a * 0.86 + 0.7) * 85 + sin(a * 1.7) * 13 * e.phase;
	}
	e.x = Math.max(x, 1120 - a * 235);
	e.y = y;
};

const moveEnemy = function (f: Flight, e: Enemy, dt: number) {
	e.age += dt;
	e.flash -= dt;
	e.cooldown -= dt;
	const a = e.age;
	if (e.kind === 'boss') {
		positionBoss(e, f.level);
		if (e.cooldown <= 0) barrage(f, e);
		return;
	}
	e.y = e.base + Math.sin(a * 2.2) * e.drift;
	if (e.kind === 'dart' || e.kind === 'blade') {
		const fast = e.kind === 'blade';
		e.x -= dt * (fast ? 355 : 208);
		if (fast) e.y = e.base + e.drift * a;
		if (e.cooldown <= 0 && e.x > f.pilot.x + 70) {
			fire(f, e, fast ? 2 : 1, 0.3, fast ? 205 : 164);
			e.cooldown = 6;
		}
	} else if (e.kind === 'mine') {
		e.x -= dt * 161;
		e.y += Math.sin(a * 4) * 9;
	} else {
		const rail = e.kind === 'rail';
		e.x -= dt * (a < 0.88 || a > (rail ? 2.56 : 4.92) ? 276 : 19);
		if (e.cooldown > 0 || e.x < 360) return;
		if (rail) {
			f.beams.push({ x: e.x, y: e.y, delay: 1.22, source: e, vertical: false });
			f.sounds.push('alarm');
			e.cooldown = 10;
		} else {
			const bomber = e.kind === 'bomber';
			fire(f, { x: e.x - 32, y: e.y }, bomber ? 7 : 5, bomber ? 1.48 : 0.8, bomber ? 207 : 171);
			e.cooldown = bomber ? 1.15 : 1.72;
		}
	}
};

const hurt = function (f: Flight, cause: NonNullable<Flight['lastHit']>) {
	if (f.immunity > 0 || f.state !== 'flying') return;
	f.lastHit = cause;
	f.hits++;
	f.armor--;
	f.immunity = 1.65;
	f.chain = 0;
	f.effects.push({ ...f.pilot, kind: 'hurt' });
	f.sounds.push('hurt');
	if (f.armor <= 0) {
		f.state = 'down';
		f.effects.push({ ...f.pilot, kind: 'wreck' });
	}
};

const destroy = function (f: Flight, e: Enemy) {
	const boss = e.kind === 'boss';
	f.kills++;
	f.chain++;
	f.chainTimer = 2.35;
	f.best = Math.max(f.chain, f.best);
	addScore(f, boss ? 5000 + f.armor * 300 : (e.max > 10 ? 350 : 100) * multiplier(f));
	f.sounds.push(boss ? 'bossDown' : 'kill');
	f.effects.push({ x: e.x, y: e.y, kind: 'wreck' });
	if (e.kind === 'mine') fire(f, e, 7, 1.9, 146, Math.PI);
	if (boss) {
		f.state = 'clear';
		f.beams = [];
	}
};

const hit = function (f: Flight, e: Enemy, shot: Shot) {
	if (e.x > 980) return false;
	const radius = e.width * (e.kind === 'boss' ? 0.415 : 0.48);
	if (Math.abs(shot.x - e.x) > radius || Math.abs(shot.y - e.y) > (e.kind === 'mine' ? radius : radius * 0.54)) return false;
	e.hp -= shot.damage;
	e.flash = 0.052;
	f.effects.push({ x: shot.x, y: shot.y, kind: shot.kind === 'missile' ? 'flash' : 'spark' });
	f.sounds.push('hit');
	if (e.hp <= 0) destroy(f, e);
	else if (e.kind === 'boss') {
		const phase = f.level === 5 ? Number(e.hp < e.max * 0.68) + Number(e.hp < e.max * 0.34) : Number(e.hp < e.max * 0.5);
		if (phase > e.phase) {
			e.phase = phase;
			f.sounds.push('alarm');
			f.effects.push({ x: e.x, y: e.y, kind: 'wreck', label: 'PHASE ' + (phase + 1) });
			e.cooldown = 0.72;
			e.attack = 0;
		}
	}
	return true;
};

const moveShot = function (f: Flight, shot: Shot, dt: number) {
	shot.age += dt;
	const missile = shot.kind === 'missile';
	if ((missile && shot.age > 0.115) || shot.kind === 'guided') {
		let nearest: Enemy | undefined;
		let best = Infinity;
		for (const e of f.enemies) {
			if (e.hp <= 0 || e.x > 980 || (!missile && e.x < shot.x)) continue;
			const d = distance(e, shot);
			if (d < best) {
				best = d;
				nearest = e;
			}
		}
		if (nearest) {
			const a = Math.atan2(nearest.y - shot.y, nearest.x - shot.x);
			const turn = Math.min(1, dt * (missile ? 24 : 9));
			shot.vx += (Math.cos(a) * 720 - shot.vx) * turn;
			shot.vy += (Math.sin(a) * 720 - shot.vy) * turn;
		}
	}
	shot.x += shot.vx * dt;
	shot.y += shot.vy * dt;
	if (shot.age > 6 || shot.x < -40 || shot.x > 1020 || shot.y < -60 || shot.y > 600) return false;
	if (shot.kind !== 'plasma') {
		return !f.enemies.some(e => e.hp > 0 && hit(f, e, shot));
	}
	const d = distance(shot, f.pilot);
	if (f.shield && d < 70) {
		f.stored++;
		f.caught++;
		f.chainTimer = 2.35;
		addScore(f, 50 * multiplier(f));
		f.sounds.push('catch');
		f.effects.push({ x: shot.x, y: shot.y, kind: 'catch' });
		return false;
	}
	if (d > 15) return true;
	hurt(f, 'plasma');
	return false;
};

export const wingAt = function (f: Flight) {
	return { x: f.pilot.x - 44, y: f.pilot.y + (f.pilot.y > 405 ? -39 : 39) + Math.sin(f.time * 5) * 6 };
};

const guns = function (f: Flight, dt: number) {
	f.gun -= dt;
	f.wingGun -= dt;
	if (f.shield) return;
	if (f.loadout.wing && f.wingGun <= 0) {
		f.shots.push({ ...wingAt(f), vx: 656, vy: 0, damage: 1, age: 0, kind: 'guided' });
		f.wingGun = 0.26;
	}
	if (f.gun > 0) return;
	const { gun } = f.loadout;
	const fan = gun === 1;
	const guided = gun === 2;
	for (const v of fan ? [-164, 0, 164] : [0]) {
		f.shots.push({
			x: f.pilot.x + 27, y: f.pilot.y + 3, vx: 845, vy: v, damage: fan ? 1 : guided ? 1.5 : 2,
			kind: guided ? 'guided' : 'slug', age: 0,
		});
	}
	f.sounds.push('gun');
	f.gun = fan ? 0.125 : 0.095;
};

export const salvoSize = function (f: Flight) {
	return f.stored * (f.loadout.kit === 2 ? 2 : 1);
};

const field = function (f: Flight, held: boolean, dt: number) {
	f.reload -= dt;
	if (!held) f.exhausted = false;
	if (held && !f.exhausted && (f.shield || f.cell >= 0.18)) {
		f.shield = true;
		f.cell = Math.max(0, f.cell - dt / 1.65);
		if (f.cell > 0) return;
		f.exhausted = true;
	}
	if (f.shield) {
		f.shield = false;
		f.reload = 0.34;
		if (f.stored) {
			const count = salvoSize(f);
			f.sounds.push('salvo');
			f.effects.push({ ...f.pilot, kind: 'release', label: count + (count === 1 ? ' MISSILE FIRED' : ' MISSILES FIRED') });
			for (let i = 0; i < count; i++) {
				const a = count === 1 ? 0 : (i / (count - 1) - 0.5) * 2.65;
				f.shots.push({ ...f.pilot, vx: 530 * Math.cos(a), vy: 530 * Math.sin(a), damage: 11, kind: 'missile', age: 0 });
			}
			f.stored = 0;
		}
	}
	if (f.reload <= 0) f.cell = Math.min(1, f.cell + dt * (f.loadout.kit === 1 ? 0.8 : 0.5));
};

const advancePilot = function (f: Flight, input: Control, dt: number) {
	const { pilot, loadout } = f;
	const speed = f.shield ? 317 : 387;
	const dx = input.target ? input.target.x - pilot.x : input.x * speed * dt;
	const dy = input.target ? input.target.y - pilot.y : input.y * speed * dt;
	const ratio = Math.min(1, speed * dt / (Math.hypot(dx, dy) || 1));
	pilot.x = clamp(pilot.x + dx * ratio, 52, 827);
	pilot.y = clamp(pilot.y + dy * ratio, 66, 484);
	f.roll += (dy * ratio / dt / speed - f.roll) * dt * 12;
	f.immunity -= dt;
	field(f, input.shield, dt);
	guns(f, dt);
	f.pods = f.pods.filter(function (p) {
		p.x -= 144 * dt;
		p.y = p.base + 22 * Math.sin(p.x / 96) + (950 - p.x) * 0.06;
		if (distance(p, pilot) > 56) return p.x > -35;
		f.rescued |= 1 << p.id;
		f.armor = Math.min(f.maxArmor, f.armor + 1);
		f.effects.push({ x: p.x, y: p.y, kind: 'save', label: missionAt(f.level).crew[p.id]?.split(' · ')[0] + ' aboard' });
		f.sounds.push('pickup');
		addScore(f, 1500);
		return false;
	});
	if (loadout.mode === 0 && f.immunity > 0) f.immunity += dt * 0.22;
};

export const step = function (f: Flight, control: Control, dt: number) {
	if (f.state !== 'flying') return;
	f.time += dt;
	f.chainTimer -= dt;
	if (f.chainTimer <= 0) f.chain = 0;
	let event = f.events[f.next];
	while (event && event.at <= f.time) {
		spawn(f, event);
		event = f.events[++f.next];
	}
	if (!f.boss && f.time >= f.duration) arrive(f);
	advancePilot(f, control, dt);
	for (const e of f.enemies) {
		moveEnemy(f, e, dt);
		if (Math.abs(e.x - f.pilot.x) < e.width * 0.37 + 6 && Math.abs(e.y - f.pilot.y) < e.width * 0.17 + 8) hurt(f, 'collision');
	}
	if (f.state !== 'flying') return;
	f.beams = f.beams.filter(function (b) {
		if (b.source && b.source.hp <= 0) return false;
		if (b.source) b.x = b.source.x - 34;
		if (b.delay > 0 && b.delay <= dt) f.sounds.push('laser');
		b.delay -= dt;
		if (b.delay <= 0 && (b.vertical ? Math.abs(f.pilot.x - b.x) < 23 : f.pilot.x <= b.x && Math.abs(f.pilot.y - b.y) < 21)) hurt(f, 'beam');
		return b.delay > -0.42;
	});
	// A destroyed mine can add a volley while these shots are being resolved.
	const active = f.shots;
	f.shots = [];
	for (const shot of active) {
		if (f.state !== 'flying') break;
		if (moveShot(f, shot, dt)) f.shots.push(shot);
	}
	f.enemies = f.enemies.filter(e => e.hp > 0 && e.x > -95);
};
