import { damage, faces, frame, location, person, skill, weapons, type Run, type Weapon } from './frontier';
import type { Cue } from './audio';

export type Point = { x: number; y: number };
export type Ship = Point & {
	hull: number; angle: number; turn: number; speed: number; size: number;
	hp: number; max: number; cap: number; shields: number[];
	recoil: number; side: number; flash: number; burn: number;
};
export type Shot = {
	from: Point; hostile: boolean; type: Weapon['type'] | 'pod'; hit: number;
	mult: number; age: number; time: number; index: number; side: number; impact?: Point & { height: number };
};
export type Blast = Point & {
	age: number; kind: 'hull' | 'shield' | 'brace' | 'wreck';
	size: number; height: number; seed: number;
};
export type Power = [number, number, number];
export type Battle = {
	run: Run; player: Ship; enemy: Ship; time: number; threat: number;
	power: Power; chosen: number; reload: number[]; charging: number; duration: number;
	brace: number; braceWait: number; volley: number; countdown: number; pod: boolean;
	shots: Shot[]; blasts: Blast[]; shake: number; note: string; until: number;
	status: 'live' | 'won' | 'lost' | 'defense'; ending: number;
	cue: (name: Cue, seconds?: number) => void;
};
export const clamp = function (n: number, lo: number, hi: number) { return Math.min(hi, Math.max(lo, n)); };
const wrap = function (a: number) { return Math.atan2(Math.sin(a), Math.cos(a)); };
export const distance = function (a: Point, b: Point) { return Math.hypot(a.x - b.x, a.y - b.y); };
export const bearing = function (a: Ship, b: Point) { return wrap(Math.atan2(b.y - a.y, b.x - a.x) - a.angle); };
export const face = function (a: Ship, b: Point) { return (4 + Math.round(bearing(a, b) * 2 / Math.PI)) % 4; };
export const local = function (s: Ship, x: number, y: number) {
	const sin = Math.sin(s.angle) * s.size;
	const cos = Math.cos(s.angle) * s.size;
	return { x: s.x + x * cos - y * sin, y: s.y + y * cos + x * sin };
};
const ship = function (hull: number, max: number, cap: number, hostile: boolean): Ship {
	return {
		x: hostile ? 233 : -233, y: hostile ? -100 : 100, size: .74 + hull * .045,
		angle: hostile ? 3.95 : .86, speed: 0, turn: 0, hull, hp: max, max, cap,
		shields: [cap, cap, cap, cap], recoil: 0, side: -1, flash: 0, burn: 0,
	};
};
const balanced = function (r: Run): Power { return [r.gear.includes(1) ? 3 : 2, 2, 2]; };
export const battle = function (run: Run, cue: Battle['cue'], threat: number = location(run.port).threat): Battle {
	const h = frame(run);
	const player = ship(run.hull, h.hp, h.shield + (run.gear.includes(0) ? 16 : 0), false);
	player.hp = run.hp;
	const enemy = ship(threat - 1, [164, 265, 405, 670][threat - 1] ?? 124, 16 + threat * 10, true);
	return {
		run, player, enemy, cue, threat, time: 0, power: balanced(run), chosen: run.fitted[0] ?? 0,
		reload: weapons.map(() => 0), charging: 0, duration: 0, brace: 0, braceWait: 0,
		volley: 0, countdown: 8, pod: false, shots: [], blasts: [], shake: 0, note: '', until: 0, status: 'live', ending: 0,
	};
};
export const current = function (b: Battle) { return weapons[b.chosen] ?? weapons[0]; };
export const weaponReady = function (b: Battle) {
	const w = current(b);
	const rel = Math.abs(bearing(b.player, b.enemy));
	if (distance(b.player, b.enemy) > w.range) return 'Close to ' + w.range + ' m';
	if (w.arc === 'Side' && Math.abs(rel - Math.PI / 2) > .69) return 'Turn side-on';
	if (w.arc === 'Bow' && rel > .42) return 'Face target';
	return '';
};
export const boardable = function (b: Battle) {
	return b.enemy.hp > 0 && b.enemy.hp <= b.enemy.max * .4 && distance(b.player, b.enemy) <= 440;
};
const note = function (b: Battle, msg: string, cue: Cue) { b.note = msg; b.until = b.time + 2.4; b.cue(cue); };
export const power = function (b: Battle, i: number) {
	const p = b.power;
	if (i === 3) b.power = balanced(b.run);
	else {
		const other = p.reduce((best, n, j) => j !== i && n > (p[best] ?? -1) ? j : best, -1);
		if ((p[i] ?? 4) >= 4) return note(b, 'System at maximum', 'deny');
		p[i] = (p[i] ?? 0) + 1;
		p[other] = (p[other] ?? 0) - 1;
	}
	b.cue('power');
};
export const cycle = function (b: Battle, dir: number) {
	if (b.charging) return note(b, 'Battery committed', 'deny');
	const guns = b.run.fitted;
	b.chosen = guns[(guns.indexOf(b.chosen) + guns.length + dir) % guns.length] ?? 0;
	b.cue('move');
};
export const brace = function (b: Battle) {
	if (b.braceWait > 0 || !b.power[1]) return note(b, b.power[1] ? 'Brace recharging' : 'Power shields first', 'deny');
	b.brace = 1.8 + .38 * b.power[1];
	b.braceWait = 14 - .8 * b.power[1];
	b.cue('shield');
};
export const fire = function (b: Battle) {
	if (b.charging > 0) return;
	const fault = weaponReady(b);
	if (!b.power[0] || fault || (b.reload[b.chosen] ?? 0) > 0) {
		return note(b, !b.power[0] ? 'Power guns first' : fault || 'Reloading', 'deny');
	}
	b.player.side = Math.sign(bearing(b.player, b.enemy)) || 1;
	b.charging = b.duration = current(b).wind / (.64 + .16 * b.power[0]);
	b.cue('charge', b.duration);
};

