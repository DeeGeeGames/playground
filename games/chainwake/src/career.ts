import type { Battle, Loadout } from './rules';

export const regions = ['Breakwater', 'Iron Shoals', 'The Narrows'] as const;
export const ranks = ['deckhand', 'skipper', 'admiral'] as const;
export const heads = ['iron', 'shock', 'razor'] as const;
export const paints = [
	{ color: 0xffb31c, name: 'Honeybee', marks: 0 },
	{ color: 0x49ceb3, name: 'Sea glass', marks: 5 },
	{ color: 0xff6842, name: 'Signal fire', marks: 12 },
	{ color: 0xa58aff, name: 'Night watch', marks: 20 },
	{ color: 0xf5f1dc, name: 'Whitecap', marks: 30 },
	{ color: 0xff5591, name: 'Wild rose', marks: 36 },
] as const;
export const costs = [180, 360, 560] as const;
export const campaignSize = 12;
export const storageKey = 'experiments:chainwake:v1';

interface RecordBook {
	medals: number;
	best: number;
	rank: number;
	score: number;
}

export interface Tug extends Loadout {
	cash: number;
	shock: boolean;
	razor: boolean;
}

export interface Haul extends Tug {
	hp: number;
	leg: number;
	score: number;
	seed: number;
}

export interface Career extends Tug {
	haul: Haul | null;
	haulBest: number[];
	paint: number;
	log: RecordBook[];
	records: number[];
	music: number;
	effects: number;
	rumble: boolean;
}

const integer = function (input: unknown, max = 1e9, fallback = 0) {
	return typeof input === 'number' && Number.isInteger(input) && input >= 0 && input <= max ? input : fallback;
};

const object = function (input: unknown): input is Record<string, unknown> {
	return typeof input === 'object' && input !== null && !Array.isArray(input);
};
const array = function (input: unknown): readonly unknown[] { return Array.isArray(input) ? input : []; };

export const progress = function (p: Career) {
	const next = p.log.findIndex(record => !record.medals);
	return next === -1 ? campaignSize : next;
};
export const marks = function (p: Career) {
	return p.log.reduce((sum, entry) => sum + Number(Boolean(entry.medals & 1)) +
		Number(Boolean(entry.medals & 2)) + Number(Boolean(entry.medals & 4)), 0);
};

const readTug = function (info: Record<string, unknown>): Tug {
	const p: Tug = {
		difficulty: ranks.find(rank => rank === info['difficulty']) ?? 'skipper',
		armor: integer(info['armor'], 3), winch: integer(info['winch'], 3), engine: integer(info['engine'], 3),
		cash: integer(info['cash']), head: 'iron', shock: info['shock'] === true, razor: info['razor'] === true,
	};
	if (info['head'] === 'shock' && p.shock) p.head = 'shock';
	if (info['head'] === 'razor' && p.razor) p.head = 'razor';
	return p;
};

export const legs = 18;
export const maxHull = function (tug: Tug) { return 100 + 20 * tug.armor; };
export const startRun = function (difficulty: Tug['difficulty']): Haul {
	return { ...readTug({ difficulty }), seed: Math.floor(Math.random() * 900000) + 100000, score: 0, leg: 0, hp: 100 };
};
const readHaul = function (info: unknown): Haul | null {
	if (!object(info)) return null;
	const tug = readTug(info);
	const seed = integer(info['seed'], 999999);
	const leg = integer(info['leg'], legs - 1, -1);
	const hp = integer(info['hp'], maxHull(tug));
	if (!seed || leg < 0 || hp < 1) return null;
	return { ...tug, leg, seed, hp, score: integer(info['score']) };
};

export const parseCareer = function (data: unknown): Career {
	const info = object(data) ? data : {};
	const log = Array.from({ length: campaignSize }, function (_, i) {
		const row = array(info['log'])[i];
		const entry = object(row) ? row : {};
		const flags = integer(entry['medals'], 7);
		return {
			medals: flags & 1 ? flags : 0, best: integer(entry['best']),
			rank: integer(entry['rank'], 2), score: integer(entry['score']),
		};
	});
	const p: Career = {
		log,
		records: ranks.map((_, i) => integer(array(info['records'])[i])),
		...readTug(info),
		haul: readHaul(info['haul']),
		haulBest: ranks.map((_, i) => integer(array(info['haulBest'])[i])),
		paint: 0,
		music: integer(info['music'], 10, 6),
		effects: integer(info['effects'], 10, 8),
		rumble: info['rumble'] !== false,
	};
	const paint = integer(info['paint'], paints.length - 1);
	if ((paints[paint]?.marks ?? 0) <= marks(p)) p.paint = paint;
	return p;
};

export const pay = function (mission: number) {
	return 180 + Math.floor(mission / 4) * 60 + (mission % 4 === 3 ? 140 : 0);
};

export const hundredths = function (seconds: number) { return Math.ceil(seconds * 100 - .00001); };
export const haulPay = function (leg: number) { return 110 + 40 * Math.floor(leg / 6) + (leg % 6 === 5 ? 100 : 0); };

export const settle = function (p: Career, b: Battle, par: number) {
	const entry = p.log[b.mission];
	const rank = ranks.indexOf(p.difficulty);
	const oldMarks = marks(p);
	const first = entry && !entry.medals;
	const won = b.result === 'won';
	const time = hundredths(b.time);
	const medals = won ? 1 | (time <= par * 100 ? 2 : 0) | (b.ship.hp >= b.ship.maxHp * 0.6 ? 4 : 0) : 0;
	if (b.mission > campaignSize) {
		const run = p.haul;
		if (!run || b.mission !== 13 + run.leg) throw new Error('Mismatched voyage');
		const tier = ranks.indexOf(run.difficulty);
		const fee = won ? haulPay(run.leg) : 0;
		const salvage = won ? b.scrap * 10 : 0;
		run.score += b.score;
		run.cash += fee + salvage;
		run.hp = Math.ceil(b.ship.hp);
		if (won) run.leg++;
		const record = run.score > (p.haulBest[tier] ?? 0);
		if (record) p.haulBest[tier] = run.score;
		const ending = run.leg === legs;
		if (!won || ending) p.haul = null;
		return { fee, salvage, record, ending, medals: 0, paint: undefined, voyage: { ...run } };
	}
	const record = b.score > (entry?.score ?? p.records[rank] ?? 0);
	if (entry && won) {
		entry.medals |= medals;
		entry.rank = Math.max(rank, entry.rank);
		entry.best = entry.best ? Math.min(entry.best, time) : time;
		entry.score = Math.max(entry.score, b.score);
	}
	if (!entry && record) p.records[rank] = b.score;
	const fee = entry && won ? pay(b.mission) + (first ? 100 : 0) : 0;
	const salvage = b.scrap * 10;
	p.cash += fee + salvage;
	return {
		voyage: null, fee, salvage, medals, record: record && (!entry || won),
		ending: won && first && b.mission === campaignSize - 1,
		paint: paints.find(paint => paint.marks > oldMarks && paint.marks <= marks(p))?.name,
	};
};
