import { specs } from './armory';
import { clamp, range } from './sim-space';
import type { createBattle } from './sim';
import type { Battle, Order, Point, Unit } from './types';

export type Screen = { x: number; y: number };
export type Hit = Screen & { w: number; h: number; key: string };
export const letters = ['A', 'B', 'C'];
export const squads = ['Alpha', 'Bravo', 'Charlie', 'Guard'];
export const orderInfo = function(b: Battle, order: Order): { title: string; at?: Point | undefined } {
	switch (order.type) {
		case 'move': return { title: 'Advance', at: order.point };
		case 'hold': return { title: 'Hold position', at: order.point };
		case 'capture': {
			const sector = b.sectors[order.sector];
			const staging = b.mode === 'Breakthrough' && order.sector !== b.stage;
			return { title: (staging ? 'Stage at ' : 'Secure ') + (sector?.name ?? ''), at: sector };
		}
		case 'attack': {
			const target = b.units.find(u => u.id === order.target && u.hp > 0);
			return { title: target ? 'Attack ' + specs[target.kind].name : 'Target down', at: target };
		}
		case 'auto': return { title: 'Free orders' };
	}
};
export const distance = function(a: Screen, b: Screen) { return Math.hypot(a.x - b.x, a.y - b.y); };
export const screen = function(w: number, h: number) { return { x: w, y: h }; };

export class Command {
	readonly world;
	readonly battle: Battle;
	width = innerWidth;
	height = innerHeight;
	cursor = screen(this.width / 2, this.height / 2);
	box: Screen | null = null;
	hits: Hit[] = [];
	center = { x: 0, z: 0 };
	zoom = 1;
	selected: number[] = [];
	icons: (Screen & { unit: Unit })[] = [];
	paused = true;
	slow = false;
	planning = true;
	chase = false;
	cameraUnit: Unit | undefined;
	// Both views share the first 1.1 seconds. Only the cockpit needs the final push.
	private flightTime = 0;
	private get arrival() { return this.chase ? 1.1 : 1.6; }
	get descent() { return Math.min(1, this.flightTime / 1.1); }
	get boarding() { return Math.max(0, (this.flightTime - 1.1) / .5); }
	// Conceal the exterior/interior swap as the camera passes through the hull.
	get hullFade() { return clamp(1.25 - Math.abs(this.boarding - .72) * 6, 0, 1); }
	get inFlight() { return this.flightTime > 0 && this.flightTime < this.arrival; }
	combatZoom = 0;
	get optics() { return this.combatZoom > 0 || this.battle.control.sights; }
	get opticsScale() { return this.combatZoom === 2 ? .2 : this.optics ? .4 : 1; }
	align = false;
	kills = 0;
	orders = 0;
	hitTime = -1;
	notice = '';
	noticeLife = 0;
	readonly sound;

