import { Object3D, Vector3, type Mesh, type Vector3Tuple } from 'three';
import type { Terrain } from './terrain';
import { obstruction } from './sim-space';

// The eye follows the cab, cupola or helmet. Only the weapons (and the
// rifleman's arms) are visible from inside, still on their exterior joints.
export const pilotSeat = function (parent: Object3D, position: Vector3Tuple, parts: readonly Mesh[]) {
	const eye = new Object3D();
	eye.position.set(...position);
	parent.add(eye);
	const offset = new Vector3(), ray = new Vector3();
	const place = function (frame: Object3D, camera: Vector3, muzzles: readonly (Object3D | undefined)[], terrain: Terrain) {
		frame.scale.setScalar(1);
		eye.getWorldPosition(offset);
		// The gameplay sight can be lower than the seat. If a barrel would
		// enter cover, bring the assembly closer along the same viewing rays.
		// Leave room for the muzzle's width without changing its projection.
		let scale = 1;
		for (const tip of muzzles) {
			if (!tip) continue;
			tip.getWorldPosition(ray).sub(offset).multiplyScalar(1.25);
			const hit = obstruction(terrain, camera, ray.x, ray.y, ray.z);
			if (hit > 0) scale = Math.min(scale, hit);
		}
		frame.scale.setScalar(scale);
		frame.position.sub(offset).multiplyScalar(scale).add(camera);
	};
	return { eye, parts, place };
};
