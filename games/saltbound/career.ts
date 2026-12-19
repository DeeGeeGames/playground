import { validFireMode, validRack } from './systems';
import { chapterCount, choices } from './campaign';
import { validCompany, type Company } from './company';
import type { Frame, Gun, Loadout, Sim } from './types';

export const names = {
	light: 'Petrel',
	medium: 'Breakwater',
	heavy: 'Leviathan',
	boss: 'Flood engine',
	tank: 'Skiff',
	drone: 'Osprey',
	turret: 'Watchgun',
	tower: 'Relay',
};
export const gunList: Gun[] = ['rotary', 'laser', 'shotgun', 'railgun', 'plasma'];
export const chassis: Frame[] = ['medium', 'light', 'heavy'];
export const levels = ['Story', 'Pilot', 'Veteran'];
export const upgrades = ['armor', 'power', 'cooling'] as const;
export const available = function (n: number) {
	return gunList.slice(0, n < 1 ? 3 : n < 3 ? 4 : 5);
};
export interface Career {
	index: number;
	path: boolean[];
	scrap: number;
	kills: number;
	fit: Loadout;
}
export const newCareer = function (): Career {
	return {
		index: 0,
		path: [],
		scrap: 0,
		kills: 0,
		fit: { frame: 'medium', guns: ['rotary', 'laser'], armor: 0, power: 0, cooling: 0, difficulty: 1, ally: false },
	};
};
export const payout = function (sim: Sim) {
	return 4 + (sim.player.hp > sim.player.maxHp * 0.6 ? 1 : 0) + (sim.units.some((u) => u.team === 'ally' && u.hp > 0) ? 1 : 0);
};
export const reward = function (save: Career, sim: Sim) {
	save.scrap += payout(sim);
	save.kills += sim.kills;
	save.index++;
	save.fit.ally = save.index >= 2;
};
export const decide = function (save: Career, first: boolean) {
	if (!first && save.index === 5) save.scrap += 5;
	save.path.push(first);
};
export const pending = function (save: Career) {
	return Array.from(choices.keys())[save.path.length] === save.index ? choices.get(save.index) : undefined;
};
export interface Settings {
	music: number;
	sound: number;
	look: number;
	invert: boolean;
	rumble: boolean;
	holdThrottle?: boolean;
	lockArms?: boolean;
	difficulty: number;
}
export interface Profile {
	campaign: Career | null;
	company?: Company;
	best: number;
	settings: Settings;
}
const fresh = function (): Profile {
	return { campaign: null, best: 0, settings: { music: 65, sound: 80, look: 100, invert: false, rumble: true, difficulty: 1 } };
};
const key = 'saltbound:log:1';
const int = function (n: unknown, min = 0, max = 100): n is number {
	return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
};
const validProfile = function (data: unknown): data is Profile {
	if (!data || typeof data !== 'object' || !('campaign' in data) || !('best' in data) || !int(data.best, 0, 1e9) || !('settings' in data))
		return false;
	const s = data.settings;
	if (
		!s ||
		typeof s !== 'object' ||
		!(
			'music' in s &&
			int(s.music) &&
			'sound' in s &&
			int(s.sound) &&
			'look' in s &&
			int(s.look, 20, 200) &&
			'invert' in s &&
			typeof s.invert === 'boolean' &&
			(!('holdThrottle' in s) || typeof s.holdThrottle === 'boolean') &&
			(!('lockArms' in s) || typeof s.lockArms === 'boolean') &&
			'rumble' in s &&
			typeof s.rumble === 'boolean' &&
			'difficulty' in s &&
			int(s.difficulty, 0, 2)
		)
	)
		return false;
	if ('company' in data && !validCompany(data.company)) return false;
	const a = data.campaign;
	if (a === null) return true;
	if (
		!a ||
		typeof a !== 'object' ||
		!(
			'index' in a &&
			int(a.index, 0, chapterCount) &&
			'path' in a &&
			Array.isArray(a.path) &&
			a.path.every((v: unknown) => typeof v === 'boolean') &&
			'kills' in a &&
			int(a.kills, 0, 1000) &&
			'scrap' in a &&
			int(a.scrap, 0, 1000) &&
			'fit' in a
		)
	)
		return false;
	const index = a.index;
	if (
		a.path.length < Array.from(choices.keys()).filter((i) => i < index).length ||
		a.path.length > Array.from(choices.keys()).filter((i) => i <= index).length
	)
		return false;
	const fit = a.fit;
	return (
		!!fit &&
		typeof fit === 'object' &&
		(!('rack' in fit) || validRack(fit.rack)) &&
		(!('fireMode' in fit) || validFireMode(fit.fireMode)) &&
		!('livery' in fit || 'kit' in fit || 'wingVeteran' in fit) &&
		'armor' in fit &&
		int(fit.armor, 0, 3) &&
		'power' in fit &&
		int(fit.power, 0, 3) &&
		'cooling' in fit &&
		int(fit.cooling, 0, 3) &&
		'frame' in fit &&
		chassis.some((f) => f === fit.frame) &&
		'guns' in fit &&
		Array.isArray(fit.guns) &&
		fit.guns.length === 2 &&
		fit.guns.every((g: unknown) => available(index).some((v) => v === g)) &&
		'difficulty' in fit &&
		typeof fit.difficulty === 'number' &&
		'ally' in fit &&
		typeof fit.ally === 'boolean'
	);
};
export const logbook = function (store: () => Pick<Storage, 'getItem' | 'setItem'> = () => localStorage) {
	let data = fresh(),
		warning = '',
		raw: string | null = null;
	try {
		raw = store().getItem(key);
		if (raw) {
			const parsed: unknown = JSON.parse(raw);
			if (validProfile(parsed)) data = parsed;
			else warning = 'Unreadable log. Playing without saving.';
		}
	} catch {
		warning = 'Storage unavailable. Session only.';
	}
	const save = function () {
		if (warning) return;
		try {
			if (store().getItem(key) !== raw) {
				warning = 'Newer log in another tab. Reload to resume.';
				return;
			}
			const encoded = JSON.stringify(data);
			store().setItem(key, encoded);
			raw = encoded;
		} catch {
			warning = 'Save failed. Session only.';
		}
	};
	return { data, save, warning: () => warning };
};
