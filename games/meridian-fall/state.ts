import { chapters, factions, hulls, type Skirmish, type Sortie, type Warship } from './campaign';
import type { Faction, Helm, Hull, Order, Power, Target, Vessel } from './types';

export type Device = 'keys' | 'pad' | 'touch';
export type Page = 'home' | 'briefing' | 'skirmish' | 'hangar' | 'controls' | 'settings' | 'credits'
	| 'squadron' | 'battle' | 'pause' | 'result' | 'retreat' | 'restart' | 'tactics';
export const difficulties = ['Cadet', 'Captain', 'Admiral'] as const;
export const views = ['Chase', 'Track', 'Tactical'] as const;
const systems: readonly Target[] = ['hull', 'weapons', 'shields', 'engines'];
const routing: readonly Power[] = ['balanced', 'weapons', 'shields', 'engines'];
const orders: readonly Order[] = ['focus', 'escort', 'hold', 'free'];
export const formations = { focus: 'Focus fire', escort: 'Form up', hold: 'Hold', free: 'Hunt' };

export const next = function <T>(values: readonly T[], current: T, delta = 1) {
	return values[(values.indexOf(current) + delta + values.length) % values.length] ?? current;
};
export const count = function (n: number) { return String(n).padStart(2, '0'); };
export const duration = function (n: number) { return count(Math.floor(n / 60)) + ':' + count(Math.floor(n % 60)); };
export const pct = function (n: number) { return Math.round(n * 100) + '%'; };

interface Profile {
	completed: number;
	record: number;
	difficulty: typeof difficulties[number];
	music: number;
	sound: number;
	invert: boolean;
	sensitivity: number;
}

const slot = 'deegee.meridian-fall.v1';
const bounded = function (v: unknown, max: number, fallback = 0) {
	return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : fallback;
};
const defaults: Profile = { completed: 0, record: 0, difficulty: 'Captain', music: 5, sound: 7, invert: false, sensitivity: 5 };
const load = function () {
	const source = localStorage.getItem(slot);
	if (!source) return defaults;
	const data: unknown = JSON.parse(source);
	if (!data || typeof data !== 'object' || !('completed' in data)) throw new Error('Unknown flight log');
	return {
		completed: bounded(data.completed, chapters.length),
		record: 'record' in data ? bounded(data.record, 1e6) : 0,
		difficulty: difficulties.find(d => 'difficulty' in data && d === data.difficulty) ?? defaults.difficulty,
		music: 'music' in data ? bounded(data.music, 10, 5) : 5,
		sound: 'sound' in data ? bounded(data.sound, 10, 7) : 7,
		invert: 'invert' in data && data.invert === true,
		sensitivity: 'sensitivity' in data ? bounded(data.sensitivity, 10, 5) : 5,
	};
};

export class Game {
	page: Page = 'home';
	device: Device = matchMedia('(pointer:coarse)').matches ? 'touch' : 'keys';
	row = 0;
	notice = '';
	choice = 0;
	squadron: readonly Warship[] | undefined;
	draft: Warship[] = [];
	help = 0;
	sector = 0;
	faction: Faction = 'union';
	hull: Hull = 'cruiser';
	skirmish: Skirmish = { mode: 'Squadron', ship: 'cruiser', rival: 'cruiser', faction: 'union', enemy: 'crown', sector: 0 };
	isStory = true;
	sortie: Sortie | undefined;
	camera: typeof views[number] = 'Chase';
	orbit = { yaw: 0, pitch: 0 };
	input: Helm = { turn: 0, pitch: 0, throttle: 0, fire: false, torpedo: false, boost: false, ability: false };
	prefs = { ...defaults };
	saved = true;
	get player() { return this.sortie?.battle.ships.find(s => s.id === this.sortie?.battle.player); }
	get target() { return this.sortie?.battle.ships.find(s => s.id === this.player?.target); }
	get mission() {
		const mission = chapters[this.choice];
		if (!mission || !this.squadron) return mission;
		return { ...mission, fleet: { faction: mission.fleet.faction, hulls: this.squadron } };
	}
	get budget() { return chapters[this.choice]?.fleet.hulls ?? []; }
	constructor() {
		try { this.prefs = { ...load() }; } catch { this.saved = false; }
		this.choice = Math.min(this.prefs.completed, chapters.length - 1);
	}
	save() {
		if (!this.saved) return;
		try {
			const current = load();
			this.prefs.completed = Math.max(current.completed, this.prefs.completed);
			this.prefs.record = Math.max(current.record, this.prefs.record);
			localStorage.setItem(slot, JSON.stringify(this.prefs));
		} catch { this.saved = false; }
	}
	show(page: Page, row = 0) {
		this.row = row;
		this.page = page;
		if (page !== 'battle') this.input.ability = false;
	}
	cycleFlag(delta: number) {
		this.faction = next(factions, this.faction, delta);
	}
	cycleHull(delta: number) {
		this.hull = next(hulls, this.hull, delta);
	}
	select(ship: Vessel) {
		const b = this.sortie?.battle;
		if (!b || !this.player || ship.hp <= 0 || ship === this.player) return;
		if (ship.side === 'fleet') {
			b.player = ship.id;
			b.auto = true;
			this.orbit = { yaw: 0, pitch: 0 };
		} else if (ship.side === 'enemy') {
			this.player.target = ship.id;
		}
	}
	command(action: string, delta = 1) {
		const b = this.sortie?.battle;
		const p = this.player;
		if (!p || !b) return;
		const ships = b.ships.filter(s => s.hp > 0);
		switch (action) {
			case 'target': this.select(next(ships.filter(s => s.side === 'enemy' && (s.faction !== 'choir' || s.active <= 0)), this.target ?? p, delta)); break;
			case 'transfer': this.select(next(ships.filter(s => s.side === 'fleet'), p, delta)); break;
			case 'order': b.order = next(orders, b.order, delta); break;
			case 'system': b.system = next(systems, b.system, delta); break;
			case 'power': p.power = next(routing, p.power, delta); break;
			case 'repair': p.repair = next(routing, p.repair, delta); break;
			case 'auto': b.auto = !b.auto; break;
			case 'camera': this.camera = next(views, this.camera, delta); this.orbit = { yaw: 0, pitch: 0 }; break;
			case 'ability': this.input.ability = true; break;
			case 'pause': this.show('pause'); break;
			case 'tactics': this.show('tactics'); break;
		}
	}
}
