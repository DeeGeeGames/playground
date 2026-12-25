import { boulder, landscape, colors, glow, gold, planetArt, random, tau } from './art';
import { clamp, type Box, type Point } from './chart';
import { cells, reachable, shot, stats, type Hex, type Shot, type Unit } from './combat';
import { drawUnit, muzzleOffsets } from './sprites';
import { boostContact, landing, salvo, strides, weaponTime, type Session } from './state';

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
const turn = function (from: number, to: number, t: number) {
	const delta = to - from;
	return from + Math.atan2(Math.sin(delta), Math.cos(delta)) * t;
};

// Stack the meter under a single nameplate so forecasts cannot drift into the
// row above. Even a destroyed unit keeps its final reading through the impact.
const health = function (
	ctx: CanvasRenderingContext2D,
	pos: Point,
	step: number,
	color: string,
	unit: Unit,
	hit: Shot | null,
	impact: boolean,
	done: boolean,
	firing: number | undefined,
) {
	const size = Math.round(clamp(step * 0.22, 13, 22));
	const bar = Math.round(clamp(step * 0.04, 2, 4));
	// Keep a downward volley clear of the firing unit's own HP.
	const shift = firing !== undefined && Math.sin(firing) > 0.35 ? -Math.sign(Math.cos(firing)) * 0.2 : 0;
	const width = Math.min(step * (hit ? 0.77 : shift ? 0.34 : 0.48), size * (hit ? 2.8 : 2.3));
	const x = pos.x + shift * step - width / 2, y = pos.y + step * 0.47 - bar - size;
	ctx.save();
	ctx.fillStyle = '#080c20';
	ctx.beginPath();
	ctx.roundRect(x - 1, y - 1, width + 2, size + bar + 2, 3);
	ctx.fill();
	ctx.font = '700 ' + size + 'px Condensed, sans-serif';
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	const hpWidth = hit ? width * 0.42 : width;
	ctx.fillStyle = '#ffffff';
	ctx.fillText(String(unit.hp), x + hpWidth / 2, y + size * 0.46, hpWidth - 1);
	if (hit) {
		const damageWidth = width - hpWidth;
		ctx.fillStyle = impact ? '#ff9179' : '#412821';
		ctx.fillRect(x + hpWidth, y, damageWidth, size);
		ctx.fillStyle = impact ? '#241522' : gold;
		ctx.fillText('−' + hit.damage, x + hpWidth + damageWidth / 2, y + size * 0.46, damageWidth - 1);
	}
	const max = stats[unit.kind].hp;
	ctx.fillStyle = '#323858';
	ctx.fillRect(x, y + size, width, bar);
	ctx.fillStyle = color;
	ctx.fillRect(x, y + size, width * unit.hp / max, bar);
	if (hit && !impact) {
		const loss = Math.min(hit.damage, unit.hp);
		ctx.fillStyle = gold;
		ctx.fillRect(x + width * (unit.hp - loss) / max, y + size, width * loss / max, bar);
	}
	ctx.textBaseline = 'alphabetic';
	ctx.lineJoin = 'round';
	if (hit?.broadside) text(ctx, '✦', pos.x - step * 0.34, pos.y - step * 0.09, size, gold);
	if (unit.guard) {
		ctx.translate(pos.x + step * 0.34, pos.y - step * 0.16);
		const r = Math.min(step * 0.11, size * 0.45);
		ctx.beginPath();
		ctx.moveTo(0, -r);
		ctx.lineTo(0.85 * r, -0.72 * r);
		ctx.quadraticCurveTo(r, 0.56 * r, 0, 1.16 * r);
		ctx.quadraticCurveTo(-r, 0.56 * r, -0.85 * r, -0.72 * r);
		ctx.closePath();
		ctx.strokeStyle = '#080c20';
		ctx.lineWidth = 3;
		ctx.stroke();
		ctx.fillStyle = color;
		ctx.fill();
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(-r * 0.48, -r * 0.17, r * 0.96, r * 0.34);
	} else if (done) text(ctx, '✓', pos.x + step * 0.34, pos.y - step * 0.09, size, color);
	ctx.restore();
};

