import { seeking, weapons, type Gun } from './arsenal';
import { type Battle, type Shot, type Unit } from './battle';
import { between, clamp, distance, heading, lerp, obstruction, type Point } from './spatial';

// Trace records the closest approach, often inside the chassis. Back the
// visible strike up to the near face without moving the hit or sound source.
const contactPoint = function (u: Unit, shot: Shot) {
	const v = shot.velocity;
	const speed2 = v.x * v.x + v.z * v.z;
	const dot = (shot.x - u.x) * v.x + (shot.z - u.z) * v.z;
	const depth = (u.radius + .34) ** 2 - distance(u, shot) ** 2;
	const t = speed2 > .001 ? (dot + Math.sqrt(Math.max(0, dot*dot + speed2*depth))) / speed2 : 0;
	return { x: shot.x - v.x*t, y: clamp(shot.y - v.y*t, u.y + .12, u.y + 6.1*u.size), z: shot.z - v.z*t };
};

const damage = function (b: Battle, victim: Unit, amount: number, gun: Gun, attacker?: Unit, contact?: Point) {
	if (victim.hp <= 0 || victim.invulnerable > 0) return;
	const family = weapons[gun].family;
	const effect = victim.effect;
	if (victim.enemy && (effect === 'Mirror' && family === 'Energy' || effect === 'Plating' && family === 'Kinetic')) {
		if (attacker === b.player && gun === b.player.gun) b.blocked = .95;
		b.emit('spark', victim.center, 0x4bdeff, 2, contact);
	}
	if (effect === 'Mirror' && family === 'Energy' && attacker) {
		if (attacker.effect !== 'Mirror') damage(b, attacker, amount * .75, gun);
		b.emit('spark', victim.center, 0x44f5ff, 1, contact);
		return;
	}
	if (effect === 'Aegis') amount *= .25;
	if (effect === 'Plating') amount *= family === 'Kinetic' ? 0 : .5;
	if (amount <= 0) return;
	if (gun === 'flux') victim.heat += 9;
	if (gun === 'gravity' && attacker) {
		const angle = heading(victim, attacker);
		victim.vx += Math.sin(angle) * 28;
		victim.vz -= Math.cos(angle) * 28;
	}
	victim.hp = Math.max(0, victim.hp - amount);
	victim.hit = 1;
	if (victim === b.player) {
		b.hurt = .55;
		b.threat = attacker ? heading(victim, attacker) : victim.yaw;
	} else if (victim.enemy) b.marker = .18;
	b.emit('hit', victim.center, weapons[gun].color, Math.min(2, .4 + amount / 24), contact);
	if (victim.hp > 0) return;
	b.emit('boom', victim.center, 0xff8122, victim.suit ? 2 : 5);
	if (victim.enemy) {
		b.kills++;
		b.zones.push({ type: 'repair', x: victim.x, y: 0, z: victim.z, hostile: false, life: 32, power: 0 });
	} else if (victim === b.player) {
		if (victim.suit) b.outcome = 'lost';
		else b.eject();
	}
};

const blast = function (b: Battle, at: Point, gun: Gun, power: number, hostile: boolean | null, source?: Unit, direct?: Unit) {
	const w = weapons[gun];
	// The continuous flame already has a burner cue. Only the damage spreads.
	if (gun !== 'torch') b.emit('boom', at, w.color, w.radius * .44);
	for (const u of [b.player, ...b.enemies, ...b.vacant]) {
		if (u === direct || hostile === u.enemy) continue;
		const d = Math.hypot(distance(u, at), u.center.y - at.y) - u.radius;
		if (d < w.radius) damage(b, u, power * clamp(1 - d / w.radius, .18, 1), gun, source);
	}
};

export const muzzleReach = 1.9;

