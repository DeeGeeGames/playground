import * as T from 'three';
import { altitude, clamp, entry, type Ground } from './flight';
import { triangles } from './geometry';
import { delay, strikeInterval, type Burst, type Game, type Launch } from './simulation';
import type { buildShip } from './ship';

const mint = 0x55ffff;
const gold = 0xff9626;
const violet = 0xb346ff;
const ice = 0xffcbff;
const white = 0xfffee5;
const hot = 0xff4111;
const additive = { transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false };
const v = function (x: number, y: number, z: number) { return new T.Vector3(x, y, z); };

const crawler = function () {
	const { face, geometry } = triangles();
	for (const s of [-1, 1]) {
		const brow = v(s * 0.55, 0.78, 0.35);
		const back = v(0, 0.94, -0.65);
		const jaw = v(0, 0.21, 0.7);
		face(0x160f20, brow, back, v(0, 1.19, 0.29));
		face(0x320f25, brow, jaw, v(0, 1.25, 0.29));
		face(0x100c19, jaw, back, brow);
		face(0xfd3313, brow, v(0, 0.6, 0.68), v(0, 1.06, 0.55));
		face(0xff5316, brow, back, v(s * 0.14, 1.26, -0.15));
		face(0x1d1321, brow, v(s * 0.51, 0.32, 0.07), v(s * 0.87, 1.57, -0.39));
		for (const z of [-0.44, 0.26]) {
			face(0x150e1f, brow, v(s * 0.32, 0.45, z), v(s * 1.13, 0, z + 0.52));
		}
	}
	return geometry();
};

const flare = function () {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 96;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Missing particle canvas');
	const gradient = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
	gradient.addColorStop(0, '#fff');
	gradient.addColorStop(0.12, '#ffffffa0');
	gradient.addColorStop(0.3, '#ffffff40');
	gradient.addColorStop(0.65, '#ffffff0d');
	gradient.addColorStop(1, '#ffffff00');
	ctx.fillStyle = gradient;
	ctx.fillRect(0, 0, 96, 96);
	return new T.CanvasTexture(canvas);
};