const volley = function (b: Battle, hostile: boolean) {
	const a = hostile ? b.enemy : b.player;
	const target = hostile ? b.player : b.enemy;
	const w = current(b);
	const type = hostile ? b.pod ? 'pod' : b.volley % 3 === 1 ? 'torpedo' : b.volley % 3 === 2 ? 'plasma' : 'cannon' : w.type;
	const hits = hostile ? 24 + 6 * b.threat + Math.min(20, b.volley * 2) :
		damage(w, b.run.levels[b.chosen] ?? 1) * (.74 + b.power[0] * .105);
	const count = type === 'cannon' || type === 'scatter' ? 4 : 1;
	const d = distance(a, target);
	a.side = Math.sign(bearing(a, target)) || 1;
	for (let i = 0; i < count; i++) {
		const from = type === 'rail' ? local(a, 150, 0) : local(a, count > 1 ? i * 40 - 60 : 0, a.side * 64);
		b.shots.push({
			from, hostile, type, hit: hits / count, side: a.side,
			mult: hostile ? type === 'plasma' ? 1.5 : 1 : w.shield,
			age: -i * (type === 'scatter' ? .045 : .105),
			time: type === 'beam' || type === 'rail' ? .12 : d / (type === 'torpedo' || type === 'pod' ? 345 : 690), index: i,
		});
	}
	a.recoil = 1;
	b.shake = hostile ? 3 : type === 'rail' ? 11 : 5;
	b.cue(type === 'pod' ? 'torpedo' : type);
};

// Both the projectile and its burst meet the same surface, even if the
// defender turns a different shield toward the shot while it is in flight.
export const contact = function (b: Battle, s: Shot) {
	const t = s.hostile ? b.player : b.enemy;
	const shield = (t.shields[face(t, s.from)] ?? 0) >= s.hit * s.mult || (s.hostile && b.brace > 0);
	const spread = s.type === 'cannon' || s.type === 'scatter' ? (s.index - 1.5) * .115 : 0;
	const theta = bearing(t, s.from) + spread;
	const x = Math.cos(theta), z = Math.sin(theta);
	const radius = 1 / Math.hypot(x / (shield ? 171 : 147), z / (shield ? 84 : 47));
	return { ...local(t, radius * x, radius * z), height: t.size * (shield ? 4 : 9) };
};

const impact = function (b: Battle, s: Shot) {
	const t = s.hostile ? b.player : b.enemy;
	const f = face(t, s.from);
	const point = contact(b, s);
	s.impact = point;
	const burst = function (kind: Blast['kind'], size: number) {
		b.blasts.push({ ...point, kind, age: 0, size, seed: s.index + b.volley * 7 });
	};
	if (s.hostile && b.brace > 0) {
		burst('brace', 27);
		if (!s.index) b.cue('shield');
		return;
	}
	if (s.type === 'pod') {
		b.status = 'defense';
		b.cue('breach');
		return;
	}
	const before = t.shields[f] ?? 0;
	const absorbed = Math.min(before, s.hit * s.mult);
	t.shields[f] = before - absorbed;
	const loss = Math.max(0, s.hit - absorbed / s.mult);
	t.hp = Math.max(0, t.hp - loss);
	t.flash = loss > .01 ? 0 : .3;
	b.shake = Math.max(b.shake, loss > 0 ? 7 : 3);
	if (s.index === 0 || s.index === 3) b.cue(loss > 0 ? 'hit' : 'shield');
	if (s.hostile && loss > .01) {
		for (const c of b.run.crew) {
			if (c.station !== f || c.hp <= 0) continue;
			c.hp = Math.max(0, c.hp - Math.ceil(loss * .84));
			b.note = faces[f] + ' hit  ·  ' + person(c.id).name + (c.hp ? '  ' + c.hp + ' HP' : ' down');
			b.until = b.time + 3;
		}
	}
	burst(loss > .01 ? 'hull' : 'shield', 22 + Math.min(22, s.hit));
};

