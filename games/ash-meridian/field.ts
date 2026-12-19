import { overview, position, projection, type Framing } from './framing';
import type { Battle, BattleEvent, Hex, Unit } from './combat-types';
import { integrity } from './combat-damage';
import { same } from './combat-map';
import { movement } from './motion';
import { frames } from './model';
import { burst, drawOrdnance, eventPosition, firingPose, volleyTiming } from './ordnance';
import { baseLine, spriteSize, stacked, still, type Stride } from './stack';
import { outline, paintTerrain, screen, tileWidth, worldHeight, worldWidth } from './terrain';
export { portrait } from './stack';

export interface FieldView {
	battle: Battle;
	cursor: Hex | undefined;
	target: Hex | undefined;
	active: string;
	previewFacing?: number;
	previewTwist?: number;
	frame?: Framing;
	shake?: number;
	reachable: readonly Hex[];
	path: readonly Hex[];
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
const gold = '#ffd16a', red = '#ff7564', blue = '#67f5f0', ink = '#0b1524';
const team = function (u: Unit) { return u.side === 'ally' ? blue : red; };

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
			unitSprite(c, active, x, y, f.previewFacing ?? active.facing, still, 0);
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

const unitSprite = function (c: Pen, u: Unit, x: number, y: number, facing: number, step: Stride, leap: number, tilt = Number(u.prone || u.dead), swing = 0) {
	const {LA, RA, LL, RL} = u.parts;
	const lost = Number(!LA.structure) + Number(!RA.structure) * 2 + Number(!LL.structure) * 4 + Number(!RL.structure) * 8;
	const sprite = stacked(u.frame, u.side === 'enemy', facing, step, u.twist + swing, lost);
	c.save();
	c.translate(Math.round(x), Math.round(y + 14 - leap));
	if (tilt) {
		c.rotate(1.26 * tilt);
		c.scale(1 - .2 * tilt, 1 - .22 * tilt);
		c.translate(0, 31 * tilt);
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
	const {impact} = volleyTiming(f.events);
	return f.battle.units.map(unit => {
		// Orders resolve simultaneously. Keep the shooter intact until its
		// own salvo fires, even if an earlier volley destroyed a mount.
		const before = f.previousUnits?.find(o => o.id === unit.id);
		const incoming = function (e: BattleEvent) {
			return e.target === unit.id && (e.damage > 0 || e.kind === 'kill' || e.kind === 'critical');
		};
		const outgoing = function (e: BattleEvent) { return e.source === unit.id && e.kind === 'shot'; };
		const waiting = f.pendingEvents?.some(incoming) || (f.elapsed < impact && f.events.some(incoming));
		const shooter = before && (f.events.some(outgoing) || f.pendingEvents?.some(outgoing)) ? before : undefined;
		const dead = shooter?.dead ?? (unit.dead && !waiting);
		const prone = shooter?.prone ?? (unit.prone && !f.pendingEvents?.some(e => e.kind === 'fall' && e.target === unit.id));
		const parts = shooter?.parts ?? (waiting && before ? before.parts : unit.parts);
		const firing = firingPose(f, shooter ?? unit);
		const twist = unit.id === f.active ? f.previewTwist ?? firing.twist : firing.twist;
		const u = {...unit, dead, prone, parts, twist, facing: shooter?.facing ?? unit.facing};
		const move = f.events.find(e => e.kind === 'move' && e.source === u.id);
		if (move) {
			const route = movement(f.battle, move, before);
			const pose = route.pose(f.elapsed);
			u.facing = pose.facing;
			return {u, route, ...pose};
		}
		const p = eventPosition(f, u);
		p.x += firing.x;
		p.y += firing.y;
		const attack = f.events.find(e => e.source === u.id && e.kind === 'strike');
		const opponent = attack && f.battle.units.find(d => d.id === attack.target);
		if (opponent) {
			const target = eventPosition(f, opponent);
			const t = Math.sin(limit(f.elapsed / 350) * Math.PI) * .38;
			p.x += (target.x - p.x) * t;
			p.y += (target.y - p.y) * t;
		}
		const fall = f.events.some(e => e.kind === 'fall' && e.target === u.id);
		const tilt = fall && !before?.prone ? limit(f.elapsed / impact) ** 2 : Number(dead || prone);
		return {u, ...p, step: still, leap: 0, tilt, twist: 0, route: undefined};
	}).sort((a, b) => Number(b.u.dead) - Number(a.u.dead) || a.y - b.y);
};

const footfalls = function (c: Pen, f: FieldView, u: Unit, route: ReturnType<typeof movement>) {
	const mass = frames[u.frame].tons / 90;
	const dust = f.battle.biome === 'tundra' ? '#e3f6ff' : f.battle.biome === 'marsh' ? '#ced88f' : '#ffcd92';
	for (const beat of route.beats) {
		const age = f.elapsed - beat.at;
		if (age < 0 || age > 400 || beat.kind === 'turn') continue;
		const shock = beat.kind !== 'step';
		const t = age / 400;
		const fade = (1 - t) * limit((route.duration - f.elapsed) / 110);
		const spread = (1 - (1 - t) ** 3) * (shock ? 54 : 17 + 12 * mass);
		const floor = beat.y + 13;
		c.globalAlpha = fade * .6;
		if (beat.water || shock) {
			oval(c, beat.x, floor, spread, spread * .5, '#ffffff10');
			border(c, beat.water ? '#bff1f7' : dust, 3 * (1 - t));
		} else {
			oval(c, beat.x, floor, 8 + 5 * mass, 4 + 2 * mass, '#0b1029b8');
		}
		for (let i = 0; i < (shock ? 19 : 9); i++) {
			const angle = i * 2.4 + beat.at;
			const x = beat.x + Math.cos(angle) * spread;
			const y = floor + Math.sin(angle) * spread * .4 - t * (i % 3 + 1) * 6;
			const size = Math.round((shock ? 11 : 5 + mass * 4) * (1 + t));
			c.fillStyle = beat.water ? '#bff1f7' : dust;
			c.globalAlpha = fade * .72;
			c.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
			c.fillStyle = beat.water ? '#ffffff' : '#453244';
			c.globalAlpha = fade * .9;
			c.fillRect(Math.round(x), Math.round(y - Math.sin(Math.PI * t) * (8 + i % 4 * 3)), 2, 2);
		}
	}
	c.globalAlpha = 1;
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
	const shooter = f.events.find(e => e.kind === 'shot')?.source;
	for (const {u, x, y, step, leap, tilt, twist, route} of units) {
		const color = team(u);
		const selected = u.id === f.active;
		const vip = u.id === f.battle.vip && f.battle.objective === 'assassinate';
		if (!u.dead) {
			if (route && route.beats.length) c.globalAlpha = .25;
			outline(c, x, y, selected ? 34 : 30);
			c.fillStyle = color + '45';
			c.fill();
			border(c, ink, 5);
			border(c, selected ? gold : color, selected ? 2.5 + pulse : 2);
			c.globalAlpha = 1;
		}
		oval(c, x + 6, y + 11, 27, 11, '#0b102962');
		oval(c, x, y + 13, 19, 7, leap > 3 ? '#0b10293d' : '#0b10298a');
		if (route) footfalls(c, f, u, route);
		if (leap > 0) {
			const jet = Math.min(leap + 12, 30 + 5 * Math.cos(f.elapsed / 14));
			for (const dx of [-7, 7]) {
				const base = y - leap;
				line(c, x + dx, base, x + dx, base + jet, '#ff813a77', 11);
				line(c, x + dx, base, x + dx, base + jet, '#ffb259', 6);
				line(c, x + dx, base, x + dx, base + jet * .78, '#fff5d4', 3);
			}
		}
		unitSprite(c, u, x, y, u.facing, step, leap, tilt, twist);
		if (u.dead || u.heat >= 12) smoke(c, x, y - leap - (u.dead ? 14 : 33), time, u.dead);
		if (u.dead) continue;
		if (u.club) {
			const side = u.facing >= 2 && u.facing <= 4 ? -1 : 1;
			const upper = x + side * 26;
			line(c, x, y - 9 - leap, upper, y - 39 - leap, ink, 8);
			line(c, x, y - 9 - leap, upper, y - 39 - leap, u.club === 'tree' ? '#dba453' : '#cfd6c8', 5);
		}
		const turning = f.path.at(-1);
		const preview = selected && f.previewFacing !== undefined && turning && same(turning, u);
		if (shooter !== u.id && !route?.beats.length) {
			marker(c, x, y, preview ? f.previewFacing ?? u.facing : u.facing, preview ? gold : color);
			if (u.twist) marker(c, x, y, u.facing + u.twist, gold);
		}
		if (u.side === 'enemy' && f.reachable.some(h => same(h, u))) {
			oval(c, x + 24, y - 22, 11, 11, ink);
			for (const dy of [-5, 5]) line(c, x + 19, y - 22 - dy, x + 29, y - 22 + dy, gold, 3);
		}
		if (selected || vip) {
			const top = y - leap - 51 - pulse * 4;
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
	for (const {u, x, y, route} of units) {
		const lower = (shooter === u.id && u.prone) || route?.beats.length;
		if (!u.dead) label(c, u, Math.round(x), Math.round(y + (lower ? 37 : 20)), scale > .75, u.id === f.active,
			u.id === f.battle.vip && f.battle.objective === 'assassinate');
	}
};

const effects = function (c: Pen, f: FieldView, scale: number) {
	if (f.elapsed < 0 || !f.events.length) return;
	const {shots: cues, duration, impact} = volleyTiming(f.events);
	if (f.elapsed >= duration) return;
	drawOrdnance(c, f, cues);
	const age = f.elapsed - impact;
	if (age < 0) return;
	const shots = f.events.filter(e => e.kind === 'shot' || e.kind === 'strike');
	for (const u of f.battle.units) {
		const impacts = shots.filter(e => e.target === u.id);
		const killed = f.events.some(e => e.kind === 'kill' && e.target === u.id);
		const special = f.events.find(e => e.target === u.id && ['fall', 'critical', 'heat'].includes(e.kind));
		if (!impacts.length && !killed && !special) continue;
		const {x, y} = eventPosition(f, u);
		const damage = impacts.reduce((sum, hit) => sum + hit.damage, 0);
		if (killed) burst(c, {x, y:y - 12}, age, 59);
		else if (impacts.some(e => e.kind === 'strike' && e.hit)) burst(c, {x, y:y - 12}, age, 15 + Math.min(16, damage));
		const status = special?.kind === 'critical' ? 'CRIT' : special?.kind === 'fall' ? 'FALL' : special ? (u.shutdown ? 'OFF' : 'ONLINE') : '';
		const word = killed ? 'DOWN' : damage ? '−' + damage + (status ? ' ' + status : '') : status || (impacts.some(e => e.hit) ? 'HIT' : 'MISS');
		c.font = 'bold ' + Math.max(19, Math.min(29, 15 / scale)) + 'px monospace';
		c.textAlign = 'center';
		c.strokeStyle = ink;
		c.lineWidth = 5;
		c.fillStyle = killed ? red : damage ? gold : '#ffffff';
		const top = Math.max(24, y - 32 - 25 * age / (duration - impact));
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
	const view = { ...projection(width, height, f.frame ?? overview), battle: f.battle };
	view.top += f.shake ?? 0;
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
