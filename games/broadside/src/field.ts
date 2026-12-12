import { aimAt, type Point } from './simulation';

// The same projection drives the swarm, the barrels, the reticle and pointer inversion.
const edge = 0.018;
const cloud = 0.116;
export const horizon = function (x: number) { return 0.551 + x * 0.065; };

export const project = function (point: Point): Point {
	const x = edge + point.x * (1 - 2 * edge);
	return { x, y: cloud + point.y * (horizon(x) - cloud) };
};

export const fromPointer = function (x: number, y: number) {
	return aimAt((x - edge) / (1 - 2 * edge), (y - cloud) / (horizon(x) - cloud));
};
