import { dossier, dossiers, flags, manifest, postsList, worlds } from './career-data';
import { arsenal, berths, channels, charterDays, deployable, drops, mass, sections, stockLimit, type Career, type Mech, type Pilot } from './career-sim';
import { frames } from './model';

const record = function (v: unknown): v is Record<string, unknown> {
	return typeof v === 'object' && v !== null && !Array.isArray(v);
};

const integer = function (v: unknown, min = 0, max = 1e9): v is number {
	return typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
};

const text = function (v: unknown): v is string {
	return typeof v === 'string' && v.length < 300;
};

const unique = function (list: unknown[]): boolean {
	return new Set(list).size === list.length;
};

const array = function <T>(v: unknown, check: (item: unknown) => item is T, max: number): v is T[] {
	return Array.isArray(v) && v.length <= max && v.every(check);
};

const member = function <T>(values: readonly T[]) {
	return function (v: unknown): v is T {
		return values.some(item => item === v);
	};
};

const pilotId = function (v: unknown): v is number {
	return integer(v, 0, dossiers.length - 1);
};

const worldId = function (v: unknown): v is number {
	return integer(v, 0, worlds.length - 1);
};

const validPilot = function (v: unknown): v is Pilot {
	if (!record(v) || !pilotId(v['id'])) return false;
	const base = dossier(v['id']);
	return integer(v['gunnery'], 2, base.gunnery) && integer(v['piloting'], 2, base.piloting)
		&& integer(v['xp']) && integer(v['kills']) && integer(v['sorties']) && integer(v['ready']);
};

const validMech = function (v: unknown): v is Mech {
	return record(v) && integer(v['id'], 1) && member(manifest)(v['frame'])
		&& (v['pilot'] === null || pilotId(v['pilot'])) && typeof v['active'] === 'boolean'
		&& integer(v['condition'], 0, 100) && array(v['loadout'], member(arsenal), 6) && v['loadout'].length > 0
		&& mass(v['loadout']) <= frames[v['frame']].capacity;
};

const validReport = function (v: unknown) {
	return v === null || (record(v) && typeof v['won'] === 'boolean' && text(v['status'])
		&& text(v['summary']) && array(v['changes'], text, 6));
};

const validState = function (v: unknown): v is Career {
	if (!record(v)) return false;
	const rep = v['rep'];
	const stories = v['stories'];
	return integer(v['day'], 1) && integer(v['funds'], -1000) && worldId(v['location']) && integer(v['nextId'], 1)
		&& array(v['owners'], member(flags), worlds.length) && v['owners'].length === worlds.length
		&& array(v['forts'], member([0, 1]), worlds.length) && v['forts'].length === worlds.length
		&& record(rep) && flags.every(flag => integer(rep[flag], -6, 6))
		&& integer(v['wins']) && integer(v['sorties'], v['wins']) && integer(v['kills']) && integer(v['taken'])
		&& array(v['sites'], worldId, worlds.length) && unique(v['sites'])
		&& array(v['fleet'], validMech, berths) && v['fleet'].length > 0
		&& array(v['pilots'], validPilot, berths) && array(v['lost'], pilotId, dossiers.length)
		&& array(v['posts'], member(postsList), postsList.length) && unique(v['posts'])
		&& array(v['stock'], member(arsenal), stockLimit) && array(v['log'], text, 24)
		&& member(sections)(v['panel']) && integer(v['selected'], 0, 32) && integer(v['slot'], 0, 5)
		&& integer(v['job'], 0, 2)
		&& (v['dispatch'] === null || member(channels)(v['dispatch'])) && integer(v['nextDispatch'], 1)
		&& record(stories) && channels.every(channel => integer(stories[channel]))
		&& typeof v['salvage'] === 'boolean' && (v['active'] === null || integer(v['active'], 0, 2))
		&& validReport(v['report']) && member(['running', 'scored', 'extended', 'broke'])(v['status'])
		&& text(v['notice']);
};

export const validCareer = function (v: unknown): v is Career {
	if (!validState(v)) return false;
	const pilots = v.pilots.map(p => p.id);
	const assigned = v.fleet.flatMap(m => m.pilot === null ? [] : [m.pilot]);
	if (!unique([...pilots, ...v.lost]) || !unique(assigned) || !assigned.every(id => pilots.includes(id))) return false;
	if (!unique(v.fleet.map(m => m.id)) || v.fleet.some(m => m.id >= v.nextId)
		|| v.fleet.filter(m => m.active).length > drops) return false;
	if (v.status !== 'broke' && !pilots.length) return false;
	if (v.status === 'running' && v.day > charterDays) return false;
	if (v.status === 'scored' && v.day !== charterDays + 1) return false;
	if (v.dispatch && (v.day < v.nextDispatch || v.active !== null || v.status === 'broke' || v.status === 'scored')) return false;
	if (v.active === null) return true;
	return (v.status === 'running' || v.status === 'extended') && v.report === null && deployable(v).length > 0;
};
