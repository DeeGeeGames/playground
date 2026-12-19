import type { Coat } from './animals';
import { sites, type Point } from './world';

export const lands = { forest: 'Hearthwood', mountain: 'The White Teeth', beach: 'Amber Coast' };
export const ranks = ['Last Born', 'Runner', 'Pathfinder', 'Hunter', 'Waykeeper', 'First Fang', 'Den Guard', 'Hunt Leader', 'Heir', 'Alpha'];
export const modes = ['Story', 'Wild', 'Dire'];
export const abilities = [
	{ level: 1, title: 'Fang chain', help: 'Hold Bite for a three-hit chain. The last bite sweeps through nearby foes.' },
	{ level: 2, title: 'Pounce', help: 'Leap up to 8 m and stagger your quarry. Costs 24 breath.' },
	{ level: 3, title: 'Rally howl', help: 'Stun nearby wolves and regain life. Recovers in 18 seconds.' },
	{ level: 5, title: 'Riposte', help: 'Evade a strike at the last moment. Your next hit deals double damage.' },
	{ level: 7, title: 'Blood warmth', help: 'Bring down any rival to recover 8 life.' },
	{ level: 10, title: 'Avalanche', help: 'Pounce strikes every enemy within 4 m of landing.' },
	{ level: 13, title: 'Long song', help: 'Howl recovers twice as fast.' },
];
export const traits = [
	{ key: 'fang', name: 'Fangs', text: '+4 bite damage' },
	{ key: 'heart', name: 'Heart', text: '+18 maximum life' },
	{ key: 'wind', name: 'Lungs', text: '+14 breath · faster recovery' },
] as const;
export const colors = [
	['Storm', '#67738a'], ['Ivory', '#f8ead6'], ['Coal', '#342f38'], ['Russet', '#b7552b'],
	['Birch', '#bab6aa'], ['Gold', '#da9c53'], ['Bark', '#714634'], ['Midnight', '#263653'],
] as const;
export const irises = [['Amber', '#ffb432'], ['Glacier', '#7affff'], ['Moss', '#a8ff6d'], ['Cinder', '#ff6843'], ['Lilac', '#ce94ff']] as const;
export const options = {
	fur: colors.map(c => c[0]), chest: colors.map(c => c[0]), eyes: irises.map(c => c[0]),
	pattern: ['Solid', 'Saddle', 'Frost mask', 'Stripes'], scar: ['None', 'Brow', 'Claw marks', 'Split muzzle'],
	fluff: ['Sleek', 'Winter', 'Shaggy', 'Mantle'],
};
export const details = [
	['fur', 'Coat'], ['chest', 'Underfur'], ['eyes', 'Eyes'], ['pattern', 'Markings'], ['scar', 'Scars'], ['fluff', 'Ruff'],
] as const;
export const firstWolf = { name: 'Ash', fur: 0, chest: 1, eyes: 0, pattern: 1, scar: 2, fluff: 2 };
export type Identity = typeof firstWolf;
export const coat = function(w: Identity): Coat {
	return {
		fur: colors[w.fur]?.[1] ?? colors[0][1], chest: colors[w.chest]?.[1] ?? colors[1][1],
		eyes: irises[w.eyes]?.[1] ?? irises[0][1], pattern: w.pattern, scar: w.scar, fluff: w.fluff,
	};
};

