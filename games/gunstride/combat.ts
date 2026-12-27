import { draft, install, starter, stats, weapons, type Offer } from './loadout';
import { obstacles, type Weapon } from './types';
import type { Cue } from './audio';

export interface Point { x: number, z: number }
export type Kind = 'skimmer' | 'sentry' | 'ram' | 'spider' | 'warden' | 'monarch';
export interface Foe extends Point {
	id: number;
	kind: Kind;
	health: number;
	max: number;
	r: number;
	speed: number;
	yaw: number;
	attack: number;
	wind: number;
	dash: number;
	flash: number;
	aim: Point;
	pulse: number;
	shielded: boolean;
}
export interface Input {
	x: number;
	z: number;
	yaw: number;
	focus: boolean;
	boost: boolean;
}
export interface Round extends Point {
	y: number;
	age: number;
	from: Point;
	end: Point;
	duration: number;
	power: number;
	kind: 'salvo' | 'rocket' | 'plasma' | 'mortar';
	target?: Foe;
	side: number;
}
export interface Drop extends Point {
	kind: 'cell' | 'repair' | 'rush' | 'magnet';
	value: number;
	sucked: boolean;
}
export interface Effect {
	kind: 'shot' | 'shock' | 'blast' | 'spark' | 'heal' | 'hurt' | 'boost';
	at: Point;
	y: number;
	to?: Point;
	slot?: number;
	weapon?: Weapon;
	size: number;
}
export const distance = function (a: Point, b: Point) { return Math.hypot(a.x - b.x, a.z - b.z); };
export const facing = function (a: Point, b: Point) { return Math.atan2(b.x - a.x, a.z - b.z); };
export const offset = function (p: Point, yaw: number, d: number) {
	return {x: p.x + Math.sin(yaw) * d, z: p.z - Math.cos(yaw) * d};
};
export const height = function (enemy: Foe) {
	return enemy.kind === 'sentry' ? 2.8 : enemy.r * (enemy.kind === 'spider' ? .7 : 1.15);
};
export const boss = function (e: Foe) { return e.kind === 'monarch' || e.kind === 'warden'; };
const origin = {x: 0, z: 0};
export const duration = 180;
export const blade = function (p: Point, time: number, i: number) { return offset(p, time * 3.8 + i * Math.PI, 4.8); };

const confine = function (p: Point, r: number) {
	for (const rock of obstacles) {
		if (distance(rock, p) < rock.r + r) Object.assign(p, offset(rock, facing(rock, p), rock.r + r));
	}
	if (distance(origin, p) > 90 - r) Object.assign(p, offset(origin, facing(origin, p), 90 - r));
};

const enemies = {
	skimmer: {hp: 21, r: .87, speed: 3.6},
	sentry: {hp: 36, r: 1, speed: 4.3},
	ram: {hp: 72, r: 1.38, speed: 4.9},
	spider: {hp: 14, r: .63, speed: 6.2},
	warden: {hp: 1050, r: 2.75, speed: 4.3},
	monarch: {hp: 8300, r: 4.2, speed: 5.6},
};

interface Mission { aim: Foe | null, result: 'live' | 'lost' | 'won' }
export const newRun = function (hard = false, random = Math.random) {
	const mission: Mission = {aim: null, result: 'live'};
	return {
		...mission, player: {x: 0, z: 0}, velocity: {x: 0, z: 0}, rig: starter(), time: 0, hard, random,
		foes: Array<Foe>(), drops: Array<Drop>(), rounds: Array<Round>(), events: Array<Effect>(),
		sounds: Array<Cue>(), next: .8, wave: 0, bank: 0, serial: 0, kills: 0, level: 1, xp: 0, needed: 3,
		boost: 0, cooldown: 0, shield: 0, invulnerable: 0, hurt: 0, rush: 0, stride: 0, speed: 0,
		offers: Array<Offer>(), recovery: 0,
		notice: '', noticeTime: 0, cause: '', moving: false,
	};
};
export type Run = ReturnType<typeof newRun>;

