import * as T from 'three';
import type { Battle, Game } from './simulation';

const additive = { blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false };
const white = 0xfff8cf;
const amber = 0xff7709;
const blue = 0x60dfff;
const red = 0xff2812;

// Different sizes of light blooms share one texture, with a single point
// buffer per size. All positions, including sparks, are in chamber space.
const blooms = function (scene: T.Scene, map: T.Texture, size: number, limit: number) {
	const points = new T.BufferGeometry();
	const positions = new T.BufferAttribute(new Float32Array(limit * 3), 3);
	const colors = new T.BufferAttribute(new Float32Array(limit * 3), 3);
	points.setAttribute('position', positions);
	points.setAttribute('color', colors);
	const cloud = new T.Points(points, new T.PointsMaterial({ ...additive, vertexColors: true, size, map }));
	cloud.frustumCulled = false;
	scene.add(cloud);
	let count = 0;
	const tint = new T.Color();
	return {
		resize(scale: number) { cloud.material.size = size * scale; },
		add(point: T.Vector3, color: number, intensity: number) {
			if (count >= limit) return;
			tint.setHex(color).multiplyScalar(intensity);
			positions.setXYZ(count, point.x, point.y, point.z);
			colors.setXYZ(count++, tint.r, tint.g, tint.b);
		},
		flush() {
			points.setDrawRange(0, count);
			positions.needsUpdate = colors.needsUpdate = true;
			count = 0;
		},
	};
};

const swarmGeometry = function () {
	const vertices: number[] = [];
	const colors: number[] = [];
	const face = function (color: number, ...coords: number[]) {
		vertices.push(...coords);
		const c = new T.Color(color);
		for (let i = 0; i < 3; i++) colors.push(c.r, c.g, c.b);
	};
	for (const s of [-1, 1]) {
		// Faceted black shell, two swept blades, a trailing spine and a hot eye.
		face(0x11131e, 0, -0.34, 0, s * 0.27, 0.12, 0, 0, 0.15, 0.22);
		face(0x813635, 0, 0.15, 0.22, s * 0.27, 0.12, 0, 0, 0.36, -0.12);
		face(0x0a0f1c, 0, 0.1, 0, s * 0.66, 0.38, -0.06, s * 0.32, -0.12, 0.09);
		face(0xba3728, s * 0.32, -0.12, 0.09, s * 0.66, 0.38, -0.06, s * 0.42, -0.07, 0.08);
		face(0x18111d, s * 0.14, 0.19, 0, s * 0.35, 0.84, -0.41, 0, 0.15, 0);
		face(0xff3914, 0, -0.2, 0.19, s * 0.15, 0.05, 0.24, 0, 0.09, 0.25);
	}
	const geometry = new T.BufferGeometry();
	geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
	geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
	return geometry;
};

