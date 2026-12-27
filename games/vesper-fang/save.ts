import { createSaveSlot } from '../../shared/save-slot';
import { trials } from './trials';
import { feats } from './mastery';
import { weapons, type Relic } from './contract';
import { cap, equip, rankOf, type Training } from './training';
import { techniques } from './techniques';
import { arts, blessings, relics, utc, type Blessing, type Run } from './journey';

export interface Profile extends Training {
	ash: number;
	times: number[];
	unlocked: Relic[];
	starter: Relic | null;
	perks: Record<Blessing, number>;
	best: number;
	kills: number;
	wins: number;
	attempts: number;
	highest: number;
	highScore: number;
	rushTime: number;
	daily: number;
	day: string;
	collected: typeof relics;
	music: number;
	sfx: number;
	shake: boolean;
	rumble: boolean;
	numbers: boolean;
	checkpoint: Run | null;
}

const object = function(x: unknown): x is Record<string, unknown> {
	return !!x && typeof x === 'object' && !Array.isArray(x);
};
const num = function(n: unknown, max = 1e9, fallback = 0) {
	return typeof n === 'number' && n >= 0 && n <= max && Number.isFinite(n) ? n : fallback;
};
const integer = function(n: unknown, max?: number) { return Math.floor(num(n, max)); };
const bool = function(b: unknown) { return typeof b === 'boolean' ? b : true; };
const checkpoint = function(o: unknown): Run | null {
	if (!object(o)) return null;
	const { mode, step, path, daily, relics: bag } = o;
	const art = arts.find(a => a === o['art']);
	if ((mode !== 'story' && mode !== 'rush') || (step !== 'fight' && step !== 'reward') || !art || !object(bag)
		|| (path !== 'hunt' && path !== 'haven' && path !== 'elite' && path !== 'hoard')
		|| typeof daily !== 'string' || (daily !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(daily))) return null;
	const stage = integer(o['stage'], 3);
	const room = integer(o['room'], 4);
	const maxHp = integer(o['maxHp'], 300);
	const hp = integer(o['hp'], maxHp);
	if (stage !== o['stage'] || room !== o['room'] || hp < 1 || maxHp < 120
		|| (mode === 'rush' && room !== 4) || (stage === 3 && room === 4 && step === 'reward')) return null;
	const owned: Run['relics'] = {};
	let total = 0;
	for (const id of relics) {
		const rank = integer(bag[id], 3);
		if (rank) owned[id] = rank;
		total += rank;
	}
	if (total > 39) return null;
	return {
		mode, art, step, path, daily, stage, room, hp, maxHp, relics: owned,
		weapon: weapons.find(w => w === o['weapon']) ?? 'katana', seed: integer(o['seed'], 4294967295),
		focus: num(o['focus'], 100), threat: integer(o['threat'], 5), medicine: integer(o['medicine'], 75),
		flask: bool(o['flask']), rolls: integer(o['rolls'], 50), refresh: integer(o['refresh'], 50),
		elapsed: num(o['elapsed']), best: integer(o['best']), kills: integer(o['kills']),
		score: integer(o['score']), ash: integer(o['ash']), parries: integer(o['parries']),
	};
};
const key = 'deegee.vesper-fang.v1';
const restore = function(data: Record<string, unknown>): Profile {
	const perks = { vitality: 0, will: 0, medicine: 0, fortune: 0 };
	const saved = data['perks'];
	if (object(saved)) for (const b of blessings) perks[b] = integer(saved[b], 4);
	const items = data['collected'];
	const times = data['times'];
	const savedFeats = data['unlocked'];
	const unlocked = feats.map(f => f.id).filter(id => Array.isArray(savedFeats) && savedFeats.includes(id));
	const training: Training = {
		points: { katana: 0, twins: 0, glaive: 0 }, pinned: {}, landed: { katana: [], twins: [], glaive: [] },
	};
	const { points, pinned, landed } = data;
	for (const w of weapons) {
		if (object(points)) training.points[w] = integer(points[w], cap);
		const learned = techniques[w].filter(m => m.rank <= rankOf(training.points[w])).map(m => m.route);
		const pin = learned.find(route => object(pinned) && pinned[w] === route);
		if (pin) training.pinned[w] = pin;
		const history = object(landed) ? landed[w] : null;
		if (Array.isArray(history)) training.landed[w] = learned.filter(route => history.includes(route));
	}
	const run = checkpoint(data['checkpoint']);
	if (run) equip(training, run);
	return {
		...training, checkpoint: run,
		times: trials.map((_, i) => Array.isArray(times) ? num(times[i]) : 0),
		unlocked, starter: unlocked.find(id => id === data['starter']) ?? null,
		perks, ash: integer(data['ash']), highest: integer(data['highest'], 5),
		attempts: integer(data['attempts']), best: integer(data['best']), wins: integer(data['wins']),
		kills: integer(data['kills']), highScore: integer(data['highScore']), rushTime: num(data['rushTime']),
		daily: data['day'] === utc() ? integer(data['daily']) : 0, day: utc(),
		collected: relics.filter(id => Array.isArray(items) && items.includes(id)),
		music: num(data['music'], 10, 6), sfx: num(data['sfx'], 10, 8),
		shake: bool(data['shake']), rumble: bool(data['rumble']), numbers: bool(data['numbers']),
	};
};
const readProfile = function(snapshot: string | null) {
	const warning = 'Could not read save · Playing without saving';
	let raw: unknown;
	try { raw = JSON.parse(snapshot ?? '{}'); }
	catch { return { data: restore({}), warning }; }
	if (!object(raw)) return { data: restore({}), warning };
	const data = restore(raw);
	return { data, warning: raw['checkpoint'] != null && !data.checkpoint ? warning : '' };
};
export const parseProfile = function(snapshot: string | null): Profile {
	return readProfile(snapshot).data;
};
const unavailable = 'Storage unavailable · Progress lasts for this session';
export const openProfile = function() {
	const slot = createSaveSlot(key);
	const load = function() {
		try { return readProfile(slot.read()); }
		catch { return { data: restore({}), warning: unavailable }; }
	};
	const { data, warning } = load();
	if (warning) slot.protect();
	const save = function() {
		if (warning) return warning;
		if (slot.write(JSON.stringify(data))) return '';
		return slot.changed ? 'Newer save in another tab · Reload to sync' : unavailable;
	};
	return { data, save, warning };
};