const notify = function (s: Run, text: string) {
	s.notice = text;
	s.noticeTime = 2.1;
};
export const choose = function (s: Run, offer: Offer) {
	if (!s.offers.includes(offer)) return;
	const stage = s.rig.stage;
	install(s.rig, offer, s.level);
	s.offers = [];
	s.recovery = 3.8;
	s.invulnerable = Math.max(s.invulnerable, .85);
	notify(s, (stage < s.rig.stage ? 'Frame Mk ' + s.rig.stage + '  /  ' : '') + offer.name + ' online');
};
export const reroll = function (s: Run) {
	if (!s.offers.length || s.level === 3 || !s.rig.rerolls) return;
	s.rig.rerolls--;
	const old = s.offers.map(o => o.id).join();
	for (let n = 0; n < 6; n++) {
		s.offers = draft(s.rig, s.level, s.random);
		if (s.offers.map(o => o.id).join() !== old) break;
	}
};

const spawn = function (s: Run, kind: Kind, yaw: number, range: number) {
	const spec = enemies[kind];
	let at = offset(s.player, yaw, range);
	if (distance(at, origin) > 88) at = offset(s.player, facing(s.player, origin) + s.random() * 2 - 1, range);
	confine(at, spec.r);
	const large = kind === 'warden' || kind === 'monarch';
	const max = Math.ceil(spec.hp * (s.hard ? 1.33 : 1) * (large ? (kind === 'warden' && s.wave === 2 ? 2 : 1) : 1 + Math.min(s.time, duration) / 92));
	s.foes.push({...at, kind, id: ++s.serial, health: max, max, pulse: 3.7, shielded: false, r: spec.r, speed: spec.speed * (s.hard ? 1.13 : 1),
		attack: 1 + s.random() * 1.4, dash: 0, flash: 0, yaw: facing(at, s.player), aim: {...s.player}, wind: 0});
};
export const deploy = function (s: Run) {
	for (const yaw of [0, .38, -.6, .84, -.26]) spawn(s, 'skimmer', yaw, 13 + s.random() * 9);
};
const reinforce = function (s: Run, dt: number, yaw: number) {
	if (s.wave < 3 && s.time >= (s.wave + 1) * 60) {
		s.wave++;
		if (s.wave === 3) s.bank = s.kills * 10 + s.level * 100;
		spawn(s, s.wave === 3 ? 'monarch' : 'warden', yaw, 28);
		notify(s, s.wave === 3 ? 'Final contact  /  The Monarch' : 'Warden inbound');
		s.sounds.push('warning');
	}
	s.next -= dt;
	if (s.next > 0 || s.foes.length > 80) return;
	const pressure = Math.min(1, s.time / duration);
	s.next = (.88 - pressure * .52) * (s.hard ? .8 : 1);
	const angle = s.random() * Math.PI * 2;
	const pack = s.time > 12 && s.random() < .26 + pressure * .45;
	const roll = s.random();
	const kind = roll < .2 && s.time > 16 ? 'sentry' : roll < .42 && s.time > 32 ? 'ram' :
		roll < .68 && s.time > 22 ? 'spider' : 'skimmer';
	const count = pack && kind !== 'ram' ? (kind === 'spider' ? 5 : 3) : 1;
	for (let i = 0; i < count; i++) spawn(s, kind, angle + i * .12, 23 + s.random() * 10);
};

const hurt = function (s: Run, power: number, cause: string) {
	if (s.invulnerable > 0 || s.shield > 0 || s.boost > 0 || s.result !== 'live') return;
	s.rig.health = Math.max(0, s.rig.health - power * (s.hard ? 1.4 : 1));
	s.hurt = .4;
	s.invulnerable = .55;
	s.sounds.push('hurt');
	s.events.push({kind: 'hurt', at: {...s.player}, y: 1.4, size: 1.7});
	if (!s.rig.health) {
		s.cause = cause;
		s.result = 'lost';
		s.sounds.push('boom');
		s.events.push({kind: 'blast', at: {...s.player}, y: 1.3, size: 4});
	}
};

