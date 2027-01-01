import { isRig, specs } from './armory';
import { bindingLabel, movementKeys, type Action } from './bindings';
import { letters, orderInfo } from './command';
import { cyan, dim, gold, ink, red, teamColor, white, type Graphics } from './instruments';
import { angle, bearing, center, clamp, range, sightOrigin, visible } from './sim-space';
import type { Unit } from './types';
import type { View } from './view';

const vignette = function(g: Graphics) {
	const { ctx, w, h } = g;
	const shade = ctx.createRadialGradient(w * .5, h * .47, h * .21, w * .5, h * .47, Math.hypot(w, h) * .54);
	shade.addColorStop(0, '#000b1500');
	shade.addColorStop(1, '#000a1280');
	ctx.fillStyle = shade;
	ctx.fillRect(0, 0, w, h);
};

const radar = function(g: Graphics, u: Unit) {
	const { c, ctx, w, h, circle, line, rect, compact, touch, text } = g;
	if (touch && compact || w < 650) return;
	const r = compact ? 37 : Math.min(77, h * .089);
	const corner = c.chase || u.kind === 'soldier';
	const x = corner ? w - 20 - r : w * .5, y = corner ? 62 + r : h - 53 - r;
	const yaw = u.yaw;
	circle(x, y, r, '#071722df');
	circle(x, y, r * .5, '#6da3b566', 1);
	circle(x, y, r, '#a3bec5a6', 1);
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(-yaw);
	for (const unit of c.battle.units) {
		if (unit.hp <= 0 || unit === u || range(u, unit) > 360) continue;
		const px = (unit.x - u.x) * r / 360, py = (unit.z - u.z) * r / 360;
		const size = isRig(unit.kind) ? 5 : 3;
		rect(px - size / 2, py - size / 2, size, size, teamColor(unit.team));
	}
	ctx.rotate(u.hull);
	line(0, 0, 0, -r + 4, gold, 2);
	line(0, -r + 4, -4, -r + 11, gold, 2);
	line(0, -r + 4, 4, -r + 11, gold, 2);
	ctx.restore();
	circle(x, y, 3, white);
	line(x, y, x - r * .5, y - r * .85, '#dceeff73');
	line(x, y, x + r * .5, y - r * .85, '#dceeff73');
	if (!compact) text('360 m', x, y + r - 11, 12, dim, 'center');
};

const turnTarget = function(g: Graphics, view: View, u: Unit, depth: number, x: number, y: number) {
	const { ctx, c, w, h } = g;
	const { yaw, pitch } = c.battle.control;
	const eye = sightOrigin(u);
	// Use the same convergence distance as the gun in chase view. Keep the
	// target in the sight's projection even when it leaves the zoom window.
	const target = view.project({
		x: eye.x + depth * Math.sin(yaw), y: eye.y + depth * Math.tan(pitch), z: eye.z - depth * Math.cos(yaw),
	}, 'sight');
	const dx = target ? target.x - x : angle(yaw - u.yaw) * w;
	const dy = target ? target.y - y : (u.pitch - pitch) * h;
	const bounds = view.inset ?? { x: 0, y: 0, width: w, height: h };
	const left = bounds.x + 16, top = bounds.y + 16;
	const tx = clamp(x + dx, left, bounds.x + bounds.width - 16);
	const ty = clamp(y + dy, top, bounds.y + bounds.height - 16);
	// Stop the dots just outside the clipped diamond, including on diagonals.
	const distance = Math.hypot(tx - x, ty - y);
	ctx.save();
	ctx.translate(tx, ty);
	if (distance > 0) {
		const ux = (x - tx) / distance, uy = (y - ty) / distance;
		const edge = Math.min(13 / Math.max(Math.abs(ux), Math.abs(uy)), 16 / (Math.abs(ux) + Math.abs(uy)));
		for (let d = edge + 5; d < distance - 2; d += 7) {
			g.circle(ux * d, uy * d, 1.4, '#fff');
		}
	}
	ctx.beginPath();
	for (let i = 0; i < 4; i++) {
		ctx.moveTo(3, -13);
		ctx.lineTo(13, -3);
		ctx.rotate(Math.PI / 2);
	}
	ctx.strokeStyle = ink;
	ctx.lineWidth = 4;
	ctx.stroke();
	ctx.strokeStyle = '#fff';
	ctx.lineWidth = 2;
	ctx.stroke();
	ctx.restore();
};

