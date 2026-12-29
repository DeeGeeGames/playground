// Public domain Natural Earth 1:10m Admin 0, populated places and Gray Earth relief.
// Lambert conformal conic (42°/52° parallels, 10°E 47°N origin at 620,440).
// One map unit spans 2.4 km on the standard parallels. Sources at naturalearthdata.com.
import boundaries from './boundaries.json';
import type { Country as Location } from './geography';

export type Country = keyof typeof boundaries;

export const isCountry = function (id: string): id is Country {
	return Object.hasOwn(boundaries, id);
};

export const countries = Object.keys(boundaries).filter(isCountry);

// Each playable land border appears once. Both sides use the same connection.
const borders: readonly [Country, Country][] = [
	['PT', 'ES'], ['ES', 'FR'],
	['FR', 'BE'], ['FR', 'LU'], ['FR', 'DE'], ['FR', 'CH'], ['FR', 'IT'],
	['BE', 'NL'], ['BE', 'LU'], ['BE', 'DE'], ['NL', 'DE'], ['LU', 'DE'],
	['DE', 'DK'], ['DE', 'CH'], ['DE', 'AT'], ['DE', 'CZ'], ['DE', 'PL'],
	['CH', 'IT'], ['CH', 'AT'], ['IT', 'AT'], ['IT', 'SI'],
	['AT', 'CZ'], ['AT', 'SK'], ['AT', 'HU'], ['AT', 'SI'],
	['CZ', 'PL'], ['CZ', 'SK'], ['PL', 'SK'], ['SK', 'HU'],
	['HU', 'SI'], ['HU', 'HR'], ['HU', 'RS'], ['HU', 'RO'],
	['SI', 'HR'], ['HR', 'BA'], ['HR', 'RS'], ['BA', 'RS'], ['RS', 'RO'],
];

export const neighbors = function (country: Location): Location[] {
	return borders.flatMap(([a, b]) => a === country ? [b] : b === country ? [a] : []);
};
