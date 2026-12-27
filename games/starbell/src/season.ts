import { createSaveSlot } from '../../../shared/save-slot';
import { pairs, type Difficulty, type Upgrade } from './combat';

export const episodes = [
	{
		place: 'Wishing Wood', title: 'A Royal Snatching', villain: 'Baron Belly',
		line: 'Pip’s leaving blue notes from our duet. I’ll follow them through the forest!',
		warning: 'Find gaps between the bubbles.',
	},
	{
		place: 'Lantern Marsh', title: 'A Light in the Mire', villain: 'Auntie Velvet',
		line: 'Three short flashes, then one long. That’s our secret signal! Pip is lighting the lanterns as they go.',
		warning: 'Slip between the fans. Watch for a beam!',
	},
	{
		place: 'Briar Hills', title: 'The Bramble Express', villain: 'Brambleback',
		line: 'Pip tied the notes with threads from his cape. Let’s see if that big boar can follow a waltz!',
		warning: 'Fly out of his path when he charges.',
	},
	{
		place: 'Mirror Lake', title: 'Cold Feet', villain: 'Lady Rime',
		line: 'The lake shows an empty ballroom. But I can hear Pip’s tune under the ice. Nice try, lake.',
		warning: 'Watch for the ice beam’s path.',
	},
	{
		place: 'Thorn Palace', title: 'The Last Dance', villain: 'Sticky Tongue',
		line: 'Your family’s put on quite a show, Sticky Tongue. But the prince already has a dance partner.',
		warning: 'Twirl into the tongue as it strikes!',
	},
] as const;

export const episodeAt = function (index: number) {
	return episodes[index] ?? episodes[0];
};

export const levels = [
	{ id: 'story', name: 'Story', text: 'Extra protection for a gentler flight.' },
	{ id: 'normal', name: 'Classic', text: 'The original five-heart adventure.' },
	{ id: 'encore', name: 'Encore', text: 'Faster danger for seasoned flyers.' },
] as const;

export const modeName = function (difficulty: Difficulty) {
	return levels.find(level => level.id === difficulty)?.name ?? 'Classic';
};

export interface RecordCard {
	score: number;
	medals: number;
}
export interface Season {
	choices: Upgrade[];
	finished: boolean;
	notes: number[];
	best: Record<Difficulty, RecordCard[]>;
	rush: Record<Difficulty, number>;
	difficulty: Difficulty;
	music: number;
	sound: number;
	cast: boolean;
	reduced: boolean;
}

export const fresh = function (reduced: boolean): Season {
	return {
		choices: [], finished: false, notes: [],
		best: { story: [], normal: [], encore: [] },
		rush: { story: 0, normal: 0, encore: 0 },
		difficulty: 'normal', music: 0.8, sound: 0.8, cast: false, reduced,
	};
};

const object = function (value: unknown): value is Record<string, unknown> {
	return !!value && typeof value === 'object' && !Array.isArray(value);
};
const number = function (v: unknown, max = 1e9) {
	return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : 0;
};
const volume = function (v: unknown) {
	return typeof v === 'number' && v >= 0 && v <= 1 ? v : 0.8;
};
export const parseSeason = function (data: unknown, reduced: boolean): Season {
	const save = fresh(reduced);
	if (!object(data)) return save;
	const notes: unknown[] = Array.isArray(data['notes']) ? data['notes'] : [];
	save.notes = notes.slice(0, episodes.length).map(value => number(value, 3));
	save.music = volume(data['music']);
	save.sound = volume(data['sound']);
	save.cast = data['cast'] === true;
	if (typeof data['reduced'] === 'boolean') save.reduced = data['reduced'];
	const choices: unknown[] = Array.isArray(data['choices']) ? data['choices'] : [];
	for (const set of pairs) {
		const choice = set.find(item => item.id === choices[save.choices.length]);
		if (!choice) break;
		save.choices.push(choice.id);
	}
	save.finished = data['finished'] === true && save.choices.length === pairs.length;
	for (const { id } of levels) {
		if (data['difficulty'] === id) save.difficulty = id;
		const best = data['best'];
		const cards: unknown = object(best) ? best[id] : null;
		const rush = data['rush'];
		if (object(rush)) save.rush[id] = number(rush[id]);
		if (Array.isArray(cards)) save.best[id] = cards.slice(0, episodes.length).map(function (card: unknown) {
			return {
				score: object(card) ? number(card['score']) : 0,
				medals: object(card) ? number(card['medals'], 3) : 0,
			};
		});
	}
	return save;
};

export const record = function (season: Season, episode: number, score: number, medals: number, notes: number) {
	season.notes[episode] = Math.max(notes, season.notes[episode] ?? 0);
	const scores = season.best[season.difficulty];
	const previous = scores[episode];
	scores[episode] = {
		score: Math.max(score, previous?.score ?? 0),
		medals: Math.max(medals, previous?.medals ?? 0),
	};
	if (episode === episodes.length - 1) season.finished = true;
};

export const pendingCharm = function (season: Season) {
	const index = season.choices.length;
	return index < pairs.length && levels.some(level => season.best[level.id][index]?.medals);
};

const key = 'experiments:starbell:v1:season';
export const loadSeason = function () {
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const slot = createSaveSlot(key);
	let warning = '';
	let season = fresh(reduced);
	try {
		const raw = slot.read();
		if (raw !== null) {
			const data: unknown = JSON.parse(raw);
			season = parseSeason(data, reduced);
			if (!object(data) || !Array.isArray(data['choices']) || season.choices.length !== data['choices'].length ||
				(data['finished'] === true && !season.finished)) warning = 'Save unreadable · Session only';
		}
	} catch {
		warning = 'Save unreadable · Session only';
	}
	if (warning) slot.protect();
	const save = function () {
		if (warning) return warning;
		if (slot.write(JSON.stringify(season))) return '';
		return slot.changed ? 'Save changed · Reload to sync' : 'Save failed · Session only';
	};
	return { season, warning, save };
};

export const soundtrack = function (season: Season) {
	const songs: { title: string; theme: 'title' | 'story' | 'flight' | 'boss' | 'ending'; stage: number }[] = [
		{ title: 'Princess Starbell', theme: 'title', stage: 0 },
		{ title: 'A Royal Snatching', theme: 'story', stage: 4 },
	];
	episodes.forEach(function (ep, stage) {
		const count = season.notes[stage] ?? 0;
		if (count >= 1) songs.push({ title: ep.place, theme: 'flight', stage });
		if (count === 3) songs.push({ title: ep.villain, theme: 'boss', stage });
	});
	if (season.finished) songs.push({ title: 'The Last Dance', theme: 'ending', stage: 4 });
	return songs;
};
