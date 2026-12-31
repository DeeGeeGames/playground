import { castShape3D } from 'ecspresso/plugins/physics/collision3D';
import type { Cue } from './audio';
import { blocked, muzzle } from './mounts';
import { settle } from './frontier';
import {
	crewDefs,
	distance,
	face,
	faces,
	gun,
	point,
	relative,
	skill,
	tell,
	weapons,
	type Point,
	type Ship,
	type Shot,
	type Weapon,
	type World,
} from './model';
import { breakSystem, gunFactor, heat, shieldFactor, staffed, tickSystems } from './systems';

export type Sound = (name: Cue, seconds?: number) => void;
export const enemy = function (w: World) {
	return w.ships.find((s) => s.id === w.player.target && s.faction === 'raider' && s.hp > 0);
};
export const enemies = function (w: World) {
	return w.ships
		.filter((s) => s.faction === 'raider' && s.hp > 0 && distance(w.player, s) < 2600)
		.sort((a, b) => distance(w.player, a) - distance(w.player, b));
};
export const boardingStatus = function (w: World, target: Ship) {
	const limit = target.systems.hp[0] ? 0.38 : 0.7;
	if (target.faction !== 'raider' || target.hp <= 0 || target.hp > target.max * limit) return 'unavailable';
	if (distance(target, w.player) >= 470) return 'distant';
	return blocked(w, w.player, target) ? 'blocked' : 'ready';
};
export const canBoard = function (w: World, target: Ship) {
	return boardingStatus(w, target) === 'ready';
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
const braceDrain = function (w: World) {
	return w.power[1] ? 1.7 - 0.25 * w.power[1] : 5;
};
const braceRecovery = function (w: World) {
	return (0.55 + 0.2 * w.power[1]) * (0.5 + 0.5 * shieldFactor(w.player));
};
export const braceRemaining = function (w: World) {
	return w.player.brace / braceDrain(w);
};
export const braceCooldown = function (w: World) {
	return w.braceWait / braceRecovery(w);
};
export const brace = function (w: World, cue: Sound) {
	if (w.braceWait || !w.power[1] || !w.player.systems.hp[2]) return;
	w.player.brace = 3.7;
	w.braceWait = 17;
	cue('shield');
};
export const damage = function (g: Weapon, tier: number) {
	return Math.round(g.hit * (1 + 0.32 * (tier - 1)));
};
export const ion = function (g: Weapon, tier: number) {
	return g.type === 'beam' ? g.ion * (1 + 0.15 * (tier - 1)) : g.ion;
};
const flakRadius = function (tier: number) {
	return 240 + 70 * tier;
};
const plasmaHeat = function (tier: number) {
	return 18 + 6 * tier;
};
export const weaponPerk = function (g: Weapon, tier: number) {
	switch (g.type) {
		case 'cannon':
			return '+' + tier * 10 + '% system damage';
		case 'beam':
			return '×' + ion(g, tier).toFixed(2) + ' shield drain';
		case 'torpedo':
			return Math.round(g.speed * (1 + (tier - 1) * 0.15)) + ' m/s seeker';
		case 'scatter':
			return 'Intercepts seekers within ' + flakRadius(tier) + ' m';
		case 'rail':
			return '+' + tier * 8 + '% charge rate';
		case 'plasma':
			return '+' + plasmaHeat(tier) + ' target heat';
	}
};
const tierOf = function (w: World, s: Ship) {
	return s === w.player ? (w.captain.tiers[s.weapon] ?? 1) : 1;
};
export const wind = function (w: World) {
	const p = w.player,
		g = gun(p),
		t = enemy(w);
	const manned = t && (g.arc === 'Broadside' || g.arc === 'Bow') && staffed(w, face(p, t));
	const precision = p.systems.aim < 0 ? 1 : 1.2;
	const rails = g.type === 'rail' ? 1 + 0.08 * tierOf(w, p) : 1;
	return (g.wind * precision) / ((0.76 + 0.115 * w.power[0]) * gunFactor(p) * rails * (manned ? 1.12 : 1));
};
export const rate = function (w: World) {
	return (0.25 + 0.28 * w.power[0] + 0.09 * skill(w, 0)) * gunFactor(w.player) * (w.player.hull === 3 ? 1.2 : 1);
};
const aimFault = function (w: World, p: Ship, s: Ship, g: Weapon) {
	if (distance(p, s) > g.range) return 'Close to ' + g.range + ' m';
	const angle = relative(p, s),
		diff = Math.abs(angle);
	if (g.arc === 'Broadside' && Math.abs(diff - Math.PI / 2) > Math.PI / 4) {
		const dir = angle >= 0 === diff < Math.PI / 2 ? 'left' : 'right';
		return 'Turn ' + dir + ' for guns';
	}
	if (g.arc === 'Bow' && diff > 0.27) return 'Turn bow ' + (angle > 0 ? 'right' : 'left');
	const pitch = Math.atan2(s.y - p.y, Math.hypot(s.x - p.x, s.z - p.z));
	if ((g.arc === 'Bow' && Math.abs(pitch - p.pitch) > 0.29) || (g.arc === 'Broadside' && Math.abs(pitch) > 0.92))
		return pitch > 0 ? 'Climb for guns' : 'Dive for guns';
	return blocked(w, p, s) ? 'Line of fire blocked' : '';
};
const guided = function (type: Shot['type']) {
	return type === 'pod' || type === 'torpedo';
};
const inFlakArc = function (s: Ship, shot: Shot, radius: number) {
	if (shot.target !== s.id || !guided(shot.type) || distance(s, shot) > radius) return false;
	const side = face(s, shot);
	return side === 1 || side === 3;
};
const flakTarget = function (w: World) {
	const p = w.player;
	if (gun(p).type !== 'scatter' || p.reload[p.weapon] || p.salvo) return;
	if (!w.power[0] || !p.systems.hp[1] || p.systems.vent) return;
	const radius = flakRadius(tierOf(w, p));
	return w.shots.find((shot) => inFlakArc(p, shot, radius) && !blocked(w, p, shot));
};
const batteryFault = function (w: World) {
	const p = w.player,
		s = enemy(w);
	if (p.systems.vent) return 'Venting ' + p.systems.vent.toFixed(1) + 's';
	if (!p.systems.hp[1]) return 'Patch battery';
	if (!s) return 'No contact';
	if (!w.power[0]) return 'Power guns';
	return aimFault(w, p, s, gun(p));
};
export const fault = function (w: World) {
	return flakTarget(w) ? '' : batteryFault(w);
};
export const fire = function (w: World, cue: Sound) {
	const p = w.player;
	const seeker = flakTarget(w);
	if (seeker) {
		// Snap-fire the loaded bank at the incoming round, sacrificing the
		// offensive salvo. No lock on the launching ship is required.
		p.charge = 0;
		p.side = relative(p, seeker) < 0 ? -1 : 1;
		p.reload[p.weapon] = gun(p).reload;
		p.volley++;
		w.boost = false;
		for (let i = 0; i < 4; i++)
			w.bursts.push({ ...muzzle(p, i, 'scatter', p.side, seeker), kind: 'miss', age: 0, size: 1.4 });
		interdict(w, p, tierOf(w, p));
		heat(w, p, heatCost.scatter);
		cue('scatter');
		return;
	}
	if (p.charge || p.salvo || p.reload[p.weapon] || batteryFault(w)) return;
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
	const i = face(target, s);
	const hp = target.shields[i] ?? 0;
	const braced = s.hostile && target.brace > 0 && w.power[1] > 0;
	if (s.type === 'pod' && !braced) {
		w.invasion = true;
		cue('breach');
		return;
	}
	const absorbed = Math.min(hp, s.hit * s.ion);
	const penetration = braced ? 0 : Math.max(0, s.hit - absorbed / s.ion);
	if (!braced) {
		target.shields[i] = hp - absorbed;
		if (s.type === 'plasma') heat(w, target, plasmaHeat(s.hostile ? 1 : (w.captain.tiers[5] ?? 1)));
	}
	const harm = penetration * (s.aim < 0 ? 1 : 0.65) * (target.hull === 2 ? 0.8 : 1);
	target.hp = Math.max(0, target.hp - harm);
	w.bursts.push({ ...point(s), kind: harm > 0.01 ? 'hull' : 'shield', size: target.size, age: 0 });
	cue(harm > 0.01 ? 'hit' : 'shield');
	if (s.hostile) w.shake = Math.max(w.shake, harm > 0.01 ? 3 : 1);
	if (harm < 0.01) return;
	const bonus = s.type === 'cannon' && !s.hostile ? 1 + (w.captain.tiers[0] ?? 1) * 0.1 : 1;
	breakSystem(w, target, i, s.aim, penetration * bonus);
	if (!s.hostile) return;
	const injured = [];
	for (const c of w.captain.crew) {
		if (c.hp <= 0 || c.station !== i) continue;
		c.hp = Math.max(0, c.hp - Math.ceil(harm * (w.captain.kits.includes(4) ? 0.45 : 0.9)));
		injured.push((crewDefs[c.id]?.name.split(' ')[0] ?? 'Crew') + (c.hp ? ' ' + c.hp + ' HP' : ' down'));
	}
	if (injured.length) tell(w, faces[i] + ' breached · ' + injured.join(' / '));
};
export const defeat = function (w: World, s: Ship, boarded: boolean, cue: Sound) {
	const c = w.captain;
	c.kills++;
	c.defeated.push(s.id);
	w.ships = w.ships.filter((t) => t !== s);
	if (boarded) w.shots = w.shots.filter((shot) => shot.source !== s.id && shot.target !== s.id);
	w.bursts.push({ ...point(s), kind: boarded ? 'loot' : 'kill', age: 0, size: s.size });
	cue(boarded ? 'pay' : 'explode');
	settle(w, s.id, 155 + s.hull * 120 + (boarded ? 275 : 0), s.name + (boarded ? ' captured' : ' destroyed'));
	if (w.player.target === s.id) {
		w.player.target = -1;
		w.player.charge = w.player.salvo = 0;
	}
};

const pod = function (s: Ship) {
	return s.faction === 'raider' && s.hull > 0 && s.volley % 4 === 3;
};
const attack = function (s: Ship): Shot['type'] {
	return pod(s) ? 'pod' : gun(s).type;
};
const rounds = function (type: Shot['type']) {
	return type === 'cannon' || type === 'scatter' ? 4 : 1;
};
const lockTime = function (s: Ship) {
	const type = attack(s);
	return (type === 'scatter' ? 3.1 : type === 'plasma' ? 4.8 : 4.3) / gunFactor(s);
};
const heatCost = { cannon: 31, beam: 28, scatter: 20, plasma: 44, rail: 49, torpedo: 20, pod: 12 };
const leadPoint = function (t: Ship, lead: number): Point {
	return {
		x: t.x + (Math.sin(t.yaw) * t.speed + t.drift.x) * lead,
		y: t.y + t.lift * lead,
		z: t.z + (-Math.cos(t.yaw) * t.speed + t.drift.z) * lead,
	};
};
const interdict = function (w: World, s: Ship, tier: number) {
	const radius = flakRadius(tier);
	w.shots = w.shots.filter(function (v) {
		if (!inFlakArc(s, v, radius) || face(s, v) !== (s.side > 0 ? 1 : 3) || blocked(w, s, v)) return true;
		w.bursts.push({ ...point(v), kind: 'hull', age: 0, size: 0.55 });
		tell(w, s.name + ' · flak intercepted ' + (v.type === 'pod' ? 'boarders' : 'torpedo'));
		return false;
	});
};
const pressure = function (w: World) {
	return 1 + 0.12 * w.story.danger + Math.min(0.35, w.story.cycle * 0.07);
};
const recovery = function (w: World, s: Ship) {
	const desperate = s.hull === 3 && s.hp <= s.max / 2;
	return (desperate ? 3.8 : 7.8 - s.hull * 0.76) / pressure(w);
};
const discharge = function (w: World, s: Ship, t: Ship, cue: Sound) {
	const hostile = s !== w.player,
		g = gun(s),
		tier = tierOf(w, s);
	const type = attack(s),
		count = rounds(type);
	const barrel = count - s.salvo;
	const from = muzzle(s, barrel, type, s.side, t);
	const speed = type === 'pod' ? 205 : type === 'torpedo' ? g.speed * (1 + 0.15 * (tier - 1)) : g.speed;
	const lead = speed && !guided(type) ? distance(from, t) / speed : 0;
	const aim = hostile && !guided(type) ? s.locked : leadPoint(t, lead);
	const velocity = heading(from, aim, speed || 1);
	const kick = (type === 'rail' ? 33 : type === 'cannon' ? 6 : type === 'beam' ? 1 : 4) / (s.size * (speed || 1));
	s.drift.x -= velocity.x * kick;
	s.drift.z -= velocity.z * kick;
	const hit = hostile
		? (42 + s.hull * 17) * pressure(w) * (type === 'scatter' ? 0.85 : 1)
		: damage(g, tier) * (0.76 + w.power[0] * 0.12) * (s.hull === 1 && g.arc === 'Broadside' ? 1.15 : 1);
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
		ion: hostile ? 1 : ion(g, tier),
		aim: s.systems.aim,
	};
	if (!speed) {
		const end = heading(from, t, Math.max(0, distance(from, t) - 43 * t.size));
		shot.x += end.x;
		shot.y += end.y;
		shot.z += end.z;
		if (blocked(w, from, shot)) w.bursts.push({ ...from, kind: 'miss', age: 0, size: 1 });
		else impact(w, shot, t, cue);
	}
	if (type === 'scatter') interdict(w, s, tier);
	w.shots.push(shot);
	if (!hostile) w.shake = type === 'rail' ? 4 : type === 'beam' ? 0.5 : 1.7;
	if (barrel === 0) cue(type === 'pod' ? 'torpedo' : type);
	s.salvo--;
	s.delay = s.salvo ? (type === 'scatter' ? 0.08 : 0.23) : hostile ? recovery(w, s) : 0;
	if (!s.salvo) {
		s.volley++;
		s.reload[s.weapon] = g.reload;
		heat(w, s, heatCost[type]);
	}
};

