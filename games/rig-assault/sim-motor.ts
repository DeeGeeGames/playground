import { canCrush, collapse } from './wrecks';
import { specs } from './armory';
import { angle, clamp, maxPitch, minPitch } from './sim-space';
import type { Driver } from './sim-state';
import type { Battle, Control, Kind, Unit } from './types';

// Seconds from rest to full rotation under continuous pilot input.
// Crew steering keeps its existing tuning for navigation and targeting.
const pilotWindup: Partial<Record<Kind, { hull: number; aim: number }>> = {
	bastion: { hull: 1, aim: .75 },
	lancer: { hull: .9, aim: .68 },
	vanguard: { hull: .85, aim: .62 },
	hound: { hull: .65, aim: .48 },
	tank: { hull: .75, aim: .55 },
	heli: { hull: .62, aim: .46 },
	turret: { hull: 0, aim: .5 },
};

// Integrate the drive rate, braking before reversing. Windup and coast are
// distinct from angular limits, so even an about-face takes time to develop.
const motor = function (speed: number, demand: number, step: number) {
	const limit = speed * (demand - speed) < 0 ? step * 1.6 : step;
	return speed + clamp(demand - speed, -limit, limit);
};

const seekRate = function (rate: number, error: number, max: number, accel: number, dt: number) {
	const braking = accel * 1.6;
	const desired = Math.sign(error) * Math.min(max, Math.sqrt(2 * braking * Math.abs(error)));
	const next = motor(rate, desired, accel * dt);
	// Only settle inside the final tick. A rapidly reversing operator cannot
	// stop the turret by momentarily passing the reticle over the barrel.
	return Math.abs(rate) < braking * dt * 2 && Math.abs(error) < Math.abs(next * dt) ? error / dt : next;
};

const rotate = function (driver: Driver, input: Control, dt: number, piloted: boolean) {
	const u = driver.unit;
	const spec = specs[u.kind];
	const infantry = u.kind === 'soldier';
	// A rifleman turns and strafes with the sight, without turret inertia.
	if (piloted && infantry) {
		u.hull = u.yaw = angle(input.yaw);
		u.pitch = clamp(input.pitch, minPitch, maxPitch);
		u.turnRate = u.slewRate = driver.pitchRate = 0;
		return;
	}
	const flying = u.kind === 'heli';
	const turn = spec.turn * (1 - .28 * Math.abs(u.speed) / Math.max(1, spec.speed));
	const windup = piloted ? pilotWindup[u.kind] : undefined;
	const friction = windup?.hull ? spec.turn / windup.hull : spec.turn * (infantry ? 9 : 2.1);
	u.turnRate = infantry || flying
		? seekRate(u.turnRate, angle(input.yaw - u.hull), turn, friction, dt)
		: motor(u.turnRate, input.steer * turn, friction * dt);
	u.hull = angle(u.hull + u.turnRate * dt);

	const twist = angle(u.yaw - u.hull);
	const desired = clamp(angle(input.yaw - u.hull), -spec.arc, spec.arc);
	input.yaw = angle(u.hull + desired);
	input.pitch = clamp(input.pitch, minPitch, maxPitch);
	const error = spec.arc === Math.PI ? angle(desired - twist) : desired - twist;
	const accel = windup ? spec.slew / windup.aim : spec.slew * (infantry ? 15 : 2.8);
	u.slewRate = seekRate(u.slewRate, error, spec.slew, accel, dt);
	u.yaw = angle(u.yaw + u.slewRate * dt);
	if (Math.abs(angle(u.yaw - u.hull)) > spec.arc) {
		u.yaw = angle(u.hull + Math.sign(angle(u.yaw - u.hull)) * spec.arc);
		u.slewRate = u.turnRate;
	}
	driver.pitchRate = seekRate(driver.pitchRate, input.pitch - u.pitch, spec.slew * .77, accel, dt);
	u.pitch = clamp(u.pitch + driver.pitchRate * dt, minPitch, maxPitch);
};