export const createEffects = function (scene: T.Scene, map: T.Texture) {
	const drones = new T.InstancedMesh(swarmGeometry(),
		new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false }), 3600);
	const trails = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(additive), 2200);
	drones.frustumCulled = trails.frustumCulled = false;
	scene.add(drones, trails);
	const eyes = blooms(scene, map, 3.5, drones.count);
	const fire = blooms(scene, map, 10, 500);
	const flash = blooms(scene, map, 22, 120);
	const temp = new T.Object3D();
	const a = new T.Vector3();
	const b = new T.Vector3();
	const tint = new T.Color();
	const direction = new T.Vector3();
	const showSwarm = function (game: Game, time: number, title: boolean) {
		const scale = 0.55 / Math.tan(T.MathUtils.degToRad(game.sight.camera.fov / 2));
		eyes.resize(scale);
		fire.resize(scale);
		flash.resize(scale);
		let count = 0;
		for (const { components: { drone } } of game.drones()) {
			const { position, size, progress, phase, rig } = drone;
			const attacking = progress > 1;
			const bank = attacking ? -rig.base.x * 0.07 : rig.base.x * 0.025;
			const angle = bank + Math.sin(time * 8 + phase) * 0.42;
			temp.position.copy(position);
			if (title) temp.position.y += Math.cos(time * 2 + phase) * 0.5;
			temp.rotation.set(-0.27, game.battle.angle + Math.cos(time * 5 + phase) * 0.42, angle, 'YXZ');
			temp.scale.setScalar(size * (attacking ? 1.22 : 1));
			temp.updateMatrix();
			drones.setMatrixAt(count++, temp.matrix);
			a.copy(temp.position).z += 0.28;
			eyes.add(a, attacking ? 0xff5735 : red, attacking ? 1.65 : 0.64);
			if (count === drones.instanceMatrix.count) break;
		}
		drones.count = count;
		drones.instanceMatrix.needsUpdate = true;
		eyes.flush();
	};

	let count = 0;
	const streak = function (start: T.Vector3, end: T.Vector3, width: number, color: number, strength: number) {
		if (count >= trails.instanceMatrix.count) return;
		temp.position.lerpVectors(start, end, 0.5);
		temp.scale.set(width, width, start.distanceTo(end));
		temp.lookAt(end);
		temp.updateMatrix();
		trails.setMatrixAt(count, temp.matrix);
		trails.setColorAt(count++, tint.setHex(color).multiplyScalar(strength));
	};

	const trace = function (origin: T.Vector3, target: T.Vector3, time: number, index: number, side: number, spread: boolean) {
		const hero = index === 0;
		const phase = index * 3.85 + side * 1.7;
		const flicker = 0.68 + Math.sin(time * 72 + phase) * 0.26;
		const color = hero ? amber : blue;
		const width = hero ? 0.086 : 0.047;
		const length = origin.distanceTo(target);
		const shots = Math.max(2, Math.ceil(length / (hero ? 4.5 : 6)));
		fire.add(origin, color, flicker * 1.45);
		if (hero) flash.add(origin, amber, flicker * 0.54);
		// A short bright leading flash and discrete rounds moving downrange.
		direction.subVectors(target, origin).normalize();
		b.copy(origin).addScaledVector(direction, flicker * (hero ? 2.3 : 1.15));
		streak(origin, b, width * 3, white, flicker);
		for (let i = 0; i < shots; i++) {
			const u = (i + (time * 17 + phase + 30) % 1) / shots;
			b.lerpVectors(origin, target, u);
			const scatter = hero && spread ? 3 + 1.85 * Math.sin(i * 4 + time * 25) : 0.25;
			b.x += (side * scatter + 0.4 * Math.sin(i * 3 + phase)) * u;
			b.y += 0.35 * u * Math.cos(i + phase);
			a.lerpVectors(b, origin, 0.62 / (u * shots + 0.62));
			streak(a, b, width * 2.6, color, 0.23);
			streak(a, b, width, hero ? white : blue, 0.92);
		}
	};

	const impacts = function (battle: Battle) {
		for (const burst of battle.bursts) {
			const { point, kind } = burst;
			const age = battle.time - burst.time;
			const big = kind === 'collapse';
			const hit = kind === 'player';
			const life = 1 - age / (big ? 0.85 : hit ? 0.42 : 0.25);
			if (life <= 0) continue;
			const color = hit || big ? amber : kind === 'ally' ? blue : red;
			fire.add(point, color, life * life);
			if (big || hit) flash.add(point, color, life ** 5 * (big ? 2 : 0.58));
			const speed = big ? 17 : 7.5;
			for (let i = 0; i < (big ? 60 : hit ? 8 : 3); i++) {
				const theta = i * 2.4 + point.x * 17;
				direction.set(Math.sin(theta), Math.cos(theta) + 0.36, Math.sin(i + point.z)).multiplyScalar(speed * (0.8 + 0.3 * Math.cos(i)));
				b.copy(point).addScaledVector(direction, age);
				b.y -= 12 * age * age;
				a.copy(b).addScaledVector(direction, -0.055);
				streak(a, b, big ? 0.14 : 0.07, i % 3 ? color : white, life);
			}
		}
	};
	const wreck = function (base: T.Vector3, time: number, index: number) {
		a.copy(base).y += 2.6;
		flash.add(a, red, 0.8 + 0.18 * Math.cos(time * 24));
		for (let i = 0; i < 18; i++) {
			const phase = (i * 0.61 + time * 0.68 + index * 0.3) % 1;
			b.copy(base);
			b.x += Math.cos(i * 14) * (0.85 + phase);
			b.y += 2 + phase * (5 + 2 * Math.sin(i));
			b.z += Math.sin(index + i) * 1.3;
			a.copy(b).y += 0.24;
			streak(a, b, 0.085, amber, 1 - phase);
			if (phase < 0.6) fire.add(b, amber, 0.59 - phase);
		}
	};
	const flush = function () {
		fire.flush();
		flash.flush();
		trails.count = count;
		trails.instanceMatrix.needsUpdate = true;
		if (trails.instanceColor) trails.instanceColor.needsUpdate = true;
		count = 0;
	};
	return { showSwarm, trace, impacts, wreck, flush };
};
