import type { BattleEvent, Hex, Unit } from './combat-types';
import type { FieldView } from './field';
import { position } from './framing';
import { weapons, type Weapon } from './model';
import { muzzle } from './stack';

type Pen = CanvasRenderingContext2D;
interface Cue {
	event: BattleEvent;
	start: number;
	impact: number;
}

const clamp = function (v: number) { return Math.max(0, Math.min(1, v)); };
const ripple = 15;

// One clock for the servo wind-up, audio, recoil, projectiles and damage readout.
// A rack's impact cue is its first detonation. Reveal damage after the last one.
export const volleyTiming = function (events: readonly BattleEvent[]) {
	const shots: Cue[] = [];
	let impact = 0;
	for (const event of events) {
		if (event.kind !== 'shot' || !event.weapon) continue;
		const {ammo, rack} = weapons[event.weapon];
		const start = 100 + shots.length * 105;
		const flight = rack ? (event.weapon === 'breach' ? 260 : 360) : ammo ? 170 : 34;
		shots.push({event, start, impact: start + flight});
		impact = Math.max(impact, start + flight + Math.max(0, rack - 1) * ripple);
	}
	if (!shots.length) impact = events[0]?.kind === 'strike' ? 175 : 250;
	return {shots, impact, duration: Math.max(725, impact + 465)};
};

export const eventPosition = function (f: Pick<FieldView, 'battle' | 'pendingEvents'>, unit: Unit) {
	const hex = f.pendingEvents?.find(e => e.kind === 'move' && e.source === unit.id)?.path[0] ?? unit;
	return position(f.battle, hex);
};

const kick = function (weapon: Weapon, age: number) {
	const {rack, ammo, damage} = weapons[weapon];
	const force = rack ? 1.5 : ammo ? 2 + damage * .2 : damage * .18;
	return force * clamp(age / 26) * (1 - clamp((age - 26) / 185)) ** 2;
};

export const firingPose = function (f: FieldView, unit: Unit) {
	const first = f.events[0];
	const target = first?.kind === 'shot' && first.source === unit.id && f.battle.units.find(u => u.id === first.target);
	if (!target) return {x: 0, y: 0, twist: unit.twist};
	const a = eventPosition(f, unit), b = eventPosition(f, target);
	const angle = Math.atan2(b.y - a.y, b.x - a.x);
	let recoil = 0;
	for (const {start, event} of volleyTiming(f.events).shots) {
		if (event.weapon) recoil += kick(event.weapon, f.elapsed - start);
	}
	return {x: Math.round(-Math.cos(angle) * recoil), y: Math.round(-Math.sin(angle) * recoil), twist: first.twist ?? unit.twist};
};

const streak = function (c: Pen, a: Hex, b: Hex, color: string, size: number) {
	c.beginPath();
	c.moveTo(a.x, a.y);
	c.lineTo(b.x, b.y);
	c.strokeStyle = color;
	c.lineWidth = size;
	c.stroke();
};

const glow = function (c: Pen, p: Hex, color: string, radius: number) {
	const gradient = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
	gradient.addColorStop(0, color);
	gradient.addColorStop(.36, color + '85');
	gradient.addColorStop(1, color + '00');
	c.fillStyle = gradient;
	c.fillRect(p.x - radius, p.y - radius, radius * 2, radius * 2);
};

const plume = function (c: Pen, p: Hex, age: number, size: number) {
	for (let i = 0; i < 6; i++) {
		const t = (age - i * 18) / 320;
		if (t < 0 || t >= 1) continue;
		const w = Math.round(size * (1 + t));
		c.globalAlpha = .75 * (1 - t);
		c.fillStyle = i % 2 ? '#393444' : '#d9cabb';
		c.fillRect(Math.round(p.x + (7 + Math.sin(i * 4) * 13) * t) - w / 2, Math.round(p.y - 21 * t) - w / 2, w, w);
	}
	c.globalAlpha = 1;
};

export const burst = function (c: Pen, p: Hex, age: number, size: number) {
	const t = age / 370;
	if (t < 0 || t >= 1) return;
	plume(c, p, age, size * .37);
	c.globalAlpha = 1 - t;
	glow(c, p, '#ff7028', size * 1.4);
	for (let i = 0; i < 14; i++) {
		const angle = i * 2.4;
		const r = (1 - (1 - t) ** 2) * size * (1 + i % 4 / 4);
		const dx = Math.cos(angle) * r, dy = Math.sin(angle) * r;
		streak(c, {x:p.x + dx * .6, y:p.y + dy * .6}, {x:p.x + dx, y:p.y + dy}, i % 2 ? '#fff7b8' : '#ff913d', 2);
	}
	const core = size * .35 * (1 - t);
	c.fillStyle = '#fff6bd';
	c.fillRect(p.x - core, p.y - core * .6, core * 2, core * 1.2);
	c.fillRect(p.x - core * .6, p.y - core, core * 1.2, core * 2);
	c.globalAlpha = 1;
};

