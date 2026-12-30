import { MathUtils, Vector3, type Object3D } from 'three';
import { obstruction } from './sim-space';
import type { Shot } from './types';

// Capture the posed muzzle once. A shot in flight must not follow subsequent
// weapon recoil, turret movement, or changes in camera orientation.
export const launchPath = function (shot: Shot, muzzle: Object3D, cockpit: boolean) {
	const start = muzzle.getWorldPosition(new Vector3());
	if (shot.kind === 'missile' || shot.kind === 'lrm') {
		const velocity = new Vector3(0, 0, -1).transformDirection(muzzle.matrixWorld);
		velocity.multiplyScalar(Math.hypot(shot.vx, shot.vy, shot.vz));
		return { cockpit, start, velocity };
	}
	const offset = start.sub(shot.launch);
	let time = shot.convergenceTime;
	if (cockpit) {
		// A wall or hillside can intercept the shot before the sight line.
		const hit = obstruction(shot.launch, shot.vx * time, shot.vy * time, shot.vz * time);
		time *= Math.min(1, hit);
	}
	return { cockpit, offset, time };
};
export type ShotPath = ReturnType<typeof launchPath>;

// Sample the same path for both ends of the tracer and the exhaust plume.
// The simulation owns the actual round, its guidance, and all impacts.
export const shotPoint = function (out: Vector3, shot: Shot, path: ShotPath | undefined, age: number) {
	const back = shot.initial - shot.remaining - age;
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
	// Leave along the tube axis, then join the guided climb. Close locks
	// need to rejoin before the missile reaches the target's near face.
	const join = Math.min(.28, shot.convergenceTime * .65);
	const climb = MathUtils.smoothstep(age, Math.min(.035, join / 3), join);
	return out.lerp(path.start, 1 - climb).addScaledVector(path.velocity, age * (1 - climb));
};
