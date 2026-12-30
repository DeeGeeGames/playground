import { MathUtils, Vector3, type Object3D } from 'three';
import type { Terrain } from './terrain';
import { obstruction } from './sim-space';
import type { Shot, Unit } from './types';

// Capture the posed muzzle once. A shot in flight must not follow subsequent
// weapon recoil, turret movement, or changes in camera orientation.
export const launchPath = function (terrain: Terrain, shot: Shot, muzzle: Object3D, pilot?: Pick<Unit, 'vx' | 'vz'>) {
	const cockpit = pilot !== undefined;
	const start = muzzle.getWorldPosition(new Vector3());
	if (shot.kind === 'missile' || shot.kind === 'lrm') {
		const velocity = new Vector3(0, 0, -1).transformDirection(muzzle.matrixWorld);
		velocity.multiplyScalar(Math.hypot(shot.vx, shot.vy, shot.vz));
		const rigMotion = pilot && shot.kind === 'lrm'
			? { velocity: new Vector3(pilot.vx, 0, pilot.vz), remaining: shot.remaining }
			: undefined;
		return { cockpit, start, velocity, rigMotion };
	}
	const offset = start.sub(shot.launch);
	let time = shot.convergenceTime;
	if (cockpit) {
		// A wall or hillside can intercept the shot before the sight line.
		const hit = obstruction(terrain, shot.launch, shot.vx * time, shot.vy * time, shot.vz * time);
		time *= Math.min(1, hit);
	}
	return { cockpit, offset, time };
};
export type ShotPath = ReturnType<typeof launchPath>;

// Sample the same path for both ends of the tracer and the exhaust plume.
// The simulation owns the actual round, its guidance, and all impacts.
export const shotPoint = function (out: Vector3, shot: Shot, path: ShotPath | undefined, age: number) {
	const elapsed = shot.initial - shot.remaining;
	const back = elapsed - age;
	out.set(shot.x - shot.vx * back, shot.y - shot.vy * back, shot.z - shot.vz * back);
	if (!path) return out;
	if (path.offset) {
		if (age >= 2 * path.time) return out;
		// Fly straight to convergence, including spread. A near miss can fly
		// past that depth, so ease out the correction with a matching tangent.
		const progress = age / path.time;
		const weight = (1 - progress) * Math.min(1, 2 - progress) ** 2;
		return out.addScaledVector(path.offset, weight);
	}
	if (shot.shooter.kind === 'soldier') {
		// A slow frame can span several guidance steps. A cubic Hermite curve
		// preserves the tube direction at launch and the guided velocity at the
		// head, without extrapolating that last turn back to the muzzle.
		const t = elapsed > 0 ? age / elapsed : 0;
		return out.lerpVectors(path.start, shot, t * t * (3 - 2 * t))
			.addScaledVector(path.velocity, age * (1 - t) ** 2)
			.addScaledVector({ x: shot.vx, y: shot.vy, z: shot.vz }, -back * t * t);
	}
	// Join early for close locks. A cockpit LRM needs two full ticks on
	// the tube axis to clear the view, even when the target is adjacent.
	const join = MathUtils.clamp(shot.convergenceTime * .65, path.rigMotion ? .05 : 0, .28);
	const straight = path.rigMotion ? .035 : Math.min(.035, join / 3);
	const lift = 1 - MathUtils.smoothstep(age, straight, join);
	out.lerp(path.start, lift).addScaledVector(path.velocity, age * lift);
	// The cockpit muzzle was posed on the first rendered frame. Carry both
	// ends of the launch trail with the rig's velocity from that instant.
	if (path.rigMotion) out.addScaledVector(path.rigMotion.velocity, (path.rigMotion.remaining - shot.remaining) * lift);
	return out;
};
