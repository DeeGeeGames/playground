import * as T from 'three';
import { blade, boss, height, radius, type Point, type Round, type Run } from './combat';
import type { createMech } from './mech';

const aqua = 0x28fff0, danger = 0xff164b, yellow = 0xffdd58;
const vec = function (p: Point, y: number) { return new T.Vector3(p.x, y, p.z); };
type Particle = {p: T.Vector3, v: T.Vector3, size: number, color: number, life: number, ttl: number};
type Ray = {a: T.Vector3, b: T.Vector3, width: number, tint: number, life: number};
export const createEffects = function (scene: T.Scene, camera: T.Camera) {
	const groups: T.InstancedMesh<T.BufferGeometry, T.MeshBasicMaterial>[] = [];
	const batch = function (shape: T.BufferGeometry, count: number, opacity = 1) {
		const mesh = new T.InstancedMesh(shape, new T.MeshBasicMaterial({
			transparent: opacity < 1, opacity, depthWrite: opacity === 1, side: T.DoubleSide,
		}), count);
		mesh.frustumCulled = false;
		groups.push(mesh);
		scene.add(mesh);
		return mesh;
	};
	const disc = new T.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
	const shadow = batch(disc, 256, .39), zones = batch(disc, 128, .24);
	const hoops = batch(new T.RingGeometry(.946, 1, 64).rotateX(-Math.PI / 2), 512);
	const bits = batch(new T.OctahedronGeometry(1), 2200);
	const streaks = batch(new T.BoxGeometry(1, 1, 1), 1600);
	const haze = batch(new T.IcosahedronGeometry(1), 500, .32);
	const pose = new T.Object3D(), tint = new T.Color();
	const instance = function (mesh: T.InstancedMesh, p: Point, y: number, color: number, w: number, h = w, d = w, toward?: T.Vector3) {
		if (mesh.count >= mesh.instanceMatrix.count) return;
		pose.position.set(p.x, y, p.z);
		pose.rotation.set(0, 0, 0);
		if (toward) pose.lookAt(toward);
		pose.scale.set(w, h, d);
		pose.updateMatrix();
		mesh.setMatrixAt(mesh.count, pose.matrix);
		mesh.setColorAt(mesh.count++, tint.setHex(color));
	};
	const beam = function (a: T.Vector3, b: T.Vector3, width: number, color: number) {
		// Long rearward streaks and smoke mustn't clip across the chase lens.
		if (new T.Line3(a, b).closestPointToPoint(camera.position, true, new T.Vector3()).distanceToSquared(camera.position) < 6.25) return;
		const mid = a.clone().lerp(b, .5);
		instance(streaks, mid, mid.y, color, width, width, a.distanceTo(b) + width * .3, b);
	};
	const shade = function (at: Point, r: number) {
		instance(shadow, at, .044, 0x29102b, r, 1, r * .81);
		instance(shadow, {x: at.x + r * .6, z: at.z + r * .25}, .043, 0x29102b, r * 1.45, 1, r * .89);
	};
	let particles: Particle[] = [], rays: Ray[] = [];
	let ripples: {at: Point, size: number, life: number}[] = [];
	const trails = new Map<Round, {launch: T.Vector3, path: T.Vector3[]}>();
	const puff = function (p: T.Vector3, v: T.Vector3, color: number, size: number, life: number) {
		particles.push({p, v, color, life, ttl: life, size});
	};
	const blast = function (p: T.Vector3, size: number, count: number, cold: boolean) {
		for (let i = 0; i < count; i++) {
			const v = new T.Vector3().randomDirection().multiplyScalar((.3 + Math.random()) * 7 * size);
			const color = cold ? (i % 2 ? aqua : 0xffffff) : i % 3 === 0 ? 0xff5924 : yellow;
			puff(p.clone(), v, color, size * (.13 + Math.random() * .35), .14 + Math.random() * .28);
		}
	};
	const reset = function () {
		trails.clear();
		particles = [];
		rays = [];
		ripples = [];
	};
	const update = function (s: Run, dt: number, mech: ReturnType<typeof createMech>, showroom: boolean) {
		for (const g of groups) g.count = 0;
		const p = mech.root.position;
		shade(p, showroom ? 1.76 : s.rig.frame === 'pup' ? 1.1 : 1.62);
		for (const e of s.foes) {
			shade(e, e.r);
			if (e.wind > 0) {
				instance(bits, e, height(e) + .6, danger, .6 + .12 * Math.sin(s.time * 30));
				if (e.kind === 'ram') beam(vec(e, .1), vec(e.aim, .1), .3, danger);
			}
			if (boss(e) && e.pulse < 1.65) {
				const size = e.pulse <= 0 ? -23 * e.pulse : e.r + e.pulse * 3;
				instance(hoops, e, .36, danger, size + .6);
				instance(hoops, e, .57, 0xffefff, size + .25);
				instance(hoops, e, .81, danger, size);
			}
		}
		for (const [i, d] of s.drops.entries()) {
			const cell = d.kind === 'cell', r = cell ? .28 : .54;
			const y = .63 + .14 * Math.sin(i * 3.1 + s.time * 4);
			const color = cell ? aqua : d.kind === 'magnet' ? 0xd470ff : d.kind === 'repair' ? 0x69ff40 : yellow;
			instance(bits, d, y, color, r, r * 1.5, r);
			instance(hoops, d, .1, color, r * 1.35);
			if (!cell) {
				instance(hoops, d, y, 0xffffff, .69);
				instance(streaks, d, 1.6, color, .06, 2.4, .06);
			}
		}
		if (s.shield > 0) {
			for (let i = 0; i < 5; i++) instance(hoops, p, .4 + i * .55, aqua, 3.1 - i * .15);
		}
		if (s.rig.guns.some(g => g.id === 'drone') && !showroom) {
			for (let i = 0; i < 2; i++) {
				const pos = blade(p, s.time, i);
				instance(bits, pos, 1, 0x11263e, 1.1, .48, 1.1);
				instance(hoops, pos, 1, aqua, 1.32);
				instance(hoops, pos, 1.17, 0xffffff, .99);
				for (let k = 0; k < 7; k++) {
					const v = blade(p, s.time - k * .015, i);
					instance(bits, v, 1, aqua, .55 - k * .07, .16, .55 - k * .07);
				}
			}
		}
		if (s.moving && dt > 0 && !showroom) {
			for (const side of [-1, 1]) {
				const at = vec(p, .27);
				at.x += side * .58;
				puff(at, new T.Vector3(Math.random() - .5, 1, Math.random() - .5), 0, .5 + Math.random() * .4, .47);
				if (s.boost > 0) puff(vec(at, 1.4), new T.Vector3(), aqua, .85, .26);
			}
		}
		for (const event of s.events) {
			const {at, y, size, slot, weapon, to, kind} = event;
			if (kind === 'shot' && slot !== undefined && to) {
				if (slot >= 0) mech.fire(slot);
				if (weapon === 'rocket' || weapon === 'salvo') continue;
				const arc = weapon === 'arc', rail = weapon === 'rail';
				let a = slot === -1 ? vec(at, 1.6) : mech.muzzle(slot);
				const end = vec(to, y);
				const count = arc ? 8 : 1;
				for (let i = 1; i <= count; i++) {
					const b = a.clone().lerp(end, 1 / (count + 1 - i));
					if (i < count) b.addScaledVector(new T.Vector3().randomDirection(), .52);
					rays.push({a, b, tint: rail ? aqua : arc ? 0xb895ff : yellow, width: rail ? .29 : arc ? .14 : .073, life: rail ? .21 : .105});
					a = b;
				}
			} else if (kind === 'shock') ripples.push({at, size, life: .32});
			else blast(vec(at, y), size, kind === 'spark' ? 5 : 22, kind === 'boost' || kind === 'heal');
		}
		s.events.length = 0;
		for (const round of trails.keys()) if (!s.rounds.includes(round)) trails.delete(round);
		for (const r of s.rounds) {
			const launch = trails.get(r)?.launch ?? (r.target
				? mech.muzzle(s.rig.guns.findIndex(g => g.id === r.kind)) : vec(r.from, r.y));
			const trail = trails.get(r)?.path ?? [launch];
			const color = r.target ? yellow : danger;
			const head = vec(r, r.y);
			if (r.target) {
				const delta = launch.clone().sub(vec(r.from, 2.2));
				head.addScaledVector(delta, (1 - r.age / r.duration) ** 2);
			}
			if (dt > 0) {
				trail.push(head);
				if (trail.length > 24) trail.shift();
				trails.set(r, {launch, path: trail});
				if (r.target) puff(head.clone(), new T.Vector3(0, .75, 0), 0, .27, .4);
			}
			if (!r.target) {
				instance(zones, r.end, .1, danger, radius(r));
				instance(hoops, r.end, .14, danger, radius(r));
				instance(hoops, r.end, .17, 0xffe7d6, (1 - r.age / r.duration) * radius(r));
			}
			if (head.distanceToSquared(camera.position) > 6.25) instance(bits, head, head.y, r.target ? 0xffffff : danger, r.target ? .31 : .55);
			for (let i = 1; i < trail.length; i++) {
				const a = trail[i - 1], b = trail[i];
				if (!a || !b) continue;
				beam(a, b, .19 * i / trail.length, i < trail.length - 4 && r.target ? 0xfff5dc : color);
			}
		}
		for (const ray of rays) {
			beam(ray.a, ray.b, ray.width * Math.min(1, ray.life * 12), ray.tint);
			ray.life -= dt;
		}
		for (const wave of ripples) {
			instance(hoops, wave.at, .32, aqua, wave.size * (1 - (wave.life / .32) ** 3));
			wave.life -= dt;
		}
		for (const spark of particles) {
			const {p, v, color, size, life, ttl} = spark;
			p.addScaledVector(v, dt);
			if (color) v.y -= dt * 15;
			if (p.distanceToSquared(camera.position) > 6.25) instance(color ? bits : haze, p, p.y, color || 0xffecd2, size * life / ttl);
			spark.life -= dt;
		}
		rays = rays.filter(r => r.life > 0);
		ripples = ripples.filter(r => r.life > 0);
		particles = particles.filter(r => r.life > 0);
		for (const mesh of groups) {
			mesh.instanceMatrix.needsUpdate = true;
			if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
		}
	};
	const dispose = function () {
		for (const mesh of groups) {
			mesh.geometry.dispose();
			mesh.material.dispose();
			mesh.dispose();
		}
	};
	return {update, dispose, reset};
};
