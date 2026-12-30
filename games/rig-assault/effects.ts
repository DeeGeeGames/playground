import * as T from 'three';
import { uploadInstances } from './instances';
import type { Battle, Effect, Position, WeaponKind } from './types';
import { clamp } from './sim-space';
import { ground } from './terrain';
import { specs } from './armory';

type Cloud = Position & { time: number; life: number; size: number; hot: boolean; dx: number; dy: number; dz: number };
const missile = function(kind: string) { return kind === 'lrm' || kind === 'missile' || kind === 'rockets'; };

export const battlefieldEffects = function(scene: T.Scene) {
	const capacity = 2300;
	const clouds: Cloud[] = [];
	const sparks: (Position & { at: number; vx: number; vy: number; vz: number })[] = [];
	const streaks: { at: number; event: Effect }[] = [];
	const body = new T.Object3D();
	const color = new T.Color();
	const axis = new T.Vector3(0, 1, 0);
	const toward = new T.Vector3();
	const bolts = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 5), new T.MeshBasicMaterial({
		transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false,
	}), 1200);
	bolts.frustumCulled = false;
	bolts.instanceMatrix.setUsage(T.DynamicDrawUsage);
	// Use the colored shader from the start, before the first round is fired.
	bolts.setColorAt(0, color);
	bolts.instanceColor?.setUsage(T.DynamicDrawUsage);
	const beam = function(p: Position, dx: number, dy: number, dz: number, r: number, tint: number, power: number) {
		if (bolts.count >= bolts.instanceMatrix.count) return;
		toward.set(dx, dy, dz);
		body.position.set(p.x + dx * .5, p.y + dy * .5, p.z + dz * .5);
		body.scale.set(r, toward.length(), r);
		body.quaternion.setFromUnitVectors(axis, toward.normalize());
		body.updateMatrix();
		bolts.setColorAt(bolts.count, color.setHex(tint).multiplyScalar(power));
		bolts.setMatrixAt(bolts.count++, body.matrix);
	};
	const points = new T.InstancedBufferGeometry();
	const quad = new T.PlaneGeometry(2, 2);
	points.setAttribute('position', quad.getAttribute('position'));
	points.setIndex(quad.index);
	const centers = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage);
	const colors = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage);
	points.setAttribute('place', centers);
	points.setAttribute('tint', colors);
	const smoke = new T.Mesh(points, new T.ShaderMaterial({
		depthWrite: false, transparent: true,
		vertexShader: `
			attribute vec4 place, tint;
			varying vec4 shade;
			varying vec2 offset;
			void main() {
				shade=tint; offset=position.xy;
				vec4 p=modelViewMatrix*vec4(place.xyz,1.);
				p.xy+=offset*place.w;
				gl_Position=projectionMatrix*p;
			}`,
		fragmentShader: `
			varying vec4 shade;
			varying vec2 offset;
			void main() {
				float f=max(0.,1.-dot(offset,offset));
				gl_FragColor=vec4(shade.rgb,min(1.,shade.a*f*f));
				#include <colorspace_fragment>
			}`,
	}));
	smoke.frustumCulled = false;
	scene.add(bolts, smoke);
	const burst = function(time: number, e: Effect, from: Position, own: boolean) {
		if (e.type === 'capture') return;
		if (e.end) streaks.push({ at: time, event: e });
		if (own && e.type === 'fire') return;
		const kill = e.type === 'kill', firing = e.type === 'fire';
		const size = kill ? 11 : (e.kind === 'cannon' || missile(e.kind) ? 4 : e.kind === 'rifle' ? .65 : 2) * (firing ? .52 : 1);
		if (kill || !firing && size > 1) {
			for (let i = 0; i < (kill ? 22 : 5); i++) {
				const velocity = kill ? 42 : 23;
				sparks.push({ x: from.x, y: from.y, z: from.z, at: time, vx: (Math.random() - .5) * velocity,
					vy: 2 + Math.random() * velocity * .56, vz: (Math.random() - .5) * velocity });
			}
		}
		for (let i = 0; i < (kill ? 26 : firing ? 2 : 6); i++) {
			const hot = i % 2 === 0;
			const velocity = i ? size * 2 : 0;
			clouds.push({
				x: from.x, y: from.y, z: from.z, time, hot, size: size * (i ? .45 + Math.random() * .6 : 1.5),
				life: (kill ? .9 : firing ? .12 : .26) * (hot ? 1 : 4) * (.8 + Math.random() * .4),
				dx: (Math.random() - .5) * velocity, dz: (Math.random() - .5) * velocity, dy: Math.random() * velocity,
			});
		}
	};
	let last = 0;
	let next = 0;
	const tip = new T.Vector3();
	const update = function(b: Battle, hidden: number | null, muzzle: (id: number, slot: 0 | 1) => T.Object3D | undefined, scopedPilot?: number) {
		// Resolve after posing the camera and models. Never move the simulated hit.
		const origin = function (e: Effect) {
			return e.slot === undefined ? e : muzzle(e.unit, e.slot)?.getWorldPosition(tip) ?? e;
		};
		const tracer = function (kind: WeaponKind, from: Position, to: Position, cockpit: boolean) {
			const rocket = missile(kind);
			const radius = rocket ? .205 : kind === 'cannon' ? .17 : .088;
			beam(from, to.x - from.x, to.y - from.y, to.z - from.z, cockpit ? radius * .08 : radius,
				rocket ? 0xff6824 : 0xff9e39, 1.65);
		};
		const t = b.time;
		if (last > t || t === 0) { clouds.length = sparks.length = streaks.length = 0; next = 0; }
		last = t;
		bolts.count = points.instanceCount = 0;
		for (const e of b.effects) {
			const own = e.unit === hidden;
			// A blocked muzzle has a zero-length segment at the obstruction.
			if (e.end && e.x === e.end.x && e.y === e.end.y && e.z === e.end.z) continue;
			const from = origin(e);
			if (e.tracerEnd) tracer(e.kind, from, e.tracerEnd, own && from !== e);
			burst(t, e, from, own || e.unit === scopedPilot);
		}
		let alive = 0;
		for (const s of sparks) {
			const age = t - s.at;
			if (age > .54) continue;
			const pos = { x: s.x + s.vx * age, y: s.y + s.vy * age - 16 * age * age, z: s.z + s.vz * age };
			if (pos.y < ground(pos.x, pos.z)) continue;
			beam(pos, -s.vx * .057, (32 * age - s.vy) * .057, -s.vz * .057, .076, 0xff7817, 2 - age * 3);
			sparks[alive++] = s;
		}
		sparks.length = alive;
		for (const s of b.shots) {
			const rocket = missile(s.kind);
			// Include the launch even when several fixed steps ran between frames.
			if (s.initial - s.remaining <= .025 || b.effects.includes(s.launch)) {
				const from = origin(s.launch);
				tracer(s.kind, from, s, s.owner === hidden && from !== s.launch);
			} else {
				tracer(s.kind, s, { x: s.x - s.vx * .025, y: s.y - s.vy * .025, z: s.z - s.vz * .025 }, false);
			}
			if (rocket && t > next) clouds.push({ x: s.x, y: s.y, z: s.z, time: t, hot: false, size: 2.3, life: 1.65, dx: 2, dy: 1, dz: 0 });
		}
		if (t > next) {
			next = t + .033;
			for (const u of b.units) {
				const size = specs[u.kind].height;
				if (u.kind === 'soldier' || u.kind === 'heli' || u.hp > 0 && Math.abs(u.speed) < 6) continue;
				if (Math.random() > .34) continue;
				clouds.push({ x: u.x, y: ground(u.x, u.z) + 1, z: u.z, time: t,
					hot: false, size: Math.max(1.6, size * .28), life: u.hp ? .8 : 4, dx: 2, dy: u.hp ? 1.8 : 6, dz: 0 });
			}
		}
		while (streaks[0] && t - streaks[0].at > .14) streaks.shift();
		for (const { at, event: e } of streaks) {
			if (!e.end) continue;
			const from = origin(e);
			// The cockpit sits close to the lens, and zoom magnifies the world beam.
			const width = e.unit !== hidden ? 1 : from === e ? .14 : .042;
			const f = (1 - (t - at) / .14) * width;
			for (const r of [1.3, .34]) beam(from, e.end.x - from.x, e.end.y - from.y, e.end.z - from.z, r * f,
				e.team === 0 ? 0x51ddff : 0xff4c24, r > 1 ? .3 : 3);
		}
		let n = 0;
		for (const c of clouds) {
			const dt = t - c.time, f = dt / c.life;
			if (f >= 1 || n >= capacity) continue;
			clouds[n] = c;
			centers.setXYZW(n, c.x + c.dx * dt, c.y + c.dy * dt, c.z + c.dz * dt, c.size * (.6 + f * 1.9));
			const fade = clamp(1 - f, 0, 1);
			if (c.hot) colors.setXYZW(n, 1, .13 + fade ** 4 * .74, fade ** 6 * .5, fade * 1.7);
			else if (c.life > 2) colors.setXYZW(n, .054, .049, .046, fade * .84);
			else colors.setXYZW(n, .52, .43, .33, fade * .5);
			n++;
		}
		points.instanceCount = clouds.length = n;
		uploadInstances(centers, n);
		uploadInstances(colors, n);
		uploadInstances(bolts.instanceMatrix, bolts.count);
		uploadInstances(bolts.instanceColor, bolts.count);
	};
	return update;
};
