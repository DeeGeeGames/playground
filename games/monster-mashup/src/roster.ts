export interface Monster {
	readonly name: string;
	readonly title: string;
	readonly color: string;
	readonly hp: number;
	readonly speed: number;
	readonly force: number;
	readonly trait: string;
	readonly special: string;
	readonly skill: string;
	readonly ultimate: string;
	readonly story: string;
	readonly ending: string;
}

export const roster = [
	{
		name: 'Rexvolt', title: 'The living grid', color: '#37e2ff', hp: 228, speed: 8, force: 1,
		trait: 'Earns 20% more charge from strikes.',
		special: 'Arc flash', skill: 'Fire a fast lightning bolt at any altitude.', ultimate: 'Thunderhead',
		story: 'The tug crews found a hatchling asleep around a live cable. Now the city lights flicker every time Rexvolt sneezes.',
		ending: 'Rexvolt sinks his teeth into the main cable and lights every window on the coast. The tugs sound their horns in reply.',
	}, {
		name: 'Clobster', title: 'The dock breaker', color: '#ff5847', hp: 256, speed: 6.9, force: 1.05,
		trait: 'Pincers grab from an extra step away.',
		special: 'Vice grip', skill: 'Snatch a nearby rival through guard and launch them.', ultimate: 'Red tide',
		story: 'The harbor master once hired Clobster to shift a stranded ship. It took three weeks to get the two halves back together.',
		ending: 'Clobster holds the broken cables together until the last welder gets home. For once, the harbor owes him a ship.',
	}, {
		name: 'Vesper', title: 'The night siren', color: '#ff72e1', hp: 216, speed: 9.5, force: .94,
		trait: 'Flight uses half the normal stamina.',
		special: 'Echo fang', skill: 'Send a sonic pulse that steals health on impact.', ultimate: 'Midnight choir',
		story: 'Vesper can hear a coin drop through six miles of fog. Every night she sings the fishing fleet through the reef.',
		ending: 'In the sudden silence she hears a faint answer from beyond the reef. A long-lost pod follows her song home.',
	}, {
		name: 'Kilnjaw', title: 'The furnace', color: '#ff7433', hp: 238, speed: 7.3, force: 1.04,
		trait: 'Deals double chip damage to guards.',
		special: 'Slag shot', skill: 'Spit a heavy fireball that crushes guard.', ultimate: 'Caldera',
		story: 'Molten glass runs down this old crocodile’s back. Divers follow his trail to find new islands rising from the sea.',
		ending: 'Kilnjaw banks the excess heat in a new island. By sunrise a green shoot has already split the black glass.',
	}, {
		name: 'Mantis', title: 'The green flash', color: '#a6ff3b', hp: 220, speed: 9.4, force: 1.01,
		trait: 'Dash costs only 12 stamina instead of 22.',
		special: 'Scissor step', skill: 'Lunge through a gap and slice with both claws.', ultimate: 'Crosscut',
		story: 'Racing trains was too easy. Now Mantis sprints along the wire ahead of the signal that opens each crossing.',
		ending: 'Mantis outruns the returning current and cuts the last shorted wire. The first train in days rolls out on time.',
	}, {
		name: 'Rimehorn', title: 'The polar freight', color: '#a1edff', hp: 264, speed: 6.5, force: 1.09,
		trait: 'Guard loses 30% less stamina on impact.',
		special: 'Icebreaker', skill: 'Charge horn first. Shatters a block on contact.', ultimate: 'Whiteout',
		story: 'Every winter Rimehorn carves a road through the ice for the supply boats. Last year she kept going to the equator.',
		ending: 'Rimehorn kicks the drifting ice away from the turbines. A channel opens all the way to the northern lights.',
	}, {
		name: 'Solara', title: 'The solar kite', color: '#ffd239', hp: 210, speed: 9, force: .96,
		trait: 'Aerial strikes deal 18% more damage.',
		special: 'Daybreak', skill: 'Fan three fire feathers across the arena.', ultimate: 'Second sun',
		story: 'Solara nests inside a mirror array above the bay. On winter mornings she spreads her wings and gives the coast an extra hour of sun.',
		ending: 'Solara turns every mirror out to sea. The dawn splits into nine bright ribbons, one for each relay.',
	}, {
		name: 'Abyss', title: 'The deep caller', color: '#c68bff', hp: 225, speed: 7.7, force: 1,
		trait: 'Recovers 5 health on a successful throw.',
		special: 'Undertow', skill: 'Reel a distant rival in with a gravity orb.', ultimate: 'Black current',
		story: 'Abyss taps messages on the undersea cable. The operators used to think it was static until a storm warning came through.',
		ending: 'Abyss taps out a single word on the restored cable. From the trench, a thousand suckers tap back “home”.',
	}, {
		name: 'Bramble', title: 'The wild crown', color: '#71f28f', hp: 254, speed: 7, force: 1.06,
		trait: 'Regains 4 health after a perfect guard.',
		special: 'Root quake', skill: 'Strike a wide circle and send nearby rivals skyward.', ultimate: 'Old growth',
		story: 'An entire orchard grows between Bramble’s antlers. The birds that tend it scout for landslides and trouble.',
		ending: 'Bramble plants a cutting at every relay. Within a season the wires bloom and a new migration route crosses the sky.',
	}, {
		name: 'Monarch', title: 'The sky warden', color: '#ffdf67', hp: 232, speed: 7.9, force: 1,
		trait: 'A perfect guard grants 10 extra charge.',
		special: 'Crown spear', skill: 'Rush forward and spike a rival into the ground.', ultimate: 'Royal decree',
		story: 'Monarch guards the sky engine above the oldest ruins. For a hundred years the beat of those wings has held the islands aloft.',
		ending: 'The engine finds its own rhythm. For the first time in a century Monarch folds his wings and sleeps above the clouds.',
	},
] as const satisfies readonly Monster[];

