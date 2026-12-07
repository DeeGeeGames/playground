export interface Point {
	readonly x: number;
	readonly z: number;
}

export const FIELD = {
	halfWidth: 144,
	far: -156,
	near: 96,
	wallDepth: 5.4,
	liftZ: 78,
	spawnHalfWidth: 132,
	flightFar: -142,
	flightNear: 87,
	height: 8.5,
	maxSwarm: 1000,
} as const;

export const WALL = {
	sectionWidth: 4,
	firstOpening: 2.35,
	damagePerSecond: 2.2,
	widenPerDamage: 0.032,
} as const;

export const BURROW = { radius: 4.4, health: 24, warningTime: 6, collapseNotice: 2.5 } as const;

export const CLOCK = {
	step: 1 / 60,
	duration: 180,
	baseHull: 100,
	damagePerLeak: 0.145,
} as const;

export const ARSENAL = {
	fireRange: 42,
	focusPickRadius: 3,
	cannon: {
		cadenceTicks: 16, radius: 2.15, turnSpeed: 1.6, rangeSpeed: 45, impactHeight: 0.25,
		spreadHalfAngle: 5 * Math.PI / 180, maxTravel: 180, burrowDamage: 1,
	},
	rocket: { cooldown: 4.5, radius: 5.1, burrowDamage: 6 },
	bomb: { cooldown: 18, duration: 2.45, interval: 0.115, radius: 6.7, burrowDamage: 10 },
} as const;

export const BREACH_TARGET: Point = { x: 0, z: 0 };
export const CANNON_MOUNTS = [
	{ x: -1.52, height: 1.45, barrel: 1.3, auxiliary: false },
	{ x: 1.52, height: 1.45, barrel: 1.3, auxiliary: false },
	{ x: -4.47, height: 1.16, barrel: 1.6, auxiliary: true },
	{ x: 4.47, height: 1.16, barrel: 1.6, auxiliary: true },
] as const;

export const rigHeight = function (elapsed: number): number {
	return FIELD.height + Math.sin(elapsed * 5) * 0.29;
};

export const cannonPitch = function (pivotHeight: number, groundRange: number): number {
	return Math.atan2(pivotHeight - ARSENAL.cannon.impactHeight, groundRange);
};

export const WALL_OPTIONS = [
	{ label: 'Brittle', health: 24 },
	{ label: 'Standard', health: 38 },
	{ label: 'Reinforced', health: 56 },
] as const;

export const PRESSURE_OPTIONS = [
	{ label: 'Light', multiplier: 0.7 },
	{ label: 'Standard', multiplier: 1 },
	{ label: 'Heavy', multiplier: 1.32 },
] as const;

export interface FieldSetup {
	readonly wall: (typeof WALL_OPTIONS)[number];
	readonly pressure: (typeof PRESSURE_OPTIONS)[number];
}

export interface FlightActions {
	readonly move: Point;
	readonly aim: Point;
	readonly focus?: Point | 'clear';
	readonly rocket: boolean;
	readonly bomb: boolean;
}

export const START_AIM: Point = { x: 0, z: -22 };
export const DEFAULT_SETUP: FieldSetup = { wall: WALL_OPTIONS[1], pressure: PRESSURE_OPTIONS[1] };

export const distanceSquared = function (a: Point, b: Point): number {
	return (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
};

export const inFireRange = function (rig: Point, target: Point): boolean {
	return distanceSquared(rig, target) <= ARSENAL.fireRange ** 2;
};

export const clamp = function (value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
};

export const mix = function (a: number, b: number, amount: number): number {
	return a + (b - a) * amount;
};

export const smooth = function (value: number): number {
	const unit = clamp(value, 0, 1);
	return unit * unit * (3 - 2 * unit);
};

export const unitVector = function (x: number, z: number): Point {
	const scale = Math.max(1, Math.hypot(x, z));
	return { x: x / scale, z: z / scale };
};

export const safeAim = function (point: Point): Point {
	return {
		x: clamp(point.x, -FIELD.halfWidth, FIELD.halfWidth),
		z: clamp(point.z, FIELD.far, FIELD.near),
	};
};

export const createRandom = function (seed: number): () => number {
	let state = seed >>> 0;
	return function () {
		state ^= state << 13;
		state ^= state >>> 17;
		state ^= state << 5;
		return (state >>> 0) / 4294967296;
	};
};
