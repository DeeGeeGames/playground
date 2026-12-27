import { createSaveSlot } from '../../shared/save-slot';
import { details, echoes, firstWolf, modes, options, packs, traits, type Identity } from './lore';
import { crossings, echoWindow, forestWon, milestones, reached, type Trail } from './song';
import { breadth, caches, edge, home, neck, rim, throat, type Point } from './world';

export const settings = {
	music: 7, effects: 8, sensitivity: 5, invert: false, shake: true, hints: true, quality: true, rumble: true,
};
export type Settings = typeof settings;
const opening: { trail: Trail } = { trail: 'lost' };
export const fresh = function(identity: Identity = firstWolf, mode = 1) {
	return {
		wolf: { ...identity }, mode, ...home, health: 100, hunger: 57, thirst: 53, stores: mode === 0 ? 34 : 10, time: 0,
		fang: 0, heart: 0, wind: 0, xp: 0, hunts: 0, drinks: 0, falls: 0, dodges: 0, tracked: 0,
		...opening, following: true, caches: Array<number>(),
		wins: Array<number>(), memories: Array<number>(), guards: packs.map(() => 0), ended: false, salt: false, thaw: false, best: 0, bestRun: 0,
	};
};
export type Journey = ReturnType<typeof fresh>;
export const threshold = function(level: number) { return (level - 1) * (40 + level * 5); };
export const level = function(s: Journey) {
	let n = 1;
	while (n < 16 && threshold(n + 1) <= s.xp) n++;
	return n;
};
export const points = function(s: Journey) { return level(s) - 1 - s.heart - s.fang - s.wind; };
export const maxLife = function(s: Journey) { return 100 + s.heart * 18 + s.memories.length * 3; };
export const maxBreath = function(s: Journey) { return 100 + s.wind * 14 + s.caches.length * 5; };
export const upgrade = function(s: Journey, key: typeof traits[number]['key']) {
	if (points(s) < 1 || s[key] >= 5) return false;
	s[key]++;
	if (key === 'heart') s.health += 18;
	return true;
};
export const refuge = function(s: Journey, index: number): Point | undefined {
	const crossing = crossings.find(c => c.id === index);
	if (crossing && reached(s, crossing.key)) return crossing.point;
	return index === -1 ? home : s.wins.includes(index) ? packs[index] : undefined;
};
export const key = 'playground:winterjaw:v1';
const valid = function(value: unknown, min: number, max: number, integral = false): value is number {
	return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max && (!integral || Number.isInteger(value));
};
const validList = function(value: unknown, count: number): value is number[] {
	return Array.isArray(value) && value.length <= count && value.every(v => valid(v, 0, count - 1, true));
};
const record = function(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
};
export const validName = function(name: string) { return /^[A-Za-z][A-Za-z '-]{0,13}$/.test(name); };
export const parseJourney = function(data: unknown): Journey | undefined {
	if (!record(data)) return;
	const wolf = data['wolf'];
	if (!record(wolf) || typeof wolf['name'] !== 'string' || !validName(wolf['name'])) return;
	const s = fresh();
	s.wolf.name = wolf['name'];
	for (const [k] of details) {
		const n = wolf[k];
		if (!valid(n, 0, options[k].length - 1, true)) return;
		s.wolf[k] = n;
	}
	const raw = data['trail'] ?? 'lost';
	const trail = raw === 'lost' ? raw : milestones.find(key => key === raw);
	const cachesFound = data['caches'] ?? [];
	if (!trail) return;
	if (!validList(cachesFound, caches.length) || new Set(cachesFound).size !== cachesFound.length) return;
	s.trail = trail;
	s.following = data['following'] !== false;
	s.caches = cachesFound;
	const wins = data['wins'];
	const memories = data['memories'];
	const guards = data['guards'];
	if (!validList(wins, packs.length) || !validList(memories, echoes.length) || !validList(guards, packs.length)
		|| new Set(wins).size !== wins.length || new Set(memories).size !== memories.length || guards.length !== packs.length
		|| guards.some((n, i) => n > (packs[i]?.guards ?? 0))) return;
	s.wins = wins;
	s.memories = memories;
	s.guards = guards;
	s.salt = data['salt'] === true;
	s.thaw = data['thaw'] === true;
	s.ended = data['ended'] === true && wins.length === packs.length && s.salt && s.thaw;
	if (valid(data['best'], 0, packs.length, true)) s.best = data['best'];
	for (const k of ['x', 'z', 'health', 'hunger', 'thirst', 'stores', 'time', 'mode', 'tracked', 'xp', 'hunts', 'drinks', 'dodges', 'falls', 'fang', 'heart', 'wind'] as const) {
		const n = data[k];
		const position = k === 'x' || k === 'z';
		const stat = k === 'fang' || k === 'heart' || k === 'wind';
		const high = position ? (k === 'x' ? edge : rim) : stat ? 5 : k === 'mode' ? modes.length - 1 : k === 'tracked' ? packs.length - 1
			: k === 'health' ? 210 : ['hunger', 'thirst', 'stores'].includes(k) ? 100 : 1e9;
		if (!valid(n, position ? -high : k === 'tracked' ? -1 : 0, high, stat || k === 'mode' || k === 'tracked')) return;
		s[k] = n;
	}
	// Old journeys retain their original map and any earned Night watch.
	if (valid(data['bestRun'], 0, echoWindow(s))) s.bestRun = data['bestRun'];
	if (s.trail === 'river' && !s.thaw) return;
	if (s.trail !== 'lost' && (!s.hunts || !forestWon(s))) return;
	if (reached(s, 'fen') && !s.salt) return;
	if (s.caches.some(i => !reached(s, i < 2 ? 'gorge' : 'fen'))) return;
	if (Math.abs(s.x) > rim && (!reached(s, s.x < 0 ? 'gorge' : 'fen')
		|| Math.abs(s.z) > (Math.abs(s.x) < neck ? throat : breadth))) return;
	return (s.ended && !s.hunts) || points(s) < 0 || s.health <= 0 || s.health > maxLife(s) ? undefined : s;
};
export const load = function() {
	const config = { ...settings };
	const slot = createSaveSlot(key);
	const empty = { slot, settings: config, journey: undefined, unreadable: false, unavailable: false };
	let entry: string | null;
	try { entry = slot.read(); }
	catch { return { ...empty, unavailable: true }; }
	if (entry === null) return empty;
	try {
		const raw: unknown = JSON.parse(entry);
		if (record(raw) && (record(raw['settings']) || raw['journey'] != null)) {
			const prefs = raw['settings'];
			if (record(prefs)) {
				for (const k of ['music', 'effects', 'sensitivity'] as const) {
					const n = prefs[k];
					if (valid(n, 0, 10, true)) config[k] = n;
				}
				for (const k of ['invert', 'shake', 'hints', 'quality', 'rumble'] as const) {
					const b = prefs[k];
					if (typeof b === 'boolean') config[k] = b;
				}
			}
			const journey = parseJourney(raw['journey']);
			return { ...empty, journey, unreadable: raw['journey'] != null && !journey };
		}
	} catch { /* Only an explicitly confirmed new wolf may replace a damaged entry. */ }
	return { ...empty, unreadable: true };
};
