import type { Battle, Body, Enemy, Foe, Point } from './rules';
import { bearing, body, clamp, distance, effect, hurt, navigate, signal, wrap } from './towing';

interface Hull {
	hp: number;
	radius: number;
	speed: number;
	standoff: number;
	delay: number;
	name?: string;
}

const hulls: Record<Enemy, Hull> = {
	skiff: { hp: 27, radius: 1.2, speed: 4.2, standoff: 8, delay: 2.8 },
	gunner: { hp: 63, radius: 1.55, speed: 3.2, standoff: 13, delay: 2.4 },
	ram: { hp: 100, radius: 1.75, speed: 5.3, standoff: 10, delay: 2.6 },
	mortar: { hp: 74, radius: 1.65, speed: 2.8, standoff: 21, delay: 3.4 },
	tower: { hp: 158, radius: 1.95, speed: 0, standoff: 0, delay: 2.9 },
	dredger: { hp: 1390, radius: 3.8, speed: 3.5, standoff: 9, delay: 1.8, name: 'The Sawtooth' },
	carrier: { hp: 2240, radius: 4, speed: 4.5, standoff: 14, delay: 1.45, name: 'Red Kite' },
	citadel: { hp: 3160, radius: 4.7, speed: 2.8, standoff: 11, delay: 1.2, name: 'The Crown' },
};

const rankMultiplier = function (b: Battle) {
	return b.loadout.difficulty === 'admiral' ? 1.2 : b.loadout.difficulty === 'deckhand' ? 0.8 : 1;
};

export const spawn = function (b: Battle, kind: Enemy, x: number, y: number) {
	const hull = hulls[kind];
	const waters = b.chart.waters;
	const level = waters ? 0.95 + waters.region * 0.12
		: b.mission === 12 ? Math.min(2.5, 1 + (b.wave - 1) * 0.045)
		: hull.name ? 1.18 : 1 + Math.floor(b.mission / 4) * 0.18;
	const hp = Math.round(hull.hp * level * (1 + (rankMultiplier(b) - 1) * 0.5));
	const id = ++b.nextId;
	const angle = bearing({ x, y }, b.ship);
	const foe: Foe = {
		...body(x, y, hull.radius, hp, angle),
		id, kind, aim: angle, tell: 0, boss: !!hull.name, phase: 1, attack: 0,
		cooldown: (b.mission === 0 && b.wave === 1 ? 4 : 0.7) + (id * 0.37) % 1.6, rush: 0,
	};
	if (hull.name) b.bossName = waters?.flagship ?? hull.name;
	// Keep reinforcements out of the player's hull, even after an unexpected flank.
	if (distance(foe, b.ship) < hull.radius + 6) {
		const side = bearing(b.ship, foe);
		foe.x = b.ship.x + Math.cos(side) * (hull.radius + 6);
		foe.y = b.ship.y + Math.sin(side) * (hull.radius + 6);
		if (Math.hypot(foe.x, foe.y) > b.radius - hull.radius) {
			foe.x = -x;
			foe.y = -y;
		}
	}
	navigate(b, foe, 0);
	b.foes.push(foe);
};

const volley = function (b: Battle, foe: Foe, count: number, gap: number, torpedo = false) {
	const radius = torpedo ? 0.47 : 0.33;
	const speed = (torpedo ? 9 : 13) * rankMultiplier(b);
	for (let i = 0; i < count; i++) {
		const direction = foe.aim + gap * (i - (count - 1) / 2);
		const x = Math.cos(direction);
		const y = Math.sin(direction);
		b.shots.push({
			kind: torpedo ? 'torpedo' : 'shell',
			x: foe.x + x * foe.radius, y: foe.y + y * foe.radius, vx: x * speed, vy: y * speed, radius,
		});
	}
	effect(b, 'gun', foe, foe.boss ? 1.5 : 0.7);
};

const barrage = function (b: Battle, target: Point, count: number, angle: number) {
	for (let i = 0; i < count; i++) {
		const offset = 5.5 * (i - (count - 1) / 2);
		b.warnings.push({
			x: target.x + Math.cos(angle) * offset,
			y: target.y + Math.sin(angle) * offset,
			progress: 0, radius: 3.8,
		});
	}
	effect(b, 'alarm', target);
};

const fire = function (b: Battle, foe: Foe, target: Body) {
	const { phase, attack, kind } = foe;
	switch (kind) {
		case 'ram':
			foe.rush = 0.85;
			effect(b, 'boost', foe);
			break;
		case 'dredger':
			if (attack % 2 === 0) {
				foe.rush = 1.05;
				effect(b, 'boost', foe);
			} else {
				volley(b, foe, 3 + 2 * phase, 0.27);
			}
			break;
		case 'mortar': barrage(b, target, 1, 0); break;
		case 'carrier':
			if (attack % 3 === 2) barrage(b, target, phase * 2 - 1, foe.aim + Math.PI / 2);
			else volley(b, foe, 3 + 2 * phase, 0.24, attack % 3 === 0);
			if (attack % 3 === 0 && b.foes.length < 7) spawn(b, 'skiff', foe.x + 4, foe.y + 1);
			break;
		case 'citadel':
			if (attack % 4 === 3) barrage(b, target, phase * 2 + 1, foe.aim + Math.PI / 2);
			else if (attack % 4 === 1) volley(b, foe, 5 + 2 * phase, 0.26, true);
			else {
				const count = 10 + phase * 4;
				volley(b, foe, count, 2 * Math.PI / count);
			}
			break;
		case 'tower': volley(b, foe, 5, 0.24); break;
		case 'gunner': volley(b, foe, 3, 0.19); break;
		case 'skiff': volley(b, foe, 1, 0); break;
	}
	foe.attack++;
	foe.cooldown = hulls[kind].delay / (rankMultiplier(b) * (1 + 0.15 * (phase - 1)));
};

