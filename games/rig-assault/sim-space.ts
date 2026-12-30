import { createNavGrid, findPath, type NavGrid } from 'ecspresso/plugins/ai/pathfinding';
import { specs } from './armory';
import type { Terrain } from './terrain';
import type { Kind, Point, Position, Unit } from './types';

export const minPitch = -.82;
export const maxPitch = .85;

export const clamp = function (value: number, low: number, high: number) {
	return Math.min(high, Math.max(low, value));
};
export const angle = function (radians: number) {
	return radians - Math.PI * 2 * Math.floor((radians + Math.PI) / (Math.PI * 2));
};
export const range = function (a: Point, b: Point) {
	return Math.hypot(a.x - b.x, a.z - b.z);
};
export const bearing = function (a: Point, b: Point) {
	return Math.atan2(b.x - a.x, a.z - b.z);
};

// First intersection along a segment, including steep shots through the roof.
// Time is a fraction of the segment, Infinity denotes a miss.
export const columnHit = function (
	from: Position, dx: number, dy: number, dz: number,
	center: Point, radius: number, floor: number, top: number,
) {
	const x = center.x - from.x;
	const z = center.z - from.z;
	const length2 = dx * dx + dz * dz;
	const dot = x * dx + z * dz;
	const c = x * x + z * z - radius * radius;
	if (c > 0 && (dot <= 0 || dot >= length2 && c > 2 * dot - length2)) return Infinity;
	const disc = dot * dot - length2 * c;
	if (disc < 0) return Infinity;
	const root = Math.sqrt(disc);
	let start = length2 ? Math.max(0, (dot - root) / length2) : 0;
	let end = length2 ? Math.min(1, (dot + root) / length2) : 1;
	if (dy !== 0) {
		start = Math.max(start, ((dy > 0 ? floor : top) - from.y) / dy);
		end = Math.min(end, ((dy > 0 ? top : floor) - from.y) / dy);
	} else if (from.y < floor || from.y > top) return Infinity;
	return start <= end ? start : Infinity;
};

export const obstruction = function ({ ground, covers }: Terrain, from: Position, dx: number, dy: number, dz: number) {
	let time = Infinity;
	for (const cover of covers) {
		const entry = columnHit(from, dx, dy, dz, cover, cover.rock?.radius ?? cover.r, -Infinity, cover.top);
		if (entry >= time) continue;
		time = cover.rock ? Math.min(time, cover.rock.trace(from, dx, dy, dz)) : entry;
	}
	// Single sample for most moving projectiles, multiple samples for beams.
	const steps = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dz * dz) / 8));
	for (let i = 1; i <= steps && i / steps < time; i++) {
		const t = i / steps;
		const y = from.y + dy * t;
		if (y > ground(from.x + dx * t, from.z + dz * t)) continue;
		let low = (i - 1) / steps;
		time = t;
		for (let j = 0; j < 5; j++) {
			const mid = (low + time) / 2;
			if (from.y + dy * mid > ground(from.x + dx * mid, from.z + dz * mid)) low = mid;
			else time = mid;
		}
		break;
	}
	return time;
};

export const navigation = function ({ map, covers }: Terrain) {
	const edge = map.boundary, cells = edge * 2 / 10;
	const grid = createNavGrid({ width: cells, height: cells, cellSize: 10, originX: -edge, originY: -edge });
	for (let cell = 0; cell < grid.cells.length; cell++) {
		const { x, y } = grid.cellToWorld(cell);
		if (covers.some(o => (o.x - x) ** 2 + (o.z - y) ** 2 < (o.r + 7) ** 2)) grid.cells[cell] = 0;
	}
	return grid;
};

export const clearPoint = function ({ map, covers }: Terrain, point: Point, radius: number): Point {
	const edge = map.boundary - radius;
	let x = clamp(point.x, -edge, edge);
	let z = clamp(point.z, -edge, edge);
	for (const o of covers) {
		const dx = x - o.x;
		const dz = z - o.z;
		const r = o.r + radius;
		if (dx * dx + dz * dz >= r * r) continue;
		const yaw = Math.atan2(dx, dz);
		x = o.x + r * Math.sin(yaw);
		z = o.z + r * Math.cos(yaw);
	}
	return { x, z };
};

const clearRoute = function (unit: Unit, goal: Point) {
	const dx = goal.x - unit.x;
	const dz = goal.z - unit.z;
	const padding = specs[unit.kind].radius + 2;
	for (const o of unit.terrain.covers) {
		if (unit.kind === 'heli' && unit.y > o.top + 5) continue;
		const dot = (o.x - unit.x) * dx + (o.z - unit.z) * dz;
		// Let a unit that has brushed a wall drive away from it.
		if (dot <= 0) continue;
		const t = Math.min(1, dot / (dx * dx + dz * dz));
		if ((unit.x + t * dx - o.x) ** 2 + (unit.z + t * dz - o.z) ** 2 < (o.r + padding) ** 2) return false;
	}
	return true;
};

