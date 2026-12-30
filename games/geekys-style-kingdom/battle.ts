import { clamp, distance, mix, type Point } from './ink';
import { tip } from './geeky';
import type { Animal } from './critters';
import type { Cue } from './sound';

export interface Stage extends Point { width: number; height: number }
export interface Effects {
	play: (cue: Cue) => void;
	burst: (where: Point, count: number, hearts?: boolean) => void;
}
export const rivals = [
	{ name: 'Miss Sundae', line: 'That hair? My whisk could do better!', gift: 'a star pin' },
	{ name: 'Choco Chip', line: 'Scram, fuzzballs! This town is mine!', gift: 'a seafoam bow' },
	{ name: 'Queen Bramble', line: 'Your tea parties are for babies!', gift: 'a royal crown' },
] as const;
export const powers = { bunny: 'Bunny bounce', fox: 'Fox fire', bear: 'Bear quake', squirrel: 'Acorn storm' };
export const perks = { bunny: 'Slow time', fox: 'Burn a star', bear: 'Block icing', squirrel: 'Free return' };
export const colors = { bunny: '#ff90ce', fox: '#ff923f', bear: '#50ccff', squirrel: '#b797ff' };
type Phase = 'arrival' | 'shield' | 'ready' | 'rush' | 'won';
const beats = [0, 1, 2, 3, 4];

