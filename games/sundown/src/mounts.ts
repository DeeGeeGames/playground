import { Euler, Quaternion, Vector3 } from 'three';
import { clamp, type Point, type Ship, type Shot } from './model';

// Hull geometry is laid out on longitudinal X. Flight uses -Z as north and
// positive yaw to starboard. Keep the simulator's launch points and the
// rendered hardpoints in one coordinate frame even in a climbing turn.
export const tail = function (hull: number, enemy: boolean) {
	return {
		driveOffset: hull === 0 ? 30 : 33,
		span: enemy ? 78 : hull === 1 ? 74 : hull >= 2 ? 85 : 72,
		mast: hull === 3 || enemy ? 39 : hull === 1 ? 16 : 24,
	};
};
export const mounts = [-60, -20, 20, 60] as const;
export const scale = function (s: Ship) { return s.size * 130 / 300; };
export const attitude = function (s: Ship) { return new Euler(-s.roll, Math.PI/2 - s.yaw, s.pitch, 'YZX'); };
export const vector = function (p: Point) { return new Vector3(p.x, p.y, p.z); };
export const toLocal = function (s: Ship, p: Point) {
	return vector(p).sub(s).applyQuaternion(new Quaternion().setFromEuler(attitude(s)).invert()).divideScalar(scale(s));
};
export const toWorld = function (s: Ship, offset: Vector3) {
	return offset.multiplyScalar(scale(s)).applyEuler(attitude(s)).add(s);
};

export const train = function (i: number, side: number, target: Vector3 | undefined) {
	const rest = side * Math.PI/2;
	if (!target || side * target.z < 37) return {yaw: rest, pitch: 0};
	const dx = target.x - (mounts[i] ?? 0), dz = target.z - side * 37;
	return {
		yaw: rest + clamp(Math.atan2(-side*dx, side*dz), -1.1, 1.1),
		pitch: clamp(Math.atan2(target.y - 15, Math.hypot(dx, dz)), -.4, 1),
	};
};

const hardpoint = function (s: Ship, barrel: number, type: Shot['type'], side: number, t: Vector3 | undefined) {
	switch (type) {
		case 'rail': return new Vector3(151, s.hull === 1 ? 12 : 18, 0);
		case 'beam': {
			const mount = new Vector3(-75, 31, 0);
			return mount.addScaledVector(t ? t.sub(mount).normalize() : new Vector3(1, 0, 0), 10);
		}
		case 'cannon': case 'scatter': {
			const { yaw, pitch } = train(barrel, side, t);
			const dx = 29 * Math.cos(pitch);
			return new Vector3((mounts[barrel] ?? 0) + dx*Math.cos(yaw), 15 + 29*Math.sin(pitch), side*37 + dx*Math.sin(yaw));
		}
		default: return new Vector3(-67, -7, side*53);
	}
};

export const muzzle = function (s: Ship, barrel: number, type: Shot['type'], side: number, target?: Point): Point {
	const offset = hardpoint(s, barrel, type, side, target ? toLocal(s, target) : undefined);
	const {x,y,z} = toWorld(s, offset);
	return {x,y,z};
};
