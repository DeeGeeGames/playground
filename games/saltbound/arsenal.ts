import { Vector3 } from 'three';
import { aimPoint, along, angle, bearing, distance, forward, sectionAt, trace, visible } from './field';
import type { Frame, Input, Position, Sim, Unit, Weapon } from './types';

export const frames = {
	light: { speed: 28, hp: 290, turn: 1.63, cool: 14 },
	medium: { speed: 21, hp: 410, turn: 1.28, cool: 13 },
	heavy: { speed: 16, hp: 560, turn: 1.02, cool: 12 },
} satisfies Record<Frame, { speed: number; hp: number; turn: number; cool: number }>;

// Damage per trigger cycle. Shotgun damage is split between pellets, missiles between tubes.
export const weapons = {
	rotary: { damage: 4.2, cooldown: .10, heat: 1.55, ammo: 430, range: 335 },
	railgun: { damage: 88, cooldown: 2.35, heat: 27, ammo: 24, range: 750 },
	laser: { damage: 17, cooldown: .46, heat: 9, ammo: Infinity, range: 440 },
	shotgun: { damage: 76, cooldown: 1.22, heat: 15, ammo: 45, range: 150 },
	plasma: { damage: 59, cooldown: 1.3, heat: 23, ammo: 36, range: 350 },
	missiles: { damage: 63, cooldown: 4, heat: 12, ammo: 12, range: 485 },
} satisfies Record<Weapon, { damage: number; cooldown: number; heat: number; ammo: number; range: number }>;

export const random = function (sim: Sim) {
	sim.seed = (Math.imul(sim.seed, 1664525) + 1013904223) >>> 0;
	return sim.seed / 4294967296;
};

const call = function (sim: Sim, text: string) {
	if (sim.elapsed < 5 || sim.time - sim.lastCall < 3.2) return;
	sim.lastCall = sim.time;
	sim.events.push({ kind: 'radio', text });
};

const damage = function (sim: Sim, source: Unit, unit: Unit, at: Position, amount: number) {
	if (unit.hp <= 0 || (unit.kind === 'tower' && sim.tower !== unit)) return;
	const section = sectionAt(unit, at);
	const flank = Math.cos(bearing(unit, source) - unit.yaw) < -.45 && unit.kind !== 'tower';
	const scale = source.team === 'hostile' ? sim.loadout.difficulty : source === sim.player ? 1 + sim.loadout.power * .1 : 1;
	const penetration = section !== 'core' && unit[section] === 0;
	const dealt = Math.min(unit.hp, amount * scale * (flank ? 1.35 : 1) * (penetration ? 1.5 : 1));
	let broken = false;
	if (section !== 'core' && unit[section] > 0) {
		unit[section] = Math.max(0, unit[section] - dealt / (unit.maxHp * (section === 'legs' ? .29 : .21)));
		broken = unit[section] === 0;
	}
	unit.flash = 1;
	unit.hp -= dealt;
	if (source === sim.player) sim.damage += dealt;
	sim.events.push({ kind: 'hit', unit, source, damage: dealt, at, section, broken });
	if (unit === sim.player && sim.kitReady && unit.hp > 0 && unit.hp <= unit.maxHp * .35) {
		sim.kitReady = false;
		unit.hp += unit.maxHp * .25;
		sim.events.push({ kind: 'repair' });
	}
	if (broken && section !== 'legs' && unit !== sim.player) {
		unit.charge = 0;
		unit.cooldown = Math.max(unit.cooldown, 2.4);
		if (unit.kind === 'boss') call(sim, 'Pip   /   Rocket feed severed. His tubes are dry!');
	}
	if (unit.kind === 'boss' && unit.hp < unit.maxHp * .5 && unit.hp + dealt >= unit.maxHp * .5)
		call(sim, 'Venn   /   Cut the limiter. I can live with the heat.');
	if (unit === sim.player && broken && unit.hp > 0) {
		call(sim, section === 'legs' ? 'Pip   /   Lost a knee jack. Half speed, Bell!' :
			'Pip   /   ' + (section === 'left' ? 'Left' : 'Right') + ' arm on reserve power. Half rate of fire.');
	}
	if (unit.hp === 0) {
		if (unit.team === 'ally') call(sim, 'Ren   /   My core’s gone. I’m punching out!');
		unit.charge = 0;
		unit.speed = 0;
		if (unit.team === 'hostile' && unit.kind !== 'tower') sim.kills++;
		sim.events.push({ kind: 'kill', unit, source });
	}
};

