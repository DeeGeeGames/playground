import type { Battle, BattleEvent, Hex, Unit } from './combat-types';
import { integrity } from './combat-damage';
import { same, tileAt } from './combat-map';
import { baseLine, spriteSize, stacked } from './stack';
import { outline, paintTerrain, screen, tileWidth, worldHeight, worldWidth } from './terrain';
export { portrait } from './stack';

export interface FieldView {
	battle: Battle;
	cursor: Hex | undefined;
	target: Hex | undefined;
	active: string;
	previewFacing?: number;
	previewTwist?: number;
	focus?: Hex;
	reachable: readonly Hex[];
	path: readonly Hex[];
	zoom: number;
	panX: number;
	panY: number;
	events: readonly BattleEvent[];
	pendingEvents?: readonly BattleEvent[];
	previousUnits?: readonly Unit[];
	elapsed: number;
}

type Pen = CanvasRenderingContext2D;
interface Camera {
	left: number;
	top: number;
	scale: number;
	battle: Battle;
}
const cameras = new WeakMap<HTMLCanvasElement, Camera>();
const limit = function (value: number, max = 1) { return Math.min(max, Math.max(0, value)); };
const position = function (b: Battle, h: Hex) { return screen(h, tileAt(b, h)?.height); };
const gold = '#ffd16a', red = '#ff7564', blue = '#67f5f0', ink = '#0b1524';
const team = function (u: Unit) { return u.side === 'ally' ? blue : red; };

const camera = function (width: number, height: number, f: FieldView): Camera {
	const scale = Math.min(width / worldWidth, height / worldHeight) * f.zoom;
	const center = f.focus && f.zoom > 1 ? position(f.battle, f.focus) : {x: worldWidth / 2, y: worldHeight / 2};
	const shift = function (size: number, span: number, at: number, move: number) {
		const excess = span * scale - size;
		const base = limit(at * scale - size / 2, excess);
		return excess > 0 ? -limit(base - move, excess) : -excess / 2;
	};
	return {
		left: shift(width, worldWidth, center.x, f.panX),
		top: shift(height, worldHeight, center.y, f.panY),
		scale, battle: f.battle,
	};
};

export const pickHex = function (canvas: HTMLCanvasElement, clientX: number, clientY: number): Hex | undefined {
	const view = cameras.get(canvas);
	if (!view) return;
	const bounds = canvas.getBoundingClientRect();
	const x = (clientX - bounds.left - view.left) / view.scale;
	const y = (clientY - bounds.top - view.top) / view.scale;
	for (const unit of view.battle.units) {
		if (unit.dead) continue;
		const p = position(view.battle, unit);
		const underLabel = y > p.y + 20 && y < p.y + (view.scale > .75 ? 37 : 28);
		if (underLabel && Math.abs(x - p.x) <= (view.scale > .75 ? 30 : 23)) return {x: unit.x, y: unit.y};
	}
	for (let i = view.battle.tiles.length - 1; i >= 0; i--) {
		const t = view.battle.tiles[i];
		if (!t) continue;
		const p = screen(t, t.height);
		const dx = Math.abs(x - p.x);
		const dy = y < p.y ? p.y - y : Math.max(0, y - screen(t).y);
		if (dx <= tileWidth / 2 && dy + dx / 2 <= tileWidth / 2) return {x: t.x, y: t.y};
	}
	return undefined;
};

const border = function (c: Pen, color: string, w: number) {
	c.strokeStyle = color;
	c.lineWidth = w;
	c.stroke();
};
const line = function (c: Pen, x: number, y: number, endX: number, endY: number, color: string, w: number) {
	c.beginPath();
	c.moveTo(x, y);
	c.lineTo(endX, endY);
	border(c, color, w);
};
const oval = function (c: Pen, x: number, y: number, w: number, h: number, color: string) {
	c.fillStyle = color;
	c.beginPath();
	c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
	c.fill();
};

