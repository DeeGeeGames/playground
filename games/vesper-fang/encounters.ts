import { bosses, type Actor, type Foe, type Options, type Platform } from './contract';
import { styles, type TechniqueName } from './tactics';

export const floor = 580;
export const clamp = function(n: number, lo: number, hi: number) {
	return Math.max(lo, Math.min(hi, n));
};

export interface Enemy extends Actor {
	kind: Exclude<Actor['kind'], 'hero'>;
	technique: TechniqueName;
	boss: boolean;
	awake: boolean;
	enraged: boolean;
	attackIndex: number;
	wait: number;
	aim: number;
	duration: number;
	hit: boolean;
	frost: number;
	burn: number;
	burnTick: number;
	bounce: boolean;
	poise: number;
	wall: { end: number; rebound: boolean } | null;
}

export const body = function(x: number, y: number, hp: number, maxHp: number): Actor {
	return {
		x, y, hp, maxHp, face: 1, grounded: true, move: 'idle',
		progress: 0, kind: 'hero', vx: 0, vy: 0, flash: 0, guard: 0, elite: false,
	};
};

export const makeEnemy = function(
	options: Options, kind: Enemy['kind'], x: number, y: number, elite: boolean, wait: number,
): Enemy {
	const style = styles[kind];
	const boss = style.enraged !== undefined;
	const gauntlet = options.mode === 'rush' ? 1 - options.stage * .126 : 1;
	const scaling = boss ? gauntlet : 1 + .485 * options.stage + .085 * options.room;
	const health = style.health * scaling * (elite ? 1.66 : 1) * (1 + options.threat * .18);
	const hp = Math.round(options.mode === 'dojo' ? Math.max(285, health * 3) : health);
	const flying = kind === 'wisp';
	return {
		...body(x, flying ? y - 148 : y, hp, hp),
		kind, face: -1, elite, wait, boss, awake: boss, grounded: !flying,
		technique: style.sequence[0] ?? 'draw', enraged: false, attackIndex: 0,
		hit: false, aim: 0, duration: 0, burn: 0, burnTick: 0, bounce: false, frost: 0, poise: 0, wall: null,
	};
};

// Each terrain motif carries a different line of approach. Always leave
// at least a full jump's width beside the highest landing for drop attacks.
const motifs: readonly (readonly Platform[])[] = [
	[{ x: 15, y: 413, w: 310 }, { x: 437, y: 333, w: 284 }],
	[{ x: 40, y: 346, w: 287 }, { x: 410, y: 436, w: 391 }],
	[{ x: 95, y: 432, w: 237 }, { x: 374, y: 290, w: 272 }, { x: 686, y: 416, w: 208 }],
	[{ x: 178, y: 385, w: 470 }],
	[{ x: 36, y: 306, w: 207 }, { x: 315, y: 425, w: 307 }, { x: 705, y: 325, w: 216 }],
	[{ x: 0, y: 442, w: 205 }, { x: 318, y: 344, w: 423 }],
];

const packs: readonly (readonly Foe[])[] = [
	['ronin', 'hound', 'archer', 'brute'],
	['guard', 'wisp', 'ronin', 'archer', 'hound'],
	['brute', 'monk', 'guard', 'reaper', 'wisp'],
	['reaper', 'monk', 'guard', 'hound', 'archer', 'brute'],
];

export const encounter = function(options: Options) {
	let seed = (options.seed ^ (options.stage + 1) * 7117 ^ (options.room + 1) * 89821) >>> 0;
	const random = function(limit: number) {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return Math.floor(seed * limit / 4294967296);
	};
	const platforms: Platform[] = [];
	const enemies: Enemy[] = [];
	if (options.mode === 'dojo') {
		platforms.push({ x: 30, y: 402, w: 268 }, { x: 984, y: 402, w: 258 });
		enemies.push(makeEnemy(options, 'ronin', 587, floor, false, .5));
		return { platforms, enemies, width: 1280 };
	}
	if (options.room === 4 || options.mode === 'rush') {
		const kind = bosses[options.stage] ?? 'stag';
		enemies.push(makeEnemy(options, kind, 940, floor, false, .9));
		platforms.push({ x: 57, y: 380, w: 244 }, { x: 979, y: 380, w: 244 });
		return { platforms, enemies, width: 1280 };
	}

	const opening = options.stage === 0 && options.room === 0;
	const longRoute = 4 + Math.ceil(options.room / 2) + Number(options.stage > 0);
	const sections = opening ? 3 : options.path === 'haven' ? Math.ceil(longRoute * .65) : longRoute;
	const deck = packs[options.stage] ?? ['ronin'];
	const captains = ['brute', 'guard', 'reaper', 'monk'] as const;
	let origin = 314;
	for (let i = 0; i < sections; i++) {
		const layout = motifs[random(motifs.length)] ?? [];
		const ledges = layout.map(p => ({ ...p, x: p.x + origin }));
		platforms.push(...ledges);
		const regular = 2 + Number(random(6) <= 1 + options.stage);
		const size = opening ? Math.min(2, i + 1) : regular + Number(options.path === 'hoard');
		let sniper = false;
		for (let n = 0; n < size; n++) {
			const first = opening && i === 0;
			const captain = options.room === 3 && i === sections - 1 && n === 0;
			const pick = opening && i === 2 && n === 1 ? 'archer' : deck[random(deck.length)] ?? 'ronin';
			const ranged = pick === 'wisp' || pick === 'archer' || pick === 'monk';
			const recruit: Foe = (sniper && ranged) || (opening && n === 0) ? 'ronin' : pick;
			const kind: Foe = captain ? captains[options.stage] ?? 'brute' : recruit;
			sniper ||= kind === 'wisp' || kind === 'archer' || kind === 'monk';
			const high = kind === 'archer' || kind === 'monk';
			const ambush = n === 0 && !opening && options.room > 0 && i % 2 === 1;
			const perch = high ? ledges.at(-1) : ambush && kind !== 'wisp' ? ledges[0] : undefined;
			const x = perch ? perch.x + perch.w * .55 : origin + 204 + n * 221 + random(68);
			const elite = captain || (options.path === 'elite' && n === 0);
			enemies.push(makeEnemy(options, kind, x, perch?.y ?? floor, elite, first ? .65 : .19 + .22 * n));
		}
		origin += 993 + random(210);
	}
	return { platforms, enemies, width: origin + 130 };
};
