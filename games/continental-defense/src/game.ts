import { countries, neighbors, type Country } from './europe';

export const duration = 10;
export const minimumHeld = 12;
export const maxDefense = 4;
export const reservePower = 2;

interface Strike {
	readonly from: Country;
	readonly to: Country;
	readonly power: number;
}

export interface Attack extends Strike {
	readonly followUp?: Strike;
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
	readonly liberated: boolean;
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

export const canLiberate = function (game: Game, id: Country): boolean {
	return game.result === 'playing' && game.reserve !== undefined && game.infested.includes(id)
		&& id !== game.mission.gathering && !game.mission.opening.some(attack => attack.from === id)
		&& !game.reports.some(turn => turn.some(hit => hit.liberated));
};

export const counterattack = function (game: Game): Attack | undefined {
	return game.attacks.find(attack => attack.to === game.reserve && canLiberate(game, attack.from)
		&& defense(game, attack.to) > attack.power);
};

const attackPowers = function (turn: number): readonly number[] {
	if (turn === 2) return [2, 3];
	if (turn <= 4) return [3, 2];
	if (turn <= 7) return [3, 2, 2];
	return [4, 3, turn === duration ? 3 : 2];
};

const planOffensive = function (game: Game, attacks: readonly Attack[]): Attack[] | undefined {
	// An objective falling ends the mission. The second target must survive this wave regardless of orders.
	const route = choose(attacks.flatMap(function (attack) {
		if (game.mission.protect.includes(attack.to)) return [];
		return neighbors(attack.to)
			.filter(to => !game.infested.includes(to) && !attacks.some(other => other.to === to))
			.map(to => ({ attack, to }));
	}));
	const power = attackPowers(game.turn + 1).at(-1);
	if (!route || power === undefined) return;
	const followUp = { from: route.attack.to, to: route.to, power };
	return attacks.map(attack => attack === route.attack ? { ...attack, followUp } : attack);
};

const wave = function (game: Game, offensive: Report | undefined): Pick<Game, 'attacks' | 'gathering'> {
	const { infested, turn } = game;
	const attacks: Attack[] = [];
	const targets = function (from: Country) {
		return neighbors(from).filter(id => !infested.includes(id) && !attacks.some(attack => attack.to === id));
	};
	const sources = function () {
		return infested.filter(id => targets(id).length && !attacks.some(attack => attack.from === id));
	};
	// Reserve the last slot even when stopped. Place a breakthrough first to protect its route.
	if (offensive?.followUp && offensive.defense < offensive.power) attacks.push(offensive.followUp);
	const powers = attackPowers(turn);
	for (const power of offensive ? powers.slice(0, -1) : powers) {
		const from = attacks.length === 0 && game.gathering ? game.gathering : choose(sources());
		if (!from) break;
		const to = choose(targets(from));
		if (to) attacks.push({ from, to, power });
	}
	if (turn === 3 || turn === 7) {
		const planned = planOffensive(game, attacks);
		if (planned) return { attacks: planned, gathering: undefined };
	}
	// Never promise a source that can be liberated or lose its last neighbor this turn.
	const gathering = turn < duration
		? choose(sources()) ?? choose(infested.filter(id => !canLiberate(game, id) && targets(id).length))
		: undefined;
	return { attacks, gathering };
};

export const advance = function (game: Game, order: 'hold' | 'counterattack' = 'hold'): Game {
	if (game.result !== 'playing') return game;
	const counter = order === 'counterattack' ? counterattack(game) : undefined;
	const report = game.attacks.map(attack => ({
		...attack, defense: defense(game, attack.to), liberated: attack === counter,
	}));
	const lost = report.filter(hit => hit.defense < hit.power).map(hit => hit.to);
	const infested = [...game.infested.filter(id => id !== counter?.from), ...lost];
	const failed = game.mission.protect.some(id => lost.includes(id)) || countries.length - infested.length < minimumHeld;
	const reserve = counter?.from ?? (game.reserve && lost.includes(game.reserve)
		? neighbors(game.reserve).find(id => !infested.includes(id))
		: game.reserve);
	const resolved: Game = {
		...game, infested, reserve, reports: [...game.reports, report], attacks: [],
		levels: counter ? { ...game.levels, [counter.from]: 1 } : game.levels,
		result: failed ? 'lost' : game.turn === duration ? 'won' : 'playing',
	};
	if (resolved.result !== 'playing') return { ...resolved, gathering: undefined };
	const next = { ...resolved, moved: false, turn: game.turn + 1, supplies: game.supplies + 1 };
	return { ...next, ...wave(next, report.find(hit => hit.followUp)) };
};
