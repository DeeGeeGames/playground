import { makeEnemy } from './encounters';
import type { Art, Foe, Relic } from './contract';
import type { Fight } from './impact';

export interface Trial {
	name: string;
	objective: string;
	goal: 'combo' | 'bells' | 'parry' | 'skyfall' | 'clear' | 'survive';
	target: number;
	limit: number;
	art: Art;
	icon: Relic;
	stage: number;
	kit: Partial<Record<Relic, number>>;
	arena?: readonly Foe[];
	room: number;
	life: number;
}

// Fixed opponents and equipment let a player retry the same execution
// challenge without losing the campaign checkpoint or farming its rewards.
export const trials: readonly Trial[] = [
	{
		name: 'Unbroken', objective: 'Land a 16-hit combo', goal: 'combo', target: 16, limit: 45,
		stage: 0, room: 0, art: 'moon', icon: 'chain', kit: { chain: 1 }, life: 90, arena: ['ronin', 'ronin'],
	},
	{
		name: 'Three chimes', objective: 'Ring all three bells', goal: 'bells', target: 3, limit: 18,
		stage: 0, room: 2, art: 'gale', icon: 'echo', kit: { mist: 3, spring: 1 }, life: 60,
	},
	{
		name: 'Crossfire', objective: 'Parry seven arrows', goal: 'parry', target: 7, limit: 35,
		stage: 1, room: 0, art: 'thorn', icon: 'mirror', kit: { mirror: 1 }, life: 60, arena: ['archer', 'archer', 'archer'],
	},
	{
		name: 'Earthshaker', objective: 'Land three Skyfalls', goal: 'skyfall', target: 3, limit: 45,
		stage: 1, room: 0, art: 'gale', icon: 'meteor', kit: { echo: 2 }, life: 110, arena: ['brute', 'brute'],
	},
	{
		name: 'Night watch', objective: 'Survive 30 seconds', goal: 'survive', target: 30, limit: 30,
		stage: 2, room: 0, art: 'thorn', icon: 'mist', kit: { mist: 1 }, life: 40, arena: ['wisp', 'monk', 'wisp', 'monk'],
	},
	{
		name: 'Glass fang', objective: 'Beat the stag at 1 life', goal: 'clear', target: 1, limit: 75,
		stage: 0, room: 4, art: 'thorn', icon: 'fang', kit: { mist: 2, tiger: 2, wolf: 2, ghost: 2 }, life: 1,
	},
	{
		name: 'The wild hunt', objective: 'Clear the Elite route', goal: 'clear', target: 1, limit: 63,
		stage: 3, room: 2, art: 'gale', icon: 'tiger', kit: { sky: 3, meteor: 2, storm: 2, lotus: 2, echo: 2 }, life: 145,
	},
	{
		name: 'Usurper', objective: 'Defeat the Empress', goal: 'clear', target: 1, limit: 60,
		stage: 3, room: 4, art: 'moon', icon: 'flame', kit: { fang: 2, wolf: 2, flame: 3, echo: 2, storm: 2 }, life: 90,
	},
];

export const prepare = function(b: Fight, t: Trial) {
	if (!t.arena) return;
	b.width = 1280;
	b.hero.x = 640;
	b.platforms = [{ x: 70, y: 390, w: 264 }, { x: 946, y: 390, w: 264 }];
	b.enemies = t.arena.map((kind, i) => {
		const x = i % 2 ? 1010 + i * 43 : 246 - i * 52;
		const enemy = makeEnemy(b.options, kind, x, i >= 2 ? 390 : 580, false, .25 + i * .42);
		enemy.maxHp = enemy.hp = t.goal === 'survive' ? 8000 : 1800;
		return enemy;
	});
};

export const progress = function(b: Fight, t: Trial, bells: number) {
	switch (t.goal) {
		case 'combo': return b.best;
		case 'parry': return b.parries;
		case 'bells': return bells;
		case 'survive': return Math.floor(b.time);
		case 'skyfall': return b.skyfalls;
		case 'clear': return Number(b.result === 'clear');
	}
};

export const checkTrial = function(b: Fight, t: Trial, bells: number) {
	if (b.result === 'dead') return;
	if (progress(b, t, bells) >= t.target) b.result = 'clear';
	else if (b.time >= t.limit || b.result === 'clear') b.result = 'dead';
};