export const launch = function (sim: Sim, source: Unit, from: Position, to: Position, weapon: Weapon,
	speed: number, power: number, target: Unit | null, tube = 0) {
	const d = new Vector3().subVectors(to, from).normalize();
	if (weapon === 'missiles') {
		d.x += Math.cos(source.yaw) * tube * .25;
		d.z += Math.sin(source.yaw) * tube * .25;
		d.y += .33 + Math.abs(tube) * .15;
		d.normalize();
	}
	sim.projectiles.push({
		id: sim.nextId++, source, target, damage: power, weapon, life: weapons[weapon].range / speed + (weapon === 'missiles' ? .35 : 0),
		x: from.x, y: from.y, z: from.z, vx: d.x * speed, vy: d.y * speed, vz: d.z * speed,
	});
};

export const advanceProjectiles = function (sim: Sim, dt: number) {
	sim.projectiles = sim.projectiles.filter(function (p) {
		if (p.target && p.target.hp > 0 && p.weapon === 'missiles') {
			const v = new Vector3(p.vx, p.vy, p.vz);
			const speed = v.length();
			const desired = new Vector3().subVectors(aimPoint(p.target), p).normalize().multiplyScalar(speed);
			const velocity = v.lerp(desired, 1 - Math.exp(-dt * (p.source === sim.player ? 10 : 2.5))).setLength(speed);
			p.vx = velocity.x;
			p.vy = velocity.y;
			p.vz = velocity.z;
		}
		const to = { x: p.x + p.vx * dt, y: p.y + p.vy * dt, z: p.z + p.vz * dt };
		const { at, target, blocked } = trace(sim, p.source, p, to);
		p.life -= dt;
		if (!blocked && p.life > 0) {
			Object.assign(p, to);
			return true;
		}
		sim.events.push({ kind: 'impact', at, weapon: p.weapon });
		if (target) {
			damage(sim, p.source, target, at, p.damage);
			if (p.source === sim.player) sim.hits++;
		}
		if (p.weapon === 'plasma') {
			for (const unit of sim.units) {
				if (unit === target || unit.hp <= 0 || (unit.team === 'hostile') === (p.source.team === 'hostile')) continue;
				const center = aimPoint(unit);
				const blast = 1 - at.distanceTo(center) / 24;
				if (blast > 0 && visible(sim, at, center)) damage(sim, p.source, unit, center, p.damage * blast * .8);
			}
		}
		return false;
	});
};

const sight = function (sim: Sim, input: Input, dt: number) {
	const { player, eye } = sim;
	const path = forward(player.yaw, player.pitch).multiplyScalar(800).add(eye);
	const ray = trace(sim, player, eye, path);
	let target = ray.target;
	let best = Infinity;
	// A direct hit keeps the selected section. Magnetism applies only to a clean miss.
	if (!target) {
		for (const unit of sim.units) {
			if (unit.team !== 'hostile' || unit.hp <= 0) continue;
			const center = aimPoint(unit);
			const range = distance(eye, unit);
			const dx = Math.abs(angle(bearing(eye, unit) - player.yaw));
			const dy = Math.abs(Math.atan2(center.y - eye.y, range) - player.pitch);
			const gap = Math.hypot(Math.max(0, dx - Math.atan2(unit.radius, range)), Math.max(0, dy - Math.atan2(unit.height / 2, range)));
			const assist = input.device === 'mouse' ? .017 : input.device === 'pad' ? .073 : .155;
			if (dx > .7 || gap > assist / (1 + sim.zoom) || gap >= best || !visible(sim, eye, center)) continue;
			best = gap;
			target = unit;
		}
	}
	if (target !== sim.target) sim.lock = 0;
	sim.target = target;
	sim.section = ray.target ? sectionAt(ray.target, ray.at) : 'core';
	if (target && distance(eye, target) <= weapons.missiles.range) {
		const locked = sim.lock >= 1;
		const duration = sim.mission.conditions === 'storm' ? 1.26 : .9;
		sim.lock = Math.min(1, sim.lock + dt / duration);
		if (!locked && sim.lock >= 1) sim.events.push({ kind: 'lock' });
	} else sim.lock = 0;
	return target && !ray.target ? aimPoint(target) : ray.at;
};

const muzzle = function ({ player, eye }: Sim, slot: number) {
	return { ...along(eye, player.yaw + Math.PI / 2, (slot === 0 ? -.78 : .78) * player.radius),
		y: eye.y + (slot === 2 ? .5 : -1.9) };
};

const firingPoint = function ({ target, eye }: Sim, weapon: Weapon, point: Position) {
	if (weapon !== 'plasma' || !target || target.kind === 'tower') return point;
	// Lead the chassis along its actual travel heading.
	return { ...along(point, target.hull, target.speed * distance(target, eye) / 165), y: point.y };
};

