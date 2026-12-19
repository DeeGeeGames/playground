import type { Deployment, Weapon, Biome, Objective } from './model';

export interface Hex { x: number; y: number }
export type Terrain = 'clear' | 'woods' | 'forest' | 'water' | 'rough' | 'rock';
export interface Tile extends Hex { terrain: Terrain; height: number; limb?: boolean }
export type Side = 'ally' | 'enemy';
export type Mode = 'walk' | 'run' | 'jump' | 'hold';
export type Phase = 'move' | 'fire' | 'physical' | 'end';
export type Section = 'HD' | 'CT' | 'LT' | 'RT' | 'LA' | 'RA' | 'LL' | 'RL';
export interface Part {
	armor: number;
	maxArmor: number;
	rear: number;
	maxRear: number;
	structure: number;
	maxStructure: number;
	crits: string[];
}
export interface Mount {
	weapon: Weapon;
	section: Section;
	ammo: number;
	broken: boolean;
	fired: boolean;
}
export interface Unit extends Hex, Deployment {
	side: Side;
	facing: number;
	twist: number;
	dead: boolean;
	prone: boolean;
	unconscious: boolean;
	shutdown: boolean;
	powerDown: boolean;
	club: 'tree' | 'limb' | null;
	gathered: boolean;
	injuries: number;
	kills: number;
	heat: number;
	heatGain: number;
	parts: Record<Section, Part>;
	mounts: Mount[];
	mode: Mode;
	distance: number;
	damage: number;
	checks: number[];
}
// A route can back up and pivot again on the same hex. Preserve the
// heading used to enter it separately from the final facing of the order.
interface Waypoint extends Hex { entryFacing?: number }
export interface Move extends Hex {
	facing: number;
	mode: Mode;
	cost: number;
	path: Waypoint[];
	distance: number;
	heat: number;
}
export interface Impact extends Move {
	target: string;
	needed: number;
	chance: number;
	damage: number;
	self: number;
}
export interface Shot {
	aimed?: Section | undefined;
	index: number;
	weapon: Weapon;
	section: Section;
	needed: number;
	chance: number; // 0..100
	reason: string; // empty when available
	detail: string; // breakdown
}
export type Strike = 'club' | 'kick' | 'punch' | 'push' | 'pass';
export interface Melee {
	kind: Strike;
	damage: number;
	needed: number;
	chance: number;
}
export interface Fist {
	arm: 'LA' | 'RA';
	damage: number;
	needed: number;
	chance: number;
}
export interface MeleeOption extends Melee {
	fists?: Fist[];
}
export interface BattleEvent {
	kind: 'move' | 'shot' | 'strike' | 'fall' | 'kill' | 'critical' | 'heat';
	source: string;
	target: string;
	weapon: Weapon | null;
	// Recorded when resolving a shot. Advancing a round resets the torso twist.
	mount?: number;
	report?: string;
	twist?: number;
	facing?: number;
	pushed?: boolean;
	hit: boolean;
	damage: number;
	text: string;
	path: Waypoint[];
	mode: Mode;
}
export interface Order {
	arm?: Fist['arm'];
	source: string;
	target: string;
	shots: Shot[];
	melee: Melee | null;
}
export interface Battle {
	seed: number;
	biome: Biome;
	objective: Objective;
	tiles: Tile[];
	units: Unit[];
	round: number;
	limit: number;
	phase: Phase;
	active: string; // unit id
	initiative: Side;
	queue: string[];
	orders: Order[];
	impacts: {source: string; impact: Impact}[];
	log: string[]; // oldest first
	events: BattleEvent[]; // last action; cleared by next action
	result: 'win' | 'loss' | null;
	reason: string;
	beacon: Hex;
	progress: number;
	required: number;
	vip: string; // enemy lead id
}