const hit = function (s: Run, e: Foe, power: number) {
	if (e.health <= 0 || s.result !== 'live') return;
	// A siege core sheds its plating at each third. A phase break
	// discharges a visible wave before another salvo can melt the next layer.
	if (e.shielded) return;
	const previous = e.health;
	e.health -= power;
	if (e.kind === 'monarch') {
		for (const gate of [2 / 3, 1 / 3]) {
			if (previous > e.max * gate && e.health <= e.max * gate) {
				e.health = e.max * gate;
				e.shielded = true;
				if (e.pulse > 1.65) {
					e.pulse = 1.65;
					s.sounds.push('warning');
				}
				break;
			}
		}
	}
	e.flash = .095;
	if (e.health > 0) {
		s.sounds.push('hit');
		s.events.push({kind: 'spark', at: {...e}, y: height(e), size: .65});
		return;
	}
	s.kills++;
	const big = boss(e);
	s.events.push({kind: 'blast', at: {...e}, y: height(e), size: e.r * (big ? 2.2 : 1.45)});
	s.sounds.push(big ? 'boom' : 'kill');
	if (e.kind === 'monarch') {
		s.result = 'won';
		return;
	}
	if (big) {
		notify(s, 'Warden down  /  Salvage recalled');
		for (const d of s.drops) d.sucked = true;
		s.rig.health = Math.min(stats(s.rig).armor, s.rig.health + 20);
	}
	s.drops.push({x: e.x, z: e.z, kind: 'cell', value: big ? 10 : e.kind === 'ram' ? 3 : 1, sucked: big});
	const roll = s.random();
	if (!big && roll < .055) s.drops.push({...offset(e, 1, 1), kind: roll < .014 ? 'magnet' : roll < .027 ? 'repair' : 'rush', value: 1, sucked: false});
};

const shock = function (s: Run, p: Point, size: number, power: number, shove: number) {
	s.events.push({kind: 'shock', at: {...p}, y: .4, size});
	for (const e of s.foes) {
		if (distance(e, p) > size + e.r) continue;
		hit(s, e, power);
		if (!boss(e) && shove) Object.assign(e, offset(e, facing(p, e), shove));
	}
};
const drive = function (s: Run, dt: number, input: Input, spec: ReturnType<typeof stats>) {
	const {player, velocity, rig} = s;
	const kite = rig.frame === 'kite';
	if (input.boost && s.cooldown <= 0) {
		s.boost = .26;
		s.cooldown = spec.cooldown;
		s.sounds.push('boost');
		s.events.push({kind: 'boost', at: {...player}, y: 1, size: 2});
		const yaw = Math.hypot(input.x, input.z) > .12 ? facing(origin, input) : input.yaw;
		Object.assign(velocity, offset(origin, yaw, kite ? 48 : 33));
		s.invulnerable = .52;
		if (rig.frame === 'lancer') s.rush = Math.max(2, s.rush);
		if (rig.frame === 'bastion') s.shield = 1.7;
	}
	const boosting = s.boost > 0;
	if (!boosting) {
		const ease = 1 - Math.exp(-dt * 13);
		velocity.x += (input.x * spec.speed - velocity.x) * ease;
		velocity.z += (input.z * spec.speed - velocity.z) * ease;
	}
	const start = {...player};
	player.x += velocity.x * dt;
	player.z += velocity.z * dt;
	confine(player, 1);
	const speed = dt > 0 ? distance(start, player) / dt : 0;
	s.speed = speed;
	s.moving = speed > spec.speed * .66;
	if (s.moving) {
		s.rig.health = Math.min(spec.armor, s.rig.health + rig.parts.nanites * dt);
		s.stride += speed * dt;
		if (s.stride >= 3.8 && !boosting) {
			s.sounds.push('step');
			s.stride = 0;
		}
	}
	if (!boosting) return;
	s.boost -= dt;
	if (kite) {
		for (const e of s.foes) {
			if (distance(player, e) < 3.6 + e.r) hit(s, e, 480 * spec.damage * dt);
		}
	}
	if (s.boost <= 0) {
		const heavy = rig.frame === 'bastion';
		shock(s, player, heavy ? 10 : 4, (heavy ? 115 : 20) * spec.damage, 3);
		velocity.x *= .25;
		velocity.z *= .25;
	}
};

