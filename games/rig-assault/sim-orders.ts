import { guided, specs } from './armory';
import { angle, bearing, center, clamp, clearPoint, maxPitch, minPitch, range, sightOrigin, visible, waypoint } from './sim-space';
import { random, type Driver, type Field } from './sim-state';
import { canCrush, traceWreck } from './wrecks';
import type { Order, Point, Unit, Wreck } from './types';

export const command = function (field: Field, ids: readonly number[], order: Order) {
	const group = field.crew.filter(({ unit: u }) => u.team === 0 && u.hp > 0 && ids.includes(u.id));
	if (order.type === 'attack' && !field.battle.units.some(u => u.id === order.target && u.hp > 0 && u.team === 1)) return;
	if (order.type === 'capture' && !field.battle.sectors[order.sector]) return;
	const width = Math.ceil(Math.sqrt(group.length));
	for (const [i, d] of group.entries()) {
		const u = d.unit;
		if (u.kind === 'turret' && (order.type === 'move' || order.type === 'capture')) continue;
		d.preciseMove = false;
		if (order.type === 'move' || order.type === 'hold') {
			const row = Math.floor(i / width);
			const rows = Math.ceil(group.length / width);
			const slot = Math.min(width, group.length - row * width);
			const goal = {
				x: order.point.x + (i % width - (slot - 1) / 2) * 15,
				z: order.point.z + (row - (rows - 1) / 2) * 15,
			};
			// The ordinary formation margin would stop a rifleman short of
			// cover or a heavy rig short of the wreck it was sent to crush.
			d.preciseMove = order.type === 'move' && (u.kind === 'soldier' || canCrush(u.kind))
				&& u.terrain.wrecks.some(w => w.integrity && range(goal, w) < w.r + 10);
			const margin = d.preciseMove && u.kind === 'soldier' ? 1 : 10;
			const point = u.kind === 'turret' || order.type === 'hold' ? { x: u.x, z: u.z }
				: clearPoint(u.terrain, goal, margin, canCrush(u.kind) || u.kind === 'heli');
			u.order = { type: order.type, point };
		} else u.order = order;
		delete d.shelter;
		d.thinkAt = 0;
		d.route.via.length = 0;
	}
};

// A missile crew can use a forward spotter to lob rounds over cover.
export const canEngage = function (field: Field, u: Unit, target: Unit) {
	if (visible(sightOrigin(u), target)) return true;
	return target.kind !== 'soldier' && u.kind === 'lancer' && field.battle.units.some(ally =>
		ally !== u && ally.team === u.team && ally.hp > 0 && range(ally, target) < 220 && visible(sightOrigin(ally), target));
};

// Required horizontal separation for the weapon to bear on a target.
const minimumRange = function (u: Unit, target: Unit) {
	const rise = center(target).y - sightOrigin(u).y;
	return rise / Math.tan(rise > 0 ? maxPitch : minPitch);
};

const engagementRange = function (u: Unit, target: Unit) {
	const [a, b] = specs[u.kind].guns;
	const infantry = target.kind === 'soldier';
	return Math.max(infantry && guided(a) ? 0 : a.range, infantry && guided(b) ? 0 : b.range);
};

const chooseTarget = function (field: Field, d: Driver, priority: Unit | undefined) {
	const u = d.unit;
	if (priority) {
		const distance = range(u, priority);
		if (distance < engagementRange(u, priority) && distance >= minimumRange(u, priority) && canEngage(field, u, priority)) return priority;
	}
	// Avoid emptying an entire platoon into a single scout. A deliberate
	// focus-fire order overrides this local distribution of targets.
	const assigned = new Map<Unit, number>();
	for (const other of field.crew) {
		if (other === d || other.unit.team !== u.team || other.unit.hp <= 0 || !other.target) continue;
		assigned.set(other.target, (assigned.get(other.target) ?? 0) + 1);
	}
	let best = Infinity;
	let choice: Unit | null = null;
	for (const enemy of field.battle.units) {
		if (enemy.team === u.team || enemy.hp <= 0) continue;
		const distance = range(u, enemy);
		if (distance >= engagementRange(u, enemy) || distance < minimumRange(u, enemy)) continue;
		const wound = enemy.hp / specs[enemy.kind].hp;
		const crowded = assigned.get(enemy) ?? 0;
		const value = distance + wound * 45 + (enemy.kind === 'soldier' ? 36 : 0) + crowded * 106
			- (enemy === d.target ? 72 : 0);
		if (value >= best || !canEngage(field, u, enemy)) continue;
		best = value;
		choice = enemy;
	}
	return choice;
};

