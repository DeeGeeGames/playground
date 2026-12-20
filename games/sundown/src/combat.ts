import type { Cue } from './audio';
import { muzzle } from './mounts';
import { settle } from './frontier';
import {
	distance,
	face,
	faces,
	gun,
	point,
	relative,
	skill,
	tell,
	type Point,
	type Ship,
	type Shot,
	type Weapon,
	type World,
} from './model';

export type Sound = (name: Cue, seconds?: number) => void;
export const enemy = function (w: World) {
	return w.ships.find(s => s.id === w.player.target && s.hp > 0);
};
export const enemies = function (w: World) {
	return w.ships
		.filter(s => s.faction === 'raider' && s.hp > 0 && distance(w.player, s) < 2600)
		.sort((a, b) => distance(w.player, a) - distance(w.player, b));
};
export const canBoard = function (w: World, target: Ship) {
	return target.hp > 0 && target.hp <= target.max * 0.38 && distance(target, w.player) < 470;
};
export const shunt = function (w: World, index: number) {
	if (index === 3) {
		w.power = [w.captain.kits.includes(0) ? 3 : 2, 2, 2];
		return;
	}
	const p = w.power;
	const from = p.reduce((best, n, i) => (i !== index && n > (p[best] ?? 0) ? i : best), -1);
	if (from < 0 || (p[index] ?? 4) >= 4) return;
	p[from] = (p[from] ?? 0) - 1;
	p[index] = (p[index] ?? 0) + 1;
};
export const brace = function (w: World, cue: Sound) {
	if (w.braceWait || !w.power[1]) return;
	w.player.brace = 3.7;
	w.braceWait = 17;
	cue('shield');
};
export const damage = function (g: Weapon, tier: number) {
	return Math.round(g.hit * (1 + 0.32 * (tier - 1)));
};
export const wind = function (w: World) {
	return gun(w.player).wind / (0.76 + 0.115 * w.power[0]);
};
export const rate = function (w: World) {
	return 0.25 + 0.28 * w.power[0] + 0.09 * skill(w, 0);
};
export const fault = function (w: World) {
	const p = w.player,
		s = enemy(w),
		g = gun(p);
	if (!s) return 'No contact';
	if (!w.power[0]) return 'Power guns';
	if (distance(p, s) > g.range) return 'Close to ' + g.range + ' m';
	const angle = relative(p, s),
		diff = Math.abs(angle);
	if (g.arc === 'Broadside' && Math.abs(diff - Math.PI / 2) > 0.79) {
		const towardBow = diff < Math.PI / 2;
		const dir = angle >= 0 === towardBow ? 'left' : 'right';
		return 'Turn ' + dir + ' for guns';
	}
	if (g.arc === 'Bow' && diff > 0.27) return 'Turn bow ' + (angle > 0 ? 'right' : 'left');
	return '';
};
export const fire = function (w: World, cue: Sound) {
	const p = w.player;
	if (p.charge || p.salvo || p.reload[p.weapon] || fault(w)) return;
	w.boost = false;
	p.charge = 0.0001;
	const s = enemy(w);
	if (s) p.side = relative(p, s) < 0 ? -1 : 1;
	cue('charge', wind(w));
};
const heading = function (from: Point, to: Point, speed: number): Point {
	const k = speed / Math.max(0.01, distance(from, to));
	return { x: (to.x - from.x) * k, y: (to.y - from.y) * k, z: (to.z - from.z) * k };
};
const impact = function (w: World, s: Shot, target: Ship, cue: Sound) {
	const i = face(target, s.from);
	const hp = target.shields[i] ?? 0;
	const braced = s.hostile && target.brace > 0 && w.power[1] > 0;
	const absorbed = Math.min(hp, s.hit * s.ion);
	const harm = braced ? 0 : Math.max(0, s.hit - absorbed / s.ion);
	if (s.type === 'pod' && !braced) {
		w.invasion = true;
		cue('breach');
		return;
	}
	if (!braced) target.shields[i] = hp - absorbed;
	target.hp = Math.max(0, target.hp - harm);
	w.bursts.push({ ...point(s), kind: harm > 0.01 ? 'hull' : 'shield', size: target.size, age: 0 });
	cue(harm > 0.01 ? 'hit' : 'shield');
	if (!s.hostile) return;
	w.shake = Math.max(w.shake, harm > 0.01 ? 3 : 1);
	if (harm < 0.01) return;
	const injured = [];
	for (const c of w.captain.crew) {
		if (c.hp <= 0 || c.station !== i) continue;
		c.hp = Math.max(0, c.hp - Math.ceil(harm * (w.captain.kits.includes(4) ? 0.45 : 0.9)));
		injured.push(c.hp ? c.hp + ' HP' : 'down');
	}
	if (injured.length) tell(w, faces[i] + ' breached · Crew ' + injured.join(' / '));
};
export const defeat = function (w: World, s: Ship, boarded: boolean, cue: Sound) {
	const c = w.captain;
	c.kills++;
	c.defeated.push(s.id);
	w.ships = w.ships.filter(t => t !== s);
	if (boarded) w.shots = w.shots.filter(shot => shot.source !== s.id && shot.target !== s.id);
	w.bursts.push({ ...point(s), kind: boarded ? 'loot' : 'kill', age: 0, size: s.size });
	cue(boarded ? 'pay' : 'explode');
	settle(w, s.id, 155 + s.hull * 120 + (boarded ? 275 : 0), s.name + (boarded ? ' captured' : ' destroyed'));
	if (w.player.target === s.id) {
		w.player.target = -1;
		w.player.charge = w.player.salvo = 0;
	}
};
const discharge = function (w: World, s: Ship, t: Ship, cue: Sound) {
	const hostile = s !== w.player;
	const g = gun(s);
	const pod = hostile && s.hull > 0 && s.volley % 4 === 3;
	const type = pod ? 'pod' : g.type;
	const count = type === 'cannon' || type === 'scatter' ? 4 : 1;
	const barrel = count - s.salvo;
	const from = muzzle(s, barrel, type, s.side, t);
	const guided = type === 'torpedo' || type === 'pod';
	const speed = pod ? 205 : g.speed;
	const lead = !hostile && speed && !guided ? distance(from, t) / speed : 0;
	const aim =
		hostile && !guided
			? s.locked
			: {
					x: t.x + Math.sin(t.yaw) * t.speed * lead,
					y: t.y + t.lift * lead,
					z: t.z - Math.cos(t.yaw) * t.speed * lead,
				};
	const velocity = heading(from, aim, speed || 1);
	const kick = (type === 'rail' ? 33 : type === 'cannon' ? 6 : type === 'beam' ? 1 : 4) / (s.size * (speed || 1));
	s.drift.x -= velocity.x * kick;
	s.drift.z -= velocity.z * kick;
	const hit = hostile ? 42 + s.hull * 17 : damage(g, w.captain.tiers[s.weapon] ?? 1) * (0.76 + w.power[0] * 0.12);
	const shot: Shot = {
		...from,
		from,
		source: s.id,
		target: t.id,
		type,
		side: s.side,
		barrel,
		age: 0,
		hostile,
		velocity,
		life: speed ? (g.range + 650) / speed : 0.38,
		hit: hit / count,
		ion: hostile ? 1 : g.ion,
	};
	if (!speed) {
		const end = heading(from, t, Math.max(0, distance(from, t) - 43 * t.size));
		shot.x += end.x;
		shot.y += end.y;
		shot.z += end.z;
		impact(w, shot, t, cue);
	}
	w.shots.push(shot);
	if (!hostile) w.shake = type === 'rail' ? 4 : type === 'beam' ? 0.5 : 1.7;
	if (barrel === 0) cue(type === 'pod' ? 'torpedo' : type);
	s.salvo--;
	s.delay = s.salvo ? (type === 'scatter' ? 0.08 : 0.23) : hostile ? 7.8 - s.hull * 0.76 : 0;
	if (!s.salvo) {
		s.volley++;
		s.reload[s.weapon] = g.reload;
	}
};
const battery = function (w: World, s: Ship, t: Ship, dt: number, cue: Sound) {
	const hostile = s !== w.player;
	s.delay = Math.max(0, s.delay - dt);
	if (s.salvo) {
		if (!s.delay) discharge(w, s, t, cue);
		return;
	}
	if (hostile && !s.charge && !s.delay && distance(s, t) < (s.hull >= 2 ? 2200 : 1350)) {
		s.weapon = distance(s, t) > 1350 || s.volley % 4 === 1 ? 2 : s.hull >= 2 && s.volley % 4 === 2 ? 5 : 0;
		if (s.hull && s.volley % 4 === 3) s.weapon = 2;
		s.charge = 0.001;
		s.side = relative(s, t) < 0 ? -1 : 1;
		const lead = 4.3 + distance(s, t) / gun(s).speed;
		s.locked = {
			x: t.x + Math.sin(t.yaw) * t.speed * lead,
			y: t.y + t.lift * lead,
			z: t.z - Math.cos(t.yaw) * t.speed * lead,
		};
		cue('alert');
	}
	if (!s.charge) return;
	s.charge = Math.min(1, s.charge + dt / (hostile ? 4.3 : wind(w)));
	if (s.charge < 1) return;
	s.charge = 0;
	if (!hostile && fault(w)) {
		tell(w, 'Shot held · ' + fault(w));
		cue('deny');
		return;
	}
	s.salvo = gun(s).type === 'cannon' || gun(s).type === 'scatter' ? 4 : 1;
	s.side = relative(s, t) < 0 ? -1 : 1;
	discharge(w, s, t, cue);
};
export const gunnery = function (w: World, dt: number, cue: Sound) {
	const p = w.player;
	p.brace = Math.max(0, p.brace - dt * (w.power[1] ? 1.7 - 0.25 * w.power[1] : 5));
	w.braceWait = Math.max(0, w.braceWait - dt * (0.55 + 0.2 * w.power[1]));
	for (const [i, left] of p.reload.entries()) p.reload[i] = Math.max(0, left - dt * rate(w));
	for (const [i, hp] of p.shields.entries()) {
		const regen = w.quiet > 8 ? 6 : 0.26 * w.power[1] ** 1.8;
		p.shields[i] = Math.min(p.cap, hp + regen * (1 + 0.17 * skill(w, 1)) * dt);
	}
	const mark = enemy(w);
	if (mark) battery(w, p, mark, dt, cue);
	else p.charge = p.salvo = 0;
	for (const s of w.ships) if (s.target === p.id && s.hp > 0) battery(w, s, p, dt, cue);
	w.shots = w.shots.filter(function (s) {
		s.age += dt;
		if (s.age >= s.life) return false;
		if (s.type === 'beam' || s.type === 'rail') return true;
		const t = s.hostile ? p : w.ships.find(v => v.id === s.target);
		if (t && (s.type === 'torpedo' || s.type === 'pod')) s.velocity = heading(s, t, s.type === 'pod' ? 205 : 260);
		s.x += s.velocity.x * dt;
		s.y += s.velocity.y * dt;
		s.z += s.velocity.z * dt;
		if (!t || t.hp <= 0 || distance(s, t) > 52 * t.size) return true;
		impact(w, s, t, cue);
		return false;
	});
	for (const s of w.ships) if (s.hp <= 0) defeat(w, s, false, cue);
	w.bursts = w.bursts.filter(b => (b.age += dt) < (b.kind === 'kill' ? 2.6 : 1.1));
	w.shake = Math.max(0, w.shake - 6 * dt);
};

