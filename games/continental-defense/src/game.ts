import { countries, neighbors, type Country } from './europe';

export const duration = 10;
export const minimumHeld = 12;
export const maxDefense = 4;
export const reservePower = 2;

export interface Attack {
	readonly from: Country;
	readonly to: Country;
	readonly power: number;
}

interface Mission {
	readonly protect: readonly [Country, Country];
	readonly reserve: Country;
	readonly opening: readonly [Attack, Attack];
	readonly gathering: Country;
}

// Each opening gives the reserve a choice of two threatened neighbors.
const missions: readonly [Mission, ...Mission[]] = [
	{
		protect: ['FR', 'IT'], reserve: 'AT', gathering: 'ES',
		opening: [{ from: 'PL', to: 'DE', power: 3 }, { from: 'RO', to: 'HU', power: 2 }],
	},
	{
		protect: ['DE', 'CH'], reserve: 'FR', gathering: 'CZ',
		opening: [{ from: 'PT', to: 'ES', power: 3 }, { from: 'NL', to: 'BE', power: 2 }],
	},
	{
		protect: ['PL', 'IT'], reserve: 'HU', gathering: 'BE',
		opening: [{ from: 'BA', to: 'HR', power: 3 }, { from: 'CZ', to: 'SK', power: 2 }],
	},
	{
		protect: ['AT', 'ES'], reserve: 'DE', gathering: 'RS',
		opening: [{ from: 'IT', to: 'CH', power: 3 }, { from: 'SK', to: 'CZ', power: 2 }],
	},
];

export interface Report extends Attack {
	readonly defense: number;
}

export interface Game {
	readonly mission: Mission;
	readonly turn: number;
	readonly supplies: number;
	readonly levels: Readonly<Partial<Record<Country, number>>>;
	readonly reserve: Country | undefined;
	readonly moved: boolean;
	readonly infested: readonly Country[];
	readonly attacks: readonly Attack[];
	readonly gathering: Country | undefined;
	readonly reports: readonly (readonly Report[])[];
	readonly result: 'playing' | 'won' | 'lost';
}

const choose = function <T>(values: readonly T[]): T | undefined {
	return values[Math.floor(Math.random() * values.length)];
};

export const start = function (mission = missions[0]): Game {
	return {
		mission, turn: 1, supplies: 2, levels: {}, reserve: mission.reserve, moved: false,
		infested: [...mission.opening.map(attack => attack.from), mission.gathering],
		attacks: mission.opening, gathering: mission.gathering, reports: [], result: 'playing',
	};
};

export const newMission = function (game: Game): Game {
	return start(choose(missions.filter(m => m !== game.mission)));
};

export const held = function (game: Game): number {
	return countries.length - game.infested.length;
};

export const defense = function (game: Game, id: Country): number {
	if (game.infested.includes(id)) return 0;
	return (game.levels[id] ?? 1) + (game.reserve === id ? reservePower : 0);
};

export const fortify = function (game: Game, id: Country): Game {
	const level = game.levels[id] ?? 1;
	if (game.result !== 'playing' || game.infested.includes(id) || game.supplies < 1 || level >= maxDefense) return game;
	return { ...game, supplies: game.supplies - 1, levels: { ...game.levels, [id]: level + 1 } };
};

export const destinations = function (game: Game): Country[] {
	if (game.result !== 'playing' || game.moved || !game.reserve) return [];
	return neighbors(game.reserve).filter(id => !game.infested.includes(id));
};

export const move = function (game: Game, id: Country): Game {
	return destinations(game).includes(id) ? { ...game, moved: true, reserve: id } : game;
};

const attackPowers = function (turn: number): readonly number[] {
	if (turn === 2) return [2, 3];
	if (turn <= 4) return [3, 2];
	if (turn <= 7) return [3, 2, 2];
	return [4, 3, turn === duration ? 3 : 2];
};

const wave = function (game: Game): Pick<Game, 'attacks' | 'gathering'> {
	const { infested, turn } = game;
	const attacks: Attack[] = [];
	const targets = function (from: Country) {
		return neighbors(from).filter(id => !infested.includes(id) && !attacks.some(attack => attack.to === id));
	};
	const sources = function () {
		return infested.filter(id => targets(id).length && !attacks.some(attack => attack.from === id));
	};
	// Honor last turn's intelligence first. Give each front at most one attack per turn.
	for (const power of attackPowers(turn)) {
		const from = attacks.length === 0 && game.gathering ? game.gathering : choose(sources());
		if (!from) break;
		const to = choose(targets(from));
		if (to) attacks.push({ from, to, power });
	}
	// Promise a source only when it will still have a neighbor after every projected loss.
	const gathering = turn < duration ? choose(sources()) ?? choose(infested.filter(id => targets(id).length)) : undefined;
	return { attacks, gathering };
};

export const advance = function (game: Game): Game {
	if (game.result !== 'playing') return game;
	const report = game.attacks.map(attack => ({ ...attack, defense: defense(game, attack.to) }));
	const lost = report.filter(hit => hit.defense < hit.power).map(hit => hit.to);
	const infested = [...game.infested, ...lost];
	const failed = game.mission.protect.some(id => lost.includes(id)) || countries.length - infested.length < minimumHeld;
	const reserve = game.reserve && lost.includes(game.reserve)
		? neighbors(game.reserve).find(id => !infested.includes(id))
		: game.reserve;
	const resolved: Game = {
		...game, infested, reserve, reports: [...game.reports, report], attacks: [],
		result: failed ? 'lost' : game.turn === duration ? 'won' : 'playing',
	};
	if (resolved.result !== 'playing') return { ...resolved, gathering: undefined };
	const next = { ...resolved, moved: false, turn: game.turn + 1, supplies: game.supplies + 1 };
	return { ...next, ...wave(next) };
};
