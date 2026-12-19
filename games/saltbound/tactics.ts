import { launch, random } from './arsenal';
import { aimPoint, along, angle, approach, bearing, clamp, detour, distance, move, visible } from './field';
import type { Enemy, Point, Sim, Unit, Weapon } from './types';

export const profiles = {
	tank:   { height: 4,  radius: 4, hp: 60,   speed: 16, range: 220, damage: 15, delay: 3.5, weapon: 'rotary' },
	turret: { height: 6,  radius: 4, hp: 75,   speed: 0,  range: 325, damage: 21, delay: 4,   weapon: 'railgun' },
	drone:  { height: 4,  radius: 4, hp: 44,   speed: 25, range: 180, damage: 10, delay: 2.3, weapon: 'rotary' },
	light:  { height: 11, radius: 4, hp: 130,  speed: 19, range: 210, damage: 18, delay: 2.7, weapon: 'rotary' },
	medium: { height: 14, radius: 5, hp: 230,  speed: 14, range: 250, damage: 27, delay: 3.1, weapon: 'plasma' },
	heavy:  { height: 17, radius: 6, hp: 340,  speed: 11, range: 290, damage: 31, delay: 3.65, weapon: 'railgun' },
	boss:   { height: 22, radius: 8, hp: 1030, speed: 13, range: 375, damage: 39, delay: 3.35, weapon: 'plasma' },
} satisfies Record<Enemy, { height: number; radius: number; hp: number; speed: number; range: number; damage: number; delay: number; weapon: Weapon }>;

const acquire = function (sim: Sim, unit: Unit) {
	if (unit.team === 'ally' && sim.order === 'engage') {
		const priority = sim.designated ?? sim.target;
		if (priority && priority.hp > 0) return priority;
	}
	let chosen: Unit | null = null;
	let best = Infinity;
	for (const other of sim.units) {
		if (other.hp <= 0 || other.kind === 'tower' && other !== sim.tower ||
			(other.team === 'hostile') === (unit.team === 'hostile')) continue;
		const weight = other.kind === 'tower' ? .38 : other.team === 'ally' ? 1.25 : 1;
		const score = distance(unit, other) * weight + (visible(sim, aimPoint(unit), aimPoint(other)) ? 0 : 140);
		if (score >= best) continue;
		chosen = other;
		best = score;
	}
	return chosen;
};

const destination = function (sim: Sim, unit: Unit, range: number, clear: boolean): Point {
	if (unit.team === 'ally') {
		if (sim.order === 'guard') return sim.guard;
		if (sim.order === 'follow' || !unit.target) return along(sim.player, sim.player.hull - Math.PI / 2, 19);
	}
	const target = unit.target;
	if (!target) return unit;
	if (!clear || distance(unit, target) > range * .64) return target;
	const side = unit.id % 2 === 0 ? 1 : -1;
	const heading = bearing(target, unit);
	// Light units circle; assault frames close slowly, forcing the pilot off a firing line.
	const skirmisher = unit.kind === 'light' || unit.kind === 'drone' || unit.kind === 'tank';
	const radius = range * (skirmisher ? .45 : .27);
	return along(target, heading + (skirmisher ? side * .52 : 0), radius);
};

const drive = function (sim: Sim, unit: Unit, dt: number, goal: Point, speed: number) {
	if (unit.repath <= 0) {
		unit.waypoint = detour(sim, unit, goal);
		unit.repath = .85 + random(sim) * .6;
	}
	if (unit.waypoint && distance(unit, unit.waypoint) < 3 && distance(unit.waypoint, goal) > 3) {
		unit.waypoint = null;
		unit.repath = Math.min(.22, unit.repath);
	}
	const dest = unit.waypoint ?? goal;
	const turn = angle(bearing(unit, dest) - unit.hull);
	const pace = unit.legs === 0 ? speed * .38 : speed;
	const desired = distance(unit, goal) < 3 || Math.abs(turn) > 1.3 ? 0 : pace * Math.max(.25, Math.cos(turn));
	if (distance(unit, goal) > 2) unit.hull = angle(unit.hull + clamp(turn, -1.9 * dt, 1.9 * dt));
	unit.speed = approach(unit.speed, desired, speed * 2.5 * dt);
	move(sim, unit, along(unit, unit.hull, unit.speed * dt));
};

