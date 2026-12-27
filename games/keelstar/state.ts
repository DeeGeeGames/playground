import { createSaveSlot } from '../../shared/save-slot';
import { newCampaign, routeError, type Campaign, type Difficulty, type Planet, type Size } from './campaign';
import { act, stats, type Action, type Battle, type Hex, type Kind, type Shot, type Theater, type Unit } from './combat';
import { parseCampaign } from './save';

export const kinds: Kind[] = ['frigate', 'cruiser', 'scout', 'titan'];

// Four slots and two classes per theater give at most six distinct formations.
const formations = function (wing: Kind[]): Kind[][] {
	if (wing.length < 2) return [wing];
	return Array.from(new Set(wing)).sort().flatMap(first => {
		const rest = wing.slice();
		rest.splice(rest.indexOf(first), 1);
		return formations(rest).map(line => [first, ...line]);
	});
};

export type Modal = 'title' | 'settings' | 'credits' | 'replace' | 'rematch' | 'leave' | 'menu' | 'help' | 'new' | 'log' | 'build' | 'deploy' | 'auto' | 'end' | 'result' | 'finish';
export type Mode = 'pointer' | 'pad' | 'keys' | 'touch';
export interface Animation {
	before: Battle;
	action: Action;
	elapsed: number;
	duration: number;
	impact: boolean;
	aimTime: number;
	fired: boolean;
	travel: 'march' | 'boost' | null;
}

// Duration in seconds. Firing and contact points are fractions of that duration.
export const salvo = { duration: 0.87, first: 0.04, interval: 0.042, impact: 0.36 } as const;
export const landing = { stagger: 0.085, fall: 0.47, settle: 0.32 } as const;
export const boostContact = 0.77;
// Start after the turn, then use the same planted steps for art and sound.
export const strides = function (progress: number) {
	return Math.min(1, Math.max(0, (progress - 0.15) / 0.72)) * 4;
};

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
	private readonly checkpoint: ReturnType<typeof createSaveSlot>;
	get changedElsewhere() { return this.checkpoint.changed; }
	// Only used for the title artwork until a save loads or the player chooses Start.
	c: Campaign = newCampaign(25);
	slot: Slot = 'empty';
	id = 0;
	onTitle = true;
	lastHit: { shot: Shot; attacker: Unit; target: Unit } | null = null;
	from: number | null = null;
	manifest: { kind: Kind; aboard: boolean }[] = [];
	modal: Modal | null = 'title';
	mode: Mode = 'pointer';
	focus = '';
	size: Size = this.c.size;
	difficulty: Difficulty = this.c.difficulty;
	sound = 2;
	music = 1;
	fast = false;
	delegateSafe = false;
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
	descent: number | null = null;
	get planet(): Planet {
		const p = this.c.planets[this.id];
		if (!p) throw Error('Planet missing');
		return p;
	}
	get origin() {
		return this.from === null ? null : this.c.planets[this.from];
	}
	get cargo() {
		return this.manifest.filter(u => u.aboard).map(u => u.kind);
	}
	cycleFormation(theater: Theater) {
		const wing = this.manifest.filter(u => stats[u.kind].theater === theater);
		const slots = wing.filter(u => u.aboard);
		const options = formations(slots.map(u => u.kind));
		const index = options.findIndex(order => order.every((k, i) => k === slots[i]?.kind));
		const next = options[(index + 1) % options.length];
		if (!next) return;
		for (const [i, kind] of next.entries()) {
			const slot = slots[i];
			if (slot) slot.kind = kind;
		}
		// Put this wing's reserves behind the new formation. Reserves in
		// the other theater must still return to their original slots.
		const reserves = wing.filter(u => !u.aboard);
		this.manifest = [...this.manifest.filter(u => !reserves.includes(u)), ...reserves];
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
			const raw = this.checkpoint.read();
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
		this.saved = this.checkpoint.write(JSON.stringify(this.c));
	}
	savePreferences() {
		try {
			this.storage().setItem(file + '.prefs', JSON.stringify([this.sound, this.music, this.fast, this.delegateSafe]));
		} catch {
			this.notice('Settings will last until you leave');
		}
	}
	constructor(private readonly storage: StorageAccess = () => localStorage) {
		this.checkpoint = createSaveSlot(file, storage);
		this.readSlot();
		try {
			const values: unknown = JSON.parse(this.storage().getItem(file + '.prefs') ?? 'null');
			if (Array.isArray(values)) {
				const [s, m, f, delegate]: unknown[] = values;
				if (s === 0 || s === 1 || s === 2 || s === 3) this.sound = s;
				if (m === 0 || m === 1 || m === 2 || m === 3) this.music = m;
				this.fast = f === true;
				this.delegateSafe = delegate === true;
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
