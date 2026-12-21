import type { Site, World } from './model';

export const sectors = ['Rim', 'Frostline', 'Cinder Crown'] as const;
export type Sector = (typeof sectors)[number];
export const isSector = function (s: unknown): s is Sector {
	return s === 'Rim' || s === 'Frostline' || s === 'Cinder Crown';
};

// Chart numbers persist across careers. Each sector has its own local coordinates.
export const nightjar = 24;
export const bellfoundry = 30;
export const tallOrder = 31;
export const marketPorts = [0, 1, 2, 3, 4, 21, 22, 28, 29];
export const sectorOf = function (id: number): Sector {
	if ((id >= 21 && id <= 27) || id === 55 || id === 56 || (id >= 111 && id <= 113)) return 'Frostline';
	if ((id >= 28 && id <= 34) || id === 57 || id === 58 || (id >= 114 && id <= 116)) return 'Cinder Crown';
	return 'Rim';
};
export const sectorGuide = {
	Rim: 'Five rail towns, open freight lines and the Company flagship. Collect all ten cargo bonds for a payday.',
	Frostline: 'Dive below −120 m in the ice fog for triple cooling. Haul cheap ice or raid frozen ships. Three lost bonds.',
	'Cinder Crown': 'Climb above +120 m to triple shield recharge. Guns run hot in the corona. Three lost bonds and premium copper.',
};
export const outerSites = [
	['port', 'Rime Station', -1420, -180, -900, 0x54f8e4, 1, 'Ice cutters sell blue ice by the ton. Down in the fog you can fire all day.'],
	['port', 'Long Winter', 4970, 300, 2880, 0x9998ff, 2, 'The last greenhouse under the lights. The growers need seed and medicine.'],
	['planet', 'Pale Horse', 3670, -300, -5580, 0x57cbff, 2, 'A whole town lies beneath the glacier. The chapel lamps are still burning.'],
	['wreck', 'Nightjar', -1470, -260, -4290, 0x80f5ff, 1, 'The mail tender froze to the train. June can hear her mother on the wire.'],
	['cache', 'Cold box', 360, -270, -2380, 0x77ffbc, 0, 'A frozen payroll bond. Collect all three in Frostline.'],
	['cache', 'Whaler’s purse', 5680, 350, 1350, 0x77ffbc, 0, 'An ice hauler’s wages. Collect all three in Frostline.'],
	['cache', 'Deep freeze', -4830, -360, 2870, 0x77ffbc, 0, 'A customs lockbox. Collect all three in Frostline.'],
	['port', 'Matchstick', 1250, 150, -1060, 0xff9b48, 2, 'Mirror crews pay a fortune for ice. Their shield banks drink sunlight.'],
	['port', 'Ash Wednesday', -5720, -180, 3190, 0xfc6385, 3, 'The smelters work through the eclipse. Haul their copper back to the Rim.'],
	['planet', 'Bellfoundry', 1810, 270, -5470, 0xef4265, 2, 'Ring the freight bell here and every station on the line can hear you.'],
	['wreck', 'Tall Order', -4100, 290, -3300, 0xffae51, 2, 'The Company auction car tore loose with the master rolls inside.'],
	['cache', 'Scrip safe', 3970, 380, -2870, 0x77ffbc, 0, 'Smelter wages. Collect all three in Cinder Crown.'],
	['cache', 'Mirror bond', -2530, -310, 1600, 0x77ffbc, 0, 'A foreman’s private fund. Collect all three in Cinder Crown.'],
	['cache', 'Auction lot', 4920, 230, 4450, 0x77ffbc, 0, 'A sealed consignment. Collect all three in Cinder Crown.'],
] as const satisfies ReadonlyArray<readonly [Site['kind'], string, number, number, number, number, number, string]>;

export const outerRaiders = [
	['Sleet', -3900, -190, -3550, 0],
	['Harpoon', 3280, -200, -4330, 1],
	['Snowblind', 3920, 120, 2110, 2],
	['Kiln Jack', 3150, 260, -4680, 1],
	['The Auctioneer', -5220, 130, -4100, 2],
	['Hot Iron', -3850, -180, 2350, 2],
] as const;
export const outerTraders = [
	['North Star', 21, 22],
	['Meltwater', 22, 21],
	['The Tongs', 28, 29],
	['Wick', 29, 28],
] as const;

export const hasClaim = function (w: World) {
	return w.captain.visits.some(id => w.sites[id]?.kind === 'planet');
};
export const locked = function (w: World, sector: Sector) {
	if (sector === 'Rim' || w.captain.freed) return '';
	if (!hasClaim(w)) return sector === 'Frostline' ? 'Survey a planet on the Rim' : 'Find the Nightjar in Frostline and choose a side';
	if (sector === 'Frostline') return '';
	if (!w.captain.visits.includes(nightjar)) return 'Salvage the Nightjar in Frostline';
	if (!w.story.choice) return 'Choose a side on the radio';
	return '';
};
export const bands = function (w: World) {
	if (w.story.sector === 'Frostline') return w.player.y < -120 ? 'Ice fog · 3× cooling' : 'Dive below −120 m · 3× cooling';
	if (w.story.sector === 'Cinder Crown')
		return w.player.y > 120 ? 'Corona · 3× shields · Hot' : 'Climb past +120 m · 3× shields';
	return '';
};
