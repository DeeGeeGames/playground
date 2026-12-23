import { newCampaign, routeError, type Campaign, type Difficulty, type Planet, type Size } from './campaign';
import { act, type Action, type Battle, type Hex, type Kind, type Shot, type Unit } from './combat';
import { parseCampaign } from './save';

export const kinds: Kind[] = ['frigate', 'cruiser', 'scout', 'titan'];
export type Modal = 'title' | 'settings' | 'credits' | 'replace' | 'leave' | 'menu' | 'help' | 'new' | 'log' | 'build' | 'deploy' | 'auto' | 'end' | 'result' | 'finish';
export type Mode = 'pointer' | 'pad' | 'keys' | 'touch';
export interface Animation {
	before: Battle;
	action: Action;
	elapsed: number;
	duration: number;
	impact: boolean;
	aimTime: number;
	fired: boolean;
}

// Duration in seconds. Firing and contact points are fractions of that duration.
export const salvo = { duration: 0.87, first: 0.04, interval: 0.042, impact: 0.36 } as const;

// Weapon time starts after a mech has turned to face its shot.
export const weaponTime = function (a: Animation) {
	return (a.elapsed - a.aimTime) / (a.duration - a.aimTime);
};

export const quantity = function (n: number, noun: string) {
	return n + ' ' + noun + (n === 1 ? '' : 's');
};

const file = 'keelstar.v1';
export const seed = function () {
	return Math.floor(Math.random() * 4294967296);
};
type StorageAccess = () => Pick<Storage, 'getItem' | 'setItem'>;
type Slot = 'empty' | 'failed' | 'campaign' | 'temporary';

export class Session {
	// Only used for the title artwork until a save loads or the player chooses Start.
	c: Campaign = newCampaign(25);
	slot: Slot = 'empty';
	id = 0;
	onTitle = true;
	lastHit: { shot: Shot; attacker: Unit; target: Unit } | null = null;
	from: number | null = null;
	cargo: Kind[] = [];
	modal: Modal | null = 'title';
	mode: Mode = 'pointer';
	focus = '';
	size: Size = this.c.size;
	difficulty: Difficulty = this.c.difficulty;
	sound = 2;
	music = 1;
	fast = false;
	saved = true;
	toast = '';
	toastTime = 0;
	time = 0;
	delay = 0;
	dirty = true;
	camera = { x: 0, y: 0, zoom: 1 };
	selected = -1;
	cursor: Hex = { q: 0, r: 0 };
	plan: Action | null = null;
	anim: Animation | null = null;
	get planet(): Planet {
		const p = this.c.planets[this.id];
		if (!p) throw Error('Planet missing');
		return p;
	}
	get origin() {
		return this.from === null ? null : this.c.planets[this.from];
	}
	get invasionSource() {
		return this.c.planets.find(p => p.owner === 0 && !routeError(this.c, p.id, this.id, p.roster));
	}
	get war() {
		return this.c.war;
	}
	get side() {
		return this.c.active === 0 ? 0 : 1;
	}
	get battle() {
		return this.war?.battle;
	}
	get unit() {
		return this.battle?.units[this.selected];
	}
	get ready() {
		return (
			!this.anim &&
			this.c.winner === null &&
			(this.battle ? this.battle.turn === this.side && this.battle.winner === null : this.c.active === 0)
		);
	}
	get preview() {
		const b = this.battle;
		return b && this.plan && this.plan.type !== 'fire' ? act(b, this.plan) : b;
	}
	get usingPad() {
		return this.mode === 'pad' || this.mode === 'keys';
	}
	get hasCampaign() {
		return this.slot === 'campaign' || this.slot === 'temporary';
	}
	// Never turn a read error into permission to write a new campaign.
	readSlot() {
		try {
			const raw = this.storage().getItem(file);
			if (raw === null) {
				this.slot = 'empty';
				return;
			}
			const campaign = parseCampaign(JSON.parse(raw));
			if (!campaign) {
				this.slot = 'failed';
				return;
			}
			this.c = campaign;
			this.id = campaign.war?.to ?? campaign.lastStand?.world ?? campaign.planets.find(p => p.owner === 0)?.id ?? 0;
			this.size = campaign.size;
			this.difficulty = campaign.difficulty;
			this.slot = 'campaign';
		} catch {
			this.slot = 'failed';
		}
	}
	save() {
		this.dirty = true;
		if (this.slot !== 'campaign') return;
		try {
			this.storage().setItem(file, JSON.stringify(this.c));
			this.saved = true;
		} catch {
			this.saved = false;
		}
	}
	savePreferences() {
		try {
			this.storage().setItem(file + '.prefs', JSON.stringify([this.sound, this.music, this.fast]));
		} catch {
			this.notice('Settings will last until you leave');
		}
	}
	constructor(private readonly storage: StorageAccess = () => localStorage) {
		this.readSlot();
		try {
			const values: unknown = JSON.parse(this.storage().getItem(file + '.prefs') ?? 'null');
			if (Array.isArray(values)) {
				const [s, m, f]: unknown[] = values;
				if (s === 0 || s === 1 || s === 2 || s === 3) this.sound = s;
				if (m === 0 || m === 1 || m === 2 || m === 3) this.music = m;
				this.fast = f === true;
			}
		} catch {
			/* Storage may be disabled. */
		}
	}
	notice(text: string, seconds = 2.6) {
		this.toast = text;
		this.toastTime = seconds;
		this.dirty = true;
	}
}
