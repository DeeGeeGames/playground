import { structure } from './structure';
import { indexFootprints } from './footprints';
import { outcrop } from './outcrop';
import type { Point, Wreck } from './types';

export type Biome = 'pass' | 'mesa' | 'alpine' | 'woodland' | 'caldera';
export type Elevation = (x: number, z: number) => number;
type Front = Readonly<Point & { north: Point; south: Point }>;
type Road = Readonly<{ width: number; points: readonly Point[] }>;
export type Battlefield = Readonly<{
	name: string;
	biome: Biome;
	description: string;
	boundary: number;
	fronts: readonly [Front, Front, Front];
	roads: readonly Road[];
	obstacles: readonly Cover[];
	vents: readonly Point[];
	elevation: Elevation;
}>;

export const p = function (x: number, z: number) { return { x, z }; };
export const front = function (north: Point, objective: Point, south: Point): Front {
	return { ...objective, north, south };
};
export const road = function (width: number, ...points: Point[]): Road { return { width, points }; };

// Broad, shallow folds keep cross-valley fire possible. The hills steepen only
// outside the manoeuvre area, where they join the surrounding mountain range.
const passHeight = function (x: number, z: number): number {
	const rim = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 540);
	return 2.1 * Math.cos(x * .022) * Math.sin(z * .014)
		+ 1.4 * Math.sin((x + z) * .029) + 2.4 * Math.sin(x * .032)
		+ .48 * Math.cos(.061 * x - z * .053) + .001 * rim * rim;
};

type Site = 'bluff' | 'reservoir' | 'relay' | 'depot' | 'stack';
export type Cover = Readonly<{ x: number; z: number; r: number; h: number; site: Site }>;

export const site = function (site: Site, x: number, z: number, r: number, h: number): Cover {
	return { site, x, z, r, h };
};

// The strategic map, projectile traces and scenery all refer to these footprints.
// Stagger the shoulders of each pass, leaving a route across either flank.
const passCover: readonly Cover[] = [
	site('reservoir', -401, -97, 18, 23),
	site('reservoir', -397, -48, 15, 16),
	site('stack', -257, -102, 14, 27),
	site('depot', -262, -29, 19, 10),
	site('relay', -83, -34, 16, 18),
	site('depot', 76, -19, 20, 13),
	site('depot', -77, 32, 16, 12),
	site('stack', 86, 42, 12, 19),
	site('depot', 254, 83, 19, 13),
	site('depot', 396, 34, 15, 9),
	site('reservoir', 412, 103, 19, 19),
	site('stack', 251, 19, 12, 19),
	...[-1, 1].flatMap(function (d) {
		return [
			site('bluff', d * 481, d * 21, 34, 31),
			site('bluff', d * 409, d * 227, 24, 17),
			site('bluff', d * 221, d * 177, 28, 15),
			site('bluff', d * 174, d * 253, 21, 19),
			site('bluff', d * 164, d * -64, 35, 28),
			site('bluff', d * 86, d * -198, 24, 13),
			site('bluff', d * 252, d * -269, 22, 15),
			site('bluff', d * 432, d * -180, 32, 26),
			site('bluff', d * 172, d * 413, 37, 34),
			site('bluff', d * 487, d * 443, 31, 18),
			site('relay', d * 212, d * 490, 13, 15),
			site('depot', d * 82, d * 477, 17, 11),
			site('reservoir', d * 412, d * 474, 17, 20),
		];
	}),
];

export const kestrel: Battlefield = {
	name: 'Kestrel Pass', biome: 'pass', boundary: 600,
	description: 'Pine valley · Short sight lines between industrial compounds.',
	fronts: [
		front(p(-330, -355), p(-330, -65), p(-330, 355)),
		front(p(0, -355), p(0, 0), p(0, 355)),
		front(p(330, -355), p(330, 65), p(330, 355)),
	],
	roads: [
		road(11, p(-374, -345), p(374, -345)), road(11, p(-374, 345), p(374, 345)),
		...[-330, 0, 330].map(x => road(15, p(x, -704), p(x, 704))),
		road(19, p(-725, -143), p(725, 143)),
	],
	obstacles: passCover, vents: [p(498, -410), p(-439, 331)], elevation: passHeight,
};

// Sample the new relief once per deployment. Interpolate the two triangles of
// each square exactly as PlaneGeometry draws them, including the diagonal.
const heightfield = function (map: Battlefield, extent: number, segments: number): Elevation {
	const stride = segments + 1, step = extent * 2 / segments;
	const heights = new Float32Array(stride * stride);
	for (let j = 0; j <= segments; j++) {
		for (let i = 0; i <= segments; i++) {
			const x = i * step - extent, z = j * step - extent;
			const rim = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - map.boundary);
			heights[j * stride + i] = map.elevation(x, z) + .003 * rim * rim;
		}
	}
	// Level the foundations and grade their shoulders into the surrounding slope.
	for (const { x, z, r, site } of map.obstacles) {
		if (site === 'bluff') continue;
		const base = map.elevation(x, z);
		const reach = r + 30;
		for (let j = Math.ceil((z + extent - reach) / step); j <= (z + extent + reach) / step; j++) {
			for (let i = Math.ceil((x + extent - reach) / step); i <= (x + extent + reach) / step; i++) {
				const distance = Math.hypot(i * step - extent - x, j * step - extent - z);
				const t = Math.min(1, Math.max(0, (distance - r) / 30));
				const index = j * stride + i;
				heights[index] = base + ((heights[index] ?? base) - base) * t * t * (3 - 2 * t);
			}
		}
	}
	return function (x, z) {
		const u = Math.max(0, Math.min(segments, (x + extent) / step));
		const v = Math.max(0, Math.min(segments, (z + extent) / step));
		const i = Math.min(segments - 1, Math.floor(u)), j = Math.min(segments - 1, Math.floor(v));
		const dx = u - i, dz = v - j, index = j * stride + i;
		const east = heights[index + 1] ?? 0, south = heights[index + stride] ?? 0;
		if (dx + dz <= 1) return (heights[index] ?? 0) * (1 - dx - dz) + east * dx + south * dz;
		return (heights[index + stride + 1] ?? 0) * (dx + dz - 1) + east * (1 - dz) + south * (1 - dx);
	};
};

export const createTerrain = function (map: Battlefield) {
	const extent = map.boundary + 104, segments = extent / 4;
	const ground = map === kestrel ? passHeight : heightfield(map, extent, segments);
	const covers = map.obstacles.map(function (o) {
		const y = ground(o.x, o.z);
		const model = o.site === 'bluff' ? outcrop(map.biome, ground, o) : structure(o, y);
		// Keep flight clearance independent of the precise projectile bounds.
		return { ...o, model, top: o.site === 'bluff' ? model.summit : y + o.h };
	});
	const coverIndex = indexFootprints(covers, cover => cover.model.radius);
	const wrecks: Wreck[] = [];
	const wreckIndex = indexFootprints(wrecks, wreck => wreck.r);
	return { map, ground, covers, coverIndex, extent, segments, wrecks, wreckIndex, wreckRevision: 0 };
};
export type Terrain = ReturnType<typeof createTerrain>;
