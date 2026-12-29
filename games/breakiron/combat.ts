import { weapons } from './arsenal';
import { inRange, type Battle, type Unit } from './battle';
import { advanceGait } from './gait';
import type { Controls } from './input';
import { clamp, detour, distance, heading, lerp, obstruction, pushOut, wrap } from './spatial';
import { fire, muzzleReach, projectiles } from './weapons';

const activate = function (b: Battle, u: Unit, target: Unit | undefined) {
	if (u.cooldown > 0) return;
	const system = u.data.system;
	u.cooldown = system === 'Volley' ? 18 : 13;
	u.active = system === 'Aegis' ? 4 : system === 'Veil' ? 5 : 6;
	if (system === 'Quench') {
		u.overheated = false;
		u.heat = u.active = 0;
		u.fuel = u.data.jets;
	} else if (system === 'Volley') {
		for (const gun of u.data.guns) fire(b, u, gun, target, 1, true);
		u.active = 0;
		u.heat = Math.min(110, u.heat + 68);
		u.reload = .95;
	}
	b.emit('system', u.center, 0x6befff, 2);
};

const timers = function (b: Battle, u: Unit, dt: number) {
	u.hit = Math.max(0, u.hit - dt * 5);
	u.kick = Math.max(0, u.kick - dt * 5);
	u.reload = Math.max(0, u.reload - dt);
	u.cooldown = Math.max(0, u.cooldown - dt);
	u.active = Math.max(0, u.active - dt);
	u.invulnerable -= dt;
	u.power -= dt;
	u.cooling -= dt;
	if (u.heat >= 100 && !u.overheated) {
		u.overheated = true;
		u.charge = 0;
		if (!u.enemy) b.emit('heat', u.center, 0xff6b21);
	}
	if (u.cooling <= 0 || u.overheated) u.heat = Math.max(0, u.heat - (u.overheated ? 31 : 23) * dt);
	if (u.overheated && u.heat <= 32) u.overheated = false;
};

const motion = function (b: Battle, u: Unit, dx: number, dz: number, boost: boolean, dt: number) {
	const speed = u.data.speed * (u.enemy ? .73 : 1);
	const accel = (u.suit ? 12 : 8) * dt;
	u.vx = lerp(u.vx, dx * speed, accel);
	u.vz = lerp(u.vz, dz * speed, accel);
	if (boost && u.fuel > .01 && u.y < 14) {
		if (!u.jet && u.y <= .1) {
			b.emit('jump', u.center, 0x38eeff);
			u.vy = 9;
		}
		u.jet = true;
		u.fuel = Math.max(0, u.fuel - dt);
		u.vy = Math.min(12, u.vy + 40 * dt);
	} else {
		u.jet = false;
		if (!boost && u.y === 0) u.fuel = Math.min(u.data.jets, u.fuel + .63 * dt);
		u.vy -= 29 * dt;
	}
	u.y += u.vy * dt;
	if (u.y <= 0) {
		if (u.vy < -7) b.emit('step', u, 0xe6b981, 2);
		u.y = u.vy = 0;
	}
	u.x += u.vx * dt;
	u.z += u.vz * dt;
	pushOut(u, u.radius, b.blocks);
	const movement = Math.hypot(u.vx, u.vz);
	const turn = wrap(Math.atan2(u.vx, -u.vz) - u.yaw);
	// Hold the chosen leading leg near a pure strafe instead of reversing
	// the hips every time the stick crosses the horizontal axis.
	const reverse = Math.abs(Math.abs(turn) - Math.PI / 2) < .13
		? Math.cos(u.hip - u.yaw - turn) < 0 : Math.abs(turn) > Math.PI / 2;
	const desired = movement > 1 ? u.yaw + clamp(wrap(turn + (reverse ? Math.PI : 0)), -1.32, 1.32) : u.yaw;
	const { maxTurn } = u.gait.gear;
	u.hip += clamp(wrap(desired - u.hip) * 9, -maxTurn, maxTurn) * dt;
};

