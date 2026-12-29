import { createSaveSlot } from '../../shared/save-slot';
import { chassis, roster } from './arsenal';
import { defaults } from './battle';

export const profile = function () {
	const storage = createSaveSlot('breakiron.pilot.v1');
	const settings = { volume: 8, music: 4, sensitivity: 5, invert: false, hints: true };
	const setup = { ...defaults };
	const records = { wins: 0, kills: 0, captures: 0, best: 0, medals: 0 };
	let warning = '';
	try {
		const raw = storage.read();
		if (raw !== null) {
			const data: unknown = JSON.parse(raw);
			if (!data || typeof data !== 'object') throw Error();
			const number = function (key: string, max = Number.MAX_SAFE_INTEGER, min = 0) {
				const value: unknown = Reflect.get(data, key);
				if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) throw Error();
				return value;
			};
			const flag = function (key: string) {
				const value: unknown = Reflect.get(data, key);
				if (typeof value !== 'boolean') throw Error();
				return value;
			};
			const rival = number('rival', roster.length - 1);
			if (!chassis.includes(rival)) throw Error();
			Object.assign(setup, { frame: number('frame', roster.length - 1), map: number('map', 2), mode: number('mode', 2),
				level: number('level', 2), rival, suit: number('suit', 33, 32) });
			Object.assign(settings, { volume: number('volume', 10), music: number('music', 10),
				sensitivity: number('sensitivity', 10, 1), invert: flag('invert'), hints: flag('hints') });
			Object.assign(records, { wins: number('wins'), kills: number('kills'), captures: number('captures'),
				best: number('best'), medals: number('medals', 511) });
		}
	} catch {
		storage.protect();
		warning = 'Save unavailable • session only';
	}
	return { setup, settings, records, get warning() { return warning; }, save() {
		warning = storage.write(JSON.stringify({ ...setup, ...settings, ...records })) ? '' :
			storage.changed ? 'Another tab saved • reload to sync' : 'Save unavailable • session only';
	} };
};
export type Profile = ReturnType<typeof profile>;
