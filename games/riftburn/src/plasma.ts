import {
	dashTrailTime,
	direction,
	distance,
	radius,
	shieldRadius,
	stand,
	tau,
	windupFrames,
	type Point,
	type Ray,
	type Run,
	type Spark,
} from './model';
import { windupCel } from './motion';
import { coral, cyan, ellipse, glow, gold, poly, text, white, type Brush } from './paint';

const { sin, cos, min, max } = Math;
const ice = { edge: '#374dff', mid: '#008aff', light: '#04edff', core: '#bfffff' };
const fire = { edge: '#f50f39', mid: '#ff5e12', light: '#ffbe20', core: '#fff997' };
const voidFire = { edge: '#87004a', mid: '#fc004f', light: '#ff368c', core: '#ffbad5' };

// Blend light intensities so the middle of the Burn transition stays bright.
const warm = function (cool: string, hot: string, heat: number) {
	if (heat <= 0) return cool;
	if (heat >= 1) return hot;
	const channel = function (i: number) {
		const a = parseInt(cool.slice(i, i + 2), 16);
		const b = parseInt(hot.slice(i, i + 2), 16);
		const value = Math.sqrt((1 - heat) * a * a + heat * b * b);
		return Math.round(value).toString(16).padStart(2, '0');
	};
	return '#' + channel(1) + channel(3) + channel(5);
};

const palette = function (heat: number) {
	return {
		edge: warm(ice.edge, fire.edge, heat),
		mid: warm(ice.mid, fire.mid, heat),
		light: warm(ice.light, fire.light, heat),
		core: warm(ice.core, fire.core, heat),
	};
};

// Keep the opacity mask off the game canvas so the scene underneath is untouched.
let layer: Brush | null = null;
const drawHalo = function (c: Brush, length: number, w: number, cap: number, colors: typeof ice) {
	if (!layer) {
		const canvas = document.createElement('canvas');
		canvas.width = 256;
		canvas.height = 96;
		layer = canvas.getContext('2d');
	}
	if (!layer) return;
	const { edge, mid, light, core } = colors;
	const { width, height } = layer.canvas;
	layer.clearRect(0, 0, width, height);
	const halo = layer.createLinearGradient(0, 0, 0, height);
	const feather = layer.createLinearGradient(0, 0, width, 0);
	// Reserve enough samples for a soft falloff on very long, narrow rays.
	const fade = max(4 / width, cap / length);
	for (const side of [-1, 1]) {
		halo.addColorStop(0.5 + side * 0.5, edge + '00');
		halo.addColorStop(0.5 + side * 0.27, edge + '37');
		halo.addColorStop(0.5 + side * 0.18, mid + '7a');
		halo.addColorStop(0.5 + side * 0.12, light + 'aa');
		halo.addColorStop(0.5 + side * 0.06, core + 'ed');
		feather.addColorStop(0.5 + side * 0.5, '#ffffff00');
		feather.addColorStop(0.5 + side * (0.5 - fade), '#ffffff');
	}
	halo.addColorStop(0.5, '#ffffff');
	layer.fillStyle = halo;
	layer.fillRect(0, 0, width, height);
	layer.globalCompositeOperation = 'destination-in';
	layer.fillStyle = feather;
	layer.fillRect(0, 0, width, height);
	layer.globalCompositeOperation = 'source-over';
	c.drawImage(layer.canvas, 0, -w * 2.6, length, w * 5.2);
};