const evadeRocks = function (e: Foe, yaw: number) {
	for (const rock of obstacles) {
		const d = distance(rock, e);
		if (d > rock.r + e.r + 2) continue;
		const toward = facing(e, rock);
		if (Math.cos(yaw - toward) > .1) return toward + Math.sign(Math.sin(yaw - toward) || 1) * 1.47;
	}
	return yaw;
};
const fight = function (s: Run, dt: number) {
	const {player} = s;
	for (const e of s.foes) {
		if (e.health <= 0) continue;
		const d = distance(e, player);
		const big = boss(e);
		if (big) {
			const before = e.pulse;
			e.pulse -= dt;
			if (before > 1.65 && e.pulse <= 1.65) s.sounds.push('warning');
			if (before >= 0 && e.pulse < 0) {
				s.sounds.push('pulse');
				e.shielded = e.kind === 'monarch';
			}
			if (e.pulse < 0 && Math.abs(d + e.pulse * 23) < 1.4) hurt(s, 36, 'Siege wave');
			if (e.pulse < -3.6) {
				e.shielded = false;
				e.pulse = e.kind === 'monarch' ? 3.3 : 5.2;
			}
		}
		const gunner = e.kind === 'sentry' || big;
		e.flash -= dt;
		e.attack -= dt;
		if (big && e.pulse < 0) {
			e.yaw = facing(e, player);
		} else if (e.dash > 0) {
			e.dash -= dt;
			Object.assign(e, offset(e, e.yaw, 27 * dt));
		} else if (e.wind > 0) {
			e.wind -= dt;
			if (e.wind <= 0) {
				if (gunner) {
					const count = e.kind === 'monarch' ? 7 : big ? 4 : 1;
					for (let i = 0; i < count; i++) {
						const end = i === 0 ? e.aim : offset(e.aim, i * 2 * Math.PI / (count - 1) + s.time, 6);
						s.rounds.push({x: e.x, z: e.z, y: height(e), age: 0, from: {x: e.x, z: e.z}, end,
							duration: big ? 1.25 : .91, power: big ? 24 : 10, kind: big ? 'mortar' : 'plasma', side: 0});
					}
					if (e.kind === 'monarch') {
						for (let i = 0; i < 3; i++) spawn(s, 'spider', e.yaw + i * 2, 15);
					}
					e.attack = e.kind === 'monarch' ? .65 : big ? 1.5 : 3;
				} else {
					e.dash = .67;
					e.attack = 3;
				}
			}
		} else {
			e.yaw = facing(e, player);
			if ((gunner || e.kind === 'ram') && e.attack <= 0 && d < (gunner ? 32 : 16)) {
				e.wind = big ? .77 : .56;
				e.aim = {...player};
				if (big || e.kind === 'ram') s.sounds.push('warning');
			} else if (d > (gunner ? 15 : 1)) {
				const direction = evadeRocks(e, e.yaw);
				Object.assign(e, offset(e, direction, e.speed * dt));
			} else if (gunner) {
				Object.assign(e, offset(e, e.yaw + 1.8, e.speed * dt * .66));
			}
		}
		for (const other of s.foes) {
			if (other.id >= e.id) break;
			const gap = e.r + other.r - distance(e, other);
			if (gap > 0 && !big) Object.assign(e, offset(e, facing(other, e), gap * .45));
		}
		confine(e, e.r);
		if (distance(e, player) <= e.r + 1.05) {
			hurt(s, e.dash > 0 ? 23 : big ? 28 : 10, e.dash > 0 ? 'Ram charge' : 'Hull collision');
			if (!big && e.dash <= 0) Object.assign(e, offset(e, facing(player, e), 1.3));
		}
	}
};
const shoot = function (s: Run, input: Input, dt: number, spec: ReturnType<typeof stats>) {
	const {player, rig} = s;
	const score = function (e: Foe) {
		const d = distance(player, e);
		return d + (input.focus ? 60 * (1 - Math.cos(facing(player, e) - input.yaw)) : 0);
	};
	// A volley can raise the Monarch's shield before the next mount fires.
	const vulnerable = function (e: Foe) { return e.health > 0 && !e.shielded; };
	const targets = s.foes.filter(vulnerable).sort((a, b) => score(a) - score(b));
	s.aim = targets[0] ?? null;
	const damage = spec.damage * (rig.frame === 'kite' && s.moving ? 2 : 1);
	for (const [slot, gun] of rig.guns.entries()) {
		gun.wait -= dt * spec.rate * (s.rush > 0 ? 1.8 : 1);
		if (gun.wait > 0) continue;
		const id = gun.id;
		const w = weapons[id];
		const power = damage * w.power * (1 + (gun.rank - 1) * .55) * (s.random() < rig.parts.crit * .15 ? 3 : 1);
		const near = targets.filter(e => vulnerable(e) && distance(player, e) <= w.range + e.r);
		const target = near[0];
		if (!target) continue;
		const yaw = facing(player, target);
		const beam = function (to: Point, y: number, at?: Point) {
			s.events.push({kind: 'shot', at: at ?? player, y, to, size: 1, slot: at ? -1 : slot, weapon: id});
		};
		if (id === 'drone') {
			let touched = false;
			for (let i = 0; i < 2; i++) {
				const pos = blade(player, s.time, i);
				for (const e of near) {
					if (distance(e, pos) > e.r + 1.65) continue;
					hit(s, e, power);
					touched = true;
				}
			}
			if (!touched) continue;
		} else if (id === 'nova') {
			shock(s, player, w.range, power, 5);
		} else if (id === 'salvo' || id === 'rocket') {
			const count = id === 'rocket' ? 1 : 3;
			for (let i = 0; i < count; i++) {
				const lock = near[i % near.length] ?? target;
				s.rounds.push({...player, from: {...player}, y: 2, end: {x: lock.x, z: lock.z},
					age: 0, power, kind: id, target: lock, side: id === 'rocket' ? 0 : (i - 1) * 5,
					duration: .21 + distance(player, lock) / (id === 'salvo' ? 39 : 59) + i * .07});
			}
			beam(player, 2);
		} else if (id === 'arc') {
			let last: Foe | undefined;
			const chained = new Set<Foe>();
			for (let i = 0; i < 4; i++) {
				const prev: Foe | undefined = last;
				const next: Foe | undefined = prev ? targets.find(e => !chained.has(e) && vulnerable(e) && distance(e, prev) < 11) : target;
				if (!next) break;
				chained.add(next);
				beam(next, height(next), last);
				hit(s, next, power);
				last = next;
			}
		} else if (id === 'rail' || id === 'scatter') {
			const rail = id === 'rail';
			for (const e of near) {
				const angle = facing(player, e) - yaw;
				if (Math.cos(angle) > (rail ? 0 : .79) && (!rail || Math.abs(Math.sin(angle) * distance(player, e)) < e.r + 1.1)) hit(s, e, power);
			}
			if (rail) beam(offset(player, yaw, w.range), height(target));
			else for (let i = -3; i <= 3; i++) beam(offset(player, yaw + i * .2, w.range), height(target));
		} else {
			beam(target, height(target));
			hit(s, target, power);
		}
		gun.wait = w.delay / (1 + (gun.rank - 1) * .09);
		s.sounds.push(id);
	}
};

