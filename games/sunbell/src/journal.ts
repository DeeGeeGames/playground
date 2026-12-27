import { launch, MAX_ANGLE, ring, step, syncCatcher, TICK, type Flight, type Perks } from './flight';

export const regions = [
	'Buttercup Vale', 'Coral Keys', 'Cider Ridge',
	'Snowcap Station', 'Lantern Quay', 'Dawn Spire',
];

export const letters = [
	['The last envelope', 'Pip, you found my old mailbag! That letter has waited thirty years for someone small enough to slip through the skylight. The address is on the back. Yes, it really does say “To the Sun.”', 'Gran'],
	['An old tide chart', 'Your gran used to race the sunrise across the bay. She always let it win. Take my chart, Pip. The line across the middle is where the morning used to start.', 'Finn, lighthouse keeper'],
	['Apples for two', 'Pip, I packed you two apples. Save the little one. A very small someone used to come down from the Spire every autumn and eat one on my windowsill.', 'Bea, miller'],
	['A missed connection', 'She’s still up there, lighting the sky by hand. I saw her from the night train, yanking on a rope far too big for her. Tell her we miss her on the platform.', 'Otto, conductor'],
	['The lantern fleet', 'One lamp from every house, sent up on the evening tide. Follow the lights, Pip. If you do find the Sun, would you ask her what time she gets off work?', 'Lumi, lamplighter'],
	['To the Sun', 'Dear Sunny, the bells are all connected now. One ring down here will wake the whole sky. You can finally take a morning off. Come home for breakfast. I’ll make the pancakes.', 'Your sister, Gran'],
] as const;

export const upgrades = [
	{ key: 'radius', name: 'Long chime', detail: 'Reach farther with each Ring.', cap: 3, icon: 'bell' },
	{ key: 'width', name: 'Deep pockets', detail: 'Give the basket a wider opening.', cap: 3, icon: 'basket' },
	{ key: 'shots', name: 'Special delivery', detail: 'Start each stop with one extra shot.', cap: 3, icon: 'shot' },
	{ key: 'points', name: 'Priority mail', detail: 'Add 20% of the base score to every hit and bonus.', cap: 5, icon: 'star' },
] as const;

export type RecordCard = { score: number, stars: number };
export type Run = {
	seed: number, depth: number, bank: number, perks: Perks, choosing: boolean,
	checkpoint?: {
		ids: number[], shots: number, score: number, bestCombo: number, ticks: number, angle: number,
		shot?: { elapsed: number, ringAt?: number },
	},
};
export type Journal = {
	levels: RecordCard[], day: number, daily: RecordCard, bestRun: number, longest: number,
	bestCombo: number, catches: number, run?: Run, music: number, effects: number,
	rumble: boolean, intro: boolean, speed: number,
};

export const journalKey = 'deegee.sunbell.express.v1';
const object = function(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
};
const valid = function(n: unknown, max = Number.MAX_SAFE_INTEGER): n is number {
	return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= max;
};
const num = function(n: unknown, max = Number.MAX_SAFE_INTEGER, fallback = 0) {
	return valid(n, max) ? n : fallback;
};
const card = function(value: unknown): RecordCard {
	if (!object(value)) return { stars: 0, score: 0 };
	return { stars: num(value['stars'], 3), score: num(value['score']) };
};

