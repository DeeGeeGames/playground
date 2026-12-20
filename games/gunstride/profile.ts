import type { Run } from './combat';
import type { Frame } from './types';

const key = 'experiments:gunstride:v1';
const blank = function () {
	return {music: 7, fx: 8, sensitivity: 5, runs: 0, best: 0, wins: 0, veteran: 0,
		medals: {lancer: 0, bastion: 0, kite: 0, pup: 0}};
};
type Profile = ReturnType<typeof blank>;
export const load = function () {
	const profile = blank();
	const valid = function (n: unknown, fallback = 0, max = 1e7) {
		return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max ? n : fallback;
	};
	try {
		const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
		if (saved && typeof saved === 'object') {
			for (const field of ['music', 'fx', 'sensitivity', 'runs', 'best', 'wins', 'veteran'] as const) {
				profile[field] = valid(Reflect.get(saved, field), profile[field], ['music', 'fx', 'sensitivity'].includes(field) ? 10 : 1e7);
			}
			if ('medals' in saved && saved.medals && typeof saved.medals === 'object') {
				const frames: Frame[] = ['lancer', 'bastion', 'kite'];
				for (const f of frames) profile.medals[f] = valid(Reflect.get(saved.medals, f));
			}
		}
	} catch { /* Private browsing can disallow persistent storage. */ }
	return profile;
};
export const save = function (profile: Profile) {
	try {
		localStorage.setItem(key, JSON.stringify(profile));
		return true;
	} catch { return false; }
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
	return save(profile);
};
