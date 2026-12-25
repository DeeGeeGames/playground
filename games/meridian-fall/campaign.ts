import { Vector3 } from 'three';
import { createVessel } from './combat';
import type { Battle, Faction, Hull, Side, Vessel } from './types';

export const factions: readonly Faction[] = ['union', 'crown', 'choir'];
export const nations = { union: 'Pelagic Union', crown: 'The Brass Crown', choir: 'Choir of Glass' };
export const classes = {
	union: { corvette: 'Wren', frigate: 'Swift', destroyer: 'Osprey', cruiser: 'Kestrel', dreadnought: 'Albatross', transport: 'Packet', station: 'Harbor' },
	crown: { corvette: 'Barb', frigate: 'Spur', destroyer: 'Ballista', cruiser: 'Talon', dreadnought: 'Imperator', transport: 'Tribute', station: 'Keep' },
	choir: { corvette: 'Trill', frigate: 'Chime', destroyer: 'Requiem', cruiser: 'Vesper', dreadnought: 'Cathedral', transport: 'Reed', station: 'Belfry' },
};
const callsigns = {
	union: ['Resolute', 'Petrel', 'Horizon', 'Gale', 'Sable', 'Torch', 'Bluefin', 'Weathervane', 'Azimuth', 'Tempest'],
	crown: ['Testament', 'Gilded Thorn', 'Monarch', 'Usurper', 'Tithe', 'Consul', 'Sovereign', 'Long Reign', 'Writ', 'Edict'],
	choir: ['Still Water', 'Resonance', 'Sparrow Song', 'Evening', 'Stone Bell', 'Echo', 'Cadence', 'Tremolo', 'Undertone', 'Aubade'],
};
const names = function (faction: Faction, slot: number) {
	const pool = callsigns[faction];
	return (pool[slot % pool.length] ?? nations[faction]) + (slot >= pool.length ? ' II' : '');
};

type Goal = 'clear' | 'escort' | 'defend' | 'hunt' | 'siege' | 'survival';
export type Warship = Exclude<Hull, 'transport' | 'station'>;
interface Formation { faction: Faction; hulls: readonly Warship[] }
export interface Mission {
	title: string;
	sector: string;
	brief: string;
	objective: string;
	goal: Goal;
	fleet: Formation;
	waves: readonly Formation[];
	radio: string;
	report: string;
	protectedName?: string;
	allies?: Formation;
}

const corvette = 'corvette';
const destroyer = 'destroyer';
const frigate = 'frigate';
const cruiser = 'cruiser';
const heavy = 'dreadnought';
const fleet = function (faction: Faction, ...hulls: Warship[]): Formation { return { faction, hulls }; };
const union = function (...hulls: Warship[]) { return fleet('union', ...hulls); };
const crown = function (...hulls: Warship[]) { return fleet('crown', ...hulls); };
const choir = function (...hulls: Warship[]) { return fleet('choir', ...hulls); };

