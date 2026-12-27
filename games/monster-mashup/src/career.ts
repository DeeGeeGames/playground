import { createSaveSlot } from '../../../shared/save-slot';
import { type Fight } from './fight';
import { genes, roster } from './roster';
import { random } from './rival';

export type Mode = 'story' | 'versus' | 'local' | 'endless' | 'daily' | 'training';
export const modes = {
	story: ['Storm circuit', 'Wake nine relays. Choose a mutation after each victory and save the coast.'],
	versus: ['Quick fight', 'Choose any two monsters and a stage for a single showdown.'],
	local: ['Local versus', 'Two players on one screen. Share a keyboard or add controllers.'],
	endless: ['Survival', 'One health bar. Recover 25% after each win against tougher rivals.'],
	daily: ['Daily clash', 'Three seeded rivals, one attempt per run. Beat today’s best time.'],
	training: ['Training', 'Learn the moves with guided drills or test combos in free practice.'],
} as const;

export const chapters = [
	['Blackout', 0, 'The sky engine has stalled. Nine storm relays stand dark. The only way to jump-start one is the impact of two titans. The docks are clear. Take the first swing.'],
	['Hot wire', 1, 'One relay hums. Eight to go. A power line runs straight into the crater. The next keeper has been waiting for a challenger since the last eruption.'],
	['Cold front', 2, 'The northern relay is locked under a shelf of ice. A collision in the air should send a crack right through it.'],
	['After hours', 3, 'The evacuation boats are out, but a neon sign still burns. Someone kept one light on to mark the fourth relay.'],
	['Updraft', 4, 'The first four sparks have lifted the old islands out of the mist. Meet the next keeper above the clouds.'],
	['Backwash', 0, 'Something is draining the line behind us. The current is flowing backwards. Fight against the tide to turn it around.'],
	['Overpressure', 1, 'The reverse surge has sealed the vents. The seventh keeper needs a clean blow to break the crust before the bay boils.'],
	['Last light', 3, 'Eight relays will open the path to the engine. The city blinks a countdown in the windows of its tallest tower.'],
	['Skyfall', 4, 'The islands are falling. The final keeper has taken the full weight of the engine. Win this clash to send the storm home.'],
] as const;

export const challenges: readonly [string, (fight: Fight) => boolean][] = [
	['Land a 2-hit combo', f => f.pair[0].stats.maxCombo >= 2],
	['Connect a signature', f => f.pair[0].stats.specials >= 1],
	['Land 2 aerial hits', f => f.pair[0].stats.aerial >= 2],
	['Throw your rival', f => f.pair[0].stats.throws > 0],
	['Land a 3-hit combo', f => f.pair[0].stats.maxCombo >= 3],
	['Time a perfect guard', f => f.pair[0].stats.parries > 0],
	['Land an ultimate', f => f.pair[0].stats.supers > 0],
	['Win in 35 seconds', f => f.frame <= 2100],
	['Keep half your health', f => f.pair[0].hp >= f.pair[0].max / 2],
];

export interface Run {
	hero: number;
	skin: number;
	level: number;
	index: number;
	picks: number[];
	seed: number;
	choosing: boolean;
}
const array = function(value: unknown): unknown[] { return Array.isArray(value) ? value : []; };
const record = function(value: unknown): Record<string, unknown> {
	return typeof value === 'object' && value !== null ? Object.fromEntries(Object.entries(value)) : {};
};
const int = function(value: unknown, max = 1e9, fallback = 0) {
	return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max ? value : fallback;
};
const checkpoint = function(raw: unknown): Run | null {
	const r = record(raw);
	const hero = int(r['hero'], 9, -1);
	const index = int(r['index'], 8, -1);
	const picks = array(r['picks']).map(function(i) { return int(i, genes.length - 1, -1); });
	const choosing = r['choosing'] === true;
	if (index < 0 || hero < 0 || (index === 8 && choosing) || picks.length !== index || picks.includes(-1) || new Set(picks).size !== index) return null;
	return { hero, index, picks, choosing, skin: int(r['skin'], 2), level: int(r['level'], 2), seed: int(r['seed'], 0xffffffff) };
};
export const parse = function(raw: unknown) {
	const p = record(raw);
	const table = function(key: string, length: number) {
		const values = array(p[key]);
		return Array.from({ length }, function(_, i) { return int(values[i]); });
	};
	return {
		music: int(p['music'], 10, 6), effects: int(p['effects'], 10, 9), mute: p['mute'] === true,
		reduced: typeof p['reduced'] === 'boolean' ? p['reduced'] : globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true,
		touch: int(p['touch'], 2), hints: p['hints'] !== false, level: int(p['level'], 2, 1), hero: int(p['hero'], 9),
		wins: table('wins', 10), clears: table('clears', 10), stars: table('stars', 9),
		best: table('best', 3), day: int(p['day']), time: int(p['time']), drills: int(p['drills'], 9),
		parries: int(p['parries']), ultimates: int(p['ultimates']), combo: int(p['combo']),
		run: checkpoint(p['run']),
	};
};
export type Profile = ReturnType<typeof parse>;
const key = 'experiments:monster-mashup:v1';
export const load = function() {
	const slot = createSaveSlot(key);
	let profile = parse(null);
	let readable = true;
	try {
		const raw = slot.read();
		if (raw !== null) {
			const data = record(JSON.parse(raw));
			profile = parse(data);
			readable = Array.isArray(data['wins']) && (data['run'] == null || profile.run !== null);
		}
	} catch { readable = false; }
	if (!readable) slot.protect();
	return { profile, slot, readable };
};

export const dayNumber = function() { return Math.floor(Date.now() / 86400000); };
export const order = function(seed: number, count: number) {
	const roll = random(seed);
	const pool = Array.from({ length: count }, function(_, i) { return i; });
	return Array.from({ length: count }, function() {
		return pool.splice(Math.floor(roll() * pool.length), 1)[0] ?? 0;
	});
};
export const storyRival = function(hero: number, index: number) {
	const id = [1, 3, 5, 4, 6, 7, 8, 2, 9][index] ?? 9;
	return id === hero ? 0 : id;
};
export const options = function(r: Run) {
	return order(r.seed + r.index * 701, genes.length).filter(function(id) { return !r.picks.includes(id); }).slice(0, 3);
};
export const unlocked = function(p: Profile, id: number) {
	return (p.clears[id] ?? 0) > 0 ? 2 : (p.wins[id] ?? 0) >= 3 ? 1 : 0;
};
export const honors = function(p: Profile) {
	return [
		['All stars', p.wins.filter(Boolean).length, roster.length],
		['Circuit crowns', p.clears.filter(Boolean).length, roster.length],
		['Bonus objectives', p.stars.filter(Boolean).length, chapters.length],
		['Perfect guards', p.parries, 25],
		['Ultimate hits', p.ultimates, 10],
		['Best combo', p.combo, 4],
		['Survival streak', Math.max(...p.best), 10],
		['Training drills', p.drills, 9],
	] as const;
};