export const monster = function(id: number): Monster {
	return roster[id] ?? roster[0];
};

export const stages = ['Breakwater', 'Cinder Bay', 'Frostline', 'Neon Quay', 'Skyreach'] as const;
export const levels = ['Rookie', 'Contender', 'Titan'] as const;
export const skins = ['Original', 'Aftershock', 'Gilded'] as const;
export const genes = [
	['Capacitor', 'Start each bout with 25 charge.'],
	['Tailwind', 'Move 12% faster on land and in the sky.'],
	['Granite hide', 'Gain 20 maximum health.'],
	['Wild spark', 'Earn 25% more charge by landing blows.'],
	['Spring heel', 'Kicks and stomps deal 20% more damage.'],
	['Deep lungs', 'Stamina recovers 40% faster on the ground.'],
	['Iron fist', 'Both arm strikes deal 20% more damage.'],
	['Slipstream', 'Flight costs 35% less stamina.'],
	['Blood rush', 'Deal 18% more damage below half health.'],
	['Live wire', 'Signature moves cost 18 charge instead of 25.'],
	['Reversal', 'Perfect guards restore 9 health.'],
	['Heavy weather', 'Deal 15% more damage while airborne.'],
] as const;

// Circuit stars unlock exhibition rules. Daily Clash previews all of them.
export const rules = [
	{ name: 'Classic', stars: 0, description: 'Standard health and charge.' },
	{ name: 'Blitz', stars: 0, description: 'Both monsters have half their usual health.' },
	{ name: 'Dynamo', stars: 1, description: 'Strikes and perfect guards build double charge.' },
	{ name: 'Jetstream', stars: 3, description: 'Flight costs no stamina. Aerial hits deal 25% extra damage.' },
	{ name: 'Leech', stars: 6, description: 'Recover a quarter of the damage you deal on clean hits.' },
	{ name: 'Meltdown', stars: 9, description: 'Start fully charged. Below half health, deal 50% extra damage.' },
] as const;
export type Rule = typeof rules[number]['name'];