// Let the colour and opacity fall away together at the edges. The luminous
// centre follows the hit ray even as the filaments around it surge forward.
export const beam = function (c: Brush, ray: Ray, t: number, heat: number) {
	const length = distance(ray, ray.end);
	if (length < 0.01 || ray.width <= 0) return;
	const colors = ray.enemy ? voidFire : palette(heat);
	const { light, core } = colors;
	const w = min(length * 0.3, ray.width * (1 + 0.037 * sin(t * 18)));
	c.save();
	c.translate(ray.x, ray.y);
	c.rotate(Math.atan2(ray.end.y - ray.y, ray.end.x - ray.x));
	const cap = min(w * 1.7, length * 0.5);
	drawHalo(c, length, w, cap, colors);
	const taper = function (x: number) {
		const u = min(1, min(x, length - x) / (cap * 1.8));
		return u * (2 - u);
	};
	const steps = Math.ceil(length / 9);
	for (const side of [-1, 1]) {
		// Broken ribbons with independent rates. Their phase depends on
		// distance from the palm, so re-targeting doesn't stretch the pattern.
		for (let n = 0; n < 3; n++) {
			c.fillStyle = n === 0 ? '#ffffffdf' : n === 1 ? light + 'a8' : core + '6b';
			c.beginPath();
			for (const pass of [1, -1]) {
				for (let j = 0; j <= steps; j++) {
					const x = min(length, (pass === 1 ? j : steps - j) * 9);
					const a = x * (0.027 + n * 0.009) - t * (14 + n * 3) + side * 2;
					const swell = sin(a) + 0.44 * sin(2.31 * a + side * x * 0.009);
					const offset = n === 0 ? 0.08 : n === 1 ? 0.63 : 0.96;
					const y = offset + n * 0.115 * swell + pass * (n === 2 ? 0.04 : 0.095) * (1 + cos(a * 1.35));
					c.lineTo(x, side * w * y * taper(x));
				}
			}
			c.fill();
		}
	}
	const opacity = c.globalAlpha;
	for (let j = 0; j < 5; j++) {
		const period = 130 + j * 14;
		const advance = ((820 + j * 75) * t + 223 * j) % period;
		for (let x = advance; x < length; x += period) {
			const y = (j % 2 ? 1 : -1) * (1.18 + 0.6 * sin(x / 87 + j * 14)) * w;
			const span = min(x, 36 + 27 * cos(x / 150 + j));
			c.globalAlpha = opacity * taper(x);
			poly(c, j % 2 ? light + 'cb' : core + 'c4', x, y, x - span, y + 3, x - min(6, span), y - 1.5);
		}
	}
	c.restore();
	const source = min(15, w * 0.75);
	glow(c, light + 'ca', ray.x, ray.y, 2.7 * source);
	glow(c, white, ray.x, ray.y, source * 1.2);
};

// A hollow pressure front. Leave the centre clear for the fighter and
// telegraphs, with a soft outer glow and narrow, tapering specular arcs.
const shell = function (c: Brush, r: number, color: string, spin: number, strength: number) {
	if (r < 1) return;
	const g = c.createRadialGradient(0, 0, r * 0.56, 0, 0, r * 1.13);
	g.addColorStop(0, color + '00');
	g.addColorStop(0.56, color + '1a');
	g.addColorStop(0.73, color + '66');
	g.addColorStop(0.77, color + 'ca');
	g.addColorStop(0.79, color + '45');
	g.addColorStop(1, color + '00');
	c.save();
	c.globalAlpha *= strength;
	ellipse(c, g, 0, 0, r * 1.13);
	for (let j = 0; j < 5; j++) {
		const a = spin + (tau * j) / 5;
		const sweep = 0.24 + 0.13 * cos(j * 4 + spin);
		const d = r + (j % 2 ? 3 : -1);
		c.beginPath();
		c.arc(0, 0, d, a - sweep, a + sweep);
		const inner = d / cos(sweep) - min(5, d * 0.22);
		c.quadraticCurveTo(inner * cos(a), inner * sin(a), d * cos(a - sweep), d * sin(a - sweep));
		c.fillStyle = white;
		c.fill();
	}
	c.restore();
};

export const shield = function (c: Brush, s: Run, t: number, reduced: boolean) {
	const { x, y, heat } = s.p;
	const spin = reduced ? 0 : t * 1.3;
	c.save();
	c.translate(x, y);
	const color = warm(cyan, gold, heat);
	shell(c, shieldRadius, color, spin, 1);
	for (const side of [-1, 1]) {
		const a = 0.83 - spin * 1.3 + (side * Math.PI) / 2;
		glow(c, color + '93', shieldRadius * cos(a), shieldRadius * sin(a), 22);
		glow(c, '#ffffffc0', shieldRadius * cos(a), shieldRadius * sin(a), 9);
	}
	c.restore();
};