const marker = function (c: Pen, x: number, y: number, facing: number, color: string, r = 30) {
	c.save();
	// Southeast and southwest headings share the lower edge with the label.
	// Move those pips just inside the edge so the status band cannot hide them.
	const lower = Math.sin(facing * Math.PI / 3) > .5;
	c.translate(x, y - (lower ? 9 : 0));
	c.scale(1, .85);
	c.rotate(facing * Math.PI / 3);
	c.beginPath();
	c.moveTo(r - 6, -8);
	c.lineTo(r + 6, 0);
	c.lineTo(r - 6, 8);
	c.lineTo(r - 3, 0);
	c.closePath();
	c.fillStyle = color;
	c.fill();
	border(c, ink, 2);
	c.restore();
};

const beacon = function (c: Pen, x: number, y: number, pulse: number) {
	outline(c, x, y, 33);
	c.fillStyle = '#ffbc3255';
	c.fill();
	border(c, ink, 5);
	border(c, gold, 3);
	for (const d of [-1, 1]) {
		c.fillStyle = ink;
		c.fillRect(x + d * 25 - 3, y - 17, 6, 21);
		c.fillStyle = gold;
		c.fillRect(x + d * 25 - 2, y - 20, 4, 6);
	}
	c.strokeStyle = gold;
	oval(c, x, y, 17 + 5 * pulse, 13 + 4 * pulse, '#ffcc6166');
	c.stroke();
	oval(c, x, y, 14, 11, ink);
	oval(c, x, y - 2, 9, 7, '#c48727');
	oval(c, x, y - 4, 9, 6, gold);
	oval(c, x, y - 4, 5, 3, ink);
	const beam = c.createLinearGradient(x, y - 45, x, y);
	beam.addColorStop(0, '#ffe77c00');
	beam.addColorStop(1, '#fff1b599');
	c.fillStyle = beam;
	c.fillRect(x - 7, y - 45, 14, 42);
};

const orders = function (c: Pen, f: FieldView, pulse: number, active?: Unit) {
	const b = f.battle;
	if (b.objective === 'hold' || b.objective === 'capture') {
		const { x, y } = position(b, b.beacon);
		beacon(c, x, y, pulse);
	}
	for (const tile of b.tiles) {
		if (!tile.limb) continue;
		const {x, y} = position(b, tile);
		line(c, x - 21, y + 12, x + 6, y - 5, ink, 10);
		line(c, x - 18, y + 10, x + 3, y - 3, '#aeb6aa', 5);
		c.fillStyle = gold;
		c.fillRect(x - 21, y + 6, 8, 8);
	}
	const seen = new Set<number>();
	for (const h of f.reachable) {
		const key = h.y * 100 + h.x;
		if (seen.has(key)) continue;
		seen.add(key);
		const {x, y} = position(b, h);
		outline(c, x, y, 36);
		c.fillStyle = '#06465955';
		c.fill();
		border(c, '#72ffffbb', 1.7);
		oval(c, x, y, 4, 4, '#10212cbb');
		oval(c, x, y, 2.5, 2.5, blue);
	}
	const destination = f.path.at(-1);
	if (active && destination) {
		const path = f.path.map(h => position(b, h));
		c.beginPath();
		for (const {x, y} of path) c.lineTo(x, y);
		border(c, ink, 6);
		border(c, gold, 3);
		for (const {x, y} of path) {
			oval(c, x, y, 5, 5, ink);
			oval(c, x, y, 3, 3, gold);
		}
		const {x,y} = position(b, destination);
		outline(c, x, y, 34);
		border(c, gold, 3);
		if (!same(destination, active) && !b.units.some(u => !u.dead && same(u, destination))) {
			c.globalAlpha = .6;
			unitSprite(c, active, x, y, f.previewFacing ?? active.facing, 0, 0);
			c.globalAlpha = 1;
		}
		if (!same(destination, active)) marker(c, x, y, f.previewFacing ?? active.facing, gold, 30);
	}
	if (active && f.target && !same(active, f.target)) {
		const from = position(b, active), to = position(b, f.target);
		c.setLineDash([9, 5]);
		line(c, from.x, from.y - 8, to.x, to.y - 8, ink, 5);
		line(c, from.x, from.y - 8, to.x, to.y - 8, red, 3);
		c.setLineDash([]);
	}
	if (f.cursor) {
		const p = position(b, f.cursor);
		outline(c, p.x, p.y, 34);
		c.fillStyle = '#fffadd36';
		c.fill();
		border(c, ink, 5);
		border(c, '#fffde3', 2 + pulse);
	}
};