const lockRadius = 29;
const lockTravel = 26;

const lockReticle = function(ctx: CanvasRenderingContext2D, x: number, y: number, progress: number) {
	const locked = progress === 1;
	const box = 32;
	// Translate both ends equally so each side keeps its final length.
	const offset = lockTravel * (1 - progress);
	const edge = lockRadius + offset;
	const stroke = function(color: string, width: number) {
		ctx.strokeStyle = ink;
		ctx.lineWidth = width + 2;
		ctx.stroke();
		ctx.strokeStyle = color;
		ctx.lineWidth = width;
		ctx.stroke();
	};

	ctx.save();
	ctx.translate(x, y);
	ctx.lineJoin = 'round';
	ctx.beginPath();
	for (let i = 0; i < 4; i++) {
		ctx.moveTo(box - 13, -box);
		ctx.lineTo(box, -box);
		ctx.lineTo(box, -box + 13);
		ctx.rotate(Math.PI / 2);
	}
	stroke('#fff', 2);

	ctx.beginPath();
	if (locked) ctx.moveTo(0, -lockRadius);
	for (let i = 0; i < 4; i++) {
		if (!locked) ctx.moveTo(offset, -edge);
		ctx.lineTo(edge, -offset);
		ctx.rotate(Math.PI / 2);
	}
	if (locked) ctx.closePath();
	stroke('#ff3939', locked ? 3 : 2);
	ctx.restore();
};

