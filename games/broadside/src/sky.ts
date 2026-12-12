import type { Deck } from './deck';
import { horizon, project } from './field';
import { clamp, type Frame, type Run } from './simulation';

const surface = function (canvas: HTMLCanvasElement) {
	const context = canvas.getContext('2d');
	if (!context) throw new Error('Canvas unavailable');
	return context;
};

const sprite = function (paint: (ctx: CanvasRenderingContext2D) => void) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 96;
	const ctx = surface(canvas);
	ctx.translate(48, 48);
	paint(ctx);
	return canvas;
};

const light = function (colors: string[]) {
	return sprite(function (ctx) {
		const ramp = ctx.createRadialGradient(0, 0, 0, 0, 0, 48);
		for (const [index, color] of colors.entries()) ramp.addColorStop(index / (colors.length - 1), color);
		ctx.fillStyle = ramp;
		ctx.fillRect(-48, -48, 96, 96);
	});
};

// Prepaint the silhouettes at a few different wing angles. A surge has a
// longer crimson wake, visible well before it reaches the leading edge.
const wing = function (angle: number, surge: boolean) {
	return sprite(function (ctx) {
		const path = function (color: string, data: string) {
			ctx.fillStyle = color;
			ctx.fill(new Path2D(data));
		};
		if (surge) path('#ff173fa3', 'M-5 7 L1 -48 L6 0 Z');
		for (const side of [-1, 1]) {
			ctx.save();
			ctx.scale(side, 1);
			ctx.rotate(angle);
			path('#0d1220', 'M0 9 L19 -17 L46 -29 L35 4 L15 21 L23 3 L7 18 Z');
			path('#485166', 'M9 4 L19 -15 L43 -26 L27 -8 Z');
			path('#b3d5eb', 'M19 -16 L46 -29 L26 -17 Z');
			ctx.restore();
		}
		path('#0a1020', 'M-19 -4 L-8 -17 L8 -17 L19 -4 L12 16 L0 31 L-12 16 Z');
		ctx.shadowColor = '#ff092d';
		ctx.shadowBlur = 16;
		path('#ff1246', 'M-13 -2 L0 1 L13 -2 L0 21 Z');
		path('#ffdfb9', 'M-6 3 L6 3 L0 10 Z');
	});
};

