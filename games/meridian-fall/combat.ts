import { Euler, Quaternion, Vector3 } from 'three';
import { acquire, navigate, separate } from './combat-helm';
import { abilityCooldown, beamCost, canFire, cloaked, combatStats, facing, forward, weaponRate } from './combat-stats';
import type { Battle, Facing, Helm, System, Target, Torpedo, Vessel } from './types';

export { abilityName, abilityCooldown, beamCost, beamRange, torpedoRange, combatStats, createVessel, canFire, facing } from './combat-stats';

const arcs: readonly Facing[] = ['fore', 'aft', 'port', 'starboard'];
const systems: readonly System[] = ['engines', 'shields', 'weapons'];

const recharge = function (ship: Vessel, dt: number) {
	for (const key of systems) {
		const rate = ship.repair === key ? .055 : ship.repair === 'balanced' ? .012 : 0;
		ship.systems[key] = Math.min(1, ship.systems[key] + dt * rate);
	}
	const shields = ship.systems.shields;
	const power = ship.power === 'shields' ? 1.8 : ship.power === 'balanced' ? 1 : .7;
	for (const arc of arcs) {
		ship.shieldDelay[arc] = Math.max(0, ship.shieldDelay[arc] - dt);
		if (ship.shieldDelay[arc] === 0 && shields >= .2) {
			ship.shields[arc] = Math.min(ship.maxShield, ship.shields[arc] + dt * ship.maxShield * .035 * shields * power);
		}
	}

	const cycle = dt * weaponRate(ship);
	ship.charge = Math.min(1, ship.charge + cycle * .14);
	ship.beamDelay = Math.max(0, ship.beamDelay - cycle);
	ship.reload = Math.max(0, ship.reload - cycle);
	ship.cooldown = Math.max(0, ship.cooldown - dt);
	ship.active = Math.max(0, ship.active - dt);
};

const activate = function (battle: Battle, ship: Vessel) {
	const union = ship.faction === 'union';
	if (union) {
		for (const arc of arcs) ship.shields[arc] = Math.min(ship.maxShield, ship.shields[arc] + ship.maxShield * .6);
	}
	ship.active = ship.faction === 'crown' ? 6 : 4;
	ship.cooldown = abilityCooldown;
	battle.events.push({ kind: 'ability', target: ship.id });
};

const impactPoint = function (ship: Vessel, from: Vector3, shield: boolean) {
	const incoming = from.clone().sub(ship.position).normalize();
	const rotation = new Quaternion().setFromEuler(new Euler(ship.pitch, ship.yaw, ship.bank, 'YXZ'));
	const radii = ship.hull === 'station' ? new Vector3(.6, .6, .6) : new Vector3(.55, .31, .64);
	const local = incoming.clone().applyQuaternion(rotation.invert()).divide(radii);
	const radius = (shield ? 1 : .65) * ship.length / (local.length() || 1);
	return incoming.multiplyScalar(radius).add(ship.position);
};

const incidental: Record<Facing, System> = { fore: 'weapons', aft: 'engines', port: 'shields', starboard: 'shields' };

const damage = function (battle: Battle, ship: Vessel, from: Vector3, amount: number, system: Target, heavy: boolean) {
	const arc = facing(ship, from);
	const shield = ship.shields[arc] > 0 && ship.systems.shields >= .2;
	ship.shieldDelay[arc] = 6;
	// Resolve the shield cost in shield units and only spill the excess raw
	// energy through. Torpedoes punch harder against a bare hull than a screen.
	let remaining = amount;
	if (shield) {
		const barrier = ship.faction === 'union' && ship.active > 0 ? .5 : 1;
		const power = ship.power === 'shields' ? .72 : ship.power === 'balanced' ? 1 : 1.13;
		const cost = (heavy ? .65 : 1.35) * power * barrier;
		const drained = Math.min(amount * cost, ship.shields[arc]);
		ship.shields[arc] -= drained;
		remaining = Math.max(0, amount - drained / cost);
	}

	const opening = heavy ? remaining : remaining * .78;
	const precise = system !== 'hull';
	const component = precise ? system : incidental[arc];
	const wear = precise ? (opening + amount * .05) / (ship.maxHp * .25) : opening / ship.maxHp;
	const previous = ship.systems[component];
	ship.systems[component] = Math.max(0, previous - wear);
	ship.hp = Math.max(0, ship.hp - opening * (precise ? .64 : 1));
	if (ship.systems[component] < .2 && previous >= .2) {
		battle.events.push({ kind: 'disabled', target: ship.id, system: component });
	}
	const point = impactPoint(ship, from, shield);
	const breach = shield && (ship.shields[arc] === 0 || ship.systems.shields < .2);
	battle.events.push({ kind: 'hit', target: ship.id, point, shield, breach, heavy });
	if (ship.hp === 0) battle.events.push({ kind: 'destroy', target: ship.id });
};

const missileSpeed = 38;
const hitRadius = function (target: Vessel) { return target.length * .43; };

