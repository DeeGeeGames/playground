import type { Battlefield, Terrain } from './terrain';

export type Kind = 'vanguard' | 'bastion' | 'lancer' | 'hound' | 'tank' | 'heli' | 'turret' | 'soldier';
export type Team = 0 | 1;
export type WeaponKind = 'cannon' | 'auto' | 'laser' | 'lrm' | 'rockets' | 'rifle' | 'missile';
export type Point = { x: number; z: number };
export type Position = Point & { y: number };
export type Order =
	| { type: 'move' | 'hold'; point: Point }
	| { type: 'capture'; sector: number }
	| { type: 'attack'; target: number }
	| { type: 'auto' };
export type Weapon = {
	kind: WeaponKind;
	name: string;
	range: number;
	delay: number;
	damage: number;
	speed: number;
	heat: number;
	burst: number;
};
export type Spec = {
	name: string;
	role: string;
	height: number;
	radius: number;
	hp: number;
	speed: number;
	accel: number;
	turn: number;
	slew: number;
	arc: number;
	guns: readonly [Weapon, Weapon];
};

type Loadout =
	| { kind: 'soldier'; equipped: 0 | 1; raised: number; sights: number }
	| { kind: Exclude<Kind, 'soldier'> };

// World axes are metres east (+x), up (+y) and south (+z).
// Heading zero faces north and increases clockwise. Pitch increases upwards.
export type Unit = Position & Loadout & {
	readonly terrain: Terrain;
	id: number;
	team: Team;
	name: string;
	squad: number;
	hp: number;
	hull: number;
	yaw: number;
	pitch: number;
	speed: number;
	turnRate: number;
	slewRate: number;
	vx: number;
	vz: number;
	heat: number;
	overheated: boolean;
	cool: [number, number];
	recoil: [number, number];
	lockId: number | null;
	lock: number;
	lastHit: number;
	incoming?: { yaw: number; rear: boolean };
	order: Order;
	kills: number;
};
export type WreckPart = Point & { r: number; top: number };
export type Wreck = WreckPart & {
	unit: Unit;
	parts: WreckPart[];
	integrity: number;
	collapsedAt: number | null;
};
export type InfantryAim = { weapon: 0 | 1; sights: boolean };
export type Control = InfantryAim & {
	throttle: number;
	steer: number;
	lift: number;
	yaw: number;
	pitch: number;
	fire: [boolean, boolean];
	triggerPress: InfantryAim | null;
	brake: boolean;
};
export type Sector = Point & {
	name: string;
	progress: number;
	owner: Team | null;
	contested: boolean;
};
export type Shot = Position & {
	launch: Effect;
	shooter: Pick<Unit, 'kind'>;
	convergenceTime: number;
	initial: number;
	remaining: number;
	kind: WeaponKind;
	team: Team;
	owner: number;
	vx: number;
	vy: number;
	vz: number;
};
export type Effect = Position & {
	type: 'collapse' | 'fire' | 'impact' | 'kill' | 'capture';
	kind: WeaponKind;
	unit: number;
	team: Team;
	slot?: 0 | 1;
	end?: Position;
	tracerEnd?: Position;
	target?: number;
};
export const modes = ['Conquest', 'Breakthrough', 'Last Battalion'] as const;
export type Mode = typeof modes[number];
export type Setup = {
	mode?: Mode;
	map?: Battlefield;
	seed: number;
	difficulty: 'Recruit' | 'Regular' | 'Veteran';
	formation: 'Balanced' | 'Siege' | 'Rapid';
};
export type Battle = {
	readonly mode: Mode;
	deadline: number;
	stage: number;
	readonly terrain: Terrain;
	time: number;
	units: Unit[];
	sectors: Sector[];
	scores: [number, number];
	losses: [number, number];
	winner: Team | null;
	shots: Shot[];
	effects: Effect[];
	pilot: number | null;
	control: Control;
};
