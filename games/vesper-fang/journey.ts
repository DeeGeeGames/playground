import type { Trial } from './trials';
import type { Art, Battle, Options, Relic } from './contract';

export const regions = [
	{
		name: 'Vesper Ridge', boss: 'The Hollow Stag',
		line: 'The Empress stole the dawn. Hunt the four keepers before the moon goes dark.',
		rooms: ['Pilgrim Steps', 'Lantern Walk', 'Path of Teeth', 'Copper Pines', 'Antler Gate'],
	},
	{
		name: 'Cinderworks', boss: 'Silk Mother',
		line: 'Inside the antlers you find a bell. Its iron tongue still glows with the heat of the forge.',
		rooms: ['Ash Wharf', 'Crucible Road', 'Red Aqueduct', 'The Kilns', 'Silken Pit'],
	},
	{
		name: 'Wisteria Veil', boss: 'River of Scales',
		line: 'The spider spun her silk from human dreams. One is yours. Follow it into the woods.',
		rooms: ['Petal Bridge', 'Spirit Wells', 'Drowned Shrine', 'The Long Rain', 'Serpent Falls'],
	},
	{
		name: 'Gilded Heaven', boss: 'The Dusk Empress',
		line: 'The dragon whispers your old name. You were the fifth keeper. You once held the sun.',
		rooms: ['Sunken Sky', 'The High Bells', 'Ivory March', 'Cloud Palace', 'Throne of Dusk'],
	},
];
export const region = function(stage: number) {
	const r = regions[stage];
	if (!r) throw new Error('Unknown region');
	return r;
};
export const chamber = function(o: Options) {
	return region(o.stage).rooms[o.room];
};
export const arts: readonly Art[] = ['moon', 'gale', 'thorn'];
export const schools = {
	moon: { name: 'Crescent', icon: 'crescent', text: 'All attacks deal 12% more damage.' },
	gale: { name: 'Skyward', icon: 'sky', text: 'One extra jump and 35% more damage in the air.' },
	thorn: { name: 'Briar', icon: 'thorn', text: 'Wider parry window. Ripostes deal double damage.' },
} as const;
export const relics: readonly Relic[] = [
	'ember', 'frost', 'storm', 'leech', 'vigor', 'mirror', 'sickle', 'sky', 'echo', 'tiger', 'ghost', 'flame',
	'heart', 'fury', 'chain', 'fang', 'thorn', 'spring', 'ward', 'meteor', 'crescent', 'lotus', 'mist', 'wolf',
];
export const catalog: Record<Relic, [string, string]> = {
	ember: ['Foxfire', 'Hits ignite foes for 8 damage over one second.'],
	frost: ['Winter Glass', 'Hits slow enemies by 15% for one second.'],
	storm: ['Thunder Seal', 'Every fifth hit shocks nearby foes for 20 damage.'],
	leech: ['Red Tincture', 'Recover 1 life with every kill.'],
	vigor: ['Sunroot', 'Gain 25 life and raise your life limit by 25.'],
	mirror: ['Spirit Mirror', 'Parries send out a blade that deals 32 damage.'],
	sickle: ['Reaping Hook', 'Deal 35% more damage to foes below 35% life.'],
	sky: ['Crane Feather', 'Aerial attacks deal 25% more damage.'],
	echo: ['Wind Chime', 'Gain 40% more focus from your strikes.'],
	tiger: ['Tiger Mask', 'Heavy attacks deal 20% more damage.'],
	ghost: ['Phantom Step', 'Dashing through enemies deals 16 damage.'],
	flame: ['Solar Flare', 'Burst deals 35% more damage.'],
	heart: ['Second Dawn', 'Survive a fatal blow and restore half your life once.'],
	fury: ['Demon Mask', 'Deal 35% more damage below half life.'],
	chain: ['Binding Oath', 'Gain 0.6 seconds to continue a combo.'],
	fang: ['Ivory Fang', 'Light attacks deal 18% more damage.'],
	thorn: ['Briar Rose', 'Recover 3 life on each successful parry.'],
	spring: ['Wind Treads', 'Jump one more time before landing.'],
	ward: ['Jade Guard', 'Take 15% less damage.'],
	meteor: ['Falling Star', 'The diving slam deals 36 additional damage.'],
	crescent: ['Moon Sickle', 'Your third cut fires a blade for 24 damage.'],
	lotus: ['Sacred Lotus', 'Burst restores 10 life.'],
	mist: ['Cloud Vial', 'Dash cooldown falls by 15%.'],
	wolf: ['Pack Spirit', 'Deal 2% extra damage per combo hit, up to 30%.'],
};
export const modes = ['story', 'daily', 'rush', 'dojo'] as const;
export type Mode = typeof modes[number];
export const names = { story: 'Pilgrimage', daily: 'Daily hunt', rush: 'Boss rush', dojo: 'Dojo' };
export const blessings = ['vitality', 'will', 'medicine', 'fortune'] as const;
export const perks = {
	vitality: ['Long Life', 'Start with 8 more life.'],
	will: ['True Sight', 'Start with 15 more focus.'],
	medicine: ['Fine Tea', 'Your flask restores 6 more life.'],
	fortune: ['New Threads', 'Start with an extra reroll.'],
};
export type Blessing = typeof blessings[number];
export interface Run extends Options {
	trial?: Trial;
	daily: string;
	flask: boolean;
	medicine: number;
	rolls: number;
	refresh: number;
	kills: number;
	best: number;
	parries: number;
	elapsed: number;
	score: number;
	ash: number;
	step: 'fight' | 'reward';
}
export const modeName = function(r: Run) { return r.trial?.name ?? (r.daily ? names.daily : names[r.mode]); };
export const utc = function() { return new Date().toISOString().slice(0, 10); };
export const duration = function(seconds: number) {
	return Math.floor(seconds / 60) + '∶' + String(Math.floor(seconds % 60)).padStart(2, '0');
};
export const newRun = function(mode: Mode, art: Art, threat: number, perks: Record<Blessing, number>): Run {
	const daily = mode === 'daily' ? utc() : '';
	const rank = function(b: Blessing) { return mode === 'story' ? perks[b] : 0; };
	const hp = 120 + rank('vitality') * 8;
	return {
		mode: mode === 'daily' ? 'story' : mode, daily, art, threat: mode === 'story' ? threat : 0,
		stage: 0, room: mode === 'rush' ? 4 : 0, path: 'hunt',
		seed: daily ? Number(daily.replaceAll('-', '')) : Math.floor(Math.random() * 4294967296),
		relics: {}, focus: mode === 'dojo' ? 100 : rank('will') * 15,
		hp, maxHp: hp, medicine: 45 + rank('medicine') * 6, flask: true,
		rolls: 1 + rank('fortune'), refresh: 0, score: 0, ash: 0, kills: 0, best: 0,
		parries: 0, elapsed: 0, step: 'fight',
	};
};

