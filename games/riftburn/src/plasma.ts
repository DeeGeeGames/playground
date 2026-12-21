import {
	dashTrailTime,
	distance,
	output,
	radius,
	shieldRadius,
	stand,
	windupFrames,
	type Point,
	type Ray,
	type Run,
	type Shot,
	type Spark,
} from './model';
import { windupCel } from './motion';
import { cyan, glow, gold, load, poly, text, white, type Brush } from './paint';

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

export const loadPlasma = async function () {
	const [arcs, flames, sparks] = await Promise.all([load('fx/arcs'), load('fx/aura'), load('fx/sparks')]);
	// Prepare the full animation during loading. Decoding this sheet on the
	// first flying or charging frame can stall the start of the move.
	const aura = await createImageBitmap(flames);
	return { arcs, aura, sparks };
};
export type Plasma = Awaited<ReturnType<typeof loadPlasma>>;

const tint = { ice: 0, fire: 1, enemy: 2, white: 3 } as const;
type Tint = typeof tint[keyof typeof tint];
const element = function (hot: boolean) {
	return hot ? tint.fire : tint.ice;
};

// The flare, drifting ember and projectile share the same colour rows.
const particle = function (
	c: Brush,
	fx: Plasma,
	kind: 'flare' | 'ember' | 'orb',
	color: Tint,
	x: number,
	y: number,
	w: number,
	h = w,
) {
	const size = fx.sparks.width / 3;
	const column = kind === 'flare' ? 0 : kind === 'ember' ? 1 : 2;
	c.drawImage(fx.sparks, column * size, color * size, size, size, x - w, y - h, w * 2, h * 2);
};

export const enemyCharge = function (c: Brush, fx: Plasma, x: number, y: number, r: number) {
	glow(c, '#ff003d', x, y, r * 2.6);
	particle(c, fx, 'orb', tint.enemy, x, y, 12 + r * 2.2);
};

export const bolt = function (c: Brush, fx: Plasma, b: Shot) {
	const color = b.enemy ? tint.enemy : element(!!b.heat);
	const r = b.enemy ? 13 : 5 + min(8, b.power * 0.14);
	const tail = Math.hypot(b.vx, b.vy) * (b.enemy ? 0.096 : 0.051);
	c.save();
	c.translate(b.x, b.y);
	c.rotate(Math.atan2(b.vy, b.vx));
	c.globalAlpha *= b.enemy ? 0.68 : 0.86;
	particle(c, fx, 'ember', color, -tail * 0.64, 0, tail, r * 1.6);
	c.restore();
	if (b.enemy) glow(c, '#610023e0', b.x, b.y, r * 2.1);
	particle(c, fx, 'orb', color, b.x, b.y, 2.9 * r);
};

// The bright ridge is at 3/4 of the cell radius. The remaining space lets
// the colour fall off on both sides of the guard and the moving strike.
const arcColumn = { ring: 0, strike: 1, spin: 2 } as const;
const arc = function (c: Brush, fx: Plasma, r: number, heat: number, angle: number, kind: keyof typeof arcColumn) {
	const size = fx.arcs.width / 3;
	const edge = (r * 4) / 3;
	const sx = arcColumn[kind] * size;
	c.save();
	c.rotate(angle);
	const opacity = c.globalAlpha;
	if (heat < 1) {
		c.globalAlpha = opacity * (1 - heat * heat);
		c.drawImage(fx.arcs, sx, 0, size, size, -edge, -edge, edge * 2, edge * 2);
	}
	if (heat > 0) {
		c.globalAlpha = opacity * heat;
		c.drawImage(fx.arcs, sx, size, size, size, -edge, -edge, edge * 2, edge * 2);
	}
	c.restore();
};

export const slash = function (c: Brush, fx: Plasma, s: Run, phase: number) {
	const p = s.p;
	const spin = p.step === 3;
	const end = (phase - 0.45) * (spin ? 14 : 8) + (p.step === 2 ? 1.15 : 0.35) + 0.58;
	c.save();
	c.translate(p.x, p.y);
	c.scale(p.facing, p.step === 2 ? -0.86 : 0.86);
	c.globalAlpha *= min(1, (0.79 - phase) * 5, (phase - 0.2) * 7);
	const reach = spin ? 105 : 83;
	const kind = spin ? 'spin' : 'strike';
	arc(c, fx, reach, p.heat, end, kind);
	// Stronger hits build a broader, brighter wake behind the leading edge.
	const power = output(s);
	if (power > 1) {
		c.globalAlpha *= min(0.6, (power - 1) * 0.22);
		arc(c, fx, reach - 8, p.heat, end - 0.16, kind);
	}
	c.restore();
};

