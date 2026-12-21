export type Point = { x: number; z: number };
export type Circle = Point & { radius: number };
export type Biome = 'forest' | 'beach' | 'mountain';
export const biome = function(z: number): Biome {
	return z < -60 ? 'mountain' : z > 60 ? 'beach' : 'forest';
};
export const home = { x: 0, z: 16 };
export const lookout = { x: 0, z: 32 };
export const sites = [
	{ x: 0, z: -34 }, { x: -112, z: 7 }, { x: 112, z: -4 },
	{ x: 107, z: 111 }, { x: 0, z: 126 }, { x: -110, z: 119 },
	{ x: -112, z: -121 }, { x: 112, z: -115 }, { x: 0, z: -137 },
];
export const backwaters = [
	{ x: -312, z: 23, radius: 8 }, { x: -236, z: -35, radius: 6 },
	{ x: 274, z: 5, radius: 7 },
];
export const waters: Circle[] = [
	{ x: -9, z: 2, radius: 5 }, { x: 36, z: -28, radius: 6 },
	{ x: -88, z: -22, radius: 8 }, { x: 123, z: 29, radius: 7 },
	{ x: 77, z: 92, radius: 6 }, { x: 6, z: 89, radius: 6 },
	{ x: -82, z: 111, radius: 7 }, { x: -144, z: -104, radius: 6 },
	{ x: 85, z: -131, radius: 6 }, { x: 4, z: -98, radius: 5 },
	{ x: -52, z: 54, radius: 7 }, { x: -46, z: -73, radius: 8 },
	{ x: 157, z: -67, radius: 5 },
	...backwaters,
];
export const clearings: Circle[] = [
	{ ...lookout, radius: 10 }, { ...home, radius: 12 },
	...sites.map(function(point) { return { ...point, radius: 19 }; }),
	{ x: 3, z: 0, radius: 7 }, { x: 0, z: -12, radius: 6 },
];
export const distance = function(a: Point, b: Point): number {
	return Math.hypot(b.x - a.x, b.z - a.z);
};
export const heading = function(a: Point, b: Point): number {
	return Math.atan2(b.x - a.x, b.z - a.z);
};
export const offset = function(point: Point, yaw: number, amount: number): Point {
	return { x: point.x + Math.sin(yaw) * amount, z: point.z + Math.cos(yaw) * amount };
};
export const clamp = function(value: number, low: number, high: number): number {
	return Math.max(low, Math.min(high, value));
};
export const angle = function(yaw: number): number {
	return Math.atan2(Math.sin(yaw), Math.cos(yaw));
};

// Two narrow cuts in the old valley rim lead into broad side basins.
export const rim = 180;
export const neck = 204;
export const edge = 342;
export const breadth = 78;
export const throat = 9;
export const gorge = { x: -216, z: 0 };
export const fen = { x: 216, z: 0 };
// The shore approach from the western spring skirts Sunken Bluff. Even the
// nearest edge of this clue is beyond the pack's 32 m pursuit radius.
export const hide = { x: -94, z: 154 };
export const source = { x: 0, z: -166 };
export const arch = { x: -278, z: 0 };
export const stones = [
	{ x: 244, z: 0 }, { x: 296, z: -43 }, { x: 316, z: 32 },
] as const;
// Flank the approaches, leaving the centre of each island clear.
export const pillars = stones.flatMap(function(p) {
	return [-1, 1].map(side => ({ x: p.x + 3.8 * side, z: p.z + 3.8 * side, radius: .92 }));
});
export const caches = [
	{ x: -320, z: -55, name: 'The winter larder', story: 'A hollow full of bleached antlers. Under the oldest, a marrow bone still wrapped in moss. Mother always saved the best for last.' },
	{ x: -260, z: 58, name: 'Red dust', story: 'Two beds in the shelter of a broken pillar. We used to wake up as red as Mother, no matter the colour of our coats.' },
	{ x: 239, z: -59, name: 'Frog song', story: 'Pip would wait until the marsh fell quiet, then croak once. A thousand voices would answer. He could keep it up all night.' },
	{ x: 253, z: 55, name: 'The high nest', story: 'The water rose to the fork of this tree one spring. Mother swam us across, one at a time, with the others crying on the bank.' },
];
export type Region = Biome | 'gorge' | 'fen';
export const region = function(p: Point): Region {
	return p.x < -rim ? 'gorge' : p.x > rim ? 'fen' : biome(p.z);
};
export const fenLevel = 3.9;
