import { drawHero, type Pose } from './hero';
import { drawFoe } from './foes';
import { bossBeam } from './encounter';
import { disc, swingTime } from './fight';
import { clamp, distance, floor, output, radius, stand, tau, type Foe, type Ray, type Run, type Spark } from './model';
import { coral, cyan, ellipse, glow, gold, ink, line, poly, scenery, text, white, type Art, type Brush } from './paint';

const { sin, cos, abs, min, max } = Math;
const palette = function (burn: boolean, enemy = false) {
	if (enemy) return ['#68002f', '#ed0359', '#ff2a81', '#ff9ec0'] as const;
	return burn
		? (['#cf1255', '#ff4620', '#ffb411', '#fff279'] as const)
		: (['#2936f5', '#098fff', '#00ebff', '#a7ffff'] as const);
};

const beam = function (c: Brush, ray: Ray, t: number, burn: boolean) {
	c.save();
	c.translate(ray.x, ray.y);
	c.rotate(Math.atan2(ray.end.y - ray.y, ray.end.x - ray.x));
	const [edge, mid, light, core] = palette(burn, ray.enemy);
	const length = distance(ray, ray.end);
	const w = ray.width * (0.97 + 0.05 * sin(t * 58));
	for (const [scale, color] of [
		[2.6, edge + '45'],
		[1.32, edge],
		[1.17, mid],
		[1, light],
		[0.78, core],
		[0.58, '#fff'],
	] as const) {
		c.fillStyle = color;
		c.beginPath();
		for (const side of [1, -1]) {
			for (let j = 0; j <= 64; j++) {
				const x = (length * (side === 1 ? j : 64 - j)) / 64;
				const wave = sin(x / 12 - t * 25 + side * 3) + cos(x / 5 - t * 45);
				c.lineTo(x, side * (scale * w * (0.52 + 0.48 * min(1, x / 86)) + wave * scale));
			}
		}
		c.fill();
	}
	for (let j = 0; j < 39; j++) {
		const x = ((t * 1.6 + j * 0.619) % 1) * length;
		const y = (j % 2 ? 1 : -1) * w * (1.1 + 0.12 * (j % 12)) + sin(t * 32 + j) * 6;
		line(c, j % 3 ? light : white, 1 + (j % 3), x, y, max(0, x - 7 - j), y + 2);
	}
	const source = min(w * 0.69, 16);
	glow(c, light, 0, 0, source * 2.8);
	ellipse(c, core, 0, 0, source);
	ellipse(c, '#fff', 0, 0, source * 0.7);
	c.restore();
};

const aura = function (c: Brush, s: Run, t: number) {
	const p = s.p;
	const heat = p.burn > 0;
	const [edge, mid, light] = palette(heat);
	c.save();
	c.translate(p.x, p.y + 50);
	const height = (heat ? 183 : 149) + 13 * sin(t * 24);
	glow(c, mid + 'df', 0, -59, 121);
	for (const [size, color] of [
		[1.16, edge + '95'],
		[1, mid],
		[0.9, light],
		[0.78, white],
	] as const) {
		const grad = c.createLinearGradient(0, -height, 0, 0);
		grad.addColorStop(0, color);
		grad.addColorStop(1, color.slice(0, 7) + '22');
		c.fillStyle = grad;
		c.beginPath();
		c.moveTo(-35, 0);
		for (let n = 0; n <= 36; n++) {
			const u = n / 18 - 1;
			const noise = sin(Math.floor(t * 20) * 0.88 + n * 33) * cos(n * 2.2 + t * 10);
			const v = (n % 2 ? 0.59 : 0.98) + noise * 0.17;
			c.lineTo(size * (u * 73 + noise * 13), -size * height * (0.11 + v * Math.sqrt(1 - u * u)));
		}
		c.lineTo(35, 0);
		c.fill();
	}
	for (let n = 0; n < 25; n++) {
		const v = (t * 1.9 + n * 0.386) % 1;
		const x = sin(n * 91) * (70 + 19 * v);
		line(c, n % 3 ? light : white, 2, x, -v * 163, x + 2, -v * 163 + 12);
	}
	c.restore();
	if (p.charge) {
		const r = radius(s);
		ellipse(c, light + '8a', p.x, p.y, r, r, 2);
		ellipse(c, light + '20', p.x, p.y, r);
		ellipse(c, white, p.x, p.y + 47, 46 + ((t * 150) % 100), 12, 2);
	}
};

