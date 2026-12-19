import { frames } from './arsenal';
import { angle, bearing, clamp, distance } from './field';
import type { Sim, SimEvent } from './types';

// Displacement at the pilot's seat in 720-line display units. Positive y is down.
export interface Seat {
	x: number;
	y: number;
	roll: number;
}

// The dash, gun cradles and horizon respond to the same shocks. They move by
// different amounts because the sight is stabilized and the arms hang outside.
export const suspension = function (sim: Sim) {
	const { player } = sim;
	const frame = frames[sim.loadout.frame];
	const mass = player.height / 14;
	const seat: Seat = { x: 0, y: 0, roll: 0 };
	let yaw = sim.torsoYaw, pitch = sim.torsoPitch, hull = player.hull, speed = player.speed;
	let x = 0, y = 0, roll = 0;
	let vx = 0, vy = 0, spin = 0;
	let descending = true;

	const effect = function (e: SimEvent) {
		if (e.kind === 'step') {
			vy += Math.min(1, Math.abs(player.speed) / 8) * 78 * mass;
		} else if (e.kind === 'fire' && e.source === player) {
			const rackKick = sim.loadout.rack === 'rockets' ? 46 : 90;
			const kick = { rotary: 20, laser: 12, plasma: 82, railgun: 156, shotgun: 128, missiles: rackKick }[e.weapon] / mass;
			vy -= kick;
			spin -= kick * (e.mount === 0 ? -0.0009 : e.mount === 1 ? 0.0009 : 0);
		} else if (e.kind === 'hit' && e.unit === player) {
			const side = Math.sin(bearing(player, e.source) - sim.torsoYaw);
			const kick = Math.min(230, 60 + e.damage * 5) / mass;
			vx -= kick * side;
			vy += kick * 0.7;
			spin -= kick * side * 0.0015;
		} else if (e.kind === 'kill') {
			vy -= 210 / (1 + distance(player, e.unit) / 62);
		}
	};

	const update = function (dt: number, drop: number) {
		if (dt <= 0) return;
		if (descending && drop === 0) {
			vy -= 360;
			descending = false;
		}
		const { gait, time } = sim;
		const pace = Math.min(1, Math.abs(player.speed) / frame.speed);
		const twist = player.hull - sim.torsoYaw;
		const stride = Math.sin(gait) * Math.sqrt(pace);
		const turn = clamp(angle(sim.torsoYaw - yaw) / dt, -4, 4);
		const steer = clamp(angle(player.hull - hull) / dt, -2, 2);
		const tilt = clamp((sim.torsoPitch - pitch) / dt, -2, 2);
		const surge = clamp((player.speed - speed) / (dt * frame.speed), -2.5, 2.5);
		yaw = sim.torsoYaw;
		pitch = sim.torsoPitch;
		hull = player.hull;
		speed = player.speed;

		// Turning the torso moves the direction of chassis acceleration relative to the seat.
		const lateral = stride * Math.cos(twist) + 0.55 * surge * Math.sin(twist);
		const tx = lateral * 4.6 - turn * 2.2 - steer * 1.8;
		const ty = Math.sin(time * 1.75) * 0.65 + Math.cos(gait * 2) * pace * 3.4 +
			2.9 * surge * Math.cos(twist) + 1.8 * stride * Math.sin(twist) - tilt * 3;
		const bank = lateral * 0.004 + turn * 0.0018 + steer * (0.001 + pace * 0.002);
		// Substep the damped suspension so a long render frame cannot amplify a jolt.
		const steps = Math.ceil(dt * 120);
		const h = dt / steps;
		const spring = 370 / mass;
		const damping = 1.14 * Math.sqrt(spring);
		for (let i = 0; i < steps; i++) {
			vx += ((tx - x) * spring - vx * damping) * h;
			vy += ((ty - y) * spring - vy * damping) * h;
			spin += ((bank - roll) * spring - spin * damping) * h;
			x += vx * h;
			y += vy * h;
			roll += spin * h;
		}
		const gain = 1 - sim.zoom * 0.82;
		seat.x = clamp(x, -8, 8) * gain;
		seat.y = clamp(y, -11, 11) * gain;
		seat.roll = clamp(roll, -0.009, 0.009) * gain;
	};
	return { seat, effect, update };
};