const sight = function(g: Graphics, u: Unit, view: View) {
	const { w, h, c, text, ctx, small, compact, line, circle, rect } = g;
	const b = c.battle, eye = sightOrigin(u);
	const { at } = orderInfo(b, u.order);
	const relative = at ? angle(bearing(u, at) - u.yaw) : 0;
	const compassY = compact ? 68 : 93;
	const middle = w / 2;
	const aiming = u.kind === 'soldier' && !c.chase && u.sights > .85;
	const scale = Math.min(230, w * .3);
	const sectors = b.sectors;
	ctx.shadowColor = '#07131ffe';
	ctx.shadowBlur = 4;
	for (let j = 0; j < 72; j++) {
		const angleDiff = angle(j * Math.PI / 36 - u.yaw);
		if (Math.abs(angleDiff) > 1.1) continue;
		const x = middle + angleDiff * scale;
		line(x, compassY, x, compassY - (j % 3 ? 4 : 10), white);
		if (!(j % 3)) text(['N', 'E', 'S', 'W'][j / 18] ?? (j * 5).toString(), x, compassY - 19, small - 1, white, 'center');
	}
	const twist = angle(u.hull - u.yaw);
	if (u.kind !== 'turret' && u.kind !== 'soldier') {
		const x = middle + clamp(twist, -1.1, 1.1) * scale;
		text(isRig(u.kind) ? 'LEGS' : 'HULL', x, compassY + 11, small - 1, gold, 'center');
	}
	if (at) {
		const x = middle + clamp(relative, -1.1, 1.1) * scale;
		text((relative < -1.1 ? '◀ ' : '') + c.orderText(u) + (relative > 1.1 ? ' ▶' : ''), x, compassY + 30, small, gold, 'center');
	}
	let lockPoint: { x: number, y: number } | undefined;
	let closest: Unit | undefined, error = .1, depth = 200;
	for (const other of b.units) {
		if (other === u || other.hp <= 0) continue;
		const d = range(u, other);
		const p = view.project(center(other));
		if (!p || p.x < 0 || p.x > w || p.y < 0 || p.y > h) continue;
		const gap = Math.hypot(angle(bearing(u, other) - u.yaw), Math.atan2(center(other).y - eye.y, d) - u.pitch);
		const tracking = other.id === u.lockId;
		if (u.kind === 'soldier' && !tracking && at !== other && d > 510) continue;
		const identified = tracking || visible(eye, other);
		if (other.team && identified && (tracking || gap < error && closest?.id !== u.lockId)) {
			error = gap;
			depth = Math.max(3, d * Math.cos(bearing(u, other) - u.yaw));
			closest = other;
		}
		if (!tracking && at !== other && (d > (u.kind === 'lancer' ? 850 : 510) || !identified)) continue;
		if (tracking) {
			lockPoint = p;
			continue;
		}
		const point = view.project({ ...other, y: other.y + specs[other.kind].height }, p.scoped);
		if (!point) continue;
		const y = point.y - 8;
		if (!other.team) {
			line(point.x - 4, y - 4, point.x, y, cyan, 2);
			line(point.x, y, point.x + 4, y - 4, cyan, 2);
			continue;
		}
		const color = at === other ? gold : red;
		line(point.x - 5, y - 4, point.x, y + 1, color, 2);
		line(point.x, y + 1, point.x + 5, y - 4, color, 2);
	}
	if (at && (u.order.type === 'hold' || u.order.type === 'move')) {
		const p = view.project({ ...at, y: u.terrain.ground(at.x, at.z) + 1 });
		if (p) {
			line(p.x, p.y, p.x, p.y - 22, gold, 2);
			line(p.x, p.y - 22, p.x + 12, p.y - 18, gold, 3);
			circle(p.x, p.y, 4, gold, 2);
		}
	}
	const gun = view.project({
		x: eye.x + depth * Math.sin(u.yaw), y: eye.y + depth * Math.tan(u.pitch), z: eye.z - depth * Math.cos(u.yaw),
	});
	const x = gun?.x ?? middle, y = gun?.y ?? h * .5;
	for (const [i, s] of sectors.entries()) {
		const p = view.project({ ...s, y: u.terrain.ground(s.x, s.z) + 28 });
		if (!p || p.y < compassY + 69 || p.y > h * .77 || p.x < 22 || p.x > w - 22) continue;
		if (aiming && Math.hypot(p.x - middle, p.y - h / 2) < h * .17) continue;
		const tint = at === s || b.mode === 'Breakthrough' && i === b.stage ? gold : teamColor(s.owner);
		// A long approach can put the sector exactly behind the gun or its readout.
		const overlap = Math.abs(p.x - x) < (closest ? 87 : 33) && p.y > y - 33 && p.y < y + (closest ? 110 : 51);
		const marker = overlap ? Math.max(compassY + 69, y - 46) : p.y;
		if (overlap) line(p.x, marker, p.x, marker + 21, tint, 1);
		circle(p.x, marker, 12, '#0c1f29db');
		circle(p.x, marker, 12, tint, 1.4);
		text(letters[i] ?? '', p.x, marker, small, tint, 'center');
		text(Math.floor(range(u, s)) + ' m', p.x, marker - 22, small - 1, tint, 'center');
	}
	if (u.kind !== 'soldier') turnTarget(g, view, u, depth, x, y);
	const main = b.time - c.hitTime < .19 ? gold : '#edfff7';
	if (aiming) {
		circle(x, y, 3.5, ink);
		circle(x, y, 2.5, u.equipped ? gold : '#ff4938');
		circle(x, y, 1, white);
	} else {
		for (const i of [-1, 1]) {
			line(x + 9 * i, y, x + 25 * i, y, main, 2);
			line(x, y + 10 * i, x, y + 16 * i, main, 1.5);
		}
		circle(x, y, 2, main);
	}
	if (b.time - c.hitTime < .2) for (const a of [-1, 1]) for (const d of [-1, 1]) line(x + a * 6, y + d * 6, x + a * 12, y + d * 12, gold, 2);
	if (closest) {
		const below = y + (aiming ? Math.max(39, h * .115) : 39);
		const labelY = lockPoint ? Math.max(below, lockPoint.y + lockRadius + lockTravel + 4 + small / 2) : below;
		const distance = Math.round(range(u, closest));
		text(specs[closest.kind].name + '   ' + distance + ' m', x, labelY, small, white, 'center');
		rect(x - 42, labelY + 11, 84, 4, ink);
		rect(x - 42, labelY + 11, closest.hp / specs[closest.kind].hp * 84, 4, red);
		const guns = specs[u.kind].guns;
		const reach = u.kind === 'soldier' ? guns[u.equipped].range : Math.max(guns[0].range, guns[1].range);
		if (distance > reach) text('Out of range', x, labelY + 29, small, gold, 'center');
	}
	if (lockPoint) lockReticle(ctx, lockPoint.x, lockPoint.y, u.lock);
	if (u.overheated || Math.abs(twist) > specs[u.kind].arc - .04 && isRig(u.kind)) {
		text(u.overheated ? 'Heat trip   /   Cooling' : 'Traverse limit   /   Turn legs', middle, h * .33, small + 2, gold, 'center');
	}
	const site = sectors.findIndex(s => range(s, u) <= 65);
	const sector = sectors[site];
	if (sector && u.kind !== 'turret') {
		const repair = b.mode === 'Last Battalion' && u.kind !== 'soldier' && u.hp < specs[u.kind].hp;
		const state = b.mode === 'Breakthrough' && site !== b.stage ? site < b.stage ? 'Secured' : 'Locked'
			: sector.contested ? 'Contested' : sector.owner === 0 ? repair ? 'Repairing' : 'Holding'
			: sector.progress < 0 ? 'Neutralizing' : 'Capturing';
		const value = state + '   /   ' + letters[site];
		const chase = c.chase;
		const pos = chase && !g.touch && !compact ? h - 33 : compact ? h * .7 : Math.min(h * .706, h - Math.min(154, h * .178) - 72);
		g.panel(middle - 70, pos - 12, 140, 24);
		text(value, middle, pos, small, sector.contested ? gold : cyan, 'center', 126);
	}
	if (u.incoming && b.time - u.lastHit < 1.45) {
		const impact = angle(u.incoming.yaw - u.yaw) - Math.PI * .5;
		ctx.beginPath();
		ctx.arc(middle, h / 2, Math.min(w, h) * .15, impact - .37, impact + .37);
		ctx.lineWidth = 6;
		ctx.strokeStyle = red;
		ctx.stroke();
		if (u.incoming.rear) text('Rear hit', middle - Math.min(121, w * .25), h * .65, small, red, 'center');
	}
	ctx.shadowBlur = 0;
};