export const chapters: readonly Mission[] = [
	{
		title: 'The missing hour', sector: 'Ilex Strait', goal: 'clear',
		brief: 'Every clock on Ilex just jumped forward an hour. Twelve thousand dockworkers vanished. Captain Mara Vale, your patrol is the only Union force between a Crown salvage party and the last flight recorder.',
		objective: 'Repel both groups of salvagers.',
		fleet: union(cruiser, frigate), waves: [crown(frigate), crown(cruiser, frigate)],
		radio: 'Petrel  /  Another pair just broke cover. We have the recorder, Captain.',
		report: 'The log holds an hour of breathing. At the end, a child asks if the lights are back. Her mother answers with your voice. You have never been to Ilex.',
	},
	{
		title: 'A debt of air', sector: 'Cinnabar Cut', goal: 'escort', protectedName: 'Lantern',
		brief: 'The recorder belongs to Lantern, a hospital ship carrying empty beds and twelve thousand fresh admissions. The Crown wants the ship impounded before it reaches the listening post.',
		objective: 'Keep Lantern alive. Guard its route to the post.',
		fleet: union(cruiser, frigate, frigate), waves: [crown(frigate, cruiser), crown(cruiser)],
		radio: 'Lantern  /  A cruiser is crossing our bow. Please clear a lane.',
		report: 'The post finds every missing heartbeat inside the Meridian, the transit network that ties our worlds together. A Crown officer opens a private channel. “You stole our hour first.”',
	},
	{
		title: 'Letters of marque', sector: 'Viridian Shelf', goal: 'hunt', protectedName: 'The Bailiff',
		brief: 'Three days earlier. Commodore Senn of the Brass Crown has been ordered to stop a Union battleship from collecting another hour of time from his home. Take Senn’s chair and cut through the screen.',
		objective: 'Sink The Bailiff before the extraction completes.',
		fleet: crown(cruiser, destroyer, frigate), waves: [union(heavy, cruiser, frigate, corvette)],
		radio: 'Senn  /  Stay on The Bailiff. Let the escorts pass.',
		report: 'The Bailiff was flying under sealed orders from Admiral Orra. Aboard its wreck, Senn finds a chart of twenty future collections. Ilex is the first. His daughter lives at the last.',
	},
	{
		title: 'Borrowed light', sector: 'The Violet Twins', goal: 'defend', protectedName: 'Witness',
		brief: 'Today. Senn brings the chart to Witness, a Crown signal tower. The Choir of Glass has followed his wake. Keep the tower broadcasting long enough for Vale to read the names.',
		objective: 'Hold Witness through three attacks.',
		fleet: crown(heavy, cruiser, frigate), waves: [choir(cruiser, frigate), choir(cruiser, destroyer, cruiser), choir(heavy, frigate)],
		radio: 'Witness  /  The Choir is fading from our scopes. Hold fire until they surface.',
		report: 'Vale hears the list. So does the Choir. Their reply arrives in twelve thousand voices, singing a nursery rhyme Senn taught his daughter.',
	},
	{
		title: 'An open throat', sector: 'Orison', goal: 'siege', protectedName: 'Mint Nine',
		brief: 'From inside the Meridian, an hour lasts a lifetime. The stranded have grown ships around the words they remember. As their conductor, Low Bell, break the Crown’s collection engine and open a passage home.',
		objective: 'Break the picket, then destroy Mint Nine.',
		fleet: choir(cruiser, destroyer, frigate, corvette), waves: [crown(cruiser, frigate), crown(cruiser, frigate)],
		radio: 'Low Bell  /  The mint is exposed. Veil us and close to torpedo range.',
		report: 'Light pours through the breach. For a moment you see your mother on the bridge of Resolute. She is younger than you. Then the breach shuts, and the Union comes to seal it.',
	},
	{
		title: 'What we carried', sector: 'Frostline', goal: 'escort', protectedName: 'Lullaby',
		brief: 'Low Bell has woven a beacon from the memories of the lost. Bring it into real space. Orra’s hunters have orders to destroy anything that speaks with a human voice. Beware of using Veil. It may draw fire onto Lullaby.',
		objective: 'Guard Lullaby. Disable the pursuers’ weapons.',
		fleet: choir(heavy, cruiser, frigate, frigate), waves: [union(corvette, cruiser, destroyer, cruiser), union(heavy, cruiser, frigate)],
		radio: 'Lullaby  /  The beacon is singing. A ship called Resolute is answering us.',
		report: 'Vale accepts a memory of a daughter she has yet to raise. She cuts her engines and invites the Choir aboard. Orra declares the entire patrol lost in action.',
	},
	{
		title: 'Our own guns', sector: 'Ember Sound', goal: 'clear',
		brief: 'Orra is banking stolen hours to reverse the explosion that killed his crew at Ember Sound. Every new attempt erases another port. Vale and Senn must break his blockade together.',
		objective: 'Destroy both lines of Orra’s blockade.',
		fleet: union(heavy, cruiser, frigate), allies: crown(cruiser, frigate),
		waves: [union(heavy, cruiser, frigate), union(heavy, cruiser, cruiser, frigate)],
		radio: 'Senn  /  I have his second line. Come around on their damaged side.',
		report: 'The wreckage at Ember Sound is fresh. Orra has tried this battle eight hundred times. On the last recording, his crew beg him to let them go.',
	},
	{
		title: 'Black noon', sector: 'Nadir', goal: 'defend', protectedName: 'Home Light',
		brief: 'Low Bell needs one final broadcast to lead the lost out. Senn must hold the transmitter against Crown loyalists, Union guns and a splinter choir afraid to give up the only home it knows.',
		objective: 'Guard Home Light through three assaults.',
		fleet: crown(heavy, cruiser, destroyer, corvette), waves: [crown(cruiser, cruiser, frigate), union(heavy, cruiser, frigate), choir(heavy, cruiser, cruiser)],
		radio: 'Senn  /  Home Light is transmitting. Keep them away from that tower.',
		report: 'Twelve thousand beds aboard Lantern fill at once. A girl with Senn’s eyes takes the last one. The Meridian begins to fold, pulling the hospital ship toward its heart.',
	},
	{
		title: 'Meridian Fall', sector: 'Ilex Prime', goal: 'siege', protectedName: 'The Pendulum',
		brief: 'One clock remains. Orra has bolted his flagship to its face. Lead the Union and Choir through his last defense. Break the clock and the gates will close forever. Leave it running and Ilex will start again.',
		objective: 'Break the guard and destroy The Pendulum.',
		fleet: union(heavy, cruiser, destroyer, corvette), allies: choir(cruiser, frigate),
		waves: [union(heavy, cruiser, cruiser, frigate), crown(heavy, cruiser, frigate), union(heavy, cruiser, frigate)],
		radio: 'Low Bell  /  We have one hour left together, Mother. Let’s spend it well.',
		report: 'Every clock on Ilex ticks forward one second. Then another. Aboard Lantern, Vale holds her grown daughter for the first time. The fleets turn for home under ordinary power. It will take years. For once, they have them.',
	},
];

