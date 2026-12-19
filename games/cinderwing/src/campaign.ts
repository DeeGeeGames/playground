export const names = ['Kit', 'Otis', 'Pip', 'Warden'] as const;
export type Line = readonly [speaker: number, words: string];
export interface Mission {
	name: string;
	time: string;
	boss: string;
	opening: readonly Line[];
	radio: readonly Line[];
	close: Line;
	crew: readonly string[];
	// Each formation occupies a five-second phrase. SOS entries are numbered by appearance.
	waves: readonly Formation[];
}

export type Formation = 'train' | 'twins' | 'dive' | 'flock' | 'gate' | 'pincer' | 'rain'
	| 'rescue' | 'fort' | 'weave' | 'ace' | 'curtain' | 'sweep' | 'battery' | 'cross' | 'swarm';

export const missions: readonly Mission[] = [
	{
		name: 'Bell Harbor', time: '12:08', boss: 'Breakwater',
		opening: [
			[1, 'Kit, the light on Lantern Rock just went out. Our ferries are flying blind and there’s a storm moving in.'],
			[0, 'Pip’s up there fixing the lamp. I’ll get my sister on the radio.'],
			[1, 'Better take the red plane. The lighthouse sent its defense fleet after the rescue crews.'],
		],
		radio: [[1, 'Pink shots! Hold your field just before they hit.'], [1, 'Fly into that parachute. I’ll winch them aboard.'], [0, 'Pip? If you can hear me, flash the light twice.']],
		close: [0, 'Nothing from the tower. But there’s a little tapping sound on the weather channel.'],
		crew: ['Bo · Harbormaster', 'Wes · Tug pilot', 'Ana · Lighthouse cook'],
		waves: ['train', 'fort', 'rescue', 'twins', 'flock', 'train', 'pincer', 'rescue', 'weave', 'fort', 'twins', 'dive', 'rescue', 'flock', 'pincer'],
	},
	{
		name: 'Ochre Pass', time: '15:37', boss: 'Red Wyrm',
		opening: [
			[1, 'Two taps, then three. Could be an old relay knocking in the wind.'],
			[0, 'It’s Pip. That’s how we used to ask “still awake?” through the bedroom wall.'],
			[1, 'Then knock back. I can patch you through the canyon repeaters. Watch the mines.'],
		],
		radio: [[1, 'Shoot the mines to break them open.'], [0, 'Two short. Three long. Come on, Pip.'], [2, '… Kit? Kill the … repeat … kill …']],
		close: [2, 'Kill the engines! Warden’s picking up your heat. It thinks every engine is a fire.'],
		crew: ['Tal · Cliff medic', 'Miki · Cartographer', 'Jem · Cable rigger'],
		waves: ['dive', 'gate', 'twins', 'rescue', 'rain', 'weave', 'ace', 'gate', 'rescue', 'pincer', 'dive', 'rain', 'flock', 'rescue', 'gate', 'swarm'],
	},
	{
		name: 'Glassworks', time: '18:42', boss: 'Furnace',
		opening: [
			[2, 'Lightning fried Warden’s eyes. It sees a forest fire where the ferry lanes should be. It’s trying to put us out.'],
			[0, 'We can’t cut power. Those ferries carry half the coast.'],
			[2, 'Get me a replacement lens. Follow the red beams to the glassworks. Then get out of their way!'],
		],
		radio: [[1, 'Red lines mark lasers. Dodge them even with the field up.'], [2, 'The furnace made our first lens. Mum blew the glass.'], [0, 'I can see the spare. Still in its crate.']],
		close: [0, 'One lens, slightly warm. I’ve strapped it into your seat.'],
		crew: ['Lou · Glassblower', 'Esme · Crane driver', 'Niko · Union rep'],
		waves: ['battery', 'flock', 'sweep', 'rescue', 'gate', 'battery', 'pincer', 'cross', 'rescue', 'fort', 'rain', 'curtain', 'ace', 'rescue', 'sweep', 'cross', 'swarm'],
	},
	{
		name: 'Northstar', time: '22:16', boss: 'White Kite',
		opening: [
			[1, 'I’ve sent the ferries north to buy you some time. The school boat’s asking if you can see the lights.'],
			[0, 'Tell them I’m flying right through the green bit.'],
			[1, 'They’re listening, Kit. They’ve been listening since the harbor.'],
		],
		radio: [[0, 'Evening, class. Tonight we’re learning to fly upside down.'], [1, 'Keep it level, please. You’ve got glass on board.'], [2, 'Kit, I’m losing the roof. How far out are you?']],
		close: [1, 'The children have a question. Can you please hurry?'],
		crew: ['Ida · School captain', 'Poe · Mail runner', 'Sol · Weatherman'],
		waves: ['weave', 'ace', 'pincer', 'rescue', 'cross', 'swarm', 'rain', 'dive', 'gate', 'rescue', 'curtain', 'twins', 'weave', 'battery', 'rescue', 'sweep', 'ace', 'pincer'],
	},
	{
		name: 'The Wall', time: '02:51', boss: 'Maw',
		opening: [
			[3, 'FIRE FRONT APPROACHING LANTERN ROCK. SEALING LAMP ROOM.'],
			[2, 'It’s locked me in, Kit. I can get the lens through the hatch, but I can’t turn the lamp by hand.'],
			[0, 'Good thing I’ve got an engine. Get me a tow rope.'],
		],
		radio: [[1, 'Lightning! Move off the vertical lines.'], [2, 'Do you remember our first kite?'], [0, 'I remember the rope burns. Tie a better knot this time.']],
		close: [2, 'Look east. See the little light? That’s me, with a match.'],
		crew: ['Cal · Storm chaser', 'Min · Deck chief', 'Ruth · Radio operator'],
		waves: ['rain', 'flock', 'curtain', 'rescue', 'fort', 'swarm', 'cross', 'gate', 'weave', 'rescue', 'ace', 'rain', 'pincer', 'sweep', 'rescue', 'swarm', 'battery', 'dive', 'curtain'],
	},
	{
		name: 'Lantern Rock', time: '05:29', boss: 'Warden',
		opening: [
			[3, 'LAST FIRE DETECTED. DEPLOYING LIGHTHOUSE GUARD.'],
			[2, 'Warden’s running on the lamp’s battery. Break the guard and I can put every spark back into the light.'],
			[0, 'Otis, bring the ferries round. We’re going to give them a sunrise.'],
		],
		radio: [[1, 'Last stretch. Every boat is on your frequency.'], [2, 'I’ve got the line out. Take it on the next pass.'], [0, 'Rope secure. Better hold on to something.']],
		close: [2, 'Lens is in! Give her everything, Kit. Turn us toward home.'],
		crew: ['Ro · Lamplighter', 'Suki · Watch officer', 'Gus · Keeper emeritus'],
		waves: ['swarm', 'cross', 'gate', 'rescue', 'ace', 'rain', 'flock', 'sweep', 'pincer', 'rescue', 'battery', 'weave', 'curtain', 'dive', 'fort', 'rescue', 'cross', 'swarm', 'sweep', 'ace'],
	},
];

