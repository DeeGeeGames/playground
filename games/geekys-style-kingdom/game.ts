import { Battle, type Effects, type Stage } from './battle';
import { clamp, distance, type Point } from './ink';
import { brushLock, key, names, newStyle, readSave, side, strand, teas, type Save, type Style, type Tea, type Tool } from './looks';
import type { Animal } from './critters';
import { createSound } from './sound';
import type { Dress } from './wardrobe';

export const rooms = { salon: 'Hair', dress: 'Outfits', tea: 'Tea time', friends: 'Friends', battle: 'Battle' };
export type Room = keyof typeof rooms;
export type Scene = Room | 'title';
const load = function() {
	try {
		return { data: readSave(), canSave: true };
	} catch {
		try {
			const broken = localStorage.getItem(key);
			if (broken === null) throw new Error('Cannot read local storage');
			localStorage.setItem(key + '.backup.' + Date.now(), broken);
			localStorage.removeItem(key);
			return { data: undefined, canSave: true };
		} catch {
			return { data: undefined, canSave: false };
		}
	}
};
export class Game {
	private readonly loaded = load();
	readonly save: Save = this.loaded.data ?? { style: newStyle(), friends: [], groomed: [], wins: 0, music: true, sound: true };
	continuing = !!this.loaded.data;
	canSave = this.loaded.canSave;
	readonly sound = createSound(this.save);
	readonly motion = this.save.style.locks.map(function() { return { sway: 0, velocity: 0 }; });
	readonly undo: Pick<Style, 'locks' | 'fringe' | 'clip'>[] = [];
	roomChange = true;
	petStroke = 0;
	scene: Scene = 'title';
	settings = false;
	fullscreenFailed = false;
	time = 0;
	pet: Animal = this.save.friends[0] ?? 'bunny';
	tool: Tool = 'brush';
	dye = this.save.style.fringe;
	tea: Tea = 'berry';
	pouring = 0;
	full = false;
	sipping = 0;
	hugging = false;
	happy = 0;
	pickup = 0;
	afterBattle = false;
	spell = 0;
	battle = new Battle(this.save.wins);
	pointer = { x: -1000, y: -1000 };
	drag = false;
	touched = false;
	lastPoint?: Point;
	guided = false;
	touchInput = false;
	mode: 'pointer' | 'pad' | 'keys' = 'pointer';
	space: Stage = { x: 0, y: 0, width: 1, height: 1 };
	notice = '';
	messageTime = 0;
	change = true;
	constructor(readonly burst: Effects['burst']) {}
	get play() { return this.sound.play; }
	get style() { return this.save.style; }
	get betweenMoves() { return this.scene === 'battle' && !this.settings && (this.battle.phase === 'rush' || !!this.battle.returning); }
	get friend() { return this.save.friends.includes(this.pet); }
	get groomed() { return this.save.groomed.includes(this.pet); }
	get active() { return !this.settings && this.scene !== 'title'; }
	get layout() {
		const { width, height, x, y } = this.space;
		const tall = this.scene === 'dress' || this.scene === 'title';
		const tea = this.scene === 'tea';
		const s = Math.min(width / (tea ? 650 : 550), height / (tall ? 820 : 550));
		return { x: x + width / 2, y: y + height / 2 + s * (tall ? -99 : 24), s };
	}
	at(x: number, y: number) {
		const h = this.layout;
		return { x: h.x + x * h.s, y: h.y + y * h.s };
	}
	persist() {
		if (!this.canSave) return;
		try {
			localStorage.setItem(key, JSON.stringify(this.save));
			this.continuing = true;
		} catch { this.canSave = false; }
		this.change = true;
	}
	say(line: string, duration = 2.3) {
		this.notice = line;
		this.messageTime = duration;
		this.change = true;
	}
	enter(room: Scene) {
		this.end();
		if (room === this.scene && room === 'battle') return;
		this.settings = this.guided = this.hugging = this.afterBattle = false;
		this.messageTime = this.pouring = this.sipping = this.pickup = this.happy = this.spell = 0;
		this.full = false;
		this.scene = room;
		this.roomChange = true;
		if (room === 'battle') this.battle = new Battle(this.save.wins);
		if (room === 'salon') this.tool = 'brush';
		this.change = true;
	}
	remember() {
		const { locks, fringe, clip } = this.style;
		this.undo.push({ locks: structuredClone(locks), fringe, clip });
		if (this.undo.length > 28) this.undo.shift();
	}
	restore() {
		const look = this.undo.pop();
		if (!look) return;
		Object.assign(this.style, look);
		this.dye = look.fringe;
		this.spell = .47;
		this.persist();
	}
	outfit(dress: Dress) {
		this.style.dress = dress;
		this.spell = .7;
		this.play('shine');
		this.burst(this.at(0, 154), 30);
		this.persist();
	}
	color(i: number) {
		this.dye = i;
		if (this.tool === 'dye') {
			this.say('Paint a streak or tap the bangs.');
			return;
		}
		this.remember();
		this.style.fringe = i;
		for (const lock of this.style.locks) lock.color = i;
		this.burst(this.at(0, -134), 19);
		this.play('shine');
		this.persist();
	}
	choose(tool: Tool) {
		this.tool = tool;
		this.messageTime = 0;
		if (tool === 'clip') {
			this.remember();
			this.style.clip = (this.style.clip + 1) % (3 + Math.min(3, this.save.wins));
			this.burst(this.at(106, -183), 11);
			this.play('shine');
			this.persist();
		}
	}
	select(pet: Animal) {
		if (this.sipping || this.pouring) return;
		this.pet = pet;
		this.messageTime = this.happy = 0;
		if (this.afterBattle && !this.friend) this.afterBattle = false;
		if (this.hugging && this.friend) this.pickup = .55;
		else this.hugging = false;
		this.change = true;
	}
	bond() {
		if (this.friend) return false;
		this.save.friends.push(this.pet);
		this.persist();
		return true;
	}
	care(action: 'pet' | 'brush' | 'hug' | 'praise') {
		const name = names[this.pet];
		const met = this.bond();
		if (action === 'hug') {
			this.hugging = !this.hugging;
			this.pickup = this.hugging ? .55 : 0;
			this.messageTime = 0;
			this.change = true;
		} else if (action === 'brush') {
			if (this.groomed) this.save.groomed = this.save.groomed.filter((a) => a !== this.pet);
			else this.save.groomed.push(this.pet);
			this.persist();
			this.say(this.groomed ? 'A little curl for ' + name + '!' : 'Silky smooth!');
		} else if (action === 'praise') {
			this.say('You did such a good job, ' + name + '!', 3.2);
		} else this.say(met ? name + ' is your new friend!' : name + ' loves that!');
		this.happy = action === 'praise' ? 2.2 : 1.25;
		this.play(action === 'brush' ? 'brush' : 'heart');
		if (this.hugging) {
			for (const dir of [-1, 1]) this.burst(this.at(dir * 106, 68), 7, true);
		} else this.burst(this.at(0, -72), 15, true);
	}
	pour(tea: Tea) {
		if (this.sipping || this.pouring) return;
		this.messageTime = 0;
		this.tea = tea;
		this.full = false;
		this.pouring = 1.58;
		this.play('pour');
		this.change = true;
	}
	sip() {
		if (!this.full || this.pouring || this.sipping) return;
		this.full = false;
		this.sipping = 2.2;
		this.play('sip');
		const favorite = teas[this.tea].animal === this.pet;
		const met = this.bond();
		this.say(names[this.pet] + (favorite ? ' loves ' + teas[this.tea].name.toLowerCase() + ' tea!' : met ? ' is your new friend!' : ' saved you a biscuit!'));
		this.burst(this.at(185, 67), favorite ? 25 : 10, true);
	}
	fight() {
		const fight = this.battle;
		switch (fight.phase) {
			case 'arrival':
				if (!this.save.friends.length) {
					this.enter('friends');
					this.say('Pet a friend, then head back to Battle!', 5);
				} else {
					fight.raiseShield();
					this.play('shine');
					this.spell = .75;
				}
				break;
			case 'shield': fight.fire(this.space, this); break;
			case 'ready': break;
			case 'won':
				this.enter('friends');
				this.afterBattle = true;
				this.pet = fight.lead;
				this.care('hug');
				break;
		}
		this.change = true;
	}
	touch(p: Point, first: boolean) {
		this.pointer = p;
		if (!this.active) return;
		const { x, y, s } = this.layout;
		const local = { x: (p.x - x) / s, y: (p.y - y) / s };
		if (this.scene === 'battle' && this.drag && !first && this.battle.phase === 'shield') {
			this.battle.fire(this.space, this, p, true);
			if (this.battle.phase !== 'shield' || this.battle.returning) this.change = true;
		}
		if (this.scene === 'friends' && this.drag && !first && !this.hugging && Math.abs(local.x) < 173 && local.y > -230 && local.y < 83) {
			const last = this.lastPoint ?? local;
			const travel = distance(last, local);
			if (travel > 5) {
				this.petStroke += travel;
				this.happy = 1.15;
				this.lastPoint = local;
				this.play('brush');
				this.burst(p, 1, true);
				if (this.petStroke >= 126 && !this.groomed) this.care('brush');
			}
		}
		if (first) {
			this.petStroke = 0;
			this.drag = true;
			this.touched = false;
			this.lastPoint = local;
			if (this.scene === 'tea') {
				if (this.full) this.sip();
				else this.pour(this.tea);
			}
			if (this.scene === 'battle') {
				if (this.battle.phase === 'shield') this.battle.fire(this.space, this, p);
				else if (this.battle.phase === 'ready') {
					const { home, scale } = this.battle.field(this.space);
					const hits = this.save.friends.map(function(a, i) {
						const { x, y } = home(i);
						return { a, d: distance(p, { x, y: y - 88 * scale }) };
					}).sort(function(a, b) { return a.d - b.d; });
					const best = hits[0];
					if (best && best.d < Math.max(24, scale * 124)) this.battle.charge(best.a, this.save.friends, this);
				} else if (this.battle.phase === 'won') this.fight();
				this.change = true;
			}
			if (this.scene === 'friends' && Math.abs(local.x) < 190 && Math.abs(local.y + 35) < 228) {
				this.care(this.hugging ? 'praise' : 'pet');
			}
		}
		if (this.scene !== 'salon' || !this.drag) return;
		const last = this.lastPoint ?? local;
		if (!first && distance(local, last) < 4) return;
		if (this.tool === 'clip') {
			if (first) this.choose('clip');
			return;
		}
		const dx = clamp(local.x - last.x, -38, 38);
		this.lastPoint = local;
		const hits = this.style.locks.map((lock, i) => {
			const u = clamp((local.y + 145) / (lock.length * (1 - .17 * lock.curl)));
			return { i, lock, d: distance(local, strand(i, lock, this.motion[i]?.sway ?? 0, u)) };
		}).filter(function(o) { return o.d < 57; }).sort(function(a, b) { return a.d - b.d; });
		const bangs = Math.abs(local.x) < 118 && local.y < -116 && local.y > -266;
		if (hits.length === 0 && !(bangs && (this.tool === 'dye' || this.tool === 'brush'))) return;
		if (!this.touched) this.remember();
		if (bangs && this.tool === 'dye') this.style.fringe = this.dye;
		if (bangs && this.tool === 'brush') {
			for (const i of [5, 11]) {
				const m = this.motion[i];
				if (m) m.velocity = clamp(m.velocity + dx * 11 + (first ? 205 : 0), -650, 650);
			}
		}
		for (const { i, lock } of hits.slice(0, this.tool === 'dye' ? 1 : 4)) {
			brushLock(lock, i, this.tool, this.dye, local, dx, !this.touched);
			const m = this.motion[i];
			if (m) m.velocity = clamp(m.velocity + dx * 10 + (!this.touched ? side(i) * 250 : 0), -660, 660);
		}
		if (!this.touched || this.tool === 'brush') this.play(this.tool === 'cut' ? 'snip' : this.tool === 'brush' ? 'brush' : 'shine');
		this.burst(p, this.touched ? 1 : 7);
		this.happy = .43;
		this.touched = this.change = true;
	}
	end() {
		if (this.touched) this.persist();
		this.drag = this.touched = false;
	}
	tick(dt: number) {
		if (this.settings) return;
		this.time += dt;
		for (const prop of ['messageTime', 'sipping', 'happy', 'pouring', 'pickup', 'spell'] as const) {
			if (!this[prop]) continue;
			this[prop] = Math.max(0, this[prop] - dt);
			if (!this[prop]) {
				if (prop === 'pouring') this.full = true;
				this.change = true;
			}
		}
		for (const m of this.motion) {
			m.velocity += (-118 * m.sway - 10 * m.velocity) * dt;
			m.sway += m.velocity * dt;
		}
		if (this.scene === 'battle') {
			const { phase, ice, returning } = this.battle;
			this.battle.tick(dt, this.space, this, () => {
				this.save.wins++;
				if (this.save.wins <= 3) {
					this.style.clip = this.save.wins + 2;
					for (const look of this.undo) look.clip = this.style.clip;
				}
				this.play('shine');
				this.persist();
			});
			if (returning !== this.battle.returning || phase !== this.battle.phase || (ice > 2) !== (this.battle.ice > 2)) this.change = true;
		}
	}
}