export const modes = ['Duel', 'Squadron', 'Armada', 'Survival'] as const;
export const hulls: readonly Warship[] = [cruiser, frigate, corvette, destroyer, heavy];
export const cost = { corvette: 2, destroyer: 3, frigate: 2, cruiser: 3, dreadnought: 5 };
export const tonnage = function (ships: readonly Warship[]) {
	return ships.reduce((sum, hull) => sum + cost[hull], 0);
};
export interface Skirmish {
	mode: typeof modes[number];
	ship: Warship;
	rival: Warship;
	faction: Faction;
	enemy: Faction;
	sector: number;
}

export const skirmish = function ({ mode, ship, rival, faction, enemy, sector }: Skirmish): Mission {
	const duel = mode === 'Duel';
	const armada = mode === 'Armada';
	const endless = mode === 'Survival';
	const wing: Warship[] = duel ? [] : [armada ? heavy : destroyer, frigate, corvette];
	const formation = fleet(enemy, rival, ...wing);
	const base = {
		sector: chapters[sector]?.sector ?? 'Ilex', title: mode, brief: '', report: '', radio: '',
		fleet: fleet(faction, ship, ...wing),
	};
	if (endless) return { ...base, goal: 'survival', objective: 'Survive as many waves as possible.', waves: [fleet(enemy, rival, frigate)] };
	const reinforcements = fleet(faction, cruiser, destroyer, frigate, corvette);
	return {
		...base, goal: 'clear', objective: 'Eliminate the opposing fleet.',
		waves: [armada ? fleet(enemy, ...formation.hulls, ...reinforcements.hulls) : formation],
		...(armada ? { allies: reinforcements } : {}),
	};
};

export interface Sortie {
	battle: Battle;
	mission: Mission;
	wave: number;
	asset?: Vessel;
	mark?: Vessel;
	message: string;
	expires: number;
	ended: number | null;
	outcome: 'victory' | 'defeat' | null;
}

const add = function (b: Battle, name: string, faction: Faction, hull: Hull, side: Side, x: number, y: number, z: number) {
	const ship = createVessel(b.ships.reduce((next, ship) => Math.max(next, ship.id + 1), 0), { name, faction, hull, side, yaw: side === 'enemy' ? Math.PI : 0, position: new Vector3(x, y, z) });
	b.ships.push(ship);
	return ship;
};