const unitSprite = function (c: Pen, u: Unit, x: number, y: number, facing: number, step: number, leap: number) {
	const {LA, RA, LL, RL} = u.parts;
	const lost = Number(!LA.structure) + Number(!RA.structure) * 2 + Number(!LL.structure) * 4 + Number(!RL.structure) * 8;
	const sprite = stacked(u.frame, u.side === 'enemy', facing, step, u.twist, lost);
	const low = u.prone || u.dead;
	c.save();
	c.translate(Math.round(x), Math.round(y + 14 - leap));
	if (low) {
		c.rotate(1.26);
		c.scale(.8, .78);
		c.translate(0, 31);
	}
	if (u.dead) c.globalAlpha = .62;
	c.drawImage(sprite, -spriteSize / 2, -baseLine);
	c.restore();
};

const label = function (c: Pen, u: Unit, x: number, y: number, big: boolean, selected: boolean, vip: boolean) {
	const health = integrity(u);
	const color = team(u);
	const status = u.shutdown ? 'OFF' : u.unconscious ? 'OUT' : u.prone ? 'DOWN' : '';
	const call = status || (vip ? '★ ' : '') + u.pilot;
	const visible = big || !!status;
	const w = visible ? 60 : 46;
	const h = visible ? 17 : 8;
	c.fillStyle = ink;
	c.fillRect(x - w / 2, y, w, h);
	if (visible) {
		c.font = 'bold 12px monospace';
		c.textAlign = 'center';
		c.fillStyle = status ? '#ff8b59' : selected || vip ? gold : '#fff5df';
		c.fillText(call.toUpperCase(), x, y + 11, w - 4);
	}
	c.fillStyle = color;
	c.fillRect(x - w / 2 + 2, y + h - 5, Math.round((w - 4) * health / 100), visible ? 3 : 4);
	if (u.heat >= 8) {
		c.fillStyle = '#ffab4f';
		c.fillRect(x - w / 2, y, 3, h);
	}
};

const poses = function (f: FieldView) {
	const actions = f.elapsed < 700 ? f.events : [];
	return f.battle.units.map(unit => {
		const twist = unit.id === f.active ? f.previewTwist ?? unit.twist : unit.twist;
		// Resolution is simultaneous. Keep the previous armor readout while
		// projectiles are still inbound, then reveal actual damage together.
		const before = f.previousUnits?.find(o => o.id === unit.id);
		const incoming = function (e: BattleEvent) {
			return e.target === unit.id && (e.damage > 0 || e.kind === 'kill' || e.kind === 'critical');
		};
		const waiting = f.pendingEvents?.some(incoming) || (f.elapsed < 250 && actions.some(incoming));
		const dead = unit.dead && !waiting;
		const prone = unit.prone && !f.pendingEvents?.some(e => e.kind === 'fall' && e.target === unit.id);
		const u = { ...unit, dead, prone, twist, parts: waiting && before ? before.parts : unit.parts };
		const displace = f.pendingEvents?.find(e => e.source === unit.id && e.kind === 'move')?.path[0];
		if (displace) Object.assign(u, {x: displace.x, y: displace.y});
		const move = actions.find(e => e.kind === 'move' && e.source === u.id);
		const p = position(f.battle, u);
		const attack = actions.find(e => e.source === u.id && e.kind === 'strike');
		const opponent = attack && f.battle.units.find(d => d.id === attack.target);
		if (opponent && !move) {
			const target = position(f.battle, opponent);
			const t = Math.sin(limit(f.elapsed / 350) * Math.PI) * .38;
			p.x += (target.x - p.x) * t;
			p.y += (target.y - p.y) * t;
		}
		if (!move || move.path.length < 2) return { u, ...p, step: 0, leap: 0 };
		const progress = limit(f.elapsed / 610);
		const t = progress * (move.path.length - 1);
		const a = position(f.battle, move.path[Math.floor(t)] ?? u);
		const b = position(f.battle, move.path[Math.floor(t) + 1] ?? u);
		const x = a.x + (b.x - a.x) * (t % 1);
		const y = a.y + (b.y - a.y) * (t % 1);
		const jump = move.mode === 'jump';
		const step = jump ? 0 : Math.round(Math.sin(t * Math.PI * 2));
		const leap = jump ? Math.sin(progress * Math.PI) * 55 : Math.abs(step) * 2;
		return {u, x, y, step, leap};
	}).sort((a, b) => Number(b.u.dead) - Number(a.u.dead) || a.y - b.y);
};

