import { createArena } from './arena';
import { drawFighter, type Pose } from './fighters';
import { FLIGHT, output, type Duel, type Fighter } from './duel';

type Brush = CanvasRenderingContext2D;
const aqua = { edge: '#2737f6', mid: '#009fff', light: '#4ffbff', core: '#e0ffff' };
const fire = { edge: '#dc0c56', mid: '#ff4a18', light: '#ffb721', core: '#ffffcc' };
type Colors = typeof aqua;
const center = 209;
const tau = 2 * Math.PI;
const { sin, cos, round } = Math;

const glow = function (ctx: Brush, x: number, y: number, size: number, color: string) {
	const gradient = ctx.createRadialGradient(x, y, 0, x, y, size);
	gradient.addColorStop(0, color);
	gradient.addColorStop(1, color.slice(0, 7) + '00');
	ctx.fillStyle = gradient;
	ctx.fillRect(x - size, y - size, size * 2, size * 2);
};

const orb = function (ctx: Brush, x: number, y: number, radius: number, paint: string) {
	ctx.fillStyle = paint;
	ctx.beginPath();
	ctx.arc(x, y, radius, 0, tau);
	ctx.fill();
};

// Draw the fighter's aura in three nested, changing flame contours.
const aura = function (ctx: Brush, t: number, colors: Colors, strength: number, burning: boolean) {
	const frame = Math.floor(t * 16);
	const w = 23 + strength * 10;
	const h = 62 + strength * 25;
	glow(ctx, 0, -49, h, colors.light + 'bb');
	const layers = [burning ? '#ff2577cc' : colors.edge + 'aa', colors.mid, colors.light];
	for (const [layer, color] of layers.entries()) {
		const gradient = ctx.createLinearGradient(0, -h, 0, 0);
		gradient.addColorStop(0, color);
		gradient.addColorStop(0.65, color.slice(0, 7) + 'bb');
		gradient.addColorStop(1, color.slice(0, 7) + '00');
		ctx.fillStyle = gradient;
		ctx.beginPath();
		ctx.moveTo(-w * 0.6, 0);
		for (let i = 0; i <= 38; i++) {
			const u = i / 19 - 1;
			const taper = 1 - u * u;
			const flicker = sin(frame * 0.9 + i * 22.93) * cos(i * 3.1 + frame * 0.36);
			const point = i % 2 === 0 ? 0.95 + flicker * 0.23 : 0.65 + flicker * 0.14;
			const extent = point * (1 - 0.13 * layer);
			const x = w * (u * (1.35 - layer * 0.16) - 0.35 * extent + flicker * 0.15);
			ctx.lineTo(round(x), -round(2 + h * (0.19 + Math.sqrt(taper)) * extent));
		}
		ctx.lineTo(round(w * 0.67), 0);
		ctx.fill();
	}
	for (let i = 0; i < 31; i++) {
		const p = (t * (0.57 + i % 7 * 0.13) + i * 0.629) % 1;
		const x = round(cos(i * 3.47) * (w + 4 + (i % 6) * 2) - 16 * p);
		const y = round(-p * h * 1.3) - 8;
		ctx.fillStyle = i % 3 ? colors.light : colors.core;
		ctx.fillRect(x, y, i % 2 + 1, round(1 + (1 - p) * (i % 6) * 1.6));
	}
};

