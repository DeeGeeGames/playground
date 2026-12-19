export type Enemy = 'skiff' | 'gunner' | 'ram' | 'mortar' | 'carrier' | 'dredger' | 'citadel' | 'tower';
export interface Point { x: number; y: number }
export interface Circle extends Point { radius: number }
export interface Body extends Circle { vx: number; vy: number; angle: number; hp: number; maxHp: number; flash: number }
export interface Foe extends Body {
	kind: Enemy;
	id: number;
	aim: number;
	tell: number;
	boss: boolean;
	phase: number;
	attack: number;
	cooldown: number;
	rush: number;
}
export interface Orders {
	move: Point;
	aim: Point;
	cast: boolean;
	boost: boolean;
	special: boolean;
}
export interface Loadout {
	armor: number;
	winch: number;
	engine: number;
	head: 'iron' | 'shock' | 'razor';
	difficulty: 'deckhand' | 'skipper' | 'admiral';
}
export interface Contract {
	name: string;
	brief: string;
	objective: string;
	par: number;
}
export type Coord = readonly [x: number, y: number];
type Flotilla = readonly (readonly [Enemy, number, number])[];
export interface Chart extends Contract {
	waters?: Waters;
	mode: 'clear' | 'convoy' | 'cargo' | 'boss' | 'fort' | 'hold' | 'endless';
	islands: readonly (readonly [number, number, number])[];
	waves: readonly Flotilla[];
	pickups?: readonly Coord[];
	mines?: readonly Coord[];
	exit: Coord;
}

export interface Passage {
	name: string;
	brief: string;
	objective: string;
	mode: Exclude<Chart['mode'], 'endless'>;
	stages: number;
	duration?: number;
	mines?: number;
	hazard?: 'torpedoes' | 'barrage' | 'crossfire' | 'squall';
	interval?: number;
	trapped?: boolean;
	accelerate?: boolean;
	flagship?: string;
}

export interface Waters extends Passage {
	region: number;
	angle: number;
}

export interface Effect extends Point {
	kind: 'cast' | 'reel' | 'dock' | 'hit' | 'sink' | 'hurt' | 'gun' | 'boost' | 'collect' | 'alarm' | 'wave' | 'repair' | 'special' | 'splash';
	size: number;
}
export interface Ball extends Circle {
	state: 'ready' | 'cast' | 'tow' | 'reel';
	charge: number;
	direction: number;
	distance: number;
	hits: Set<number>;
	held: boolean;
	queued: boolean;
	released: boolean;
}
export interface Shot extends Circle {
	vx: number;
	vy: number;
	kind: 'shell' | 'mine' | 'torpedo';
}
export interface Battle {
	mission: number;
	chart: Chart;
	loadout: Loadout;
	time: number;
	radius: number;
	ship: Body;
	foes: Foe[];
	islands: Circle[];
	convoy: Body | null;
	ball: Ball;
	shots: Shot[];
	warnings: (Circle & {progress: number})[];
	loot: (Point & {kind: 'scrap' | 'repair' | 'cargo'})[];
	exit: Point | null;
	goal: Point | null;
	extraction: number;
	range: number;
	boost: number;
	dashing: boolean;
	invincible: number;
	special: number;
	aim: number;
	objective: string;
	message: string;
	messageTime: number;
	bossName: string;
	kills: number;
	scrap: number;
	cases: number;
	score: number;
	combo: number;
	comboTime: number;
	wave: number;
	result: 'playing' | 'won' | 'lost';
	reason: string;
	events: Effect[];
	nextId: number;
	dashTime: number;
	dashHits: Set<number>;
	convoyGrace: number;
	nextWave: number;
	nextHazard: number;
}
