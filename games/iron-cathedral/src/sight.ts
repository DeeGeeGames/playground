import { MathUtils, PerspectiveCamera, Vector2, Vector3 } from 'three';

export const breach = new Vector3(0, 36, -10);
export const core = new Vector3(0, 6, 0);
export const rail = 24;
export const railLimit = 0.49;

// The reticle, hits, tracers and warning markers all use this same projection.
// Aim coordinates span -1 to 1, with the top of the viewport at +1.
export const createSight = function () {
	const camera = new PerspectiveCamera(60, 1, 0.2, 180);
	const set = function (angle: number, aspect: number, title: boolean) {
		const wide = aspect >= 1.2;
		const shoulder = title && wide ? -1.55 : 4.12;
		const pitch = title && wide ? 0.266 : 0.245;
		const yaw = title && wide ? 0.275 : 0.095;
		const halfHeight = Math.max(0.55, 0.87 / aspect);
		camera.aspect = aspect;
		camera.fov = MathUtils.radToDeg(2 * Math.atan(halfHeight));
		camera.position.set(shoulder, 5.73, rail + 8.3).applyAxisAngle(up, angle);
		camera.rotation.set(pitch, angle + yaw, 0, 'YXZ');
		camera.updateProjectionMatrix();
		camera.updateMatrixWorld();
	};
	const atAim = function (aim: Vector2, point: Vector3, distance: number) {
		point.set(aim.x, aim.y, 0).unproject(camera).sub(camera.position)
			.normalize().multiplyScalar(distance).add(camera.position);
	};
	return { camera, set, atAim };
};

const up = new Vector3(0, 1, 0);