const beam = function (ctx: Brush, reach: number, width: number, t: number, colors: Colors) {
	// The origin is the fighter's palm. The beam travels along positive X.
	for (const [scale, paint] of [[2.9, colors.edge + '33'], [1.75, colors.edge], [1.5, colors.mid],
		[1.14, colors.light], [0.76, colors.core], [0.52, '#ffffff']] as const) {
		ctx.fillStyle = paint;
		ctx.beginPath();
		for (const side of [-1, 1]) {
			for (let i = 0; i <= 48; i++) {
				const x = reach * (side === -1 ? i : 48 - i) / 48;
				const ripple = sin(x / 7 - t * 30 + side * 4) + 0.65 * sin(x / 3 - t * 23 + scale);
				const flare = Math.max(0, 1 - (reach - x) / 32) ** 2;
				ctx.lineTo(round(x), round(side * (width + ripple + flare * 5) * scale));
			}
		}
		ctx.fill();
	}
	for (let i = 0; i < 30; i++) {
		const x = round(((i * 0.463 + t * (1.4 + i % 5 * 0.37)) % 1) * reach);
		const y = (i % 2 ? 1 : -1) * round(width * (0.84 + 1.9 * ((i * 0.267) % 1)));
		ctx.fillStyle = i % 3 ? colors.light : colors.core;
		ctx.fillRect(x, y, -Math.min(x, 6 + i % 8 * 4), 1 + i % 2);
	}
	glow(ctx, 0, 0, width * 3.7, colors.light);
	orb(ctx, 0, 0, width * (1.03 + sin(t * 30) * 0.1), colors.core);
};

const burst = function (ctx: Brush, x: number, t: number, size: number, color: string) {
	const frame = Math.floor(t * 22);
	glow(ctx, x, center, size * 3.5, '#fffbb8bf');
	for (let i = 0; i < 26; i++) {
		const a = i * tau / 26 + sin(frame + i) * 0.1;
		const distance = size * (1.8 + cos(11 * i + frame) + (i % 4) * 0.24);
		const dx = cos(a);
		const dy = sin(a);
		ctx.beginPath();
		ctx.moveTo(x + dx * size - dy * 3, center + dy * size + dx * 3);
		ctx.lineTo(round(x + dx * distance), round(center + dy * distance));
		ctx.lineTo(x + dx * size + dy * 3, center + dy * size - dx * 3);
		ctx.fillStyle = i % 3 ? '#fffdee' : color;
		ctx.fill();
	}
	for (let i = 0; i < 55; i++) {
		const p = (i * 0.271 + t * (0.8 + i % 6 * 0.24)) % 1;
		const angle = i * 2.4;
		const length = (1 + p * (1.5 + i % 6 * 0.45)) * size;
		const dx = cos(angle);
		const dy = sin(angle);
		const px = round(x + dx * length);
		const py = round(center + dy * length);
		ctx.fillStyle = i % 2 ? '#ffffff' : dx < 0 ? aqua.light : fire.light;
		ctx.fillRect(px, py, 2, 2);
		if (i % 3) {
			ctx.strokeStyle = ctx.fillStyle;
			ctx.beginPath();
			ctx.moveTo(px, py);
			ctx.lineTo(round(px - dx * 12 * (1 - p)), round(py - dy * 12 * (1 - p)));
			ctx.stroke();
		}
	}
	orb(ctx, x, center, size * 1.16, color);
	orb(ctx, x, center, size, '#ffffff');
};

const lightning = function (ctx: Brush, x: number, frame: number, color: string) {
	const direction = frame % 2 ? -1 : 1;
	ctx.beginPath();
	ctx.moveTo(x, center);
	for (let i = 1; i < 10; i++) {
		const px = sin(i * 17.42 + frame) * i * 1.8 + 11 * sin(i + frame * 4.7);
		ctx.lineTo(round(x + px), center + direction * i * 7);
	}
	ctx.strokeStyle = color;
	ctx.lineWidth = 3;
	ctx.stroke();
	ctx.strokeStyle = '#ffffff';
	ctx.lineWidth = 1;
	ctx.stroke();
};

