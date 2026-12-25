import type { Journey } from './progress';
import { packs, vows } from './lore';
import { distance, fen, gorge, hide, home, region, source, stones, waters, type Point } from './world';

// Timing shared by the opening pose and the two distant calls.
export const motherCalls = [.18, 1.86] as const;
export const chapters = [
	{
		title: 'The third call', place: 'Cinder Gorge  ·  Before the slide',
		text: 'Mother always called three times. Once to wake us. Twice to gather us. Three times to say “follow me.” The night the mountain fell, we heard only two.',
	},
	{
		title: 'The smallest share', place: 'Hollow den  ·  Three mornings later',
		text: 'The river has gone dry. Nine packs bar the old trails. “I heard her,” Pip whispers. Rowan nudges you. “Get him something to eat.”',
	},
];
export const songs = {
	gorge: {
		title: 'Under stone', place: 'Pip  ·  The western cut',
		text: 'Pip presses his ear to stone. A note trembles underfoot. “The third one! She went after the white stag. Walk softly, or he’ll run.”',
		reward: 'Cinder Gorge opens  ·  Stalk the pale stag.',
	},
	coast: {
		title: 'In his shadow', place: 'Cinder Gorge  ·  The pale stag',
		text: 'The stag lets you close. In his shadow you find three deep claw marks and a twist of red fur crusted with salt. Mother drove the herd south. Her tracks lead to the springs on Amber Coast.',
		reward: 'Light feet  ·  Sprint uses 30% less breath everywhere.',
	},
	fen: {
		title: 'The other shore', place: 'Amber Coast  ·  A strip of red',
		text: 'A blue seed glows in her fur. You know where it grows. Beyond the eastern cut, three stones carry a howl all the way to Winterjaw.',
		reward: 'Starfall Fen opens  ·  Race the echoes across water.',
	},
	summit: {
		title: 'The last echo', place: 'Starfall Fen  ·  The third answer',
		text: 'The last stone answers in Mother’s voice. You hear her digging, high above the slide. She left the herd a trail to water. She left us a way to call it home.',
		reward: 'Echo song  ·  Rally howl returns 30% sooner everywhere.',
	},
	river: {
		title: 'Three calls', place: 'Mother’s Rest  ·  Above Winterjaw',
		text: 'Her bones lie in the shelter of the ice. Your paws fit the grooves she cut. You dig until the water breaks through, then howl into the stream. Far below, Pip answers. Once. Twice. Three times.',
		reward: 'Living water  ·  Every refuge now restores all thirst.',
	},
} as const;
export type Song = keyof typeof songs;
export type Trail = 'lost' | Song;
export const milestones: readonly Song[] = ['gorge', 'coast', 'fen', 'summit', 'river'];
export const reached = function(s: Journey, beat: Song) {
	return s.trail !== 'lost' && milestones.indexOf(s.trail) >= milestones.indexOf(beat);
};
export const forestWon = function(s: Journey) { return s.wins.some(i => i < 3); };
export const vowStory = function(s: Journey, i: number) {
	if (i === 0 && !forestWon(s)) return 'Pip swallows. When he looks up, his ears are high again. “I know where the sound comes through. Chase one pack out of the woods and I’ll show you.”';
	return vows[i]?.story ?? '';
};
export const beyondValley = function(s: Journey) {
	if (s.bestRun) return 'Best echo run · ' + s.bestRun + 's. Howl at the first stone to race again.';
	if (reached(s, 'fen')) return 'Both trails are open. Howl at the first gold stone in Starfall Fen to start the echo run.';
	if (reached(s, 'gorge')) return 'Cinder Gorge is open. Trace Mother’s steps to the coast to find Starfall Fen.';
	return 'Follow Mother’s song to open Cinder Gorge and Starfall Fen.';
};
export const canListen = function(s: Journey) { return s.trail === 'lost' && s.hunts > 0 && forestWon(s); };
export const canRead = function(s: Journey) { return s.trail === 'coast' && s.salt; };
export const crossings = [
	{ id: -2, point: gorge, key: 'gorge', name: 'Cinder Gorge', need: 'Share a kill, claim a forest border and listen to Pip at the den.',
		description: 'A herd shelters under the red arches. Hunt deer in the dust and find two hidden caches.' },
	{ id: -3, point: fen, key: 'fen', name: 'Starfall Fen', need: 'Follow the pale stag, drink on the coast and read the red fur at Sunken Bluff.',
		description: 'Lights skim the shallows. Run the three singing stones and find two hidden caches.' },
] as const;