// Cutters rush in with flak. Cruisers use ponderous plasma batteries. The
// flagship alternates committed broadsides with seekers and boarding pods.
const acquire = function (w: World, s: Ship, t: Ship, cue: Sound) {
	const range = distance(s, t);
	const reach = s.hull === 0 ? 1100 : s.hull === 1 ? 1550 : 1900;
	if (range > reach || blocked(w, s, t)) return;
	const preferred = s.hull === 0 && range < 600 ? 3 : s.hull >= 2 && s.volley % 4 === 2 ? 5 : 0;
	const battery = weapons[preferred];
	const seeking = s.volley % 4 === 1 || pod(s) || !battery || aimFault(w, s, t, battery);
	s.weapon = seeking ? 2 : preferred;
	s.charge = 0.001;
	s.side = relative(s, t) < 0 ? -1 : 1;
	const speed = gun(s).speed;
	s.locked = leadPoint(t, lockTime(s) + (speed ? range / speed : 0));
	cue('alert');
};
const battery = function (w: World, s: Ship, t: Ship, dt: number, cue: Sound) {
	const hostile = s !== w.player;
	s.delay = Math.max(0, s.delay - dt);
	if (!s.systems.hp[1] || s.systems.vent || (hostile && s.systems.repair === 1)) return;
	if (!s.salvo && hostile && !s.charge && !s.delay) acquire(w, s, t, cue);
	if (s.salvo && s.delay) return;
	if (!s.salvo && !s.charge) return;
	if (s.charge) {
		s.charge = Math.min(1, s.charge + dt / (hostile ? lockTime(s) : wind(w)));
		if (s.charge < 1) return;
		s.charge = 0;
	}
	const problem = hostile ? aimFault(w, s, t, gun(s)) : batteryFault(w);
	if (problem || (gun(s).arc === 'Broadside' && (relative(s, t) < 0 ? -1 : 1) !== s.side)) {
		if (!hostile) {
			tell(w, 'Shot held · ' + (problem || 'Bank changed'));
			cue('deny');
			if (s.salvo) s.reload[s.weapon] = gun(s).reload;
		} else s.delay = 1.5;
		s.salvo = 0;
		return;
	}
	if (!s.salvo) s.salvo = rounds(attack(s));
	discharge(w, s, t, cue);
};
export const gunnery = function (w: World, dt: number, cue: Sound) {
	const p = w.player;
	tickSystems(w, p, dt);
	p.brace = Math.max(0, p.brace - dt * braceDrain(w));
	w.braceWait = Math.max(0, w.braceWait - dt * braceRecovery(w));
	const loading = dt * rate(w);
	for (const [i, left] of p.reload.entries()) p.reload[i] = Math.max(0, left - loading);
	const mark = enemy(w);
	if (mark) battery(w, p, mark, dt, cue);
	else p.charge = p.salvo = 0;
	for (const s of w.ships) {
		if (s.faction !== 'raider' || s.hp <= 0) continue;
		tickSystems(w, s, dt);
		if (s.target === p.id) battery(w, s, p, dt, cue);
	}
	w.shots = w.shots.filter(function (s) {
		s.age += dt;
		if (s.age >= s.life) return false;
		if (s.type === 'beam' || s.type === 'rail') return true;
		const t = s.hostile ? p : w.ships.find((v) => v.id === s.target);
		if (t && guided(s.type)) s.velocity = heading(s, t, Math.hypot(s.velocity.x, s.velocity.y, s.velocity.z));
		const before = point(s);
		s.x += s.velocity.x * dt;
		s.y += s.velocity.y * dt;
		s.z += s.velocity.z * dt;
		if (blocked(w, before, s)) {
			w.bursts.push({ ...before, kind: 'miss', age: 0, size: 1.3 });
			return false;
		}
		if (!t || t.hp <= 0 || distance(s, t) > 52 * t.size) return true;
		impact(w, s, t, cue);
		return false;
	});
	for (const s of w.ships) if (s.hp <= 0) defeat(w, s, false, cue);
	w.bursts = w.bursts.filter((b) => (b.age += dt) < (b.kind === 'kill' ? 2.6 : 1.1));
	w.shake = Math.max(0, w.shake - 6 * dt);
};
// Find entry into the same collision sphere used by impact. A committed
// shell can pass close without ever intersecting the current flight path.
const arrival = function (p: Ship, s: Shot, remaining: number) {
	const radius = 52 * p.size;
	const vx = s.velocity.x - Math.sin(p.yaw) * p.speed - p.drift.x;
	const vy = s.velocity.y - p.lift;
	const vz = s.velocity.z + Math.cos(p.yaw) * p.speed - p.drift.z;
	const closing = (p.x - s.x) * vx + (p.y - s.y) * vy + (p.z - s.z) * vz;
	if (closing <= 0) return Infinity;
	if (guided(s.type)) {
		const range = distance(p, s);
		return (Math.max(0, range - radius) * range) / closing;
	}
	const to = { x: s.x + vx * remaining, y: s.y + vy * remaining, z: s.z + vz * remaining };
	const hit = castShape3D({ from: s, to }, { position: p, shape: { radius } });
	return hit ? hit.fraction * remaining : Infinity;
};