const smoke = function (c: Pen, x: number, y: number, time: number, burning: boolean) {
	for (let i = 0; i < 6; i++) {
		const t = (time / 1800 + i / 6) % 1;
		c.globalAlpha = (1 - t) * .65;
		const size = Math.round(6 + 12 * t);
		c.fillStyle = burning && t < .18 ? '#ff9335' : '#212339';
		c.fillRect(x + Math.round(19 * t + Math.sin(i) * 4), y - Math.round(t * 43), size, size);
	}
	c.globalAlpha = 1;
};

const actors = function (c: Pen, f: FieldView, pulse: number, time: number, scale: number) {
	const units = poses(f);
	for (const {u, x, y, step, leap} of units) {
		const color = team(u);
		const selected = u.id === f.active;
		const vip = u.id === f.battle.vip && f.battle.objective === 'assassinate';
		if (!u.dead) {
			outline(c, x, y, selected ? 34 : 30);
			c.fillStyle = color + '45';
			c.fill();
			border(c, ink, 5);
			border(c, selected ? gold : color, selected ? 2.5 + pulse : 2);
		}
		oval(c, x + 6, y + 11, 27, 11, '#0b102962');
		oval(c, x, y + 13, 19, 7, '#0b10298a');
		if (leap > 3) {
			for (const dx of [-7, 7]) {
				line(c, x + dx, y - leap, x + dx - 4, y - leap + 32, '#ffb259', 5);
				line(c, x + dx, y - leap, x + dx - 2, y - leap + 24, '#fff5d4', 3);
			}
		}
		unitSprite(c, u, x, y, u.facing, step, leap);
		if (u.dead || u.heat >= 12) smoke(c, x, y - (u.dead ? 14 : 33), time, u.dead);
		if (u.dead) continue;
		if (u.club) {
			const side = u.facing >= 2 && u.facing <= 4 ? -1 : 1;
			const upper = x + side * 26;
			line(c, x, y - 9 - leap, upper, y - 39 - leap, ink, 8);
			line(c, x, y - 9 - leap, upper, y - 39 - leap, u.club === 'tree' ? '#dba453' : '#cfd6c8', 5);
		}
		const turning = f.path.at(-1);
		const preview = selected && f.previewFacing !== undefined && turning && same(turning, u);
		marker(c, x, y, preview ? f.previewFacing ?? u.facing : u.facing, preview ? gold : color);
		if (u.twist) marker(c, x, y, u.facing + u.twist, gold);
		if (u.side === 'enemy' && f.reachable.some(h => same(h, u))) {
			oval(c, x + 24, y - 22, 11, 11, ink);
			for (const dy of [-5, 5]) line(c, x + 19, y - 22 - dy, x + 29, y - 22 + dy, gold, 3);
		}
		if (selected || vip) {
			const top = y - 51 - pulse * 4;
			c.beginPath();
			c.moveTo(x - 8, top - 6);
			c.lineTo(x, top);
			c.lineTo(x + 8, top - 6);
			border(c, ink, 7);
			border(c, gold, 4);
		}
		if (f.target && same(u, f.target)) {
			for (const side of [-1, 1]) {
				for (const vertical of [-1, 1]) {
					const dx = x + side * (31 + pulse * 3), dy = y - 10 + vertical * 34;
					c.beginPath();
					c.moveTo(dx - side * 9, dy);
					c.lineTo(dx, dy);
					c.lineTo(dx, dy - vertical * 9);
					border(c, ink, 6);
					border(c, red, 3);
				}
			}
		}
	}
	for (const {u, x, y} of units) {
		if (!u.dead) label(c, u, Math.round(x), Math.round(y + 20), scale > .75, u.id === f.active,
			u.id === f.battle.vip && f.battle.objective === 'assassinate');
	}
};