const destination = function (field: Field, d: Driver, priority: Unit | undefined): Point {
	d.retreat = false;
	const u = d.unit;
	const { order } = u;
	if (u.kind === 'turret') return u;
	if (order.type === 'move' || order.type === 'hold') return order.point;
	if (priority) {
		const standOff = .72 * engagementRange(u, priority);
		const clearance = minimumRange(u, priority);
		if (range(u, priority) < clearance) {
			// Don't chase an aircraft straight into the blind spot overhead.
			// Try an alternate side if there is no room at the edge of the map.
			d.retreat = true;
			const away = bearing(priority, u);
			for (const offset of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
				const point = clearPoint(u.terrain, {
					x: priority.x + Math.sin(away + offset) * (clearance + 30),
					z: priority.z - Math.cos(away + offset) * (clearance + 30),
				}, 10);
				if (range(point, priority) > clearance + 10) return point;
			}
		}
		if (d.target === priority && range(u, priority) < standOff) return { x: u.x, z: u.z };
		return priority;
	}
	const { sectors, mode, stage } = field.battle;
	const lane = mode === 'Breakthrough' ? (u.team === 0 ? stage : Math.max(stage, d.lane)) : d.lane;
	let sector = sectors[order.type === 'capture' ? order.sector : lane];
	if (!sector) return d.spawn;

	// Fast reserves cross lanes if their own sector is safe. Commanded
	// captures take precedence over this local autonomy.
	if (mode !== 'Breakthrough' && order.type === 'auto' && sector.owner === u.team && !sector.contested &&
		(u.kind === 'hound' || u.kind === 'heli' || u.kind === 'tank')) {
		const home = sector;
		sector = sectors.filter(s => s.owner !== u.team || s.contested)
			.sort((a, b) => range(a, home) - range(b, home))[0] ?? home;
	}

	const support = order.type === 'auto';
	const side = u.team === 0 ? 1 : -1;
	const spread = mode === 'Breakthrough' ? d.lane * .7 : 0;
	const phase = d.index * 2.4 + spread + (u.team === 0 ? 0 : Math.PI);
	const r = 17 + d.index * 3;
	const rear = support && u.kind === 'lancer' ? 174 : support && u.kind === 'tank' ? 70 : 0;
	if (u.kind === 'heli' && support) {
		const orbit = field.battle.time * .24 + phase;
		return { x: sector.x + Math.sin(orbit) * 105, z: sector.z + Math.cos(orbit) * 85 + side * 175 };
	}
	return { x: sector.x + Math.cos(phase) * r, z: sector.z + Math.sin(phase) * r + rear * side };
};

// Pick the sheltered side of the hull. High ground and aircraft can see
// over a low wreck, so check the actual shot to the rifleman's torso.
const shelteredPoint = function (wreck: Wreck, threat: Unit) {
	const { terrain } = wreck.unit;
	const away = bearing(threat, wreck);
	const offset = wreck.r + specs.soldier.radius + .5;
	const x = wreck.x + Math.sin(away) * offset;
	const z = wreck.z - Math.cos(away) * offset;
	const point = clearPoint(terrain, { x, z }, specs.soldier.radius + .2);
	const y = terrain.ground(point.x, point.z) + specs.soldier.height * .55;
	return traceWreck(wreck, sightOrigin(threat), { ...point, y }) < 1 ? point : undefined;
};

const threatenedByCrusher = function (field: Field, u: Unit, wreck: Wreck) {
	return field.battle.units.some(function (enemy) {
		if (enemy.team === u.team || enemy.hp <= 0 || !canCrush(enemy.kind)) return false;
		const gap = range(enemy, wreck) - wreck.r - specs[enemy.kind].radius;
		return gap < 5 || gap < 28 && (wreck.x - enemy.x) * enemy.vx + (wreck.z - enemy.z) * enemy.vz > 0;
	});
};

const takeCover = function (field: Field, d: Driver) {
	const { time, terrain } = field.battle;
	const u = d.unit;
	// Remember the threat while hidden, even after both sides lose sight.
	if (d.shelter && 'escape' in d.shelter) {
		if (time < d.shelter.until) return d.shelter.escape;
		delete d.shelter;
	}
	if (d.shelter) {
		const { wreck, threat, until } = d.shelter;
		const unsafe = wreck.integrity <= .2 || threatenedByCrusher(field, u, wreck);
		if (!unsafe && time < until && threat.hp > 0) {
			const point = shelteredPoint(wreck, threat);
			if (point) return point;
		}
		delete d.shelter;
		// Resume the advance between bounds instead of camping indefinitely.
		d.seekAfter = time + 5;
		if (unsafe && range(u, wreck) < wreck.r + 5) {
			// Scatter to the sides, clear of a charging rig's path.
			const yaw = bearing(wreck, u) + (u.id % 2 ? 1 : -1);
			const escape = clearPoint(terrain, { x: u.x + Math.sin(yaw) * 14, z: u.z - Math.cos(yaw) * 14 }, 1);
			d.shelter = { escape, until: time + 2.5 };
			return escape;
		}
	}
	if (time < (d.seekAfter ?? 0) || !terrain.wrecks.length) return;
	const threat = field.crew.find(other => other.target === u && other.unit.hp > 0)?.unit ?? d.target;
	if (!threat || range(threat, u) > engagementRange(threat, u)) return;
	let best = Infinity;
	let choice: Point | undefined;
	for (const wreck of terrain.wrecks) {
		if (wreck.integrity <= .2 || range(u, wreck) > 26 || threatenedByCrusher(field, u, wreck)) continue;
		const point = shelteredPoint(wreck, threat);
		if (!point) continue;
		const distance = range(u, point);
		const score = distance + (1 - wreck.integrity) * 12;
		if (score >= best) continue;
		best = score;
		choice = point;
		d.shelter = { wreck, threat, until: time + distance / specs.soldier.speed + 4 };
	}
	return choice;
};

