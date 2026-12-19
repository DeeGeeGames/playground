import type { Battle, Unit } from './combat-types';
import { COLUMNS, ROWS, same } from './combat-map';
import { sections } from './combat-damage';
import { frameList, weapons } from './model';

const record = function (v: unknown): v is Record<string,unknown> {
	return v !== null && typeof v === 'object' && !Array.isArray(v);
};
const number = function (v: unknown, min = 0, max = 10000): v is number {
	return typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
};
const text = function (v: unknown): v is string { return typeof v === 'string' && v.length <= 1024; };
const list = function (v: unknown, check: (x: unknown) => boolean, max: number): v is unknown[] {
	return Array.isArray(v) && v.length <= max && v.every(check);
};
const member = function (v: unknown, choices: readonly string[]) { return text(v) && choices.includes(v); };
const side = function (v: unknown) { return member(v,['ally','enemy']); };
const hex = function (v: unknown) {
	return record(v) && number(v['x'],0,COLUMNS-1) && number(v['y'],0,ROWS-1);
};
const waypoint = function (v: unknown) {
	return record(v) && hex(v) && (v['entryFacing'] === undefined || number(v['entryFacing'],0,5));
};
const mode = function (v: unknown) { return member(v,['walk','run','hold','jump']); };
const weapon = function (v: unknown) { return text(v) && Object.hasOwn(weapons, v); };
const part = function (v: unknown) {
	return record(v) && number(v['maxArmor']) && number(v['armor'],0,v['maxArmor'])
		&& number(v['maxRear']) && number(v['rear'],0,v['maxRear']) && number(v['maxStructure'],1)
		&& number(v['structure'],0,v['maxStructure']) && list(v['crits'],text,32);
};
const mount = function (v: unknown) {
	return record(v) && weapon(v['weapon']) && member(v['section'],sections) && number(v['ammo'])
		&& typeof v['broken'] === 'boolean' && typeof v['fired'] === 'boolean';
};
const unit = function (v: unknown): v is Unit {
	if (!record(v) || !hex(v)) return false;
	const parts = v['parts'];
	return text(v['id']) && !!v['id'] && member(v['frame'],frameList) && text(v['pilot']) && number(v['portrait'])
		&& number(v['gunnery'],0,12) && number(v['piloting'],0,12) && list(v['loadout'],weapon,6) && number(v['condition'],1,100)
		&& side(v['side']) && number(v['facing'],0,5) && number(v['twist'],-1,1)
		&& ['dead','prone','unconscious','shutdown','powerDown','gathered'].every(key => typeof v[key] === 'boolean')
		&& (v['club'] === null || member(v['club'],['tree','limb']))
		&& number(v['injuries'],0,6) && number(v['kills']) && number(v['heat']) && number(v['heatGain'])
		&& record(parts) && Object.keys(parts).length === sections.length && sections.every(key => part(parts[key])) && list(v['mounts'],mount,6)
		&& mode(v['mode']) && number(v['distance']) && number(v['damage'])
		&& list(v['checks'],x => number(x,-1,99),64);
};
const shot = function (v: unknown) {
	return record(v) && (v['aimed'] === undefined || member(v['aimed'],sections))
		&& number(v['index'],0,5) && weapon(v['weapon']) && member(v['section'],sections)
		&& number(v['needed'],-10,12) && number(v['chance'],0,100) && text(v['reason']) && text(v['detail']);
};
const melee = function (v: unknown) {
	return record(v) && member(v['kind'],['kick','push','punch','club']) && number(v['damage'])
		&& number(v['needed'],-10,12) && number(v['chance'],0,100);
};
const impact = function (v: unknown) {
	return record(v) && text(v['target']) && number(v['needed'],-10,12) && number(v['chance'],0,100)
		&& number(v['damage']) && number(v['self']) && hex(v) && number(v['facing'],0,5)
		&& mode(v['mode']) && number(v['cost']) && list(v['path'],waypoint,32) && number(v['distance']) && number(v['heat']);
};
const order = function (v: unknown) {
	return record(v) && text(v['source']) && text(v['target']) && list(v['shots'],shot,6)
		&& (v['melee'] === null || melee(v['melee'])) && (v['arm'] === undefined || member(v['arm'],['LA','RA']));
};
const event = function (v: unknown) {
	return record(v) && member(v['kind'],['move','shot','strike','fall','kill','critical','heat'])
		&& text(v['source']) && text(v['target']) && (v['weapon'] === null || weapon(v['weapon']))
		&& (v['facing'] === undefined || number(v['facing'],0,5))
		&& (v['pushed'] === undefined || typeof v['pushed'] === 'boolean')
		&& (v['report'] === undefined || text(v['report']))
		&& (v['mount'] === undefined || number(v['mount'],0,5))
		&& (v['twist'] === undefined || number(v['twist'],-1,1))
		&& typeof v['hit'] === 'boolean' && number(v['damage']) && text(v['text'])
		&& list(v['path'],waypoint,32) && mode(v['mode']);
};
const tile = function (v: unknown) {
	return record(v) && hex(v) && (v['limb'] === undefined || typeof v['limb'] === 'boolean') && number(v['height'],-1,3)
		&& member(v['terrain'],['clear','woods','forest','water','rough','rock']);
};
const schema = function (v: unknown): v is Battle {
	return record(v) && number(v['seed'],0,0xffffffff) && member(v['biome'],['desert','marsh','tundra'])
		&& member(v['objective'],['destroy','capture','hold','assassinate']) && list(v['tiles'],tile,ROWS*COLUMNS)
		&& list(v['units'],unit,8) && number(v['round'],1,16) && number(v['limit'],1,16)
		&& member(v['phase'],['move','fire','physical','end']) && text(v['active']) && side(v['initiative'])
		&& list(v['queue'],text,8) && list(v['orders'],order,48) && list(v['log'],text,200)
		&& list(v['impacts'],p => record(p) && text(p['source']) && impact(p['impact']),4)
		&& list(v['events'],event,512) && (v['result'] === null || member(v['result'],['win','loss']))
		&& text(v['reason']) && hex(v['beacon']) && number(v['progress'],0,2) && v['required'] === 2 && text(v['vip']);
};

export const isBattle = function (v: unknown): v is Battle {
	if (!schema(v) || v.tiles.length !== ROWS * COLUMNS || v.round > v.limit) return false;
	if (!v.tiles.every((t,i) => t.x === i % COLUMNS && t.y === Math.floor(i / COLUMNS))) return false;
	const ids = new Set(v.units.map(u => u.id));
	if (ids.size !== v.units.length || !ids.has(v.vip) || new Set(v.queue).size !== v.queue.length) return false;
	if (v.units.some(u => u.mounts.length !== u.loadout.length || u.mounts.some((m,i) => m.weapon !== u.loadout[i]))) return false;
	const living = v.units.filter(u => !u.dead);
	if (living.some(u => living.some(d => d !== u && same(u,d)))) return false;
	if (!v.orders.every(o => ids.has(o.source) && ids.has(o.target))) return false;
	if (!v.impacts.every(p => ids.has(p.source) && ids.has(p.impact.target))) return false;
	if (v.result) return v.phase === 'end' && !v.queue.length && !v.active;
	return v.phase !== 'end' && v.queue[0] === v.active && v.queue.every(id => living.some(u => u.id === id));
};