	constructor(world: Awaited<ReturnType<typeof createBattle>>, sound: () => void) {
		this.world = world;
		this.battle = world.battle;
		this.sound = sound;
		const starter = this.friendlies.find(u => u.kind === 'vanguard' && u.squad === 1);
		if (starter) this.selected = [starter.id];
	}
	get pilot() { return this.battle.units.find(u => u.id === this.battle.pilot); }
	get friendlies() { return this.battle.units.filter(u => !u.team && u.hp > 0); }
	get lead() { return this.battle.units.find(u => u.id === this.selected[0]); }
	get scale() {
		// Leave room for the planning banner and action strip above and below the front.
		const height = Math.max(this.height * .7, this.height - (this.height < 435 ? 112 : 152));
		return Math.min(this.width - 16, height) * this.zoom / (2 * this.battle.terrain.map.boundary);
	}
	get rate() { return this.paused ? 0 : this.slow ? .25 : 1; }
	get hover() {
		const cursor = this.cursor;
		let pick: Unit | undefined;
		let best = 17;
		for (const icon of this.icons) {
			const d = distance(icon, cursor);
			if (d < best) { best = d; pick = icon.unit; }
		}
		return pick;
	}
	get sector() {
		return this.battle.sectors.findIndex(s => distance(this.project(s), this.cursor) < Math.max(19, 65 * this.scale));
	}
	project(p: Point) {
		return screen(this.width * .5 + (p.x - this.center.x) * this.scale, this.height * .5 + (p.z - this.center.z) * this.scale);
	}
	unproject(p: Screen) {
		return { x: this.center.x + (p.x - this.width * .5) / this.scale, z: this.center.z + (p.y - this.height * .5) / this.scale };
	}
	pan(x: number, y: number) {
		const edge = this.battle.terrain.map.boundary;
		this.center.x = clamp(this.center.x + x / this.scale, -edge, edge);
		this.center.z = clamp(this.center.z + y / this.scale, -edge, edge);
	}
	magnify(factor: number, anchor = this.cursor) {
		const before = this.unproject(anchor);
		this.zoom = clamp(this.zoom * factor, .83, 7 * this.battle.terrain.map.boundary / 600);
		const after = this.project(before);
		this.pan(after.x - anchor.x, after.y - anchor.y);
	}
	markers() {
		// Fan out stacked contacts, retaining a line to the actual position.
		this.icons = this.battle.units.filter(u => u.hp > 0).map(u => ({ unit: u, ...this.project(u) }));
		const gap = this.width < 650 || this.height < 470 ? 18 : 24;
		for (let k = 0; k < 6; k++) {
			for (const icon of this.icons) {
				for (const other of this.icons) {
					if (icon === other) break;
					if (Math.abs(other.x - icon.x) >= gap || Math.abs(other.y - icon.y) >= gap) continue;
					const d = distance(other, icon);
					if (d >= gap) continue;
					const f = (gap - d) * .5;
					const dx = d ? (other.x - icon.x) * f / d : f;
					const dy = d ? (other.y - icon.y) * f / d : 0;
					other.x += dx;
					other.y += dy;
					icon.x -= dx;
					icon.y -= dy;
				}
			}
		}
	}
	focus(unit: Unit) {
		const pos = this.project(unit);
		if (pos.x < 35 || pos.x > this.width - 35 || pos.y < 85 || pos.y > this.height - 115) {
			this.center = { x: unit.x, z: unit.z };
		}
		this.markers();
		const marker = this.icons.find(i => i.unit === unit) ?? this.project(unit);
		this.cursor = screen(marker.x, marker.y);
	}
	say(text: string) {
		this.notice = text;
		this.noticeLife = 2.5;
	}
	squad(index: number) {
		const members = this.friendlies.filter(u => u.squad === index);
		const leader = members[0];
		if (!leader) { this.say('No active units'); return; }
		this.selected = members.map(u => u.id);
		this.focus(leader);
	}
	cycle(delta: number) {
		const units = this.friendlies;
		const current = units.findIndex(u => u.id === this.selected[0]);
		const unit = units[(Math.max(0, current) + delta + units.length) % units.length];
		if (!unit) return;
		this.selected = [unit.id];
		this.focus(unit);
	}
	selectBox(start: Screen, end: Screen, add: boolean) {
		const ids = this.icons.filter(i => !i.unit.team && (i.x - start.x) * (i.x - end.x) <= 0 && (i.y - start.y) * (i.y - end.y) <= 0).map(i => i.unit.id);
		this.selected = add ? [...new Set([...this.selected, ...ids])] : ids;
	}
	issue(order: Order) {
		const mobile = order.type === 'move' || order.type === 'capture';
		const units = this.friendlies.filter(u => this.selected.includes(u.id) && !(mobile && u.kind === 'turret'));
		if (!units.length) { this.say(this.selected.length ? 'Fixed turret · select a hostile' : 'Select a friendly unit'); return; }
		this.world.issue(units.map(u => u.id), order);
		this.orders++;
		this.say(orderInfo(this.battle, order).title + '  /  ' + units.length + ' assigned');
	}
	click(add: boolean, forceOrder: boolean) {
		const unit = this.hover;
		if (unit && !unit.team && !forceOrder) {
			this.selected = !add ? [unit.id] : this.selected.includes(unit.id)
				? this.selected.filter(id => id !== unit.id) : [...this.selected, unit.id];
		} else if (unit?.team) this.issue({ type: 'attack', target: unit.id });
		else if (this.sector >= 0) this.issue({ type: 'capture', sector: this.sector });
		else {
			const point = this.unproject(this.cursor);
			if (Math.max(Math.abs(point.x), Math.abs(point.z)) > this.battle.terrain.map.boundary) this.say('Outside combat area');
			else this.issue({ type: 'move', point });
		}
		this.sound();
	}
	transfer() {
		const b = this.battle;
		const old = this.pilot;
		this.hitTime = -1;
		this.align = false;
		this.combatZoom = 0;
		b.control.sights = false;
		this.box = null;
		if (b.pilot !== null) {
			b.pilot = null;
			if (old && old.hp > 0) {
				this.selected = [old.id];
				this.focus(old);
				this.say(old.name + '  /  Crew in control');
			} else {
				this.paused = true;
				this.selected = [];
				this.cycle(0);
				this.say('Unit lost  /  Select another unit');
			}
			return;
		}
		const u = this.lead;
		if (!u || u.hp <= 0) { this.say('Select a friendly unit'); return; }
		this.cameraUnit = u;
		b.pilot = u.id;
		if (u.kind === 'soldier') {
			b.control.weapon = u.equipped;
			u.sights = u.lock = 0;
			u.lockId = null;
		}
		b.control.yaw = u.yaw;
		b.control.pitch = u.pitch;
		if (this.planning) { this.paused = false; this.planning = false; }
		this.noticeLife = 0;
	}
	action(key: string) {
		const unit = this.pilot;
		this.sound();
		if (key === 'toggle') this.transfer();
		else if (key === 'pause') { this.paused = !this.paused; this.planning = false; }
		else if (key === 'slow') { this.slow = this.paused || !this.slow; this.paused = false; this.planning = false; }
		else if (unit) {
			if (key === 'view') {
				const settled = this.flightTime === this.arrival;
				this.chase = !this.chase;
				if (settled) this.flightTime = this.arrival;
			}
			if (key === 'optics') this.combatZoom = (this.combatZoom + 1) % 3;
			if (key === 'center' && unit.kind === 'soldier') {
				const input = this.battle.control;
				input.weapon = input.weapon === 0 ? 1 : 0;
			}
			if (unit.kind === 'heli' || unit.kind === 'soldier' || unit.kind === 'turret') return;
			if (key === 'align') this.align = true;
			if (key === 'center') { this.battle.control.yaw = unit.hull; this.battle.control.pitch = 0; }
		} else {
			switch (key) {
				case 'prev': this.cycle(-1); break;
				case 'next': this.cycle(1); break;
				case 'group': this.squad(this.hover?.team === 0 ? this.hover.squad : this.lead?.squad ?? 1); break;
				case 'left': case 'right': this.squad(((this.lead?.squad ?? 1) + (key === 'left' ? 2 : 1)) % 3); break;
				case 'one': case 'two': case 'three': this.squad(['one', 'two', 'three'].indexOf(key)); break;
				case 'in': case 'out': this.magnify(key === 'in' ? 1.45 : 1 / 1.45); break;
				case 'clear': this.selected = []; break;
				case 'secure':
					if (this.sector >= 0) this.issue({ type: 'capture', sector: this.sector });
					else this.say('Place the cursor inside a sector');
					break;
				case 'a': case 'b': case 'c': this.issue({ type: 'capture', sector: ['a', 'b', 'c'].indexOf(key) }); break;
				case 'auto': this.issue({ type: 'auto' }); break;
				case 'hold':
					for (const u of this.friendlies.filter(u => this.selected.includes(u.id))) {
						this.world.issue([u.id], { type: 'hold', point: { x: u.x, z: u.z } });
					}
					if (this.selected.length) { this.orders++; this.say('Hold position'); }
					else this.say('Select a friendly unit');
					break;
			}
		}
	}
	reconcile(dt: number) {
		this.noticeLife -= dt;
		const b = this.battle;
		if (b.pilot !== null && (this.pilot?.hp ?? 0) <= 0) this.transfer();
		// Use real time so tactical pause and slow motion never stall the camera.
		this.flightTime = clamp(this.flightTime + (b.pilot === null ? -dt * (1.1 / .8) : dt), 0, this.arrival);
		if (!this.descent) this.cameraUnit = undefined;
		this.selected = this.selected.filter(id => b.units.some(u => u.id === id && u.hp > 0));
	}
	orderText(unit: Unit) {
		const { title, at } = orderInfo(this.battle, unit.order);
		return title + (at ? '  ·  ' + Math.round(range(unit, at)) + ' m' : '');
	}
}
