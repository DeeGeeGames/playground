import { bellfoundry, nightjar, tallOrder } from './sectors';
import type { Beacon, Mission, Spot, Wall } from './away';

export const gearOptions = [
	{ name: 'Trauma kit', detail: 'Heal every hand by 40 and revive one fallen hand. One use.' },
	{ name: 'Arc mine', detail: 'Drop a trap. Shocks and stuns nearby enemies. Two charges.' },
	{ name: 'Bulwark', detail: 'Block all squad damage for eight seconds. One use.' },
] as const;

export type Field = 'ice' | 'frozen' | 'bells' | 'auction' | 'mine' | 'solar' | 'sulfur' | 'post' | 'brig' | 'payroll' | 'raider' | 'home';
type Story = {
	field: Field;
	title: string;
	rooms: [string, string];
	brief: string;
	unlock: string;
	bypass: string;
	work: 'defend' | 'sweep' | 'secure' | 'escape' | 'relay';
	goal: string;
	rescue: string;
	cache: string;
};

const bluff: Story = {
	field: 'mine',
	title: 'Red Bluff',
	rooms: ['Hoist yard', 'Survey vault'],
	brief: 'The slide exposed a sealed vault. Take both claims before the land barons do.',
	unlock: 'Restart the cable hoist',
	bypass: 'Shut down the drill',
	work: 'sweep',
	goal: 'Survey the claims',
	rescue: 'Free the surveyor',
	cache: 'Take the deed box',
};
const prairie: Story = {
	field: 'solar',
	title: 'Glass Prairie',
	rooms: ['Mirror farm', 'Solar furnace'],
	brief: 'The furnace still has power. Keep a hand at the relay until the telemetry clears.',
	unlock: 'Align the mirrors',
	bypass: 'Vent the furnace',
	work: 'defend',
	goal: 'Transmit furnace readings',
	rescue: 'Save the line worker',
	cache: 'Take the sun glass',
};
const brimstone: Story = {
	field: 'sulfur',
	title: 'Brimstone',
	rooms: ['Cinder cut', 'Sulfur wells'],
	brief: 'The prospectors marked a rich seam. Break the blockade and record the assay.',
	unlock: 'Pump out the shaft',
	bypass: 'Close the gas line',
	work: 'secure',
	goal: 'Log the sulfur seam',
	rescue: 'Rescue the miner',
	cache: 'Take the assay gold',
};
const mayflower: Story = {
	field: 'post',
	title: 'Mayflower',
	rooms: ['Mail chute', 'Sorting hall'],
	brief: 'Someone is answering the distress call. Grab the last dispatch and get to the airlock.',
	unlock: 'Raise the mail lift',
	bypass: 'Cut the alarm',
	work: 'escape',
	goal: 'Recover the dispatch',
	rescue: 'Save the postmaster',
	cache: 'Take the bond pouch',
};
const glory: Story = {
	field: 'brig',
	title: 'Old Glory',
	rooms: ['Intake', 'Prison block'],
	brief: 'The warden sold prisoners to the mines. Keep one hand at the uplink and the guards out.',
	unlock: 'Release the cell doors',
	bypass: 'Trip the breaker',
	work: 'relay',
	goal: 'Open prison uplink',
	rescue: 'Release the witness',
	cache: 'Take the bribe fund',
};
const belle: Story = {
	field: 'payroll',
	title: 'Liberty Belle',
	rooms: ['Strongroom', 'Purser’s deck'],
	brief: 'The mutineers split the log between two safes. Bring both halves back.',
	unlock: 'Crack the vault lock',
	bypass: 'Cut the tripwire',
	work: 'sweep',
	goal: 'Recover log fragments',
	rescue: 'Rescue the purser',
	cache: 'Take the silver bars',
};
const raid: Story = {
	field: 'raider',
	title: 'Boarding party',
	rooms: ['Breach deck', 'Bridge'],
	brief: 'Break through the blast doors. Clear the bridge and lock out the helm.',
	unlock: 'Override blast doors',
	bypass: 'Jam reinforcements',
	work: 'secure',
	goal: 'Seize the helm',
	rescue: 'Evacuate the captive',
	cache: 'Pry open the safe',
};
const foreclosure: Story = {
	...raid,
	title: 'Foreclosure',
	rooms: ['Gunsmoke gallery', 'Counting house'],
	brief: 'Break the guards, then seize the helm. There is room for a debtor or the bullion.',
	unlock: 'Sever the gun feeds',
	rescue: 'Free the debtor',
	cache: 'Seize the bullion',
};
const defense: Story = {
	field: 'home',
	title: 'Repel boarders',
	rooms: ['Cargo deck', 'Engine room'],
	brief: 'Seal the breach. Cut their signal to thin the assault, then clear engineering.',
	unlock: 'Seal the breach',
	bypass: 'Jam their beacon',
	work: 'secure',
	goal: 'Secure the reactor',
	rescue: 'Save the stevedore',
	cache: 'Take raider spoils',
};