const pilot = function (b: Battle, i: Controls, dt: number, sensitivity: number, invert: boolean) {
	const p = b.player;
	timers(b, p, dt);
	const limit = p.gait.gear.traverse * dt;
	if (i.turn && !p.turnRemaining) {
		p.turnRemaining = Math.PI;
		p.pitch = 0;
	}
	const turning = p.turnRemaining > 0;
	const manual = turning ? Math.min(limit, p.turnRemaining) : clamp(i.aimX * dt * 3.35 * sensitivity, -limit, limit);
	p.yaw += manual;
	if (turning) p.turnRemaining -= manual;
	p.pitch = clamp(p.pitch + i.aimY * dt * 1.9 * sensitivity * (invert ? -1 : 1), -.84, .78);
	if (i.cycle) {
		b.blocked = 0;
		p.slot = (p.slot + i.cycle + 3) % 3;
		p.charge = 0;
		b.emit('swap', p.center, 0xffffff);
	}
	b.aim(i.focus);
	const t = b.target;
	if (!turning && t && i.focus && t.effect !== 'Foil' && Math.abs(i.aimX) < .5 && Math.abs(i.aimY) < .5) {
		p.yaw += clamp(wrap(heading(p, t) - p.yaw), -limit - manual, limit - manual);
		p.pitch = lerp(p.pitch, Math.atan2(t.center.y - p.center.y, distance(p, t)), 13 * dt);
	}
	const dx = Math.cos(p.yaw) * i.moveX + Math.sin(p.yaw) * i.moveY;
	const dz = Math.sin(p.yaw) * i.moveX - Math.cos(p.yaw) * i.moveY;
	motion(b, p, dx, dz, i.boost, dt);
	const seat = p.suit ? b.seatTarget() : undefined;
	if (seat !== b.seat) {
		if (b.board > 0 && b.seat) {
			b.linkError = distance(p, b.seat) > 15 ? 'Link lost • outside 15 m' :
				Math.abs(p.y - b.seat.y) >= 9 ? 'Link lost • too high' : 'Link lost • path blocked';
			b.linkUntil = b.time + 1.35;
			b.release = true;
		}
		b.board = 0;
	}
	b.seat = seat;
	if (!i.board) b.release = false;
	if (i.board && !b.release && (!p.suit || seat)) {
		b.board += dt / (seat?.enemy ? .85 : .52);
		if (b.board >= 1) {
			if (seat) b.boardSeat(seat);
			else b.eject();
			return;
		}
	} else b.board = 0;
	const lock = inRange(b) ? t : undefined;
	if (i.system && !(p.overheated && p.data.system === 'Volley')) activate(b, p, lock);
	if (p.overheated || p.reload > 0 || b.board > 0) return;
	const w = weapons[p.gun];
	if (w.charge && i.fire) p.charge = Math.min(1, p.charge + dt / w.charge);
	else if (i.fire || p.charge > 0) {
		fire(b, p, p.gun, lock, w.charge ? .32 + p.charge * .68 : 1);
		p.charge = 0;
	}
};