const think = function (field: Field, d: Driver) {
	const u = d.unit;
	const { order } = u;
	const priority = order.type === 'attack' ? field.battle.units.find(v => v.id === order.target && v.hp > 0) : undefined;
	if (order.type === 'attack' && !priority) u.order = { type: 'auto' };
	const target = chooseTarget(field, d, priority);
	if (target !== d.target) d.engageAt = field.battle.time + .38 + random(field) * .55;
	d.target = target;
	const cover = u.kind === 'soldier' && u.order.type === 'auto' ? takeCover(field, d) : undefined;
	const point = cover ?? destination(field, d, priority);
	d.goal = waypoint(field.grid, u, point, d.route);
	d.thinkAt = field.battle.time + .33 + random(field) * .22;
	// Predict motion with limited precision. A lead estimate lasts through a
	// short burst, so changing course spoils an enemy's previous solution.
	const skill = u.team === 0 ? 1 : field.setup.difficulty === 'Veteran' ? .84 : field.setup.difficulty === 'Recruit' ? 1.42 : 1;
	d.lead = 1 - (.1 + random(field) * .46) * skill;
	d.drift = (random(field) - .5) * .067 * skill;
	d.elevation = (random(field) - .5) * .044 * skill;
};

const aim = function (d: Driver, now: number) {
	const u = d.unit;
	const input = d.command;
	const target = d.target;
	const [primary, secondary] = specs[u.kind].guns;
	if (!target || target.hp <= 0) {
		input.fire[0] = false;
		input.fire[1] = false;
		input.weapon = 0;
		input.sights = false;
		input.yaw = u.hull;
		input.pitch = 0;
		return;
	}
	const aimPoint = center(target);
	const distance = range(u, target);
	if (u.kind === 'soldier') {
		// Keep the tube shouldered through launch. Use the rifle during
		// reloads when the target is close enough to hit with it.
		input.sights = true;
		input.weapon = target.kind !== 'soldier' && (!u.cool[1] || u.recoil[1] || distance >= primary.range) ? 1 : 0;
	}
	const leadTime = primary.speed > 0 && primary.kind !== 'lrm' ? d.lead * distance / primary.speed : 0;
	aimPoint.x += target.vx * leadTime;
	aimPoint.z += target.vz * leadTime;
	input.yaw = bearing(u, aimPoint) + d.drift;
	input.pitch = Math.atan2(aimPoint.y - sightOrigin(u).y, range(u, aimPoint)) + d.elevation;
	const aligned = Math.abs(angle(input.yaw - u.yaw)) < .055 && Math.abs(input.pitch - u.pitch) < .045;
	const ready = aligned && u.heat < 86 && now >= d.engageAt;
	input.fire[0] = ready && distance < primary.range;
	input.fire[1] = ready && distance < secondary.range;
};

export const orders = function (field: Field, d: Driver) {
	const u = d.unit;
	if (field.battle.time >= d.thinkAt) think(field, d);
	aim(d, field.battle.time);
	const input = d.command;
	const spec = specs[u.kind];
	if (u.kind === 'turret') return input;
	const distance = range(u, d.goal);
	const heading = bearing(u, d.goal);
	const error = angle(heading - u.hull);
	const stop = d.route.via.length > 0 ? 2 : d.shelter || d.preciseMove ? .25 : 6;
	const speed = Math.sqrt(Math.max(0, distance - stop) * 2 * spec.accel * 1.4);
	const demand = Math.min(1, speed / spec.speed);
	const halt = distance <= stop + .25;
	input.brake = halt;
	if (u.kind === 'heli' || u.kind === 'soldier') {
		input.steer = Math.sin(error) * demand;
		input.throttle = Math.cos(error) * demand;
		if (!d.target && !halt) input.yaw = heading;
		if (u.kind === 'heli') {
			const altitude = u.y - u.terrain.ground(u.x, u.z);
			input.lift = clamp((51 + 14 * Math.sin(u.id + field.battle.time * .16) - altitude) * .13, -1, 1);
		}
	} else {
		// Pivot at the destination to bring contacts into the torso arc.
		const reverse = d.retreat && Math.abs(error) > 2.1 && !halt;
		const travel = reverse ? angle(error + Math.PI) : error;
		const turn = halt ? d.target ? angle(input.yaw - u.hull) : 0 : travel;
		input.steer = clamp(turn * 2.5 - u.turnRate * .32, -1, 1);
		input.throttle = (reverse ? -demand : demand) * clamp(1.2 - Math.abs(travel), 0, 1);
	}
	return input;
};