const shoot = function (sim: Sim, slot: number, weapon: Weapon, from: Position, point: Position) {
	const { player, eye, target } = sim;
	const data = weapons[weapon];
	player.recoil = 1;
	sim.shots += weapon === 'missiles' ? 3 : 1;
	if (weapon === 'missiles' || weapon === 'plasma') {
		const tubes = weapon === 'missiles' ? 3 : 1;
		for (let i = 0; i < tubes; i++) launch(sim, player, from, point, weapon, weapon === 'plasma' ? 165 : 124,
			data.damage / tubes, target, i - 1);
		sim.events.push({ kind: 'fire', source: player, from, to: point, mount: slot, weapon });
		return;
	}
	// Converge both barrels on the sighted point. When peeking around a corner
	// the sheltered arm must hit the wall, even if the cockpit has a clear view.
	const aim = new Vector3().subVectors(point, from);
	const to = aim.setLength(data.range).add(from);
	const count = weapon === 'shotgun' ? 8 : 1;
	let hit = false;
	for (let i = 0; i < count; i++) {
		const dest = to.clone();
		if (i > 0) {
			const radius = (random(sim) + .2) * .068 * data.range;
			dest.x += Math.cos(player.yaw) * Math.sin(i * 2.4) * radius;
			dest.z += Math.sin(player.yaw) * Math.sin(i * 2.4) * radius;
			dest.y += Math.cos(i * 2.4) * radius;
		}
		const ray = trace(sim, player, from, dest);
		if (i === 0) sim.events.push({ kind: 'fire', source: player, from, to: ray.at, mount: slot, weapon });
		if (ray.blocked) sim.events.push({ kind: 'impact', at: ray.at, weapon });
		if (ray.target) {
			hit = true;
			const falloff = weapon === 'rotary' ? 1 - Math.max(0, distance(eye, ray.at) - 100) * .0018 : 1;
			damage(sim, player, ray.target, ray.at, data.damage * falloff / count);
		}
	}
	if (hit) sim.hits++;
};

export const fireControl = function (sim: Sim, input: Input, dt: number) {
	const point = sight(sim, input, dt);
	const frame = frames[sim.loadout.frame];
	const climate = sim.mission.conditions === 'heat' ? .8 : sim.mission.conditions === 'frost' ? 1.25 : 1;
	const cooling = (1 + sim.loadout.cooling * .14) * climate;
	if (input.vent && sim.vent <= 0 && sim.heat > 5) {
		sim.vent = .38 + sim.heat / (82 * cooling);
		sim.events.push({ kind: 'vent' });
	}
	sim.heat = Math.max(0, sim.heat - (sim.vent > 0 ? 82 : frame.cool) * cooling * dt);
	sim.vent = Math.max(0, sim.vent - dt);
	const triggers = [input.primary, input.secondary, input.missiles && sim.lock === 1];
	sim.mounts.forEach(function (mount, slot) {
		// Carry fractional overrun into the next cycle for a held trigger. Without
		// this a 10 Hz rotary can lose an entire round a second at 60 fps.
		const remaining = mount.cooldown > 0 ? mount.cooldown - dt : 0;
		mount.cooldown = remaining > 1e-8 ? remaining : 0;
		// The cockpit can see over a roof that stops a lower arm. Show the
		// actual firing line before the pilot commits ammunition and heat.
		const spec = weapons[mount.weapon];
		const from = muzzle(sim, slot);
		const aim = firingPoint(sim, mount.weapon, point);
		mount.warning = null;
		if (sim.target && slot !== 2) {
			if (!visible(sim, from, aim)) mount.warning = 'BLOCKED';
			else if (Math.hypot(aim.x - from.x, aim.y - from.y, aim.z - from.z) > spec.range) mount.warning = 'RANGE';
		}
		if (!triggers[slot] || mount.cooldown > 0 || sim.vent > 0) return;
		if (sim.target && sim.target.hp <= 0) return;
		const disabled = slot === 0 ? sim.player.left === 0 : slot === 1 && sim.player.right === 0;
		mount.cooldown = Math.min(0, remaining) + spec.cooldown * (mount.ammo === 0 ? 2 : 1) * (disabled ? 2 : 1);
		mount.ammo = Math.max(0, mount.ammo - 1);
		shoot(sim, slot, mount.weapon, from, aim);
		sim.heat = Math.min(100, sim.heat + spec.heat);
		if (sim.heat >= 100) {
			sim.vent = 3.25 / cooling;
			sim.events.push({ kind: 'overheat' });
		}
	});
};
