import { canCrush, traceWreck } from './wrecks';
import { createNavGrid, findPath, type NavGrid } from 'ecspresso/plugins/ai/pathfinding';
import { castShape3D } from 'ecspresso/plugins/physics/collision3D';
import { specs } from './armory';
import type { Terrain } from './terrain';
import type { Kind, Point, Position, Unit, Wreck } from './types';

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

// Cover extends downward indefinitely. A finite cylinder reaching below
// both endpoints covers the whole segment, including steep roof hits.
export const traceCover = function ({ ground, coverIndex, wreckIndex }: Terrain, from: Position, dx: number, dy: number, dz: number) {
	const to = { x: from.x + dx, y: from.y + dy, z: from.z + dz };
	const low = Math.min(from.y, to.y);
	let time = Infinity;
	for (const { x, z, model } of coverIndex.along(from, to)) {
		const { summit: top, radius } = model;
		if (low > top) continue;
		const height = top - low + 1;
		const entry = castShape3D({ from, to }, {
			position: { x, y: top - height / 2, z }, shape: { radius, height },
		});
		if (!entry || entry.fraction >= time) continue;
		time = Math.min(time, model.trace(from, dx, dy, dz));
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
	let wreck: Wreck | undefined;
	for (const candidate of wreckIndex.along(from, to)) {
		const fraction = traceWreck(candidate, from, to);
		if (fraction >= time) continue;
		time = fraction;
		wreck = candidate;
	}
	return { time, wreck };
};

export const obstruction = function (terrain: Terrain, from: Position, dx: number, dy: number, dz: number) {
	return traceCover(terrain, from, dx, dy, dz).time;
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

export const clearPoint = function ({ map, covers, wrecks }: Terrain, point: Point, radius: number, ignoreWrecks = false): Point {
	const edge = map.boundary - radius;
	let x = clamp(point.x, -edge, edge);
	let z = clamp(point.z, -edge, edge);
	const obstacles = ignoreWrecks || !wrecks.length ? covers : [...covers, ...wrecks.filter(w => w.integrity).flatMap(w => w.parts)];
	for (const o of obstacles) {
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

const clearRoute = function (unit: Unit, goal: Point, start: Point = unit) {
	const dx = goal.x - start.x;
	const dz = goal.z - start.z;
	const blocked = function (o: Point & { r: number }, padding: number) {
		const dot = (o.x - start.x) * dx + (o.z - start.z) * dz;
		// Let a unit that has brushed a wall drive away from it.
		if (dot <= 0) return false;
		const t = Math.min(1, dot / (dx * dx + dz * dz));
		return (start.x + t * dx - o.x) ** 2 + (start.z + t * dz - o.z) ** 2 < (o.r + padding) ** 2;
	};
	const radius = specs[unit.kind].radius;
	for (const o of unit.terrain.covers) {
		if (unit.kind === 'heli' && unit.y > o.top + 5) continue;
		if (blocked(o, radius + 2)) return false;
	}
	if (unit.kind === 'heli' || canCrush(unit.kind)) return true;
	for (const wreck of unit.terrain.wrecks) {
		if (wreck.integrity && wreck.parts.some(p => blocked(p, radius + .15))) return false;
	}
	return true;
};

export type Route = { destination: Point; via: Point[]; revision?: number };

const nearbyCells = function (grid: NavGrid, index: number, span: number, visit: (cell: number, point: Point) => void) {
	const center = grid.cellToXY(index);
	for (let y = Math.max(0, center.y - span); y <= Math.min(grid.height - 1, center.y + span); y++) {
		for (let x = Math.max(0, center.x - span); x <= Math.min(grid.width - 1, center.x + span); x++) {
			const cell = grid.cellFromXY(x, y);
			const point = grid.cellToWorld(cell);
			visit(cell, { x: point.x, z: point.y });
		}
	}
};

// Stamp temporary obstacles onto a copy only when planning a detour.
// Keep the start traversable for a unit already brushing a wreck.
const detourGrid = function (grid: NavGrid, unit: Unit, from: number) {
	if (unit.kind === 'heli' || canCrush(unit.kind) || !unit.terrain.wrecks.length) return grid;
	const cells = grid.cells.slice();
	for (const wreck of unit.terrain.wrecks) {
		if (!wreck.integrity) continue;
		const pad = wreck.r + specs[unit.kind].radius + grid.cellSize / 2;
		const center = grid.worldToCell(wreck.x, wreck.z);
		nearbyCells(grid, center, Math.ceil(pad / grid.cellSize), function (cell, point) {
			if (cell !== from && range(point, wreck) < pad) cells[cell] = 0;
		});
	}
	return { ...grid, cells };
};

// A shelter point can share a blocked 10 m cell with the wreck. Route
// to a clear approach on the requested side, then walk the final metres.
const approachCell = function (grid: NavGrid, unit: Unit, goal: Point, to: number) {
	let best = Infinity, approach = to;
	nearbyCells(grid, to, 2, function (cell, start) {
		if (!grid.cells[cell]) return;
		const distance = range(start, goal);
		if (distance >= best || !clearRoute(unit, goal, start)) return;
		best = distance;
		approach = cell;
	});
	return approach;
};

// Cut across clear terrain, and use ECSpresso's A* only when a direct
// approach is blocked. A cached corridor can serve a moving attack target.
export const waypoint = function (grid: NavGrid, unit: Unit, goal: Point, route: Route) {
	if (clearRoute(unit, goal)) {
		route.via.length = 0;
		return goal;
	}
	if (!route.via.length || range(route.destination, goal) > 22 || route.revision !== unit.terrain.wreckRevision) {
		route.revision = unit.terrain.wreckRevision;
		route.destination = { x: goal.x, z: goal.z };
		const from = grid.worldToCell(unit.x, unit.z);
		const to = grid.worldToCell(goal.x, goal.z);
		// Long diagonal moves can exhaust the default 10,000-node limit.
		const detour = detourGrid(grid, unit, from);
		const approach = detour !== grid && !detour.cells[to] ? approachCell(detour, unit, goal, to) : to;
		const path = findPath(detour, from, approach, {
			maxNodesExpanded: grid.cells.length,
			goalTolerance: detour.cells[approach] ? 0 : 2,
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