const glacier: Story = {
	field: 'ice',
	title: 'Pale Horse',
	rooms: ['Ice shelf', 'Sunken town'],
	brief: 'Somebody’s warming the chapel. Drive the ice cutters off and log the heat source.',
	unlock: 'Thaw the lift',
	bypass: 'Vent the steam line',
	work: 'secure',
	goal: 'Log the hot spring',
	rescue: 'Free the bell ringer',
	cache: 'Lift the poor box',
};
const tender: Story = {
	field: 'frozen',
	title: 'Nightjar',
	rooms: ['Frost locks', 'Telegraph car'],
	brief: 'Follow the whistle through the frozen mail car. Take the route cylinder and outrun the cutters.',
	unlock: 'Light the thaw coils',
	bypass: 'Silence the klaxon',
	work: 'escape',
	goal: 'Take Ma’s cylinder',
	rescue: 'Save the wire clerk',
	cache: 'Pocket the rail bonds',
};
const relay: Story = {
	field: 'bells',
	title: 'Bellfoundry',
	rooms: ['Casting yard', 'Signal tower'],
	brief: 'Tune the freight bells. Start the broadcast and keep a hand in the ring until all three towns answer.',
	unlock: 'Lift the clappers',
	bypass: 'Divert molten brass',
	work: 'relay',
	goal: 'Broadcast the deeds',
	rescue: 'Save the switchman',
	cache: 'Take a gold clapper',
};
const auction: Story = {
	field: 'auction',
	title: 'Tall Order',
	rooms: ['Bid floor', 'Counting room'],
	brief: 'The auctioneer kept a duplicate. Empty both safes before the guards cut off your escape.',
	unlock: 'Unlock the gallery',
	bypass: 'Cut the vault alarm',
	work: 'sweep',
	goal: 'Steal the auction rolls',
	rescue: 'Free the bookkeeper',
	cache: 'Take the winning bid',
};

export const dispatchSite = function (kind: Mission, siteId: number, choice = 0) {
	switch (kind) {
		case 'planet':
			if (siteId === 23) return glacier;
			if (siteId === bellfoundry) return choice === 1 ? relay : {
				...relay, brief: 'Transmit the new smelter prices. Keep a hand at the tower until the bids come through.',
				goal: 'Broadcast ore prices',
			};
			return siteId === 7 ? brimstone : siteId === 6 ? prairie : bluff;
		case 'wreck':
			if (siteId === nightjar) return tender;
			if (siteId === tallOrder) return choice === 2 ? auction : {
				...auction, brief: 'The auctioneer sold prisoners as deckhands. Steal both rolls to get their names.',
				goal: 'Find the missing names',
			};
			return siteId === 10 ? belle : siteId === 9 ? glory : mayflower;
		case 'boarding':
			return siteId === 110 ? foreclosure : raid;
		case 'defense':
			return defense;
	}
};
export const briefing = function (kind: Mission, siteId: number, choice = 0) {
	return dispatchSite(kind, siteId, choice).brief;
};

// Paths leave open lanes along both walls and between the entrance and objective.
// Mirroring both fixtures and cover keeps both mission routes open.
type Row = [number, number, number];
const layouts: readonly Row[][] = [
	[
		[-283, 323, 74],
		[322, 310, 61],
		[-244, -138, 72],
		[437, 25, 58],
		[142, -299, 63],
		[-203, -496, 76],
		[-634, 10, 58],
	],
	[
		[-350, 266, 68],
		[389, 278, 70],
		[-47, 22, 81],
		[353, -127, 62],
		[-365, -101, 60],
		[37, -431, 72],
		[612, 0, 64],
	],
	[
		[-298, 350, 76],
		[209, 293, 63],
		[-561, 11, 66],
		[372, -37, 71],
		[30, -151, 84],
		[-260, -331, 64],
		[208, -400, 61],
	],
	[
		[-237, 238, 74],
		[329, 224, 68],
		[-303, -93, 60],
		[526, -60, 75],
		[-57, -286, 82],
		[285, -353, 51],
		[-611, -62, 63],
	],
];
export const planRoom = function (story: Story, seed: number, final: boolean, quiet: boolean) {
	const n = Math.abs(Math.trunc(seed));
	const sign = n % 2 ? -1 : 1;
	const position = function (x: number, z: number): Spot {
		return { x: x * sign, z };
	};
	const order = Math.floor(n / 2) + (final ? 1 : 0);
	const layout = layouts[order % layouts.length] ?? [];
	const walls: Wall[] = layout.map(([x, z, radius]) => ({ ...position(x, z), radius }));
	const make = function (x: number, z: number, type: Beacon['type'], job: Beacon['job'], label: string): Beacon {
		return { ...position(x, z), type, job, label, progress: 0 };
	};
	const goals = final
		? [make(536, -476, story.work === 'escape' ? 'case' : 'helm', 'goal', story.goal)]
		: [make(-563, -365, 'helm', 'goal', story.unlock), make(565, -375, 'helm', 'bypass', story.bypass)];
	if (final && story.work === 'sweep') goals.push(make(-544, -466, 'case', 'goal', story.goal));
	const door = final
		? make(0, 553, 'exit', 'exit', story.field === 'home' ? 'Rally the crew' : 'Extract')
		: make(273, -589, 'exit', 'door', 'Enter ' + story.rooms[1]);
	const extras = [make(-656, 206, 'helm', 'rescue', story.rescue), make(660, 201, 'case', 'cash', story.cache)];
	const kit = position(final ? -470 : 506, 491);
	const vents =
		!final || quiet
			? []
			: [position(347, -501), position(-464, 179), position(23, 249)].map((at, i) => ({
					...at,
					radius: 141,
					until: 3.6 + i * 1.34,
				}));
	return { walls, goals, door, extras, kit, vents, sign };
};
