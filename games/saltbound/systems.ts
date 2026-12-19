import { frames } from './arsenal';
import { aimPoint, along, angle, approach, bearing, clamp, distance, move, visible } from './field';
import type { FireMode, Input, Sim, Unit } from './types';

export const modes: readonly FireMode[] = ['split', 'linked', 'chain'];
export const validFireMode = function (v: unknown): v is FireMode | undefined {
	return v === undefined || modes.some((m) => m === v);
};
export const validRack = function (v: unknown) {
	return v === undefined || v === 'seekers' || v === 'rockets';
};
export const nextMode = function (mode: FireMode = 'split'): FireMode {
	return modes[modes.indexOf(mode) + 1] ?? 'split';
};

// Bearings in radians, slew in radians/sec, acceleration in metres/sec².
// A Petrel can keep its sights on a crossing target longer than a Leviathan.
export const drives = {
	light:  { twist: 1.88, slew: 2.36, acceleration: 15, stop: 29, steering: 6.4 },
	medium: { twist: 1.66, slew: 1.86, acceleration: 9, stop: 20, steering: 4.2 },
	heavy:  { twist: 1.48, slew: 1.44, acceleration: 5.4, stop: 13, steering: 2.8 },
};

export const designate = function (sim: Sim) {
	// Pin a contact independently of the gun sight. Designation never steers a shot.
	let best: Unit | null = null;
	let score = Infinity;
	for (const u of sim.units) {
		if (u.team !== 'hostile' || u.hp <= 0 || (u.kind === 'tower' && u !== sim.tower)) continue;
		const center = aimPoint(u);
		const range = distance(sim.eye, center);
		const gap = Math.hypot(angle(bearing(sim.eye, center) - sim.player.yaw),
			Math.atan2(center.y - sim.eye.y, range) - sim.player.pitch);
		if (u === sim.target) {
			best = u;
			break;
		}
		if (gap >= Math.min(score, .5) || !visible(sim, sim.eye, center)) continue;
		score = gap;
		best = u;
	}
	sim.designated = best === sim.designated ? null : best;
	for (const u of sim.units) if (u.team === 'ally') u.repath = 0;
};

const steer = function (sim: Sim, input: Input, dt: number, legs: number) {
	const { player, loadout } = sim;
	const rig = drives[loadout.frame];
	const offset = angle(sim.sightYaw - player.hull);
	const cruising = Math.abs(player.speed) / frames[loadout.frame].speed;
	const turn = frames[loadout.frame].turn * legs * (1 - .29 * cruising);
	// Decelerate into alignment. Clipping the final step prevents oscillation
	// at low frame rates and on the wrap from 359 back to north.
	const stopRate = Math.sqrt(2 * rig.steering * Math.abs(offset));
	const demand = sim.aligning ? Math.sign(offset) * Math.min(turn, stopRate) : input.steer * turn;
	sim.turnRate = approach(sim.turnRate, demand, rig.steering * dt);
	if (sim.aligning && Math.abs(offset) <= Math.abs(sim.turnRate) * dt + .0002) {
		player.hull = sim.sightYaw;
		sim.turnRate = 0;
		sim.aligning = false;
	} else player.hull = angle(player.hull + sim.turnRate * dt);
};

