import { expect, test } from 'bun:test';
import { Mesh, Object3D, PerspectiveCamera, Raycaster, Vector3 } from 'three';
import { Foundry, livery, type Piece } from './model-foundry';
import { makeRig } from './model-rigs';
import { makeSoldier } from './model-soldier';
import { makeArmor, makeHeli } from './model-support';
import { launchPath, shotPoint } from './shot-path';
import { createBattle, gunOrigin, sightOrigin } from './sim';
import { center, maxPitch, minPitch, range } from './sim-space';
import { createTerrain, kestrel } from './terrain';
import type { Kind, Shot } from './types';

test('a tracer stays on the muzzle-to-sight line across frames and continues smoothly past a miss', function () {
	// The posed launcher is offset from the simulated origin. This rocket
	// crosses the sight at (0, 50, -16) after 100 ms and misses the target.
	const shot: Shot = {
		kind: 'rockets', team: 0, owner: 1, shooter: { kind: 'hound' }, initial: 1.5, remaining: 1.375, convergenceTime: .1,
		launch: { type: 'fire', kind: 'rockets', unit: 1, team: 0, slot: 1, x: -4.8, y: 51.8, z: -2.8 },
		x: 1.2, y: 49.55, z: -19.3, vx: 48, vy: -18, vz: -132,
	};
	const pod = new Object3D();
	const start = pod.position.set(-.45, 49.81, -1).clone();
	const path = launchPath(createTerrain(kestrel), shot, pod, { vx: 0, vz: 0 });
	pod.position.x += 2;
	const at = function (t: number) { return shotPoint(new Vector3(), shot, path, t); };
	const sight = new Vector3(0, 50, -16);
	expect(at(0).distanceTo(start)).toBeLessThan(1e-6);
	for (const t of [1 / 60, 2 / 60, .1]) {
		expect(at(t).distanceTo(start.clone().lerp(sight, t / .1))).toBeLessThan(1e-6);
	}
	const incoming = sight.clone().sub(at(.09999));
	const outgoing = at(.10001).sub(sight);
	expect(incoming.angleTo(outgoing)).toBeLessThan(.001);
});

test('a close guided shot clears its tube on-axis and rejoins the missile before impact', function () {
	const shot: Shot = {
		kind: 'missile', team: 0, owner: 1, shooter: { kind: 'turret' }, initial: 5, remaining: 4.91, convergenceTime: .125,
		launch: { type: 'fire', kind: 'missile', unit: 1, team: 0, slot: 1, x: -1.5, y: 4.4, z: -1.8 },
		x: 1, y: 4.7, z: -11.3, vx: 26, vy: -8, vz: -106,
	};
	const tube = new Object3D();
	tube.position.set(-.45, 4.21, -1);
	tube.rotation.x = .15;
	const path = launchPath(createTerrain(kestrel), shot, tube, { vx: 0, vz: 0 });
	const exit = shotPoint(new Vector3(), shot, path, 1 / 60).sub(tube.position);
	expect(exit.angleTo(new Vector3(0, 0, -1).applyQuaternion(tube.quaternion))).toBeLessThan(.001);
	expect(shotPoint(new Vector3(), shot, path, .09).distanceTo(shot)).toBeLessThan(.001);
});

const pilot = async function (kind: Kind) {
	const world = await createBattle({ map: kestrel, seed: 42, difficulty: 'Regular', formation: 'Balanced' });
	try {
		const unit = world.battle.units.find(u => u.team === 0 && u.kind === kind);
		if (!unit) throw new Error('Missing ' + kind);
		return { ...unit };
	} finally {
		await world.dispose();
	}
};

const piece: Piece = function (_name, build, minSegments) {
	const geometry = new Foundry(minSegments);
	build(geometry);
	return new Mesh(geometry.geometry());
};

