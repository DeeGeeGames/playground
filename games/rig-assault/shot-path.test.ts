import { expect, test } from 'bun:test';
import { Object3D, Vector3 } from 'three';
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
	const path = launchPath(shot, pod, true);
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
	const path = launchPath(shot, tube, true);
	const exit = shotPoint(new Vector3(), shot, path, 1 / 60).sub(tube.position);
	expect(exit.angleTo(new Vector3(0, 0, -1).applyQuaternion(tube.quaternion))).toBeLessThan(.001);
	expect(shotPoint(new Vector3(), shot, path, .09).distanceTo(shot)).toBeLessThan(.001);
});