const burst = function (c: Pen, x: number, y: number, t: number, size: number) {
	if (t < 0 || t > 1) return;
	c.globalAlpha = 1 - t;
	for (let i = 0; i < 16; i++) {
		const angle = i * 2.4;
		const r = (1 - (1 - t) ** 2) * size * (1 + i % 4 / 4);
		const dx = Math.cos(angle), dy = Math.sin(angle);
		line(c, x + dx * r * .6, y + dy * r * .6, x + dx * r, y + dy * r, i % 2 ? '#fff7b8' : '#ff913d', 3);
	}
	oval(c, x, y, size * (1 - t) * .65, size * (1 - t) * .65, '#ff7627');
	oval(c, x, y, size * (1 - t) * .4, size * (1 - t) * .4, '#ffffbb');
	c.globalAlpha = 1;
};

const volley = function (c: Pen, f: FieldView, e: BattleEvent, i: number, t: number) {
	const src = f.battle.units.find(u => u.id === e.source);
	const dest = f.battle.units.find(u => u.id === e.target);
	if (!src || !dest) return;
	const a = position(f.battle, src), b = position(f.battle, dest);
	const x = a.x + (i % 2 ? -8 : 8), y = a.y - 18;
	const ex = b.x + (e.hit ? i % 3 * 6 - 6 : i % 2 ? -36 : 36), ey = b.y - (e.hit ? 10 + i % 3 * 5 : 34);
	const beam = ['beam', 'spark', 'lance', 'ion'].includes(e.weapon ?? '');
	const missiles = ['swarm', 'needle', 'breach'].includes(e.weapon ?? '');
	if (e.kind === 'shot' && t >= 0 && t < .5) {
		burst(c, x, y, t * 3, 12);
		if (beam) {
			c.globalAlpha = 1 - t;
			line(c, x, y, ex, ey, e.weapon === 'ion' ? '#78b2ff' : team(src), 8 - t * 8);
			line(c, x, y, ex, ey, '#ffffff', 3);
			c.globalAlpha = 1;
		} else {
			for (let j = 0; j < (missiles ? 4 : 1); j++) {
				const p = limit(t * 2.6 - j * .09);
				const tail = limit(p - (missiles ? .1 : .16));
				const arc = function (n: number) { return y + (ey - y) * n - (missiles ? Math.sin(n * Math.PI) * (25 + j * 11) : 0); };
				const dx = x + (ex - x) * p;
				line(c, x + (ex - x) * tail, arc(tail), dx, arc(p), missiles ? '#fff1d599' : '#ff8b31', 4);
				oval(c, dx, arc(p), 4, 3, '#fff0a6');
			}
		}
	}
	if (e.hit) {
		const delay = beam || e.kind === 'strike' ? .14 : .4;
		burst(c, ex, ey, (t - delay) * 1.8, 15 + Math.min(16, e.damage));
	}
};

