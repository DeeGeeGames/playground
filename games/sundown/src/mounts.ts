import { Euler, Quaternion, Vector3 } from 'three';
import { clamp, type Point, type Ship, type Shot, type World } from './model';

// Hull geometry is laid out on longitudinal X. Flight uses -Z as north and
// positive yaw to starboard. Keep the simulator's launch points and the
// rendered hardpoints in one coordinate frame even in a climbing turn.
export const tail = function (hull: number, enemy: boolean) {
	return {
		driveOffset: hull === 0 ? 30 : 33,
		span: hull === 3 ? 106 : hull === 1 ? 89 : hull === 2 ? 78 : enemy ? 78 : 72,
		mast: hull === 3 ? 51 : enemy ? 39 : hull === 1 ? 13 : 24,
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
		pitch: clamp(Math.atan2(target.y - 15, Math.hypot(dx, dz)), -.95, .95),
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

// Test both pre-fire sight lines and the segment each round traverses in a
// simulation tick. A moving ship can still duck behind cover after launch.
export const blocked = function (w: World, a: Point, b: Point) {
	const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z;
	const length = x*x + y*y + z*z;
	if (!length) return false;
	const crosses = function (p: Point, radius: number) {
		const dx = p.x - a.x, dy = p.y - a.y, dz = p.z - a.z;
		const t = clamp((dx*x + dy*y + dz*z) / length, 0, 1);
		return (dx - t*x)**2 + (dy - t*y)**2 + (dz - t*z)**2 <= radius**2;
	};
	for (const rock of w.rocks) if (crosses(rock, rock.radius)) return true;
	for (const site of w.localSites) {
		if (site.kind !== 'cache' && crosses(site, site.kind === 'port' ? 157 : 95)) return true;
	}
	return false;
};
