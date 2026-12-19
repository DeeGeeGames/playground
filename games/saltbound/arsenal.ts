import { Vector3 } from 'three';
import { aimPoint, along, angle, approach, bearing, distance, forward, sectionAt, trace, visible } from './field';
import type { Frame, Input, Loadout, Mount, Position, Sim, Unit, Weapon } from './types';

export const frames = {
	light: { speed: 28, hp: 290, turn: 1.63, cool: 14 },
	medium: { speed: 21, hp: 410, turn: 1.28, cool: 13 },
	heavy: { speed: 16, hp: 560, turn: 1.02, cool: 12 },
} satisfies Record<Frame, { speed: number; hp: number; turn: number; cool: number }>;

// Damage per trigger cycle. Shotgun damage is split between pellets, missiles between tubes.
export const weapons = {
	rotary: { damage: 4.2, cooldown: .10, heat: 1.55, ammo: 430, range: 335 },
	railgun: { damage: 88, cooldown: 2.35, heat: 27, ammo: 24, range: 750 },
	laser: { damage: 36, cooldown: .98, heat: 18, ammo: Infinity, range: 440 },
	shotgun: { damage: 76, cooldown: 1.22, heat: 15, ammo: 45, range: 150 },
	plasma: { damage: 59, cooldown: 1.3, heat: 23, ammo: 36, range: 350 },
	missiles: { damage: 63, cooldown: 4, heat: 12, ammo: 12, range: 485 },
} satisfies Record<Weapon, { damage: number; cooldown: number; heat: number; ammo: number; range: number }>;

export const rocketSpec = { damage: 90, cooldown: 2.6, heat: 19, ammo: 14, range: 185 };
const specFor = function (weapon: Weapon, rack: Loadout['rack']) {
	return weapon === 'missiles' && rack === 'rockets' ? rocketSpec : weapons[weapon];
};

export const createMount = function (weapon: Weapon, rack?: Loadout['rack']): Mount {
	return {
		weapon, ammo: specFor(weapon, rack).ammo, cooldown: 0, warning: null, spin: 0, reserve: false,
		burn: 0, beam: null, scored: false, salvo: 0, salvoTarget: null, rippleIn: 0,
	};
};

export const random = function (sim: Sim) {
	sim.seed = (Math.imul(sim.seed, 1664525) + 1013904223) >>> 0;
	return sim.seed / 4294967296;
};

const call = function (sim: Sim, text: string) {
	if (sim.elapsed < 5 || sim.time - sim.lastCall < 3.2) return;
	sim.lastCall = sim.time;
	sim.events.push({ kind: 'radio', text });
};

const tally = function (sim: Sim, weapon: Weapon, metric: 'shots' | 'hits' | 'damage', amount = 1) {
	let record = sim.gunnery.get(weapon);
	if (!record) {
		record = { shots: 0, hits: 0, damage: 0 };
		sim.gunnery.set(weapon, record);
	}
	record[metric] += amount;
	sim[metric] += amount;
};

const damage = function (sim: Sim, source: Unit, unit: Unit, at: Position, weapon: Weapon, amount: number) {
	if (unit.hp <= 0 || (unit.kind === 'tower' && sim.tower !== unit)) return;
	const facing = unit === sim.player ? sim.torsoYaw : unit.yaw;
	const section = sectionAt(unit, at, facing);
	const flank = Math.cos(bearing(unit, source) - facing) < -.45 && unit.kind !== 'tower';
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
	if (source === sim.player) tally(sim, weapon, 'damage', dealt);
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
	const seeker = weapon === 'missiles' && target !== null;
	if (seeker) {
		const facing = source === sim.player ? sim.torsoYaw : source.yaw;
		d.x += Math.cos(facing) * tube * .25;
		d.z += Math.sin(facing) * tube * .25;
		d.y += .33 + Math.abs(tube) * .15;
		d.normalize();
	}
	const spec = specFor(weapon, source === sim.player ? sim.loadout.rack : undefined);
	sim.projectiles.push({
		id: sim.nextId++, source, target, damage: power, weapon, life: spec.range / speed + (seeker ? .35 : 0),
		x: from.x, y: from.y, z: from.z, vx: d.x * speed, vy: d.y * speed, vz: d.z * speed, travel: 0,
	});
};

