import { locations, type Country } from './geography';
import { adjacent, chooser, missions, type Mission, type Attack } from './missions';

export { adjacent, missions, worldId, worldMission, type Mission, type Attack } from './missions';
export const duration = 10;
export const maxDefense = 4;
export const reservePower = 2;

export interface Report extends Attack {
	readonly defense: number;
	readonly liberated: boolean;
}

export interface Game {
	readonly mission: Mission;
	readonly seed: number;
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

export const start = function (mission = missions[0], seed = mission.seed ?? Math.floor(Math.random() * 2 ** 32)): Game {
	return {
		mission, seed, turn: 1, supplies: mission.supplies, levels: {}, reserve: mission.reserve, moved: false,
		infested: mission.sources,
		attacks: mission.opening, gathering: mission.gathering, reports: [], result: 'playing',
	};
};

export const held = function (game: Game): number {
	return game.mission.countries.length - game.infested.length;
};

export const defense = function (game: Game, id: Country): number {
	if (!game.mission.countries.includes(id) || game.infested.includes(id)) return 0;
	return (game.levels[id] ?? 1) + (game.reserve === id ? reservePower : 0);
};

export const fortify = function (game: Game, id: Country): Game {
	const level = game.levels[id] ?? 1;
	if (game.result !== 'playing' || !defense(game, id) || game.supplies < 1 || level >= maxDefense) return game;
	return { ...game, supplies: game.supplies - 1, levels: { ...game.levels, [id]: level + 1 } };
};

export const destinations = function (game: Game): Country[] {
	if (game.result !== 'playing' || game.moved || !game.reserve) return [];
	return adjacent(game.mission, game.reserve).filter(id => !game.infested.includes(id));
};

export const move = function (game: Game, id: Country): Game {
	return destinations(game).includes(id) ? { ...game, moved: true, reserve: id } : game;
};

export const canLiberate = function (game: Game, id: Country): boolean {
	return game.result === 'playing' && game.reserve !== undefined && game.infested.includes(id)
		&& !game.mission.sources.includes(id)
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

const planOffensive = function (game: Game, attacks: readonly Attack[], choose: ReturnType<typeof chooser>): Attack[] | undefined {
	// An objective falling ends the mission. The second target must survive this wave regardless of orders.
	const route = choose(attacks.flatMap(function (attack) {
		if (game.mission.protect.includes(attack.to)) return [];
		return adjacent(game.mission, attack.to)
			.filter(to => !game.infested.includes(to) && !attacks.some(other => other.to === to))
			.map(to => ({ attack, to }));
	}));
	const power = attackPowers(game.turn + 1).at(-1);
	if (!route || power === undefined) return;
	const followUp = { from: route.attack.to, to: route.to, power };
	return attacks.map(attack => attack === route.attack ? { ...attack, followUp } : attack);
};

const wave = function (game: Game, massing: Country | undefined): Pick<Game, 'attacks' | 'gathering'> {
	const { infested, turn, mission } = game;
	const choose = chooser(game.seed, turn);
	const offensive = game.reports.at(-1)?.find(hit => hit.followUp);
	const attacks: Attack[] = [];
	// Start a local attack on each selected continent before revisiting earlier fronts.
	const waiting = mission.continents.length < 2 ? []
		: mission.sources.filter(id => !game.reports.some(report => report.some(hit => hit.from === id)));
	const targets = function (from: Country) {
		const open = adjacent(mission, from).filter(id => !infested.includes(id) && !attacks.some(attack => attack.to === id));
		if (!waiting.includes(from)) return open;
		const region = mission.continents.find(name => locations(name).includes(from));
		return region ? open.filter(id => locations(region).includes(id)) : open;
	};
	const sources = function () {
		const available = infested.filter(id => targets(id).length && !attacks.some(attack => attack.from === id));
		const fresh = available.filter(id => waiting.includes(id));
		return fresh.length ? fresh : available;
	};
	// Reserve the last slot even when stopped. Place a breakthrough first to protect its route.
	if (offensive?.followUp && offensive.defense < offensive.power) attacks.push(offensive.followUp);
	const powers = attackPowers(turn);
	for (const power of offensive ? powers.slice(0, -1) : powers) {
		const from = attacks.length === 0 && massing ? massing : choose(sources());
		if (!from) break;
		const to = choose(targets(from));
		if (to) attacks.push({ from, to, power });
	}
	if (turn === 3 || turn === 7) {
		const planned = planOffensive(game, attacks, choose);
		if (planned) return { attacks: planned, gathering: undefined };
	}
	// Never promise a source that can be liberated or lose its last neighbor this turn.
	const gathering = turn < duration
		? choose(sources()) ?? choose(infested.filter(id => !canLiberate(game, id) && targets(id).length))
		: undefined;
	return { attacks, gathering };
};

export const resolve = function (game: Game, order: 'hold' | 'counterattack' = 'hold'): Game {
	if (game.result !== 'playing') return game;
	const counter = order === 'counterattack' ? counterattack(game) : undefined;
	const report = game.attacks.map(attack => ({
		...attack, defense: defense(game, attack.to), liberated: attack === counter,
	}));
	const lost = report.filter(hit => hit.defense < hit.power).map(hit => hit.to);
	const infested = [...game.infested.filter(id => id !== counter?.from), ...lost];
	const failed = game.mission.protect.some(id => lost.includes(id))
		|| game.mission.countries.length - infested.length < game.mission.minimumHeld;
	const reserve = counter?.from ?? (game.reserve && lost.includes(game.reserve)
		? adjacent(game.mission, game.reserve).find(id => !infested.includes(id))
		: game.reserve);
	return {
		...game, infested, reserve, reports: [...game.reports, report], attacks: [], gathering: undefined,
		levels: counter ? { ...game.levels, [counter.from]: 1 } : game.levels,
		result: failed ? 'lost' : game.turn === duration ? 'won' : 'playing',
	};
};

export const advance = function (game: Game, order: 'hold' | 'counterattack' = 'hold'): Game {
	const resolved = resolve(game, order);
	if (resolved.result !== 'playing') return resolved;
	const next = { ...resolved, moved: false, turn: game.turn + 1, supplies: game.supplies + 1 };
	return { ...next, ...wave(next, game.gathering) };
};
