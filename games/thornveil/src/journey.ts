import { isSolved, isValid, puzzles, type Paths } from './puzzles';
import { companions, groves, type Companion } from './tales';

export const perGrove = 4;
export const key = 'experiments:thornveil:v1';
export type Stage = 'intro' | 'puzzle' | 'cleared' | 'date' | 'reply' | 'ending';

export interface Journey {
	readonly level: number;
	readonly stage: Stage;
	readonly choices: readonly number[];
	readonly paths: Paths;
	readonly assisted: boolean;
}

export interface Book {
	last: number;
	journeys: (Journey | null)[];
	// Best result per road across all romances. 0 unseen, 1 with hints, 2 unaided.
	roads: number[];
	endings: number[][];
	music: number;
	effects: number;
	muted: boolean;
}

export const at = function <T>(items: readonly T[], index: number): T {
	const item = items[index];
	if (item === undefined) throw new Error(`Missing Thornveil entry ${index}`);
	return item;
};

export const chapter = (level: number) => Math.floor(level / perGrove);
export const empty = (level: number): Paths => at(puzzles, level).pairs.map(() => []);
export const begin = function (level = 0, choices: readonly number[] = []): Journey {
	return { level, choices, stage: level % perGrove ? 'puzzle' : 'intro', paths: empty(level), assisted: false };
};

export const score = function (partner: Companion, choices: readonly number[]) {
	return choices.reduce((total, choice, i) => total + at(at(partner.dates, i).choices, choice).hearts, 0);
};
export const outcome = (hearts: number) => hearts >= 9 ? 2 : hearts >= 5 ? 1 : 0;

const integer = function (value: unknown, max: number): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max;
};
const list = function (value: unknown, max: number): value is number[] {
	return Array.isArray(value) && value.every((entry: unknown) => integer(entry, max));
};

const readJourney = function (data: unknown): Journey | null {
	if (!data || typeof data !== 'object' || !('level' in data) || !('stage' in data)
		|| !('paths' in data) || !('choices' in data) || !('assisted' in data)) return null;
	const { level, stage, paths, choices, assisted } = data;
	if (!integer(level, puzzles.length - 1) || typeof assisted !== 'boolean' || !list(choices, 2)
		|| !Array.isArray(paths) || !paths.every((row: unknown) => list(row, 48))) return null;
	const board = at(puzzles, level);
	if (!isValid(board, paths)) return null;
	if (stage !== 'intro' && stage !== 'puzzle' && stage !== 'cleared' && stage !== 'date' && stage !== 'reply' && stage !== 'ending') return null;
	if (stage === 'intro' && level % perGrove !== 0) return null;
	if ((stage === 'date' || stage === 'reply') && (level + 1) % perGrove !== 0) return null;
	if (stage === 'ending' && level !== puzzles.length - 1) return null;
	if (choices.length !== chapter(level) + Number(stage === 'reply' || stage === 'ending')) return null;
	if ((stage === 'puzzle' || stage === 'cleared') && isSolved(board, paths) !== (stage === 'cleared')) return null;
	return { level, stage, paths, assisted, choices };
};

export const readBook = function (data: unknown): Book {
	const book: Book = {
		last: 0, journeys: companions.map(() => null), roads: puzzles.map(() => 0),
		endings: companions.map(() => []), music: 6, effects: 8, muted: false,
	};
	if (!data || typeof data !== 'object') return book;
	if ('music' in data && integer(data.music, 10)) book.music = data.music;
	if ('effects' in data && integer(data.effects, 10)) book.effects = data.effects;
	if ('muted' in data && typeof data.muted === 'boolean') book.muted = data.muted;
	if ('last' in data && integer(data.last, companions.length - 1)) book.last = data.last;
	if ('roads' in data && list(data.roads, 2) && data.roads.length === perGrove * groves.length) book.roads = data.roads;
	if ('journeys' in data && Array.isArray(data.journeys)) {
		const journeys: readonly unknown[] = data.journeys;
		book.journeys = companions.map((_, i) => readJourney(journeys[i]));
	}
	if ('endings' in data && Array.isArray(data.endings)) {
		const endings: readonly unknown[] = data.endings;
		book.endings = companions.map(function (_, i) {
			const entries = endings[i];
			return list(entries, 2) ? [...new Set(entries)] : [];
		});
	}
	return book;
};
