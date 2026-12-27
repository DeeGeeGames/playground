import { activeConfig, validCareer, type Career } from './career';
import { isBattle, type Battle } from './combat';
import type { Mix } from './audio';
import { createSaveSlot } from '../../shared/save-slot';

export interface Profile { career: Career; sortie: Battle | null }
export interface Preferences extends Mix { speed: number }

const matches = function (profile: Profile) {
	const {career, sortie} = profile;
	const config = activeConfig(career);
	if (!config || !sortie) return !config && !sortie;
	const roster = [...config.allies, ...config.enemies];
	return config.objective === sortie.objective && config.biome === sortie.biome &&
		roster.length === sortie.units.length && roster.every((d, i) => {
			const u = sortie.units[i];
			return u && d.id === u.id && d.frame === u.frame && d.pilot === u.pilot &&
				d.loadout.join() === u.loadout.join() && u.side === (i < config.allies.length ? 'ally' : 'enemy');
		});
};

export const isProfile = function (v: unknown): v is Profile {
	if (!v || typeof v !== 'object' || !('career' in v) || !('sortie' in v)) return false;
	const {career, sortie} = v;
	return validCareer(career) && (sortie === null || isBattle(sortie)) && matches({career, sortie});
};

const volume = function (n: unknown) { return typeof n === 'number' && n >= 0 && n <= 100; };
export const isPreferences = function (v: unknown): v is Preferences {
	return !!v && typeof v === 'object' && 'music' in v && volume(v.music)
		&& 'effects' in v && volume(v.effects) && 'speed' in v && typeof v.speed === 'number' && [1, 2, 4].includes(v.speed);
};

export const slot = function <T>(id: string, valid: (v: unknown) => v is T) {
	const storage = createSaveSlot('ash-meridian.v1.' + id);
	let error = '';
	let data: T | null = null;
	try {
		const raw = storage.read();
		if (raw !== null) {
			const value: unknown = JSON.parse(raw);
			if (valid(value)) data = value;
			else error = 'Invalid ' + id + ' save';
		}
	} catch { error = 'Cannot read ' + id + ' save'; }
	return {
		get error() { return error; },
		get value() { return data; },
		write(value: T | null) {
			data = value;
			const saved = storage.write(value === null ? null : JSON.stringify(value));
			error = saved ? '' : storage.changed ? 'Another tab changed ' + id + '. Reload to sync.'
				: 'Cannot save ' + id + ' on this device';
		},
	};
};
