import { colors, glow, gold, planetArt, random, tau } from './art';
import type { Planet } from './campaign';
import { stats } from './combat';
import { drawUnit } from './sprites';
import { quantity, type Session } from './state';

export interface Point {
	x: number;
	y: number;
}
export interface Box extends Point {
	w: number;
	h: number;
}
export const clamp = function (v: number, min: number, max: number) {
	return Math.min(max, Math.max(min, v));
};

export const plotting = function (s: Session, box: Box) {
	const { w, h } = box;
	const { x, y, zoom } = s.camera;
	const portrait = w < h * 0.94;
	const scale = Math.min(w / (portrait ? 700 : 980), h / (portrait ? 980 : 700)) * Math.sqrt(9 / s.c.size);
	const base = clamp(42 * scale, 14, 62);
	const margin = Math.max(30, base * 2);
	const width = Math.max(135, w - 2 * margin),
		height = Math.max(110, h - 2 * margin - 22);
	const nodes = s.c.planets.map(p => {
		const r = base * (p.id === 0 ? 1.12 : 0.54 + p.income * 0.106);
		return {
			p,
			r,
			x: ((portrait ? p.y : p.x) - 0.5) * width,
			y: ((portrait ? p.x : p.y) - 0.5) * height,
		};
	});
	// On narrow charts give close neighbors enough room for their nameplates.
	if (scale < 0.69) {
		for (let pass = 0; pass < 5; pass++) {
			for (const a of nodes)
				for (const b of nodes) {
					if (a.p.id >= b.p.id) continue;
					const dx = b.x - a.x,
						dy = b.y - a.y;
					const needX = 49 - Math.abs(dx),
						needY = 2.3 * base + 25 - Math.abs(dy);
					if (needX <= 0 || needY <= 0) continue;
					if (needX < needY) {
						const shift = (dx < 0 ? -1 : 1) * needX * 0.52;
						a.x = clamp(a.x - shift, -width / 2, width / 2);
						b.x = clamp(b.x + shift, -width / 2, width / 2);
					} else {
						const shift = (dy < 0 ? -1 : 1) * needY * 0.52;
						a.y = clamp(a.y - shift, -height / 2, height / 2);
						b.y = clamp(b.y + shift, -height / 2, height / 2);
					}
				}
		}
	}
	return nodes.map(node => ({
		p: node.p,
		r: node.r * zoom,
		x: box.x + w / 2 + x + node.x * zoom,
		y: box.y + h / 2 - 11 + y + node.y * zoom,
	}));
};
export const pan = function (s: Session, box: Box, x: number, y: number) {
	const cam = s.camera;
	const maxX = box.w * cam.zoom * 0.5,
		maxY = box.h * cam.zoom * 0.5;
	cam.x = clamp(cam.x + x, -maxX, maxX);
	cam.y = clamp(cam.y + y, -maxY, maxY);
};
export const center = function (s: Session, box: Box) {
	const pt = plotting(s, box)[s.id];
	if (pt) pan(s, box, box.x + box.w / 2 - pt.x, box.y + box.h / 2 - pt.y);
};
export const zoom = function (s: Session, box: Box, factor: number, point?: Point) {
	const cam = s.camera;
	const at = point ?? plotting(s, box)[s.id];
	if (!at) return;
	const z = clamp(cam.zoom * factor, 0.8, 3.5),
		k = 1 - z / cam.zoom;
	if ((cam.zoom === 1) !== (z === 1)) s.dirty = true;
	cam.zoom = z;
	pan(s, box, (at.x - box.x - box.w / 2 - cam.x) * k, (at.y - box.y - box.h / 2 + 11 - cam.y) * k);
};
const circular = function (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, start = 0, arc = tau) {
	ctx.beginPath();
	ctx.arc(x, y, r, start, start + arc);
	ctx.stroke();
};

export const stars = function (ctx: CanvasRenderingContext2D, time: number, w: number, h: number) {
	const rand = random(77);
	for (let i = 0; i < 160; i++) {
		const x = Math.floor(rand() * w),
			y = Math.floor(rand() * h);
		const a = Math.pow(0.5 + 0.5 * Math.sin(time * (rand() + 0.5) + i), 6);
		ctx.globalAlpha = a;
		ctx.fillStyle = i % 3 ? '#f8ffff' : '#ffd36f';
		ctx.fillRect(x - 1, y, 3, 1);
		ctx.fillRect(x, y - 1, 1, 3);
		if (i % 10 === 0) glow(ctx, x, y, 10, '#71bdff');
	}
	ctx.globalAlpha = 1;
};

