import type { Route } from './techniques';

export type Foe = 'ronin' | 'brute' | 'archer' | 'wisp' | 'hound' | 'monk' | 'reaper' | 'guard';
export const bosses = ['stag', 'spider', 'dragon', 'empress'] as const;
export type Boss = typeof bosses[number];
export type Kind = Foe | Boss | 'hero';
export const weapons = ['katana', 'twins', 'glaive'] as const;
export type Weapon = typeof weapons[number];
export type Art = 'moon' | 'thorn' | 'gale';
export type Relic =
	| 'ember' | 'frost' | 'storm' | 'leech' | 'vigor' | 'mirror' | 'sickle' | 'sky'
	| 'echo' | 'tiger' | 'ghost' | 'flame' | 'heart' | 'fury' | 'chain' | 'fang'
	| 'thorn' | 'spring' | 'ward' | 'meteor' | 'crescent' | 'lotus' | 'mist' | 'wolf';
export type Cue = 'jump' | 'dash' | 'light' | 'heavy' | 'launch' | 'slam' | 'hit' | 'hurt'
	| 'parry' | 'burst' | 'kill' | 'shoot' | 'warn' | 'boss' | 'clear' | 'defeat'
	| 'select' | 'confirm' | 'cancel' | 'reward' | 'win' | 'heal' | 'ready';
export interface Point { x: number; y: number }
export interface Platform extends Point { w: number }
export interface Actor extends Point {
	kind: Kind;
	weapon?: Weapon;
	vx: number;
	vy: number;
	face: number;
	grounded: boolean;
	move: string;
	technique?: string;
	progress: number; // normalized 0..1
	hp: number;
	maxHp: number;
	flash: number; // seconds
	guard: number; // seconds of invincibility
	elite: boolean;
}
export interface Shot extends Point {
	vx: number;
	vy: number;
	radius: number;
	friendly: boolean;
}
export interface Warning extends Point {
	w: number;
	h: number; // x,y center
	progress: number;
}
export interface Event extends Point {
	cue: Cue;
	value?: number;
	label?: string;
	route?: Route;
	face?: number;
}
export interface Options {
	stage: number; // 0..3
	room: number; // 0..4, 4 is boss
	seed: number;
	mode: 'story' | 'rush' | 'dojo';
	art: Art;
	weapon?: Weapon;
	rank?: number;
	hp: number;
	maxHp: number;
	focus: number;
	relics: Partial<Record<Relic, number>>;
	threat: number; // 0 normal, +1 per ascension
	path: 'hunt' | 'elite' | 'haven' | 'hoard';
}
export interface Battle {
	options: Options;
	hero: Actor;
	enemies: Actor[];
	shots: Shot[];
	warnings: Warning[];
	platforms: Platform[];
	events: Event[]; // consumer splices after step
	width: number;
	camera: number; // world x at left edge
	time: number;
	hitstop: number;
	focus: number;
	combo: number;
	comboTime: number; // fraction remaining
	best: number;
	kills: number;
	parries: number;
	dashCooldown: number; // seconds
	result: 'active' | 'clear' | 'dead';
}
export const actions = ['jump', 'light', 'heavy', 'dash', 'parry', 'burst'] as const;
export type Action = typeof actions[number];
export interface Controls {
	x: number;
	y: number;
	pressed: ReadonlySet<Action>;
	pressDirections?: ReadonlyMap<Action, Point>;
	held: ReadonlySet<Action>;
}
