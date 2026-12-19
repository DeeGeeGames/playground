export type Attack = 'salvo' | 'rush' | 'tide' | 'lance' | 'sun';
export type Gift = 'wing' | 'fist' | 'spring' | 'ember' | 'echo' | 'still' | 'heart' | 'flare';
export const gifts: Record<Gift, [string, string]> = {
	wing: ['Wind step', 'Quick boosts cost half as much light.'],
	fist: ['Ram’s horn', 'Assault impacts deal double damage and break more armor.'],
	spring: ['Cloud well', 'Recover light four times faster in the air.'],
	ember: ['Live wire', 'Perfect dodges restore 5 life as well as light.'],
	echo: ['Aftershock', 'Your third strike restores 6 life.'],
	still: ['Clear mind', 'Overburn drains half as much life per second.'],
	heart: ['Second heart', 'Once per duel, return from a fatal blow with 25 life.'],
	flare: ['White flame', 'Deal 40% more damage to a broken guardian.'],
};
interface Chapter {
	name: string;
	title: string;
	court: string;
	story: string;
	challenge: string;
	last: string;
	tip: string;
	trial: string;
	memory: string;
	pattern: Attack[];
	fury: Attack[];
	gifts: Gift[];
}
export const chapters: readonly Chapter[] = [
	{
		name: 'Orun', title: 'The Ferryman', court: 'Steps of Dawn',
		story: 'The sun stopped rising six winters ago. This morning, my little brother drew it blue. I wrapped his red scarf twice around my neck and flew up to ask the gods why.',
		challenge: 'Asha. I ferried you both out of the flood. Don’t make me carry you back.',
		last: 'It was our fire that boiled the sea. We put the sun in chains. Take my key, little one.',
		tip: 'Sidestep the salvo. Close in after his rush and strike to crack his armor.',
		trial: 'Land three assault impacts.',
		memory: 'There were thirty seats on my ferry. On the last crossing, thirty-one children. That’s how I learned a god could swim.',
		pattern: ['salvo', 'rush', 'sun', 'salvo', 'tide', 'rush', 'sun'],
		fury: ['rush', 'tide', 'sun', 'salvo', 'rush', 'sun'],
		gifts: ['wing', 'fist'],
	},
	{
		name: 'Veya', title: 'Keeper of Rain', court: 'Storm Choir',
		story: 'We grew up on the roofs of the drowned city. When it rained we could hear a choir through the tiles. Up here I hear each voice counting names.',
		challenge: 'Every drop is a name, Asha. Count them before you ask for summer.',
		last: 'I hear a new voice down there. A boy singing about a blue sun. Is that yours?',
		tip: 'Jump the rising tide. Hold to climb over the next wave, then land to recover light.',
		trial: 'Spend twelve seconds airborne.',
		memory: 'We ran out of paper after the first winter. So we gave every name a note, and every family a tune.',
		pattern: ['tide', 'salvo', 'tide', 'sun', 'lance', 'rush', 'sun'],
		fury: ['tide', 'tide', 'salvo', 'sun', 'lance', 'tide', 'sun'],
		gifts: ['spring', 'ember'],
	},
	{
		name: 'Sether', title: 'Hound of Dusk', court: 'Amber Causeway',
		story: 'At dusk the old hunting hound finds me. Between his teeth hangs a brass whistle just like the one my mother took with her when she climbed these steps.',
		challenge: 'She asked me to keep you safe. She knew how far you’d go.',
		last: 'The whistle calls the one who wears the crown. Try it when you reach the top.',
		tip: 'His rushes come in pairs. Boost across his path just before contact to steal light.',
		trial: 'Evade two attacks with perfect dodges.',
		memory: 'Six years I carried that whistle. Every morning at breakfast a little boy would come out on the roof and bring me a bone.',
		pattern: ['rush', 'rush', 'salvo', 'sun', 'rush', 'lance', 'sun'],
		fury: ['rush', 'rush', 'rush', 'sun', 'lance', 'rush', 'sun'],
		gifts: ['echo', 'still'],
	},
	{
		name: 'Nim', title: 'The Astronomer', court: 'Sea of Night',
		story: 'Nim has built a sky of glass. In every little world a lone keeper feeds the sun with their own life. In every world the light eventually goes out.',
		challenge: 'Your mother has given us six years. How many do you think you have in you?',
		last: 'Your brother’s drawing. All those little blue suns. I never tried more than one.',
		tip: 'Wait for the aiming line to stop tracking you. Quick boost sideways to evade the lance.',
		trial: 'Land two three-hit finishers.',
		memory: 'When I held the drawing to the glass I saw my own mistake. I had put the keeper at the center of every sky.',
		pattern: ['lance', 'lance', 'sun', 'tide', 'salvo', 'lance', 'sun'],
		fury: ['salvo', 'lance', 'lance', 'sun', 'tide', 'lance', 'sun'],
		gifts: ['heart', 'flare'],
	},
	{
		name: 'Sola', title: 'Mother of Light', court: 'Crown of Noon',
		story: 'I blow the whistle. The dark opens like an eye. Six years of fire have eaten away her face, but I know the way she holds out her hand.',
		challenge: 'I know that scarf. I made it. Go home, Asha. Let me keep you warm a little longer.',
		last: 'My fierce girl. You’ve broken the last chain. The fire is yours to give.',
		tip: 'Guard your reserves for her second wind. Sacrifice life to reverse a losing clash.',
		trial: 'Sacrifice while losing a clash and win it.',
		memory: 'I made that scarf too long on purpose. You were always growing so fast. I wanted something of mine to fit when I came home.',
		pattern: ['tide', 'rush', 'lance', 'sun', 'salvo', 'rush', 'sun'],
		fury: ['lance', 'rush', 'sun', 'tide', 'rush', 'lance', 'sun'],
		gifts: [],
	},
];

export const chapter = function (stage: number): Chapter {
	const entry = chapters[stage];
	if (!entry) throw new RangeError('Unknown temple');
	return entry;
};
export const endings = [
	{ choice: 'Share the fire', title: 'Ten thousand dawns', story: 'I tear the scarf into threads and send a spark down each one. On every roof, a hand reaches up. Later, my brother teaches our mother how to draw a sun. He has to lend her the blue.' },
	{ choice: 'Wear the crown', title: 'A long summer', story: 'I tie the scarf around my mother’s shoulders and take her place. Each morning two small figures wave from the roof. Each morning I spend one more day of my life to wave back.' },
];
export const difficulties = ['Story', 'Valor', 'Eclipse'];
export const numerals = ['I', 'II', 'III', 'IV', 'V'];
export const timeText = function (t: number) {
	return Math.floor(t / 60) + '∶' + String(Math.floor(t % 60)).padStart(2, '0');
};
