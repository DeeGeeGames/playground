import { expect, test } from 'bun:test';
import { Mesh, Vector3 } from 'three';
import { Battle, defaults, inRange } from './battle';
import { step } from './combat';
import type { Controls } from './input';
import { makeMap } from './maps';
import { buildRig } from './models';
import { detour, obstruction, pushOut } from './spatial';

const advance = function (b: Battle, frames: number, input: Partial<Controls>) {
	const controls = {
		moveX: 0, moveY: 0, aimX: 0, aimY: 0, boost: false, board: false, fire: false, focus: false,
		cycle: 0, system: false, turn: false, ...input,
	};
	for (let n = 0; n < frames; n++) step(b, controls, 1 / 60);
};

test('a rig pushed against the Copper Wash rock still steers around it, while a roof graze passes clear', function () {
	const blocks = makeMap(0);
	const rig = { x: -32, y: 0, z: -72 };
	pushOut(rig, 1.85, blocks);
	const goal = { ...rig, z: -52 };
	expect(obstruction(rig, goal, blocks, 1.85).t).toBe(0);
	expect(detour(rig, goal, blocks, 1.85)).toBeDefined();
	const shot = { x: -45, y: 15, z: -92 };
	expect(obstruction(shot, { ...shot, z: -52 }, blocks).block).toBeUndefined();
	expect(obstruction(shot, { ...shot, y: 14, z: -52 }, blocks).block).toBeDefined();
});

test('a shot ending exactly on the depot wall travels unobstructed', function () {
	const blocks = makeMap(0);
	const from = { x: 9.6, y: 1, z: -77 };
	expect(obstruction(from, { ...from, x: 16.5 }, blocks).block).toBeUndefined();
	expect(obstruction(from, { ...from, x: 16.51 }, blocks).block?.kind).toBe('depot');
});

test('supporting treads stay planted through a walk, turn, stop and reversal', function () {
	// Sample the actual sole geometry so a slipping ankle or misplaced toe
	// hinge cannot pass by reporting a stationary target to the solver.
	for (const frame of [14, 28, 32, 34, 35]) {
		const b = new Battle({ ...defaults, frame }, 11);
		b.blocks = [];
		b.enemies = [];
		const u = b.player, rig = buildRig(frame, false);
		const samples: { mesh: Mesh; local: Vector3; last: Vector3 }[] = [];
		const world = new Vector3();
		rig.root.updateMatrixWorld(true);
		rig.root.traverse(function (mesh) {
			if (!(mesh instanceof Mesh)) return;
			const vertices = mesh.geometry.getAttribute('position');
			for (let i = 0; i < vertices.count; i++) {
				world.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld);
				if (Math.abs(world.y) < 1e-6) samples.push({
					mesh, local: new Vector3().fromBufferAttribute(vertices, i), last: new Vector3(0, 1, 0),
				});
			}
		});
		let contacts = 0, drift = 0, clearance = 0, floor = 0;
		for (let tick = 0; tick < 192; tick++) {
			advance(b, 1, { moveY: tick < 65 ? .65 : tick < 95 ? 0 : -.7, aimX: tick >= 110 ? .55 : 0 });
			rig.root.position.set(u.x, u.y, u.z);
			rig.root.rotation.y = -u.hip;
			rig.root.scale.setScalar(u.size);
			rig.pose(u.gait, 0, u.hip - u.yaw, u.pitch, 0, 1 / 60);
			rig.root.updateMatrixWorld(true);
			let supported = false;
			for (const { mesh, local, last } of samples) {
				world.copy(local).applyMatrix4(mesh.matrixWorld);
				clearance = Math.max(clearance, world.y);
				floor = Math.min(floor, world.y);
				if (world.y < 1e-6 && last.y < 1e-6) {
					supported = true;
					drift = Math.max(drift, last.distanceTo(world));
				}
				last.copy(world);
			}
			if (supported) contacts++;
		}
		rig.dispose();
		expect(contacts).toBeGreaterThan(30);
		expect(clearance).toBeGreaterThan(.1);
		expect(floor).toBeGreaterThan(-.00001);
		// At lift-off a rolling heel can move a fraction of a millimetre
		// horizontally before leaving the contact tolerance above.
		expect(drift).toBeLessThan(.001);
	}
});

test('holding forward against the arena edge does not produce phantom steps', function () {
	const b = new Battle(defaults, 11);
	b.enemies = [];
	b.player.z = -99;
	advance(b, 90, { moveY: 1 });
	expect(b.events.some(e => e.kind === 'step')).toBe(false);
});

test('heavy walkers keep ground support through quick turns and strafe reversals', function () {
	const maneuvers = [
		{ frame: 24, controls: (tick: number) => ({ turn: tick === 0 }) },
		{ frame: 24, controls: (tick: number) => ({ moveX: tick < 79 ? 1 : -1 }) },
		{ frame: 28, controls: (tick: number) => ({ moveY: 1, turn: tick === 36 }) },
		{ frame: 35, controls: (tick: number) => ({ moveX: .21, moveY: .21, turn: tick === 3 }) },
	];
	for (const { frame, controls } of maneuvers) {
		const b = new Battle({ ...defaults, frame }, 11);
		b.blocks = [];
		b.enemies = [];
		let raised = 0, unsupported = 0;
		for (let tick = 0; tick < 150; tick++) {
			advance(b, 1, controls(tick));
			const lifts = b.player.gait.feet.map(foot => foot.lift);
			raised = Math.max(raised, ...lifts);
			unsupported = Math.max(unsupported, Math.min(...lifts));
		}
		expect(raised).toBeGreaterThan(.1);
		expect(unsupported).toBeLessThan(.01);
	}
});

test('cycling through the same cockpit cannot restore invulnerability or discharge a stored shot', function () {
	const b = new Battle({ ...defaults, frame: 31 }, 11);
	const mech = b.player;
	advance(b, 66, { fire: true });
	expect(mech.charge).toBe(1);
	advance(b, 33, { board: true, fire: true });
	const pilot = b.player;
	expect(pilot.suit).toBe(true);
	pilot.hp = 27;
	advance(b, 6, {});
	advance(b, 34, { board: true });
	advance(b, 2, {});
	expect(b.player).toBe(mech);
	expect(mech.invulnerable).toBeLessThanOrEqual(0);
	expect(mech.heat).toBe(0);
	expect(b.shots.some(shot => shot.source === mech)).toBe(false);
	advance(b, 34, { board: true });
	expect(b.player.suit).toBe(true);
	expect(b.player.hp).toBe(27);
	expect(b.player.invulnerable).toBeLessThanOrEqual(0);
});

test('the first indicated missile lock guides a salvo, then jamming breaks both lock and flight guidance', function () {
	const b = new Battle({ ...defaults, mode: 1, frame: 17, rival: 3 }, 11);
	const rival = b.enemies[0];
	if (!rival) throw Error('Duel needs a rival');
	for (let i = 0; i < 600 && !inRange(b); i++) advance(b, 1, { focus: true });
	expect(inRange(b)).toBe(true);
	advance(b, 1, { focus: true, fire: true });
	const salvo = b.shots.filter(shot => shot.source === b.player);
	expect(salvo.length).toBeGreaterThan(0);
	expect(salvo.every(shot => shot.target === rival)).toBe(true);
	rival.active = 3;
	advance(b, 1, { focus: true });
	expect(inRange(b)).toBe(false);
	expect(salvo.every(shot => !shot.target)).toBe(true);
});
