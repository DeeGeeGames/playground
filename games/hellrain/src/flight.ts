import { MathUtils, PerspectiveCamera, Vector2, Vector3 } from 'three';

export interface Ground { x: number; z: number }

export const pass = -46;
export const route = 32;
export const entry = -128;
export const altitude = 15;
export const clamp = MathUtils.clamp;
export const lane = function (z: number) {
	return 18 + Math.min(36, Math.abs(z - pass) * (z < pass ? 0.56 : 0.68));
};

export const craft = function () {
	return { x: 0, z: 56, vx: 0, vz: 0, bank: 0, yaw: 0 };
};
export type Craft = ReturnType<typeof craft>;

export const fly = function (ship: Craft, input: Vector2, boost: boolean, dt: number) {
	const speed = (boost ? 52 : 30) / Math.max(1, input.length());
	const response = 1 - Math.exp(-7 * dt);
	ship.vx += (input.x * speed - ship.vx) * response;
	ship.vz += (input.y * speed - ship.vz) * response;
	ship.z = clamp(ship.z + ship.vz * dt, -24, 68);
	const limit = Math.min(lane(ship.z) - 5, 40);
	ship.x = clamp(ship.x + ship.vx * dt, -limit, limit);
	ship.bank += (-ship.vx * 0.009 - ship.bank) * response;
};

// Camera, ground traces, reticle and guns use the same projection. Flight
// changes the viewpoint but never transforms a previously recorded point.
export const createSight = function () {
	const camera = new PerspectiveCamera(60, 1, 0.3, 650);
	const ray = new Vector3();
	const set = function (ship: Craft, aspect: number, title: boolean) {
		const narrow = clamp((1.24 - aspect) / 0.8, 0, 1);
		const fov = 59 + narrow * 21;
		if (camera.aspect !== aspect || camera.fov !== fov) {
			camera.aspect = aspect;
			camera.fov = fov;
			camera.updateProjectionMatrix();
		}
		if (title) {
			const mobile = aspect < 1;
			camera.position.set(ship.x - (mobile ? 4 : 9), mobile ? 26 : 21.5, ship.z + (mobile ? 20 : 13));
			camera.rotation.set(mobile ? -0.59 : -0.245, mobile ? -0.19 : -0.235, -0.055, 'YXZ');
		} else {
			const yaw = Math.atan2(ship.x, ship.z + 66) * 0.72;
			const behind = 17.7 + narrow * 9;
			camera.position.set(ship.x + behind * Math.sin(yaw) - ship.vx * 0.055,
				30 + narrow * 10, ship.z + behind * Math.cos(yaw));
			camera.rotation.set(-0.39 + narrow * 0.09, yaw, ship.bank * 0.055, 'YXZ');
		}
		camera.updateMatrixWorld();
	};
	const target = function (aim: Vector2, ship: Craft): Ground {
		const origin = camera.position;
		ray.set(aim.x, aim.y, 0.5).unproject(camera).sub(origin).normalize();
		const depth = clamp(origin.y / Math.max(0.01, -ray.y), 0, 170);
		const z = clamp(origin.z + ray.z * depth, entry, Math.min(route, ship.z - 1));
		const edge = lane(z) + 1;
		return { x: clamp(origin.x + ray.x * depth, -edge, edge), z };
	};
	const project = function (point: Ground, result: Vector2) {
		ray.set(point.x, 0, point.z).project(camera);
		result.set(clamp(ray.x, -1, 1), clamp(ray.y, -1, 1));
	};
	return { camera, set, target, project };
};
