export type Frame = 'kite' | 'adder' | 'rook' | 'anvil' | 'mortar' | 'crown';
export type Weapon = 'spark' | 'beam' | 'lance' | 'ion' | 'slug' | 'gun' | 'maul' | 'swarm' | 'needle' | 'breach';
export type Objective = 'destroy' | 'capture' | 'hold' | 'assassinate';
export type Biome = 'desert' | 'tundra' | 'marsh';

export interface Deployment {
	id: string;
	frame: Frame;
	pilot: string;
	portrait: number;
	gunnery: number;
	piloting: number;
	loadout: Weapon[];
	condition: number;
}

export interface BattleConfig {
	seed: number;
	objective: Objective;
	biome: Biome;
	allies: Deployment[];
	enemies: Deployment[];
}

export interface Outcome {
	id: string;
	condition: number;
	injuries: number;
	kills: number;
}

export interface BattleResult {
	won: boolean;
	units: Outcome[];
	rounds: number;
	retreat: boolean;
}

interface Hardpoint {
	name: string;
	damage: number;
	heat: number;
	range: [number, number, number];
	min: number;
	ammo: number;
	tons: number;
	price: number;
	rack: number;
}

// Mass includes the magazine. Missile damage is per projectile.
export const weapons: Record<Weapon, Hardpoint> = {
	spark: { name: 'Arc light', damage: 3, heat: 1, range: [1, 2, 3], min: 0, ammo: 0, tons: 0.5, price: 8, rack: 0 },
	beam: { name: 'Sunbeam', damage: 5, heat: 3, range: [3, 6, 9], min: 0, ammo: 0, tons: 1, price: 15, rack: 0 },
	lance: { name: 'Solar lance', damage: 8, heat: 8, range: [5, 10, 15], min: 0, ammo: 0, tons: 5, price: 30, rack: 0 },
	ion: { name: 'Ion driver', damage: 10, heat: 10, range: [6, 12, 18], min: 3, ammo: 0, tons: 7, price: 38, rack: 0 },
	slug: { name: 'Talon 5', damage: 5, heat: 1, range: [6, 12, 18], min: 3, ammo: 20, tons: 9, price: 18, rack: 0 },
	gun: { name: 'Breaker 10', damage: 10, heat: 3, range: [5, 10, 15], min: 0, ammo: 10, tons: 13, price: 32, rack: 0 },
	maul: { name: 'Siege 20', damage: 20, heat: 7, range: [3, 6, 9], min: 0, ammo: 5, tons: 15, price: 45, rack: 0 },
	swarm: { name: 'Gale 15', damage: 1, heat: 5, range: [7, 14, 21], min: 6, ammo: 8, tons: 8, price: 34, rack: 15 },
	needle: { name: 'Rain 5', damage: 1, heat: 2, range: [7, 14, 21], min: 6, ammo: 24, tons: 3, price: 14, rack: 5 },
	breach: { name: 'Hornet 6', damage: 2, heat: 4, range: [3, 6, 9], min: 0, ammo: 15, tons: 4, price: 22, rack: 6 },
};

interface Chassis {
	name: string;
	role: string;
	tons: number;
	walk: number;
	jump: number;
	sinks: number;
	armor: number;
	capacity: number;
	loadout: Weapon[];
	price: number;
}

export const frames: Record<Frame, Chassis> = {
	kite: { name: 'Kite', role: 'Scout', tons: 30, walk: 7, jump: 6, sinks: 10, armor: 64, capacity: 6, loadout: ['beam', 'beam', 'breach'], price: 180 },
	adder: { name: 'Adder', role: 'Striker', tons: 40, walk: 6, jump: 0, sinks: 11, armor: 96, capacity: 11, loadout: ['lance', 'breach', 'beam', 'beam'], price: 245 },
	rook: { name: 'Rook', role: 'Skirmisher', tons: 50, walk: 5, jump: 5, sinks: 13, armor: 136, capacity: 13, loadout: ['ion', 'beam', 'beam', 'needle', 'spark'], price: 310 },
	anvil: { name: 'Anvil', role: 'Brawler', tons: 65, walk: 4, jump: 0, sinks: 13, armor: 184, capacity: 22, loadout: ['maul', 'breach', 'beam', 'beam', 'spark', 'spark'], price: 395 },
	mortar: { name: 'Mortar', role: 'Artillery', tons: 70, walk: 4, jump: 0, sinks: 14, armor: 160, capacity: 27, loadout: ['swarm', 'swarm', 'slug', 'beam', 'beam'], price: 440 },
	crown: { name: 'Crown', role: 'Assault', tons: 90, walk: 3, jump: 0, sinks: 17, armor: 256, capacity: 37, loadout: ['gun', 'gun', 'ion', 'beam', 'beam', 'beam'], price: 600 },
};

export const frameList: Frame[] = ['kite', 'adder', 'rook', 'anvil', 'mortar', 'crown'];
