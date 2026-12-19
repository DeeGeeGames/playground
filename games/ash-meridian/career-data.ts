import type { Biome, Objective } from './model';
export { frameList as manifest } from './model';

export const flags = ['kiln', 'vela', 'oriel'] as const;
export type Flag = typeof flags[number];

export const factions = {
	kiln: { name: 'Kiln Union', short: 'Kiln', color: '#ff8067', charter: 'Forge colonies fighting to keep their foundries in workers’ hands.' },
	vela: { name: 'Vela Directorate', short: 'Vela', color: '#68d6ec', charter: 'A naval command that wants one traffic code for every jump lane.' },
	oriel: { name: 'Oriel Pact', short: 'Oriel', color: '#ffce67', charter: 'Water barons bound by treaty to defend the last open aquifers.' },
};

interface World {
	name: string;
	biome: Biome;
	description: string;
	founder: Flag;
	x: number;
	y: number;
	sector: string;
}

export const worlds: readonly World[] = [
	{ name: 'Saffron', biome: 'desert', founder: 'kiln', x: 102, y: 85, sector: '0,0 194,0 231,104 181,158 0,145',
		description: 'Sand trawlers sweep the dunes for shards of ship glass.' },
	{ name: 'Hush', biome: 'tundra', founder: 'vela', x: 309, y: 54, sector: '194,0 406,0 393,101 351,157 231,104',
		description: 'Six listening stations share one narrow band of daylight.' },
	{ name: 'Briar', biome: 'marsh', founder: 'vela', x: 489, y: 78, sector: '406,0 600,0 600,163 446,172 393,101',
		description: 'Carrier hulls rise from flood basins when the tides recede.' },
	{ name: 'Cask', biome: 'desert', founder: 'kiln', x: 76, y: 205, sector: '0,145 181,158 171,257 89,308 0,262',
		description: 'An old reactor farm now feeds the largest smelter on the frontier.' },
	{ name: 'Axle', biome: 'tundra', founder: 'oriel', x: 281, y: 199, sector: '181,158 231,104 351,157 406,235 360,277 252,292 171,257',
		description: 'Three armies have claims on this frozen crossroads.' },
	{ name: 'Rill', biome: 'marsh', founder: 'vela', x: 513, y: 228, sector: '351,157 393,101 446,172 600,163 600,300 479,314 406,235',
		description: 'Supply skiffs hide from orbital patrols under a canopy of silver reeds.' },
	{ name: 'Tinfall', biome: 'desert', founder: 'kiln', x: 143, y: 353, sector: '0,262 89,308 171,257 252,292 233,432 0,432',
		description: 'Towns built inside the ribs of a wreck trade in reclaimed armor.' },
	{ name: 'Polaris', biome: 'tundra', founder: 'oriel', x: 325, y: 351, sector: '252,292 360,277 414,342 402,432 233,432',
		description: 'Deep beneath the ice, freshwater crews fill tanks for the outer worlds.' },
	{ name: 'Moselle', biome: 'marsh', founder: 'oriel', x: 507, y: 364, sector: '360,277 406,235 479,314 600,300 600,432 402,432 414,342',
		description: 'The treaty stones still stand where the first three canals meet.' },
];

export const world = function (id: number): World {
	const entry = worlds[id];
	if (!entry) throw new Error('Missing world');
	return entry;
};

export const routes = [[1, 3, 4], [0, 2, 4, 5], [1, 5], [0, 4, 6], [0, 1, 3, 5, 6, 7, 8], [1, 2, 4, 8], [3, 4, 7], [4, 6, 8], [4, 5, 7]];

export const dossiers = [
	{ name: 'Drift', gunnery: 3, piloting: 4, origin: 'Drove an ice hauler on Axle until a tariff dispute closed the port.' },
	{ name: 'Rookery', gunnery: 4, piloting: 4, origin: 'A tug pilot who can park a carrier in a repair cradle on the first pass.' },
	{ name: 'Lark', gunnery: 4, piloting: 5, origin: 'Sent dispatches across the lines on foot before joining the corps.' },
	{ name: 'Fuse', gunnery: 4, piloting: 3, origin: 'Retired from the demolition leagues on Cask with a perfect record.' },
	{ name: 'Kettle', gunnery: 3, piloting: 5, origin: 'Developed thermal optics at a Saffron glassworks.' },
	{ name: 'Grain', gunnery: 3, piloting: 3, origin: 'A former Oriel marshal disavowed for opening the northern sluice.' },
	{ name: 'Patch', gunnery: 4, piloting: 4, origin: 'Flew a powered lifeboat through the blockade over Rill.' },
	{ name: 'Plume', gunnery: 4, piloting: 5, origin: 'The only surviving member of the Polaris gate guard.' },
	{ name: 'Quartz', gunnery: 2, piloting: 4, origin: 'Held the Tinfall road alone for two nights during the first strikes.' },
	{ name: 'Jackal', gunnery: 3, piloting: 4, origin: 'Knows every airlock in the Briar shipyards by sight.' },
	{ name: 'Malt', gunnery: 4, piloting: 3, origin: 'Spent five seasons testing experimental suspension systems on Hush.' },
	{ name: 'Signal', gunnery: 3, piloting: 5, origin: 'Still carries the last flight recorder recovered from the Moselle delta.' },
];

export const dossier = function (id: number) {
	const entry = dossiers[id];
	if (!entry) throw new Error('Unknown pilot');
	return entry;
};

export const posts = {
	engineer: { name: 'Sato', role: 'Chief engineer', benefit: 'Cuts repair costs and yard time in half.' },
	surgeon: { name: 'Venn', role: 'Surgeon', benefit: 'Cuts future injury recovery time in half.' },
	broker: { name: 'Sable', role: 'Broker', benefit: 'Adds 20% to every victory payment.' },
};
export const postsList = ['engineer', 'surgeon', 'broker'] as const;
export type Post = typeof postsList[number];

export const objectives: Objective[] = ['destroy', 'capture', 'hold', 'assassinate'];
export const missions = {
	destroy: { title: 'Break the line', summary: 'Eliminate all hostiles within 16 rounds.' },
	capture: { title: 'Cut the uplink', summary: 'End two consecutive rounds on the beacon or eliminate all hostiles.' },
	hold: { title: 'Deny passage', summary: 'Hold out for 8 rounds. Two consecutive enemy rounds on the beacon lose the field.' },
	assassinate: { title: 'Silent command', summary: 'Destroy the first enemy in the manifest within 16 rounds.' },
};