export type Strike = 'snap' | 'rush' | 'quake' | 'flurry' | 'frost';
type Pack = Point & {
	name: string; alpha: string; clan: string; guards: number; moves: Strike[]; tactic: string; tale: string; color: string;
};
const stories: Omit<Pack, 'x' | 'z'>[] = [
	{
		name: 'First Pine', alpha: 'Briar', clan: 'Redbark', guards: 0, color: '#a0492d', moves: ['snap', 'snap', 'rush'],
		tactic: 'Sidestep the line of his rush. Bite while he turns.',
		tale: 'Briar buried three hares under the oldest pine. One for himself and two for the sister he lost. We take only one. We leave the others for her scent to find.',
	}, {
		name: 'Crow Hollow', alpha: 'Moth', clan: 'Corvid', guards: 1, color: '#33344a', moves: ['rush', 'snap', 'rush'],
		tactic: 'Moth charges from afar. Let her run past, then close the gap.',
		tale: 'Moth taught the crows to lead her to a kill. They follow us home in a dark procession. Rowan knows what to give them. A little fat buys a thousand eyes.',
	}, {
		name: 'Elk Run', alpha: 'Thorn', clan: 'Antler', guards: 2, color: '#96643b', moves: ['quake', 'snap', 'flurry'],
		tactic: 'Leave the expanding circle before Thorn lands. His flurry bites twice.',
		tale: 'There is a path worn smooth by hooves behind Thorn’s wall of brambles. The herd has been here all along. Tonight even the oldest mouth gets marrow.',
	}, {
		name: 'Salt Gate', alpha: 'Skiff', clan: 'Foam', guards: 2, color: '#e5ac6f', moves: ['flurry', 'rush', 'flurry'],
		tactic: 'Skiff snaps twice in quick succession. Evade across his shoulder.',
		tale: 'Salt in the fur. Salt in the throat. But Skiff knew a trick. Dig beneath the reeds where the sand is cold, and you can taste the mountains.',
	}, {
		name: 'Whale Strand', alpha: 'Keel', clan: 'Leviathan', guards: 3, color: '#456282', moves: ['quake', 'rush', 'quake'],
		tactic: 'Keel leaps even at a distance. Run clear of the landing ring.',
		tale: 'All summer Keel guarded the white ribs. Now pups chase gulls between them. The tide brings silver fish into the shallows and forgets to take them back.',
	}, {
		name: 'Sunken Bluff', alpha: 'Ember', clan: 'Low Sun', guards: 4, color: '#cc5029', moves: ['rush', 'flurry', 'quake', 'rush'],
		tactic: 'Ember closes distances fast. Save breath for the second attack.',
		tale: 'A strip of our mother’s red hide hangs on a thorn. She crossed this shore after the slide. Rowan presses her nose to it until the sun goes down.',
	}, {
		name: 'Rime Pass', alpha: 'Veil', clan: 'Hoarfrost', guards: 4, color: '#c2dde2', moves: ['frost', 'snap', 'quake'],
		tactic: 'A blue ring chills your lungs. Dodge through the pulse to keep your breath.',
		tale: 'Veil’s trail leads into the heart of the slide. Beneath the ice we hear running water. The river has not died. It is looking for a way out.',
	}, {
		name: 'Broken Horn', alpha: 'Shale', clan: 'Basalt', guards: 5, color: '#45415a', moves: ['flurry', 'rush', 'frost', 'flurry'],
		tactic: 'Shale chains fast bites with frost. Howl to interrupt his windup.',
		tale: 'The high herd remembers this pass. A single cow steps over Shale’s border, and a hundred follow. The sound of their feet rolls down the valley like thunder.',
	}, {
		name: 'Winterjaw', alpha: 'Cairn', clan: 'Pale Crown', guards: 6, color: '#f5ebd8', moves: ['frost', 'flurry', 'quake', 'rush'],
		tactic: 'Cairn uses every strike and quickens at half life. Punish missed leaps.',
		tale: 'Above the last spring we find her bones. Our mother clawed through stone to free a trickle of water. We put our paws in the grooves she left and finish the work.',
	},
];
export const packs: Pack[] = stories.map(function(story, index) {
	const site = sites[index];
	if (!site) throw new Error('Missing territory');
	return { ...site, ...story };
});
export const echoes = [
	{ x: -59, z: 12, name: 'A bed of moss', story: 'Rowan lifted us by the scruff, one by one, before the rain took our first den. I learned early that home could move.' },
	{ x: 68, z: -48, name: 'Pip’s lesson', story: 'My little brother could hear a vole beneath two feet of snow. “Listen with your paws,” he said. I thought he was joking.' },
	{ x: 151, z: 146, name: 'Whalebone', story: 'I thought the great ribs were the fingers of a sleeping giant. Mother let me believe it until the year I grew taller than her.' },
	{ x: -55, z: 142, name: 'Salt flowers', story: 'Rowan ran to meet the swell and fled from every wave. I had forgotten how young she was before she had to lead us.' },
	{ x: -67, z: -154, name: 'After the roar', story: 'The mountain fell in the night. By morning the river was a string of silver beads, and the birds were already leaving.' },
	{ x: 59, z: -103, name: 'The last trail', story: 'Mother took the ridge alone. At every bend she looked back until we answered. That is how a wolf says goodbye.' },
];
export const chapters = [
	['The lean moon', 'A mountainside fell into the river. The elk turned east. Nine packs closed the old trails, and the Hollow pack began to starve.'],
	['The smallest share', 'Pip won’t wake for his share. Rowan lays the last strip of meat before you. “You eat last by custom, little one. Today you run first.”'],
	['A path through winter', 'Hunt for the den. Drink from the springs. Break the rival packs by killing their alphas. Share meat, drink from a coastal spring and howl over mountain water. Then come home.'],
];

export const vows = [
	{ goal: 'Share a kill with the den', name: 'Pip finds his feet', story: 'The first mouthful takes Pip all morning. By evening he is pulling at Rowan’s tail. At the first sound of your paws, he runs to meet you.' },
	{ goal: 'Drink at a coastal spring', name: 'Fresh beneath the salt', story: 'You drink. Fern watches, then digs until the little spring runs clear. The pack can follow the herds to the coast again. Their water keeps your throat cool.' },
	{ goal: 'Howl at a mountain spring', name: 'A crack in the ice', story: 'Your call resonates in the hollow beneath the ice. A seam opens. All the way down to the den, there is the sound of running water. Rowan answers from the valley.' },
];