export type Route = { destination: Point; via: Point[] };

// Cut across clear terrain, and use ECSpresso's A* only when a direct
// approach is blocked. A cached corridor can serve a moving attack target.
export const waypoint = function (grid: NavGrid, unit: Unit, goal: Point, route: Route) {
	if (clearRoute(unit, goal)) {
		route.via.length = 0;
		return goal;
	}
	if (!route.via.length || range(route.destination, goal) > 22) {
		route.destination = { x: goal.x, z: goal.z };
		const from = grid.worldToCell(unit.x, unit.z);
		const to = grid.worldToCell(goal.x, goal.z);
		// Long diagonal moves can exhaust the default 10,000-node limit.
		const path = findPath(grid, from, to, {
			maxNodesExpanded: grid.cells.length,
			goalTolerance: grid.cells[to] ? 0 : 2,
		});
		route.via = path?.slice(1).map(function (cell) {
			const p = grid.cellToWorld(cell);
			return { x: p.x, z: p.y };
		}) ?? [];
	}
	for (let i = route.via.length - 1; i >= 0; i--) {
		const via = route.via[i];
		if (!via || !clearRoute(unit, via)) continue;
		route.via.splice(0, i);
		return via;
	}
	return route.via[0] ?? goal;
};

type Mount = readonly [right: number, up: number, front: number];
export const mounts: Record<Kind, readonly [Mount, Mount]> = {
	vanguard: [[3.5, 8.4, 5], [-3.5, 8.4, 3.6]],
	bastion: [[4.8, 10, 5.6], [-4.8, 11.8, 2.8]],
	lancer: [[3.7, 10.8, 2.6], [-3.7, 8.8, 3.6]],
	hound: [[2.25, 6, 3.4], [-2.25, 6.8, 2.2]],
	tank: [[0, 2.6, 7.6], [-.85, 3.3, 2]],
	heli: [[0, 1.1, 5], [-2.9, 1.75, 1.6]],
	turret: [[1.25, 4.4, 4.8], [-1.5, 4.4, 1.8]],
	soldier: [[.133, 1.46, 1.15], [.267, 1.45, .8]],
};

const eyeHeight = 1.7;
// The stock sits behind the eye. The launcher's offset optic looks straight
// along the sight line while the tube points six degrees above it.
export const infantrySights = [
	{ left: 0, height: .126, stock: .065, elevation: 0 },
	{ left: .168, height: .106, stock: .075, elevation: Math.PI / 30 },
] as const;
export const carry = function (slot: 0 | 1, sights: number) {
	const [x, y] = mounts.soldier[slot];
	const { left, height, stock, elevation } = infantrySights[slot];
	return { right: x + (left - x) * sights, up: (y - eyeHeight) * (1 - sights) - height * sights, stock, elevation };
};

export const sightOrigin = function (unit: Unit): Position {
	return { x: unit.x, y: unit.y + (unit.kind === 'soldier' ? eyeHeight : mounts[unit.kind][0][1]), z: unit.z };
};
export const gunOrigin = function (unit: Unit, slot: 0 | 1): Position {
	const mount = mounts[unit.kind][slot];
	const offset = unit.kind === 'soldier' ? carry(slot, unit.sights) : undefined;
	const right = offset?.right ?? mount[0];
	const up = offset ? offset.up + mount[2] * Math.sin(offset.elevation) : 0;
	const front = offset ? mount[2] * Math.cos(offset.elevation) - offset.stock : mount[2];
	const forward = Math.cos(unit.pitch) * front - Math.sin(unit.pitch) * up;
	return {
		x: unit.x + Math.sin(unit.yaw) * forward + Math.cos(unit.yaw) * right,
		y: unit.y + (offset ? eyeHeight : mount[1]) + Math.cos(unit.pitch) * up + Math.sin(unit.pitch) * front,
		z: unit.z - Math.cos(unit.yaw) * forward + Math.sin(unit.yaw) * right,
	};
};

export const center = function (unit: Unit): Position {
	return { x: unit.x, y: unit.y + specs[unit.kind].height * .55, z: unit.z };
};

export const visible = function (from: Position, unit: Unit) {
	const target = center(unit);
	return obstruction(unit.terrain, from, target.x - from.x, target.y - from.y, target.z - from.z) === Infinity;
};