export const fire = function (b: Battle, u: Unit, gun: Gun, target: Unit | undefined, factor = 1, salvo = false) {
	const w = weapons[gun];
	if (target && distance(u, target) > w.range) target = undefined;
	const enemy = u.enemy;
	if (gun === 'bomb' && u.y < 1.4) {
		if (!enemy) b.notice('Fire Deadfall while airborne', .8);
		return;
	}
	const size = u.size;
	const power = w.damage * factor * (u.power > 0 ? 1.4 : 1) *
		(enemy ? [.43, .71, .98][b.setup.level] ?? .71 : 1);
	const height = size * (w.family === 'Ordnance' ? 5 : 3.7);
	const muzzle = { x: u.x + Math.cos(u.yaw) * size * 1.45 + Math.sin(u.yaw) * size * muzzleReach, y: u.y + height, z: u.z + Math.sin(u.yaw) * size * 1.45 - Math.cos(u.yaw) * size * muzzleReach };
	if (obstruction(u.center, muzzle, b.blocks).block) Object.assign(muzzle, u.center);
	const range = target ? distance(u, target) : gun === 'mortar' ? clamp(70 + u.pitch * 110, 12, 155) : w.range;
	const lead = target && w.speed && gun !== 'mortar' ? Math.min(.5, range / w.speed) * (enemy ? .35 : .85) : 0;
	const aim = target ? { x: target.x + target.vx * lead, y: target.center.y, z: target.z + target.vz * lead } :
		{ x: u.x + Math.sin(u.yaw) * range, y: gun === 'mortar' ? 0 : u.center.y + Math.tan(u.pitch) * range, z: u.z - Math.cos(u.yaw) * range };
	const angle = heading(muzzle, aim);
	const pitch = Math.atan2(aim.y - muzzle.y, distance(muzzle, aim));
	const spread = (gun === 'rotary' ? .06 : gun === 'torch' || gun === 'flux' ? .085 : 0) +
		(enemy ? ([.11, .072, .046][b.setup.level] ?? .072) + (b.player.effect === 'Foil' ? .32 : 0) : 0);
	if (u.effect === 'Veil') u.active = 0;
	u.kick = 1;
	if (!salvo) {
		u.reload = w.delay * (enemy ? 1.25 : 1);
		u.heat += w.heat * factor;
		u.cooling = .26;
	}
	if (gun === 'mine') {
		b.zones.push({ type: 'mine', x: u.x, z: u.z, y: 0, life: 24, hostile: enemy, power });
		b.emit('launch', u.center, w.color);
		return;
	}
	const rounds: Shot[] = [];
	for (let i = 0; i < w.salvo; i++) {
		const offset = i - (w.salvo - 1) / 2;
		const a = angle + (b.random() * 2 - 1) * spread + offset * (gun === 'gravity' ? .012 : .102);
		const v = pitch + (b.random() * 2 - 1) * spread * .45 + (gun === 'hunter' ? .28 : 0);
		const speed = gun === 'beam' ? w.range : w.speed;
		const velocity = { x: Math.sin(a) * speed * Math.cos(v), y: Math.sin(v) * speed, z: -Math.cos(a) * speed * Math.cos(v) };
		const arcTime = Math.max(.62, distance(muzzle, aim) / w.speed);
		if (gun === 'mortar') {
			velocity.x = (aim.x - muzzle.x) / arcTime + (b.random() - .5) * spread * 85;
			velocity.z = (aim.z - muzzle.z) / arcTime;
			velocity.y = (aim.y - muzzle.y) / arcTime + 24 * arcTime;
		}
		const shot: Shot = { ...muzzle, origin: muzzle, tube: i, gun, source: u, hostile: enemy, velocity, power,
			target: seeking(gun) ? target : undefined,
			life: gun === 'bomb' ? 3 : gun === 'mortar' ? arcTime + .06 : w.range / speed };
		rounds.push(shot);
		if (gun === 'beam') trace(b, shot, 1);
		else b.shots.push(shot);
	}
	// One audio cue per trigger. The renderer flashes every occupied tube.
	const end = gun === 'beam' ? rounds[0] : undefined;
	b.events.push({ kind: 'launch', at: muzzle, color: w.color, size: !end && w.damage > 25 ? 1.6 : 1,
		gun, rounds, ...(end && { end }) });
};

