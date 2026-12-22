import { boulder, landscape, colors, glow, gold, planetArt, random, tau } from './art';
import { clamp, type Box, type Point } from './chart';
import { cells, distance, reachable, shot, stats, type Hex, type Unit } from './combat';
import { drawUnit } from './sprites';
import { weaponTime, type Session } from './state';

export const same = function (a: Hex, b: Hex) {
	return a.q === b.q && a.r === b.r;
};
export const grid = function (box: Box) {
	const step = Math.min(box.w / 7.26, box.h / 6.68);
	const at = function (h: Hex) {
		return { x: box.x + box.w / 2 + step * (h.q + h.r * 0.5), y: box.y + box.h / 2 + step * h.r * Math.sqrt(0.75) };
	};
	return { step, at };
};

const hex = function (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
	ctx.beginPath();
	for (let i = 0; i < 6; i++) {
		const a = (tau * i) / 6;
		ctx.lineTo(x + r * Math.sin(a), y - r * Math.cos(a));
	}
	ctx.closePath();
};

const text = function (
	ctx: CanvasRenderingContext2D,
	label: string,
	x: number,
	y: number,
	size: number,
	color: string,
) {
	ctx.font = '700 ' + size + 'px Condensed, sans-serif';
	ctx.textAlign = 'center';
	ctx.lineWidth = 4;
	ctx.strokeStyle = '#080c20';
	ctx.strokeText(label, x, y);
	ctx.fillStyle = color;
	ctx.fillText(label, x, y);
};
const path = function (ctx: CanvasRenderingContext2D, a: Point, b: Point) {
	ctx.beginPath();
	ctx.moveTo(a.x, a.y);
	ctx.lineTo(b.x, b.y);
	ctx.stroke();
};
const mix = function (a: number, b: number, k: number) {
	return a + (b - a) * k;
};
const towards = function (a: Point, b: Point, k: number) {
	return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) };
};

const barrage = function (
	ctx: CanvasRenderingContext2D,
	from: Point,
	to: Point,
	step: number,
	k: number,
	side: boolean,
	killed: boolean,
) {
	const angle = Math.atan2(to.y - from.y, to.x - from.x);
	for (let i = 0; i < (side ? 5 : 2); i++) {
		const progress = (k - 0.04 - i * 0.042) / 0.32;
		if (progress < 0 || progress > 1.35) continue;
		const offset = (i - (side ? 2 : 0.5)) * step * 0.13;
		const edge = step * (side ? 0.24 : 0.32);
		const muzzle = {
			x: from.x + Math.cos(angle) * edge + Math.sin(angle) * offset,
			y: from.y + Math.sin(angle) * edge - Math.cos(angle) * offset,
		};
		const head = towards(muzzle, to, Math.min(1, progress));
		const tail = towards(muzzle, to, Math.max(0.03, progress - 0.35));
		if (progress < 0.6) glow(ctx, muzzle.x, muzzle.y, step * (0.21 - 0.3 * progress), '#ffad46');
		ctx.strokeStyle = '#ff693d';
		ctx.lineWidth = step * 0.065;
		path(ctx, tail, head);
		ctx.strokeStyle = '#fffac8';
		ctx.lineWidth = step * 0.027;
		path(ctx, tail, head);
	}
	if (k < 0.36) return;
	const rand = random(837);
	const t = (k - 0.36) / 0.64,
		radius = step * (killed ? 1.16 : 0.65);
	ctx.save();
	ctx.globalAlpha = 1 - t * t;
	glow(ctx, to.x, to.y, radius, '#ff5f18');
	for (let i = 0; i < (killed ? 62 : 25); i++) {
		const a = rand() * tau,
			d = radius * (0.2 + rand()) * (1 - (1 - t) ** 3);
		const size = radius * (0.06 + rand() * 0.12) * (1 - t);
		ctx.fillStyle = i % 3 === 0 ? '#fff3b3' : i % 2 === 0 ? '#ff7824' : '#ffce56';
		ctx.fillRect(to.x + Math.cos(a) * d - size / 2, to.y + Math.sin(a) * d - size / 2, size, size);
	}
	glow(ctx, to.x, to.y, radius * (1 - t), '#fff9d6');
	ctx.restore();
};

