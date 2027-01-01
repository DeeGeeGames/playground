import { isRig, specs } from './armory';
import { bindingLabel, movementKeys, type Action } from './bindings';
import { letters, orderInfo, squads, type Command } from './command';
import type { Input } from './input';
import { drawVisor } from './visor';
import type { View } from './view';
import { clamp } from './sim-space';
import type { Unit } from './types';
import { cyan, dim, gold, graphics, ink, red, teamColor, white, type Graphics } from './instruments';

const icon = function(g: Graphics, u: Unit, x: number, y: number, compact: boolean) {
	const { line, circle, rect, ctx, c } = g;
	const selected = c.selected.includes(u.id);
	const color = selected ? gold : teamColor(u.team);
	const r = compact ? 8 : 10;
	ctx.save();
	ctx.translate(x, y);
	const flash = c.battle.time - u.lastHit;
	if (flash < .4) circle(0, 0, r + 4 + flash * 22, '#ffab4599', 2);
	if (selected) circle(0, 0, r + 4, gold, 1.5);
	if (u.team) ctx.rotate(Math.PI / 4);
	const half = u.team ? r * .83 : r;
	rect(-half, -half, half * 2, half * 2, selected ? gold : ink);
	ctx.strokeStyle = color;
	ctx.lineWidth = 1.6;
	ctx.strokeRect(-half, -half, half * 2, half * 2);
	if (u.team) ctx.rotate(-Math.PI / 4);
	const stroke = selected ? ink : color;
	if (compact) ctx.scale(.8, .8);
	if (isRig(u.kind)) {
		line(-6, -1, 0, -5, stroke, 2.4);
		line(0, -5, 6, -1, stroke, 2.4);
		line(-5, 5, 0, 1, stroke, 2.4);
		line(0, 1, 5, 5, stroke, 2.4);
	} else if (u.kind === 'heli') {
		line(-7, -4, 7, -4, stroke, 2);
		line(0, -4, 0, 6, stroke, 2);
		line(-4, 4, 4, 4, stroke, 2);
	} else if (u.kind === 'tank') {
		ctx.strokeStyle = stroke;
		ctx.beginPath(); ctx.ellipse(0, 0, 6, 3.8, 0, 0, Math.PI * 2); ctx.stroke();
	} else if (u.kind === 'turret') {
		circle(0, 0, 4, stroke, 2);
		line(0, 0, 0, -8, stroke, 2);
	} else {
		line(-5, -5, 5, 5, stroke, 1.8);
		line(-5, 5, 5, -5, stroke, 1.8);
	}
	if (u.hp < specs[u.kind].hp) {
		rect(-9, 11, 18, 3, ink);
		rect(-9, 11, 18 * u.hp / specs[u.kind].hp, 3, color);
	}
	ctx.restore();
};