const helm = function (s: Ship, yaw: number, throttle: number, dt: number, speed: number, turn: number) {
	s.turn += (yaw * turn - s.turn) * dt * 2.8;
	s.angle += s.turn * dt;
	s.speed += (throttle * speed - s.speed) * dt * .61;
	s.burn = Math.abs(s.speed / 61);
	s.x += Math.cos(s.angle) * s.speed * dt;
	s.y += Math.sin(s.angle) * s.speed * dt;
	s.flash = Math.max(0, s.flash - dt);
	s.recoil = Math.max(0, s.recoil - dt * 1.6);
};
const sail = function (b: Battle, yaw: number, throttle: number, dt: number) {
	const { player: p, enemy: e, threat } = b;
	const force = (.36 + b.power[2] * .32) * frame(b.run).speed * (b.run.gear.includes(3) ? 1.25 : 1);
	helm(p, yaw, throttle, dt, force * 55, force * (.5 + .055 * skill(b.run, 4)));
	const angle = bearing(e, p);
	const range = distance(e, p);
	const want = threat === 1 ? 490 : threat === 2 ? 350 : 405;
	const course = Math.sign(angle || 1) * (range > 700 ? 0 : clamp(1.57 - (range - want) * .004, .4, 2.65));
	const shift = threat >= 3 && (e.shields[face(e, p)] ?? 0) < 2 ? .82 : 0;
	helm(e, clamp(wrap(angle - course + shift) * 1.9, -1, 1), 1, dt, (range > 700 ? 78 : 15 + threat * 4), .34);
	// Keep both hulls within sensor range. Split the displacement even at contact.
	const push = (range - clamp(range, (p.size + e.size) * 154, 920)) / (2 * range);
	const dx = (e.x - p.x) * push, dy = (e.y - p.y) * push;
	p.x += dx; e.x -= dx; p.y += dy; e.y -= dy;
};

export const reloadRate = function (b: Battle) {
	return .45 + .19 * b.power[0] + .07 * skill(b.run, 0);
};
export const tick = function (b: Battle, dt: number, yaw: number, throttle: number) {
	if (b.status === 'defense') return;
	b.time += dt;
	b.shake = Math.max(0, b.shake - dt * 22);
	b.blasts = b.blasts.filter(v => (v.age += dt) < 1.15);
	if (b.status !== 'live') { b.ending += dt; return; }
	sail(b, yaw, throttle, dt);
	b.brace = Math.max(0, b.brace - dt);
	b.braceWait = Math.max(0, b.braceWait - dt);
	for (const [i, hp] of b.player.shields.entries()) {
		const rate = b.power[1] ** 1.8 * .26 * (1 + .12 * skill(b.run, 1));
		b.player.shields[i] = Math.min(b.player.cap, hp + rate * dt);
	}
	const rate = reloadRate(b);
	for (const [i, left] of b.reload.entries()) {
		b.reload[i] = Math.max(0, left - dt * rate);
	}
	if (b.charging > 0) {
		b.charging = Math.max(0, b.charging - dt);
		if (!b.charging) {
			const bad = weaponReady(b);
			if (bad || !b.power[0]) note(b, 'Lost lock  ·  ' + (bad || 'Guns offline'), 'deny');
			else {
				volley(b, false);
				b.reload[b.chosen] = current(b).reload;
			}
		}
	}
	b.countdown -= dt;
	b.pod = b.threat >= 2 && b.volley % 4 === 2;
	if (b.pod && b.countdown <= 3 && b.countdown + dt > 3) b.cue('alert');
	if (b.countdown <= 0) {
		if (distance(b.player, b.enemy) <= 720) volley(b, true);
		else note(b, 'Beyond enemy range', 'move');
		b.volley++;
		b.countdown = 8.5 - .65 * b.threat;
	}
	b.shots = b.shots.filter(s => {
		s.age += dt;
		if (s.age < s.time) return true;
		if (s.age - dt < s.time) impact(b, s);
		return (s.type === 'beam' || s.type === 'rail') && s.age < s.time + .25;
	});
	if (b.player.hp <= 0 || b.enemy.hp <= 0) {
		b.status = b.player.hp <= 0 ? 'lost' : 'won';
		const t = b.status === 'lost' ? b.player : b.enemy;
		b.shots = [];
		b.charging = 0;
		b.shake = 16;
		for (let i = 0; i < 13; i++) {
			b.blasts.push({ ...local(t, Math.sin(i * 4) * 125, Math.cos(i * 7) * 48),
				age: -i * .06, kind: 'wreck', height: 16, size: 54, seed: i });
		}
		b.cue('explode');
	}
};