export const createEffects = function (scene: T.Scene, game: Game, ship: ReturnType<typeof buildShip>) {
	const { battle, sight } = game;
	const map = flare();
	const batches: T.InstancedMesh[] = [];
	const batch = function (geometry: T.BufferGeometry, material: T.Material, count: number) {
		const mesh = new T.InstancedMesh(geometry, material, count);
		mesh.frustumCulled = false;
		mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
		mesh.count = 0;
		batches.push(mesh);
		scene.add(mesh);
		return mesh;
	};
	const horde = batch(crawler(), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }), 5600);
	const shadows = batch(new T.CircleGeometry(1, 6).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x292138 }), 5600);
	const sparks = batch(new T.BoxGeometry(), new T.MeshBasicMaterial(additive), 3500);
	const rings = batch(new T.RingGeometry(0.93, 1, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial(additive), 200);
	const lights = batch(new T.PlaneGeometry(), new T.MeshBasicMaterial({ ...additive, map }), 7100);
	const blasts = batch(new T.IcosahedronGeometry(1), new T.MeshBasicMaterial({ fog: false }), 590);
	const smoke = batch(new T.IcosahedronGeometry(1), new T.MeshBasicMaterial({ transparent: true, opacity: 0.36, depthWrite: false }), 520);
	const dummy = new T.Object3D();
	const color = new T.Color();
	const add = function (mesh: T.InstancedMesh, tint?: number, energy = 1) {
		if (mesh.count >= mesh.instanceMatrix.count) return;
		dummy.updateMatrix();
		mesh.setMatrixAt(mesh.count, dummy.matrix);
		if (tint !== undefined) mesh.setColorAt(mesh.count, color.setHex(tint).multiplyScalar(energy));
		mesh.count++;
	};
	const glow = function (x: number, y: number, z: number, size: number, tint: number, energy = 1) {
		dummy.position.set(x, y, z);
		dummy.scale.setScalar(size);
		dummy.quaternion.copy(sight.camera.quaternion);
		add(lights, tint, energy);
	};
	const ring = function (p: Ground, size: number, tint: number, energy = 1) {
		dummy.position.set(p.x, 0.32, p.z);
		dummy.scale.setScalar(size);
		dummy.rotation.set(0, 0, 0);
		add(rings, tint, energy);
	};
	const direction = new T.Vector3();
	const forward = v(0, 0, 1);
	const streak = function (a: T.Vector3, b: T.Vector3, width: number, tint: number, energy = 1) {
		direction.subVectors(b, a);
		const d = direction.length();
		if (d < 0.001) return;
		dummy.position.lerpVectors(a, b, 0.5);
		dummy.scale.set(width, width, d);
		dummy.quaternion.setFromUnitVectors(forward, direction.divideScalar(d));
		add(sparks, tint, energy);
	};
	const ash = function (t: number) {
		const { x, z } = sight.camera.position;
		for (let i = 0; i < 260; i++) {
			const age = (t * 0.23 + i * 0.618) % 1;
			const a = v(x + ((i * 57.4) % 168) - 84 + age * 11, 2 + age * 34, z - (i * 4.27) % 104);
			const b = v(a.x + 0.08, a.y + (i % 5) * 0.06, a.z);
			const power = Math.sin(age * Math.PI) * 0.71;
			streak(a, b, 0.054, gold, power);
			glow(a.x, a.y, a.z, 1.33, hot, power * 0.47);
		}
	};
	const swarm = function (t: number, title: boolean) {
		for (const { components: { runner } } of game.enemies()) {
			const { seed, rush, x } = runner;
			const z = runner.z + (title ? (t * 4 + seed) % 7 : 0);
			if (z > sight.camera.position.z + 4) continue;
			const size = (rush ? 1.19 : 0.8) + 0.23 * (seed % 1);
			const bob = Math.sin(seed + t * 21);
			dummy.position.set(x, 0.05 + 0.09 * bob, z);
			dummy.rotation.set(0.07 * bob, 0.2 * Math.sin(t * 5 + seed), 0.13 * bob);
			dummy.scale.setScalar(size);
			add(horde);
			dummy.rotation.set(0, -0.34, 0);
			dummy.position.set(x - 0.23, 0.025, z + 0.54);
			dummy.scale.set(size * 0.85, 1, size * 1.37);
			add(shadows);
			glow(x, 0.92 * size, z + 0.62, size * 2.75, rush ? 0xff6418 : 0xff1610, (rush ? 0.91 : 0.57) * clamp((z - entry) / 42, 0, 1));
		}
	};
	const gunfire = function (t: number, title: boolean) {
		const start = new T.Vector3();
		const point = title ? { x: 12 * Math.sin(t * 1.26), z: -25 } : battle.target;
		const end = v(point.x, 0.8, point.z);
		ship.engines.forEach(function (jet, i) {
			jet.getWorldPosition(start);
			const power = Math.sin(43 * t + i) * 0.14 + (battle.boost ? 1.5 : 1);
			glow(start.x, start.y, start.z, 4.7, 0x009dff, power * 1.3);
			glow(start.x, start.y, start.z, 2.6, mint, power);
			const tail = jet.localToWorld(v(0, -0.47, power * 1.55));
			streak(start, tail, 0.12, mint, 0.65);
		});
		ship.mains.forEach(function (barrel, i) {
			barrel.getWorldPosition(start);
			glow(start.x, start.y, start.z, 3.25 + Math.sin(t * 85 + i * 3), gold);
			streak(start, end, 0.056, gold, 0.39);
			for (let j = 0; j < 6; j++) {
				const f = (t * 9 + j + i * 0.5) % 6 / 6;
				const b = end.clone();
				b.x += Math.sin(t * 55 + i + j) * 1.3;
				b.z += Math.cos(t * 60 + j) * 1.3;
				streak(start.clone().lerp(b, f), start.clone().lerp(b, f + 0.073), 0.115, j % 2 ? 0xffb220 : white);
			}
		});
		ship.mounts.forEach(function ({ muzzle }, i) {
			const gun = battle.turrets[i];
			if (!gun || (!title && t - gun.last > 0.09)) return;
			muzzle.getWorldPosition(start);
			const p = title ? { x: i * 18 - 13, z: -19 } : gun.point;
			streak(start, v(p.x, 0.7, p.z), 0.09, mint);
			glow(start.x, start.y, start.z, 2, mint);
			glow(p.x, 0.7, p.z, 6, mint);
		});
		glow(point.x, 0.64, point.z, 11, gold);
	};
	const detonate = function (burst: Burst, t: number) {
		const { x, z, kind } = burst;
		const age = t - burst.time;
		const replay = kind === 'barrage';
		const small = kind === 'kill' || kind === 'primary' || kind === 'shoulder';
		const radius = replay ? 6.4 : small ? (kind === 'kill' ? 1.2 : 2.5) : 4.7;
		const life = 1 - age / (small ? 0.3 : 0.85);
		if (life <= 0) return;
		const heat = replay ? violet : kind === 'shoulder' ? mint : kind === 'breach' ? 0xff1016 : hot;
		const size = radius * (1 - life ** 5 + 0.26);
		const y = size * 0.76;
		if (!small) {
			ring(burst, size * 1.62, replay ? ice : gold, life * 0.88);
			for (let i = 0; i < 5; i++) {
				const a = i * 2.4 + x;
				dummy.position.set(x + Math.cos(a) * size * 0.52, y * (i % 2 + 0.56), z + Math.sin(a) * size * 0.52);
				dummy.rotation.set(x + i, age * 2, a);
				dummy.scale.setScalar(size * life * 0.69);
				add(blasts, i % 2 && life > 0.64 ? (replay ? ice : gold) : heat, life * life);
				dummy.position.y += age * 5;
				dummy.scale.setScalar(size * (1 - life) * life * 2.4);
				add(smoke, 0x312437);
			}
			glow(x, y + size * 0.3, z + size, size * 5.5, heat, life * life * (replay ? 1.23 : 1.65));
			glow(x, y, z + size, size * 3.3, replay ? ice : gold, life * life * (replay ? 0.88 : 1.45));
		} else glow(x, 0.64, z, 4 * radius * life, heat);
		for (let i = 0; i < (small ? 3 : 17); i++) {
			const a = i * 2.39 + x;
			const rise = (1 + Math.cos(i * 17 + z) * 0.66) * life * 2.7;
			const tip = v(Math.sin(a), rise, Math.cos(a)).multiplyScalar(size);
			const base = v(x, 0.22, z);
			streak(tip.clone().multiplyScalar(0.74).add(base), tip.add(base), small ? 0.082 : 0.17, replay ? ice : gold, life);
		}
	};
	const flight = function (shot: Launch, t: number) {
		if (t < shot.time) return;
		const f = (t - shot.time) / (shot.hit - shot.time);
		const missile = shot.kind === 'missile';
		const { origin, point } = shot;
		const at = function (u: number) {
			const arc = Math.sin(u * Math.PI);
			return v(origin.x + (point.x - origin.x) * u + (missile ? shot.side * 9 * arc : 0),
				altitude * (1 - u) + (missile ? 12 * arc : 2 * arc), origin.z + (point.z - origin.z) * u);
		};
		const p = at(f);
		glow(p.x, p.y, p.z, missile ? 4 : 6, missile ? mint : gold);
		let last = p;
		for (let i = 1; i < 10; i++) {
			const next = at(Math.max(0, f - i * 0.042));
			streak(last, next, 0.15, missile ? 0xabfaff : gold, 1 - i / 10);
			last = next;
		}
	};
	const paint = function (t: number) {
		const sweep = battle.sweep;
		if (!sweep) return;
		sweep.points.forEach(function (p, i) {
			if (i < sweep.next) return;
			const previous = sweep.points[i - 1];
			const until = sweep.armed + delay + i * strikeInterval - t;
			const y = 1.68 + 0.22 * Math.sin(t * 8 + i);
			const here = v(p.x, y, p.z);
			if (previous && i > sweep.next) streak(v(previous.x, y, previous.z), here, 0.3, ice);
			ring(p, until < 0.5 ? 4.4 : 2.1, violet);
			streak(here, v(p.x, 0, p.z), 0.28, ice);
			glow(p.x, y, p.z, 10, violet);
			if (until < 0.36) {
				const height = 0.5 + until * 125;
				streak(v(p.x, height, p.z), v(p.x, height + 18, p.z), 0.57, ice);
				glow(p.x, height, p.z, 9, violet);
			}
		});
	};
	const draw = function (t: number, title: boolean) {
		for (const mesh of batches) mesh.count = 0;
		ash(t);
		swarm(t, title);
		gunfire(t, title);
		if (title) {
			for (let i = 0; i < 6; i++) {
				const age = (t + i * 0.16) % 1.1;
				detonate({ x: 17 - 7 * i, z: -23 - i * 2, kind: 'bomb', time: t - age }, t);
			}
		} else {
			paint(t);
			for (const shot of battle.launches) flight(shot, t);
			for (const hit of battle.bursts) detonate(hit, t);
		}
		for (const mesh of batches) {
			mesh.instanceMatrix.needsUpdate = true;
			if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
		}
	};
	return { draw, map };
};