// Find entry into the same collision sphere used by impact. A committed
// shell can pass close without ever intersecting the current flight path.
const arrival = function (p: Ship, s: Shot) {
	const radius = 52 * p.size;
	const x = p.x - s.x,
		y = p.y - s.y,
		z = p.z - s.z;
	const vx = s.velocity.x - Math.sin(p.yaw) * p.speed - p.drift.x;
	const vy = s.velocity.y - p.lift;
	const vz = s.velocity.z + Math.cos(p.yaw) * p.speed - p.drift.z;
	const closing = x * vx + y * vy + z * vz;
	if (closing <= 0) return Infinity;
	if (s.type === 'pod' || s.type === 'torpedo') {
		const range = distance(p, s);
		return (Math.max(0, range - radius) * range) / closing;
	}
	const speedSquared = vx * vx + vy * vy + vz * vz;
	const discriminant = closing * closing - speedSquared * (x * x + y * y + z * z - radius * radius);
	if (discriminant < 0) return Infinity;
	return Math.max(0, (closing - Math.sqrt(discriminant)) / speedSquared);
};

export const incoming = function (w: World) {
	const p = w.player;
	let closest = Infinity;
	let type: Shot['type'] | undefined;
	for (const s of w.shots) {
		if (!s.hostile) continue;
		const eta = arrival(p, s);
		if (eta >= s.life - s.age) continue;
		if (eta < closest) {
			closest = eta;
			type = s.type;
		}
	}
	const warning = w.ships.filter(v => v.target === p.id && v.charge).sort((a, b) => b.charge - a.charge)[0];
	if (!type && !warning) return '';
	const weapon = type ?? (warning && warning.hull && warning.volley % 4 === 3 ? 'pod' : warning && gun(warning).type);
	const label = weapon === 'pod' ? 'Boarders' : weapon === 'torpedo' ? 'Torpedo' : 'Salvo';
	if (!type && warning)
		return (
			label +
			' launch in ' +
			(4.3 * (1 - warning.charge)).toFixed(1) +
			's · ' +
			(label === 'Salvo' ? 'Alter course' : 'Stand by')
		);
	return (
		label +
		' · ' +
		closest.toFixed(1) +
		's · ' +
		(closest <= 2 ? 'Brace now' : label === 'Salvo' ? 'Alter course' : 'Tracking')
	);
};