// Trace the actual dash steps, including any slide along the bridge or ceiling.
// The head stays at the last contact point while the tail burns away.
export const cometTrail = function (c: Brush, trail: readonly Spark[], heat: number) {
	const tail = trail[0];
	const head = trail.at(-1);
	const end = head?.cometEnd;
	if (!tail || !head || !end || distance(tail, end) < 1) return;
	const { edge, mid, light, core } = palette(heat);
	const axis = direction(tail, end);
	c.save();
	const life = 1 - head.t / dashTrailTime;
	c.globalAlpha *= life * life;
	const ribbon = function (offset: number, width: number, color: string) {
		const streak = c.createLinearGradient(tail.x, tail.y, end.x, end.y);
		streak.addColorStop(0, color + '00');
		streak.addColorStop(0.48, color + 'bb');
		streak.addColorStop(1, head.t ? color + '00' : color);
		c.fillStyle = streak;
		c.beginPath();
		c.moveTo(tail.x - axis.y * offset, tail.y + axis.x * offset);
		for (const side of [1, -1]) {
			for (let i = 0; i < trail.length; i++) {
				const j = side === 1 ? i : trail.length - 1 - i;
				const point = trail[j]?.cometEnd;
				if (!point) continue;
				const u = (j + 1) / trail.length;
				const taper = head.t ? sin(u * Math.PI) * life : u;
				const r = offset + side * width * taper;
				c.lineTo(point.x - axis.y * r, point.y + axis.x * r);
			}
		}
		c.fill();
	};
	ribbon(0, 30, edge);
	ribbon(0, 24, mid);
	ribbon(0, 15, light);
	ribbon(0, 7, core);
	ribbon(-33, 2, light);
	ribbon(26, 2.5, core);
	c.restore();
};

export const aura = function (c: Brush, s: Run, t: number) {
	const p = s.p;
	const rush = p.dash?.cometHits ? p.dash : null;
	const build = rush ? min(1, 1 + rush.frame / windupFrames) : 0;
	const strength = max(p.flare, p.heat, rush ? 0.6 + build * 0.4 : 0);
	const opacity = max(strength, p.flight && p.life > 0 ? 0.52 : 0);
	if (!opacity) return;
	const { mid, light, core } = p.heat ? fire : ice;
	c.save();
	c.globalAlpha *= opacity;
	c.translate(p.x, p.y);
	if (p.charge) shell(c, radius(s), light, -t * 0.8, 0.42);
	if (p.charge && !p.flight && p.y === stand) {
		c.save();
		c.translate(0, 47);
		c.scale(1, 0.14);
		const wave = (t * 1.55 + 0.25) % 1;
		shell(c, 42 + wave * 95, light, t * 2, 0.82 * sin(wave * Math.PI));
		c.restore();
	}
	const windup = rush && windupCel(p);
	if (windup) {
		for (const [dx, y] of p.y < stand ? windup.air : windup.ground) {
			const x = p.facing * dx;
			glow(c, light, x, y, 16 + 23 * build);
			glow(c, white, x, y, 6 + 10 * build);
		}
		shell(c, 113 - 60 * build, light, build, 0.78);
	} else if (rush) {
		c.rotate(Math.atan2(rush.direction.y, rush.direction.x) - Math.PI / 2);
		c.scale(0.76, 1.12);
		glow(c, core, 0, 35, 52);
		for (const side of [-1, 1]) {
			c.beginPath();
			c.moveTo(0, 65);
			c.quadraticCurveTo(side * 59, 59, side * 68, -43);
			c.quadraticCurveTo(side * 48, 54, 0, 59);
			c.fillStyle = core;
			c.fill();
		}
	} else if (p.flight) c.scale(0.64 + 0.36 * strength, 0.82 + 0.18 * strength);
	c.translate(0, 49);
	const height = 147 + p.heat * 33 + 6 * sin(t * 9);
	glow(c, mid + 'b8', 0, -58, 111);
	glow(c, light + '84', 0, -49, 75);
	const flare = c.createLinearGradient(0, 0, 0, -height);
	flare.addColorStop(0, light + '00');
	flare.addColorStop(0.24, core + '70');
	flare.addColorStop(0.67, light + '65');
	flare.addColorStop(1, mid + '22');
	const streak = c.createLinearGradient(0, 0, 0, -height);
	streak.addColorStop(0, core + '00');
	streak.addColorStop(0.48, core + 'aa');
	streak.addColorStop(1, core + '55');
	for (const side of [-1, 1]) {
		c.save();
		c.scale(side, 1);
		for (let j = 0; j < 9; j++) {
			const wave = t * (6 + j * 0.41) + side * 1.3 + j * 7.74;
			const x = 16 + 5 * j;
			const bend = x + 10 * sin(wave) + 17;
			const tip = x - 8 + 21 * cos(wave * 0.67);
			const h = height * (1.03 - 0.047 * j + 0.15 * sin(wave));
			const waist = tip + 11 * sin(wave * 0.86);
			const width = j % 3 ? 26 : 11;
			c.beginPath();
			c.moveTo(x - 15, 5);
			c.bezierCurveTo(bend, -h * 0.31, waist, -h * 0.58, tip, -h);
			c.bezierCurveTo(waist + 3, -h * 0.76, bend + width, -h * 0.46, x - 12, 5);
			c.fillStyle = j % 3 ? flare : streak;
			c.fill();
		}
		c.restore();
	}
	for (let j = 0; j < 24; j++) {
		const v = (t * (0.69 + (j % 5) * 0.15) + j * 0.618) % 1;
		const x = (j % 2 ? 1 : -1) * (39 + sin(j * 14 + t * 1.4) * 27 + 15 * v);
		const y = -v * height;
		const width = 1.8 * sin(v * Math.PI);
		poly(c, j % 3 ? light : white, x - width, y, x, y - width * (5 + (j % 6)), x + width, y, x, y + width * 2);
	}
	c.restore();
};

