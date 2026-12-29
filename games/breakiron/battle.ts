import { scale, seeking, spec, weight, weapons, type Gun } from './arsenal';
import { createGait, type Gait } from './gait';
import { makeMap, type Block } from './maps';
import { distance, heading, obstruction, wrap, type Point } from './spatial';

export const modes = ['Strike', 'Duel', 'Uplink'] as const;
export const difficulties = ['Cadet', 'Regular', 'Ace'] as const;
export interface Setup {
	frame: number;
	map: number;
	mode: number;
	level: number;
	rival: number;
	suit: number;
}
export const defaults: Setup = { frame: 14, map: 0, mode: 0, level: 1, rival: 24, suit: 32 };
export const objective = function (s: Setup) {
	return s.mode === 0 ? 'Clear three waves. Salvage wrecks to repair.' :
		s.mode === 1 ? 'Destroy or capture the rival mech.' : 'Spend 40 seconds inside the blue ring. Reinforcements keep coming.';
};

export class Unit {
	y = 0;
	vx = 0;
	vz = 0;
	vy = 0;
	yaw = 0;
	turnRemaining = 0;
	pitch = 0;
	hip = 0;
	readonly gait: Gait;
	hit = 0;
	kick = 0;
	hp: number;
	fuel: number;
	heat = 0;
	cooling = 0;
	overheated = false;
	cooldown = 0;
	active = 0;
	invulnerable = 0;
	reload = 0;
	slot = 0;
	charge = 0;
	jet = false;
	power = 0;
	steer: Point | undefined;
	think = 0;
	constructor(public id: number, public x: number, public z: number, public enemy = false) {
		this.gait = createGait(id, this);
		this.hp = this.data.hp;
		this.fuel = this.data.jets;
	}
	get data() { return spec(this.id); }
	get size() { return scale(this.id); }
	get radius() { return 1.85 * this.size; }
	get suit() { return weight(this.id) === 4; }
	get center() { return { x: this.x, y: this.y + 3.3 * this.size, z: this.z }; }
	get gun() { return this.data.guns[this.slot] ?? this.data.guns[0]; }
	get effect() { return this.active > 0 ? this.data.system : undefined; }
	get eligible() { return this.hp > 0 && !this.suit && (!this.enemy || this.hp <= this.data.hp * .5); }
}

export interface Shot extends Point {
	gun: Gun;
	source: Unit;
	origin: Point;
	tube: number;
	hostile: boolean;
	target: Unit | undefined;
	velocity: Point;
	power: number;
	life: number;
}
export interface Zone extends Point { type: 'mine' | 'slag' | 'repair'; hostile: boolean; life: number; power: number }
export type Cue = 'hit' | 'boom' | 'spark' | 'system' | 'step' | 'board' | 'repair' | 'eject' | 'heat' | 'jump' | 'ready' | 'swap' | 'launch';
export interface Event {
	kind: Cue;
	at: Point;
	color: number;
	size: number;
	gun?: Gun;
	end?: Point;
	rounds?: readonly Shot[];
	contact?: Point;
}

