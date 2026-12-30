import { expect, test } from 'bun:test';
import { Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { hardpoint } from './cockpit-weapons';
import { launchPath, shotPoint } from './shot-path';
import type { Shot } from './types';

test('a tracer stays on the muzzle-to-sight line across frames and continues smoothly past a miss', function () {
	// The world launcher is high and wide of the cockpit pod. This rocket
	// crosses the sight at (0, 50, -16) after 100 ms and misses the target.
	const shot: Shot = {
		kind: 'rockets', team: 0, owner: 1, initial: 1.5, remaining: 1.375, convergenceTime: .1,
		launch: { type: 'fire', kind: 'rockets', unit: 1, team: 0, slot: 1, x: -4.8, y: 51.8, z: -2.8 },
		x: 1.2, y: 49.55, z: -19.3, vx: 48, vy: -18, vz: -132,
	};
	const pod = new Object3D();
	const start = pod.position.set(-.45, 49.81, -1).clone();
	const path = launchPath(shot, pod, { vx: 0, vz: 0 });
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
		kind: 'missile', team: 0, owner: 1, initial: 5, remaining: 4.91, convergenceTime: .125,
		launch: { type: 'fire', kind: 'missile', unit: 1, team: 0, slot: 1, x: -1.5, y: 4.4, z: -1.8 },
		x: 1, y: 4.7, z: -11.3, vx: 26, vy: -8, vz: -106,
	};
	const tube = new Object3D();
	tube.position.set(-.45, 4.21, -1);
	tube.rotation.x = .15;
	const path = launchPath(shot, tube, { vx: 0, vz: 0 });
	const exit = shotPoint(new Vector3(), shot, path, 1 / 60).sub(tube.position);
	expect(exit.angleTo(new Vector3(0, 0, -1).applyQuaternion(tube.quaternion))).toBeLessThan(.001);
	expect(shotPoint(new Vector3(), shot, path, .09).distanceTo(shot)).toBeLessThan(.001);
});

test('a cockpit LRM climbs straight above its tube until it clears the view', function () {
	const round = function (age: number, range: number): Shot {
		return {
			kind: 'lrm', team: 0, owner: 1, initial: 5, remaining: 5 - age, convergenceTime: range / 140,
			launch: { type: 'fire', kind: 'lrm', unit: 1, team: 0, slot: 0, x: 3.7, y: 0, z: -2.6 },
			x: 3.7, y: 112 * age, z: -2.6 - 84 * age, vx: 0, vy: 112, vz: -84,
		};
	};
	const material = new MeshBasicMaterial();
	const pod = hardpoint('lancer', 'lrm', 1, material, function (x, y, z) {
		const glow = new Mesh(new PlaneGeometry(), material);
		glow.position.set(x, y, z);
		return { glow, light() {} };
	});
	const frame = new Object3D();
	frame.add(pod.anchor);
	pod.pose(1, 0, 0, new Quaternion());
	for (const { aspect, vx, range } of [{ aspect: 16 / 9, vx: 12, range: 8 }, { aspect: 9 / 16, vx: 0, range: 140 }]) {
		const camera = new PerspectiveCamera(66, aspect);
		camera.add(frame);
		const half = Math.tan(camera.fov * Math.PI / 360);
		frame.scale.set(.41 * half * aspect, .41 * half, .41);
		const path = launchPath(round(1 / 60, range), pod.glow, { vx, vz: 0 });
		const tip = pod.glow.getWorldPosition(new Vector3()).project(camera);
		for (const tick of [1, 2, 3]) {
			const age = tick / 60;
			camera.position.x = vx * (age - 1 / 60);
			camera.updateMatrixWorld();
			const current = round(age, range);
			const tail = shotPoint(new Vector3(), current, path, Math.max(0, age - .025)).project(camera);
			const head = shotPoint(new Vector3(), current, path, age);
			if (tick === 3) {
				expect(tail.y).toBeGreaterThan(1);
				if (range === 8) expect(head.distanceTo(current)).toBeLessThan(.001);
				continue;
			}
			head.project(camera);
			expect(Math.abs(tail.x - tip.x)).toBeLessThan(.01);
			expect(Math.abs(head.x - tip.x)).toBeLessThan(.01);
			expect(head.y).toBeGreaterThan(tail.y);
			if (tick === 2) expect(head.y).toBeGreaterThan(1);
		}
	}
});
