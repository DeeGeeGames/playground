import { areas, names, regions, type Country } from './roster';
import { borders, links } from './routes';

export { names, type Country };
export type Continent = keyof typeof regions;

export const isContinent = function (id: string): id is Continent {
	return Object.hasOwn(regions, id);
};

export const continents = Object.keys(regions).filter(isContinent);

export const isCountry = function (id: string): id is Country {
	return Object.hasOwn(names, id);
};

export const locations = function (continent: Continent): Country[] {
	return regions[continent];
};

export const locationType = function (id: Country) {
	if (locations('Antarctica').includes(id)) return 'Research station';
	return areas.includes(id) ? 'Area' : 'Country';
};

const routes = new Map<Country, Country[]>();
for (const [a, b] of [...borders, ...links]) {
	routes.set(a, [...(routes.get(a) ?? []), b]);
	routes.set(b, [...(routes.get(b) ?? []), a]);
}

export const neighbors = function (id: Country): readonly Country[] {
	return routes.get(id) ?? [];
};

export const isLink = function (from: Country, to: Country) {
	return links.some(([a, b]) => (a === from && b === to) || (a === to && b === from));
};
