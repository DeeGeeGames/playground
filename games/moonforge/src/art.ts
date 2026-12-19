import { drawKnight, type KnightPose } from './knight';
import { drawMonster } from './monsters';
import type { Battle, Effect } from './combat';

const { round, sin, cos } = Math;
const rest = { chain: 0, guard: 0, dead: 0, parry: 0, hurt: 0, move: 0, swing: 0, combo: 0 };
const gold = '#ffdd5b';
const ice = '#74faff';
const ink = '#100d28';
const heights = { king: 102, wolf: 56, witch: 70, slime: 44, dummy: 65 };

export class Art {
	private readonly ctx: CanvasRenderingContext2D;
	private motes: (Effect & { age: number })[] = [];

	constructor(canvas: HTMLCanvasElement) {
		const ctx = canvas.getContext('2d');
		if (!ctx) throw new Error('Canvas unavailable');
		this.ctx = ctx;
	}

	reset() { this.motes = []; }

	add(fx: Effect) {
		if (fx.cue !== 'warn' && fx.cue !== 'swing') this.motes.push({ ...fx, age: 0 });
	}

	private rect(x: number, y: number, w: number, h: number, color: string) {
		this.ctx.fillStyle = color;
		this.ctx.fillRect(round(x), round(y), round(w), round(h));
	}

	private star(x: number, y: number, size: number, color: string) {
		this.rect(x - size, y, size * 2 + 1, 1, color);
		this.rect(x, y - size, 1, size * 2 + 1, color);
	}

	private glow(x: number, y: number, size: number, color: string) {
		const gradient = this.ctx.createRadialGradient(x, y, 0, x, y, size);
		gradient.addColorStop(0, color);
		gradient.addColorStop(1, color.slice(0, 7) + '00');
		this.ctx.fillStyle = gradient;
		this.ctx.fillRect(x - size, y - size, size * 2, size * 2);
	}

	begin(time: number, dt: number, title: boolean) {
		const c = this.ctx;
		c.clearRect(0, 0, 480, 270);
		this.motes = this.motes.filter(m => (m.age += dt) < .86);
		for (let i = 1; i < 66; i++) {
			const x = (53 * i + sin(time * .55 + i) * 8) % 480;
			const y = 268 - (83 * i + time * (3 + i % 4)) % 260;
			const bright = sin(time * 1.75 + i * 47);
			if (bright < 0 || (title && x < 206 && y > 65 && y < 195)) continue;
			c.globalAlpha = bright * .86;
			const color = y > 122 ? '#ffb131' : '#97dfff';
			this.glow(x, y, 4, color + '70');
			this.star(x, y, i % 5 || bright < .9 ? 0 : 1, color);
		}
		c.globalAlpha = 1;
	}

	workshop(time: number, age: number, cloth: KnightPose['cloth'], armor: KnightPose['armor']) {
		const c = this.ctx;
		const forging = age < 2;
		const birth = Math.max(0, Math.min(1, (age - .65) / .92));
		const power = forging ? sin(Math.PI * Math.min(1, age / 2)) : .16;
		this.glow(159, 122, 82, '#17f8f564');
		for (let i = 0; i < 22; i++) {
			const a = time * .55 + i * Math.PI / 11;
			const x = 159 + cos(a) * 63;
			const y = 110 + sin(a) * 63;
			const glow = (1 + sin(a * 4 + time * 1.5)) / 2;
			if (glow > .55) this.glow(x, y, 10, '#38ffffaa');
			if (glow > .94) this.star(x, y, 2, ice);
		}
		for (let i = 0; i < 40; i++) {
			const f = (time * .4 + i * .27) % 1;
			const x = 159 + sin(3 * f + 321 * i) * (25 + f * 18);
			c.globalAlpha = (1 - f) * (.27 + power);
			this.rect(x, 180 - f * 118, 1, 2, ice);
		}
		c.globalAlpha = 1;
		if (birth) {
			c.save();
			c.beginPath();
			c.rect(0, 184 - birth * 123, 480, 125);
			c.clip();
			c.translate(159, 180);
			c.scale(2, 2);
			drawKnight(c, { ...rest, time, cloth, armor });
			c.restore();
		}
		if (forging) {
			c.save();
			c.globalCompositeOperation = 'lighter';
			c.globalAlpha = power * .72;
			const y = 178 - birth * 103;
			for (const x of [105, 213, 159]) {
				c.beginPath();
				c.moveTo(x, x === 159 ? 52 : 108);
				c.lineTo(159, y);
				c.strokeStyle = ice;
				c.lineWidth = 2;
				c.stroke();
			}
			this.rect(131, y, 56, 2, '#ffffff');
			this.glow(159, y, 43, ice);
			this.glow(159, 121, 125, '#62feff' + Math.floor(220 * Math.pow(birth, 6)).toString(16).padStart(2, '0'));
			c.restore();
		}
	}

	private shadow(x: number, y: number, width: number) {
		this.rect(x - width, y - 1, 2 * width, 3, '#080821b5');
		this.rect(x - width * .7, y - 3, width * 1.4, 7, '#08082180');
	}

