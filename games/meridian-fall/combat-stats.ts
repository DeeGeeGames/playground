import { Vector3 } from 'three';
import type { Faction, Facing, Hull, Spawn, Vessel } from './types';

export const abilityName: Readonly<Record<Faction, string>> = {
	union: 'Breakwater',
	crown: 'Redline',
	choir: 'Veil',
};

export const beamRange = 95;
export const torpedoRange = 145;
export const beamCost = .14;
export const abilityCooldown = 30;

export const weaponRate = function (ship: Vessel, active = ship.active) {
	const weapons = ship.systems.weapons;
	const supply = ship.power === 'weapons' ? 1.4 : ship.power === 'balanced' ? 1 : .85;
	const overdrive = ship.faction === 'crown' && active > 0 ? 2 : 1;
	return overdrive * supply * (weapons < .2 ? 0 : .5 + weapons * .5);
};

// Reload is measured in weapon cycles. Redline can end before the next round.
export const reloadSeconds = function (ship: Vessel) {
	const rate = weaponRate(ship, 0);
	if (!rate) return Infinity;
	const normal = ship.reload / rate;
	return ship.faction === 'crown' ? Math.max(normal / 2, normal - ship.active) : normal;
};

interface Profile {
	length: number;
	hp: number;
	shield: number;
	speed: number;
	turn: number;
	response: number;
	beam: number;
	torpedo: number;
	reload: number;
}

const variants = function (frame: Profile): Readonly<Record<Faction, Readonly<Profile>>> {
	return {
		union: frame,
		crown: {
			...frame,
			shield: Math.round(frame.shield * .8),
			speed: frame.speed * 1.15,
			torpedo: frame.torpedo * 1.2,
		},
		choir: {
			...frame,
			hp: Math.round(frame.hp * .82),
			shield: Math.round(frame.shield * 1.24),
			beam: frame.beam * 1.2,
		},
	};
};

const profiles = {
	corvette: variants({ length: 6, hp: 78, shield: 31, speed: 15, turn: .91, response: 1.55, beam: 4.4, torpedo: 10, reload: 5 }),
	destroyer: variants({ length: 9, hp: 135, shield: 43, speed: 10, turn: .49, response: .87, beam: 3.1, torpedo: 36, reload: 4 }),
	frigate: variants({ length: 7, hp: 110, shield: 36, speed: 12, turn: .69, response: 1.2, beam: 3.3, torpedo: 17, reload: 4.5 }),
	cruiser: variants({ length: 10, hp: 170, shield: 52, speed: 8.6, turn: .37, response: .66, beam: 4.6, torpedo: 26, reload: 5 }),
	dreadnought: variants({ length: 15, hp: 290, shield: 84, speed: 6.2, turn: .235, response: .46, beam: 7, torpedo: 40, reload: 6 }),
	station: variants({ length: 23, hp: 450, shield: 115, speed: 0, turn: 0, response: 0, beam: 7, torpedo: 34, reload: 6 }),
	transport: variants({ length: 11, hp: 110, shield: 42, speed: 6, turn: .42, response: .74, beam: 0, torpedo: 0, reload: 0 }),
};

export const combatStats = function (hull: Hull, faction: Faction) {
	return profiles[hull][faction];
};

const arcs = function (value: number) {
	return { fore: value, aft: value, port: value, starboard: value };
};

export const createVessel = function (id: number, spec: Spawn): Vessel {
	const profile = combatStats(spec.hull, spec.faction);
	return {
		...spec, id,
		position: spec.position.clone(),
		length: profile.length, hp: profile.hp, maxHp: profile.hp,
		shields: arcs(profile.shield), maxShield: profile.shield, shieldDelay: arcs(0),
		systems: { engines: 1, weapons: 1, shields: 1 },
		power: 'balanced', repair: 'balanced',
		pitch: 0, bank: 0, yawRate: 0, pitchRate: 0, throttle: profile.speed ? .6 : 0, speed: 0,
		charge: 1, beamDelay: 0, reload: 0, cooldown: 0, active: 0, boost: 1, target: null,
	};
};

export const forward = function (ship: Vessel): Vector3 {
	const horizontal = -Math.cos(ship.pitch);
	return new Vector3(Math.sin(ship.yaw) * horizontal, Math.sin(ship.pitch), Math.cos(ship.yaw) * horizontal);
};

export const facing = function (ship: Vessel, point: Vector3): Facing {
	const delta = point.clone().sub(ship.position);
	const bow = delta.dot(forward(ship));
	const side = delta.x * Math.cos(ship.yaw) - delta.z * Math.sin(ship.yaw);
	if (Math.abs(bow) >= Math.abs(side)) return bow >= 0 ? 'fore' : 'aft';
	return side > 0 ? 'starboard' : 'port';
};

export const cloaked = function (ship: Vessel) {
	return ship.faction === 'choir' && ship.active > 0;
};

export const hostile = function (ship: Vessel, target: Vessel) {
	return (ship.side === 'enemy') !== (target.side === 'enemy');
};

export const beamAngle = 115 * Math.PI / 180;
const beamArc = Math.cos(beamAngle);
export const torpedoAngle = 48 * Math.PI / 180;
const torpedoArc = Math.cos(torpedoAngle);

// Firing solution only. Recharge/reload timers are independent of tracking.
export const canFire = function (ship: Vessel, target: Vessel) {
	if (!hostile(ship, target) || target.hp <= 0 || ship.hp <= 0 || cloaked(target)
		|| ship.systems.weapons < .2 || ship.hull === 'transport') return { beam: false, torpedo: false };
	const delta = target.position.clone().sub(ship.position);
	const distance = delta.length();
	const aim = ship.hull === 'station' ? 1 : delta.normalize().dot(forward(ship));
	return { beam: distance <= beamRange && aim >= beamArc, torpedo: distance <= torpedoRange && aim >= torpedoArc };
};
