import { advanceProjectiles, createMount, fireControl, frames, random, weapons } from './arsenal';
import { along, angle, approach, bearing, clamp, distance, move } from './field';
import { profiles, think } from './tactics';
import { drive, designate, nextMode } from './systems';
import type { Input, Loadout, Mission, Point, Sim, Stage, Unit } from './types';

export { frames, weapons };

export const idleInput = function (): Input {
	return {
		holdThrottle: false, lockArms: false,
		throttle: 0, steer: 0, lookX: 0, lookY: 0, dx: 0, dy: 0, device: 'mouse',
		brake: false, align: false, zoom: false, vent: false, primary: false, secondary: false,
		missiles: false, command: false, center: false, mark: false, group: false,
	};
};

const unitAt = function (id: number, kind: Unit['kind'], team: Unit['team'], point: Point, yaw: number, hp: number): Unit {
	const { height, radius } = kind === 'tower' ? { height: 18, radius: 6 } : profiles[kind];
	return {
		id, kind, team, height, radius, x: point.x, z: point.z, y: kind === 'drone' ? 24 : 0,
		yaw, hull: yaw, pitch: 0, speed: 0, hp, maxHp: hp, left: 1, right: 1, legs: 1, flash: 0,
		recoil: 0, charge: 0, dead: 0, cooldown: 1, target: null, waypoint: null, repath: 0, attack: 0,
	};
};

const spawn = function (sim: Sim) {
	sim.pending = sim.pending.filter(function (entry) {
		if ((entry.delay ?? 0) > sim.elapsed) return true;
		const enemy = unitAt(sim.nextId++, entry.kind, 'hostile', entry, bearing(entry, sim.player), profiles[entry.kind].hp);
		enemy.cooldown = 1.6 + random(sim) * 2.4;
		move(sim, enemy, entry);
		sim.units.push(enemy);
		return false;
	});
};

export const remainingHostiles = function (sim: Sim) {
	return sim.units.reduce((count, u) => count + Number(u.team === 'hostile' && u.hp > 0), sim.pending.length);
};

const begin = function (sim: Sim, stage: Stage) {
	sim.stage = stage;
	sim.elapsed = 0;
	sim.progress = 0;
	sim.pending = [...stage.wave];
	sim.tower = null;
	if (stage.kind === 'destroy' || stage.kind === 'defend') {
		const hostile = stage.kind === 'destroy';
		sim.tower = unitAt(sim.nextId++, 'tower', hostile ? 'hostile' : 'friendly', stage, 0, hostile ? 185 : 270);
		sim.units.push(sim.tower);
	}
	sim.total = remainingHostiles(sim);
	spawn(sim);
};

export const createSim = function (mission: Mission, loadout: Loadout): Sim {
	const { start } = mission;
	const stage = mission.stages[0];
	if (!stage) throw new Error('A sortie requires an objective');
	const player = unitAt(0, loadout.frame, 'player', start, start.yaw,
		Math.round(frames[loadout.frame].hp * (1 + loadout.armor * .12)));
	const sim: Sim = {
		mission, loadout: { ...loadout }, player, kitReady: !!loadout.kit, eye: { x: start.x, y: player.height * .78, z: start.z },
		units: [player], projectiles: [], events: [], time: 0, status: 'active', reason: '',
		stage, index: 0, elapsed: 0, progress: 0, order: 'follow',
		mounts: [createMount(loadout.guns[0]), createMount(loadout.guns[1]), createMount('missiles', loadout.rack)],
		turnRate: 0, torsoYaw: start.yaw, torsoPitch: 0, sightYaw: start.yaw, sightPitch: 0, centering: false,
		yawRates: { torso: 0, arm: 0 }, pitchRates: { torso: 0, arm: 0 },
		designated: null, markHeld: false, groupHeld: false, shutdown: false, nextArm: 0, chainDelay: 0,
		throttle: 0, heat: 0, vent: 0, zoom: 0, gait: 0, target: null, section: 'core', lock: 0,
		kills: 0, shots: 0, hits: 0, damage: 0, gunnery: new Map(), stalledTime: 0, seed: 2743, nextId: 1, commandHeld: false, lastCall: -10, aligning: false,
		guard: start, tower: null, pending: [], total: 0,
	};
	if (loadout.ally) {
		const wing = unitAt(sim.nextId++, 'medium', 'ally', along(start, start.yaw - Math.PI / 2, 19), start.yaw, loadout.wingVeteran ? 370 : 285);
		move(sim, wing, wing);
		sim.units.push(wing);
	}
	if (mission.conditions === 'stores') for (const m of sim.mounts) m.ammo = Math.round(m.ammo * 1.25);
	begin(sim, stage);
	return sim;
};

