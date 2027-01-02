import { damageWreck, leaveWreck } from './wrecks';
import { firstHit3D, type Segment3D } from 'ecspresso/plugins/physics/collision3D';
import { guided, isRig, specs } from './armory';
import { canEngage } from './sim-orders';
import { angle, bearing, center, clamp, gunOrigin, infantrySights, obstruction, traceCover, range, sightOrigin } from './sim-space';
import { random, type Driver, type Field, type Round } from './sim-state';
import type { Control, InfantryAim, Position, Unit, Weapon, Wreck } from './types';

const readyWeapon = function (u: Unit, input: InfantryAim, dt: number) {
	if (u.kind !== 'soldier') return;
	// Exchange weapons at the bottom of the swing. Releasing the sights
	// takes less time than lowering a weapon, so zoom never crosses a swap.
	const swapping = u.equipped !== input.weapon;
	u.raised = clamp(u.raised + (swapping ? -1 : 1) * dt / .15, 0, 1);
	if (!u.raised) u.equipped = input.weapon;
	const aiming = input.sights && u.raised === 1;
	u.sights = clamp(u.sights + (aiming ? dt / .18 : -dt / .13), 0, 1);
};

const acquire = function (field: Field, driver: Driver, dt: number) {
	const u = driver.unit;
	if (u.kind === 'soldier' && (u.equipped !== 1 || u.sights < 1)) {
		u.lockId = null;
		u.lock = 0;
		return null;
	}
	const seeker = specs[u.kind].guns.find(guided);
	if (!seeker) return null;
	const origin = sightOrigin(u);
	let best = Infinity;
	let target: Unit | null = null;
	const manual = field.battle.pilot === u.id;
	const contacts = manual ? field.targets.near(origin, seeker.range) : [driver.target];
	for (const contact of contacts) {
		if (!contact || contact.hp <= 0 || contact.team === u.team || contact.kind === 'soldier') continue;
		const distance = range(origin, contact);
		if (distance > seeker.range) continue;
		const yaw = angle(bearing(origin, contact) - u.yaw);
		const pitch = Math.atan2(center(contact).y - origin.y, distance) - u.pitch;
		const held = contact.id === u.lockId;
		const error = Math.hypot(yaw, pitch) * (held ? .68 : 1);
		if (error >= best || error > .07 + specs[contact.kind].radius / Math.max(distance, 15)) continue;
		if (manual && !canEngage(field, u, contact)) continue;
		target = contact;
		best = error;
	}
	if (target?.id !== u.lockId) u.lock = 0;
	u.lockId = target?.id ?? null;
	if (target) u.lock = Math.min(1, u.lock + dt / 1.1);
	return u.lock === 1 ? target : null;
};

const hurt = function (field: Field, shooter: Unit, weapon: Weapon, victim: Unit, damage: number) {
	const yaw = bearing(victim, shooter);
	const rear = (isRig(victim.kind) || victim.kind === 'tank') && Math.abs(angle(yaw - victim.hull)) > 2.3;
	victim.hp = Math.max(0, victim.hp - damage * (rear ? 1.25 : 1));
	victim.lastHit = field.battle.time;
	victim.incoming = { yaw, rear };
	if (victim.hp > 0) return;
	victim.speed = victim.vx = victim.vz = 0;
	if (victim.kind !== 'heli') leaveWreck(victim);
	shooter.kills++;
	field.battle.losses[victim.team]++;
	field.battle.effects.push({
		...center(victim), type: 'kill', kind: weapon.kind, unit: shooter.id, team: shooter.team, target: victim.id,
	});
};

const impact = function (field: Field, u: Unit, weapon: Weapon, p: Position, hit?: Unit) {
	const { kind, damage } = weapon;
	field.battle.effects.push({ x: p.x, y: p.y, z: p.z, type: 'impact', kind, unit: u.id, team: u.team,
		...(hit ? { target: hit.id } : {}) });
	const radius = kind === 'cannon' ? 10 : guided(weapon) ? 7 : kind === 'rockets' ? 8 : 0;
	if (!radius) {
		if (hit) hurt(field, u, weapon, hit, damage);
		return;
	}
	// Resolve all blast rays before any casualties create new cover.
	const splash: { victim: Unit; amount: number }[] = [];
	for (const nearby of field.targets.near(p, radius)) {
		if (nearby === hit || nearby.hp <= 0 || nearby.team === u.team) continue;
		const distance = range(p, nearby);
		if (distance >= radius) continue;
		const height = center(nearby).y - p.y;
		const fraction = 1 - Math.hypot(distance, height) / radius;
		if (fraction > 0 && obstruction(field.battle.terrain, p, nearby.x - p.x, height, nearby.z - p.z) === Infinity) {
			splash.push({ victim: nearby, amount: damage * .7 * fraction });
		}
	}
	if (hit) hurt(field, u, weapon, hit, damage);
	for (const { victim, amount } of splash) hurt(field, u, weapon, victim, amount);
};

