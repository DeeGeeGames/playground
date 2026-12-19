// The collision surface, trail colours and scenery placement all use the same survey.
import { clamp, clearings, distance, lookout, waters, type Circle } from './world';
import { echoes } from './lore';

export const smooth = function(low: number, high: number, value: number): number {
	const t = clamp((value - low) / (high - low), 0, 1);
	return t * t * (3 - 2 * t);
};

export const randomStream = function(seed: number) {
	let state = seed;
	return function() {
		state = (Math.imul(1664525, state) + 1013904223) >>> 0;
		return state / 4294967296;
	};
};

export const snow = function(x: number, z: number): number {
	return smooth(45, 90, -z + 10 * Math.sin(x * 0.09) + 6 * Math.cos(x * 0.32 + z * 0.18));
};

export const dune = function(x: number, z: number): number {
	return smooth(49, 96, z + 9 * Math.cos(x * 0.12 + z * 0.09) + 7 * Math.sin(x * 0.34));
};

export const coast = function(x: number): number {
	return 167 + 5 * Math.sin(x * 0.076) + 2 * Math.sin(x * 0.24);
};

// Intersecting tracks through the forest, a high mountain pass and a beach trail.
export const track = function(x: number, z: number): number {
	return Math.min(
		Math.abs(x - 3 * Math.sin(z * 0.1) - 4 * Math.sin(z * 0.03)),
		Math.abs(z - 5 * Math.sin(x * 0.08) + 0.06 * x - 9 * Math.cos(x * 0.042)),
		Math.abs(Math.abs(x) - 111 - 11 * Math.sin(z * 0.074)),
		Math.abs(z + 128 + 8 * Math.cos(x * 0.028) + 5 * Math.sin(x * 0.09)),
		Math.abs(z - 118 - 10 * Math.cos(x * 0.04) + 4 * Math.sin(x * 0.08)),
	);
};

const elevation = function(x: number, z: number): number {
	const alpine = smooth(34, 121, -z);
	const tide = z - coast(x);
	const rolls = (1.15 + 1.8 * alpine) * Math.sin(0.083 * x + 0.035 * z) * Math.cos(0.089 * z)
		+ 0.37 * Math.cos(0.172 * x - 0.076 * z) + 0.33 * Math.sin(0.259 * z + x * 0.13);
	const shelf = 1 - smooth(3, 16, distance({ x, z }, lookout));
	const land = 4.3 + 12 * alpine + rolls * (1 - 0.84 * shelf) + 3.8 * shelf;
	const sand = 0.25 + 0.032 * -tide + 0.41 * rolls * (1 - smooth(-28, -2, tide));
	// The traversable part of the sea stays shallow enough to follow fleeing hares.
	const strand = Math.max(-0.18, Math.min(sand, -tide * 0.035));
	return land + (strand - land) * smooth(43, 107, z);
};

export const springs = waters.map(function(water) {
	return { ...water, level: elevation(water.x, water.z) - 0.35 };
});

const altitude = function(x: number, z: number): number {
	const land = elevation(x, z);
	for (const spring of springs) {
		const edge = distance(spring, { x, z }) - spring.radius;
		if (edge >= 14) continue;
		const bowl = spring.level - 0.16 + 0.42 * smooth(-1.8, 2.4, edge);
		return bowl + (land - bowl) * smooth(2, 14, edge);
	}
	return land;
};

export const extent = 200;
export const pitch = 2;
const cells = extent * 2 / pitch;
const grid = Float32Array.from({ length: (cells + 1) ** 2 }, function(_, i) {
	return altitude((i % (cells + 1)) * pitch - extent, Math.floor(i / (cells + 1)) * pitch - extent);
});