export class Battle {
	blocks: Block[];
	player: Unit;
	enemies: Unit[] = [];
	vacant: Unit[] = [];
	shots: Shot[] = [];
	zones: Zone[] = [];
	events: Event[] = [];
	time = 0;
	wave = 0;
	next = 0;
	intermission = false;
	held = 0;
	kills = 0;
	captures = 0;
	outcome: 'won' | 'lost' | null = null;
	finish = 0;
	noted = '';
	until = 0;
	target: Unit | undefined;
	seat: Unit | undefined;
	board = 0;
	release = false;
	suitReserve: Unit | undefined;
	lastEject = -10;
	marker = 0;
	blocked = 0;
	linkError = '';
	linkUntil = 0;
	hurt = 0;
	threat = 0;
	seed: number;
	constructor(readonly setup: Setup, seed = 1) {
		this.seed = seed;
		this.player = new Unit(setup.frame, 0, 60);
		this.blocks = makeMap(setup.map);
		this.spawn();
	}
	random() {
		this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
		return this.seed / 4294967296;
	}
	spawn() {
		this.wave++;
		const count = this.setup.mode === 0 ? this.wave : 1;
		const sites = [[0, -5], [-78, 0], [78, 0], [0, -78], [-78, -78], [78, -78], [0, 78], [-78, 78], [78, 78]] as const;
		for (let i = 0; i < count; i++) {
			const site = this.setup.mode === 1 ? sites[this.setup.map === 1 ? 2 : 1] : this.wave === 1 ? sites[0] : sites.filter(([x, z]) =>
				distance(this.player, { x, z }) > 46 && this.enemies.every(u => distance(u, { x, z }) > 32))
				.sort(([x, z], [a, b]) => distance(this.player, { x, z }) - distance(this.player, { x: a, z: b }))[0] ?? sites[3];
			const id = this.setup.mode === 1 ? this.setup.rival : this.wave === 1 ? 4 :
				this.wave === 3 && i === 0 ? this.setup.map === 2 ? 35 : 24 + Math.floor(this.random() * 8) :
				this.wave === 2 && i === 1 && this.setup.map === 1 ? 34 : Math.floor(this.random() * (this.wave === 2 ? 14 : 24));
			const bot = new Unit(id, site[0], site[1], true);
			bot.yaw = bot.hip = bot.gait.hip = heading(bot, this.player);
			bot.reload = this.setup.mode === 1 ? .85 : (this.wave === 1 ? 3 : 1.4) + i * .5;
			bot.y = this.wave === 1 ? 0 : 16;
			this.enemies.push(bot);
		}
		this.next = this.time + 12;
		if (this.wave > 1) this.notice(this.setup.mode === 2 ? 'Contact • reinforcements' : 'Wave 0' + this.wave + ' incoming');
	}
	notice(message: string, duration = 2.2) {
		this.noted = message;
		this.until = this.time + duration;
	}
	emit(kind: Cue, at: Point, color: number, size = 1, contact?: Point) {
		this.events.push({ kind, at: { x: at.x, y: at.y, z: at.z }, color, size, ...(contact && { contact }) });
	}
	aim(focus: boolean) {
		const p = this.player;
		let cost = Infinity;
		let best: Unit | undefined;
		for (const u of this.enemies) {
			if (u.hp <= 0 || u.effect === 'Veil') continue;
			const d = distance(p, u);
			const dx = Math.abs(wrap(heading(p, u) - p.yaw));
			const dy = Math.abs(Math.atan2(u.center.y - p.center.y, d) - p.pitch);
			const wide = focus && u.effect !== 'Foil';
			if (dx > (wide ? 1.28 : .066 + 1.8 / d) || dy > (wide ? .95 : .105 + 2.3 / d)) continue;
			const blocked = obstruction(p.center, u.center, this.blocks).block;
			if (blocked && p.gun !== 'mortar') continue;
			const score = dx + dy * .38 + d * .001 - (this.target === u && focus ? .3 : 0);
			if (score < cost) { best = u; cost = score; }
		}
		this.target = best;
	}
	seatTarget() {
		const p = this.player;
		return [...this.enemies, ...this.vacant]
			.filter(u => u.eligible && distance(u, p) <= 15 && Math.abs(u.y - p.y) < 9 && !obstruction(p.center, u.center, this.blocks).block)
			.sort((a, b) => Number(b.enemy) - Number(a.enemy) || distance(a, p) - distance(b, p))[0];
	}
	eject() {
		const old = this.player;
		old.charge = old.turnRemaining = 0;
		if (old.hp > 0) this.vacant.push(old);
		const suit = this.suitReserve ?? new Unit(this.setup.suit, old.x, old.z);
		suit.x = old.x;
		suit.z = old.z;
		suit.vx = suit.vz = suit.charge = suit.turnRemaining = 0;
		this.suitReserve = undefined;
		suit.y = Math.max(4, old.y + 3);
		suit.yaw = suit.hip = old.yaw;
		suit.pitch = old.pitch;
		suit.vy = 8;
		suit.invulnerable = this.time - this.lastEject > 8 ? (old.hp <= 0 ? 2.5 : 1.3) : 0;
		this.lastEject = this.time;
		this.player = suit;
		this.blocked = this.linkUntil = 0;
		this.target = undefined;
		this.board = 0;
		this.release = true;
		this.notice('Suit online • weaken to 50% • close to 15 m', 2);
		this.emit('eject', suit.center, 0x6eeeff);
	}
	boardSeat(unit: Unit) {
		if (unit.enemy) {
			this.captures++;
			unit.reload = unit.active = unit.heat = unit.charge = 0;
			unit.overheated = false;
			unit.invulnerable = 1.6;
			this.enemies = this.enemies.filter(u => u !== unit);
			unit.hp = Math.max(unit.hp, unit.data.hp * .68);
		} else this.vacant = this.vacant.filter(u => u !== unit);
		unit.enemy = false;
		unit.pitch = this.player.pitch;
		this.suitReserve = this.player;
		this.player = unit;
		this.blocked = this.linkUntil = 0;
		this.target = this.seat = undefined;
		this.board = 0;
		this.release = true;
		this.notice(unit.data.name + ' • control established');
		this.emit('board', unit.center, 0x42ffcf, 2);
	}
}

export const inRange = function (battle: Battle) {
	const p = battle.player, t = battle.target;
	if (!t || t.hp <= 0 || t.effect === 'Veil' || (t.effect === 'Foil' && seeking(p.gun)) || p.gun === 'mine' || p.gun === 'bomb') return false;
	const d = distance(t, p);
	return d <= weapons[p.gun].range && Math.abs(wrap(heading(p, t) - p.yaw)) <= .13 + t.radius / d
		&& Math.abs(Math.atan2(t.center.y - p.center.y, d) - p.pitch) < .16 + t.radius / d;
};
