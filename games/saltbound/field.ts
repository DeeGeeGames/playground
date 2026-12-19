import { Box3, Ray, Vector3 } from 'three';
import type { Building, Point, Position, Section, Sim, Unit } from './types';

export const clamp = function (value: number, min: number, max: number) { return Math.max(min, Math.min(max, value)); };
export const approach = function (value: number, target: number, delta: number) {
	return value + clamp(target - value, -delta, delta);
};
export const distance = function (a: Point, b: Point) { return Math.hypot(a.x - b.x, a.z - b.z); };
export const angle = function (value: number) { return Math.atan2(Math.sin(value), Math.cos(value)); };
export const bearing = function (from: Point, to: Point) { return Math.atan2(to.x - from.x, from.z - to.z); };
export const along = function (from: Point, yaw: number, length: number) {
	return { x: from.x + Math.sin(yaw) * length, z: from.z - Math.cos(yaw) * length };
};
export const aimPoint = function (unit: Unit) {
	return { x: unit.x, y: unit.y + unit.height * .58, z: unit.z };
};
export const forward = function (yaw: number, pitch: number) {
	return new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
};

const bounds = function (b: Building, margin = 0) {
	return new Box3(
		new Vector3(b.x - b.w / 2 - margin, -1, b.z - b.d / 2 - margin),
		new Vector3(b.x + b.w / 2 + margin, b.h, b.z + b.d / 2 + margin),
	);
};

export const move = function (sim: Sim, unit: Unit, dest: Point) {
	const limit = sim.mission.size - unit.radius;
	unit.x = clamp(dest.x, -limit, limit);
	unit.z = clamp(dest.z, -limit, limit);
	// Separate from other chassis first. Resolve walls last to keep barrels out of buildings.
	for (const other of sim.units) {
		if (unit === other || other.hp <= 0 || other.y >= unit.y + unit.height || unit.y >= other.y + other.height) continue;
		const min = unit.radius + other.radius + 1;
		if (distance(other, unit) < min) Object.assign(unit, along(other, bearing(other, unit), min));
	}
	for (const b of sim.mission.buildings) {
		if (unit.y > b.h) continue;
		const dx = unit.x - b.x;
		const dz = unit.z - b.z;
		const xDepth = b.w / 2 + unit.radius - Math.abs(dx);
		const zDepth = b.d / 2 + unit.radius - Math.abs(dz);
		if (xDepth <= 0 || zDepth <= 0) continue;
		if (xDepth < zDepth) unit.x += dx < 0 ? -xDepth : xDepth;
		else unit.z += dz < 0 ? -zDepth : zDepth;
	}
	unit.x = clamp(unit.x, -limit, limit);
	unit.z = clamp(unit.z, -limit, limit);
};

// Building footprints are immutable for a sortie. Keep their static collision boxes
// across queries without retaining the map after the pilot returns to port.
const cover = new WeakMap<Building, Box3>();
const obstruction = function (buildings: readonly Building[], ray: Ray, length: number) {
	const contact = new Vector3();
	let closest = length;
	for (const building of buildings) {
		let box = cover.get(building);
		if (!box) {
			box = bounds(building);
			cover.set(building, box);
		}
		if (box.containsPoint(ray.origin)) return 0;
		if (ray.intersectBox(box, contact)) closest = Math.min(closest, contact.distanceTo(ray.origin));
	}
	if (ray.direction.y < 0) closest = Math.min(closest, -ray.origin.y / ray.direction.y);
	return closest;
};

export const visible = function (sim: Sim, from: Position, to: Position) {
	const start = new Vector3().copy(from);
	const delta = new Vector3().subVectors(to, start);
	const length = delta.length();
	return obstruction(sim.mission.buildings, new Ray(start, delta.normalize()), length) >= length;
};