const shell = function (c: Brush, fx: Plasma, r: number, heat: number, spin: number, strength: number) {
	if (r < 1) return;
	c.save();
	c.globalAlpha *= strength;
	arc(c, fx, r, heat, spin, 'ring');
	c.restore();
};

export const shield = function (c: Brush, fx: Plasma, s: Run, t: number) {
	const { x, y, heat } = s.p;
	c.save();
	c.translate(x, y);
	shell(c, fx, shieldRadius, heat, t * 1.3, 1);
	for (const side of [-1, 1]) {
		const a = 0.83 - t * 1.69 + side * Math.PI / 2;
		const x = shieldRadius * cos(a);
		const y = shieldRadius * sin(a);
		glow(c, heat > 0.5 ? gold : cyan, x, y, 21);
		particle(c, fx, 'ember', tint.white, x, y, 13, 12);
	}
	c.restore();
};

// Follow each recorded step, including the change of direction when a dash
// hits the bridge or ceiling. Older parts of the plume cool first.
export const dashTrail = function (c: Brush, fx: Plasma, point: Spark, heat: number, flame: boolean) {
	const life = 1 - point.t / dashTrailTime;
	const end = point.cometEnd;
	c.save();
	c.globalAlpha *= life * 0.8;
	c.translate(point.x, point.y);
	if (flame) particle(c, fx, 'flare', tint.fire, 0, 0, 48, 53);
	if (end) {
		const color = element(heat > 0.5);
		c.rotate(Math.atan2(end.y - point.y, end.x - point.x));
		particle(c, fx, 'ember', color, 0, 0, 62, life * 57);
		for (const side of [-1, 1]) {
			const d = 25 + 8 * cos(point.t * 42 + side);
			particle(c, fx, 'ember', color, -18, side * d, 42, 5 * life);
		}
	}
	c.restore();
};

export const aura = function (c: Brush, fx: Plasma, s: Run, t: number) {
	const p = s.p;
	const rush = p.dash?.cometHits ? p.dash : null;
	const build = rush ? min(1, 1 + rush.frame / windupFrames) : 0;
	const strength = max(p.flare, p.heat, rush ? 0.6 + build * 0.4 : 0);
	const opacity = max(strength, p.flight && p.life > 0 ? 0.52 : 0);
	if (!opacity) return;
	const color = element(p.heat > 0.5);
	c.save();
	c.globalAlpha *= opacity;
	c.translate(p.x, p.y);
	if (p.charge) shell(c, fx, radius(s), p.heat, -t * 0.8, 0.44);
	if (p.charge && !p.flight && p.y === stand) {
		c.save();
		c.translate(0, 47);
		c.scale(1, 0.14);
		const wave = (t * 1.55 + 0.25) % 1;
		shell(c, fx, 42 + wave * 95, p.heat, t * 2, 0.82 * sin(wave * Math.PI));
		c.restore();
	}
	if (p.y === stand && !p.flight) {
		c.save();
		c.translate(0, 53);
		c.scale(1, 0.19);
		c.globalCompositeOperation = 'lighter';
		glow(c, color === tint.ice ? '#087bffd0' : '#ff5500c0', 0, 0, 108);
		c.restore();
	}
	const windup = rush && windupCel(p);
	if (windup) {
		for (const [dx, y] of p.y < stand ? windup.air : windup.ground) {
			particle(c, fx, 'flare', color, p.facing * dx, y, 17 + 25 * build);
		}
		shell(c, fx, 113 - 60 * build, p.heat, build, 0.78);
	} else if (rush) {
		c.rotate(Math.atan2(rush.direction.y, rush.direction.x) - Math.PI / 2);
		c.scale(0.76, 1.12);
		arc(c, fx, 57, p.heat, Math.PI + 0.22, 'spin');
	} else if (p.flight) c.scale(0.64 + 0.36 * strength, 0.82 + 0.18 * strength);

	// The two six-by-six loops share timing so Burn can crossfade mid-frame.
	const width = fx.aura.width / 6;
	const height = fx.aura.height / 12;
	const frame = Math.floor(t * 30 + 1e-6) % 36;
	const sx = (frame % 6) * width;
	const sy = Math.floor(frame / 6) * height;
	const alpha = c.globalAlpha;
	c.translate(0, 49);
	c.scale(0.95, 0.92 + 0.16 * p.heat + 0.025 * sin(t * 9));
	if (p.heat < 1) {
		c.globalAlpha = alpha * (1 - p.heat * p.heat);
		c.drawImage(fx.aura, sx, sy, width, height, -112, -216, 224, 240);
	}
	if (p.heat > 0) {
		c.globalAlpha = alpha * p.heat;
		c.drawImage(fx.aura, sx, sy + fx.aura.height / 2, width, height, -112, -216, 224, 240);
	}
	c.rotate(-Math.PI / 2);
	for (let j = 0; j < 27; j++) {
		const v = (t * (0.69 + (j % 5) * 0.15) + j * 0.618) % 1;
		const d = (j % 2 ? 1 : -1) * (43 + sin(j * 14 + t * 1.4) * 27 + 19 * v);
		c.globalAlpha = alpha * sin(v * Math.PI) * 0.84;
		particle(c, fx, 'ember', j % 3 ? color : tint.white, v * 200, d, 4 + (j % 6) * 1.7, 3.7);
	}
	c.restore();
};