export const createScene = function (canvas: HTMLCanvasElement) {
	const ctx = canvas.getContext('2d', { alpha: false });
	if (!ctx) throw new Error('Canvas unavailable');
	const arena = createArena();
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	ctx.imageSmoothingEnabled = false;

	return function (duel: Duel, time: number, demo: boolean, charging: boolean) {
		const { phase, front, elapsed, hero, rival, struck } = duel;
		const t = reduced && demo ? 1 : time;
		const impact = phase === 'impact';
		const followThrough = impact && !duel.burnout && elapsed < 0.23;
		const firing = demo || phase === 'clash';
		const travel = demo ? 1 : Math.min(1, elapsed / FLIGHT);
		const crossing = demo ? 320 + round(sin(t * 1.6) * 17 + sin(t * 5) * 3) : round(320 + front * 175);
		const shake = reduced || demo ? 0 : impact ? 7 * Math.max(0, 1 - elapsed * 2.3) :
			Math.max(0, hero.excess - 0.55) * 1.35 + (Math.max(hero.burn, rival.burn) > 0.65 ? 2 : 0);
		ctx.save();
		if (shake) {
			ctx.fillStyle = '#1d102d';
			ctx.fillRect(0, 0, 640, 360);
			ctx.translate(round(sin(t * 91) * shake), round(cos(t * 137) * shake));
		}
		arena(ctx, t);
		const fighter = function (f: Fighter, side: 'left' | 'right', base: number, colors: Colors) {
			const left = side === 'left';
			const lost = struck === (left ? 'hero' : 'rival');
			const power = demo ? 1.47 : output(f);
			const direction = left ? 1 : -1;
			const charge = !demo && phase === 'gather' && (!left || charging || f.excess > 0);
			const pose: Pose = firing || (followThrough && !lost) ? 'beam' : charge ? 'charge' :
				lost ? impact && elapsed < 0.54 ? 'hit' : f.life ? 'ready' : 'down' :
					phase === 'end' ? 'win' : 'ready';
			const recoil = impact && lost ? round(20 * sin(Math.PI * Math.min(1, elapsed * 1.6))) : 0;
			const x = base - direction * recoil;
			ctx.save();
			ctx.translate(x, 252);
			ctx.scale(direction, 1);
			if (firing || charge) aura(ctx, t + (left ? 0 : 2), colors,
				firing ? power : (0.32 + f.energy / 120 + f.excess), f.excess > 0.45);
			ctx.scale(direction, 1);
			drawFighter(ctx, side, pose, t, power);
			ctx.restore();

			ctx.save();
			ctx.translate(base + direction * 39, center);
			ctx.scale(direction, 1);
			if (firing) {
				const radius = 3 + Math.min(2.6, power) * 5;
				beam(ctx, direction * (crossing - base - direction * 39) * travel, radius, t, colors);
			} else if (charge) {
				for (let i = 0; i < 22; i++) {
					const r = 80 * ((i * 0.638 + t * (1.1 + i % 5 / 7)) % 1);
					ctx.fillStyle = i % 2 ? colors.light : colors.core;
					ctx.fillRect(round(cos(i * 4.12) * r), round(sin(i * 4.12) * r), 2, 2);
				}
			}
			ctx.restore();
			if (f.excess > 0.5 && !reduced) lightning(ctx, x - direction * 31, Math.floor(t * 11), f.burn ? '#ff2c63' : colors.mid);
		};
		fighter(hero, 'left', 106, aqua);
		fighter(rival, 'right', 534, fire);
		if (firing && travel === 1) {
			const size = demo ? 22 : 15 + (output(hero) + output(rival)) * 2.6;
			if (!reduced && Math.sin(t * 7) > 0.3) lightning(ctx, crossing, Math.floor(t * 11), '#ffac30');
			burst(ctx, crossing, t, size + sin(t * 31) * 1.6, '#ffef89');
		}
		if (followThrough) {
			const rightward = struck === 'rival';
			ctx.save();
			ctx.translate(rightward ? 145 : 495, center);
			ctx.scale(rightward ? 1 : -1, 1);
			beam(ctx, 389, 15 * (1 - elapsed / 0.23), t, rightward ? aqua : fire);
			ctx.restore();
		}
		if (impact && elapsed < 0.5) {
			const force = Math.sin(Math.PI * elapsed * 2);
			const blue = (struck === 'rival') !== duel.burnout;
			burst(ctx, struck === 'hero' ? 106 : 534, t, force * 45, blue ? aqua.light : fire.light);
		}
		ctx.restore();
	};
};
