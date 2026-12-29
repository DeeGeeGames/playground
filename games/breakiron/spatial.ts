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

// Slab intersection in fractions of the segment, shared by shots, steering and the chase camera.
export const obstruction = function (a: Point, b: Point, blocks: readonly Block[], pad = 0) {
	let block: Block | undefined;
	let t = 1;
	for (const c of blocks) {
		if (c.hp <= 0 || Math.min(a.y, b.y) > c.h + pad) continue;
		const dx = b.x - a.x || 1e-8, dz = b.z - a.z || 1e-8, dy = b.y - a.y || 1e-8;
		const x1 = (c.x - c.w / 2 - pad - a.x) / dx, x2 = (c.x + c.w / 2 + pad - a.x) / dx;
		const z1 = (c.z - c.d / 2 - pad - a.z) / dz, z2 = (c.z + c.d / 2 + pad - a.z) / dz;
		const y1 = -a.y / dy, y2 = (c.h + pad - a.y) / dy;
		const enter = Math.max(0, Math.min(x1, x2), Math.min(z1, z2), Math.min(y1, y2));
		if (enter < t && enter <= Math.min(1, Math.max(x1, x2), Math.max(z1, z2), Math.max(y1, y2))) {
			t = enter;
			block = c;
		}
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