const label = function (
	ctx: CanvasRenderingContext2D,
	p: Planet,
	x: number,
	y: number,
	size: number,
	selected: boolean,
) {
	ctx.save();
	ctx.translate(Math.round(x), Math.round(y));
	ctx.font = '700 ' + size + 'px Condensed, sans-serif';
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	const name = p.name.toUpperCase();
	const owned = p.owner !== -1,
		color = colors[p.owner];
	const w = Math.ceil(ctx.measureText(name).width / 2) + (owned ? size * 0.99 : size * 0.55);
	const h = Math.ceil(size * 0.73);
	ctx.fillStyle = '#060d22ee';
	ctx.strokeStyle = selected ? gold : owned ? color : '#51618c';
	ctx.lineWidth = selected ? 2 : 1;
	ctx.beginPath();
	ctx.roundRect(-w, -h, w * 2, h * 2, 4);
	ctx.fill();
	ctx.stroke();
	if (owned) {
		ctx.fillStyle = color;
		ctx.beginPath();
		ctx.moveTo(-w + size * 0.68, -size * 0.43);
		ctx.lineTo(-w + size * 1.04, 0);
		ctx.lineTo(-w + size * 0.68, size * 0.43);
		ctx.lineTo(-w + size * 0.32, 0);
		ctx.fill();
	}
	ctx.fillStyle = selected ? gold : owned ? color : '#eef5ff';
	ctx.fillText(name, owned ? size * 0.45 : 0, -0.6);
	ctx.restore();
};

export const chart = function (ctx: CanvasRenderingContext2D, box: Box, s: Session) {
	const pts = plotting(s, box);
	const t = s.time,
		origin = s.origin;
	const small = Math.min(box.w, box.h) < 470;
	for (const a of pts) {
		for (const id of a.p.links) {
			if (id <= a.p.id) continue;
			const b = pts[id];
			if (!b) continue;
			const focus = origin ? a.p === origin || b.p === origin : a.p.id === s.id || b.p.id === s.id;
			const chosen = origin && focus && (a.p.id === s.id || b.p.id === s.id);
			const color = chosen
				? gold
				: focus
					? '#68e5ff'
					: a.p.owner === b.p.owner && a.p.owner !== -1
						? colors[a.p.owner]
						: '#9ab1ea';
			const len = Math.hypot(b.x - a.x, b.y - a.y);
			ctx.save();
			ctx.translate(a.x, a.y);
			ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
			ctx.lineWidth = chosen ? 4 : focus ? 2.5 : 1.6;
			ctx.strokeStyle = color + (focus ? 'ed' : '94');
			ctx.setLineDash(focus ? [9, 5] : [4, 5]);
			if (focus) ctx.lineDashOffset = (origin?.id === b.p.id || (!origin && b.p.id === s.id) ? 1 : -1) * t * 16;
			ctx.beginPath();
			ctx.moveTo(a.r * 1.2, 0);
			ctx.lineTo(len - b.r * 1.2, 0);
			ctx.stroke();
			if (focus && len > 4 * a.r) {
				ctx.translate(len / 2, 0);
				ctx.rotate(Math.PI / 4);
				ctx.fillStyle = color;
				ctx.fillRect(-3, -3, 6, 6);
			}
			ctx.restore();
		}
	}
	for (const { x, y, p, r } of pts) {
		const selected = p.id === s.id,
			linked = origin?.links.includes(p.id);
		const color = colors[p.owner];
		const radius = r * 1.31;
		ctx.save();
		if (origin && !linked && p !== origin) ctx.globalAlpha = 0.5;
		if (p.owner !== -1 || linked) {
			ctx.strokeStyle = color + 'ad';
			ctx.lineWidth = 1.6;
			circular(ctx, x, y, radius);
			ctx.strokeStyle = color + '55';
			circular(ctx, x, y, radius + 4);
		}
		if (selected || p === origin) {
			const a = radius + 5 + 2 * Math.sin(t * 3);
			ctx.lineWidth = small ? 2.5 : 3;
			ctx.strokeStyle = p === origin ? colors[0] : gold;
			for (let i = 0; i < 4; i++) {
				const phase = (i * tau) / 4 + t * 0.27;
				circular(ctx, x, y, a, phase, 0.84);
			}
			glow(ctx, x, y, 2.4 * r, color + '65');
		}
		planetArt(ctx, p, x, y, r);
		const ships = p.roster.filter(k => stats[k].theater === 'space');
		if (!small || s.camera.zoom > 1.25 || selected)
			ships.forEach((k, i) => {
				const phase = -2.5 + i * 0.57 + Math.sin(t * 0.57 + p.id) * 0.09;
				drawUnit(
					ctx,
					k,
					color,
					x + Math.cos(phase) * r * 1.42,
					y + Math.sin(phase) * r * 1.42,
					r * (k === 'frigate' ? 0.65 : 0.86),
					phase + Math.PI * 0.5,
					t,
				);
			});
		const font = clamp((small ? 13 : 17) * Math.sqrt(s.camera.zoom), 12, 23);
		const labelY = y + radius + (small ? 12 : 20);
		label(ctx, p, x, labelY, font, selected);
		if (s.camera.zoom >= 1.5) {
			const mechs = p.roster.length - ships.length;
			const info = quantity(ships.length, 'ship') + ' · ' + quantity(mechs, 'mech') + ' · +' + p.income;
			ctx.font = '700 ' + Math.round(font * 0.85) + 'px Condensed, sans-serif';
			ctx.textAlign = 'center';
			const half = ctx.measureText(info).width / 2 + 6;
			ctx.fillStyle = '#070f25f5';
			ctx.fillRect(x - half, labelY + font * 0.78, half * 2, font * 1.25);
			ctx.fillStyle = '#fff0ca';
			ctx.fillText(info, x, labelY + font * 1.68);
		}
		ctx.restore();
	}
};
