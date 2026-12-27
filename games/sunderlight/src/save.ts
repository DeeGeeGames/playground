import { chapters, type Gift } from './chronicle';
import { createSaveSlot } from '../../../shared/save-slot';

const key = 'deegee.sunderlight.v1';
const defaults = function () {
	return {
		stage: 0, cleared: false, reward: false, path: new Array<Gift>(), endings: [false, false],
		music: 7, sfx: 8, rumble: true, detail: true, difficulty: 1, started: false,
		records: chapters.map(() => [0, 0, 0]), ascent: [0, 0, 0], unlocked: 0,
		memories: chapters.map(() => false),
	};
};
export type Profile = ReturnType<typeof defaults>;
const valid = function (v: unknown): v is Record<string, unknown> {
	return typeof v === 'object' && !!v && !Array.isArray(v);
};
const index = function (data: unknown, i: number): unknown {
	return Array.isArray(data) ? data[i] : undefined;
};
const seconds = function (data: unknown) {
	return [0, 1, 2].map(function (i) {
		const t = index(data, i);
		return typeof t === 'number' && t > 0 && Number.isFinite(t) ? t : 0;
	});
};
const restore = function (snapshot: string | null) {
	const p = defaults();
	if (snapshot === null) return { data: p, damaged: false };
	let data: unknown;
	try { data = JSON.parse(snapshot); } catch { return { data: p, damaged: true }; }
	if (!valid(data)) return { data: p, damaged: true };
	for (const k of ['music', 'sfx', 'difficulty'] as const) {
		const v = data[k];
		if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= (k === 'difficulty' ? 2 : 10)) p[k] = v;
	}
	for (const k of ['started', 'detail', 'rumble'] as const) {
		const v = data[k];
		if (typeof v === 'boolean') p[k] = v;
	}
	for (const [i, c] of chapters.entries()) {
		p.records[i] = seconds(index(data['records'], i));
		p.memories[i] = index(data['memories'], i) === true;
		const gift = c.gifts.find(g => g === index(data['path'], i));
		if (gift && p.path.length === i) p.path.push(gift);
	}
	p.stage = p.path.length;
	p.ascent = seconds(data['ascent']);
	p.endings = p.endings.map((_, i) => index(data['endings'], i) === true);
	p.cleared = data['cleared'] === true && p.stage === chapters.length - 1 && p.endings.some(Boolean);
	p.reward = data['reward'] === true && !p.cleared && p.started;
	const unlocked = data['unlocked'];
	p.unlocked = typeof unlocked === 'number' && Number.isInteger(unlocked) && unlocked >= 0 && unlocked <= chapters.length ? unlocked : 0;
	const damaged = !Array.isArray(data['path']) || data['path'].length !== p.stage;
	return { data: p, damaged };
};
export const parse = function (snapshot: string | null) { return restore(snapshot).data; };

export const openProfile = function () {
	const storage = createSaveSlot(key);
	const unavailable = 'Storage unavailable. Progress lasts for this session.';
	const damagedNotice = 'Damaged save kept. Restore saving from the title screen.';
	let snapshot: string | null = null;
	let notice = '';
	try { snapshot = storage.read(); } catch { notice = unavailable; }
	const profile = restore(snapshot);
	if (profile.damaged) notice = damagedNotice;
	const save = function () {
		if (profile.damaged) return damagedNotice;
		if (storage.write(JSON.stringify(profile.data))) return '';
		return storage.changed ? 'Another tab has newer progress. Reload to sync.' : unavailable;
	};
	return { profile, save, notice };
};
