import { MathUtils, Vector3 } from 'three';
import type { Gift } from './chronicle';
import type { Cue } from './audio';

export const STEP = 1 / 120;
export const intent = function () {
	return { x: 0, y: 0, rise: false, quick: false, assault: false, strike: false, beam: false, focus: false, burn: false };
};
export type Intent = ReturnType<typeof intent>;
export const newFlight = function () {
	return {
		position: new Vector3(0, 0, 16), velocity: new Vector3(), direction: new Vector3(), dodgeFrom: new Vector3(),
		energy: 100, recovery: 0, windup: 0, boosting: false, glide: 0, quick: 0, reload: 0,
		jump: 0, held: false, lateral: 0, tilted: false, grounded: true, rising: false,
	};
};
export type Flight = ReturnType<typeof newFlight>;
export const spend = function (f: Flight, amount: number) {
	f.energy = Math.max(0, f.energy - amount);
	f.recovery = f.energy ? 0.58 : 1.55;
};
export const replenish = function (f: Flight, amount: number) {
	f.energy = Math.min(100, f.energy + amount);
};
export const coast = function (f: Flight) {
	f.lateral = 0;
	f.glide = f.boosting ? 0.72 : 0;
	f.windup = 0;
	f.boosting = false;
};
export const contain = function (p: Vector3) {
	const r = Math.hypot(p.x, p.z);
	if (r > 74) {
		p.x *= 74 / r;
		p.z *= 74 / r;
	}
	p.y = MathUtils.clamp(p.y, 0, 42);
};
export const stepFlight = function (
	f: Flight, input: Intent, target: Vector3, gifts: Gift[], firing: boolean, cue: (c: Cue) => void,
) {
	const { position, velocity, direction } = f;
	const aim = target.clone().sub(position).normalize();
	const jump = input.rise && !f.held;
	f.held = input.rise;
	f.rising = false;
	f.reload = Math.max(0, f.reload - STEP);
	f.jump = Math.max(0, f.jump - STEP);
	const price = gifts.includes('wing') ? 9 : 18;
	const evade = input.quick && !f.reload && f.energy >= price;
	const forward = aim.clone().setY(0).normalize();
	const right = new Vector3(-forward.z, 0, forward.x);
	const move = forward.clone().multiplyScalar(input.y).addScaledVector(right, input.x);
	if (move.lengthSq() > 1) move.normalize();
	if (f.boosting || f.windup) {
		const brake = input.y < -0.55;
		if (brake || jump || input.assault || evade) {
			coast(f);
			if (brake) {
				velocity.multiplyScalar(0.1);
				f.glide = 0;
			}
		}
	} else if (!evade && input.assault && f.energy > 7 && !f.quick) {
		f.windup = 0.24;
		f.glide = f.lateral = 0;
		f.tilted = false;
		spend(f, 6);
		velocity.setScalar(0);
		cue('boost');
	}
	if (evade) {
		f.dodgeFrom.copy(position);
		f.quick = 0.18;
		f.reload = 0.46;
		f.glide = 0;
		velocity.copy(move.lengthSq() > 0.01 ? move.normalize() : right).multiplyScalar(78);
		spend(f, price);
		cue('quick');
	}
	if (f.windup) {
		f.windup = Math.max(0, f.windup - STEP);
		direction.copy(aim);
		if (f.windup) return;
		f.boosting = true;
	}
	if (f.boosting) {
		const tilted = Math.abs(input.x) > 0.62;
		if (tilted && !f.tilted && !f.reload && f.energy > 8) {
			f.lateral = Math.sign(input.x) * 0.16;
			f.reload = 0.35;
			spend(f, 8);
			cue('quick');
		}
		f.tilted = tilted;
		velocity.copy(direction).multiplyScalar(94).addScaledVector(right, input.x * 12 + 260 * f.lateral);
		f.lateral = Math.sign(f.lateral) * Math.max(0, Math.abs(f.lateral) - STEP);
		spend(f, 28 * STEP);
		if (!f.energy) coast(f);
	} else if (f.quick) {
		f.quick = Math.max(0, f.quick - STEP);
	} else {
		if (jump && f.grounded) {
			velocity.y = 21;
			f.jump = 0.16;
		} else if (input.rise && !f.jump && f.energy) {
			f.rising = true;
			f.glide = 0;
			velocity.y = MathUtils.damp(velocity.y, 26, 10, STEP);
			spend(f, 23 * STEP);
		} else {
			f.glide = Math.max(0, f.glide - STEP);
			velocity.y = Math.max(-52, velocity.y - (1 - MathUtils.smoothstep(f.glide, 0, 0.72)) * 38 * STEP);
			if (!firing) {
				f.recovery = Math.max(0, f.recovery - STEP);
				if (!f.recovery) {
					if (!f.energy) f.energy = 25;
					const rate = f.grounded ? 53 : gifts.includes('spring') ? 28 : 7;
					replenish(f, (rate + (input.focus ? 40 : 0)) * STEP);
				}
			}
		}
		const speed = firing ? 11 : input.focus ? 6 : f.grounded ? 26 : 29;
		const response = f.glide ? (move.lengthSq() ? 3 : 1.55) : f.grounded ? 16 : 6;
		velocity.x = MathUtils.damp(velocity.x, speed * move.x, response, STEP);
		velocity.z = MathUtils.damp(velocity.z, speed * move.z, response, STEP);
	}
	position.addScaledVector(velocity, STEP);
	contain(position);
	if (!f.grounded && !position.y && velocity.y < -9) cue('land');
	f.grounded = !position.y;
	if (f.grounded || position.y === 42) velocity.y = 0;
	if (f.grounded) f.glide = 0;
};
