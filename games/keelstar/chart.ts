import { colors, glow, gold, planetArt, random, surface, tau } from './art';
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
	// The dispatch takes space from the chart without rotating the galaxy.
	fullHeight?: number;
}
export const clamp = function (v: number, min: number, max: number) {
	return Math.min(max, Math.max(min, v));
};

export const plotting = function (s: Session, box: Box) {
	const { w, h } = box;
	const { x, y, zoom } = s.camera;
	const portrait = w < (box.fullHeight ?? h) * 0.94;
	const scale = Math.min(w / (portrait ? 700 : 980), h / (portrait ? 980 : 700)) * Math.sqrt(9 / s.c.size);
	// The dispatch can leave barely three rows in a short landscape view.
	// Spend the extra vertical margin on separating globes from nameplates.
	const crowded = h < 250 && s.c.size > 9;
	const base = clamp(42 * scale, crowded ? 12 : 14, 62);
	const margin = Math.max(30, base * 2);
	const width = Math.max(135, w - 2 * margin),
		height = Math.max(110, h - 2 * margin - (crowded ? 0 : 22));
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
		for (let pass = 0; pass < (crowded ? 10 : 5); pass++) {
			for (const a of nodes)
				for (const b of nodes) {
					if (a.p.id >= b.p.id) continue;
					const dx = b.x - a.x,
						dy = b.y - a.y;
					const needX = (crowded ? 52 : 49) - Math.abs(dx),
						needY = 2.3 * base + 26 - Math.abs(dy);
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
	// Wheel and pinch stay anchored to the pointer. Buttons follow the selection.
	if (!point) revealSelection(s, box);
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

interface Caption extends Point {
	halfWidth: number;
	halfHeight: number;
	text: string;
	size: number;
}
const font = function (size: number) {
	return '700 ' + size + 'px Condensed, sans-serif';
};
const gap = function (a: Caption, b: Point) {
	return Math.hypot(
		Math.max(0, Math.abs(a.x - b.x) - a.halfWidth),
		Math.max(0, Math.abs(a.y - b.y) - a.halfHeight),
	);
};
const overlaps = function (a: Caption, b: Caption) {
	return Math.abs(a.x - b.x) < a.halfWidth + b.halfWidth + 2 && Math.abs(a.y - b.y) < a.halfHeight + b.halfHeight + 2;
};

// Drawing and pointer input share the same positions and measured text bounds.
let ruler: CanvasRenderingContext2D | undefined;
const layout = function (s: Session, box: Box) {
	const ctx = ruler ??= surface(1, 1);
	const points = plotting(s, box);
	const small = Math.min(box.w, box.h) < 470;
	const size = clamp((small ? 13 : 17) * Math.sqrt(s.camera.zoom), 12, 23);
	const halfHeight = Math.ceil(size * 0.73);
	ctx.font = font(size);
	const pts = points.map(node => {
		const { x, y, r, p } = node;
		const text = p.name.toUpperCase();
		const halfWidth = Math.ceil(ctx.measureText(text).width / 2) + (p.owner !== -1 ? size * 0.99 : size * 0.55);
		let labelY = y + r * 1.31 + (small ? 12 : 20);
		// At minimum zoom a close neighbor can obscure the name. Use the gap between globes.
		for (const other of points) {
			if (other.y <= y || Math.abs(other.x - x) >= halfWidth + other.r) continue;
			labelY = Math.min(labelY, other.y - other.r - halfHeight - 1);
		}
		const plate = {
			x: Math.round(x),
			y: Math.round(Math.max(y + r + halfHeight, labelY)),
			halfWidth, naturalHalfWidth: halfWidth, halfHeight, text, size,
		};
		const ships = p.roster.filter(k => stats[k].theater === 'space');
		return { ...node, plate, ships };
	});

	// On crowded rows fit the paint and the hit box to the same gap.
	for (const { plate, p } of pts) {
		for (const { plate: other, p: neighbor } of pts) {
			if (p.id >= neighbor.id || !overlaps(plate, other)) continue;
			const room = Math.abs(plate.x - other.x) - 2;
			const scale = room / (plate.halfWidth + other.halfWidth);
			plate.halfWidth = Math.max(plate.naturalHalfWidth * 0.65, plate.halfWidth * scale);
			other.halfWidth = Math.max(other.naturalHalfWidth * 0.65, other.halfWidth * scale);
		}
	}

	// Reveal fleet details only where they leave neighboring names and worlds clear.
	const details = new Map<Planet, Caption>();
	if (s.camera.zoom >= 1.5) {
		const detailSize = Math.round(size * 0.85);
		ctx.font = font(detailSize);
		for (const { p, plate, ships } of pts) {
			const mechs = p.roster.length - ships.length;
			const text = quantity(ships.length, 'ship') + ' · ' + quantity(mechs, 'mech') + ' · +' + p.income;
			const detail = {
				x: plate.x, y: plate.y + plate.halfHeight + size * 0.625 + 1,
				halfWidth: ctx.measureText(text).width / 2 + 6,
				halfHeight: size * 0.625, text, size: detailSize,
			};
			// Don't leave neighboring fleet counts orphaned at the edges of the chart.
			if (p.id !== s.id && (plate.y - plate.halfHeight < box.y || detail.y + detail.halfHeight > box.y + box.h
				|| detail.x - detail.halfWidth < box.x || detail.x + detail.halfWidth > box.x + box.w)) continue;
			if (pts.some(b => b.p !== p && (overlaps(detail, b.plate) || gap(detail, b) < b.r * 1.31))) continue;
			if (Array.from(details.values()).some(b => overlaps(detail, b))) continue;
			details.set(p, detail);
		}
	}
	return { pts, small, details };
};

export const revealSelection = function (s: Session, box: Box) {
	if (s.camera.zoom <= 1) return;
	const { pts, details } = layout(s, box);
	const node = pts[s.id];
	if (!node) return;
	const { x, y, r, plate } = node;
	const caption = details.get(node.p) ?? plate;
	const edge = Math.max(r, plate.halfWidth, caption.halfWidth) + 4;
	const bottom = caption.y + caption.halfHeight + 4 - y;
	const dx = clamp(x, box.x + edge, box.x + box.w - edge) - x;
	const dy = clamp(y, box.y + r + 4, box.y + box.h - bottom) - y;
	pan(s, box, dx, dy);
};

export const hitPlanet = function (s: Session, box: Box, pt: Point): Planet | undefined {
	const { pts, details } = layout(s, box);
	let best = Infinity;
	let nearest: Planet | undefined;
	// Resolve visible shapes in reverse paint order before considering touch padding.
	for (const node of pts.reverse()) {
		const detail = details.get(node.p);
		const labelGap = Math.min(gap(node.plate, pt), detail ? gap(detail, pt) : Infinity);
		const distance = Math.hypot(pt.x - node.x, pt.y - node.y);
		if (labelGap === 0 || distance <= node.r) return node.p;
		const padding = Math.min(
			labelGap <= 9 ? labelGap : Infinity,
			distance <= Math.max(26, node.r * 1.45) ? distance - node.r : Infinity,
		);
		if (padding < best) {
			nearest = node.p;
			best = padding;
		}
	}
	return nearest;
};

const label = function (ctx: CanvasRenderingContext2D, plate: Caption & { naturalHalfWidth: number }, p: Planet, selected: boolean) {
	ctx.save();
	const { x, y, naturalHalfWidth: w, halfHeight: h, text, size } = plate;
	ctx.font = font(size);
	ctx.translate(x, y);
	ctx.scale(plate.halfWidth / w, 1);
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	const owned = p.owner !== -1,
		color = colors[p.owner];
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
	ctx.fillText(text, owned ? size * 0.45 : 0, -0.6);
	ctx.restore();
};

export const chart = function (ctx: CanvasRenderingContext2D, box: Box, s: Session) {
	const { pts, small, details } = layout(s, box);
	const finished = s.c.winner !== null;
	const t = s.time,
		origin = finished ? null : s.origin;
	for (const a of pts) {
		for (const id of a.p.links) {
			if (id <= a.p.id) continue;
			const b = pts[id];
			if (!b) continue;
			const focus = !finished && (origin ? a.p === origin || b.p === origin : a.p.id === s.id || b.p.id === s.id);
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
	for (const { x, y, p, r, plate, ships } of pts) {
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
		if (!finished && (selected || p === origin)) {
			const a = radius + 5 + 2 * Math.sin(t * 3);
			ctx.lineWidth = small ? 2.5 : 3;
			ctx.strokeStyle = p === origin ? colors[0] : gold;
			for (let i = 0; i < 4; i++) {
				const phase = (i * tau) / 4 + t * 0.27;
				circular(ctx, x, y, a, phase, 0.84);
			}
		}
		if (selected || p === origin) glow(ctx, x, y, 2.4 * r, color + '65');
		planetArt(ctx, p, x, y, r);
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
		label(ctx, plate, p, selected);
		const detail = details.get(p);
		if (detail) {
			const { x, y, halfWidth: w, halfHeight: h, text, size } = detail;
			ctx.font = font(size);
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.fillStyle = '#070f25f5';
			ctx.fillRect(x - w, y - h, w * 2, h * 2);
			ctx.fillStyle = '#fff0ca';
			ctx.fillText(text, x, y);
		}
		ctx.restore();
	}
};
