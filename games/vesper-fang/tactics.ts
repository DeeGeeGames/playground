import type { Kind } from './contract';

// Distances are measured from the attacker's feet. The final part of a
// windup locks direction, so crossing behind a committed swing is safe.
export interface Technique {
	readonly warning: number;
	readonly reach: number;
	readonly height: number;
	readonly damage: number;
	readonly active: number;
	readonly recovery: number;
	readonly travel: number;
	readonly allAround?: boolean;
	readonly projectiles?: number;
	readonly spread?: number;
	readonly speed?: number;
	readonly shockwave?: boolean;
}

export const techniques = {
	draw: { warning: .45, reach: 144, height: 100, damage: 9, active: .14, recovery: .66, travel: 78 },
	maul: { warning: .78, reach: 178, height: 160, damage: 18, active: .17, recovery: .96, travel: 30, shockwave: true },
	arrow: { warning: .71, reach: 0, height: 0, damage: 8, active: .14, recovery: 1.08, travel: 0, projectiles: 1, speed: 564 },
	orb: { warning: .59, reach: 0, height: 0, damage: 7, active: .16, recovery: 1.14, travel: 0, projectiles: 1, speed: 366 },
	bite: { warning: .39, reach: 92, height: 68, damage: 7, active: .24, recovery: .82, travel: 192 },
	palm: { warning: .63, reach: 120, height: 102, damage: 10, active: .12, recovery: .91, travel: 31, projectiles: 3, spread: .25, speed: 399 },
	sickle: { warning: .57, reach: 195, height: 130, damage: 13, active: .21, recovery: .76, travel: 80, allAround: true },
	bash: { warning: .55, reach: 102, height: 118, damage: 11, active: .21, recovery: .74, travel: 136 },
	// The four keepers each have a safe distance, but change that distance
	// mid-fight by alternating rushes, radial sweeps and ranged attacks.
	antlers: { warning: .72, reach: 115, height: 128, damage: 12, active: .54, recovery: .74, travel: 604 },
	stomp: { warning: .69, reach: 172, height: 120, damage: 13, active: .18, recovery: .91, travel: 0, allAround: true, shockwave: true },
	venom: { warning: .69, reach: 0, height: 0, damage: 10, active: .15, recovery: .58, travel: 0, projectiles: 5, spread: .23, speed: 430 },
	talon: { warning: .51, reach: 132, height: 103, damage: 12, active: .26, recovery: .58, travel: 305 },
	web: { warning: .78, reach: 174, height: 200, damage: 14, active: .25, recovery: .75, travel: 0, allAround: true },
	fire: { warning: .75, reach: 0, height: 0, damage: 13, active: .76, recovery: .62, travel: 0, projectiles: 7, spread: .16, speed: 478 },
	fang: { warning: .53, reach: 152, height: 137, damage: 15, active: .33, recovery: .74, travel: 469 },
	tail: { warning: .64, reach: 240, height: 93, damage: 17, active: .2, recovery: .79, travel: 0, allAround: true, shockwave: true },
	petal: { warning: .53, reach: 0, height: 0, damage: 10, active: .16, recovery: .46, travel: 0, projectiles: 5, spread: .21, speed: 540 },
	flash: { warning: .45, reach: 141, height: 131, damage: 14, active: .27, recovery: .56, travel: 509 },
	crown: { warning: .75, reach: 212, height: 189, damage: 20, active: .23, recovery: .69, travel: 0, allAround: true, shockwave: true },
} satisfies Record<string, Technique>;

export type TechniqueName = keyof typeof techniques;

type Opponent = Exclude<Kind, 'hero'>;
interface Tactics {
	readonly health: number;
	readonly speed: number;
	readonly distance: number;
	readonly sequence: readonly TechniqueName[];
	readonly enraged?: readonly TechniqueName[];
}

export const styles: Record<Opponent, Tactics> = {
	ronin: { health: 92, speed: 195, distance: 176, sequence: ['draw'] },
	brute: { health: 150, speed: 120, distance: 166, sequence: ['maul'] },
	archer: { health: 66, speed: 132, distance: 565, sequence: ['arrow'] },
	wisp: { health: 58, speed: 155, distance: 450, sequence: ['orb'] },
	hound: { health: 65, speed: 276, distance: 255, sequence: ['bite'] },
	monk: { health: 84, speed: 176, distance: 365, sequence: ['palm', 'draw'] },
	reaper: { health: 115, speed: 174, distance: 228, sequence: ['sickle', 'draw'] },
	guard: { health: 118, speed: 148, distance: 205, sequence: ['bash'] },
	stag: {
		health: 2110, speed: 206, distance: 620,
		sequence: ['antlers', 'stomp', 'antlers'],
		enraged: ['stomp', 'antlers', 'antlers', 'stomp'],
	},
	spider: {
		health: 3150, speed: 264, distance: 600,
		sequence: ['venom', 'talon', 'web', 'talon'],
		enraged: ['talon', 'talon', 'web', 'venom', 'talon'],
	},
	dragon: {
		health: 4570, speed: 243, distance: 610,
		sequence: ['fire', 'fang', 'tail'],
		enraged: ['tail', 'fang', 'fire', 'fire', 'fang'],
	},
	empress: {
		health: 6100, speed: 320, distance: 605,
		sequence: ['flash', 'crown', 'petal', 'flash'],
		enraged: ['petal', 'flash', 'flash', 'crown', 'petal', 'crown'],
	},
};
