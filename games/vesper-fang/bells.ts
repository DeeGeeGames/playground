import type { Battle, Point } from './contract';
import { Ink, black, ivory, mix } from './ink';

interface Bell extends Point {
	age: number;
}

// One early invitation, then two distant landings. Leave room for the
// last fight, since a kill can end the room before the player reaches its end.
const route = function(b: Battle) {
	const { mode, room, stage, seed } = b.options;
	const bells: Bell[] = [];
	if (mode !== 'story' || room === 4) return bells;
	let state = seed ^ (stage + 1) * 823 ^ (room + 1) * 40503;
	const roll = function() {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return state / 4294967296;
	};
	const sites = b.platforms.filter(p => p.y <= 385).map(function(p) {
		const occupied = b.enemies.some(e => e.y === p.y && e.x >= p.x && e.x <= p.x + p.w);
		const x = p.x + p.w * (occupied ? .17 : .23 + roll() * .54);
		return { x, y: p.y - 59, age: -1 };
	});
	for (const target of [615, b.width * (.39 + .09 * roll()), b.width * (.7 + .1 * roll())]) {
		const remaining = sites.filter(site => !bells.includes(site));
		remaining.sort((a, b) => Math.abs(a.x - target) - Math.abs(b.x - target));
		const nearest = remaining.find(site => bells.every(bell => Math.abs(site.x - bell.x) > 465)) ?? remaining[0];
		if (nearest) bells.push(nearest);
	}
	return bells;
};

const shine = function(p: Ink, x: number, y: number, size: number) {
	p.part(x, y, 0, size);
	p.shape(ivory, 'M0 -1.4 Q.1 -.1 1 0 Q.1 .1 0 1.4 Q-.1 .1 -1 0 Q-.1 -.1 0 -1.4');
	p.end();
};

const charm = function(p: Ink, bell: Bell, time: number) {
	const c = p.ctx;
	const phase = time * 3.6 + bell.x;
	p.part(bell.x, bell.y + Math.sin(phase) * 5);
	const glow = c.createRadialGradient(0, 0, 0, 0, 0, 52 + Math.cos(phase) * 6);
	glow.addColorStop(0, '#fff18ee6');
	glow.addColorStop(.47, '#ffc33673');
	glow.addColorStop(1, '#ff9e2500');
	c.fillStyle = glow;
	c.fillRect(-60, -60, 120, 120);
	p.part(0, 0, Math.sin(phase * .68) * .16);
	for (const dir of [-1, 1]) {
		p.part(0, -18, Math.cos(phase + dir) * .17, dir, 1);
		p.shape('#ff4234', 'M0 0 Q13 -14 17 -6 Q19 0 7 2 Q24 5 26 21 L19 17 16 23 Q15 8 0 4Z', black, 2);
		p.shape('#8b1842', 'M5 -1 Q17 -10 13 -3Z M10 4 Q17 6 20 16Z');
		p.end();
	}
	p.dot(0, 14, 5, black);
	p.dot(0, 15, 3, '#ff9d26');
	p.shape('#ffbf25', 'M-18 11 L-13 4 Q-13 -12 -5 -14 L-5 -19 5 -19 5 -14 Q13 -12 13 4 L18 11 18 14 -18 14Z', black, 2.5);
	p.shape('#cf551b', 'M5 -12 Q12 -10 12 5 L16 10 -15 10 -12 6 5 6Z');
	p.shape('#fffad0', 'M-10 3 Q-10 -11 -4 -11 L-6 4Z M-16 11 H14 V13 H-16Z');
	p.shape('#962339', 'M0 -8 5 -2 0 4 -5 -2Z');
	p.dot(0, -2, 1.7, ivory);
	p.end();
	shine(p, -20, -12, 4 + 3 * Math.sin(phase));
	shine(p, 23, 14, 4 - 3 * Math.sin(phase));
	p.end();
};

const stream = function(p: Ink, bell: Bell, hero: Point) {
	for (let i = 0; i < 12; ++i) {
		const t = bell.age / .28 - i * .032;
		if (t < 0 || t > 1) continue;
		const arch = 4 * t * (1 - t);
		const x = mix(bell.x, hero.x, t) + arch * 30;
		const y = mix(bell.y, hero.y - 50, t) - arch * 71;
		p.dot(x, y, 5 - i * .36, i < 3 ? '#fffac1' : '#ffbd28');
		if (i === 0) shine(p, x, y, 10);
	}
};

export class Bells {
	private readonly bells: Bell[];
	readonly total: number;
	count = 0;

	constructor(b: Battle) {
		this.bells = route(b);
		this.total = this.bells.length;
	}

	tick(b: Battle, dt: number) {
		const h = b.hero;
		for (const bell of this.bells) {
			if (bell.age >= 0) {
				bell.age += dt;
				continue;
			}
			if (h.hp <= 0 || b.result !== 'active' || Math.abs(h.x - bell.x) > 51 || Math.abs(h.y - 50 - bell.y) > 66) continue;
			bell.age = 0;
			this.count++;
			b.focus = Math.min(100, b.focus + 10);
			const { x, y } = bell;
			if (this.count === this.total) {
				const value = Math.min(h.maxHp - h.hp, 8);
				h.hp += value;
				b.events.push({ x, y, cue: 'heal', label: 'Resonance', value });
			} else {
				const label = b.focus === 100 ? 'Focus full' : '+10 focus';
				b.events.push({ x, y, cue: 'ready', label });
			}
		}
	}

	draw(c: CanvasRenderingContext2D, b: Battle, time: number) {
		if (!this.total) return;
		const p = new Ink(c);
		c.save();
		c.lineJoin = 'round';
		for (const bell of this.bells) {
			if (bell.age >= 0 && bell.age < .39) stream(p, bell, b.hero);
			if (bell.age < 0 && bell.x > b.camera - 63 && bell.x < b.camera + 1343) charm(p, bell, time);
		}
		c.restore();
	}
}
