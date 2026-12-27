import { createSaveSlot } from '../../shared/save-slot';
import type { Run } from './combat';
import type { Frame } from './types';

const key = 'experiments:gunstride:v1';
const blank = function () {
	return {music: 7, fx: 8, sensitivity: 5, runs: 0, best: 0, wins: 0, veteran: 0,
		medals: {lancer: 0, bastion: 0, kite: 0, pup: 0}};
};
export type Profile = ReturnType<typeof blank>;
export const openProfile = function () {
	const slot = createSaveSlot(key);
	const profile = blank();
	const session = { profile, available: true, save: () => slot.write(JSON.stringify(profile)) };
	const protect = function () {
		slot.protect();
		session.available = false;
		return session;
	};
	const valid = function (n: unknown, fallback = 0, max = 1e7) {
		if (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max) return n;
		if (n !== undefined) protect();
		return fallback;
	};
	try {
		const raw = slot.read();
		if (raw === null) return session;
		const saved: unknown = JSON.parse(raw);
		if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return protect();
		for (const field of ['music', 'fx', 'sensitivity', 'runs', 'best', 'wins', 'veteran'] as const) {
			profile[field] = valid(Reflect.get(saved, field), profile[field], ['music', 'fx', 'sensitivity'].includes(field) ? 10 : 1e7);
		}
		if ('medals' in saved) {
			if (!saved.medals || typeof saved.medals !== 'object' || Array.isArray(saved.medals)) return protect();
			const frames: Frame[] = ['lancer', 'bastion', 'kite', 'pup'];
			for (const f of frames) profile.medals[f] = valid(Reflect.get(saved.medals, f));
		}
	} catch { return protect(); }
	return session;
};
export const score = function (s: Run) {
	const points = s.wave === 3 ? s.bank : s.kills * 10 + s.level * 100;
	const clear = s.result === 'won' ? 5000 + Math.max(0, 300 - s.time) * 10 : 0;
	return Math.round((points + clear) * (s.hard ? 2 : 1));
};
export const record = function (s: Run, profile: Profile) {
	profile.runs++;
	profile.best = Math.max(profile.best, score(s));
	if (s.result === 'won') {
		profile.medals[s.rig.frame]++;
		profile.wins++;
		if (s.hard) profile.veteran++;
	}
};