// Rotate an extending sleeve about the actual port, then drive it back into
// its housing. The bore, muzzle flash and projectile share the same tip.
const barrel = function (c: Pen, port: Hex, target: Hex, age: number, weapon: Weapon, color: string) {
	const {rack, ammo, damage} = weapons[weapon];
	const angle = Math.atan2(target.y - port.y, target.x - port.x);
	const width = rack ? 4 : ammo ? 2 + damage / 9 : 2;
	const length = rack ? 3 : ammo ? 11 : 7;
	const close = rack ? ripple * rack : 150;
	const reach = length * clamp((age + 100) / 80) * (1 - clamp((age - close) / 100)) - kick(weapon, age);
	const tip = {x:port.x + reach * Math.cos(angle), y:port.y + reach * Math.sin(angle)};
	if (age < -100 || age >= close + 100) return tip;
	c.save();
	c.translate(port.x, port.y);
	c.rotate(angle);
	c.globalAlpha = clamp((age + 100) / 40) * (1 - clamp((age - close) / 100));
	c.fillStyle = '#101729';
	c.fillRect(-3, -width, reach + 4, width * 2);
	c.fillStyle = '#7a949f';
	c.fillRect(-2, 1 - width, reach + 1, width);
	c.fillStyle = '#35415a';
	c.fillRect(reach - 4, -width, 4, width * 2);
	c.fillStyle = color;
	c.fillRect(reach - 2, 1 - width, 2, width * 2 - 2);
	c.restore();
	const flash = age < 0 ? clamp(1 + age / 95) * .5 : 1 - clamp((age - (rack ? close : 0)) / 125);
	if (flash > 0) {
		glow(c, tip, color, (ammo ? 24 : 16) * flash);
		if (age >= 0) {
			c.save();
			c.translate(tip.x, tip.y);
			c.rotate(angle);
			c.scale(flash, flash);
			c.fillStyle = color;
			c.fillRect(0, -3, 13, 6);
			if (ammo && !rack) {
				c.fillRect(5, -7, 4, 14);
				c.fillRect(7, -11, 2, 22);
				c.fillRect(12, -1, 15, 2);
			}
			c.fillStyle = '#fffdeb';
			c.fillRect(0, -1.5, 16, 3);
			c.fillRect(4, -4, 6, 8);
			c.restore();
		}
	}
	return tip;
};

const beamColor: Partial<Record<Weapon, string>> = {spark:'#fba8ff', beam:'#55ffdd', lance:'#ffb445', ion:'#74aaff'};

const energy = function (c: Pen, from: Hex, to: Hex, age: number, flight: number, weapon: Weapon, color: string) {
	const strength = 1 - clamp((age - 100) / 125);
	if (strength <= 0) return;
	const t = clamp(age / flight);
	const end = {x:from.x + (to.x - from.x) * t, y:from.y + (to.y - from.y) * t};
	const width = (3 + weapons[weapon].damage * .44) * strength;
	glow(c, end, color, width * 2);
	streak(c, from, end, color + '44', width * 1.9);
	streak(c, from, end, color, width);
	streak(c, from, end, '#fffdeb', width * .42);
	if (weapon !== 'ion') return;
	let last = from;
	for (let i = 1; i <= 20; i++) {
		const angle = i * (17.7 * i + Math.floor(age / 30));
		const spread = i === 20 ? 0 : t * strength * 10;
		const next = {
			x:from.x + (end.x - from.x) * i / 20 + Math.cos(angle * 2) * spread,
			y:from.y + (end.y - from.y) * i / 20 + Math.sin(angle) * spread,
		};
		streak(c, last, next, '#a9c7ff', 1.4 * strength);
		last = next;
	}
};