export const field = function (ctx: CanvasRenderingContext2D, box: Box, s: Session) {
	const b = s.battle,
		war = s.war,
		preview = s.preview;
	if (!b || !war || !preview) return;
	const { step, at } = grid(box),
		r = step * 0.56,
		ground = b.theater === 'ground';
	const move = s.anim,
		a = move?.action,
		k = move ? move.elapsed / move.duration : 0;
	const fireTime = move ? weaponTime(move) : 0;
	const actor = a && a.type !== 'end' ? move?.before.units[a.id] : null;
	const target = a?.type === 'fire' ? move?.before.units[a.target] : null;
	const victim = target ? b.units[target.id] : null;
	const current = s.ready ? s.unit : null;
	const predicted = current ? preview.units[current.id] : null;
	const enemy = colors[s.side === 0 ? s.planet.owner : s.c.active];
	const ink = function (u: Unit) {
		return u.side === s.side ? colors[0] : enemy;
	};
	const reach = current ? reachable(b, current) : [];
	const tint = s.planet.biome;
	const rock =
		tint === 'Glacial' || tint === 'Ocean'
			? '#346083'
			: tint === 'Terran'
				? '#28605d'
				: tint === 'Amethyst'
					? '#614472'
					: '#8b493e';
	if (ground) {
		const scale = ctx.getTransform().a;
		landscape(ctx, s.planet, ctx.canvas.width / scale, ctx.canvas.height / scale, s.time);
	} else {
		planetArt(ctx, s.planet, box.x + 0.01 * box.w, box.y + 0.85 * box.h, step * 1.95);
		ctx.fillStyle = '#040b2255';
		ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
	}
	const rand = random(s.c.seed);
	for (const h of cells) {
		const { x, y } = at(h);
		const cover = b.cover.some(v => same(v, h));
		const active = predicted && same(h, predicted);
		const avail = reach.some(v => same(v, h));
		const u = b.units.find(v => v.hp > 0 && same(v, h));
		const hit = u && predicted ? shot(preview, predicted, u) : null;
		const cursor = s.ready && s.usingPad && !s.focus && same(s.cursor, h);
		if (ground) {
			hex(ctx, x, y + step * 0.08, r);
			ctx.fillStyle = '#12122d';
			ctx.fill();
		}
		hex(ctx, x, y, r);
		ctx.fillStyle = ground ? rock : '#111a3cc9';
		ctx.fill();
		if (ground) {
			ctx.fillStyle = 'rgba(9,12,35,' + rand() * 0.3 + ')';
			ctx.fill();
			for (let j = 0; j < 17; j++) {
				ctx.fillStyle = rand() > 0.5 ? '#fbcb942b' : '#060b261f';
				ctx.fillRect(x + (rand() - 0.5) * r * 1.32, y + (rand() - 0.5) * r * 1.42, step * 0.067, step * 0.032);
			}
			if (cover) {
				for (let j = 0; j < 6; j++) {
					const xx = x + r * (rand() - 0.5),
						yy = y + r * (rand() * 0.54 - 0.08);
					boulder(ctx, xx, yy, r * (0.47 + rand() * 0.35));
				}
				text(ctx, '◆', x - r * 0.56, y + r * 0.54, clamp(r * 0.36, 10, 20), gold);
			}
		}
		ctx.fillStyle = active ? '#36e6cf55' : hit ? '#ff512a5e' : avail ? '#17b0d238' : '#07092327';
		ctx.fill();
		ctx.strokeStyle = cursor ? gold : active ? colors[0] : hit ? '#ff7044' : avail ? '#4ac8ec' : '#657eac99';
		ctx.lineWidth = cursor ? 4 : active || hit ? 3 : 1.3;
		ctx.stroke();
		if (avail && !active) {
			ctx.fillStyle = '#8ddffd';
			ctx.fillRect(x - 2, y - 2, 4, 4);
		}
	}
	if (current && predicted) {
		const pivot = at(predicted);
		if (!ground) {
			ctx.save();
			ctx.translate(pivot.x, pivot.y);
			ctx.rotate((predicted.facing * tau) / 6);
			for (const side of [-1, 1]) {
				ctx.beginPath();
				ctx.moveTo(0, 0);
				ctx.arc(0, 0, step * stats[predicted.kind].range, (side * tau) / 4 - tau / 12, (side * tau) / 4 + tau / 12);
				ctx.closePath();
				ctx.fillStyle = '#ffcc5427';
				ctx.fill();
				ctx.strokeStyle = '#ffd463aa';
				ctx.setLineDash([4, 4]);
				ctx.lineWidth = 1.5;
				ctx.stroke();
			}
			ctx.restore();
		}
		const plan = s.plan;
		if (plan?.type === 'move') {
			ctx.strokeStyle = gold;
			ctx.lineWidth = 3;
			path(ctx, at(current), pivot);
		}
		if (plan?.type === 'fire') {
			const foe = b.units[plan.target];
			if (foe) {
				ctx.lineWidth = 3;
				ctx.strokeStyle = '#ff9f49';
				path(ctx, pivot, at(foe));
			}
		}
	}
	for (const unit of b.units) {
		if (!unit.hp && !(unit === victim && fireTime < 0.46)) continue;
		const u = unit === current && predicted ? predicted : unit;
		const color = ink(u);
		let pos = at(u),
			angle = (u.facing * tau) / 6,
			walk = 0;
		if (actor?.id === u.id) {
			const t = Math.min(1, k * 1.28);
			const ease = t * t * (3 - 2 * t);
			pos = towards(at(actor), pos, ease);
			const diff = ((((u.facing - actor.facing + 9) % 6) - 3) * tau) / 6;
			angle =
				(actor.facing * tau) / 6 +
				diff * (move?.aimTime ? Math.min(1, move.elapsed / move.aimTime) : clamp(k * 3, 0, 1));
			if (a?.type === 'move') walk = Math.sin(Math.PI * t);
			if (target)
				pos = towards(
					pos,
					at(target),
					(-Math.sin(clamp(fireTime * 2, 0, 1) * Math.PI) * 0.11) / distance(actor, target),
				);
		}
		if (unit === victim && fireTime > 0.36) pos.x += Math.sin(k * 80) * 4 * (1 - k);
		const { x, y } = pos;
		const active = u === predicted;
		if (active && unit !== u) {
			const prev = at(unit);
			ctx.globalAlpha = 0.38;
			drawUnit(ctx, unit.kind, color, prev.x, prev.y, step * 0.8, (unit.facing * tau) / 6, s.time);
			ctx.globalAlpha = 1;
		}
		ctx.save();
		ctx.translate(x, y);
		ctx.rotate(angle);
		ctx.fillStyle = active ? gold : color;
		ctx.beginPath();
		ctx.moveTo(0.52 * step, 0);
		ctx.lineTo(0.38 * step, -step * 0.085);
		ctx.lineTo(0.38 * step, step * 0.085);
		ctx.fill();
		ctx.restore();
		ctx.globalAlpha = u.done && !u.guard && u.side === b.turn ? 0.63 : 1;
		drawUnit(
			ctx,
			u.kind,
			color,
			x,
			y - (ground ? step * 0.045 : 0),
			step * (ground ? 0.72 : 0.79),
			angle,
			s.time,
			walk,
		);
		ctx.globalAlpha = 1;
		const hp = unit === victim && target && fireTime < 0.36 ? target.hp : u.hp;
		const width = step * 0.64,
			sy = y + step * 0.38;
		ctx.fillStyle = '#080921';
		ctx.fillRect(x - width * 0.5 - 2, sy - 2, width + 4, 8);
		ctx.fillStyle = color;
		ctx.fillRect(x - width * 0.5, sy, (width * hp) / stats[u.kind].hp, 4);
		const hit = predicted ? shot(preview, predicted, u) : null;
		const info = hit
			? (hit.broadside ? '✦ ' : '') + '−' + hit.damage
			: u.guard
				? '◆'
				: u.done && b.turn === u.side
					? '✓'
					: '';
		text(ctx, String(hp), x + width * 0.64, sy + 4, clamp(step * 0.18, 11, 17), '#ffffff');
		if (info) text(ctx, info, x, y - step * 0.31, clamp(step * 0.23, 14, 21), hit ? gold : color);
	}
	if (target && actor && victim && move) {
		const hit = shot(move.before, actor, target);
		barrage(ctx, at(actor), at(target), step, fireTime, !!hit?.broadside, !victim.hp);
		const { x, y } = at(target);
		if (hit && fireTime > 0.36) {
			const label = (hit.broadside ? 'BROADSIDE ' : '') + '−' + hit.damage;
			const size = clamp(step * 0.26, 14, 28);
			ctx.font = '700 ' + size + 'px Condensed, sans-serif';
			const padding = ctx.measureText(label).width / 2 + 5;
			text(
				ctx,
				label,
				clamp(x, box.x + padding, box.x + box.w - padding),
				Math.max(box.y + size + 4, y - step * fireTime * 0.8),
				size,
				gold,
			);
		}
	}
};
