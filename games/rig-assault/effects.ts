import * as T from 'three';
import { uploadInstances } from './instances';
import { launchPath, shotPoint, type ShotPath } from './shot-path';
import type { Battle, Effect, Position, Shot, Unit, WeaponKind } from './types';
import { clamp } from './sim-space';
import { specs } from './armory';

// Seconds after the fatal hit, torso-local coordinates and blast diameter.
const armorBursts = [
	[.24, -2.8, 0, -1, 3.6],
	[.58, 2.2, 1, 0, 4.7],
	[.91, -1.8, 1.4, 0, 3.8],
	[1.32, 0, 0, -1.6, 6.4],
] as const;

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
		if (e.type === 'collapse') {
			for (let i = 0; i < 21; i++) {
				const direction = i * 2.4, speed = 3 + Math.random() * 7;
				clouds.push({ x: e.x, y: e.y, z: e.z, time, hot: false, size: 2 + Math.random() * 3,
					life: 1 + Math.random(), dx: Math.cos(direction) * speed, dy: Math.random() * 3,
					dz: Math.sin(direction) * speed });
			}
			return;
		}
		if (e.end) streaks.push({ at: time, event: e });
		if (own && e.type === 'fire') return;
		const kill = e.type === 'kill', firing = e.type === 'fire';
		const size = kill ? 11 : (e.kind === 'cannon' || missile(e.kind) ? 4 : e.kind === 'rifle' ? .65 : 2) * (firing ? .52 : 1);
		particles(time, from, size, kill, firing);
	};
	const particles = function (time: number, from: Position, size: number, kill = false, firing = false) {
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
	const paths = new WeakMap<Shot, ShotPath>();
	const tail = new T.Vector3(), head = new T.Vector3();
	const update = function(b: Battle, cockpit: Unit | undefined, torso: (id: number) => T.Group | undefined, muzzle: (id: number, slot: 0 | 1) => T.Object3D | undefined, scopedPilot?: Unit) {
		const hidden = cockpit?.id;
		// The chase-view optic also looks from the soldier's eye, right beside the tube.
		const scopedLauncher = function (e: Effect) {
			return scopedPilot?.kind === 'soldier' && e.unit === scopedPilot.id && e.kind === 'missile';
		};
		// Resolve after posing the camera and models. Never move the simulated hit.
		const origin = function (e: Effect) {
			return e.slot === undefined ? e : muzzle(e.unit, e.slot)?.getWorldPosition(tip) ?? e;
		};
		const tracer = function (kind: WeaponKind, from: Position, to: Position, scale: number) {
			const rocket = missile(kind);
			const radius = rocket ? .205 : kind === 'cannon' ? .17 : .088;
			beam(from, to.x - from.x, to.y - from.y, to.z - from.z, radius * scale,
				rocket ? 0xff6824 : 0xff9e39, 1.65);
		};
		const t = b.time;
		if (last > t || t === 0) { clouds.length = sparks.length = streaks.length = 0; next = 0; }
		// Sample the moving armor once per ignition, even at tactical speed.
		for (const u of b.units) {
			if (u.hp > 0 || t - u.lastHit > 2) continue;
			const body = torso(u.id);
			if (!body) continue;
			for (const [delay, x, y, z, size] of armorBursts) {
				const at = u.lastHit + delay;
				if (last < at && at <= t) particles(t, body.localToWorld(tip.set(x, y, z)), size * specs[u.kind].height / 12);
			}
		}
		last = t;
		bolts.count = points.instanceCount = 0;
		for (const e of b.effects) {
			const own = e.unit === hidden;
			// A blocked muzzle has a zero-length segment at the obstruction.
			if (e.end && e.x === e.end.x && e.y === e.end.y && e.z === e.end.z) continue;
			const from = origin(e);
			if (e.tracerEnd) tracer(e.kind, from, e.tracerEnd, (own || scopedLauncher(e)) && from !== e ? .08 : 1);
			if (e.type === 'kill' && e.target !== undefined && torso(e.target)) particles(t, from, 4);
			else burst(t, e, from, own || e.unit === scopedPilot?.id);
		}
		let alive = 0;
		for (const s of sparks) {
			const age = t - s.at;
			if (age > .54) continue;
			const pos = { x: s.x + s.vx * age, y: s.y + s.vy * age - 16 * age * age, z: s.z + s.vz * age };
			if (pos.y < b.terrain.ground(pos.x, pos.z)) continue;
			beam(pos, -s.vx * .057, (32 * age - s.vy) * .057, -s.vz * .057, .076, 0xff7817, 2 - age * 3);
			sparks[alive++] = s;
		}
		sparks.length = alive;
		for (const s of b.shots) {
			const age = s.initial - s.remaining;
			const firing = b.effects.includes(s.launch);
			let path = paths.get(s);
			if (firing && !path && s.launch.slot !== undefined) {
				const mount = muzzle(s.owner, s.launch.slot);
				if (mount) {
					path = launchPath(b.terrain, s, mount, s.owner === hidden ? cockpit : undefined);
					paths.set(s, path);
				}
			}
			if (path?.cockpit && s.owner !== hidden) path = undefined;
			// A slow frame may contain both a tube launch and the start of the climb.
			const start = firing ? 0 : Math.max(0, age - .025);
			const segments = firing && path?.velocity ? Math.max(1, Math.round(age * 60)) : 1;
			const close = path?.cockpit || scopedLauncher(s.launch);
			const scale = close ? Math.min(1, .08 + start * 8) : 1;
			shotPoint(tail, s, path, start);
			for (let i = 1; i <= segments; i++) {
				const end = start + (age - start) * i / segments;
				shotPoint(head, s, path, end);
				tracer(s.kind, tail, head, scale);
				tail.copy(head);
			}
			if (missile(s.kind) && t > next) {
				const size = close ? Math.min(2.3, .25 + age * 12) : 2.3;
				clouds.push({ x: head.x, y: head.y, z: head.z, time: t, hot: false, size, life: 1.65, dx: 2, dy: 1, dz: 0 });
			}
		}
		if (t > next) {
			next = t + .033;
			for (const u of b.units) {
				if (u.kind === 'soldier' || u.kind === 'heli' || (u.hp > 0 ? Math.abs(u.speed) < 6 : u.kind !== 'turret')) continue;
				if (Math.random() > .34) continue;
				clouds.push({ x: u.x, y: b.terrain.ground(u.x, u.z) + 1, z: u.z, time: t, hot: false,
					size: Math.max(1.6, specs[u.kind].height * .28), life: u.hp ? .8 : 4, dx: 2, dy: u.hp ? 1.8 : 6, dz: 0 });
			}
			for (const wreck of b.terrain.wrecks) {
				if (wreck.collapsedAt !== null) continue;
				const { integrity, parts } = wreck;
				const critical = integrity <= .2;
				if (Math.random() < (critical ? .24 : .12)) {
					const { x, z, top } = parts.find(p => p.top === wreck.top) ?? wreck;
					clouds.push({ x, y: top - 1, z, time: t, hot: false, size: Math.max(1.6, wreck.r * .65),
						life: 3, dx: 2, dy: 5, dz: 0 });
				}
				if (integrity <= .5 && Math.random() < (critical ? .19 : .025)) {
					const { x, z, top } = parts[Math.floor(Math.random() * parts.length)] ?? wreck;
					particles(t, { x, y: top, z }, critical ? 2.5 : 1.25);
				}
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