export const missionAt = function (index: number): Mission {
	const mission = missions[index];
	if (!mission) throw new Error('Unknown flight');
	return mission;
};

export const modes = [
	{ name: 'Story', hint: 'Extra armor, slower shots. Fly for the story.', hp: 10, speed: 0.76, score: 0.7 },
	{ name: 'Pilot', hint: 'Standard armor and enemy speed.', hp: 6, speed: 1, score: 1 },
	{ name: 'Ace', hint: 'Thin armor, fast volleys. Double points.', hp: 4, speed: 1.24, score: 2 },
] as const;
export type Mode = 0 | 1 | 2;
export const guns = [
	{ name: 'Lance', info: 'Concentrated forward fire. Line up with the target.' },
	{ name: 'Fan', info: 'Three streams. Fly close to land all three.' },
	{ name: 'Seeker', info: 'Guided rounds trade power for tracking.' },
] as const;
export type Gun = 0 | 1 | 2;
export const kits = [
	{ name: 'Bulwark', info: 'Two extra points of armor.' },
	{ name: 'Dynamo', info: 'Field recharges 60% faster.' },
	{ name: 'Wildfire', info: 'Each catch fires two missiles.' },
] as const;
export type Kit = 0 | 1 | 2;
export interface Loadout { gun: Gun; kit: Kit; mode: Mode; wing: boolean }
export const digits = function (n: number) { return String(n).padStart(2, '0'); };
export const points = function (n: number) { return n.toLocaleString('en-US'); };