const traverse = function (sim: Sim, input: Input, dt: number, legs: number) {
	if (input.align) {
		sim.aligning = true;
		sim.centering = false;
	}
	if (input.center) {
		sim.centering = true;
		sim.aligning = false;
	}
	if (Math.abs(input.steer) > .1) sim.aligning = false;

	const { player, target } = sim;
	const rig = drives[sim.loadout.frame];
	const scale = 1 / (1 + 1.6 * sim.zoom);
	const fine = input.device === 'pad' && target ? .63 : 1;
	const dx = (input.dx + input.lookX * dt * 2.6 * fine) * scale;
	const dy = (input.dy + input.lookY * dt * 1.6 * fine) * scale;
	if (Math.abs(dx) + Math.abs(dy) > .0001) sim.centering = false;
	let requested = angle(sim.sightYaw - player.hull);
	if (sim.centering) {
		requested = 0;
		sim.sightPitch = 0;
	} else if (input.device === 'touch' && target && target.hp > 0 &&
		(input.primary || input.secondary || input.missiles) && !dx && !dy) {
		const point = aimPoint(target);
		const follow = 1 - Math.exp(-8 * dt);
		requested += angle(bearing(sim.eye, point) - sim.sightYaw) * follow;
		const elevation = Math.atan2(point.y - sim.eye.y, distance(sim.eye, point));
		sim.sightPitch += (elevation - sim.sightPitch) * follow;
	} else {
		requested += dx;
		sim.sightPitch += dy;
	}
	// Discard excess mouse travel at the stops. The first opposite input
	// then immediately pulls the sight away from the stop.
	sim.sightYaw = angle(player.hull + clamp(requested, -rig.twist, rig.twist));
	steer(sim, input, dt, legs);
	const twist = sim.centering ? 0 : clamp(angle(sim.sightYaw - player.hull), -rig.twist, rig.twist);
	sim.sightYaw = angle(player.hull + twist);
	// Keep the sight inside reachable arm travel, including when zoomed or fixed.
	const swivel = input.lockArms ? 0 : .18 * scale;
	const minPitch = -.48;
	const maxPitch = .62;
	sim.sightPitch = clamp(sim.sightPitch, Math.max(-.6, minPitch - swivel), Math.min(.75, maxPitch + swivel));
	const current = clamp(angle(sim.torsoYaw - player.hull), -rig.twist, rig.twist);
	const rotation = approach(current, twist, rig.slew * dt);
	sim.torsoYaw = angle(player.hull + rotation);
	const elevation = clamp(sim.sightPitch, minPitch, maxPitch);
	sim.torsoPitch = approach(sim.torsoPitch, elevation, rig.slew * .78 * dt);
	// Arm servos lead the cockpit, with less independent travel through the scope.
	player.yaw = angle(sim.torsoYaw + clamp(twist - rotation, -swivel, swivel));
	player.pitch = sim.torsoPitch + clamp(sim.sightPitch - sim.torsoPitch, -swivel, swivel);
	if (sim.centering && Math.abs(angle(sim.torsoYaw - player.hull)) < .001 && Math.abs(sim.torsoPitch) < .001) sim.centering = false;
};

export const drive = function (sim: Sim, input: Input, dt: number) {
	const { player } = sim;
	const frame = frames[sim.loadout.frame];
	const rig = drives[sim.loadout.frame];
	const legs = player.legs > 0 ? 1 : .52;
	sim.zoom = approach(sim.zoom, input.zoom ? 1 : 0, dt * 6);
	if (!sim.shutdown) traverse(sim, input, dt, legs);
	else sim.turnRate = 0;
	const brake = input.brake || sim.shutdown;
	const setting = input.holdThrottle ? input.throttle : sim.throttle + input.throttle * 1.12 * dt;
	sim.throttle = brake ? 0 : clamp(setting, -1, 1);
	const desired = frame.speed * legs * sim.throttle * (sim.throttle < 0 ? .58 : 1);
	const slowing = player.speed * (desired - player.speed) < 0;
	player.speed = approach(player.speed, desired, dt * (brake ? rig.stop : rig.acceleration * (slowing ? 1.45 : legs)));
	const previous = { x: player.x, z: player.z };
	move(sim, player, along(player, player.hull, player.speed * dt));
	const pace = distance(previous, player);
	if (pace < Math.abs(player.speed) * dt) player.speed = Math.sign(player.speed) * pace / dt;
	const step = Math.floor(sim.gait / Math.PI);
	sim.gait += Math.PI * pace / (player.height * .56);
	if (Math.floor(sim.gait / Math.PI) !== step) sim.events.push({ kind: 'step' });
	const sway = Math.sin(sim.gait) * .23;
	sim.eye = { ...along(player, player.hull + Math.PI / 2, sway), y: player.height * .78 + .28 * Math.abs(Math.sin(sim.gait)) };
};