const weapons = function (b: Battle, foe: Foe, target: Body, dt: number) {
	const range = distance(foe, target);
	const kind = foe.kind;
	const reach = kind === 'ram' ? 15 : kind === 'skiff' ? 17 : kind === 'gunner' ? 23 : 34;
	if (foe.tell > 0) {
		const warning = kind === 'ram' || kind === 'dredger' ? 0.95 : 0.64;
		foe.tell = Math.max(0, foe.tell - dt / warning);
		if (foe.tell === 0) fire(b, foe, target);
		return;
	}
	foe.aim = bearing(foe, target);
	foe.cooldown -= dt;
	if (foe.cooldown <= 0 && range < reach) foe.tell = 1;
};

const advance = function (b: Battle, foe: Foe, target: Body, dt: number) {
	const hull = hulls[foe.kind];
	if (foe.rush > 0) {
		const speed = foe.boss ? 21 : 23;
		foe.vx = speed * Math.cos(foe.aim);
		foe.vy = speed * Math.sin(foe.aim);
		const left = Math.max(0, foe.rush - dt);
		if (foe.boss && foe.phase > 1 && Math.floor(foe.rush * 3) !== Math.floor(left * 3)) {
			b.shots.push({ x: foe.x, y: foe.y, radius: 0.68, vx: 0, vy: 0, kind: 'mine' });
		}
		foe.rush = left;
	} else {
		const side = foe.id % 2 ? -1 : 1;
		const range = distance(foe, target);
		const forward = clamp((range - hull.standoff) / 4);
		const facing = bearing(foe, target);
		const drift = foe.kind === 'ram' ? 0 : 0.65 * side;
		let x = Math.cos(facing) * forward - Math.sin(facing) * drift;
		let y = Math.sin(facing) * forward + Math.cos(facing) * drift;
		for (const island of b.islands) {
			const space = distance(island, foe) - island.radius - foe.radius;
			if (space > 2.5) continue;
			const angle = bearing(foe, island);
			if (Math.cos(angle) * x + Math.sin(angle) * y <= 0) continue;
			const sign = wrap(facing - angle) > 0 ? 1 : -1;
			x -= Math.sin(angle) * sign;
			y += Math.cos(angle) * sign;
		}
		const speed = hull.speed * (foe.tell > 0 ? 0.16 : 1) / Math.max(1, Math.hypot(x, y));
		const ease = 1 - Math.exp(-dt * 6);
		foe.vx += (x * speed - foe.vx) * ease;
		foe.vy += (y * speed - foe.vy) * ease;
	}
	const face = foe.tell > 0 || foe.rush > 0 || !hull.speed ? foe.aim : Math.atan2(foe.vy, foe.vx);
	foe.angle += clamp(wrap(face - foe.angle), dt * (foe.boss ? 2.5 : 5));
	navigate(b, foe, dt);
};

const contact = function (b: Battle, foe: Foe, target: Body) {
	if (foe.kind === 'tower') return;
	const overlap = foe.radius + target.radius - distance(foe, target);
	if (overlap <= 0 || (target === b.ship && b.dashing)) return;
	hurt(b, target, foe.rush > 0 ? 28 : 10);
	const side = bearing(target, foe);
	foe.x += Math.cos(side) * overlap;
	foe.y += Math.sin(side) * overlap;
	if (foe.rush > 0) {
		foe.rush = 0;
		foe.vx = 0;
		foe.vy = 0;
	}
};

const escalate = function (b: Battle, foe: Foe) {
	if (!foe.boss || foe.phase === 3 || foe.hp / foe.maxHp > 1 - foe.phase / 3) return;
	foe.phase++;
	signal(b, b.bossName + '  ·  Phase ' + foe.phase);
	effect(b, 'wave', foe);
	const wing: Enemy = foe.kind === 'dredger' ? 'skiff' : foe.kind === 'carrier' ? 'gunner' : 'ram';
	for (const side of [-1, 1]) spawn(b, wing, side * 23, side * (foe.phase === 2 ? 4 : -5));
	if (foe.phase === 3) barrage(b, b.ship, 3, foe.aim);
};

export const attack = function (b: Battle, dt: number) {
	// The escorts a flagship launches join on the next step.
	b.foes.forEach(function (foe, i) {
		const target = b.convoy && (foe.id % 3 === 0 || distance(foe, b.convoy) < distance(foe, b.ship))
			? b.convoy : b.ship;
		escalate(b, foe);
		if (foe.rush <= 0) weapons(b, foe, target, dt);
		advance(b, foe, target, dt);
		contact(b, foe, b.ship);
		if (b.convoy) contact(b, foe, b.convoy);
		// Resolve pairs once. Towers are anchored, pushing the other hull clear.
		for (let j = 0; j < i; j++) {
			const other = b.foes[j];
			if (!other) continue;
			const overlap = foe.radius + other.radius - distance(foe, other);
			if (overlap <= 0) continue;
			const bearingOut = bearing(other, foe);
			const a = foe.kind === 'tower' ? 0 : other.kind === 'tower' ? 1 : 0.5;
			const x = Math.cos(bearingOut) * overlap;
			const y = Math.sin(bearingOut) * overlap;
			foe.x += x * a;
			foe.y += y * a;
			other.x -= x * (1 - a);
			other.y -= y * (1 - a);
		}
	});
};
