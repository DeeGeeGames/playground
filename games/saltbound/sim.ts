import { advanceProjectiles, fireControl, frames, random, weapons } from './arsenal';
import { aimPoint, along, angle, approach, bearing, clamp, distance, move } from './field';
import { profiles, think } from './tactics';
import type { Input, Loadout, Mission, Mount, Point, Sim, Stage, Unit, Weapon } from './types';

export { frames, weapons };

export const idleInput = function (): Input {
	return {
		throttle: 0, steer: 0, lookX: 0, lookY: 0, dx: 0, dy: 0, device: 'mouse',
		brake: false, align: false, zoom: false, vent: false, primary: false, secondary: false,
		missiles: false, command: false,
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

const mount = function (weapon: Weapon): Mount {
	return { weapon, ammo: weapons[weapon].ammo, cooldown: 0, warning: null };
};

export const createSim = function (mission: Mission, loadout: Loadout): Sim {
	const { start } = mission;
	const stage = mission.stages[0];
	if (!stage) throw new Error('A sortie requires an objective');
	const player = unitAt(0, loadout.frame, 'player', start, start.yaw,
		Math.round(frames[loadout.frame].hp * (1 + loadout.armor * .12)));
	const sim: Sim = {
		mission, loadout, player, kitReady: !!loadout.kit, eye: { x: start.x, y: player.height * .78, z: start.z },
		units: [player], projectiles: [], events: [], time: 0, status: 'active', reason: '',
		stage, index: 0, elapsed: 0, progress: 0, order: 'follow',
		mounts: [mount(loadout.guns[0]), mount(loadout.guns[1]), mount('missiles')],
		throttle: 0, heat: 0, vent: 0, zoom: 0, gait: 0, target: null, section: 'core', lock: 0,
		kills: 0, shots: 0, hits: 0, damage: 0, seed: 2743, nextId: 1, commandHeld: false, lastCall: -10, aligning: false,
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

const drive = function (sim: Sim, input: Input, dt: number) {
	const { player } = sim;
	const frame = frames[sim.loadout.frame];
	const legs = player.legs > 0 ? 1 : .52;
	sim.zoom = approach(sim.zoom, input.zoom ? 1 : 0, dt * 6);
	const fine = input.device === 'pad' && sim.target ? .63 : 1;
	const scale = 1 / (1 + 1.6 * sim.zoom);
	player.yaw = angle(player.yaw + (input.dx + input.lookX * dt * 2.6 * fine) * scale);
	player.pitch = clamp(player.pitch + (input.dy + input.lookY * dt * 1.6 * fine) * scale, -.91, 1.05);
	// A touch pilot needs the aiming thumb for the fire controls. Maintain an
	// acquired sight while firing, releasing immediately on a manual drag.
	if (input.device === 'touch' && sim.target && sim.target.hp > 0 &&
		(input.primary || input.secondary || input.missiles) && !input.dx && !input.dy && !input.lookX && !input.lookY) {
		const point = aimPoint(sim.target);
		const follow = 1 - Math.exp(-8 * dt);
		player.yaw = angle(player.yaw + angle(bearing(player, point) - player.yaw) * follow);
		const elevation = Math.atan2(point.y - sim.eye.y, distance(player, point));
		player.pitch = clamp(player.pitch + (elevation - player.pitch) * follow, -.91, 1.05);
	}
	if (input.align) sim.aligning = true;
	if (Math.abs(input.steer) > .1) sim.aligning = false;
	const delta = angle(player.yaw - player.hull);
	const turn = frame.turn * legs * dt;
	player.hull = angle(player.hull + (sim.aligning ? clamp(delta, -turn, turn) : input.steer * turn));
	if (Math.abs(delta) <= turn) sim.aligning = false;
	sim.throttle = input.brake ? 0 : clamp(sim.throttle + input.throttle * 1.27 * dt, -1, 1);
	const cap = legs * frame.speed * (sim.throttle < 0 ? .58 : 1);
	player.speed = approach(player.speed, cap * sim.throttle, frame.speed * dt * (input.brake ? 2.2 : 1.08));
	const previous = { x: player.x, z: player.z };
	move(sim, player, along(player, player.hull, player.speed * dt));
	const pace = distance(previous, player);
	// The drive indicator preserves the requested throttle, but the speedometer
	// and sound follow the actual chassis when running into a wall.
	if (pace < Math.abs(player.speed) * dt) player.speed = Math.sign(player.speed) * pace / dt;
	const step = Math.floor(sim.gait / Math.PI);
	sim.gait += Math.PI * pace / (player.height * .56);
	if (Math.floor(sim.gait / Math.PI) !== step) sim.events.push({ kind: 'step' });
	const sway = Math.sin(sim.gait) * .23;
	sim.eye = { ...along(player, player.hull + Math.PI / 2, sway), y: player.height * .78 + .28 * Math.abs(Math.sin(sim.gait)) };
};

const orders = function (sim: Sim, input: Input) {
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

const tick = function (sim: Sim, input: Input, dt: number) {
	sim.time += dt;
	sim.elapsed += dt;
	if (sim.pending.length) spawn(sim);
	orders(sim, input);
	drive(sim, input, dt);
	for (const unit of sim.units) {
		if (unit.hp <= 0) unit.dead += dt;
		unit.flash = approach(unit.flash, 0, dt * 6);
		unit.recoil = approach(unit.recoil, 0, dt * 5);
	}
	fireControl(sim, input, dt);
	for (const unit of sim.units) if (!sim.mission.training && unit.hp > 0) think(sim, unit, dt);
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
