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
export const waters: Circle[] = [
	{ x: -9, z: 2, radius: 5 }, { x: 36, z: -28, radius: 6 },
	{ x: -88, z: -22, radius: 8 }, { x: 123, z: 29, radius: 7 },
	{ x: 77, z: 92, radius: 6 }, { x: 6, z: 89, radius: 6 },
	{ x: -82, z: 111, radius: 7 }, { x: -144, z: -104, radius: 6 },
	{ x: 85, z: -131, radius: 6 }, { x: 4, z: -98, radius: 5 },
	{ x: -52, z: 54, radius: 7 }, { x: -46, z: -73, radius: 8 },
	{ x: 157, z: -67, radius: 5 },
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