export const drawVisor = function(g: Graphics, u: Unit, view: View) {
	const { c, ctx, w, h, touch, compact, small, pad, text, rect, panel, button, circle, input } = g;
	const key = function(action: Action) { return bindingLabel('pilot', action, pad); };
	vignette(g);
	if (c.battle.time - u.lastHit < .5) {
		const shade = ctx.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, Math.hypot(w, h) / 2);
		shade.addColorStop(0, '#f0310d00'); shade.addColorStop(1, 'rgba(247,61,21,' + (.5 - c.battle.time + u.lastHit) + ')');
		ctx.fillStyle = shade;
		ctx.fillRect(0, 0, w, h);
	}
	if (view.inset) {
		const { x, y, width, height } = view.inset;
		ctx.strokeStyle = ink;
		ctx.lineWidth = 6;
		ctx.strokeRect(x, y, width, height);
		ctx.strokeStyle = '#80c8da';
		ctx.lineWidth = 1;
		ctx.strokeRect(x, y, width, height);
		for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
			const a = (w + width * dx) / 2, b = (h + height * dy) / 2;
			g.line(a, b, a - dx * 20, b, cyan, 3);
			g.line(a, b, a, b - dy * 13, cyan, 3);
		}
		rect(x + 3, y + 3, 53, 18, ink);
		text(c.combatZoom === 2 ? 'HIGH' : 'LOW', x + 29, y + 12, 12, cyan, 'center');
	}
	sight(g, u, view);
	radar(g, u);
	const spec = specs[u.kind], hp = u.hp / spec.hp;
	const width = Math.min(w * .32, 310);
	const margin = compact ? 7 : 20;
	const panelH = compact ? 75 : 115;
	const y = h - panelH - margin;
	const right = w - width - margin;
	panel(margin, y, width, panelH);
	panel(right, y, width, panelH);
	const left = margin + 10;
	text(u.name + '   /   ' + spec.name, left, y + panelH * .17, small + 2, white, 'left', width - 19);
	const pace = u.kind === 'turret' ? 'Fixed' : Math.round(u.speed * 3.6) + ' km/h';
	text((u.kind === 'soldier' ? 'Health  ' : 'Hull  ') + Math.ceil(100 * hp) + '%     ' + pace + (u.kind === 'heli' ? '   Alt ' + Math.round(u.y - u.terrain.ground(u.x, u.z)) + 'm' : ''),
		left, y + panelH * .42, small, hp < .3 ? red : cyan, 'left', width - 19);
	rect(left, y + panelH * .56, width - 23, 4, '#2b434e');
	rect(left, y + panelH * .56, (width - 23) * hp, 4, hp < .3 ? red : cyan);
	text(c.orderText(u), left, y + panelH * .8, small, gold, 'left', width - 18);
	const slots = u.kind === 'soldier' && u.equipped ? [1, 0] as const : [0, 1] as const;
	for (const [i, slot] of slots.entries()) {
		const gun = spec.guns[slot];
		const cooling = u.cool[slot];
		const spare = u.kind === 'soldier' && i === 1;
		let control = touch ? String(i + 1) : key(i ? 'secondary' : 'primary');
		let status = gun.range + ' m';
		if (u.kind === 'soldier') {
			if (spare) control = touch ? 'Stowed' : key('center') + '  Swap';
			else {
				if (touch) control = '';
				if (u.raised < 1) status = 'Swapping';
				else if (u.equipped) {
					status = c.optics ? 'Seeking' : 'Aim to lock';
					if (u.lock) status = u.lock === 1 ? 'Locked' : 'Tracking';
				}
			}
		} else if ((gun.kind === 'lrm' || gun.kind === 'missile') && u.lock < 1) status = 'Lock';
		if (cooling) status = cooling.toFixed(1) + ' s';
		const label = control ? control + '   ' + gun.name : gun.name;
		const row = y + panelH * (.17 + i * .3);
		const color = cooling ? gold : spare ? dim : cyan;
		text(label, right + 10, row, small, cooling || spare ? dim : white, 'left', width * .69 - 25);
		text(status, w - margin - 11, row, small, color, 'right', width * .31);
		rect(right + 10, row + panelH * .112, (width - 22) * (1 - cooling / gun.delay), 2, color);
	}
	text('Heat   ' + Math.ceil(u.heat) + '%', right + 10, y + panelH * .8, small, u.heat > 75 ? red : white, 'left', width * .48);
	rect(right + width * .53, y + panelH * .78, width * .4, 5, '#2b434e');
	rect(right + width * .53, y + panelH * .78, width * .4 * u.heat / 100, 5, u.heat > 75 ? red : gold);
	if (touch) {
		const mid = w / 2;
		button('toggle', 'Map', mid - 40, h - 43, 80, 36);
		button('view', 'View', mid - 40, h - 82, 80, 34);
		const infantry = u.kind === 'soldier';
		button('optics', c.combatZoom === 2 ? 'High' : c.combatZoom ? 'Low' : infantry ? 'Sights' : 'Zoom', w - 68, y - 123, 60, 36, c.optics);
		button('primary', infantry ? 'Fire' : '1', w - 76, y - 78, 68, 65, true);
		button(infantry ? 'center' : 'secondary', infantry ? 'Swap' : '2', w - 135, y - 66, 52, 53);
		if (u.kind === 'heli') {
			button('rise', '↑', 10, y - 147, 45, 39);
			button('dive', '↓', 59, y - 147, 45, 39);
		} else if (u.kind !== 'turret' && u.kind !== 'soldier') button('align', 'Align', 10, y - 139, 67, 34);
		if (u.kind !== 'turret') {
			const drive = input.drive;
			const p = drive?.from ?? { x: 66, y: y - 55 };
			circle(p.x, p.y, 44, '#0d202885');
			circle(p.x, p.y, 44, dim, 1);
			circle(drive?.last.x ?? p.x, drive?.last.y ?? p.y, 17, '#e0f1ff80');
		}
	} else if (!compact) {
		const movement = pad ? 'LS' : movementKeys('pilot');
		const drive = u.kind === 'heli' ? key('align') + ' / ' + key('center') + '   Altitude' :
			isRig(u.kind) || u.kind === 'tank' ? key('align') + '   Align     ' + key('center') + '   Center' : '';
		panel(margin, y - 29, width, 25);
		text((u.kind === 'turret' ? 'Fixed position' : movement + (u.kind === 'soldier' ? '   Move' : '   Drive')) + '     ' + drive, left, y - 17, small - 1, dim, 'left', width - 18);
		panel(right, y - 29, width, 25);
		const sight = u.kind === 'soldier' ? key('secondary') + '   Sights' : key('optics') + (pad ? '' : '/Wheel') + '   Zoom';
		text((pad ? 'RS' : 'Mouse') + '   Aim     ' + sight + '     ' + key('view') + '   View', right + 10, y - 17, small - 1, dim, 'left', width - 18);
	}
};
