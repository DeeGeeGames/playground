import { castShape3D } from 'ecspresso/plugins/physics/collision3D';
import type { Block } from './maps';

export interface Ground { x: number; z: number }
export interface Point extends Ground { y: number }
export const clamp = function (x: number, low: number, high: number) { return Math.max(low, Math.min(high, x)); };
export const distance = function (a: Ground, b: Ground) { return Math.hypot(a.x - b.x, a.z - b.z); };
export const heading = function (a: Ground, b: Ground) { return Math.atan2(b.x - a.x, a.z - b.z); };
export const wrap = function (a: number) { return Math.atan2(Math.sin(a), Math.cos(a)); };
export const lerp = function (a: number, b: number, fraction: number) { return a + (b - a) * fraction; };
export const between = function (a: Point, b: Point, fraction: number) {
	return { x: lerp(a.x, b.x, fraction), y: lerp(a.y, b.y, fraction), z: lerp(a.z, b.z, fraction) };
};

// Measure padded dimensions from the near face in world coordinates so a
// segment starting or ending exactly on that face stays on the boundary.
const span = function (start: number, center: number, size: number, pad: number) {
	const edge = start < center ? center - size / 2 - pad : center + size / 2 + pad;
	return 2 * Math.abs(edge - center);
};

// Roundoff at a shared face should neither reorder blocks nor block the destination.
const fractionTolerance = 1e-12;
export const obstruction = function (a: Point, b: Point, blocks: readonly Block[], pad = 0) {
	// Keep the original positive bias along parallel axes. A path skimming
	// the roof or a positive face passes clear unless it starts on the block.
	const to = {
		x: b.x === a.x ? b.x + 1e-8 : b.x,
		y: b.y === a.y ? b.y + 1e-8 : b.y,
		z: b.z === a.z ? b.z + 1e-8 : b.z,
	};
	let block: Block | undefined;
	let t = 1;
	for (const c of blocks) {
		const height = c.h + pad;
		if (c.hp <= 0 || Math.min(a.y, b.y) > height) continue;
		const hit = castShape3D({ from: a, to }, {
			position: { x: c.x, y: height / 2, z: c.z },
			shape: { width: span(a.x, c.x, c.w, pad), height, depth: span(a.z, c.z, c.d, pad) },
		});
		if (!hit || hit.fraction >= t - fractionTolerance) continue;
		t = hit.fraction;
		block = c;
	}
	return { block, t };
};

export const pushOut = function (p: Point, r: number, blocks: readonly Block[]) {
	for (const c of blocks) {
		if (c.hp <= 0 || p.y >= c.h) continue;
		const dx = p.x - c.x, dz = p.z - c.z;
		const ox = c.w / 2 + r - Math.abs(dx), oz = c.d / 2 + r - Math.abs(dz);
		if (ox <= 0 || oz <= 0) continue;
		if (ox < oz) p.x += Math.sign(dx || 1) * ox;
		else p.z += Math.sign(dz || 1) * oz;
	}
	p.x = clamp(p.x, -99, 99);
	p.z = clamp(p.z, -99, 99);
};

// Choose a short visible detour and keep that corner until the hull clears the obstruction.
export const detour = function (from: Point, to: Point, blocks: Block[], radius: number) {
	const { block } = obstruction(from, to, blocks, radius);
	if (!block) return;
	let best: Point | undefined;
	let cost = Infinity;
	for (const x of [-1, 1]) for (const z of [-1, 1]) {
		const corner = { x: block.x + x * (block.w / 2 + radius + 1.8), z: block.z + z * (block.d / 2 + radius + 1.8), y: 0 };
		const dx = distance(from, corner);
		if (dx < 1 || obstruction(from, corner, blocks, radius - .3).block) continue;
		const value = dx + distance(corner, to) + (obstruction(corner, to, [block], radius).block ? 12 : 0);
		if (value < cost) { best = corner; cost = value; }
	}
	return best;
};
