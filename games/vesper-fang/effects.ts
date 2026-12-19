import type { Event, Shot, Warning } from './contract';

type Pen = CanvasRenderingContext2D;
const ink = '#080e1d';
export const gold = '#ffcf6a';
export const ice = '#78ffff';
export const ivory = '#fff5d9';
export const red = '#ff634e';

export const text = function(c: Pen, value: string, x: number, y: number, size: number, color = ivory, align: CanvasTextAlign = 'center') {
	c.font = size + 'px Fang, sans-serif';
	c.textAlign = align;
	c.fillStyle = color;
	c.strokeStyle = '#06101dbb';
	c.lineWidth = size * .16;
	c.lineJoin = 'round';
	c.strokeText(value, x, y);
	c.fillText(value, x, y);
};

export const meter = function(c: Pen, x: number, y: number, w: number, h: number, pct: number, color: string) {
	c.save();
	c.translate(x, y);
	c.transform(1, 0, -.32, 1, 0, 0);
	c.fillStyle = ink;
	c.fillRect(-3, -3, w + 6, h + 6);
	c.fillStyle = '#3a3447';
	c.fillRect(0, 0, w, h);
	c.fillStyle = color;
	c.fillRect(0, 0, w * pct, h);
	c.fillStyle = '#ffffff63';
	c.fillRect(0, 0, w * pct, h * .27);
	c.restore();
};

export const projectile = function(c: Pen, s: Shot) {
	c.save();
	c.translate(s.x, s.y);
	c.rotate(Math.atan2(s.vy, s.vx));
	const color = s.friendly ? ice : '#ff493e';
	const r = s.radius;
	c.shadowColor = color;
	c.shadowBlur = 9;
	c.fillStyle = color;
	c.beginPath();
	c.moveTo(-r * 4.5, 0);
	c.lineTo(0, -r);
	c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
	c.fill();
	c.shadowBlur = 0;
	c.fillStyle = ivory;
	c.beginPath();
	c.ellipse(-r * .34, 0, r, r * .48, 0, 0, Math.PI * 2);
	c.fill();
	c.restore();
};

export const danger = function(c: Pen, a: Warning) {
	const x = a.x - a.w / 2;
	const y = a.y + a.h / 2;
	const tint = c.createLinearGradient(x, y, x, y - a.h);
	tint.addColorStop(0, a.progress > .74 ? '#ff4903a8' : '#ff254871');
	tint.addColorStop(1, '#e6244605');
	c.fillStyle = tint;
	c.fillRect(x, y - a.h, a.w, a.h);
	c.fillStyle = '#e53148';
	c.fillRect(x, y - 4, a.w, 5);
	c.fillStyle = a.progress > .74 ? '#fffbcd' : '#ffb852';
	c.fillRect(a.x - a.w * a.progress * .5, y - 4, a.w * a.progress, 4);
};

interface Pulse extends Event {
	age: number;
	life: number;
	color: string;
	spin: number;
}
export class Effects {
	shake = 0;
	private red = 0;
	private pulses: Pulse[] = [];

	add(e: Event) {
		const cue = e.cue;
		const strength = cue === 'burst' || cue === 'hurt' || cue === 'parry' ? 8
			: cue === 'kill' ? 5 : cue === 'hit' && (e.value ?? 0) >= 10 ? 3 : 0;
		this.shake = Math.max(this.shake, strength);
		if (cue === 'hurt') this.red = .32;
		if (!strength && !e.label && !e.value && cue !== 'jump' && cue !== 'dash') return;
		const color = cue === 'hurt' ? red : cue === 'heal' ? '#69ffad' : cue === 'kill' ? '#ff805e'
			: cue === 'parry' || cue === 'hit' ? gold : ice;
		const life = cue === 'jump' || cue === 'dash' ? .2 : cue === 'burst' ? .8 : .58;
		this.pulses.push({ ...e, color, life, age: 0, spin: Math.random() * 6.28 });
		if (this.pulses.length > 48) this.pulses.shift();
	}

	tick(dt: number) {
		this.shake = Math.max(0, this.shake - dt * 48);
		this.red = Math.max(0, this.red - dt);
		this.pulses = this.pulses.filter(p => (p.age += dt) < p.life);
	}

	draw(c: Pen, camera: number, numbers: boolean) {
		for (const p of this.pulses) {
			const { x, y, spin, cue, age, color } = p;
			const t = age / p.life;
			const burst = cue === 'burst';
			const dust = cue === 'jump' || cue === 'dash';
			const kill = cue === 'kill';
			c.save();
			c.translate(x - camera, y + (dust ? 55 : 0));
			if (burst || cue === 'parry' || kill || cue === 'heal') {
				c.globalAlpha = (1 - t) ** 2;
				c.strokeStyle = color;
				c.lineWidth = burst ? 15 * (1 - t) : 4;
				c.beginPath();
				c.arc(0, 0, (burst ? 365 : 98) * (1 - (1 - t) ** 4), 0, Math.PI * 2);
				c.stroke();
			}
			const count = burst ? 27 : kill ? 19 : dust ? 5 : cue === 'hit' && (p.value ?? 0) < 10 ? 0 : 9;
			c.globalAlpha = Math.max(0, 1 - t * (kill || burst ? 1 : 2));
			for (let i = 0; i < count; i++) {
				const angle = i * 2.4 + spin;
				const reach = (.6 + .5 * Math.cos(i * 7)) * (burst ? 390 : 116) * Math.sqrt(t);
				c.save();
				c.translate(Math.cos(angle) * reach, dust ? -Math.abs(Math.sin(angle)) * reach * .27
					: Math.sin(angle) * reach + (kill ? -t * 130 : t * t * 47));
				c.rotate(angle);
				c.fillStyle = i % 3 ? color : kill ? ink : ivory;
				const len = (1 - t) * (dust ? 11 : i % 3 === 0 ? 52 : 22);
				c.beginPath();
				c.moveTo(-len, 0);
				c.lineTo(0, kill ? -7 : -3);
				c.lineTo(len * .4, 0);
				c.lineTo(0, 2);
				c.fill();
				c.restore();
			}
			const value = numbers && p.value ? (cue === 'heal' ? '+' : '') + p.value : '';
			if (p.label || value) {
				c.globalAlpha = Math.min(1, (1 - t) * 3);
				c.translate(22 * Math.cos(spin) + (p.face ?? 1) * -32 * t, -54 - 77 * Math.sqrt(t));
				const size = (p.value ?? 0) >= 30 ? 37 : 28;
				if (value) text(c, value, 0, 0, size, cue === 'hit' ? ivory : color);
				if (p.label) text(c, p.label.toUpperCase(), 0, value ? -size : -28, 25, color);
			}
			c.restore();
		}
		if (this.red > 0) {
			const edge = c.createRadialGradient(640, 360, 268, 640, 360, 700);
			edge.addColorStop(0, '#ff341000');
			edge.addColorStop(1, 'rgba(254,44,13,' + this.red * 2 + ')');
			c.fillStyle = edge;
			c.fillRect(0, 0, 1280, 720);
		}
	}
}