const impact = function (c: Brush, e: Spark, heat: boolean) {
	const v = e.t / 0.4;
	const r = e.size;
	const color = e.kind === 'blood' || e.kind === 'kill' ? coral : e.kind === 'break' || heat ? gold : cyan;
	c.save();
	c.translate(e.x, e.y);
	c.globalAlpha = max(0, 1 - v);
	if (e.kind === 'heal') {
		c.globalAlpha = min(1, (0.85 - e.t) * 4);
		text(c, '+' + r, 0, -66 - e.t * 66, 29, '#91ff9e', 'center');
	} else if (e.kind === 'ring' || e.kind === 'wind' || e.kind === 'burn') {
		const size = r * (1 - (1 - v) ** 4);
		const h = e.kind === 'wind' ? size * 0.26 : size;
		ellipse(c, color, 0, 0, size, h, 11 * (1 - v));
		ellipse(c, '#fff', 0, 0, size * 0.91, h * 0.91, 3);
		glow(c, color + '90', 0, 0, size + 1);
	} else {
		if (e.kind === 'impact') c.scale(1, 0.38);
		const n = e.kind === 'hit' ? 7 : 16;
		if (v < 0.44) {
			glow(c, color, 0, 0, r * 1.6);
			ellipse(c, white, 0, 0, r * 0.31 * (1 - v));
		}
		for (let j = 0; j < n; j++) {
			const a = (j * tau) / n + e.seed;
			const l = r * (0.8 + 0.35 * cos(j * 11 + e.seed));
			const d = l * v;
			const w = (1 - v) * min(8, r * 0.09);
			c.rotate(a);
			poly(c, j % 2 ? color : white, d, -w, l * (0.6 + v), 0, d, w, d * 0.65, 0);
			c.rotate(-a);
		}
	}
	c.restore();
};

const foe = function (c: Brush, s: Run, f: Foe, t: number, reduced: boolean) {
	const facing = Math.sign(f.tell ? f.direction.x : s.p.x - f.x) || 1;
	if (f.tell && !f.attack) {
		const strong = bossBeam(f);
		const reach = strong ? 1550 : f.kind === 'archer' ? 490 : 184;
		const dx = f.direction.x;
		const dy = f.direction.y;
		const x = f.x + dx * reach;
		const y = f.y + dy * reach;
		line(c, '#ff16465f', strong ? 46 : 12, f.x, f.y, x, y);
		line(c, '#fff6b9', strong ? 3 : 1.5, f.x, f.y, x, y);
		glow(c, '#ff0537', f.x, f.y, f.r * (1 + f.tell));
	}
	const rate = f.kind === 'hound' ? 2.35 : f.kind === 'ray' ? 2.85 : f.boss ? 0.72 : 1.45;
	const tilt =
		f.boss || f.kind === 'ray' || f.kind === 'archer'
			? Math.atan2(f.direction.y * facing, abs(f.direction.x)) * min(1, f.tell * 2)
			: 0;
	drawFoe(c, f.kind, f.x, f.y, facing, (t * rate + f.id * 0.23) % 1, f.tell, f.hurt / (reduced ? 0.58 : 0.12), tilt);
	if (s.p.charge && !f.boss && distance(f, s.p) < 320) {
		text(c, 'LV ' + f.level, f.x, f.y - f.r - 32, 20, s.level >= f.level + 2 ? gold : white, 'center');
	}
	if (!f.boss && f.hp < f.max) {
		c.fillStyle = ink;
		c.fillRect(f.x - 22, f.y - f.r - 18, 44, 6);
		c.fillStyle = s.level >= f.level + 2 ? gold : coral;
		c.fillRect(f.x - 21, f.y - f.r - 17, (42 * f.hp) / f.max, 4);
	}
	if (f.tell && !f.attack) {
		const dx = facing * (f.kind === 'oni' ? 27 : f.kind === 'seraph' ? 30 : f.kind === 'eclipse' ? 35 : f.r);
		const dy = f.kind === 'oni' ? 7 : f.kind === 'seraph' ? -5 : f.kind === 'eclipse' ? -24 : 0;
		const x = f.x + cos(tilt) * dx - sin(tilt) * dy;
		const y = f.y + sin(tilt) * dx + cos(tilt) * dy;
		const r = (f.boss ? 37 : 14) * f.tell;
		glow(c, '#ff003d', x, y, r * 2.6);
		ellipse(c, white, x, y, r);
		ellipse(c, coral, x, y, r + 6, r + 6, 3);
	}
};