const trace = function (b: Battle, s: Shot, dt: number) {
	const w = weapons[s.gun], v = s.velocity;
	const end = { x: s.x + v.x * dt, y: s.y + v.y * dt, z: s.z + v.z * dt };
	const wall = obstruction(s, end, b.blocks);
	let t = end.y <= 0 ? Math.min(wall.t, s.y / (s.y - end.y || 1)) : wall.t;
	let direct: Unit | undefined;
	for (const u of s.hostile ? [b.player] : b.enemies) {
		if (u.hp <= 0) continue;
		const x = end.x - s.x, z = end.z - s.z;
		const h = clamp(((u.x - s.x) * x + (u.z - s.z) * z) / (x * x + z * z || 1), 0, t);
		const d = Math.hypot(s.x + h * x - u.x, s.z + h * z - u.z);
		const y = lerp(s.y, end.y, h);
		if (u.effect === 'Screen' && w.family === 'Ordnance' && d < 9 && y < u.y + 10) {
			if (s.source === b.player && s.gun === b.player.gun) b.blocked = .95;
			b.emit('spark', between(s, end, h), 0x58deff, 2);
			return false;
		}
		if (d <= u.radius + .34 && y > u.y - .1 && y < u.y + 6.1 * u.size) { t = h; direct = u; }
	}
	Object.assign(s, between(s, end, t));
	if (direct) damage(b, direct, s.power, s.gun, s.source, contactPoint(direct,s));
	else if (wall.block && wall.t === t) {
		const c = wall.block;
		c.hp -= s.power;
		if (c.hp <= 0) {
			const center = { x: c.x, z: c.z, y: 3 };
			b.emit('boom', center, 0xffb544, 6);
			if (c.kind === 'fuel') blast(b, center, 'bomb', 118, null);
		}
	} else if (end.y > 0 && s.life > 0) return true;
	if (w.radius >= 3) blast(b, s, s.gun, s.power, s.hostile, s.source, direct);
	else if (!direct && t < 1) b.emit('spark', s, w.color);
	if (s.gun === 'slag') b.zones.push({ type: 'slag', x: s.x, z: s.z, y: 0, life: 4, hostile: s.hostile, power: 16 });
	return false;
};

export const projectiles = function (b: Battle, dt: number) {
	b.shots = b.shots.filter(function (s) {
		const v = s.velocity, gun = s.gun;
		if (gun === 'mortar' || gun === 'bomb') v.y -= dt * 48;
		if (s.target && (s.target.hp <= 0 || s.target.enemy === s.hostile || s.target.effect === 'Foil' || s.target.effect === 'Veil')) s.target = undefined;
		const wire = gun === 'wire' && (s.source === b.player || s.hostile && s.source.enemy);
		if (s.target || wire) {
			const aim = s.target?.center ?? { x: s.source.x + Math.sin(s.source.yaw) * 160,
				z: s.source.z - Math.cos(s.source.yaw) * 160, y: s.source.center.y + Math.tan(s.source.pitch) * 160 };
			const factor = weapons[gun].speed / Math.max(.01, Math.hypot(distance(s, aim), aim.y - s.y));
			const turn = Math.min(1, dt * (gun === 'hunter' ? 5 : gun === 'ion' ? 2.8 : 7));
			v.x = lerp(v.x, (aim.x - s.x) * factor, turn);
			v.z = lerp(v.z, (aim.z - s.z) * factor, turn);
			v.y = lerp(v.y, (aim.y - s.y) * factor, turn);
		}
		s.life -= dt;
		return trace(b, s, dt);
	});
	b.zones = b.zones.filter(function (z) {
		z.life -= dt;
		if (z.type === 'repair') {
			const p = b.player;
			if (distance(z, p) < 6 && p.y < 4 && !p.suit) {
				p.hp = Math.min(p.data.hp, p.hp + 72);
				p.power = 7;
				b.notice('Salvage • armor repaired + 7s overdrive');
				b.emit('repair', p.center, 0x5bffbf, 2);
				return false;
			}
		} else for (const u of z.hostile ? [b.player] : b.enemies) {
			if (distance(z, u) > 8 || u.y > 4) continue;
			if (z.type === 'mine') { blast(b, z, 'mine', z.power, z.hostile); return false; }
			damage(b, u, z.power * dt, 'slag');
		}
		return z.life > 0;
	});
};
