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

// Twist in radians, slew in rad/s, slewAccel and steering in rad/s².
// Acceleration and emergency braking are in m/s².
// A Petrel can keep its sights on a crossing target longer than a Leviathan.
export const drives = {
	light:  { twist: 1.88, slew: 1.32, slewAccel: 4.2,  steering: 2.65, acceleration: 9,   stop: 19 },
	medium: { twist: 1.66, slew: 1.03, slewAccel: 2.9,  steering: 1.80, acceleration: 5.4, stop: 12.5 },
	heavy:  { twist: 1.48, slew: .80,  slewAccel: 1.95, steering: 1.22, acceleration: 3.4, stop: 8 },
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

// Brake harder than we wind up. A reversal has to shed the current
// rotation first, but letting go shouldn't leave the cockpit drifting.
const brakeRatio = 1.6;
const pitchScale = .78;
const spin = function (rate: number, demand: number, acceleration: number, dt: number) {
	const slowing = rate * (demand - rate) < 0;
	return approach(rate, demand, acceleration * (slowing ? brakeRatio : 1) * dt);
};

const slew = function (current: number, target: number, rate: number, max: number, acceleration: number, dt: number) {
	const gap = target - current;
	const direction = Math.sign(gap);
	// Budget this tick's travel as well as the braking distance after it:
	// (rate + next) * dt / 2 + next² / (2 * brake) must fit in the gap.
	const brake = brakeRatio * acceleration;
	const halfStep = brake * dt * .5;
	const remaining = Math.max(0, Math.abs(gap) - direction * rate * dt * .5);
	const stoppingSpeed = Math.sqrt(2 * brake * remaining + halfStep ** 2) - halfStep;
	const demand = direction * Math.min(max, stoppingSpeed);
	const next = spin(rate, demand, acceleration, dt);
	const travel = (rate + next) * .5 * dt;
	// A reversing command can cross the motor's path at speed. Only
	// settle if the motor can actually stop during this tick.
	if (Math.abs(rate) <= brake * dt && direction * travel >= Math.abs(gap) - 1e-7) {
		return { position: target, rate: 0 };
	}
	return { position: current + travel, rate: next };
};

const steer = function (sim: Sim, input: Input, dt: number, legs: number) {
	const { player, loadout } = sim;
	const rig = drives[loadout.frame];
	const offset = angle(sim.sightYaw - player.hull);
	const cruising = Math.abs(player.speed) / frames[loadout.frame].speed;
	const turn = frames[loadout.frame].turn * legs * (1 - .29 * cruising);
	if (sim.aligning) {
		const aligned = slew(0, offset, sim.turnRate, turn, rig.steering, dt);
		player.hull = angle(player.hull + aligned.position);
		sim.turnRate = aligned.rate;
		if (aligned.position === offset) sim.aligning = false;
		return;
	}
	const next = spin(sim.turnRate, input.steer * turn, rig.steering, dt);
	player.hull = angle(player.hull + (sim.turnRate + next) * .5 * dt);
	sim.turnRate = next;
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
	// Sticks and keys command a rate. Don't queue up seconds of extra
	// travel while held. Mouse and touch still request a precise displacement.
	const dx = (input.dx + clamp(input.lookX * fine, -1, 1) * dt * rig.slew) * scale;
	const dy = (input.dy + clamp(input.lookY * fine, -1, 1) * dt * rig.slew * pitchScale) * scale;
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
	// Discard excess mouse travel at the stops.
	sim.sightYaw = angle(player.hull + clamp(requested, -rig.twist, rig.twist));
	steer(sim, input, dt, legs);
	const twist = sim.centering ? 0 : clamp(angle(sim.sightYaw - player.hull), -rig.twist, rig.twist);
	sim.sightYaw = angle(player.hull + twist);
	// Keep the sight inside reachable arm travel, including when zoomed or fixed.
	const swivel = input.lockArms ? 0 : .105 * scale;
	const minPitch = -.48;
	const maxPitch = .62;
	sim.sightPitch = clamp(sim.sightPitch, Math.max(-.6, minPitch - swivel), Math.min(.75, maxPitch + swivel));
	const aim = function (axis: 'yaw' | 'pitch', torso: number, arm: number, goal: number) {
		const horizontal = axis === 'yaw';
		const rates = horizontal ? sim.yawRates : sim.pitchRates;
		const min = horizontal ? -rig.twist : minPitch;
		const max = horizontal ? rig.twist : maxPitch;
		const factor = horizontal ? 1 : pitchScale;
		const speed = rig.slew * factor;
		const acceleration = rig.slewAccel * factor;
		const body = slew(torso, clamp(goal, min, max), rates.torso, speed, acceleration, dt);
		const position = clamp(body.position, min, max);
		// Rates are world-relative. A turning hull carries both motors
		// with it at the twist stop, so they can accelerate away from it.
		const stopRate = horizontal ? sim.turnRate : 0;
		rates.torso = position === body.position ? body.rate : stopRate;
		// Both motors pursue the same bearing. At the shoulder stop the
		// arm rides with the torso instead of storing speed against it.
		const gun = slew(arm, goal, rates.arm, speed * 1.35, acceleration * 2, dt);
		const lead = clamp(gun.position, position - swivel, position + swivel);
		rates.arm = swivel > 0 && lead === gun.position ? gun.rate : rates.torso;
		const sight = horizontal ? clamp(lead, min, max) : lead;
		if (sight !== lead) rates.arm = stopRate;
		return { torso: position, arm: sight };
	};
	// Work in hull space so a long traverse never cuts through the rear stop.
	const yaw = aim('yaw', angle(sim.torsoYaw - player.hull), angle(player.yaw - player.hull), twist);
	const pitch = aim('pitch', sim.torsoPitch, player.pitch, sim.sightPitch);
	sim.torsoYaw = angle(player.hull + yaw.torso);
	player.yaw = angle(player.hull + yaw.arm);
	sim.torsoPitch = pitch.torso;
	player.pitch = pitch.arm;
	if (sim.centering && yaw.torso === 0 && pitch.torso === 0) sim.centering = false;
};

export const drive = function (sim: Sim, input: Input, dt: number) {
	const { player } = sim;
	const frame = frames[sim.loadout.frame];
	const rig = drives[sim.loadout.frame];
	const legs = player.legs > 0 ? 1 : .52;
	sim.zoom = approach(sim.zoom, input.zoom ? 1 : 0, dt * 6);
	if (!sim.shutdown) traverse(sim, input, dt, legs);
	else {
		sim.turnRate = 0;
		sim.yawRates.torso = sim.yawRates.arm = 0;
		sim.pitchRates.torso = sim.pitchRates.arm = 0;
	}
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