// Sample the same diagonal as the mesh, including in the shallow water.
export const height = function(x: number, z: number): number {
	const u = clamp((x + extent) / pitch, 0, cells);
	const v = clamp((z + extent) / pitch, 0, cells);
	const i = Math.min(cells - 1, Math.floor(u));
	const j = Math.min(cells - 1, Math.floor(v));
	const dx = u - i;
	const dz = v - j;
	const k = i + j * (cells + 1);
	const a = grid[k] ?? 0;
	const b = grid[k + 1] ?? 0;
	const c = grid[k + cells + 1] ?? 0;
	const d = grid[k + cells + 2] ?? 0;
	return dx > dz
		? a + dx * (b - a) + dz * (d - b)
		: a + dz * (c - a) + dx * (d - c);
};

type Feature = Circle & { size: number } & (
	{ kind: 'rock' | 'pine' | 'aspen' | 'snag' | 'hide' | 'ice' } |
	{ kind: 'rib'; side: number }
);

const landmarks = function(): Feature[] {
	const features: Feature[] = [
		{ kind: 'pine', x: 9, z: -58, size: 24, radius: 1.42 },
		{ kind: 'hide', x: -106, z: 142, size: 6, radius: 0.38 },
	];
	for (const side of [-1, 1]) {
		// Both whale falls are open underneath the ribs.
		for (const center of [18, 151]) {
			for (let i = -3; i <= 3; i++) {
				const size = 4.83 - i * i * 0.21;
				features.push({ kind: 'rib', side, size, x: center + 1.89 * i, z: 146 + side * size * 0.74, radius: 0.28 });
			}
		}
		for (let j = 0; j < 4; j++) {
			features.push({ kind: 'ice', x: side * (5 + j * 5), z: -166 + j * 3, size: 18 - j * 2.4, radius: 2.1 });
			features.push({ kind: 'ice', x: -112 + side * (23 + 1.6 * j), z: -124 + j * 4, size: 5 + j * 2, radius: 1.6 });
		}
	}
	return features;
};

const survey = function(): Feature[] {
	const rand = randomStream(466);
	const result: Feature[] = [];
	for (let i = -192; i < 192; i += 6) {
		for (let j = -192; j < 168; j += 6) {
			const x = i + 1 + 4 * rand();
			const z = j + 1 + 4 * rand();
			const wood = Math.sin(x * 0.13 + z * 0.09) * Math.sin(z * 0.081);
			const mountain = snow(x, z);
			const shore = dune(x, z);
			const fringe = Math.abs(x) > 180 || z < -180;
			if (!fringe && rand() > 0.63 + 0.41 * wood - 0.16 * mountain - 0.43 * shore) continue;
			if (z > coast(x) - 3 || track(x, z) < 2.7) continue;
			const point = { x, z };
			if (clearings.some(function(p) { return distance(p, point) < p.radius + 1.5; })) continue;
			if (waters.some(function(p) { return distance(p, point) < p.radius + 1.4; })) continue;
			if (rand() < 0.13 + 0.35 * mountain + 0.4 * shore) {
				const radius = 0.48 + rand() ** 2 * (1.15 + mountain * 0.83 + shore);
				result.push({ x, z, radius, kind: 'rock', size: radius * (0.83 + rand() * 1.63) });
			} else {
				// Saplings around the home spring preserve the view from the lookout.
				const sapling = x > -17 && x < -5 && z > -18 && z < 8;
				const size = (5 + rand() * 9 + wood * 1.8) * (1 - shore * 0.4) * (sapling ? 0.43 : 1);
				const kind = rand() < 0.045 + shore * 0.66 ? 'snag'
					: Math.cos(0.15 * x) + Math.sin(0.11 * z) > 0.67 + mountain + shore ? 'aspen' : 'pine';
				result.push({ x, z, radius: 0.14 + size * 0.013, kind, size });
			}
		}
	}
	const placed = landmarks();
	return placed.concat(result.filter(function(item) {
		if (clearings.some(function(e) { return distance(e, item) < e.radius + item.radius; })) return false;
		if (echoes.some(function(e) { return distance(e, item) < 3 + item.radius; })) return false;
		return !placed.some(function(p) { return distance(p, item) < p.radius + item.radius + 0.75; });
	}));
};

export const obstacles: readonly Feature[] = survey();
