import { MathUtils, Vector3 } from 'three';
import { cloaked, combatStats, forward, hostile } from './combat-stats';
import type { Battle, Helm, Vessel } from './types';

const { clamp, damp } = MathUtils;

const guardPost = function (battle: Battle) {
	if (battle.order !== 'guard') return;
	return battle.ships.find(s => s.side === 'ally' && (s.destination || s.hull === 'station') && s.hp > 0);
};

export const acquire = function (battle: Battle, ship: Vessel, leader: Vessel | undefined) {
	const wing = ship.side === 'fleet' && ship !== leader;
	const asset = guardPost(battle);
	const guard = wing ? asset : undefined;
	// Attackers tracking a guarded ship can be drawn off by a closer hull.
	// Once committed to a warship they stay on it. Missiles keep their original locks.
	const screened = asset && ship.side === 'enemy' && ship.target === asset.id;
	const preferred = wing && battle.order === 'focus' ? leader?.target : ship.target;
	let nearest: Vessel | undefined;
	let best = Infinity;
	for (const contact of battle.ships) {
		if (contact.hp <= 0 || !hostile(ship, contact) || cloaked(contact)) continue;
		if (!guard && !screened && contact.id === preferred) {
			nearest = contact;
			break;
		}
		const score = contact.position.distanceToSquared(guard?.position ?? ship.position)
			* (guard && contact.target === guard.id ? .4 : 1);
		if (score < best) {
			best = score;
			nearest = contact;
		}
	}
	ship.target = nearest?.id ?? null;
	return nearest;
};

const stationKeeping = function (ship: Vessel, goal: Vector3, stopAt: number, speed: number) {
	const delta = goal.clone().sub(ship.position);
	return {
		yaw: Math.atan2(-delta.x, -delta.z),
		pitch: Math.atan2(delta.y, Math.hypot(delta.x, delta.z)),
		throttle: clamp((delta.length() - stopAt) / speed, 0, 1),
	};
};

const course = function (
	battle: Battle, ship: Vessel, leader: Vessel | undefined, target: Vessel | undefined,
	speed: number, wing: number,
) {
	if (ship.destination) {
		if (ship.position.distanceToSquared(ship.destination) < .5) return;
		return stationKeeping(ship, ship.destination, 0, speed);
	}

	const commanded = ship.side === 'fleet' && ship !== leader;
	const guard = commanded && guardPost(battle);
	if (guard) {
		// Cover the convoy's route, or put the wing on the threatened side of a station.
		const slot = guard.position.clone();
		if (guard.destination) {
			slot.addScaledVector(forward(guard), wing === 2 ? 37 : 24);
		} else if (target) {
			slot.addScaledVector(target.position.clone().sub(guard.position).normalize(), 28);
		}
		const side = wing === 2 ? 0 : wing === 0 ? 16 : -16;
		slot.x += Math.cos(guard.yaw) * side;
		slot.z -= Math.sin(guard.yaw) * side;
		if (slot.distanceToSquared(ship.position) > 64 || !target) return stationKeeping(ship, slot, 0, speed);
		return { ...stationKeeping(ship, target.position, 0, speed), throttle: 0 };
	}
	if (commanded && leader && battle.order === 'escort') {
		const slot = leader.position.clone().addScaledVector(forward(leader), wing < 2 ? -8 : -24);
		if (wing < 2) {
			const spread = (leader.length + ship.length) * (wing === 0 ? 1 : -1);
			slot.x += Math.cos(leader.yaw) * spread;
			slot.z -= Math.sin(leader.yaw) * spread;
		}
		if (slot.distanceTo(ship.position) > 9) return stationKeeping(ship, slot, 0, speed);
		if (target) return { ...stationKeeping(ship, target.position, 0, speed), throttle: 0 };
		return { yaw: leader.yaw, pitch: leader.pitch, throttle: 0 };
	}

	if (!target) return;
	const pursuit = stationKeeping(ship, target.position, 35, speed * 1.5);
	if (ship === leader || (commanded && battle.order === 'focus')) return pursuit;
	if (commanded && battle.order === 'hold') return { ...pursuit, throttle: 0 };

	// Alternate flanking directions. Close to the target a ship turns broadside,
	// exposing a fresh shield arc and keeping its turrets on target between salvos.
	const distance = ship.position.distanceTo(target.position);
	const broadside = clamp((58 - distance) / 34, 0, 1);
	const phase = ship.id * 1.7 + battle.time * .21;
	return {
		yaw: pursuit.yaw + (ship.id % 2 ? 1 : -1) * (broadside * 1.45 + .2),
		pitch: pursuit.pitch + .25 * Math.sin(phase),
		throttle: .58 + .42 * pursuit.throttle,
	};
};

