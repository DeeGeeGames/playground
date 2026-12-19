import { bearing, clamp, current, distance, face, weaponReady, type Battle, type Point, type Ship } from './combat';
import { drawShip } from './ships';

type Pen = CanvasRenderingContext2D;
const amber = '#ffca6a';
const mint = '#67fbe8';
const red = '#ff7053';
const tau = Math.PI * 2;
const line = function (c: Pen, x: number, y: number, u: number, v: number, color: string, width: number) {
	c.beginPath(); c.moveTo(x, y); c.lineTo(u, v); c.lineWidth = width; c.strokeStyle = color; c.stroke();
};
const disk = function (c: Pen, x: number, y: number, r: number, color: string) {
	c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, tau); c.fill();
};
const halo = function (c: Pen, a: Point, r: number, color: string) {
	const g = c.createRadialGradient(a.x, a.y, 0, a.x, a.y, r);
	g.addColorStop(0, color); g.addColorStop(1, color + '00');
	c.fillStyle = g; c.fillRect(a.x - r, a.y - r, r * 2, r * 2);
};
const banks = function (c: Pen, b: Battle) {
	const w = current(b);
	const on = !weaponReady(b);
	const color = on ? mint : amber;
	c.save(); c.translate(b.player.x, b.player.y); c.rotate(b.player.angle);
	const half = w.arc === 'Side' ? .69 : w.arc === 'Bow' ? .42 : Math.PI;
	const angles = w.arc === 'Side' ? [-1.57, 1.57] : [0];
	for (const a of angles) {
		const start = a - half, end = a + half;
		const g = c.createRadialGradient(0, 0, 50, 0, 0, w.range);
		g.addColorStop(0, color + '21'); g.addColorStop(1, color + '05');
		c.fillStyle = g;
		c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, w.range, start, end);
		c.closePath(); c.fill();
		c.setLineDash([9, 8]); c.lineWidth = 1.3; c.strokeStyle = color + '65';
		if (half === Math.PI) { c.beginPath(); c.arc(0, 0, w.range, 0, tau); }
		c.stroke();
	}
	c.restore();
};
const vessel = function (c: Pen, b: Battle, s: Ship) {
	const enemy = s === b.enemy;
	const t = enemy ? b.player : b.enemy;
	const brace = !enemy && b.brace > 0;
	const color = enemy ? red : mint;
	const charge = enemy ? clamp(1 - b.countdown / 3, 0, 1) : b.charging ? 1 - b.charging / b.duration : 0;
	c.save(); c.translate(s.x, s.y); c.rotate(s.angle); c.scale(s.size, s.size);
	const side = enemy ? Math.sign(bearing(s, t)) : current(b).type === 'rail' ? 0 : s.side;
	if (s.hp > 0 || b.ending < .66) {
		c.translate(-s.recoil * 5 * Number(side === 0), -side * s.recoil * 7);
		if (!s.hp) c.globalAlpha = 1 - b.ending / .66;
		drawShip(c, s.hull, enemy, b.time, s.burn, charge, s.recoil, side);
		if (s.flash > 0) {
			c.globalAlpha = s.flash * 1.4;
			halo(c, { x: 0, y: 0 }, 154, '#fff3af');
		}
	}
	if (s.hp > 0) {
		if (brace) { c.fillStyle = '#43ffff35'; c.beginPath(); c.ellipse(0, 0, 176, 98, 0, 0, tau); c.fill(); }
		for (const [i, shield] of s.shields.entries()) {
			const start = i * Math.PI / 2 - .74;
			const live = face(s, t) === i;
			c.globalAlpha = live || brace ? 1 : .56;
			c.beginPath(); c.ellipse(0, 0, 166, 87, 0, start, start + 1.48);
			c.strokeStyle = '#061227'; c.lineWidth = 10; c.stroke();
			c.strokeStyle = '#9f6764'; c.lineWidth = 3; c.stroke();
			c.beginPath(); c.ellipse(0, 0, 166, 87, 0, start, start + 1.48 * (brace ? 1 : shield / s.cap));
			c.strokeStyle = brace ? '#ffffff' : color; c.lineWidth = brace ? 11 : 6; c.stroke();
		}
	}
	c.restore();
};