export const impact = function (c: Brush, fx: Plasma, e: Spark) {
	const v = min(1, e.t / 0.4);
	const r = e.size;
	const hot = e.kind === 'break' || !!e.heat;
	c.save();
	c.translate(e.x, e.y);
	if (e.kind === 'heal') {
		c.globalAlpha *= max(0, min(1, (0.85 - e.t) * 4));
		text(c, '+' + r, 0, -66 - e.t * 66, 29, '#91ff9e', 'center');
	} else if (e.kind === 'ring' || e.kind === 'wind' || e.kind === 'burn') {
		if (e.kind === 'wind') c.scale(1, 0.26);
		shell(c, fx, r * (1 - (1 - v) ** 4), Number(hot), e.seed + v, 1 - v);
		glow(c, (hot ? gold : cyan) + '5c', 0, 0, r * (1 - v));
	} else {
		const color = e.kind === 'blood' || e.kind === 'kill' ? tint.enemy : element(hot);
		const count = e.kind === 'hit' ? 9 : e.kind === 'kill' ? 15 : 23;
		if (e.kind === 'impact') c.scale(1, 0.38);
		c.rotate(e.seed);
		const alpha = c.globalAlpha;
		c.globalAlpha = alpha * (1 - v) ** 2;
		particle(c, fx, 'flare', color, 0, 0, r * (1.21 - v * 0.95));
		c.globalCompositeOperation = 'lighter';
		for (let j = 0; j < count; j++) {
			c.rotate(2.4 + 0.35 * sin(e.seed + j));
			const length = r * (0.74 + 0.36 * cos(j * 7.95 + e.seed));
			const d = length * (0.38 + v * (2 - v));
			const w = (1 - v) * min(10, length * 0.21) * (j % 2 ? 0.6 : 1);
			const size = length * (1 - v) * (j % 3 ? 0.19 : 0.38);
			c.globalAlpha = alpha * (1 - v) * (j % 3 ? 1 : 0.75);
			particle(c, fx, 'ember', j % 4 ? color : tint.white, d, 0, size, w);
			if (j % 2) particle(c, fx, 'ember', color, d * 1.26 + 5, 4, w, w * 0.84);
		}
	}
	c.restore();
};

export const clash = function (c: Brush, fx: Plasma, front: Point, t: number, heat: boolean) {
	c.save();
	c.translate(front.x, front.y);
	const r = 42 + 3 * sin(t * 19);
	const color = element(heat);
	glow(c, '#ffbc5194', 0, 0, r * 2.4);
	shell(c, fx, r, Number(heat), t * 3, 0.72);
	particle(c, fx, 'flare', color, 0, 0, r * 1.9);
	c.globalCompositeOperation = 'lighter';
	particle(c, fx, 'ember', tint.white, -12, 0, 113, 10);
	// Feed the collision with a continuous spray of short-lived sparks.
	for (let j = 0; j < 28; j++) {
		c.rotate(2.4);
		const v = (t * (2.3 + j % 3) + j * 0.618) % 1;
		const d = (0.37 + v * (2 - v)) * (74 + 26 * sin(71 * j));
		c.globalAlpha = 1 - v * v;
		particle(c, fx, 'ember', j % 3 ? color : tint.white, d, 0, 4 + 24 * (1 - v), 4 + j % 4);
	}
	c.restore();
};