const fighter = function (c: Brush, s: Run, t: number, reduced: boolean) {
	const p = s.p;
	const heat = p.burn > 0;
	const paint = heat ? gold : cyan;
	if (p.burn || p.charge) aura(c, s, reduced ? 0 : t);
	let pose: Pose = 'idle';
	let phase = (t * 0.87) % 1;
	if (p.down || (s.state === 'lost' && p.y === stand && !p.fall)) {
		pose = 'down';
		phase = s.state === 'lost' ? 0.2 : 1 - p.down * 2;
	} else if (p.fall) {
		pose = p.vy < -126 ? 'hurt' : 'fall';
		phase = p.vy < -126 ? (p.vy + 405) / 279 : min(1, (p.vy + 126) / 620);
	} else if (p.dash) {
		pose = 'dash';
		phase = 1 - p.dash / 0.155;
	} else if (p.swing) {
		pose = p.step === 3 ? 'spin' : p.step === 2 ? 'kick' : 'jab';
		phase = 1 - p.swing / swingTime(p.step);
	} else if (p.beam || p.charge || p.shield) {
		pose = p.beam ? 'cast' : p.charge ? 'charge' : 'guard';
		const held = p.beam || p.charge || p.shield;
		phase = held < 0.16 ? held / 0.16 : 0.93 + cos(held * 19) * 0.07;
	} else if (p.hurt) {
		pose = 'hurt';
		phase = 1 - p.hurt / 0.16;
	} else if (p.flight) {
		pose = 'fly';
		phase = (t * 1.6) % 1;
	} else if (p.y < stand) {
		pose = 'jump';
		phase = clamp((p.vy + 690) / 1380, 0, p.y < stand - 25 ? 0.86 : 1);
	} else if (abs(p.vx) > 42) {
		pose = 'run';
		phase = p.stride % 1;
	}
	c.save();
	if (p.inv && !reduced && !p.down && sin(t * 39) > 0.3) c.globalAlpha = 0.63;
	const shake = !reduced && p.swing && s.freeze ? 3.4 * sin(s.freeze * 136) : 0;
	if (pose === 'cast') {
		c.translate(p.x, p.y - 19);
		c.rotate(p.castAngle);
		c.translate(-p.x, 19 - p.y);
	}
	drawHero(c, p.x + shake, p.y, p.facing, pose, phase);
	c.restore();
	if (p.swing && phase > 0.2 && phase < 0.79) {
		c.save();
		c.translate(p.x, p.y);
		c.scale(p.facing, p.step === 2 ? -1 : 1);
		const end = (phase - 0.45) * (p.step === 3 ? 14 : 8) + (p.step === 2 ? 1.15 : 0.35);
		c.globalAlpha = min(1, (0.79 - phase) * 5, (phase - 0.2) * 7);
		for (const [scale, color] of [
			[1, paint],
			[0.9, white],
			[1.14, paint],
		] as const) {
			c.strokeStyle = color;
			c.lineWidth = scale > 1 ? 2 : 3 + output(s) * 4;
			c.beginPath();
			const r = (p.step === 3 ? 105 : 83) * scale;
			c.ellipse(0, 0, r, r * 0.86, 0, end - (p.step === 3 ? 3 : 1.4), end + 0.58);
			c.stroke();
		}
		c.restore();
	}
	if (p.shield) {
		const spin = reduced ? 0 : t * 4;
		const g = c.createRadialGradient(p.x, p.y, 48, p.x, p.y, 83);
		g.addColorStop(0, '#359aff00');
		g.addColorStop(1, paint + 'aa');
		ellipse(c, g, p.x, p.y, 83);
		ellipse(c, white, p.x, p.y, 83, 83, 3);
		for (let j = 0; j < 6; j++) {
			c.strokeStyle = paint;
			c.lineWidth = 4;
			c.beginPath();
			c.arc(p.x, p.y, 89, spin + (j * tau) / 6, spin + (j * tau) / 6 + 0.76);
			c.stroke();
		}
	}
	if (p.fall || p.down) return;
	for (let n = 0; n < s.skills.orbit; n++) {
		const pos = disc(s, n);
		c.save();
		c.translate(pos.x, pos.y);
		if (!reduced) c.rotate(t * 16);
		glow(c, gold, 0, 0, 33);
		for (let j = 0; j < 3; j++) {
			c.rotate(tau / 3);
			poly(c, white, -5, 0, 3, -11, 27, -3, 11, 0, 0, 9);
		}
		ellipse(c, ink, 0, 0, 6);
		c.restore();
	}
};

