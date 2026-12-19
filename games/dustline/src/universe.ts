export type Universe = { seed: number; size: 1 | 3 | 6 };
export type Site = {
	name: string; x: number; y: number; color: string;
	sky: 'mesa' | 'ring' | 'ice'; enemy: string; threat: number; story: string;
};

export const validUniverse = function (value: unknown): value is Universe {
	return typeof value === 'object' && value !== null &&
		'seed' in value && typeof value.seed === 'number' && Number.isInteger(value.seed) &&
		value.seed >= 0 && value.seed <= 0xffffffff &&
		'size' in value && (value.size === 1 || value.size === 3 || value.size === 6);
};

// Unseeded saves refer to these exact ports by index, including active jobs.
export const sites = [
	{ name: 'Mercy', x: 15, y: 43, color: '#f88546', threat: 1, sky: 'mesa', enemy: 'Tin Jack', story: 'Windmills, red dust and one good well. The water co-op needs a gun.' },
	{ name: 'Cinder', x: 32, y: 17, color: '#f5ba5c', threat: 1, sky: 'ring', enemy: 'The Bailiff', story: 'Wrecks drift in the rings. The toll men still collect from the dead.' },
	{ name: 'Abilene', x: 40, y: 63, color: '#55cfba', threat: 2, sky: 'mesa', enemy: 'Dry Gulch', story: 'Mint fields under glass. A dust storm uncovered a company vault.' },
	{ name: 'Coldwater', x: 64, y: 36, color: '#74beff', threat: 2, sky: 'ice', enemy: 'Moon Dog', story: 'A frozen tug still calls for help. The voice is a century old.' },
	{ name: 'Brass', x: 19, y: 79, color: '#d2ad83', threat: 2, sky: 'ring', enemy: 'Red Jenny', story: 'A broken shipyard turned free port. No questions, no receipts.' },
	{ name: 'Calico', x: 78, y: 75, color: '#ffa880', threat: 3, sky: 'mesa', enemy: 'Catspaw', story: 'The last silver town. Company guns took the lift down to the mines.' },
	{ name: 'Stillwater', x: 87, y: 19, color: '#96a1f2', threat: 3, sky: 'ice', enemy: 'Sundog', story: 'They towed a prison hulk here and cut the engines. Somebody got out.' },
	{ name: 'Last Gate', x: 51, y: 86, color: '#ed5064', threat: 4, sky: 'ring', enemy: 'Iron Tithe', story: 'The company flagship guards the toll relay. One last fight to open the line.' },
] as const;
export const sectorSize = sites.length;

const sectors = [
	{
		name: 'Old Trail', sky: 'mesa', story: sites[0].story,
		ports: ['Cinder', 'Abilene', 'Brass', 'Calico', 'Lamar', 'Concho', 'Sundown', 'Parsons', 'Marlow', 'Madera'],
		enemies: ['The Bailiff', 'Dry Gulch', 'Moon Dog', 'Red Jenny', 'Catspaw', 'Sundog', 'Coyote', 'Kid Able'],
	},
	{
		name: 'Pale Sea', sky: 'ice', story: 'The Ice Union pays in heat. A good haul buys a warm winter.',
		ports: ['Sleet', 'Gannet', 'Whaler', 'Floe', 'Tern', 'Narrows', 'June', 'Lantern', 'Wick', 'Flint'],
		enemies: ['Cold Snap', 'White Finn', 'Sable', 'Skipper', 'Blue Earl', 'Ice Pick', 'Otter', 'King Tide'],
	},
	{
		name: 'Iron Belt', sky: 'ring', story: 'The Riveters paid for this dock in scrap and fought to keep it.',
		ports: ['Borax', 'Anvil', 'Bellows', 'Spindle', 'Cobalt', 'Sparks', 'Capstan', 'Nail', 'Lode', 'Ferrum'],
		enemies: ['Tin Widow', 'Old Hammer', 'Sidecar', 'Rust Roe', 'Hard Tack', 'Buster', 'The Foreman', 'Sawtooth'],
	},
	{
		name: 'High Plains', sky: 'mesa', story: 'Free Drovers own the railhead. The company owns the track.',
		ports: ['Cholla', 'Lariat', 'Mesquite', 'Rodeo', 'Bittern', 'Alfalfa', 'Sorghum', 'Sorrel', 'Clover', 'Prairie'],
		enemies: ['Two Spurs', 'Sorrel Sue', 'Buckeye', 'Rope Burn', 'Hatchet', 'Rawhide', 'Doc Ellis', 'Miss Noon'],
	},
	{
		name: 'Night Run', sky: 'ice', story: 'The Lighters tow dark ships through the patrol line for cash.',
		ports: ['Hush', 'Hollow', 'Shade', 'Cricket', 'Lynx', 'Glimmer', 'Vesper', 'Moth', 'Gale', 'Pitch'],
		enemies: ['Black Dove', 'Gallows', 'Tallow', 'Grackle', 'Shiv', 'Last Call', 'Low Jack', 'Ghost Town'],
	},
	{
		name: 'Wild Rim', sky: 'ring', story: 'The Rim Pact meets aboard a wreck with six flags on its bow.',
		ports: ['Outpost', 'Sierra', 'Wayward', 'Gambit', 'Bitter', 'Cutbank', 'Faro', 'Fortune', 'Dropoff', 'Scarp'],
		enemies: ['Hard Luck', 'Three Aces', 'The Dealer', 'Blue Ruin', 'Widowmaker', 'Lone Earl', 'Dead Heat', 'Bad Penny'],
	},
] as const;
export const sectorName = function (index: number) { return (sectors[index] ?? sectors[0]).name; };

