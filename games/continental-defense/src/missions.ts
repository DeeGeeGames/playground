import * as europe from './europe';
import { continents, locations, neighbors, type Continent, type Country } from './geography';

interface Strike {
	readonly from: Country;
	readonly to: Country;
	readonly power: number;
}

export interface Attack extends Strike {
	readonly followUp?: Strike;
}

interface Deployment {
	readonly name: string;
	readonly protect: readonly [Country, Country];
	readonly reserve: Country;
	readonly opening: readonly [Attack, Attack];
	readonly gathering: Country;
}

export interface Mission extends Deployment {
	readonly id: string;
	readonly seed?: number;
	readonly continents: readonly Continent[];
	readonly countries: readonly Country[];
	readonly sources: readonly Country[];
	readonly supplies: number;
	readonly minimumHeld: number;
	readonly maximumHeld: number;
	readonly secondStar: number;
	readonly thirdStar: number;
}

export const adjacent = function (mission: Mission, id: Country): readonly Country[] {
	if (!mission.countries.includes(id)) return [];
	if (!mission.continents.length) return europe.neighbors(id);
	return neighbors(id).filter(other => mission.countries.includes(other));
};

// Keep the original order of countries, borders and outbreaks for saved replays.
const classic = function (deployment: Deployment): Mission {
	return {
		...deployment, id: deployment.reserve, continents: [], countries: europe.countries,
		sources: [...deployment.opening.map(attack => attack.from), deployment.gathering],
		supplies: 2, minimumHeld: 12, secondStar: 15, thirdStar: 17, maximumHeld: 17,
	};
};

// Each opening gives the reserve a choice of two threatened neighbors.
export const missions: readonly [Mission, ...Mission[]] = [
	classic({
		name: 'Alpine Guard',
		protect: ['FR', 'IT'], reserve: 'AT', gathering: 'ES',
		opening: [{ from: 'PL', to: 'DE', power: 3 }, { from: 'RO', to: 'HU', power: 2 }],
	}),
	classic({
		name: 'Rhine Watch',
		protect: ['DE', 'CH'], reserve: 'FR', gathering: 'CZ',
		opening: [{ from: 'PT', to: 'ES', power: 3 }, { from: 'NL', to: 'BE', power: 2 }],
	}),
	classic({
		name: 'Adriatic Shield',
		protect: ['PL', 'IT'], reserve: 'HU', gathering: 'BE',
		opening: [{ from: 'BA', to: 'HR', power: 3 }, { from: 'CZ', to: 'SK', power: 2 }],
	}),
	classic({
		name: 'Western Pact',
		protect: ['AT', 'ES'], reserve: 'DE', gathering: 'RS',
		opening: [{ from: 'IT', to: 'CH', power: 3 }, { from: 'SK', to: 'CZ', power: 2 }],
	}),
];

// Each turn gets its own sequence. Retrying the same orders reproduces the
// attack routes, while a changed front still constrains the legal targets.
export const chooser = function (seed: number, turn: number) {
	let state = seed ^ Math.imul(turn, 0x9e3779b9);
	return function <T>(values: readonly T[]): T | undefined {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return values[Math.floor(state / 2 ** 32 * values.length)];
	};
};

export const worldId = function (selected: readonly Continent[]) {
	return continents.filter(region => selected.includes(region)).join('+');
};

// Records depend only on the map. Beyond two continents each additional front
// starts with one more infestation, one more supply and room for one more loss.
export const worldGoals = function (regions: readonly Continent[]) {
	const extra = Math.max(0, regions.length - 2);
	const total = regions.reduce((n, region) => n + locations(region).length, 0);
	const maximumHeld = total - 3 - extra;
	const thirdStar = maximumHeld - extra;
	return { supplies: 2 + extra, maximumHeld, minimumHeld: thirdStar - 5, secondStar: thirdStar - 2, thirdStar };
};

type PickOne = <T>(items: readonly T[]) => T;

// Two different attackers must reach different sites one move from the reserve.
// Avoid starting at dead ends where the attack can never change direction.
const opening = function (region: Continent, pick: PickOne) {
	const sites = locations(region);
	const local = function (id: Country) {
		return neighbors(id).filter(other => sites.includes(other));
	};
	const separate = function (a: Strike, b: Strike) {
		return a.from !== b.from && a.to !== b.to && a.from !== b.to && a.to !== b.from;
	};
	const choices = sites.flatMap(function (reserve) {
		const routes = local(reserve).flatMap(to => local(to)
			.filter(from => from !== reserve && local(from).length >= 2)
			.map(from => ({ from, to, power: 2 })));
		const starts = routes.filter(route => routes.some(other => separate(route, other)));
		return starts.length ? [{ reserve, routes, starts }] : [];
	});
	const { reserve, routes, starts } = pick(choices);
	const first = pick(starts);
	const second = pick(routes.filter(other => separate(first, other)));
	return { reserve, first: { ...first, power: 3 }, second };
};

export const worldMission = function (selected: readonly Continent[], seed = Math.floor(Math.random() * 2 ** 32)): Mission {
	const regions = continents.filter(region => selected.includes(region));
	const choose = chooser(Math.imul(seed, 0x9e3779b9), 0);
	const pick = function <T>(items: readonly T[]): T {
		const result = choose(items);
		if (result === undefined) throw new Error('No playable front on this map');
		return result;
	};
	const home = pick(regions);
	const { reserve, first, second } = opening(home, pick);
	const occupied = new Set([reserve, first.from, first.to, second.from, second.to]);
	const fronts = regions.length === 1 ? [home] : regions.filter(region => region !== home);
	const later = fronts.map(function (region) {
		const sites = locations(region);
		return pick(sites.filter(id => !occupied.has(id)
			&& neighbors(id).some(other => sites.includes(other) && !occupied.has(other))));
	});
	const gathering = pick(later);
	const sources = [first.from, second.from, ...later];
	// Keep objectives near a live front, never inside the opening volley.
	const countries = regions.flatMap(locations);
	const frontline = new Set(sources.flatMap(neighbors).filter(id => countries.includes(id)));
	const objective = function (region: Continent) {
		const sites = locations(region).filter(id => !occupied.has(id) && !sources.includes(id));
		const exposed = sites.filter(id => frontline.has(id) || neighbors(id).some(other => frontline.has(other)));
		const id = pick(exposed.length ? exposed : sites);
		occupied.add(id);
		return id;
	};
	return {
		id: worldId(regions), seed, continents: regions, countries, sources,
		name: regions.length === 1 ? home : regions.length === continents.length ? 'World Defense' : `${regions.length} Continents`,
		protect: [objective(home), objective(pick(fronts))], reserve, opening: [first, second], gathering,
		...worldGoals(regions),
	};
};