export const impact = function (c: Brush, e: Spark, heat: boolean) {
	const v = min(1, e.t / 0.4);
	const r = e.size;
	const color = e.kind === 'blood' || e.kind === 'kill' ? coral : e.kind === 'break' || heat ? gold : cyan;
	c.save();
	c.translate(e.x, e.y);
	if (e.kind === 'heal') {
		c.globalAlpha *= max(0, min(1, (0.85 - e.t) * 4));
		text(c, '+' + r, 0, -66 - e.t * 66, 29, '#91ff9e', 'center');
	} else if (e.kind === 'ring' || e.kind === 'wind' || e.kind === 'burn') {
		if (e.kind === 'wind') c.scale(1, 0.26);
		shell(c, r * (1 - (1 - v) ** 4), color, e.seed + v, 1 - v);
		glow(c, color + '5c', 0, 0, r * (1 - v));
	} else {
		if (e.kind === 'impact') c.scale(1, 0.38);
		const count = e.kind === 'hit' ? 8 : e.kind === 'kill' ? 12 : 17;
		c.globalAlpha *= (1 - v) ** 1.45;
		glow(c, color + 'cf', 0, 0, r * (1.14 - v));
		glow(c, '#ffffffeb', 0, 0, r * (0.56 - v * 0.55));
		c.rotate(e.seed);
		for (let j = 0; j < count; j++) {
			c.rotate(tau / count);
			const length = r * (0.73 + 0.33 * cos(j * 7.95 + e.seed));
			const d = length * v;
			const w = (1 - v) * min(5, length * 0.1) * (j % 2 ? 0.64 : 1);
			const tint = j % 2 ? color : e.kind === 'kill' ? '#ffdbb9cb' : white;
			poly(c, tint, d * 0.55, 0, d, -w, d + length * 0.8, 0, d, w);
			if (j % 2) ellipse(c, color, d + length * 0.91, 3, w * 0.56);
		}
	}
	c.restore();
};

export const clash = function (c: Brush, front: Point, t: number, heat: boolean) {
	c.save();
	c.translate(front.x, front.y);
	const r = 42 + 3 * sin(t * 19);
	glow(c, '#ffdc90c5', 0, 0, r * 2.2);
	shell(c, r, heat ? gold : cyan, t * 4, 0.82);
	impact(c, { x: 0, y: 0, kind: 'break', size: 105, seed: t * 5, t: 0.042 }, heat);
	glow(c, '#ffffff', 0, 0, r * 0.82);
	c.restore();
};