const attack = function (sim: Sim, unit: Unit, target: Unit) {
	if (unit.kind === 'tower') return;
	const profile = profiles[unit.kind];
	const allied = unit.team === 'ally';
	const boss = unit.kind === 'boss';
	const enraged = boss && unit.hp < unit.maxHp * .5;
	const salvo = boss && unit.left > 0 && unit.right > 0 && unit.attack % 3 === 2;
	const weapon = salvo ? 'missiles' : profile.weapon;
	const side = unit.left === 0 ? 1 : unit.right === 0 ? -1 : unit.attack % 2 === 0 ? 1 : -1;
	const from = { ...along(unit, unit.yaw + Math.PI / 2, side * unit.radius * .7), y: unit.y + unit.height * .64 };
	const speed = allied ? 175 : salvo ? 72 : weapon === 'railgun' ? 134 : 95;
	const travel = distance(unit, target) / speed;
	const error = (allied ? .006 : .024) * distance(unit, target) + .7;
	const lead = allied ? .88 : boss ? .76 : .43;
	const intercept = along(target, target.hull, travel * target.speed * lead);
	const to = { x: intercept.x + error * (random(sim) * 2 - 1),
		y: target.y + target.height * (.18 + random(sim) * .63),
		z: intercept.z + error * (random(sim) * 2 - 1) };
	const tubes = salvo ? 3 : 1;
	const damage = allied ? (sim.loadout.wingVeteran ? 35 : 28) : profile.damage * (salvo ? 1.32 : 1);
	for (let i = 0; i < tubes; i++) {
		launch(sim, unit, from, to, weapon, speed, damage / tubes, salvo ? target : null, i - 1);
	}
	sim.events.push({ kind: 'fire', source: unit, from, to, weapon, mount: side === 1 ? 1 : 0 });
	unit.attack++;
	unit.recoil = 1;
	const disabled = Number(unit.left === 0) + Number(unit.right === 0);
	unit.cooldown = (allied ? 2.2 : profile.delay * (enraged ? .74 : 1)) * (1 + .47 * disabled);
	unit.charge = 0;
};

export const think = function (sim: Sim, unit: Unit, dt: number) {
	if (unit.kind === 'tower' || unit === sim.player) return;
	const profile = profiles[unit.kind];
	if (unit.kind === 'drone') unit.y = 24 + 3 * Math.sin(sim.time + unit.id);
	unit.repath -= dt;
	if ((unit.target && unit.target.hp <= 0 || unit.repath <= 0) && unit.charge === 0) unit.target = acquire(sim, unit);
	const target = unit.target;
	const range = target ? distance(unit, target) : Infinity;
	const clear = !!target && target.hp > 0 && visible(sim, aimPoint(unit), aimPoint(target));
	if (profile.speed > 0) drive(sim, unit, dt, destination(sim, unit, profile.range, clear), profile.speed);
	else if (unit.repath <= 0) unit.repath = .5;
	const windup = unit.kind === 'boss' ? 1.35 : .88;
	unit.cooldown = Math.max(0, unit.cooldown - dt);
	if (!target || target.hp <= 0) {
		unit.cooldown = Math.max(windup, unit.cooldown);
		unit.charge = 0;
		return;
	}
	const turn = angle(bearing(unit, target) - unit.yaw);
	unit.yaw = angle(unit.yaw + clamp(turn, -dt * 1.88, dt * 1.88));
	unit.pitch = Math.atan2(aimPoint(target).y - aimPoint(unit).y, range);
	if (!clear || Math.abs(turn) > .2 || range > profile.range) {
		unit.cooldown = Math.max(windup, unit.cooldown);
		unit.charge = 0;
		return;
	}
	// A pilot can duck behind cover during the bright charge to interrupt a shot.
	unit.charge = clamp(1 - unit.cooldown / windup, 0, 1);
	if (unit.cooldown === 0) attack(sim, unit, target);
};