const deploy = function (sortie: Sortie) {
	const { battle: b, mission: m, wave } = sortie;
	let group = m.waves[wave];
	if (m.goal === 'survival' && wave > 0) {
		const first = m.waves[0];
		if (first) group = fleet(first.faction, first.hulls[0] ?? cruiser, ...Array.from({ length: Math.min(7, 1 + wave) }, function (_, i) {
			if (i < wave / 2) return i % 2 ? destroyer : cruiser;
			return i % 2 ? corvette : frigate;
		}));
	}
	if (!group) return;
	const leader = b.ships.find(s => s.id === b.player);
	const anchor = (sortie.asset ?? leader)?.position ?? new Vector3();
	const angle = wave === 0 || m.goal === 'escort' ? 0 : wave % 2 ? 1.12 : -1.35;
	const position = new Vector3(Math.sin(angle), 0, -Math.cos(angle)).multiplyScalar(wave === 0 ? 109 : 123).add(anchor);
	const offset = b.ships.filter(s => s.side === 'enemy').length;
	for (const [i, hull] of group.hulls.entries()) {
		const slot = i % 2 === 0 ? i / 2 : -(i + 1) / 2;
		const marked = m.goal === 'hunt' && i === 0;
		// The Bailiff is behind its screen. The captain must designate it to bypass the escorts.
		const depth = marked ? 25 : Math.abs(slot) * 9;
		const ship = add(b, marked ? m.protectedName ?? 'Flagship' : names(group.faction, i + offset + 4), group.faction, hull, 'enemy',
			position.x + slot * 20, position.y + Math.sin(i * 4 + wave) * 13, position.z - depth);
		ship.yaw -= angle;
		if (marked) sortie.mark = ship;
	}
	if (m.goal === 'siege' && wave === m.waves.length - 1) {
		sortie.mark = add(b, m.protectedName ?? 'Fortress', group.faction, 'station', 'enemy', position.x, position.y + 10, position.z - 35);
	}
	if (wave > 0 || m.goal === 'hunt') {
		sortie.message = m.goal === 'survival' ? 'Reinforcements inbound  /  Field repairs complete' :
			sortie.mark && m.goal === 'siege' && wave > 1 ? 'Priority target  /  ' + sortie.mark.name : m.radio;
		sortie.expires = b.time + 5;
	}
};

export const launch = function (m: Mission, difficulty: number): Sortie {
	const b: Battle = { ships: [], torpedoes: [], events: [], player: 0, order: 'focus', system: 'hull', auto: true, time: 0, difficulty };
	const sortie: Sortie = { mission: m, battle: b, wave: 0, message: '', expires: 0, outcome: null, ended: null };
	for (const [i, hull] of m.fleet.hulls.entries()) {
		add(b, names(m.fleet.faction, i), m.fleet.faction, hull, 'fleet', [0, -18, 18, 0][i] ?? 0, [0, 4, -3, 8][i] ?? 0, i === 0 ? 0 : 12);
	}
	if (m.allies) for (const [i, hull] of m.allies.hulls.entries()) add(b, names(m.allies.faction, i + 4), m.allies.faction, hull, 'ally', i % 2 === 0 ? -32 : 32, i * 4, i * 9);
	if (m.goal === 'escort' || m.goal === 'defend') {
		const escort = m.goal === 'escort';
		sortie.asset = add(b, m.protectedName ?? 'Beacon', m.fleet.faction, escort ? 'transport' : 'station', 'ally', 0, -5, 24);
		if (escort) sortie.asset.destination = new Vector3(0, -5, -285);
	}
	deploy(sortie);
	return sortie;
};

export const deadline = 65;
export const escortWave = 23;
export const survivors = function (s: Sortie) {
	return s.battle.ships.filter(ship => ship.side === 'fleet' && ship.hp > 0);
};

export const advance = function (s: Sortie) {
	const { battle: b, mission: m, asset, mark } = s;
	if (s.outcome) return;
	const escorts = survivors(s);
	const fail = escorts.length === 0 || (asset && asset.hp <= 0) || (m.goal === 'hunt' && b.time >= deadline);
	const clear = !b.ships.some(ship => ship.side === 'enemy' && ship.hp > 0);
	const arrived = asset?.destination && asset.position.distanceTo(asset.destination) < 6;
	const complete = m.goal === 'escort' ? arrived : mark ? mark.hp <= 0 : clear && s.wave + 1 >= m.waves.length && m.goal !== 'survival';
	if (fail || complete) {
		s.outcome = fail ? 'defeat' : 'victory';
		s.ended = b.time;
		return;
	}
	if ((clear && (s.wave + 1 < m.waves.length || m.goal === 'survival')) || (m.goal === 'escort' && s.wave === 0 && b.time > escortWave)) {
		s.wave++;
		if (m.goal === 'survival') {
			for (const ship of escorts) ship.hp = Math.min(ship.maxHp, ship.hp + ship.maxHp * .28);
			b.torpedoes = [];
			b.ships = escorts;
		}
		deploy(s);
	}
};