export const radius = function (round: Round) {
	return round.kind === 'plasma' ? 2.6 : round.kind === 'mortar' ? 4.35 : round.kind === 'rocket' ? 6 : 2.45;
};
const ballistics = function (s: Run, dt: number) {
	for (const round of s.rounds) {
		round.age += dt;
		const {target, from, end, side, kind, power} = round;
		if (target && target.health > 0) {
			end.x = target.x;
			end.z = target.z;
		}
		const t = Math.min(1, round.age / round.duration);
		const curve = Math.sin(t * Math.PI);
		const yaw = facing(from, end);
		round.x = from.x + (end.x - from.x) * t + Math.cos(yaw) * curve * side;
		round.z = from.z + (end.z - from.z) * t + Math.sin(yaw) * curve * side;
		const lift = kind === 'mortar' ? 10 : kind === 'salvo' ? 5.5 + Math.abs(side) * .4 : 1.1;
		round.y = (kind === 'mortar' ? 4 : 2.2) * (1 - t) + (target ? height(target) : .35) * t + curve * lift;
		if (t < 1) continue;
		const size = radius(round);
		if (target) {
			for (const e of s.foes) if (distance(e, end) < size + e.r) hit(s, e, power);
		} else if (distance(s.player, end) < size) hurt(s, power, kind === 'plasma' ? 'Sentry bolt' : 'Mortar barrage');
		s.events.push({kind: 'blast', at: end, y: round.y, size: size * .65});
		s.sounds.push('boom');
	}
	s.rounds = s.rounds.filter(r => r.age < r.duration);
};
const collect = function (s: Run, dt: number) {
	for (const d of s.drops) {
		const dist = distance(s.player, d);
		if (dist > 9 + s.rig.parts.magnet * 6 && !d.sucked) continue;
		d.sucked = true;
		if (dist > 1.3) {
			Object.assign(d, offset(d, facing(d, s.player), Math.min(dist, dt * (dist * 2 + 23))));
			continue;
		}
		if (d.kind === 'cell') {
			s.xp += d.value * (1 + s.rig.parts.magnet * .2);
			s.sounds.push('pickup');
		} else {
			if (d.kind === 'repair') {
				s.rig.health = Math.min(stats(s.rig).armor, s.rig.health + 22);
				notify(s, 'Field repair  +22');
			} else if (d.kind === 'rush') {
				s.rush = 7;
				notify(s, 'Overdrive  /  Fire rate up');
			} else {
				for (const drop of s.drops) drop.sucked = true;
				notify(s, 'Magnet  /  Salvage recalled');
			}
			s.events.push({kind: 'heal', at: {...s.player}, y: 1.5, size: 2});
			s.sounds.push('heal');
		}
		d.value = 0;
	}
	s.drops = s.drops.filter(d => d.value);
	if (s.recovery <= 0 && s.xp >= s.needed && s.result === 'live') {
		s.xp -= s.needed;
		s.level++;
		s.needed = Math.round(2 + s.level ** 1.6);
		s.offers = draft(s.rig, s.level, s.random);
		s.sounds.push('rank');
	}
};

// Steps are capped by the host so a stalled frame cannot skip a charge or a reward.
export const step = function (s: Run, input: Input, dt: number) {
	if (dt <= 0 || s.offers.length || s.result !== 'live') return;
	s.time += dt;
	s.noticeTime -= dt;
	s.recovery -= dt;
	s.invulnerable -= dt;
	s.cooldown = Math.max(0, s.cooldown - dt);
	s.shield -= dt;
	s.hurt -= dt;
	s.rush -= dt;
	const spec = stats(s.rig);
	drive(s, dt, input, spec);
	reinforce(s, dt, input.yaw);
	fight(s, dt);
	if (s.result !== 'live') return;
	shoot(s, input, dt, spec);
	ballistics(s, dt);
	s.foes = s.foes.filter(e => e.health > 0);
	if (s.result === 'live') collect(s, dt);
};