const orders = function (sim: Sim, input: Input) {
	if (sim.designated && sim.designated.hp <= 0) sim.designated = null;
	if (input.group && !sim.groupHeld) {
		sim.loadout.fireMode = nextMode(sim.loadout.fireMode);
		sim.chainDelay = 0;
	}
	sim.groupHeld = input.group;
	if (input.command && !sim.commandHeld) {
		const ally = sim.units.find(function (u) { return u.team === 'ally' && u.hp > 0; });
		if (ally) {
			sim.order = sim.order === 'follow' ? 'engage' : sim.order === 'engage' ? 'guard' : 'follow';
			sim.guard = { x: ally.x, z: ally.z };
			ally.repath = 0;
			const message = { engage: 'Hunting your target.', guard: 'Holding here.', follow: 'Back on your wing.' };
			sim.lastCall = sim.time;
			sim.events.push({ kind: 'radio', text: 'Ren   /   ' + message[sim.order] });
		}
	}
	sim.commandHeld = input.command;
};

const objectives = function (sim: Sim, dt: number) {
	const { stage, player, tower } = sim;
	const fallen = stage.kind === 'defend' && tower && tower.hp <= 0;
	if (player.hp <= 0 || fallen) {
		sim.status = 'lost';
		sim.reason = fallen ? 'Defense breached' : 'Core breached';
		return;
	}
	if (stage.kind === 'clear') {
		sim.progress = 1 - remainingHostiles(sim) / Math.max(1, sim.total);
	} else if (stage.kind === 'destroy' && tower) {
		sim.progress = 1 - tower.hp / tower.maxHp;
	} else if (stage.kind === 'defend') {
		sim.progress = sim.elapsed / (stage.duration ?? 40);
	} else {
		const inside = distance(stage, player) <= (stage.radius ?? 30);
		const seconds = stage.duration ?? (stage.kind === 'hold' ? 12 : stage.kind === 'extract' ? 2 : 3);
		const rate = stage.kind === 'scan' && sim.mission.conditions === 'roots' ? 2 : 1;
		sim.progress = Math.max(0, sim.progress + (inside ? 1 : -1) * rate * dt / seconds);
	}
	if (sim.progress < 1 - 1e-8) return;
	sim.progress = 1;
	sim.events.push({ kind: 'objective' });
	const next = sim.mission.stages[sim.index + 1];
	if (!next) {
		sim.status = 'won';
		sim.reason = 'Mission complete';
		return;
	}
	sim.index++;
	begin(sim, next);
};

const tow = function (sim: Sim, unit: Unit, dt: number) {
	if (unit.kind === 'tower') return;
	// The range tugs decelerate before reversing at each end of the lane.
	const pace = profiles[unit.kind].speed;
	if (!unit.waypoint || Math.abs(unit.waypoint.x - unit.x) < .5) {
		unit.waypoint = { x: unit.x < 0 ? 99 : -99, z: unit.z };
	}
	const travel = unit.waypoint.x - unit.x;
	const speed = Math.min(pace, Math.sqrt(60 * Math.abs(travel)));
	unit.speed = approach(unit.speed, Math.sign(travel) * speed, 30 * dt);
	unit.hull = Math.PI / 2;
	unit.yaw = angle(unit.yaw + clamp(angle(bearing(unit, sim.player) - unit.yaw), -dt, dt));
	move(sim, unit, along(unit, unit.hull, unit.speed * dt));
};

const tick = function (sim: Sim, input: Input, dt: number) {
	sim.time += dt;
	sim.elapsed += dt;
	if (sim.pending.length) spawn(sim);
	orders(sim, input);
	if (sim.shutdown) sim.stalledTime += Math.min(sim.vent, dt);
	drive(sim, input, dt);
	for (const unit of sim.units) {
		if (unit.hp <= 0) unit.dead += dt;
		unit.flash = approach(unit.flash, 0, dt * 6);
		unit.recoil = approach(unit.recoil, 0, dt * 5);
	}
	fireControl(sim, input, dt);
	if (input.mark && !sim.markHeld) designate(sim);
	sim.markHeld = input.mark;
	for (const unit of sim.units) {
		if (unit.hp <= 0) continue;
		if (!sim.mission.training) think(sim, unit, dt);
		else if (sim.mission.crossing && unit.team === 'hostile') tow(sim, unit, dt);
	}
	advanceProjectiles(sim, dt);
	objectives(sim, dt);
};

export const stepSim = function (sim: Sim, input: Input, dt: number) {
	sim.events.length = 0;
	if (sim.status !== 'active' || dt <= 0) return;
	const seconds = Math.min(dt, .15);
	const count = Math.ceil(seconds * 40);
	const frame = count > 1 ? { ...input, dx: input.dx / count, dy: input.dy / count } : input;
	for (let i = 0; i < count && sim.status === 'active'; i++) tick(sim, frame, seconds / count);
};