export const incoming = function (battle: Battle, ship: Vessel) {
	let count = 0, seconds = Infinity;
	let arc: Facing | undefined;
	for (const shot of battle.torpedoes) {
		if (shot.target !== ship.id) continue;
		count++;
		const offset = shot.position.clone().sub(ship.position);
		const distance = offset.length() - hitRadius(ship);
		const closing = missileSpeed + forward(ship).dot(offset.normalize()) * ship.speed;
		const eta = Math.max(0, distance / closing);
		if (eta >= seconds) continue;
		seconds = eta;
		arc = facing(ship, shot.position);
	}
	return arc ? { arc, seconds, count } : undefined;
};

const intercept = function (at: Vector3, target: Vessel) {
	const delta = target.position.clone().sub(at);
	const lead = delta.length() / missileSpeed;
	return delta.addScaledVector(forward(target), target.speed * lead).normalize();
};

const track = function (battle: Battle, shot: Torpedo, dt: number) {
	const target = battle.ships.find(ship => ship.id === shot.target);
	shot.life -= dt;
	if (!target || shot.life <= 0 || target.hp <= 0 || cloaked(target)) return false;
	const direction = intercept(shot.position, target);
	shot.velocity.lerp(direction.multiplyScalar(missileSpeed), Math.min(1, 5 * dt)).setLength(missileSpeed);
	const step = shot.velocity.clone().multiplyScalar(dt);
	const radius = hitRadius(target);
	const offset = target.position.clone().sub(shot.position);
	const progress = Math.min(1, Math.max(0, offset.dot(step) / (step.lengthSq() || 1)));
	if (offset.addScaledVector(step, -progress).lengthSq() <= radius * radius) {
		damage(battle, target, shot.position, shot.damage, shot.system, true);
		return false;
	}
	shot.position.add(step);
	return true;
};

const fire = function (battle: Battle, ship: Vessel, target: Vessel, input: Helm) {
	const solution = canFire(ship, target);
	if (!solution.beam && !solution.torpedo) return;
	const player = ship.id === battle.player;
	const profile = combatStats(ship.hull, ship.faction);
	const power = ship.side === 'enemy' ? battle.difficulty : 1;
	const system = player || (ship.side === 'fleet' && battle.order === 'focus') ? battle.system : 'hull';
	if ((input.fire || !player) && solution.beam && ship.beamDelay === 0 && ship.charge >= beamCost) {
		ship.charge -= beamCost;
		ship.beamDelay = player ? .48 : 1.04 + (ship.id % 3) * .09;
		battle.events.push({ kind: 'beam', source: ship.id, target: target.id });
		damage(battle, target, ship.position, profile.beam * power, system, false);
	}
	if ((input.torpedo || !player) && solution.torpedo && ship.reload === 0 && target.hp > 0) {
		ship.reload = profile.reload * (player ? 1 : 1.35);
		const bearing = ship.hull === 'station' ? target.position.clone().sub(ship.position).normalize() : forward(ship);
		const position = ship.position.clone().addScaledVector(bearing, ship.length * .43);
		battle.torpedoes.push({
			position, velocity: intercept(position, target).multiplyScalar(missileSpeed),
			life: 5.3, source: ship.id, target: target.id, damage: profile.torpedo * power, system,
		});
		battle.events.push({ kind: 'launch', source: ship.id, target: target.id });
	}
};

const command = function (battle: Battle) {
	const current = battle.ships.find(ship => ship.id === battle.player && ship.hp > 0);
	if (current) return current;
	const next = battle.ships.find(ship => ship.side === 'fleet' && ship.hp > 0);
	if (next) {
		battle.player = next.id;
		battle.auto = true;
	}
	return next;
};

export const stepCombat = function (battle: Battle, input: Helm, dt: number) {
	const leader = command(battle);
	if (battle.order === 'guard' && !battle.ships.some(s => s !== leader && s.side === 'fleet' && s.hp > 0)) battle.order = 'focus';
	if (input.turn || input.pitch || input.throttle) battle.auto = false;
	for (const ship of battle.ships) {
		if (ship.hp <= 0) continue;
		recharge(ship, dt);
		if (ship.cooldown > 0 || ship.hull === 'station' || (ship.hull === 'transport' && ship.faction !== 'choir')) continue;
		// A screening Choir wing must stay visible to draw locks.
		if (battle.order === 'guard' && ship !== leader && ship.side === 'fleet' && ship.faction === 'choir') continue;
		const threatened = arcs.some(arc => ship.shields[arc] <= ship.maxShield * .45 && ship.shieldDelay[arc] > 0);
		if (ship === leader ? input.ability : threatened) activate(battle, ship);
	}

	if (leader) acquire(battle, leader, leader);
	let wing = 0;
	for (const ship of battle.ships) {
		if (ship.hp <= 0) continue;
		const target = acquire(battle, ship, leader);
		navigate(battle, ship, leader, target, input, dt, wing);
		if (ship.side === 'fleet' && ship !== leader) wing++;
	}
	separate(battle.ships);
	for (const ship of battle.ships) {
		if (ship.hp <= 0 || ship.target === null) continue;
		const target = battle.ships.find(other => other.id === ship.target);
		if (target) fire(battle, ship, target, input);
	}
	battle.torpedoes = battle.torpedoes.filter(shot => track(battle, shot, dt));
	command(battle);
};