const bot = function (b: Battle, u: Unit, dt: number) {
	timers(b, u, dt);
	const p = b.player;
	const d = distance(u, p);
	const angle = heading(u, p);
	const limit = u.gait.gear.traverse * .72 * dt;
	u.yaw += clamp(wrap(angle - u.yaw), -limit, limit);
	// A pilot jumping overhead can be ahead of the torso but behind the muzzle.
	const offset = wrap(angle - u.yaw);
	const aligned = Math.abs(offset) <= .24 && d * Math.cos(offset) > u.size * muzzleReach;
	u.pitch = Math.atan2(p.center.y - u.center.y, d);
	const wall = obstruction(u.center, p.center, b.blocks).block;
	u.think -= dt;
	if (u.think <= 0) {
		if (!u.charge) {
			const choices = u.data.guns.map(function (name, slot) {
				const gun = weapons[name];
				const near = gun.range >= d * .95;
				const usable = name !== 'mine' && name !== 'bomb' && near;
				const score = (usable ? 3 : Math.min(1, gun.range / d)) + (slot === 0 ? .2 : 0)
					+ (wall && name === 'mortar' && near ? 3 : 0) + b.random() * .65;
				return { score, slot };
			});
			u.slot = choices.sort((a, c) => c.score - a.score)[0]?.slot ?? 0;
		}
		u.think = 1.1 + b.random() * .9;
		if (u.steer && distance(u, u.steer) < 3) u.steer = undefined;
		if (!u.steer || !wall) u.steer = detour(u, p, b.blocks, u.radius);
		const trigger = u.data.system === 'Volley' ? aligned && b.time > 5 && d < 75 :
			u.data.system === 'Quench' ? u.heat > 65 : u.hp < u.data.hp * .8;
		if (trigger && b.setup.level > 0 && !wall && !u.overheated && p.effect !== 'Veil') activate(b, u, p);
	}
	const w = weapons[u.gun];
	const ideal = clamp(w.range * .41, 12, 45);
	const close = u.steer || wall || d > ideal + 6;
	const toward = u.steer ? heading(u, u.steer) : angle;
	const drift = Math.sin(b.time * .97 + u.id * 1.21);
	const forward = close ? 1 : d < ideal - 10 ? -.45 : 0;
	const lateral = close ? 0 : drift * (.45 + b.setup.level * .21);
	const jumping = !!wall && u.fuel > .3 && u.y <= 10 && u.vy >= 0 && b.time > 3;
	motion(b, u, Math.sin(toward) * forward + Math.cos(toward) * lateral,
		-Math.cos(toward) * forward + Math.sin(toward) * lateral, jumping, dt);
	if (u.reload || u.overheated || p.effect === 'Veil' || !aligned ||
		(wall?.kind === 'rock' && u.gun !== 'mortar') || d > w.range || (b.seat === u && b.board > 0)) {
		u.charge = 0;
		return;
	}
	if (w.charge && u.charge < 1) { u.charge += dt / w.charge; return; }
	fire(b, u, u.gun, p);
	u.charge = 0;
};

export const step = function (b: Battle, i: Controls, dt: number, sensitivity = 1, invert = false) {
	if (b.outcome) { b.finish += dt; return; }
	b.time += dt;
	b.blocked = Math.max(0, b.blocked - dt);
	b.marker = Math.max(0, b.marker - dt);
	b.hurt = Math.max(0, b.hurt - dt);
	pilot(b, i, dt, sensitivity, invert);
	for (const u of b.vacant) {
		timers(b, u, dt);
		motion(b, u, 0, 0, false, dt);
	}
	if (b.suitReserve) timers(b, b.suitReserve, dt);
	for (const u of b.enemies) if (u.hp > 0) bot(b, u, dt);
	const units = [b.player, ...b.enemies, ...b.vacant];
	for (const [index, a] of units.entries()) {
		for (const c of units.slice(index + 1)) {
			if (Math.abs(a.y - c.y) > 5) continue;
			const d = distance(a, c);
			const overlap = a.radius + c.radius - d;
			if (overlap <= 0) continue;
			const angle = heading(a, c);
			for (const u of [a, c]) {
				const diff = u === a ? -overlap / 2 : overlap / 2;
				u.x += Math.sin(angle) * diff;
				u.z -= Math.cos(angle) * diff;
				pushOut(u, u.radius, b.blocks);
			}
		}
	}
	// Step after collision resolution. Pushing into a wall cannot drive
	// the walk cycle, and a body displaced by another mech must replant.
	for (const u of units) {
		const hit = advanceGait(u.gait, u, dt);
		if (hit && u.hp > 0) b.emit('step', { ...hit, y: 0 }, 0xc69365, u.size * u.gait.impact);
	}
	projectiles(b, dt);
	b.enemies = b.enemies.filter(u => u.hp > 0);
	b.vacant = b.vacant.filter(u => u.hp > 0);
	if (b.outcome) return;
	if (b.setup.mode === 2) {
		if (Math.hypot(b.player.x, b.player.z) < 18) b.held += dt;
		if (b.held >= 40) b.outcome = 'won';
		else if (b.time >= b.next && b.enemies.length < 4) b.spawn();
	} else if (!b.enemies.length) {
		if (b.setup.mode === 1 || b.wave >= 3) b.outcome = 'won';
		else if (!b.intermission) {
			b.intermission = true;
			b.next = b.time + 4;
			if (!b.player.suit && b.until <= b.time && b.zones.some(z => z.type === 'repair')) b.notice('Sector clear • collect green salvage', 2.8);
		} else if (b.time >= b.next) {
			b.intermission = false;
			b.spawn();
		}
	}
};