export const createSky = function (canvas: HTMLCanvasElement, deck: Deck) {
	const ctx = surface(canvas);
	const flare = light(['#fff', '#ffdf83d6', '#ff9a354c', '#ff5d1516', '#ffa04000']);
	const red = light(['#fff4da', '#ff5025a8', '#ff192c45', '#ff112600']);
	const smoke = light(['#242133b0', '#35253182', '#3b2d3819', '#3b2d3800']);
	const swarm = Array.from({ length: 10 }, function (_, i) {
		return wing((i % 5 - 2) * 0.24, i >= 5);
	});
	let width = 1;
	let height = 1;
	let unit = 1;
	const resize = function (w: number, h: number, ratio: number) {
		width = w;
		height = h;
		unit = clamp((w * 0.57 + h * 0.43) / 1100, 0.56, 2.4);
		canvas.width = Math.round(w * ratio);
		canvas.height = Math.round(h * ratio);
		ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
	};
	const glow = function (image: HTMLCanvasElement, x: number, y: number, radius: number) {
		ctx.drawImage(image, x - radius, y - radius, radius * 2, radius * 2);
	};
	const streak = function (x: number, y: number, dx: number, dy: number, color: string, weight: number) {
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.lineTo(x + dx, y + dy);
		ctx.lineWidth = weight * unit;
		ctx.strokeStyle = color;
		ctx.stroke();
	};
	const front = function ({ run, enemies }: Frame) {
		const time = run.time;
		for (const { components: { enemy } } of enemies) {
			const depth = clamp(enemy.y);
			const frame = Math.round(2 + Math.sin(enemy.phase + time * 8) * 2);
			const image = swarm[frame + (enemy.surge ? 5 : 0)];
			if (!image) continue;
			const size = (5 + depth * depth * 24 + enemy.phase * 0.59) * unit * (enemy.surge ? 1.32 : 1);
			const point = project(enemy);
			ctx.globalAlpha = clamp((enemy.y + 0.065) * 4.2, 0, 0.98);
			const x = point.x * width;
			const y = point.y * height;
			ctx.drawImage(image, x - size / 2, y - size / 2, size, size);
			if (depth > 0.45) {
				ctx.fillStyle = '#ff1641';
				ctx.fillRect(x - size * 0.064, y, size * 0.128, size * 0.117);
			}
		}
		ctx.globalAlpha = 1;
		// The shield is the last point at which an enemy can be intercepted.
		const hit = clamp(1 - (time - run.lastBreach) * 3.5);
		const lineY = horizon(0) * height;
		const rise = horizon(1) * height - lineY;
		streak(0, lineY, width, rise, '#0734494f', 2.8);
		streak(0, lineY, width, rise, hit > 0 ? '#ff5e65bb' : '#b9ffffac', 1.2);
		for (let i = 1; i < 32; i++) {
			const tick = i % 4 === 0 ? 6 : 2;
			streak(width * i / 32, lineY + rise * i / 32, 0, tick * unit, '#d3fffdb3', 1.6);
		}
	};
	const battery = function (run: Run) {
		for (const gun of run.guns) {
			const age = run.time - gun.flash;
			const heavy = run.time - gun.heavyFlash < 0.21;
			if (age > 0.084 && !heavy) continue;
			const tip = deck.muzzle(gun.index, gun);
			const fade = heavy ? 1 - (run.time - gun.heavyFlash) / 0.21 : 1 - age / 0.084;
			const size = tip.size * unit * (heavy ? 86 : 32) * (0.43 + fade * 0.57);
			const x = tip.x * width;
			const y = tip.y * height;
			ctx.globalAlpha = fade;
			glow(flare, x, y, size);
			glow(flare, x, y, size * 0.43);
			ctx.drawImage(flare, x - size * 1.5, y - size * 0.09, size * 3, size * 0.18);
		}
		ctx.globalAlpha = 1;
		for (const shot of run.shots) {
			// A tracer starts where the barrel pointed at discharge, before spread.
			const muzzle = deck.muzzle(shot.gun, shot.bearing);
			const target = project(shot);
			const progress = (run.time - shot.start) / (shot.end - shot.start);
			const dx = (muzzle.x - target.x) * width;
			const dy = (muzzle.y - target.y) * height;
			const x = target.x * width + dx * (1 - progress);
			const y = target.y * height + dy * (1 - progress);
			const length = Math.min(progress, shot.heavy ? 0.32 : 0.18);
			const weight = shot.heavy ? 3.6 : 1.25;
			streak(x, y, dx * progress, dy * progress, shot.heavy ? '#ffbe535a' : '#ffb74831', weight);
			streak(x, y, dx * length, dy * length, '#ff862779', weight * 2.5);
			streak(x, y, dx * length, dy * length, '#fff2aa', weight);
			glow(flare, x, y, unit * (shot.heavy ? 19 : 4.5));
		}
	};
	const bursts = function (run: Run) {
		for (const piece of run.fragments) {
			const p = project(piece);
			const age = run.time - piece.born;
			const dx = Math.cos(piece.angle) * 72;
			const dy = Math.sin(piece.angle) * 62;
			const x = p.x * width + age * dx * unit;
			const y = p.y * height + age * (dy + age * 190) * unit;
			ctx.globalAlpha = clamp(1 - age / 0.58);
			if (age < 0.16) glow(flare, x, y, (1 - age / 0.16) * 16 * unit);
			streak(x, y, -dx * 0.055 * unit, -(dy + age * 380) * 0.055 * unit, '#ff9144', 1.65);
		}
		for (const burst of run.bursts) {
			const heavy = burst.kind === 'blast';
			const breach = burst.kind === 'breach';
			const t = (run.time - burst.born) / (heavy ? 0.69 : 0.38);
			if (t >= 1) continue;
			const point = project(burst);
			const x = point.x * width;
			const y = point.y * height;
			const radius = (heavy ? 102 : breach ? 43 : 17 + Math.min(burst.kills, 10) * 2) * unit;
			const bloom = radius * (0.44 + Math.sin(t * Math.PI) * 0.56);
			ctx.globalAlpha = (1 - t) ** 2;
			glow(breach ? red : flare, x, y, bloom);
			if (heavy) {
				ctx.beginPath();
				ctx.arc(x, y, radius * (0.1 + t * 1.4), 0, 2 * Math.PI);
				ctx.strokeStyle = '#fff8cda8';
				ctx.lineWidth = 2.6 * unit;
				ctx.stroke();
			}
			const fragments = heavy ? 16 : breach ? 3 : 6;
			for (let i = 0; i < fragments; i++) {
				const angle = burst.x * 603.2 + i * 2.4;
				const distance = radius * Math.sqrt(t) * (0.67 + i % 3 * 0.37);
				const dx = Math.cos(angle) * distance;
				const dy = Math.sin(angle) * distance + t * t * 32 * unit;
				streak(x + dx, y + dy, -dx * 0.21, -dy * 0.21, breach ? '#ff3541' : '#ffe485', heavy ? 2.4 : 1.45);
			}
		}
		ctx.globalAlpha = 1;
	};
	const render = function (frame: Frame) {
		ctx.clearRect(0, 0, width, height);
		front(frame);
		for (const burst of frame.run.bursts) {
			if (burst.kind === 'breach') continue;
			const age = frame.run.time - burst.born;
			const p = project(burst);
			ctx.globalAlpha = (0.72 - age) * 1.14;
			glow(smoke, p.x * width - age * 18 * unit, p.y * height - age * 25 * unit,
				(burst.kind === 'blast' ? 91 : 33) * unit * (age + 0.5));
		}
		ctx.globalAlpha = 1;
		ctx.globalCompositeOperation = 'lighter';
		battery(frame.run);
		bursts(frame.run);
		ctx.globalCompositeOperation = 'source-over';
	};
	return { resize, render };
};