const tactical = function(g: Graphics) {
	const { ctx, w, h, c, compact, touch, pad, small, text, line, circle, panel, rect, button } = g;
	const key = function(action: Action) { return bindingLabel('command', action, pad); };
	const b = c.battle;
	rect(0, 0, w, h, '#0b233a62');
	const edge = b.terrain.map.boundary;
	const lo = c.project({ x: -edge, z: -edge }), hi = c.project({ x: edge, z: edge });
	for (let metres = 0; metres <= edge * 2; metres += 100) {
		const x = lo.x + c.scale * metres, y = lo.y + c.scale * metres;
		const color = metres === 0 || metres === edge * 2 ? '#deecd4a1' : '#bdd6de30';
		line(x, lo.y, x, hi.y, color);
		line(lo.x, y, hi.x, y, color);
	}
	if (lo.x > 0) rect(0, 0, lo.x, h, '#06121f70');
	if (hi.x < w) rect(hi.x, 0, w - hi.x, h, '#06121f70');
	if (c.selected.length === 1 && c.lead) {
		const from = c.project(c.lead);
		ctx.setLineDash([7, 6]);
		for (const gun of specs[c.lead.kind].guns) circle(from.x, from.y, gun.range * c.scale, '#ffd0786b', 1);
		ctx.setLineDash([]);
	}
	c.markers();
	for (const [i, s] of b.sectors.entries()) {
		const active = b.mode === 'Breakthrough' && i === b.stage;
		const p = c.project(s), tint = active ? gold : teamColor(s.owner), r = c.scale * 65;
		circle(p.x, p.y, r, tint + '20');
		circle(p.x, p.y, r, tint, 1.5);
		const badge = Math.min(16, Math.max(11, r - 2));
		circle(p.x, p.y, badge, ink);
		text(letters[i] ?? '', p.x, p.y, badge + 7, tint, 'center');
		const size = h < 430 ? 62 : compact ? 78 : 102;
		// At full-map scale a guard can sit directly over the sector name.
		const reach = Math.max(16, r) + 5;
		const above = { x: p.x, y: p.y - reach - 12 };
		const label = [above, { x: p.x, y: p.y + reach + 12 },
			{ x: p.x + reach + size / 2, y: p.y }, { x: p.x - reach - size / 2, y: p.y }]
			.find(at => at.x >= size / 2 && at.x <= w - size / 2 && at.y >= 12 && at.y <= h - 12 &&
				!c.icons.some(o => Math.abs(o.x - at.x) < size / 2 + 11 && Math.abs(o.y - at.y) < 23));
		if (!label) continue;
		panel(label.x - size / 2, label.y - 12, size, 24, '#071523f2', tint);
		const labelText = active ? 'Take ' + letters[i] : b.mode === 'Breakthrough' && i > b.stage ? 'Locked' : s.name;
		text(s.contested ? 'Contested' : labelText, label.x, label.y, small, s.contested ? gold : tint, 'center', size - 10);
	}
	// Surface the exchange of fire at full map scale.
	for (const shot of b.shots) {
		const p = c.project(shot);
		const rocket = shot.kind === 'lrm' || shot.kind === 'missile';
		const stretch = Math.min(rocket ? .16 : .036, shot.initial - shot.remaining);
		const tip = c.project({ x: shot.x - shot.vx * stretch, z: shot.z - shot.vz * stretch });
		line(p.x, p.y, tip.x, tip.y, teamColor(shot.team) + 'a4', rocket ? 2.1 : 1.4);
		if (rocket) circle(p.x, p.y, 1.9, white);
	}
	for (const i of c.icons) {
		const p = c.project(i.unit);
		line(p.x, p.y, i.x, i.y, '#e7f4fb8a');
		if (!c.selected.includes(i.unit.id)) continue;
		const at = orderInfo(b, i.unit.order).at;
		if (!at) continue;
		const q = c.project(at);
		ctx.setLineDash([6, 4]);
		line(i.x, i.y, q.x, q.y, gold, 2);
		ctx.setLineDash([]);
		circle(q.x, q.y, 6, gold, 2);
	}
	for (const i of c.icons) icon(g, i.unit, i.x, i.y, w < 650 || h < 470);
	const lead = c.lead, n = c.selected.length;
	const portrait = w < 620 && h > w;
	const bottom = compact ? 42 : 52;
	const info = compact ? 65 : 102;
	const width = Math.min(w - 20, h < 435 ? w * .245 : compact ? 196 : 264);
	const infoY = portrait ? 50 : h - bottom - info - 17;
	const title = !lead ? 'No selection' : n === 1 ? lead.name + '   /   ' + specs[lead.kind].name :
		(c.friendlies.some(u => c.selected.includes(u.id) && u.squad !== lead.squad) ? 'Group' : squads[lead.squad]) + '   /   ' + n + ' units';
	panel(12, infoY, width, info);
	rect(12, infoY + 10, 3, info - 10, gold);
	text(title, 24, infoY + (compact ? 14 : 20), small + 4, white, 'left', width - 24);
	if (lead) {
		const spec = specs[lead.kind];
		const hp = lead.hp / spec.hp;
		text(n === 1 ? spec.role + '   ·   ' + Math.ceil(100 * hp) + '%' : 'Lead   /   ' + specs[lead.kind].name, 24, infoY + (compact ? 32 : 43), small, cyan, 'left', width - 22);
		text(c.orderText(lead), 24, infoY + (compact ? 50 : 65), small, gold, 'left', width - 27);
		if (!compact) text(spec.guns.map(gun => gun.name + ' ' + gun.range + 'm').join('   /   '), 24, infoY + 85, small - 1, dim, 'left', width - 30);
	} else text(pad ? key('pick') + '   Select a unit' : 'Select a blue unit', 24, infoY + 42, small, cyan, 'left', width - 24);
	if (!compact) {
		panel(12, 67, 181, 147);
		text('7th   /   Task force', 26, 86, small + 1, gold);
		for (const [i, squad] of squads.slice(0, 3).entries()) {
			const units = c.friendlies.filter(u => u.squad === i);
			const action = (['one', 'two', 'three'] as const)[i];
			if (!action) continue;
			const prefix = pad ? '' : (touch ? i + 1 : key(action)) + '    ';
			button(action, prefix + squad + '       ' + units.length + ' / 9', 22, 101 + i * 35, 160, 30, lead?.squad === i && n > 1);
		}
		if (!touch) {
			const help = pad ? [
				'LS   Cursor      RS   Pan',
				key('left') + ' ' + key('right') + '   Squad      ' + key('in') + ' ' + key('out') + '   Zoom',
				key('group') + '   Group      ' + key('clear') + '   Clear',
				'Hold ' + key('pick') + ' + LS   Box select',
			] : [
				'Hold ' + key('pick') + ' + drag   Box select',
				key('add') + '   Add to group',
				movementKeys('command') + '   Pan     Wheel   Zoom',
			];
			help.push(key('prev') + '  ' + key('next') + '   Cycle unit', key('secure') + '   Secure sector',
				key('hold') + '   Hold position', key('auto') + '   Free orders');
			panel(w - 210, 68, 196, 36 + help.length * 22);
			text('Command', w - 197, 85, small, gold);
			help.forEach((label, i) => text(label, w - 197, 109 + 22 * i, small - 1, dim, 'left', 170));
		}
	}
	if (c.box) rect(c.box.x, c.box.y, c.cursor.x - c.box.x, c.cursor.y - c.box.y, '#9cefff48');
	const hover = c.hover;
	const verb = b.mode === 'Breakthrough' && c.sector !== b.stage ? 'Stage at ' : 'Secure ';
	const context = hover ? hover.team ? 'Attack' : 'Select' : c.sector >= 0 ? verb + letters[c.sector] : 'Advance';
	if (!touch) {
		const p = c.cursor;
		if (pad) {
			circle(p.x, p.y, 18, white, 2);
			for (const i of [-1, 1]) {
				line(p.x + i * 12, p.y, p.x + i * 23, p.y, gold, 3);
				line(p.x, p.y + i * 12, p.x, p.y + i * 23, gold, 3);
			}
		}
		if (hover) {
			const x = clamp(p.x + 18, 6, w - 165), y = clamp(p.y - 53, 50, h - bottom - 60);
			panel(x, y, 156, 45);
			text(hover.name + '  /  ' + specs[hover.kind].name, x + 10, y + 13, 15, teamColor(hover.team), 'left', 135);
			text(specs[hover.kind].role + '   ' + Math.ceil(100 * hover.hp / specs[hover.kind].hp) + '%', x + 10, y + 31, 14, white);
		}
	}
	if (touch) {
		button('in', '+', w - 49, 57, 40, 38);
		button('out', '−', w - 49, 99, 40, 38);
	}
	const actions = touch ? [['next', 'Next'], ['right', 'Squad'], ['hold', 'Hold'], ['auto', 'Auto'], ['toggle', 'Pilot']]
		: [['pick', key('pick') + '   ' + (pad ? context : 'Select   /   ' + key('order') + '   Order')],
			['toggle', key('toggle') + '   Pilot ' + (lead ? specs[lead.kind].name : '')]];
	const cell = Math.min(touch ? 102 : 235, (w - 22) / actions.length);
	const start = (w - cell * actions.length) / 2;
	actions.forEach(function([action, label], i) {
		if (action && label) button(action, label, start + i * cell + 2, h - bottom, cell - 4, bottom - 7, action === 'toggle' && !!lead);
	});
};