const parseRun = function(value: unknown): Run | undefined {
	if (!object(value)) return;
	const { seed, depth, bank, choosing, perks, checkpoint } = value;
	if (!valid(seed, 0xffffffff) || !valid(depth, 100000) || !valid(bank) || !object(perks) || typeof choosing !== 'boolean') return;
	const run: Run = { seed, depth, bank, choosing, perks: {} };
	for (const { key, cap } of upgrades) run.perks[key] = num(perks[key], cap);
	if (object(checkpoint)) {
		const { ids, shots, score, bestCombo, ticks } = checkpoint;
		if (Array.isArray(ids) && ids.length <= 160 && ids.every(id => valid(id, 999)) &&
			valid(shots, 30) && shots > 0 && valid(score) && valid(bestCombo, 160) && valid(ticks)) {
			const { angle, shot } = checkpoint;
			run.checkpoint = {
				ids, shots, score, bestCombo, ticks,
				angle: typeof angle === 'number' && Math.abs(angle) <= MAX_ANGLE ? angle : 0,
			};
			if (object(shot) && valid(shot['elapsed'], 7200)) {
				const elapsed = shot['elapsed'];
				const ringAt = shot['ringAt'];
				run.checkpoint.shot = valid(ringAt, elapsed) ? { elapsed, ringAt } : { elapsed };
			}
		}
	}
	return run;
};
export const parseJournal = function(raw: unknown): Journal {
	const data = object(raw) ? raw : {};
	const levels = data['levels'];
	const run = parseRun(data['run']);
	return {
		levels: Array.from({ length: 48 }, (_, i) => card(Array.isArray(levels) ? levels[i] : undefined)),
		day: num(data['day']), daily: card(data['daily']),
		bestRun: num(data['bestRun']), longest: num(data['longest']), bestCombo: num(data['bestCombo']),
		catches: num(data['catches']), intro: data['intro'] === true, ...(run && { run }),
		music: num(data['music'], 10, 7), effects: num(data['effects'], 10, 8),
		rumble: data['rumble'] !== false, speed: num(data['speed'], 4, 2),
	};
};
// Compare with the snapshot this tab actually loaded. Another tab or a
// restored page must never replace a newer save with an old copy of the book.
export const openJournal = function() {
	let snapshot: string | null = null;
	const read = function() {
		try {
			snapshot = localStorage.getItem(journalKey);
			if (snapshot === null) return parseJournal({});
			const data: unknown = JSON.parse(snapshot);
			return object(data) && Array.isArray(data['levels']) ? parseJournal(data) : undefined;
		} catch { return undefined; }
	};
	const loaded = read();
	const book = loaded ?? parseJournal({});
	const stale = function() {
		if (!loaded) return;
		try { return localStorage.getItem(journalKey) !== snapshot; }
		catch { return undefined; }
	};
	const write = function() {
		// Only an explicit match is safe. A failed read cannot establish one.
		if (stale() !== false) return false;
		try {
			const next = JSON.stringify(book);
			localStorage.setItem(journalKey, next);
			snapshot = next;
			return true;
		} catch { return false; }
	};
	return { book, stale, write, readable: !!loaded };
};

// Remember the board before launch and replay only the current shot. The
// fixed tick clock reconstructs splits, spent bumpers and basket timing.
export const saveStop = function(run: Run, flight: Flight, angle: number, launching = false) {
	if (flight.phase === 'aim') {
		const { shots, score, bestCombo, ticks } = flight;
		run.checkpoint = { ids: flight.pegs.map(p => p.id), shots, score, bestCombo, ticks, angle };
		if (launching) run.checkpoint.shot = { elapsed: 0 };
		return;
	}
	const cp = run.checkpoint;
	if (flight.phase !== 'flying' || !cp?.shot) return;
	cp.shot.elapsed = flight.ticks - cp.ticks;
	if (!flight.canRing) cp.shot.ringAt ??= cp.shot.elapsed;
};
export const restoreStop = function(run: Run, flight: Flight): number {
	const cp = run.checkpoint;
	if (!cp || cp.shots > flight.shots) return 0;
	const pegs = flight.pegs.filter(p => cp.ids.includes(p.id));
	const remaining = pegs.filter(p => p.kind === 'bell').length;
	if (!remaining || pegs.length !== cp.ids.length) return 0;
	flight.pegs = pegs;
	flight.shots = cp.shots;
	flight.score = cp.score;
	flight.bestCombo = cp.bestCombo;
	flight.ticks = cp.ticks;
	syncCatcher(flight);
	flight.remaining = remaining;
	if (cp.shot) {
		const { elapsed, ringAt } = cp.shot;
		const replay: Flight = { ...flight, pegs: [...pegs], balls: [], events: [], spent: new Set() };
		launch(replay, cp.angle);
		if (ringAt !== undefined) {
			step(replay, ringAt * TICK);
			ring(replay);
		}
		step(replay, (elapsed - (ringAt ?? 0)) * TICK);
		if (replay.phase === 'flying') {
			replay.events.length = 0;
			Object.assign(flight, replay);
		}
	}
	return cp.angle;
};

export const daySeed = function() {
	return Number(new Date().toISOString().slice(0, 10).replaceAll('-', ''));
};
export const totalStars = function(book: Journal) {
	return book.levels.reduce((sum, card) => sum + card.stars, 0);
};
export const nextStop = function(book: Journal) {
	const index = book.levels.findIndex(card => !card.stars);
	return index === -1 ? 47 : index;
};