export class Battle {
	phase: Phase = 'arrival';
	round = 0;
	clock = 0;
	ice = 0;
	stain = 0;
	beam = 0;
	aim: Point = { x: 0, y: 0 };
	returning: { from: Point; to: Point; time: number } | undefined;
	impact = 0;
	shields: number[] = [];
	lead: Animal = 'bunny';
	team: Animal[] = [];
	readonly variant: number;
	readonly rival: typeof rivals[number];
	constructor(wins: number) {
		this.variant = wins % rivals.length;
		this.rival = rivals[this.variant] ?? rivals[0];
	}
	get rounds() { return 2 + this.variant; }
	get travel() { return 2.45 - .2 * this.variant; }
	get cast() { return Math.max(this.impact, Math.min(1, this.beam * 8)); }
	get magic() { return this.phase === 'arrival' ? 0 : this.round === 0 && this.phase === 'shield' ? clamp(this.clock * 1.8) : 1; }
	field(stage: Stage) {
		const { x, y, width: w, height: h } = stage;
		const narrow = w < h * 1.08;
		const scale = Math.min(w / (narrow ? 965 : 1490), h / (narrow ? 1420 : 890));
		const size = Math.min(w / (narrow ? 770 : 1130), h / (narrow ? 945 : 630));
		const player = { x: x + w * (narrow ? .29 : .215), y: y + h * (narrow ? 1.01 : .94) - 495 * scale };
		const bob = Math.sin(this.clock * 2.5) * 12;
		const boss = {
			x: x + w * (narrow ? .68 : .757) + this.impact * size * 37,
			y: y + h * (narrow ? .274 : .43) + size * bob,
		};
		const end = tip(this.cast, this.magic);
		const from = { x: player.x + scale * end.x, y: player.y + scale * end.y };
		const target = { x: player.x, y: player.y - 95 * scale };
		const u = clamp((this.ice - 2) / this.travel);
		const shot = mix({ x: boss.x - 145 * size, y: boss.y }, target, u);
		shot.y -= Math.sin(Math.PI * u) * size * 82;
		const home = function(i: number) {
			return {
				x: player.x + scale * ((narrow ? -136 : 45) + i * 151),
				y: player.y + scale * (500 + (i % 2) * 44),
			};
		};
		const orbs = this.shields.map((id) => {
			const fraction = (id + .5) / (3 + this.variant);
			const angle = (narrow ? .18 : .57) * Math.PI + fraction * Math.PI * (narrow ? .87 : .86)
				+ Math.sin(this.clock * 1.7 + id) * .07;
			return { x: boss.x + Math.cos(angle) * size * 224, y: boss.y + Math.sin(angle) * size * 218, id };
		});
		return { player, scale, boss, size, from, orbs, shot, target, home };
	}
	raiseShield() {
		this.phase = 'shield';
		this.clock = this.ice = this.stain = 0;
		this.shields = beats.slice(0, 3 + this.variant);
		if (this.round > 0 && this.lead === 'fox') this.shields.shift();
		if (this.round > 0 && this.lead === 'squirrel') this.ice = 2.01;
	}
	fire(stage: Stage, effects: Effects, point?: Point, sweep = false) {
		if (this.phase !== 'shield' || this.returning || (sweep && this.beam > .18)) return;
		const { orbs, size, shot, boss } = this.field(stage);
		const hit = Math.max(27, 72 * size);
		const reflect = this.ice > 2 && (!point || distance(point, shot) < hit * 1.3);
		const target = point && !reflect ? orbs.slice().sort(function(a, b) { return distance(a, point) - distance(b, point); })[0] : orbs[0];
		if (!target) return;
		const connected = !point || reflect || distance(target, point) < hit || (!sweep && distance(point, boss) < size * 180);
		if (sweep && !connected) return;
		this.aim = reflect ? shot : connected ? target : point;
		this.beam = .28;
		effects.play('zap');
		if (!connected) return;
		if (reflect) {
			effects.burst(shot, 14);
			effects.play('shine');
			this.ice = 0;
			this.returning = { from: shot, to: target, time: 0 };
			return;
		}
		this.pop([target], effects);
	}
	pop(popped: readonly (Point & { id: number })[], effects: Effects) {
		for (const p of popped) effects.burst(p, 12);
		this.shields = this.shields.filter(function(id) { return !popped.some(function(o) { return o.id === id; }); });
		if (!this.shields.length) {
			this.phase = 'ready';
			this.clock = this.ice = this.stain = 0;
			effects.play('heart');
		}
	}
	charge(lead: Animal, friends: readonly Animal[], effects: Effects) {
		if (this.phase !== 'ready' || !friends.includes(lead)) return;
		this.phase = 'rush';
		this.lead = lead;
		this.team = [lead, ...friends.filter(function(friend) { return friend !== lead; })];
		this.clock = this.beam = 0;
		effects.play('rush');
	}
	tick(dt: number, stage: Stage, effects: Effects, win: () => void) {
		const previous = this.clock;
		this.clock += dt;
		this.beam = Math.max(0, this.beam - dt);
		this.impact = Math.max(0, this.impact - dt * 3.8);
		this.stain = Math.max(0, this.stain - dt);
		if (this.returning) {
			this.returning.time += dt;
			if (this.returning.time >= .46) {
				this.pop(this.field(stage).orbs.slice(0, 2), effects);
				this.returning = undefined;
				effects.play('burst');
			}
			return;
		}
		if (this.phase === 'shield') {
			this.ice += dt * (this.round && this.lead === 'bunny' ? .46 : 1);
			if (this.round && this.lead === 'bear' && this.ice >= 2 + .72 * this.travel) {
				this.fire(stage, effects);
				return;
			}
			if (this.ice >= 2 + this.travel) {
				this.ice = 0;
				this.stain = .95;
				effects.burst(this.field(stage).target, 10);
				effects.play('splat');
			}
		}
		if (this.phase !== 'rush') return;
		const { boss } = this.field(stage);
		this.team.forEach(function(_, i) {
			const contact = .65 + i * .18;
			if (previous < contact && previous + dt >= contact) {
				effects.burst(boss, i ? 12 : 24);
				effects.play('burst');
			}
		});
		const impact = .65 + (this.team.length - 1) * .18;
		if (this.clock >= .65 && this.clock <= impact + .06) this.impact = 1;
		if (this.clock < impact + 1.06) return;
		if (++this.round >= this.rounds) {
			this.phase = 'won';
			this.clock = 0;
			win();
		} else {
			this.raiseShield();
		}
	}
}