const effects = function (c: Pen, b: Battle, zoom: number) {
	for (const s of b.shots) {
		if (s.age < 0) continue;
		const a = s.from, t = s.hostile ? b.player : b.enemy;
		const laser = s.type === 'beam' || s.type === 'rail';
		const heat = s.type === 'plasma' || s.type === 'torpedo';
		const f = laser ? 1 : s.age / s.time;
		const color = s.hostile ? red : laser ? mint : heat ? '#ff914f' : amber;
		const x = a.x + (t.x - a.x) * f, y = a.y + (t.y - a.y) * f;
		const tail = laser ? 0 : Math.max(0, f - (heat ? .28 : .1));
		const u = a.x + (t.x - a.x) * tail, v = a.y + (t.y - a.y) * tail;
		const w = laser ? Math.max(1, 12 - s.age * 28) : heat ? 7 : 4;
		line(c, u, v, x, y, color + '50', w * 2.2);
		line(c, u, v, x, y, color, w);
		line(c, u, v, x, y, '#fffdec', w * .45);
		if (s.age < .22) halo(c, a, 37 - s.age * 140, '#fff6c0');
		halo(c, { x, y }, heat ? 29 : 14, color);
		disk(c, x, y, heat || s.type === 'pod' ? 6 : 3, '#fffbd4');
	}
	for (const v of b.blasts) {
		const f = v.age;
		if (f < 0) continue;
		c.save(); c.translate(v.x, v.y);
		if (f < .65) {
			c.globalAlpha = 1 - f / .65;
			halo(c, { x: 0, y: 0 }, v.size * 2.4, v.color);
			for (let i = 0; i < 13; i++) {
				const a = i * 2.4;
				const d = (1 + Math.sin(i * 6) * .65) * f * v.size * 3;
				line(c, Math.cos(a) * d, Math.sin(a) * d, Math.cos(a) * (d + 12), Math.sin(a) * (d + 12), '#fff3bd', i % 3 + 1);
				disk(c, Math.cos(a) * d * .55, Math.sin(a) * d * .55, v.size * (.7 - f) * .68, i % 2 ? v.color : '#ffefbb');
			}
			disk(c, 0, 0, v.size * (.7 - f), '#ffffff');
		}
		if (v.text) {
			c.globalAlpha = clamp((1.15 - f) * 3, 0, 1);
			c.font = '700 ' + clamp(23 / zoom, 19, 42) + 'px Head';
			c.textAlign = 'center'; c.lineWidth = 5; c.strokeStyle = '#061322'; c.fillStyle = v.color;
			c.strokeText(v.text, 0, -60 - f * 64); c.fillText(v.text, 0, -60 - f * 64);
		}
		c.restore();
	}
};

export const drawBattle = function (c: Pen, b: Battle, width: number, height: number) {
	const p = b.player, e = b.enemy;
	const zoom = Math.min(width / (Math.abs(p.x - e.x) + 326), height / (Math.abs(p.y - e.y) + 292), 2.4);
	c.save();
	c.translate(width / 2 + b.shake * Math.sin(b.time * 107), height / 2 + b.shake * Math.cos(b.time * 97));
	c.scale(zoom, zoom); c.translate(-(p.x + e.x) / 2, -(p.y + e.y) / 2);
	if (b.status === 'live') {
		banks(c, b);
		c.save(); c.setLineDash([3, 7]);
		line(c, p.x, p.y, e.x, e.y, b.countdown < 2.4 ? red : '#ffffff66', 1.5);
		c.restore();
	}
	vessel(c, b, e); vessel(c, b, p); effects(c, b, zoom);
	if (b.status === 'live' && !b.shots.length && width > 480 && distance(p, e) > 330) {
		c.translate((p.x + e.x) / 2, (p.y + e.y) / 2); c.scale(1 / zoom, 1 / zoom);
		c.textAlign = 'center'; c.fillStyle = '#05141fa6'; c.fillRect(-37, -12, 74, 24);
		c.font = '700 17px Head'; c.fillStyle = '#fff3d4'; c.fillText(Math.round(distance(p, e)) + ' m', 0, 6);
	}
	c.restore();
};

export const drawStars = function (c: Pen, w: number, h: number, time: number, battle?: Battle) {
	const x = battle ? (battle.player.x + battle.enemy.x) / 2 : time * 4;
	const y = battle ? (battle.player.y + battle.enemy.y) / 2 : time * -2;
	for (let i = 1; i <= 175; i++) {
		const rate = .15 + i % 4 * .16;
		const u = ((i * 211.37 - x * rate) % w + w) % w;
		const v = ((Math.sin(i * 72.13) * 2042 - y * rate) % h + h) % h;
		c.globalAlpha = .4 + .35 * Math.sin(i + time * rate * 3);
		const r = i % 8 ? 1 : 1.7;
		c.fillStyle = i % 3 ? '#ffeecc' : '#ffc477'; c.fillRect(u, v, r, r);
		if (i % 17 === 0) {
			c.fillRect(u - 4, v, 9, 1); c.fillRect(u, v - 4, 1, 9);
		}
	}
	c.globalAlpha = 1;
};
