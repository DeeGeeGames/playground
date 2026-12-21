// The collision surface, trail colours and scenery placement all use the same survey.
import { arch, caches, clamp, clearings, distance, fenLevel, hide, lookout, neck, rim, stones, waters, type Circle } from './world';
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

const islands = [...stones, ...caches.filter(c => c.x > 0), { x: 216, z: 0 }, { x: 274, z: 5 }];
const basin = function(x: number, z: number) {
	if (x < 0) {
		// Wind-scoured floor with high banks and a narrow wash through the arch.
		const bank = smooth(6, 55, Math.abs(z - 7 * Math.sin(x * .081)));
		return 3 + bank * (4 + 3 * Math.cos(x * .087)) + .78 * Math.cos(z * .15 + x * .1) + .28 * Math.sin(z * .27);
	}
	const shoal = .13 * Math.sin(z * .18 + x * .1) + .14 * Math.cos(z * .07 - x * .25);
	const bank = Math.min(...islands.map(p => distance(p, { x, z })));
	return fenLevel - .13 + shoal + (1 - smooth(3, 14, bank)) * 1.17;
};

const elevation = function(x: number, z: number): number {
	if (Math.abs(x) >= neck) return basin(x, z);
	const alpine = smooth(34, 121, -z);
	const tide = z - coast(x);
	const rolls = (1.15 + 1.8 * alpine) * Math.sin(0.083 * x + 0.035 * z) * Math.cos(0.089 * z)
		+ 0.37 * Math.cos(0.172 * x - 0.076 * z) + 0.33 * Math.sin(0.259 * z + x * 0.13);
	const shelf = 1 - smooth(3, 16, distance({ x, z }, lookout));
	const land = 4.3 + 12 * alpine + rolls * (1 - 0.84 * shelf) + 3.8 * shelf;
	const sand = 0.25 + 0.032 * -tide + 0.41 * rolls * (1 - smooth(-28, -2, tide));
	// The traversable part of the sea stays shallow enough to follow fleeing hares.
	const strand = Math.max(-0.18, Math.min(sand, -tide * 0.035));
	const valley = land + (strand - land) * smooth(43, 107, z);
	return Math.abs(x) <= rim ? valley : valley + (basin(x, z) - valley) * smooth(rim, neck, Math.abs(x));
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
export const width = 360;
const columns = width * 2 / pitch;
const rows = extent * 2 / pitch;
const grid = Float32Array.from({ length: (columns + 1) * (rows + 1) }, function(_, i) {
	return altitude((i % (columns + 1)) * pitch - width, Math.floor(i / (columns + 1)) * pitch - extent);
});

// Sample the same diagonal as the mesh, including in the shallow water.
export const height = function(x: number, z: number): number {
	const u = clamp((x + width) / pitch, 0, columns);
	const v = clamp((z + extent) / pitch, 0, rows);
	const i = Math.min(columns - 1, Math.floor(u));
	const j = Math.min(rows - 1, Math.floor(v));
	const dx = u - i;
	const dz = v - j;
	const k = i + j * (columns + 1);
	const a = grid[k] ?? 0;
	const b = grid[k + 1] ?? 0;
	const c = grid[k + columns + 1] ?? 0;
	const d = grid[k + columns + 2] ?? 0;
	return dx > dz
		? a + dx * (b - a) + dz * (d - b)
		: a + dz * (c - a) + dx * (d - c);
};

type Feature = Circle & { size: number } & (
	{ kind: 'rock' | 'pine' | 'aspen' | 'snag' | 'hide' | 'ice' | 'spire' } |
	{ kind: 'rib'; side: number }
);

const landmarks = function(): Feature[] {
	const features: Feature[] = [
		{ kind: 'pine', x: 9, z: -58, size: 24, radius: 1.42 },
		{ kind: 'hide', ...hide, size: 6, radius: 0.38 },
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
	// Preserve the stag's crossing and lines between the three singing stones.
	for (const x of [arch.x, -228, -327]) {
		for (const side of [-1, 1]) features.push({ kind: 'spire', x, z: 15 * side, radius: 5.2, size: 24 });
	}
	const rand = randomStream(105);
	for (let i = 0; i < 380; i++) {
		const x = 211 + rand() * 130;
		const z = rand() * 154 - 77;
		const west = i % 2 === 0;
		const point = { x: west ? -x : x, z };
		const tall = rand() < .54;
		const radius = west ? 1 + rand() * 3.2 : .23 + rand() * .64;
		if (west && Math.abs(z) < 21 || !west && (Math.abs(z) < 8 || Math.abs(x - 305) < 14 || Math.abs(z + (x - 244) * .83) < 9)) continue;
		if ([...caches, ...stones].some(p => distance(p, point) < radius + 7)) continue;
		if (waters.some(p => distance(p, point) < radius + p.radius + 1)) continue;
		if (features.some(p => distance(p, point) < radius + p.radius + 2)) continue;
		features.push({ ...point, kind: west ? tall ? 'spire' : 'rock' : tall ? 'snag' : 'aspen',
			size: west ? radius * (tall ? 3.5 + rand() * 4 : 1.2) : 6 + rand() * 12, radius });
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
		if (Math.abs(item.x) > 163 && Math.abs(item.z) < 13) return false;
		if (clearings.some(function(e) { return distance(e, item) < e.radius + item.radius; })) return false;
		if (echoes.some(function(e) { return distance(e, item) < 3 + item.radius; })) return false;
		return !placed.some(function(p) { return distance(p, item) < p.radius + item.radius + 0.75; });
	}));
};

export const obstacles: readonly Feature[] = survey();