const shell = function (c: Pen, from: Hex, to: Hex, age: number, flight: number, damage: number) {
	plume(c, from, age - 35, 5);
	if (age >= flight) return;
	const head = age / flight, tail = Math.max(0, head - .12);
	const at = function (t: number) { return {x:from.x + (to.x - from.x) * t, y:from.y + (to.y - from.y) * t}; };
	const p = at(head);
	glow(c, p, '#ff9b28', 14);
	streak(c, at(tail), p, '#ff762dcc', 3 + damage * .14);
	streak(c, at((head + tail) / 2), p, '#fff6ab', 2);
	c.fillStyle = '#fffacb';
	c.fillRect(p.x - 3, p.y - 3, 6, 6);
};

const rockets = function (c: Pen, from: Hex, to: Hex, age: number, flight: number, weapon: Weapon, damage: number) {
	const {rack, damage: perRocket} = weapons[weapon];
	for (let i = 0; i < rack; i++) {
		const t = (age - i * ripple) / flight;
		if (t < 0 || t > 1.8) continue;
		const hit = i < damage / perRocket;
		const spread = hit ? 11 : damage ? 36 : 16;
		const dx = (to.x - from.x) + Math.cos(i * 2.4) * spread;
		const dy = (to.y - from.y) + Math.sin(i * 2.4) * spread;
		const at = function (n: number) {
			const curve = Math.sin(n * Math.PI);
			return {
				x:from.x + n * dx + curve * Math.sin(i * 2.4) * 18,
				y:from.y + n * dy - curve * ((weapon === 'breach' ? 16 : 46) + i % 5 * 8),
			};
		};
		for (let j = 1; j < 10; j++) {
			const n = t - j * .023;
			if (n < 0 || n > 1) continue;
			const p = at(n);
			c.fillStyle = j < 3 ? '#ffd773' : '#f3e6cf52';
			c.fillRect(Math.round(p.x) - 2, Math.round(p.y) - j / 3, 4, 4);
		}
		if (t < 1) {
			const p = at(t), next = at(t + .01);
			c.save();
			c.translate(p.x, p.y);
			c.rotate(Math.atan2(next.y - p.y, next.x - p.x));
			c.fillStyle = '#ff792a';
			c.fillRect(-10, -1, 7, 2);
			c.fillStyle = '#fffbb4';
			c.fillRect(-8, -1, 5, 2);
			c.fillStyle = '#212033';
			c.fillRect(-4, -2, 6, 4);
			c.fillRect(1, -1, 3, 2);
			c.fillStyle = '#ece9de';
			c.fillRect(-2, -1, 4, 2);
			c.restore();
		} else if (hit) burst(c, at(1), (t - 1) * 510, 10);
		else plume(c, at(1), (t - 1) * flight, 4);
	}
};

export const drawOrdnance = function (c: Pen, f: FieldView, cues: readonly Cue[]) {
	// A playback group is one attacker and one target. Both could have
	// fallen or turned after firing, before this volley reaches the screen.
	const first = cues[0]?.event;
	if (!first) return;
	const units = f.previousUnits ?? f.battle.units;
	const src = units.find(u => u.id === first.source);
	const dest = units.find(u => u.id === first.target);
	if (!src || !dest) return;
	const a = eventPosition(f, src), b = eventPosition(f, dest);
	const pose = firingPose(f, src);
	const angle = Math.atan2(b.y - a.y, b.x - a.x);
	for (const {event, start, impact} of cues) {
		const {weapon, hit, damage} = event;
		const age = f.elapsed - start;
		if (!weapon || age < -100) continue;
		const index = event.mount ?? src.mounts.findIndex(m => m.weapon === weapon);
		const offset = muzzle(src.frame, index, src.facing, pose.twist, src.prone);
		const port = {x:a.x + pose.x + offset.x, y:a.y + pose.y + offset.y};
		const miss = hit ? 0 : 41;
		const side = index % 2 ? 1 : -1;
		const to = {
			x:b.x + (index % 3 - 1) * 6 + miss * (Math.cos(angle) - side * Math.sin(angle)),
			y:b.y - (dest.prone ? 2 : 10 + index % 3 * 5) + miss * (Math.sin(angle) + side * Math.cos(angle)),
		};
		const color = beamColor[weapon] ?? '#ffa436';
		const from = barrel(c, port, to, age, weapon, color);
		if (age < 0) continue;
		const flight = impact - start;
		const {ammo, rack} = weapons[weapon];
		if (rack) {
			rockets(c, from, to, age, flight, weapon, damage);
			continue;
		}
		if (ammo) shell(c, from, to, age, flight, weapons[weapon].damage);
		else energy(c, from, to, age, flight, weapon, color);
		if (hit) burst(c, to, age - flight, 12 + Math.min(18, damage));
		else plume(c, to, age - flight, 7);
	}
};
