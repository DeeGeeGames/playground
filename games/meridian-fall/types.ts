import type { Vector3 } from 'three';

export type Faction = 'union' | 'crown' | 'choir';
export type Hull = 'corvette' | 'destroyer' | 'frigate' | 'cruiser' | 'dreadnought' | 'transport' | 'station';
export type System = 'engines' | 'weapons' | 'shields';
export type Target = System | 'hull';
export type Power = System | 'balanced';
export type Order = 'escort' | 'focus' | 'guard' | 'hold' | 'free';
export type Facing = 'fore' | 'aft' | 'port' | 'starboard';
export type Side = 'fleet' | 'ally' | 'enemy';

export interface Spawn {
	name: string;
	faction: Faction;
	hull: Hull;
	side: Side;
	position: Vector3;
	yaw: number;
	destination?: Vector3;
}

export interface Vessel extends Spawn {
	id: number;
	length: number;
	pitch: number;
	bank: number;
	yawRate: number;
	pitchRate: number;
	throttle: number;
	speed: number;
	hp: number;
	maxHp: number;
	shields: Record<Facing, number>;
	shieldDelay: Record<Facing, number>;
	maxShield: number;
	systems: Record<System, number>;
	power: Power;
	repair: Power;
	charge: number;
	beamDelay: number;
	reload: number;
	cooldown: number;
	active: number;
	boost: number;
	target: number | null;
}

export interface Torpedo {
	source: number;
	target: number;
	position: Vector3;
	velocity: Vector3;
	life: number;
	damage: number;
	system: Target;
}

export type Event =
	| { kind: 'beam' | 'launch', source: number, target: number }
	| { kind: 'hit', target: number, point: Vector3, shield: boolean, breach: boolean, heavy: boolean }
	| { kind: 'disabled', target: number, system: System }
	| { kind: 'destroy' | 'ability', target: number };

export interface Battle {
	ships: Vessel[];
	torpedoes: Torpedo[];
	events: Event[];
	player: number;
	order: Order;
	system: Target;
	auto: boolean;
	time: number;
	difficulty: number;
}

export interface Helm {
	turn: number;
	pitch: number;
	throttle: number;
	fire: boolean;
	torpedo: boolean;
	boost: boolean;
	ability: boolean;
}