export const battle = function (c: Brush, art: Art, s: Run, reduced: boolean) {
	const t = reduced ? 0 : s.elapsed;
	const heat = s.p.burn > 0;
	c.save();
	c.translate(s.shake * sin(t * 160), s.shake * sin(t * 123) * 0.56);
	scenery(c, art, s.stage, s.camera, t);
	c.translate(640 - s.camera, 0);
	for (const f of [s.p, ...s.foes]) ellipse(c, '#080712ac', f.x, floor + 3, 46, 6);
	for (const d of s.drops) {
		glow(c, gold, d.x, d.y, 19);
		poly(c, white, d.x - 6, d.y, d.x, d.y - 9, d.x + 6, d.y, d.x, d.y + 9);
	}
	for (const f of s.foes) if (abs(f.x - s.camera) < 798) foe(c, s, f, reduced ? s.elapsed * 0.65 : t, reduced);
	for (const v of s.sparks)
		if (v.kind === 'dash') {
			c.globalAlpha = (0.14 - v.t) * 2;
			drawHero(c, v.x, v.y, v.size, 'dash', 0.6);
			c.globalAlpha = 1;
			if (s.skills.flame) glow(c, '#ff6224', v.x, v.y, 51);
		}
	fighter(c, s, s.elapsed, reduced);
	for (const b of s.shots) {
		const color = b.enemy ? coral : heat ? gold : cyan;
		const r = b.enemy ? 13 : 5 + min(8, b.power * 0.14);
		line(c, color + '83', r, b.x, b.y, b.x - b.vx * 0.057, b.y - b.vy * 0.057);
		glow(c, color, b.x, b.y, 3 * r);
		ellipse(c, b.enemy ? '#9e0927' : color, b.x, b.y, r);
		ellipse(c, white, b.x, b.y, r * 0.64);
	}
	for (const ray of s.rays) beam(c, ray, t, heat);
	const front = s.rays[0]?.end;
	if (s.clash && front) {
		impact(c, { ...front, kind: 'break', size: 98 + 8 * sin(t * 42), seed: t * 19, t: 0.042 }, heat);
		ellipse(c, white, front.x, front.y, 32);
		ellipse(c, heat ? gold : cyan, front.x, front.y, 42, 42, 3);
	}
	for (const v of s.sparks) if (v.kind !== 'dash') impact(c, v, heat);
	c.restore();
};