// Start blast rays just outside the struck surface. The breaking hit
// still shields the far side, but troops on the exposed side take splash.
const strikeWreck = function (field: Field, u: Unit, weapon: Weapon, wreck: Wreck, from: Position, point: Position) {
	const dx = point.x - from.x, dy = point.y - from.y, dz = point.z - from.z;
	const back = .001 / Math.max(.001, Math.hypot(dx, dy, dz));
	impact(field, u, weapon, { x: point.x - dx * back, y: point.y - dy * back, z: point.z - dz * back });
	damageWreck(field.battle, wreck, weapon);
};

const firstEnemy = function (field: Field, shooter: Unit, path: Segment3D) {
	const candidates = field.targets.along(path.from, path.to);
	if (!candidates.length) return;
	const targets = candidates.map(function (unit) {
		const { radius, height } = specs[unit.kind];
		return { id: unit, position: unit, shape: { radius, height, offsetY: height / 2 } };
	});
	return firstHit3D(path, targets, { filter: unit => unit.team !== shooter.team && unit.hp > 0 });
};

// All projectiles use a swept segment, including beam weapons for their
// entire reach. Impact location and damage come from the same nearest hit.
const trace = function (field: Field, u: Unit, weapon: Weapon, from: Position, dx: number, dy: number, dz: number) {
	const to = { x: from.x + dx, y: from.y + dy, z: from.z + dz };
	const { time: wall, wreck } = traceCover(field.battle.terrain, from, dx, dy, dz);
	const contact = firstEnemy(field, u, { from, to });
	// Cover wins an exact tie. Equal unit hits retain roster order.
	const hit = contact && contact.fraction < wall ? contact : undefined;
	if (!hit && wall === Infinity) return;
	const point = hit?.point ?? { x: from.x + dx * wall, y: from.y + dy * wall, z: from.z + dz * wall };
	if (!hit && wreck) strikeWreck(field, u, weapon, wreck, from, point);
	else impact(field, u, weapon, point, hit?.id);
	return point;
};

// Parallax correction changes convergence depth only. The reticle remains
// along the actual gun bearing, including when the operator leads a target.
const convergence = function (field: Field, u: Unit, weapon: Weapon) {
	const eye = sightOrigin(u);
	const x = Math.sin(u.yaw);
	const z = -Math.cos(u.yaw);
	let depth = weapon.range;
	for (const enemy of field.battle.units) {
		if (enemy.team === u.team || enemy.hp <= 0) continue;
		const dx = enemy.x - u.x;
		const dz = enemy.z - u.z;
		const along = dx * x + dz * z;
		if (along <= 0 || along >= depth) continue;
		const across = Math.abs(dx * z - dz * x);
		if (across > specs[enemy.kind].radius + along * .045) continue;
		if (Math.abs(center(enemy).y - eye.y - Math.tan(u.pitch) * along) < specs[enemy.kind].height * .65 + along * .04) {
			depth = along;
		}
	}
	return {
		x: eye.x + x * depth,
		y: eye.y + Math.tan(u.pitch) * depth,
		z: eye.z + z * depth,
	};
};

const fire = function (field: Field, u: Unit, slot: 0 | 1, target: Unit | null) {
	const weapon = specs[u.kind].guns[slot];
	const { kind } = weapon;
	const from = gunOrigin(u, slot);
	const eye = sightOrigin(u);
	const effect = { ...from, type: 'fire', slot, kind, unit: u.id, team: u.team } as const;
	u.recoil[slot] = 1;
	// Don't allow projecting the muzzle through a building or hillside.
	const { time: wall, wreck } = traceCover(field.battle.terrain, eye, from.x - eye.x, from.y - eye.y, from.z - eye.z);
	if (wall <= 1) {
		const p = { x: eye.x + (from.x - eye.x) * wall, y: eye.y + (from.y - eye.y) * wall, z: eye.z + (from.z - eye.z) * wall };
		field.battle.effects.push({ ...effect, ...p, end: p });
		if (wreck) strikeWreck(field, u, weapon, wreck, eye, p);
		else impact(field, u, weapon, p);
		return;
	}
	const aim = target ? center(target) : convergence(field, u, weapon);
	const spread = kind === 'rockets' ? .042 : kind === 'lrm' ? .27 : kind === 'auto' || kind === 'rifle' ? .007 : 0;
	// An off-center lock steers the missile only once it has cleared the tube.
	const shouldered = u.kind === 'soldier' && kind === 'missile';
	const yaw = (shouldered ? u.yaw : bearing(from, aim)) + (random(field) - .5) * spread;
	const pitchError = (random(field) - .5) * spread;
	const loft = kind === 'lrm' ? .93 : kind === 'missile' ? .16 : 0;
	const pitch = shouldered ? u.pitch + infantrySights[1].elevation
		: Math.atan2(aim.y - from.y, range(from, aim)) + pitchError + loft;
	const x = Math.sin(yaw) * Math.cos(pitch);
	const z = -Math.cos(yaw) * Math.cos(pitch);
	const y = Math.sin(pitch);
	if (kind === 'laser') {
		const dx = x * weapon.range;
		const dy = y * weapon.range;
		const dz = z * weapon.range;
		const end = trace(field, u, weapon, from, dx, dy, dz) ?? { x: from.x + dx, y: from.y + dy, z: from.z + dz };
		field.battle.effects.push({ ...effect, end });
		return;
	}
	field.battle.effects.push(effect);
	const duration = weapon.range / weapon.speed * (target ? 1.32 : 1);
	field.rounds.push({
		...from, launch: effect, kind, team: u.team, owner: u.id, shooter: u, weapon, target, remaining: duration, initial: duration,
		convergenceTime: Math.hypot(aim.x - from.x, aim.y - from.y, aim.z - from.z) / weapon.speed,
		vx: x * weapon.speed, vy: y * weapon.speed, vz: z * weapon.speed,
	});
};