	private alert(x: number, y: number, ready: boolean, fraction: number) {
		const color = ready ? gold : '#ff5067';
		const size = ready ? 10 : 7;
		if (ready) this.glow(x, y, 23, '#ff9b24cc');
		for (let i = -size; i <= size; i++) {
			const w = size - Math.abs(i);
			this.rect(x - w - 1, y + i, w * 2 + 3, 1, ink);
			this.rect(x - w, y + i, w * 2 + 1, 1, color);
		}
		this.rect(x - 1, y - 4, 3, 6, ink);
		this.rect(x - 1, y + 3, 3, 2, ink);
		if (!ready) {
			this.rect(x - 12, y + 9, 24, 4, ink);
			this.rect(x - 11, y + 10, 22 * fraction, 2, gold);
		}
	}

	battle(b: Battle) {
		const c = this.ctx;
		const y = { training: 207, woods: 201, bridge: 203, castle: 210 }[b.stage];
		const t = b.timer;
		c.save();
		const intensity = Math.max(0, b.hurt * 10 - 1, b.counter * 11 - 2);
		if (!b.dead) c.translate(round(cos(t * 76) * intensity), round(sin(t * 85) * intensity));
		for (const e of b.enemies) {
			if (e.dead >= 1 || e.delay) continue;
			this.shadow(e.x, y, e.kind === 'king' ? 32 : 18);
			c.save();
			c.translate(round(e.x), y);
			c.scale(-e.facing, 1);
			drawMonster(c, e.kind, t, e.move, e.wind, e.strike, e.hurt / .15, e.stun, e.dead, e.casting, e.rage);
			c.restore();
			if (e.dead) continue;
			const top = y - heights[e.kind];
			if (e.kind !== 'dummy' && e.kind !== 'king') {
				this.rect(e.x - 14, top, 28, 5, ink);
				this.rect(e.x - 13, top + 1, 26 * e.hp / e.max, 3, '#ff5363');
				this.rect(e.x - 13, top + 1, 26 * e.hp / e.max, 1, '#ffbd8f');
			}
		}
		this.shadow(b.x, y, 18);
		c.save();
		c.translate(round(b.x), y);
		c.scale(b.facing, 1);
		drawKnight(c, {
			...b.outfit, time: t, move: b.dead ? 0 : b.move * b.facing, swing: b.swing,
			combo: b.combo, chain: b.chain, guard: Number(b.guarding), hurt: b.dead ? 0 : b.hurt / .33,
			parry: b.counter / .42, dead: Math.min(1, b.dead),
		});
		c.restore();
		for (const orb of b.orbs) {
			const ready = b.orbGold(orb);
			const color = orb.returned ? ice : ready ? gold : '#ff346b';
			this.glow(orb.x, y - 23, 20, color);
			for (let j = 1; j <= 8; j++) this.rect(orb.x - j * 3 * Math.sign(orb.speed), y - 25 + sin(t * 31 - j) * 3, 3, 4, color);
			this.rect(orb.x - 7, y - 28, 14, 10, color);
			this.rect(orb.x - 4, y - 31, 8, 16, color);
			this.star(orb.x, y - 23, 6, '#ffffff');
			if (ready) this.alert(orb.x, y - 48, true, 1);
		}
		if (b.dead) {
			c.globalAlpha = Math.min(1, b.dead / 1.5);
			this.glow(b.x, y - 25 - b.dead * 56, 27, '#4eeaff');
			this.star(b.x, y - 25 - b.dead * 56, 5, '#fff');
		}
		this.sparks();
		// Sword trails pass through the same space as the parry cues.
		for (const e of b.enemies) {
			if (!e.dead && !e.delay && (e.wind || b.gold(e))) this.alert(e.x, y - heights[e.kind] - 15, b.gold(e), e.wind);
		}
		c.restore();
	}

	private sparks() {
		const c = this.ctx;
		for (const { x, y, text, cue, age } of this.motes) {
			const blue = cue === 'parry' || cue === 'guard';
			const color = blue ? ice : cue === 'hurt' ? '#ff524d' : gold;
			const amount = cue === 'step' ? 4 : cue === 'kill' || cue === 'parry' ? 32 : 14;
			if (age < .42) {
				c.globalAlpha = (1 - age / .42) * (cue === 'step' ? .48 : 1);
				if (amount > 4) this.glow(x, y, 29, color + '93');
				for (let i = 0; i < amount; ++i) {
					const d = (48 + i * 35 % 100) * age * (amount === 4 ? .36 : 1);
					const dy = -d * (sin(i * 13) + .5) + 96 * age * age;
					this.rect(x + cos(i * 13) * d, y + dy, i % 3 + 1, 2, i % 2 ? color : '#fff9d1');
				}
			}
			if (text) {
				c.globalAlpha = Math.min(1, (.86 - age) * 5);
				c.font = '600 11px Barlow, sans-serif';
				c.textAlign = 'center';
				c.strokeStyle = ink;
				c.lineWidth = 3;
				c.lineJoin = 'round';
				c.fillStyle = color;
				const mid = Math.max(47, Math.min(433, x));
				c.strokeText(text, mid, y - age * 30);
				c.fillText(text, mid, y - age * 30);
			}
			c.globalAlpha = 1;
		}
	}
}