export const echoWindow = function(s: Journey) { return 30 - s.mode * 3; };
export const homecoming = function(s: Journey) {
	return s.wins.length === packs.length && s.hunts > 0 && s.thaw && s.salt;
};
export type Objective = { title: string; task: string; hint: string; point: Point; prize: string };
export const objective = function(s: Journey, quarry: Point | undefined, stag: Point, note: number): Objective {
	const next = function(title: string, task: string, hint: string, point: Point, prize: string) {
		return { title, task, hint, point, prize };
	};
	const west = 'Opens Cinder Gorge', east = 'Opens Starfall Fen';
	const nearestSpring = function(land: 'beach' | 'mountain') {
		return waters.filter(w => region(w) === land).sort((a, b) => distance(s, a) - distance(s, b))[0] ?? home;
	};
	const first = packs.find((_, i) => !s.wins.includes(i));
	if (homecoming(s) && !s.ended && s.trail === 'lost') {
		return next('Homecoming', 'Lead the pack at home', 'Take your place as Alpha, then listen to Pip at the den to follow Mother’s trail.', home, 'Unlock Night watch');
	}
	if (!s.hunts) return next('The smallest share', 'Hunt & feed Pip', 'Hold Scent to stalk. Bite within 4 m, then use the kill to share it.', quarry ?? home, west);
	if (s.trail === 'lost') {
		if (!forestWon(s) && first) return next('A path for Pip', 'Defeat ' + first.alpha, 'Win any Hearthwood border so Pip can show you where he heard Mother.', first, west);
		return next('Under stone', 'Listen to Pip at home', 'Return to the den and listen to your little brother. The map lets you travel home.', home, west);
	}
	if (s.trail === 'gorge') return next('The pale stag', 'Stalk the pale stag', 'In Cinder Gorge, hold Scent within 7 m of the pale stag for two seconds. Let him settle if he bolts.', stag, 'Earn Light feet');
	if (s.trail === 'coast') {
		if (!s.salt) return next('Fresh beneath the salt', 'Drink on Amber Coast', 'Find fresh water at any coastal spring. Mother’s trail smells of salt.', nearestSpring('beach'), east);
		return next('A strip of red', 'Inspect the red fur', 'Look for Mother’s fur on a dead tree south of Sunken Bluff. The beach runs behind the border.', hide, east);
	}
	if (s.trail === 'fen' || note > 0) return next('A song in three parts', 'Howl at stone ' + (note + 1) + ' / 3', 'Howl at all three stones in order within ' + echoWindow(s) + ' seconds. Water slows you. Each answer restores breath and lets you skim the shallows.', stones[note] ?? stones[0], s.bestRun ? 'Best run · ' + s.bestRun + 's' : 'Earn Echo song');
	if (!s.thaw) return next('A crack in the ice', 'Howl at a high spring', 'Stand in any spring in the White Teeth and howl. The water will carry your voice to the den.', nearestSpring('mountain'), 'Restore the river');
	if (s.trail === 'summit') return next('Mother’s Rest', 'Answer Mother', 'Circle Winterjaw’s border to reach the twin spires to the north. Search the hollow for Mother’s last tracks.', source, 'Water at every refuge');
	if (first) return next('The way home', 'Defeat ' + first.alpha, 'Reopen every border so the herds can return. ' + first.tactic, first, 'Lead the Hollow pack');
	return s.ended ? next('The river sings', 'Night watch · Pause', 'Roam the open trails, find hidden caches or take the Night watch from the pause menu.', home, 'All trails open')
		: next('Homecoming', 'Lead the pack at home', 'Return to the Hollow den. Pip is waiting for your third call.', home, 'Unlock Night watch');
};