const effects = function (c: Pen, f: FieldView, scale: number) {
	if (f.elapsed < 0 || f.elapsed >= 700 || !f.events.length) return;
	const t = f.elapsed / 700;
	const shots = f.events.filter(e => e.kind === 'shot' || e.kind === 'strike');
	shots.forEach((e, i) => volley(c, f, e, i, (t - .25 * i / shots.length) / .75));
	for (const u of f.battle.units) {
		const impacts = shots.filter(e => e.target === u.id);
		const killed = f.events.some(e => e.kind === 'kill' && e.target === u.id);
		const special = f.events.find(e => e.target === u.id && ['fall', 'critical', 'heat'].includes(e.kind));
		if (!impacts.length && !killed && !special) continue;
		const {x, y} = position(f.battle, u);
		if (killed) burst(c, x, y - 12, (t - .2) * 1.25, 59);
		if (t < .3) continue;
		const damage = impacts.reduce((sum, hit) => sum + hit.damage, 0);
		const status = special?.kind === 'critical' ? 'CRIT' : special?.kind === 'fall' ? 'FALL' : special ? (u.shutdown ? 'OFF' : 'ONLINE') : '';
		const word = killed ? 'DOWN' : damage ? '−' + damage + (status ? ' ' + status : '') : status || 'MISS';
		c.font = 'bold ' + Math.max(19, Math.min(29, 15 / scale)) + 'px monospace';
		c.textAlign = 'center';
		c.strokeStyle = ink;
		c.lineWidth = 5;
		c.fillStyle = killed ? red : damage ? gold : '#ffffff';
		const top = Math.max(24, y - 21 - 35 * t);
		c.strokeText(word, x, top);
		c.fillText(word, x, top);
	}
};

// Low airborne ice, pollen and sand stream across the perimeter.
const weather = function (c: Pen, b: Battle, time: number) {
	const snow = b.biome === 'tundra', sand = b.biome === 'desert';
	const seconds = time / 1000;
	const count = snow ? 105 : 56;
	c.fillStyle = snow ? '#f0fbff' : sand ? '#ffecac' : '#fffa88';
	for (let i = 0; i < count; i++) {
		const speed = (i % 7 + 4) / 7;
		const x = (i * 517 + seconds * speed * (sand ? 65 : 16)) % (worldWidth + 220) - 110;
		const y = (i * 197 + seconds * speed * (snow ? 24 : 3)) % (worldHeight + 200) - 100;
		c.globalAlpha = (.6 + .35 * Math.sin(i + seconds)) * (sand ? .5 : .85);
		c.fillRect(Math.round(x), Math.round(y + Math.cos(i + seconds) * 4), sand ? 9 : 2, sand ? 1 : 2);
	}
	c.globalAlpha = 1;
};

export const drawField = function (canvas: HTMLCanvasElement, f: FieldView, time: number) {
	const c = canvas.getContext('2d');
	const width = canvas.clientWidth, height = canvas.clientHeight;
	if (!c || !width || !height) return;
	const dpr = Math.min(window.devicePixelRatio, 2);
	const w = Math.round(width * dpr), h = Math.round(height * dpr);
	if (canvas.width !== w) canvas.width = w;
	if (canvas.height !== h) canvas.height = h;
	const view = camera(width, height, f);
	cameras.set(canvas, view);
	c.setTransform(1, 0, 0, 1, 0, 0);
	c.fillStyle = ink;
	c.fillRect(0, 0, w, h);
	c.imageSmoothingEnabled = false;
	c.setTransform(view.scale * dpr, 0, 0, view.scale * dpr, view.left * dpr, view.top * dpr);
	paintTerrain(c, f.battle);
	weather(c, f.battle, time);
	const pulse = .5 + .5 * Math.sin(time / 210);
	orders(c, f, pulse, f.battle.units.find(u => u.id === f.active));
	actors(c, f, pulse, time, view.scale);
	effects(c, f, view.scale);
};