const label = function (type: Shot['type']) {
	return type === 'pod' ? 'Boarders' : type === 'torpedo' ? 'Torpedo' : type === 'plasma' ? 'Plasma' : 'Salvo';
};
export const incoming = function (w: World) {
	const p = w.player;
	let closest = Infinity;
	let type: Shot['type'] | undefined;
	for (const s of w.shots) {
		if (!s.hostile || s.age >= s.life) continue;
		const remaining = s.life - s.age;
		const eta = arrival(p, s, remaining);
		if (eta >= remaining || eta >= closest || blocked(w, s, leadPoint(p, eta))) continue;
		closest = eta;
		type = s.type;
	}
	if (!type) {
		let soonest = Infinity;
		for (const ship of w.ships) {
			if (ship.target !== p.id || !ship.charge) continue;
			const time = lockTime(ship) * (1 - ship.charge);
			if (time >= soonest) continue;
			soonest = time;
			type = attack(ship);
		}
		if (!type) return '';
		return label(type) + ' launch in ' + soonest.toFixed(1) + 's · ' + (guided(type) ? 'Stand by' : 'Alter course');
	}
	const canBrace = !w.braceWait && w.power[1] && p.systems.hp[2];
	const advice =
		braceRemaining(w) >= closest && w.power[1]
			? 'Braced'
			: guided(type) && flakTarget(w)
				? 'Fire flak'
				: closest <= 2 && canBrace
					? 'Brace now'
					: !guided(type)
						? 'Alter course'
						: braceCooldown(w) >= closest || !w.power[1] || !p.systems.hp[2]
							? 'Seek cover'
							: 'Tracking';
	return label(type) + ' · ' + closest.toFixed(1) + 's · ' + advice;
};