export const paths = {
	hunt: ['Hunt', '+20 focus'],
	haven: ['Sanctuary', 'Short path  ·  +18 life'],
	elite: ['Elite', 'Armored foes  ·  double relic'],
	hoard: ['Swarm', 'More foes  ·  +2 rerolls'],
} as const;
export interface Offer {
	id: Relic;
	path: Options['path'];
	count: number;
}
export const nextRoom = function(r: Run) { return r.mode === 'rush' ? 4 : (r.room + 1) % 5; };
export const nextStage = function(r: Run) { return r.stage + Number(r.room === 4); };
export const draft = function(r: Run): Offer[] {
	let seed = r.seed ^ Math.imul(17 + r.stage * 5 + r.room, 0x9e3779b9) ^ Math.imul(r.refresh, 0x27d4eb2d);
	const pick = function(length: number) {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return Math.floor(seed * length / 4294967296);
	};
	const pool = relics.filter(id => (r.relics[id] ?? 0) < 3);
	const routes: Options['path'][] = r.room === 4 ? ['hunt', 'haven', 'hoard'] : ['hunt', 'elite', 'haven', 'hoard'];
	return Array.from({ length: 3 }, function(): Offer {
		const path = nextRoom(r) === 4 ? 'hunt' : routes.splice(pick(routes.length), 1)[0] ?? 'hunt';
		// Boss trophies and elite routes grant two full ranks.
		const count = path === 'elite' || r.room === 4 ? 2 : 1;
		const valid = pool.filter(id => (r.relics[id] ?? 0) + count <= 3);
		const id = valid[pick(valid.length)] ?? pool[0] ?? 'vigor';
		pool.splice(pool.indexOf(id), 1);
		return { id, path, count: Math.min(count, 3 - (r.relics[id] ?? 0)) };
	});
};
export const accept = function(r: Run, offer: Offer) {
	const { id, path, count } = offer;
	r.relics[id] = (r.relics[id] ?? 0) + count;
	if (id === 'vigor') {
		r.maxHp += 25 * count;
		r.hp += 25 * count;
	}
	if (path === 'haven') r.hp = Math.min(r.maxHp, r.hp + 18);
	if (path === 'hoard') r.rolls += 2;
	if (path === 'hunt') r.focus = Math.min(100, r.focus + 20);
	r.path = path;
	r.stage = nextStage(r);
	r.room = nextRoom(r);
	r.refresh = 0;
	r.step = 'fight';
};
export const finishRoom = function(r: Run, b: Battle) {
	const clear = b.result === 'clear';
	r.hp = b.hero.hp;
	r.focus = b.focus;
	r.parries += b.parries;
	r.kills += b.kills;
	r.best = Math.max(r.best, b.best);
	r.elapsed += b.time;
	const boss = r.room === 4;
	const bonus = clear ? (boss ? 1000 : 300) + Math.max(0, 450 - Math.floor(b.time * 10)) : 0;
	r.score += Math.floor((bonus + b.kills * 100 + b.parries * 40 + b.best * 20) * (1 + r.threat * .25));
	const earned = (clear ? (boss ? 12 : 3) : 0) + Math.floor(b.kills / 3) + Number(b.best >= 12) + Number(b.parries >= 2);
	r.ash += earned;
	if (clear && boss) {
		r.flask = true;
		r.hp = Math.min(r.maxHp, r.hp + 35);
	}
	if (clear) r.step = 'reward';
	return earned;
};