export const weapons = function (field: Field, driver: Driver, input: Control, dt: number) {
	const u = driver.unit;
	const press = input.triggerPress;
	input.triggerPress = null;
	readyWeapon(u, press ?? input, dt);
	const target = acquire(field, driver, dt);
	u.heat = Math.max(0, u.heat - dt * 10);
	if (u.heat <= 40) u.overheated = false;
	for (const slot of [0, 1] as const) {
		const weapon = specs[u.kind].guns[slot];
		u.cool[slot] = Math.max(0, u.cool[slot] - dt);
		u.recoil[slot] = Math.max(0, u.recoil[slot] - dt * 4.2);
		if (u.kind === 'soldier' && (u.equipped !== slot || u.raised < 1)) continue;
		const salvo = driver.salvos[slot];
		if (salvo) {
			salvo.time -= dt;
			if (salvo.time > 0) continue;
			fire(field, u, slot, salvo.target);
			if (--salvo.left === 0) driver.salvos[slot] = null;
			else salvo.time += .078;
			continue;
		}
		const firing = press ? press.weapon === slot : input.fire[slot];
		if (u.overheated || !firing || u.cool[slot] > 0) continue;
		const homing = guided(weapon) ? target : null;
		if (guided(weapon) && !homing) continue;
		fire(field, u, slot, homing);
		u.cool[slot] = weapon.delay;
		u.heat = Math.min(100, u.heat + weapon.heat * (isRig(u.kind) ? 2 : 1));
		if (u.heat >= 100) u.overheated = true;
		if (weapon.burst > 1) driver.salvos[slot] = { left: weapon.burst - 1, time: .078, target: homing };
	}
};

const home = function (shot: Round, target: Unit, dt: number) {
	const shouldered = shot.shooter.kind === 'soldier';
	if (shouldered && shot.remaining === shot.initial) return;
	const aim = center(target);
	const loft = shot.kind === 'lrm';
	const speed = shot.weapon.speed;
	const distance = range(shot, aim);
	const lead = Math.min(.55, distance / speed);
	const dx = aim.x + target.vx * lead - shot.x;
	const dz = aim.z + target.vz * lead - shot.z;
	const dy = aim.y - shot.y;
	const age = shot.initial - shot.remaining;
	// Tube launch, climb, then a terminal dive. A crossing target can
	// defeat guidance by moving behind cover or forcing a late turn.
	const rise = loft ? clamp((distance - 60) * .48, 0, 115) * clamp(1 - age / 2, 0, 1) : 0;
	const length = Math.max(.01, Math.hypot(dx, dy + rise, dz));
	// At short range the shoulder launcher has only a few ticks left to
	// correct for the angle between the tube and an off-center lock.
	const response = shouldered ? Math.max(8, 3 / shot.convergenceTime) : age < .35 && loft ? 1 : 8;
	const blend = Math.min(1, dt * response);
	// Limit banking independently of the climb and terminal dive.
	const heading = Math.atan2(shot.vx, -shot.vz);
	const bank = .32 * dt;
	const turn = angle(Math.atan2(dx, -dz) - heading) * blend;
	const yaw = heading + clamp(turn, -bank, bank);
	const horizontal = Math.hypot(shot.vx, shot.vz);
	const next = horizontal + (Math.hypot(dx, dz) * speed / length - horizontal) * blend;
	shot.vx = Math.sin(yaw) * next;
	shot.vz = -Math.cos(yaw) * next;
	shot.vy += ((dy + rise) * speed / length - shot.vy) * blend;
};

export const advanceRounds = function (field: Field, dt: number) {
	let keep = 0;
	for (const shot of field.rounds) {
		if (shot.target && shot.target.hp > 0) home(shot, shot.target, dt);
		const step = Math.min(dt, shot.remaining);
		const dx = shot.vx * step;
		const dy = shot.vy * step;
		const dz = shot.vz * step;
		const hit = trace(field, shot.shooter, shot.weapon, shot, dx, dy, dz);
		if (hit) {
			// A round can land before the renderer consumes its launch event.
			shot.launch.tracerEnd = hit;
			continue;
		}
		shot.x += dx;
		shot.y += dy;
		shot.z += dz;
		shot.remaining -= dt;
		if (shot.remaining > 0) field.rounds[keep++] = shot;
	}
	field.rounds.length = keep;
};