const status = function(g: Graphics) {
	const { c, pad, compact, touch, text, panel, button, rect, w, h, small } = g;
	const b = c.battle;
	const narrow = w < 640;
	const unit = c.pilot;
	const cw = narrow ? 38 : compact ? 46 : 60;
	const top = narrow ? 5 : 12;
	const mid = w * .5, size = compact ? 32 : 40;
	panel(mid - 2.5 * cw, top, cw * 5, size);
	const assault = b.mode === 'Breakthrough';
	const attrition = b.mode === 'Last Battalion';
	const clockHeight = attrition ? size * .42 : 0;
	if (assault || attrition) {
		const seconds = Math.max(0, Math.ceil(b.deadline - b.time));
		const clock = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
		const color = seconds <= 30 ? red : white;
		if (assault) {
			text(b.stage + '/3', mid - 1.81 * cw, top + size * .47, small + 5, cyan, 'center', cw);
			text(clock, mid + 1.81 * cw, top + size * .47, small + 5, color, 'center', cw * 1.15);
		} else text(clock, mid, top + clockHeight / 2, clockHeight, color, 'center');
	}
	if (!assault) for (const team of [0, 1] as const) {
		const x = mid + (team ? 1.81 : -1.81) * cw;
		text(String(Math.floor(b.scores[team])), x, top + size * .47, small + 9, teamColor(team), 'center');
		if (attrition) continue;
		rect(x - cw / 2, top + size - 4, cw, 2, '#506575');
		rect(x - cw / 2, top + size - 4, cw * b.scores[team] / 500, 2, teamColor(team));
	}
	for (const [i, s] of b.sectors.entries()) {
		const x = mid + (i - 1) * cw * .8;
		const tint = assault && i === b.stage ? gold : teamColor(s.owner);
		const letter = letters[i];
		if (!unit && letter) c.hits.push({ key: letter.toLowerCase(), x: x - cw * .4, y: top, w: cw * .8, h: size });
		const inset = attrition ? 2 : 4;
		rect(x - cw * .33, top + clockHeight + inset, cw * .66, size - clockHeight - 2 * inset, s.contested ? '#80501e' : tint + '22');
		text(letter ?? '', x, top + size * .49 + clockHeight / 2, attrition ? clockHeight : small + 3, tint, 'center');
		rect(x - cw * .33, top + size - inset - 2, cw * .66 * Math.abs(s.progress), 2, s.progress > 0 ? cyan : red);
	}
	const span = narrow ? (w - 5 * cw - 18) / 2 : compact ? 92 : 112;
	const left = narrow ? 4 : 12;
	const prompt = function(action: 'pause' | 'slow') {
		return touch || (narrow && !pad) ? '' : bindingLabel(unit ? 'pilot' : 'command', action, pad) + '  ';
	};
	button('pause', prompt('pause') + (c.paused ? 'Run' : 'Pause'), left, top, span, size, c.paused);
	button('slow', prompt('slow') + (c.slow && !c.paused ? '1×' : '¼×'), narrow ? w - span - 4 : left + span + 5, top, narrow ? span * .5 : 70, size, c.slow);
	button('menu', narrow ? '≡' : touch ? 'Menu' : pad ? '☰  Menu' : 'Esc  Menu', narrow ? w - span * .45 - 3 : w - 102, top, narrow ? span * .45 : 90, size);
	const side = !unit && h < 435 && w > h;
	const planning = side ? 'Plan orders' : 'Planning   /   Give orders or pilot a unit';
	const banner = c.noticeLife > 0 ? c.notice : c.paused ? c.planning ? planning : 'Tactical pause' : c.slow ? 'Quarter speed' : '';
	if (banner) {
		const mapY = narrow && h > w ? (touch ? 155 : 138) : top + size + 16;
		const y = unit ? (compact ? Math.max(110, h * .24) : 151) : mapY;
		const width = Math.min(side ? w * .225 : w - 30, banner.length * small * .54 + 32);
		const x = side ? 8 : mid - width / 2;
		panel(x, y - 12, width, 26, '#0a1724e8', gold);
		text(banner, x + width / 2, y + 1, small, gold, 'center', width - 12);
	}
	if (unit && !touch) {
		const size = Math.min(152, w * .3);
		const x = c.chase && !compact ? 20 : mid - size / 2;
		const y = c.chase && !compact ? 64 : h - 42;
		button('toggle', bindingLabel('pilot', 'toggle', pad) + '   Command', x, y, size, 34);
	}
};

export const createHud = function(canvas: HTMLCanvasElement) {
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Canvas unavailable');
	return function(c: Command, input: Input, view: View) {
		const ratio = Math.min(2, devicePixelRatio);
		const w = Math.round(c.width * ratio), h = Math.round(c.height * ratio);
		if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
		ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
		ctx.clearRect(0, 0, c.width, c.height);
		c.hits = [];
		if (c.inFlight) {
			if (c.hullFade) {
				ctx.fillStyle = 'rgba(5, 10, 15, ' + c.hullFade + ')';
				ctx.fillRect(0, 0, c.width, c.height);
			}
			return;
		}
		const g = graphics(ctx, c, input);
		if (c.pilot) drawVisor(g, c.pilot, view);
		else tactical(g);
		status(g);
	};
};