const barrage = function (
	ctx: CanvasRenderingContext2D,
	guns: readonly Point[],
	to: Point,
	step: number,
	k: number,
	side: boolean,
	killed: boolean,
) {
	const trail = side ? 0.16 : 0.35;
	for (let i = 0; i < (side ? 5 : 2); i++) {
		const progress = (k - salvo.first - i * salvo.interval) / (salvo.impact - salvo.first);
		const muzzle = guns[i % guns.length];
		if (!muzzle || progress < 0 || progress > 1 + trail) continue;
		const head = towards(muzzle, to, Math.min(1, progress));
		const tail = towards(muzzle, to, Math.max(0, progress - trail));
		if (progress < 0.45) {
			const radius = step * (0.16 - 0.3 * progress);
			glow(ctx, muzzle.x, muzzle.y, radius, '#ffad46');
			glow(ctx, muzzle.x, muzzle.y, radius * 0.56, '#fffed4');
		}
		ctx.strokeStyle = '#ff693d';
		ctx.lineWidth = step * (side ? 0.052 : 0.065);
		path(ctx, tail, head);
		ctx.strokeStyle = '#fffac8';
		ctx.lineWidth = step * 0.027;
		path(ctx, tail, head);
	}
	if (k < salvo.impact) return;
	const rand = random(837);
	const t = (k - salvo.impact) / (1 - salvo.impact),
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

// A descending mech casts its shadow on the destination. Keep the exhaust
// and kicked-up debris behind the sprite so its silhouette stays intact.
const thrusters = function (ctx: CanvasRenderingContext2D, x: number, y: number, step: number, height: number, time: number) {
	const flame = Math.min(height, step * (0.42 + 0.1 * Math.sin(time * 67)));
	for (const sign of [-1, 1]) {
		const port = x + sign * step * 0.13;
		const top = y - height + step * 0.08;
		glow(ctx, port, top + flame * 0.38, step * 0.36, '#3ecfff');
		ctx.fillStyle = '#64f7ff';
		ctx.fillRect(port - 0.04 * step, top, 0.08 * step, flame);
		ctx.fillStyle = '#ffffed';
		ctx.fillRect(port - 0.025 * step, top, 0.05 * step, flame * 0.72);
	}
};

const dust = function (ctx: CanvasRenderingContext2D, x: number, y: number, step: number, t: number) {
	const rand = random(93);
	ctx.save();
	ctx.globalAlpha = 1 - t;
	glow(ctx, x, y, step * 0.7, '#ffb558');
	for (let i = 0; i < 24; i++) {
		const a = rand() * tau;
		const d = (0.14 + t * (0.3 + rand() * 0.54)) * step;
		const size = step * (0.04 + rand() * 0.1) * (1 - t * 0.7);
		ctx.fillStyle = i % 3 ? '#fabb77' : '#ffe2ab';
		ctx.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.4 - step * t * (1 - t) * rand(), size, size);
	}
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
	const attack = move && actor && target ? shot(move.before, actor, target) : null;
	const aim = actor && target ? Math.atan2(at(target).y - at(actor).y, at(target).x - at(actor).x) : 0;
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
		const hit = target && same(target, h) ? attack : u && predicted ? shot(preview, predicted, u) : null;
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
				text(ctx, '◆', x - r * 0.56, y - r * 0.19, clamp(r * 0.36, 10, 20), gold);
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
	const width = step * (ground ? 0.69 : 0.76);
	const lift = step * (ground ? 0.095 : 0.065);
	let guns: Point[] = [];
	// A maneuver may cross occupied hexes. Keep its silhouette above the formation.
	const moving = a?.type === 'move' ? b.units[a.id] : undefined;
	const formation = moving ? [...b.units.filter(unit => unit !== moving), moving] : b.units;
	for (const unit of formation) {
		if (!unit.hp && !(unit === victim && fireTime < 0.46)) continue;
		const u = unit === current && predicted ? predicted : unit;
		const color = ink(u);
		let pos = at(u),
			angle = (u.facing * tau) / 6,
			walk = 0,
			altitude = 0,
			settle = 1,
			kick = 0;
		if (s.descent !== null && u.side === 0) {
			const elapsed = s.descent - landing.stagger * u.id;
			if (elapsed < 0) continue;
			const left = Math.max(0, 1 - elapsed / landing.fall);
			altitude = (pos.y - box.y + step) * left * (0.5 + 0.5 * left);
			settle = (elapsed - landing.fall) / landing.settle;
		}
		if (actor?.id === u.id) {
			const boost = move?.travel === 'boost';
			const t = boost ? clamp((k - 0.1) / (boostContact - 0.1), 0, 1) : Math.min(1, k * 1.28);
			const ease = t * t * (3 - 2 * t);
			const start = (actor.facing * tau) / 6;
			if (a?.type === 'move') {
				if (move?.travel === 'march') {
					walk = strides(k);
					pos = towards(at(actor), pos, walk / 4);
				} else {
					pos = towards(at(actor), pos, ease);
					if (boost) {
						altitude = step * 3.6 * t * (1 - t);
						settle = (k - boostContact) / (1 - boostContact);
					} else {
						walk = Math.sin(Math.PI * t);
						pos.y -= step * 0.21 * walk;
					}
				}
			}
			if (target && attack && move) {
				const recoil = clamp((fireTime - salvo.first) / 0.48, 0, 1);
				const force = Math.min(1, recoil * 5) * (1 - recoil) ** 2 * 1.56;
				if (ground) {
					// Sight the exact line, then settle back on the rules' six-way facing.
					angle = fireTime < 0 ? turn(start, aim, move.elapsed / move.aimTime)
						: turn(aim, angle, clamp((fireTime - 0.62) / 0.32, 0, 1));
					kick = Math.round(3 * force);
				} else {
					pos.x -= step * 0.085 * force * Math.cos(aim);
					pos.y -= step * 0.085 * force * Math.sin(aim);
				}
				guns = muzzleOffsets(u.kind, width, angle, kick, aim, attack.broadside)
					.map(p => ({ x: pos.x + p.x, y: pos.y - lift + p.y }));
			} else angle = turn(start, angle, clamp(k * (move?.travel ? 5 : 3), 0, 1));
		}
		if (unit === victim && fireTime > salvo.impact) pos.x += Math.sin(k * 80) * 4 * (1 - k);
		const { x, y } = pos;
		const active = u === predicted;
		if (active && unit !== u) {
			const prev = at(unit);
			ctx.globalAlpha = 0.38;
			drawUnit(ctx, unit.kind, color, prev.x, prev.y - lift, width, (unit.facing * tau) / 6, s.time);
			ctx.globalAlpha = 1;
		}
		ctx.globalAlpha = u.done && !u.guard && u.side === b.turn && u.id !== actor?.id ? 0.63 : 1;
		if (altitude > 0) thrusters(ctx, x, y, step, altitude, s.time);
		const landingPhase = clamp(settle, 0, 1);
		if (settle >= 0 && settle < 1) dust(ctx, x, y + step * 0.15, step, settle);
		const compression = Math.sin(Math.PI * Math.sqrt(landingPhase));
		drawUnit(ctx, u.kind, color, x, y - lift, width, angle, s.time, { walk, kick, altitude, compression });
		ctx.globalAlpha = 1;
		if (altitude > 0) continue;
		// On the lower diagonals the heading arrow sits beside the HP plate.
		const dy = Math.sin(angle);
		ctx.save();
		ctx.translate(
			x + Math.cos(angle) * (0.37 + Math.max(0, dy) * 0.32) * step,
			y + (dy * (dy > 0 ? 0.1 : 0.28) - 0.04) * step,
		);
		ctx.rotate(angle);
		ctx.fillStyle = active ? gold : color;
		ctx.beginPath();
		ctx.moveTo(0.09 * step, 0);
		ctx.lineTo(-0.08 * step, -step * 0.075);
		ctx.lineTo(-0.04 * step, 0);
		ctx.lineTo(-0.08 * step, step * 0.075);
		ctx.closePath();
		ctx.strokeStyle = '#080c20';
		ctx.lineWidth = 1.8;
		ctx.lineJoin = 'round';
		ctx.stroke();
		ctx.fill();
		ctx.restore();
	}
	if (target && victim && attack) {
		const { x, y } = at(target);
		barrage(ctx, guns, { x, y: y - lift }, step, fireTime, attack.broadside, !victim.hp);
	}
	// Readouts stay pinned to their hex through shake, recoil and explosions.
	for (const unit of b.units) {
		if (!unit.hp && unit !== victim) continue;
		if (s.descent !== null && unit.side === 0 && s.descent < landing.fall + landing.stagger * unit.id) continue;
		if (a?.type === 'move' && a.id === unit.id && k < (move?.travel === 'march' ? 0.87 : 0.78)) continue;
		const before = unit === victim && target && fireTime < salvo.impact;
		const u = before ? target : unit === current && predicted ? predicted : unit;
		const recent = !move && !s.plan && u.side === s.side && u.id === s.lastHit?.target.id ? s.lastHit.shot : null;
		const received = unit === victim && !before ? attack : recent;
		const hit = received ?? (predicted ? shot(preview, predicted, u) : null);
		const done = u.done && u.side === b.turn && u.id !== actor?.id;
		health(ctx, at(u), step, ink(u), u, hit, !!received, done, attack && u.id === actor?.id ? aim : undefined);
	}
};
