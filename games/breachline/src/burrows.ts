import { BURROW } from './field';
import type { Point } from './field';

export interface Burrow {
	readonly id: number;
	readonly point: Point;
	readonly opensAt: number;
	readonly sealsAt: number;
	readonly rate: number;
	credit: number;
	health: number;
	collapsedAt: number | undefined;
}

// The first contact is close to deployment. Later openings give the player reasons to patrol both flanks.
const sites: readonly [x: number, z: number, opensAt: number, duration: number, rate: number][] = [
	[-20, -30, 6, 22, 5],
	[39, -38, 19, 26, 5],
	[-65, -39, 33, 26, 5],
	[85, -51, 46, 29, 5.5],
	[6, -51, 57, 29, 5.5],
	[-99, -52, 68, 29, 5.5],
	[49, -33, 80, 30, 5.5],
	[-33, -40, 92, 32, 6],
	[106, -42, 104, 33, 6],
	[-73, -42, 115, 33, 6],
	[13, -33, 126, 34, 6],
	[72, -33, 137, 34, 6],
	[-46, -32, 148, 32, 6],
	[-2, -37, 159, 21, 6],
];

export const createBurrows = function (): readonly Burrow[] {
	return sites.map(([x, z, opensAt, duration, rate], index) => ({
		id: index + 1, point: { x, z }, opensAt, sealsAt: opensAt + duration, rate, credit: 0,
		health: BURROW.health, collapsedAt: undefined,
	}));
};

export const burrowPhase = function (burrow: Burrow, elapsed: number): 'warning' | 'open' | 'collapsed' | undefined {
	if (burrow.collapsedAt !== undefined) return 'collapsed';
	if (elapsed >= burrow.sealsAt || elapsed < burrow.opensAt - BURROW.warningTime) return undefined;
	return elapsed < burrow.opensAt ? 'warning' : 'open';
};