test('the Lancer launches overhead without dragging a trail across the windscreen', async function () {
	const unit = await pilot('lancer');
	const eye = new Vector3().copy(sightOrigin(unit));
	const origin = gunOrigin(unit, 0);
	const round = function (age: number, range: number): Shot {
		return {
			kind: 'lrm', team: 0, owner: unit.id, shooter: unit, initial: 5, remaining: 5 - age, convergenceTime: range / 140,
			launch: { type: 'fire', kind: 'lrm', unit: unit.id, team: 0, slot: 0, ...origin },
			x: origin.x, y: origin.y + 112 * age, z: origin.z - 84 * age, vx: 0, vy: 112, vz: -84,
		};
	};
	const rig = makeRig('lancer', piece, livery(false));
	rig.pose(unit, 0, 0);
	rig.seat.place(new Object3D().add(rig.root), eye, rig.muzzles, unit.terrain);
	const tube = rig.muzzles[0];
	if (!tube) throw new Error('Missing LRM launcher');
	for (const { aspect, vx, range } of [{ aspect: 16 / 9, vx: 12, range: 8 }, { aspect: 9 / 16, vx: 0, range: 140 }]) {
		const camera = new PerspectiveCamera(66 + Math.max(0, 1 - aspect) * 21, aspect);
		camera.position.copy(eye);
		camera.updateMatrixWorld();
		const path = launchPath(unit.terrain, round(1 / 60, range), tube, { vx, vz: 0 });
		const tip = tube.getWorldPosition(new Vector3()).project(camera);
		expect(tip.x).toBeGreaterThan(1);
		expect(tip.y).toBeGreaterThan(0);
		for (const tick of [1, 2, 3]) {
			const age = tick / 60;
			camera.position.x = eye.x + vx * (age - 1 / 60);
			camera.updateMatrixWorld();
			const current = round(age, range);
			const tail = shotPoint(new Vector3(), current, path, Math.max(0, age - .025)).project(camera);
			const head = shotPoint(new Vector3(), current, path, age);
			if (tick === 3 && range === 8) expect(head.distanceTo(current)).toBeLessThan(.001);
			head.project(camera);
			// Both ends of each segment must clear the same edge of the view.
			expect(Math.max(Math.min(tail.x, head.x), Math.min(tail.y, head.y))).toBeGreaterThan(1);
		}
	}
});

test('a depressed cannon stays above ground without shifting on screen', async function () {
	for (const kind of ['tank', 'turret'] as const) {
		const unit = await pilot(kind);
		unit.pitch = kind === 'tank' ? -.25 : minPitch;
		const eye = new Vector3().copy(sightOrigin(unit));
		const gun = gunOrigin(unit, 0);
		expect(gun.y).toBeGreaterThan(unit.terrain.ground(gun.x, gun.z));
		const armor = makeArmor(kind === 'turret', piece, livery(false));
		armor.pose(unit, 0, 0);
		const tip = armor.muzzles[0];
		if (!tip) throw new Error('Missing cannon');
		const bearing = tip.getWorldPosition(new Vector3()).sub(armor.seat.eye.getWorldPosition(new Vector3()));
		armor.seat.place(new Object3D().add(armor.root), eye, armor.muzzles, unit.terrain);
		const rendered = tip.getWorldPosition(new Vector3());
		expect(rendered.y).toBeGreaterThan(unit.terrain.ground(rendered.x, rendered.z));
		expect(rendered.sub(eye).angleTo(bearing)).toBeLessThan(.001);
	}
});

test('both infantry sights stay open and register their muzzles with the shot while running at steep pitch', async function () {
	const unit = await pilot('soldier');
	if (unit.kind !== 'soldier') throw new Error('Missing rifleman');
	unit.sights = 1;
	unit.vz = -7;
	const soldier = makeSoldier(piece, livery(false));
	const frame = new Object3D().add(soldier.root);
	const eye = new Vector3().copy(sightOrigin(unit));
	for (const slot of [0, 1] as const) {
		const tip = soldier.muzzles[slot];
		if (!tip) throw new Error('Missing infantry muzzle');
		unit.equipped = slot;
		for (const pitch of [minPitch, 0, maxPitch]) {
			unit.pitch = pitch;
			frame.position.copy(unit);
			soldier.pose(unit, 1, .12, true, true);
			soldier.seat.place(frame, eye, [tip], unit.terrain);
			frame.updateMatrixWorld();
			const ray = new Raycaster(eye, new Vector3(0, Math.sin(pitch), -Math.cos(pitch)));
			expect(ray.intersectObjects(soldier.seat.parts.filter(p => p.visible))).toHaveLength(0);
			expect(tip.getWorldPosition(new Vector3()).distanceTo(gunOrigin(unit, slot))).toBeLessThan(.001);
		}
	}
});