// The same segment test drives the scope, hitscan fire, and swept projectile collisions.
export const trace = function (sim: Sim, source: Unit, from: Position, to: Position) {
	const start = new Vector3().copy(from);
	const delta = new Vector3().subVectors(to, start);
	const length = delta.length();
	const ray = new Ray(start, delta.normalize());
	let closest = obstruction(sim.mission.buildings, ray, length);
	let target: Unit | null = null;
	const contact = new Vector3();
	for (const unit of sim.units) {
		if (unit.hp <= 0 || unit.kind === 'tower' && unit !== sim.tower || (unit.team === 'hostile') === (source.team === 'hostile')) continue;
		const box = new Box3(
			new Vector3(unit.x - unit.radius, unit.y, unit.z - unit.radius),
			new Vector3(unit.x + unit.radius, unit.y + unit.height, unit.z + unit.radius),
		);
		if (!box.containsPoint(start) && !ray.intersectBox(box, contact)) continue;
		const travel = box.containsPoint(start) ? 0 : start.distanceTo(contact);
		if (travel >= closest) continue;
		closest = travel;
		target = unit;
	}
	return { at: ray.at(closest, contact), target, blocked: closest < length };
};

export const sectionAt = function (unit: Unit, at: Position, facing = unit.yaw): Section {
	if (unit.height < 9 || unit.kind === 'tower') return 'core';
	if (at.y < unit.y + unit.height * .4) return 'legs';
	const across = (at.x - unit.x) * Math.cos(facing) + (at.z - unit.z) * Math.sin(facing);
	return Math.abs(across) < unit.radius * .53 ? 'core' : across > 0 ? 'right' : 'left';
};

// Search only on lost sight, at a staggered cadence. Nodes are corners of buildings
// expanded for the walker's shoulders; a drone can fly over shorter obstructions.
export const detour = function (sim: Sim, unit: Unit, desired: Point): Point {
	const boxes = sim.mission.buildings.filter(function (b) { return b.h >= unit.y; })
		.map(function (b) { return bounds(b, unit.radius - .1); });
	// A requested orbit point or formation slot can fall inside a warehouse.
	// Project it onto the closest free side rather than searching for an impossible route.
	const limit = sim.mission.size - unit.radius;
	const goal = { x: clamp(desired.x, -limit, limit), z: clamp(desired.z, -limit, limit) };
	for (const { min, max } of boxes) {
		if (goal.x < min.x || goal.x > max.x || goal.z < min.z || goal.z > max.z) continue;
		const x = goal.x - min.x < max.x - goal.x ? min.x - .5 : max.x + .5;
		const z = goal.z - min.z < max.z - goal.z ? min.z - .5 : max.z + .5;
		if (Math.abs(goal.x - x) < Math.abs(goal.z - z)) goal.x = x;
		else goal.z = z;
	}
	const clear = function (a: Point, b: Point) {
		const ray = new Ray(new Vector3(a.x, 0, a.z), new Vector3(b.x - a.x, 0, b.z - a.z).normalize());
		const contact = new Vector3();
		const range = distance(a, b);
		return !boxes.some(function (box) {
			if (box.min.x > Math.max(a.x, b.x) || box.max.x < Math.min(a.x, b.x) ||
				box.min.z > Math.max(a.z, b.z) || box.max.z < Math.min(a.z, b.z)) return false;
			return ray.intersectBox(box, contact) && contact.distanceTo(ray.origin) < range;
		});
	};
	if (clear(unit, goal)) return goal;
	const nodes = boxes.flatMap(function (box) {
		return [box.min.x - 2, box.max.x + 2].flatMap(function (x) {
			return [box.min.z - 2, box.max.z + 2].map(function (z) { return { x, z }; });
		});
	}).filter(function (p) {
		return Math.max(Math.abs(p.x), Math.abs(p.z)) < sim.mission.size - unit.radius;
	});
	const open: { point: Point; first: Point; cost: number; estimate: number }[] = [{ point: unit, first: unit, cost: 0, estimate: 0 }];
	const costs = new Map<Point, number>();
	while (open.length) {
		open.sort(function (a, b) { return b.estimate - a.estimate; });
		const current = open.pop();
		if (!current || current.cost > (costs.get(current.point) ?? Infinity)) continue;
		if (clear(current.point, goal)) return current.first;
		for (const point of nodes) {
			const cost = current.cost + distance(current.point, point);
			if (cost >= (costs.get(point) ?? Infinity) || !clear(current.point, point)) continue;
			costs.set(point, cost);
			open.push({ point, first: current.point === unit ? point : current.first,
				cost, estimate: cost + distance(point, goal) });
		}
	}
	return goal;
};