export const navigate = function (
	battle: Battle, ship: Vessel, leader: Vessel | undefined, target: Vessel | undefined,
	input: Helm, dt: number, wing: number,
) {
	if (ship.hull === 'station') return;
	const stats = combatStats(ship.hull, ship.faction);
	const manual = ship === leader && !battle.auto;
	let turn = -input.turn;
	let pitch = input.pitch;
	if (manual) {
		ship.throttle = clamp(ship.throttle + input.throttle * dt * .9, -.4, 1);
	} else {
		const goal = course(battle, ship, leader, target, stats.speed, wing);
		const angle = (goal?.yaw ?? ship.yaw) - ship.yaw;
		const heading = Math.atan2(Math.sin(angle), Math.cos(angle));
		turn = clamp(heading * 3, -1, 1);
		pitch = clamp(((goal?.pitch ?? ship.pitch) - ship.pitch) * 3, -1, 1);
		ship.throttle = (goal?.throttle ?? 0) * clamp(1.55 - Math.abs(heading), .08, 1);
	}

	const engines = ship.systems.engines;
	const drive = engines < .2 ? 0 : .48 + engines * .52;
	const power = ship.power === 'engines' ? 1.35 : ship.power === 'balanced' ? 1 : .86;
	const agility = stats.turn * power * (.36 + .64 * drive);
	// The hull carries momentum after the helm returns to neutral. Large ships
	// have to commit to a turn earlier and drift farther under reverse thrust.
	const steering = 3.45 * stats.response;
	ship.yawRate = damp(ship.yawRate, turn * agility, steering, dt);
	ship.pitchRate = damp(ship.pitchRate, pitch * agility * .8, steering, dt);
	ship.yaw += ship.yawRate * dt;
	ship.pitch = clamp(ship.pitch + ship.pitchRate * dt, -1.45, 1.45);
	ship.bank = damp(ship.bank, ship.yawRate * .49, 2 * stats.response, dt);

	const boost = ship === leader && input.boost && ship.boost > 0 && drive > 0;
	if (boost) ship.boost = Math.max(0, ship.boost - dt / 4);
	else if (ship !== leader || !input.boost) ship.boost = Math.min(1, ship.boost + dt * power / 11);
	const speed = (boost ? 2 : ship.throttle) * stats.speed * drive * power;
	ship.speed = damp(ship.speed, speed, stats.response * (boost ? 1.6 : 1), dt);
	ship.position.addScaledVector(forward(ship), ship.speed * dt);
};

// Soft hull separation prevents overlapping shield bubbles at close quarters.
// Fixed installations stay on station even if a larger fleet pins them in.
export const separate = function (ships: readonly Vessel[]) {
	for (const [i, ship] of ships.entries()) {
		if (ship.hp <= 0) continue;
		for (let j = i + 1; j < ships.length; j++) {
			const other = ships[j];
			if (!other || other.hp <= 0) continue;
			const spacing = (ship.length + other.length) * .55;
			const distance = ship.position.distanceTo(other.position);
			if (distance >= spacing || (ship.hull === 'station' && other.hull === 'station')) continue;
			const delta = distance > 0 ? ship.position.clone().sub(other.position).normalize() : new Vector3(1, 0, 0);
			const weight = ship.hull === 'station' ? 0 : other.hull === 'station' ? 1 : other.length / (ship.length + other.length);
			ship.position.addScaledVector(delta, (spacing - distance) * weight);
			other.position.addScaledVector(delta, (spacing - distance) * (weight - 1));
		}
	}
};