test.each([
	{ kind: 'turret', distance: 110, yaw: .04, above: 0, ticks: 9 },
	{ kind: 'soldier', distance: 15, yaw: 0, above: .1, ticks: 4 },
] as const)('an off-center lock launches up the tube and guides the missile onto a $kind at $distance m', async function ({
	kind, distance, yaw, above, ticks,
}) {
	const world = await createBattle({ map: kestrel, seed: 42, difficulty: 'Regular', formation: 'Balanced' });
	try {
		const { battle } = world;
		const unit = battle.units.find(u => u.team === 0 && u.kind === 'soldier');
		const target = battle.units.find(u => u.team === 1 && u.kind === kind);
		if (!unit || !target) throw new Error('Missing rifleman or target');
		for (const u of battle.units) if (u !== unit && u !== target) u.hp = 0;
		unit.x = target.x = 0;
		unit.z = 190;
		target.z = unit.z - distance;
		unit.y = battle.terrain.ground(unit.x, unit.z);
		target.y = battle.terrain.ground(target.x, target.z);
		target.order = { type: 'hold', point: { x: target.x, z: target.z } };
		target.cool = [20, 20];
		battle.pilot = unit.id;
		const input = battle.control;
		input.weapon = 1;
		input.sights = true;
		input.yaw = yaw;
		input.pitch = Math.atan2(center(target).y - sightOrigin(unit).y, range(unit, target)) + above;
		for (let i = 0; i < 120; i++) world.step(1 / 60);
		input.fire[1] = true;
		world.step(1 / 60);

		const soldier = makeSoldier(piece, livery(false));
		const frame = new Object3D().add(soldier.root);
		frame.rotation.y = -unit.hull;
		soldier.pose(unit, battle.time, 0, true, true);
		const tip = soldier.muzzles[1];
		const shot = battle.shots.find(s => s.owner === unit.id);
		if (!tip || !shot) throw new Error('Missing launcher or missile');
		soldier.seat.place(frame, new Vector3().copy(sightOrigin(unit)), [tip], unit.terrain);
		const axis = tip.getWorldDirection(new Vector3()).negate();
		expect(Math.asin(axis.y)).toBeGreaterThan(unit.pitch);
		expect(new Vector3().copy(shot).sub(shot.launch).angleTo(axis)).toBeLessThan(.001);

		// A slow first frame must show a single bend toward the lock. No segment
		// should kick farther up than the preceding one.
		for (let i = 1; i < ticks; i++) world.step(1 / 60);
		const path = launchPath(unit.terrain, shot, tip, unit);
		let point = tip.getWorldPosition(new Vector3());
		let pitch = Math.asin(axis.y);
		for (let i = 1; i <= ticks; i++) {
			const next = shotPoint(new Vector3(), shot, path, i / 60);
			const slope = Math.atan2(next.y - point.y, range(next, point));
			expect(slope).toBeLessThan(pitch + .001);
			pitch = slope;
			point = next;
		}
		expect(point.distanceTo(shot)).toBeLessThan(.001);
		for (let i = 0; i < 60; i++) world.step(1 / 60);
		expect(battle.effects.some(e => e.type === 'impact' && e.unit === unit.id && e.target === target.id)).toBe(true);
	} finally {
		await world.dispose();
	}
});

test('the Petrel chin gun tracks the sight without blocking it in reverse or banked flight', async function () {
	const unit = await pilot('heli');
	const heli = makeHeli(piece, livery(false));
	const tip = heli.muzzles[0];
	if (!tip) throw new Error('Missing chin gun');
	unit.pitch = minPitch;
	for (const [vz, turn] of [[40, 0], [-25, 1.2]] as const) {
		unit.vz = vz;
		unit.turnRate = turn;
		heli.pose(unit, 0);
		heli.root.updateMatrixWorld();
		const sight = new Vector3(0, Math.sin(unit.pitch), -Math.cos(unit.pitch));
		const ray = new Raycaster(heli.seat.eye.getWorldPosition(new Vector3()), sight);
		expect(ray.intersectObjects([...heli.seat.parts])).toHaveLength(0);
		expect(tip.getWorldDirection(new Vector3()).negate().angleTo(sight)).toBeLessThan(.001);
	}
});