export const advanceProjectiles = function (sim: Sim, dt: number) {
	sim.projectiles = sim.projectiles.filter(function (p) {
		if (p.target && p.target.hp > 0 && p.weapon === 'missiles' && visible(sim, p, aimPoint(p.target))) {
			const v = new Vector3(p.vx, p.vy, p.vz);
			const speed = v.length();
			const desired = new Vector3().subVectors(aimPoint(p.target), p).normalize().multiplyScalar(speed);
			const velocity = v.lerp(desired, 1 - Math.exp(-dt * (p.source === sim.player ? 10 : 2.5))).setLength(speed);
			p.vx = velocity.x;
			p.vy = velocity.y;
			p.vz = velocity.z;
		}
		const elapsed = Math.min(dt, p.life);
		const to = { x: p.x + p.vx * elapsed, y: p.y + p.vy * elapsed, z: p.z + p.vz * elapsed };
		const { at, target, blocked } = trace(sim, p.source, p, to);
		p.travel += at.distanceTo(p);
		p.life -= dt;
		if (!blocked && p.life > 0) {
			Object.assign(p, to);
			return true;
		}
		sim.events.push({ kind: 'impact', at, weapon: p.weapon });
		let hit = !!target;
		if (target) {
			const falloff = p.source === sim.player && p.weapon === 'rotary' ? 1 - Math.max(0, p.travel - 100) * .0018 : 1;
			damage(sim, p.source, target, at, p.weapon, p.damage * falloff);
		}
		if (p.weapon === 'plasma') {
			for (const unit of sim.units) {
				if (unit === target || unit.hp <= 0 || (unit.team === 'hostile') === (p.source.team === 'hostile')) continue;
				const center = aimPoint(unit);
				const blast = 1 - at.distanceTo(center) / 24;
				if (blast > 0 && visible(sim, at, center)) {
					damage(sim, p.source, unit, center, p.weapon, p.damage * blast * .8);
					hit = true;
				}
			}
		}
		if (hit && p.source === sim.player) tally(sim, p.weapon, 'hits');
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
			if (unit.team !== 'hostile' || unit.hp <= 0 || unit.kind === 'tower' && unit !== sim.tower) continue;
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
	const rack = sim.mounts[2];
	rack.warning = null;
	const rockets = sim.loadout.rack === 'rockets';
	if (rockets) {
		const bore = forward(sim.torsoYaw, sim.torsoPitch).multiplyScalar(800).add(eye);
		const contact = trace(sim, player, eye, bore);
		if (contact.target && contact.at.distanceTo(eye) > rocketSpec.range) rack.warning = 'RANGE';
		else if (contact.target && !visible(sim, muzzle(sim, 2), contact.at)) rack.warning = 'BLOCKED';
	} else if (target) {
		const range = distance(eye, target);
		const center = aimPoint(target);
		const yaw = angle(bearing(eye, center) - sim.torsoYaw);
		const pitch = Math.atan2(center.y - eye.y, range) - sim.torsoPitch;
		if (range < 40) rack.warning = 'MIN RNG';
		else if (range > weapons.missiles.range) rack.warning = 'RANGE';
		else if (Math.max(Math.abs(yaw), Math.abs(pitch)) > Math.PI * 16 / 180) rack.warning = 'TRAVERSE';
		else if (!visible(sim, muzzle(sim, 2), center)) rack.warning = 'BLOCKED';
	}
	if (!rockets && target && !rack.warning && rack.ammo > 0 && !sim.shutdown) {
		const locked = sim.lock >= 1;
		const duration = sim.mission.conditions === 'storm' ? 1.26 : .9;
		const progress = sim.lock + dt / duration;
		sim.lock = progress >= 1 - 1e-8 ? 1 : progress;
		if (!locked && sim.lock >= 1) sim.events.push({ kind: 'lock' });
	} else sim.lock = 0;
	return target && !ray.target ? aimPoint(target) : ray.at;
};

export const muzzle = function ({ player, eye, torsoYaw, loadout, mounts }: Sim, slot: number) {
	if (slot === 2 && loadout.rack === 'rockets') {
		const side = mounts[2].salvo % 2 === 0 ? -1 : 1;
		return { ...along(eye, torsoYaw + Math.PI / 2, side * player.radius * .3), y: eye.y - 1 };
	}
	return { ...along(eye, torsoYaw + Math.PI / 2, (slot === 0 ? -.78 : .78) * player.radius),
		y: eye.y + (slot === 2 ? .5 : -1.9) };
};

const velocity = { rotary: 490, plasma: 165 };
export const leadPoint = function (sim: Sim, weapon: Weapon, target: Unit): Position {
	const center = aimPoint(target);
	if (weapon !== 'plasma' && weapon !== 'rotary' || !target.speed) return center;
	// Constant-velocity intercept. The positive root exists for every chassis,
	// since even the fastest drone is slower than the slowest bolt.
	const travel = forward(target.hull, 0).multiplyScalar(target.speed);
	const delta = new Vector3().subVectors(center, sim.eye);
	const a = velocity[weapon] ** 2 - travel.lengthSq();
	const b = delta.dot(travel);
	const time = (b + Math.sqrt(b * b + a * delta.lengthSq())) / a;
	return travel.multiplyScalar(time).add(center);
};

const firingPoint = function (sim: Sim, input: Input, weapon: Weapon, point: Position) {
	if (weapon !== 'rotary' && weapon !== 'plasma') return point;
	if (input.device === 'mouse') {
		// Only use range to converge the barrels. A clean miss ahead of a
		// crossing target must not magnetize back to its current position.
		const contact = sim.target ?? sim.designated;
		if (!contact || Math.abs(contact.speed) <= 1) return point;
		const future = new Vector3().subVectors(leadPoint(sim, weapon, contact), sim.eye);
		const direction = forward(sim.player.yaw, sim.player.pitch);
		if (direction.dot(future) < .98 * future.length()) return point;
		return direction.multiplyScalar(direction.dot(future)).add(sim.eye);
	}
	// On a stick or touchscreen translate the sighted section, preserving
	// deliberate limb shots.
	if (!sim.target) return point;
	const predicted = leadPoint(sim, weapon, sim.target);
	return { x: point.x + predicted.x - sim.target.x, z: point.z + predicted.z - sim.target.z, y: point.y };
};

const burnTime = .48;
const pulses = 6;
const burn = function (sim: Sim, mount: Mount, from: Position, aim: Position, dt: number) {
	const to = new Vector3().subVectors(aim, from).setLength(weapons.laser.range).add(from);
	const ray = trace(sim, sim.player, from, to);
	mount.beam = { from, to: ray.at };
	// Trace continuously but apply energy on a fixed cadence. Sweeping across
	// two targets divides a single charge and still counts as one shot.
	const pulse = function () { return Math.ceil((1 - mount.burn / burnTime) * pulses - 1e-8); };
	const before = pulse();
	mount.burn = Math.max(0, mount.burn - dt);
	if (before === pulse()) return;
	if (ray.blocked) sim.events.push({ kind: 'impact', at: ray.at, weapon: 'laser' });
	if (!ray.target) return;
	damage(sim, sim.player, ray.target, ray.at, 'laser', weapons.laser.damage / pulses * (mount.reserve ? .5 : 1));
	if (!mount.scored) tally(sim, 'laser', 'hits');
	mount.scored = true;
};

const scatter = function (sim: Sim, slot: number, from: Position, point: Position, weapon: 'railgun' | 'shotgun') {
	const { player } = sim;
	const data = weapons[weapon];
	const pellets: Position[] = [];
	const aim = new Vector3().subVectors(point, from).normalize();
	const across = forward(player.yaw + Math.PI / 2, 0);
	const vertical = new Vector3().crossVectors(across, aim).normalize();
	const count = weapon === 'shotgun' ? 9 : 1;
	// A central round and eight stratified pellets form a close-range cone.
	const offset = count > 1 ? random(sim) * Math.PI * 2 : 0;
	let hit = false;
	for (let i = 0; i < count; i++) {
		const dest = aim.clone();
		if (i > 0) {
			const radius = Math.sqrt((i - random(sim)) / (count - 1)) * .083;
			const a = offset + i * 2.4;
			dest.addScaledVector(across, Math.sin(a) * radius).addScaledVector(vertical, Math.cos(a) * radius);
		}
		const ray = trace(sim, player, from, dest.setLength(data.range).add(from));
		pellets.push(ray.at);
		if (ray.blocked) sim.events.push({ kind: 'impact', at: ray.at, weapon });
		if (ray.target) {
			hit = true;
			damage(sim, player, ray.target, ray.at, weapon, data.damage / count);
		}
	}
	sim.events.push({ kind: 'fire', source: player, from, to: pellets[0] ?? point, mount: slot, weapon, pellets });
	if (hit) tally(sim, weapon, 'hits');
};

const rocketAim = function (sim: Sim, index: number) {
	// Two inboard pods share an 80 m zero. The pilot can walk the burst
	// across a formation, but the arm servos cannot drag it off the torso.
	const radius = Math.sqrt((index + random(sim)) / 6) * Math.PI / 45;
	const phase = index * 2.4 + (random(sim) - .5) * .6;
	const yaw = sim.torsoYaw + Math.sin(phase) * radius;
	const pitch = sim.torsoPitch + Math.cos(phase) * radius;
	return forward(yaw, pitch).multiplyScalar(80).add(sim.eye);
};

const ripple = function (sim: Sim, dt: number) {
	const rack = sim.mounts[2];
	if (!rack.salvo) return;
	const rockets = sim.loadout.rack === 'rockets';
	const tubes = rockets ? 6 : 3;
	const index = tubes - rack.salvo;
	if (index > 0) rack.rippleIn -= dt;
	if (rack.rippleIn > 1e-8) return;
	const from = muzzle(sim, 2);
	const target = rack.salvoTarget;
	const to = target ? aimPoint(target) : rocketAim(sim, index);
	const spec = specFor('missiles', sim.loadout.rack);
	launch(sim, sim.player, from, to, 'missiles', rockets ? 245 : 124, spec.damage / tubes, target, index - 1);
	// The rack ejects a whole cassette once triggered, even if the pilot
	// switches targets or vents. Each seeker steers towards its original fix.
	sim.events.push({ kind: 'fire', source: sim.player, from, to, mount: 2, weapon: 'missiles' });
	tally(sim, 'missiles', 'shots');
	rack.salvo--;
	rack.rippleIn += rockets ? .06 : .115;
	if (!rack.salvo) rack.salvoTarget = null;
};

const shoot = function (sim: Sim, slot: number, mount: Mount, from: Position, point: Position) {
	const { player, target } = sim;
	const { weapon, reserve } = mount;
	const spec = specFor(weapon, sim.loadout.rack);
	const disabled = slot === 0 ? player.left === 0 : slot === 1 && player.right === 0;
	mount.cooldown += spec.cooldown * (disabled ? 2 : 1) * (reserve ? 2 : 1);
	mount.ammo--;
	sim.heat += spec.heat * (reserve ? .5 : 1);
	player.recoil = 1;
	if (weapon === 'missiles') {
		const rockets = sim.loadout.rack === 'rockets';
		mount.salvoTarget = rockets ? null : target;
		mount.salvo = rockets ? 6 : 3;
		mount.rippleIn = 0;
		return;
	}
	tally(sim, weapon, 'shots');
	if (weapon === 'shotgun' || weapon === 'railgun') {
		scatter(sim, slot, from, point, weapon);
		return;
	}
	if (weapon === 'laser') {
		mount.burn = burnTime;
		mount.scored = false;
	} else launch(sim, player, from, point, weapon, velocity[weapon], spec.damage, null);
	sim.events.push({ kind: 'fire', source: player, from, to: point, mount: slot, weapon });
};

const cycle = function (mount: Mount, dt: number) {
	// Keep fractional overrun for a held trigger. At 60 fps a 10 Hz rotary
	// otherwise loses an entire round a second to rounding.
	mount.cooldown = mount.cooldown > 0 ? mount.cooldown - dt : 0;
	if (Math.abs(mount.cooldown) < 1e-8) mount.cooldown = 0;
};

const ready = function (mount: Mount) {
	return mount.cooldown <= 0 && mount.ammo > 0 && (mount.weapon !== 'rotary' || mount.spin >= 1);
};

const triggers = function (sim: Sim, input: Input, dt: number) {
	const mode = sim.loadout.fireMode ?? 'split';
	const [left, right, rack] = sim.mounts;
	const group = input.primary || input.secondary;
	const held = mode === 'split' ? [input.primary, input.secondary] : [group, group];
	const active = sim.vent === 0;
	const authorized = sim.loadout.rack === 'rockets' || sim.lock === 1;
	const fire = [false, false, active && input.missiles && authorized && ready(rack)];
	for (const [i, arm] of [left, right].entries()) {
		const winding = !!held[i] && active && arm.ammo > 0;
		if (arm.weapon === 'rotary') arm.spin = approach(arm.spin, winding ? 1 : 0, dt / (winding ? .28 : .55));
		fire[i] = winding && ready(arm);
	}
	if (mode === 'chain') {
		sim.chainDelay = sim.chainDelay > 0 ? sim.chainDelay - dt : 0;
		const next = fire[sim.nextArm] ? sim.nextArm : 1 - sim.nextArm;
		if (sim.chainDelay > 1e-8) fire[0] = fire[1] = false;
		else if (fire[next]) {
			sim.nextArm = 1 - next;
			fire[sim.nextArm] = false;
			sim.chainDelay += Math.min(weapons[left.weapon].cooldown, weapons[right.weapon].cooldown) / 2;
		}
	}
	return fire;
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
	const rate = sim.shutdown ? 70 / 3.25 : sim.vent > 0 ? 82 : frame.cool;
	sim.heat = Math.max(0, sim.heat - rate * cooling * dt);
	sim.vent = Math.max(0, sim.vent - dt);
	if (sim.vent === 0) sim.shutdown = false;

	for (const m of sim.mounts) cycle(m, dt);
	const fire = triggers(sim, input, dt);
	sim.mounts.forEach(function (mount, slot) {
		const from = muzzle(sim, slot);
		const aim = firingPoint(sim, input, mount.weapon, point);
		const range = new Vector3().subVectors(aim, from).length();
		// The cockpit can see over cover that stops a lower arm.
		if (slot !== 2) {
			mount.warning = null;
			if (sim.target && !visible(sim, from, aim)) mount.warning = 'BLOCKED';
			else if (sim.target && range > weapons[mount.weapon].range) mount.warning = 'RANGE';
		}
		if (fire[slot]) shoot(sim, slot, mount, from, aim);
		mount.cooldown = Math.max(0, mount.cooldown);
		mount.beam = null;
		if (sim.vent > 0) mount.burn = 0;
		if (mount.burn > 0) burn(sim, mount, from, aim, dt);
	});
	ripple(sim, dt);
	if (sim.heat >= 100) {
		sim.heat = 100;
		sim.shutdown = true;
		sim.vent = 3.25 / cooling;
		sim.events.push({ kind: 'overheat' });
	}
	// Every rig carries a low-output cutting torch for salvage. Isolate empty
	// feeds and route it to the left trigger so a clear objective stays viable.
	const [left, right] = sim.mounts;
	if (!left.ammo && !right.ammo) {
		left.weapon = 'laser';
		left.reserve = true;
		left.spin = 0;
		left.ammo = Infinity;
		left.cooldown = Math.max(2, left.cooldown);
		sim.events.push({ kind: 'radio', text: 'Pip   /   Both arms dry. Salvage laser on your left trigger.' });
	}
};