export const drive = function (driver: Driver, input: Control, dt: number, piloted: boolean) {
	const u = driver.unit;
	const spec = specs[u.kind];
	rotate(driver, input, dt, piloted);
	if (u.kind === 'turret') return;
	const stride = input.brake ? 0 : input.throttle;
	const step = spec.accel * dt * (input.brake ? 2 : 1);
	const forwardX = Math.sin(u.hull);
	const forwardZ = -Math.cos(u.hull);
	if (u.kind === 'heli' || u.kind === 'soldier') {
		const strafe = input.brake ? 0 : input.steer;
		const speed = spec.speed / Math.max(1, Math.hypot(stride, strafe));
		u.vx = motor(u.vx, (forwardX * stride - forwardZ * strafe) * speed, step);
		u.vz = motor(u.vz, (forwardZ * stride + forwardX * strafe) * speed, step);
		u.speed = Math.hypot(u.vx, u.vz);
		if (u.kind === 'heli') driver.climb = motor(driver.climb, clamp(input.lift, -1, 1) * 15, 14 * dt);
	} else {
		// The legs or tracks, not the gun bearing, determine direction.
		u.speed = motor(u.speed, spec.speed * stride * (stride < 0 ? .55 : 1), step);
		u.vx = forwardX * u.speed;
		u.vz = forwardZ * u.speed;
	}
	u.x += u.vx * dt;
	u.z += u.vz * dt;
	u.y += driver.climb * dt;
};

const separate = function (a: Unit, b: Unit) {
	if (a.kind === 'heli' && b.kind !== 'heli' || b.kind === 'heli' && a.kind !== 'heli') return;
	if (Math.abs(a.y - b.y) > 6) return;
	const dx = b.x - a.x;
	const dz = b.z - a.z;
	const ar = specs[a.kind].radius;
	const br = specs[b.kind].radius;
	const d2 = dx * dx + dz * dz;
	if (d2 >= (ar + br) ** 2) return;
	const d = Math.sqrt(d2);
	const gap = ar + br - d;
	const x = d ? dx / d : 1;
	const z = d ? dz / d : 0;
	const share = a.kind === 'turret' ? 0 : b.kind === 'turret' ? 1 : br / (ar + br);
	a.x -= x * gap * share;
	a.z -= z * gap * share;
	b.x += x * gap * (1 - share);
	b.z += z * gap * (1 - share);
};

const constrain = function (battle: Battle, driver: Driver, dt: number) {
	const u = driver.unit;
	const radius = specs[u.kind].radius;
	const { ground, covers, map } = u.terrain;
	const boundary = map.boundary - radius;
	const x = u.x;
	const z = u.z;
	u.x = clamp(u.x, -boundary, boundary);
	u.z = clamp(u.z, -boundary, boundary);
	const resolve = function (cover: { x: number; z: number; top: number; r: number }) {
		if (u.kind === 'heli' && u.y >= cover.top) return;
		const dx = u.x - cover.x;
		const dz = u.z - cover.z;
		const r = radius + cover.r;
		if (dx * dx + dz * dz >= r * r) return;
		if (u.kind === 'heli' && u.y - dt * driver.climb >= cover.top) {
			u.y = cover.top;
			driver.climb = 0;
		} else {
			const distance = Math.hypot(dx, dz);
			const scale = distance ? r / distance : 0;
			u.x = cover.x + (distance ? dx * scale : r);
			u.z = cover.z + dz * scale;
		}
	};
	for (const cover of covers) resolve(cover);
	if (u.kind !== 'heli' && u.kind !== 'turret') {
		for (const wreck of u.terrain.wreckIndex.near(u, radius)) {
			if (!wreck.integrity) continue;
			if (canCrush(u.kind) && wreck.parts.some(p =>
				(p.x - u.x) * u.vx + (p.z - u.z) * u.vz > 0 &&
				(u.x - p.x) ** 2 + (u.z - p.z) ** 2 < (radius + p.r) ** 2)) {
				collapse(battle, wreck, u);
				u.speed *= .7;
				u.vx *= .7;
				u.vz *= .7;
			} else {
				for (const part of wreck.parts) resolve(part);
			}
		}
	}
	if (x !== u.x || z !== u.z) {
		const projected = (u.x - x) * u.vx + (u.z - z) * u.vz;
		const carry = clamp(1 + projected / Math.max(.0001, dt * u.speed * u.speed), 0, 1);
		u.vx *= carry;
		u.vz *= carry;
		u.speed *= carry;
	}
	const surface = ground(u.x, u.z);
	if (u.kind !== 'heli') u.y = surface;
	else {
		const height = clamp(u.y, surface + 16, surface + 125);
		if (height !== u.y) driver.climb = 0;
		u.y = height;
	}
};

export const settle = function (battle: Battle, drivers: readonly Driver[], dt: number) {
	for (const driver of drivers) {
		const a = driver.unit;
		if (a.hp <= 0) continue;
		for (const other of drivers) {
			const b = other.unit;
			if (b.hp > 0 && b.id > a.id) separate(a, b);
		}
		constrain(battle, driver, dt);
	}
};