// Each discovery gets its own vignette. Deal them once per universe and
// match the ground or salvage mission the captain will actually find there.
const tales = {
	mesa: [
		'An old ore lift broke through into a room full of saddles.',
		'The river dried up. The ferry crew struck gold in the bed.',
		'The chapel bell rings when the drilling crew hits water.',
		'The cattle go through a tunnel here. The rails go over it.',
		'A dust storm peeled the roof off a payroll office.',
		'The graveyard has running water. The town still buys it.',
		'Lightning turned the sand to glass over a buried freight car.',
		'The sheriff sells maps to his own abandoned silver claim.',
		'Sheep graze on the roof of the territorial mint.',
		'A sinkhole swallowed the depot with the lamps still burning.',
		'The quarry crew found a courthouse under the red shale.',
		'A colony ship landed nose first. Folks farm the cargo decks.',
		'The co-op dug a second well and struck a vein of copper.',
		'Noon comes twice in the valley under the solar mirrors.',
	],
	ring: [
		'A paddle steamer from the old canals floats in a dry dock.',
		'The customs hulk has a fresh coat of paint over the holes.',
		'A lost mail boat circles the rings. The bags are still sealed.',
		'The cable snapped mid-tow. The tug is still paying out line.',
		'Freighters stack up behind an empty quarantine barge.',
		'A bank vault drifts among the rings with its doors blown off.',
		'The signal from a dead liner plays the same waltz every night.',
		'The dock hands nailed a bounty notice to a drifting corvette.',
		'Smugglers built a bar in the belly of a broken dreadnought.',
		'A salvage crew sold the same wreck to three different buyers.',
		'The old patrol boat still flies the flag of a vanished state.',
		'The rings pulled a grain ship apart. The hold broke away whole.',
		'A derelict refinery trails a ribbon of brass filings.',
		'The undertaker bought a prison barge for the price of a coffin.',
		'A merchant prince lost his yacht and posted his own reward.',
		'A wreck in the outer ring broadcasts tomorrow’s cattle prices.',
	],
	ice: [
		'A frozen ore scow has been missing for twenty paydays.',
		'The doctor’s launch came back empty with the heater running.',
		'A blockade runner lies cold above a lake of blue fire.',
		'The radio tower picks up footsteps inside a sealed tanker.',
		'The ice haulers cut a whole gun deck out of a drifting berg.',
		'A rescue tug vanished on the way to its own distress call.',
		'Steam still leaks from the cracks in an old hospital ship.',
		'An empty fuel tender limps past the observatory every dawn.',
		'Frost covers a school ferry. The children all made it ashore.',
		'The winter packet froze solid with the postmaster aboard.',
		'An abandoned listening post just sent a bill for lodging.',
		'Two wrecks locked together by a harpoon share a distress code.',
		'The crew got off the ice cutter. Their savings went with it.',
		'An empty water barge casts a long shadow over the ice fields.',
		'The beacon on a deserted rail depot blinks a wedding date.',
		'A company scout drifted in with its name scraped off the hull.',
	],
};
const colors = {
	mesa: ['#ed865d', '#fabb67', '#5cd9a8', '#d79669', '#ff7661', '#82c990'],
	ring: ['#dc867d', '#cb9ef8', '#f6c178', '#d2ac84', '#f785a6', '#ee6556'],
	ice: ['#74beff', '#8bd8dc', '#968ef0', '#85abc9', '#87e8ff', '#aed9f2'],
};

// Leave space for a contract star and the widest label at phone widths.
// The old chart's lower middle slots were too close for arbitrary names.
const anchors = [[15,43], [35,17], [33,61], [64,36], [15,79], [78,75], [85,19], [51,86]] as const;

// Mulberry32. Chart and landing sites have independent streams so
// visiting a port never changes the chart or another port's terrain.
export const randomSequence = function (state: number) {
	return function () {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = Math.imul(state ^ state >>> 15, state | 1);
		t ^= t + Math.imul(t ^ t >>> 7, t | 61);
		return ((t ^ t >>> 14) >>> 0) / 0x100000000;
	};
};

export const generate = function (universe: Universe): readonly Site[] {
	const random = randomSequence(universe.seed);
	const take = function <T>(deck: T[]): T {
		const [entry] = deck.splice(Math.floor(random() * deck.length), 1);
		if (entry === undefined) throw new Error('Ran out of frontier chart entries');
		return entry;
	};

	const stories = { mesa: tales.mesa.slice(), ring: tales.ring.slice(), ice: tales.ice.slice() };
	const result: Site[] = [];
	for (const [index, sector] of sectors.slice(0, universe.size).entries()) {
		const ports = sector.ports.slice(), enemies = sector.enemies.slice();
		const paints = { mesa: colors.mesa.slice(), ring: colors.ring.slice(), ice: colors.ice.slice() };
		const skies: Site['sky'][] = ['mesa', 'mesa', 'ring', 'ring', 'ice', 'ice'];
		const threats = [1, 2, 2, 2, 3, 3];
		if (index) {
			skies.push(sector.sky);
			threats.push(index < 3 ? 1 : 3, index < 2 ? 2 : 3);
		}
		const mirror = index > 0 && random() < .5;
		const invert = index > 0 && random() < .5;
		for (const [i, [x, y]] of anchors.entries()) {
			if (!index && (i === 0 || i === 7)) {
				result.push(sites[i]);
				continue;
			}
			const sky = i === 0 ? sector.sky : take(skies);
			result.push({
				name: take(ports), enemy: take(enemies), sky,
				color: take(paints[sky]), threat: take(threats),
				story: i === 0 ? sector.story : take(stories[sky]),
				x: (mirror ? 100 - x : x) + Math.round(random() * 2 - 1),
				y: (invert ? 102 - y : y) + Math.round(random() * 2 - 1),
			});
		}
	}
	return result;
};
