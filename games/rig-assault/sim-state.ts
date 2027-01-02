import type { NavGrid } from 'ecspresso/plugins/ai/pathfinding';
import type { indexFootprints } from './footprints';
import type { Route } from './sim-space';
import type { Battle, Control, Point, Setup, Shot, Unit, Weapon, Wreck } from './types';

export type Lane = 0 | 1 | 2;

// One crew slot persists between reinforcement waves. Its current vehicle,
// order, lock and gunnery state belong to a single life.
export type Driver = {
	unit: Unit;
	lane: Lane;
	index: number;
	spawn: Point;
	replaceAt: number;
	pitchRate: number;
	climb: number;
	target: Unit | null;
	goal: Point;
	shelter?: { wreck: Wreck; threat: Unit; until: number } | { escape: Point; until: number };
	seekAfter?: number;
	preciseMove?: boolean;
	retreat: boolean;
	route: Route;
	command: Control;
	thinkAt: number;
	engageAt: number;
	lead: number;
	drift: number;
	elevation: number;
	salvos: [Salvo | null, Salvo | null];
};
export type Salvo = { left: number; time: number; target: Unit | null };
export type Round = Shot & {
	weapon: Weapon;
	shooter: Unit;
	target: Unit | null;
};
export type Field = {
	battle: Battle;
	grid: NavGrid;
	targets: ReturnType<typeof indexFootprints<Unit>>;
	setup: Setup;
	crew: Driver[];
	rounds: Round[];
	seed: number;
	serial: number;
};
export const random = function (field: Field) {
	field.seed = (Math.imul(field.seed, 1664525) + 1013904223) >>> 0;
	return field.seed / 4294967296;
};
export const controls = function (): Control {
	return {
		throttle: 0, steer: 0, lift: 0, yaw: 0, pitch: 0, fire: [false, false], brake: false,
		weapon: 0, sights: false, triggerPress: null,
	};
};
