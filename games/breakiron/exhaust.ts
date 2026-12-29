import * as T from 'three';
import type { Event, Shot, Unit } from './battle';
import { clamp, lerp, type Point } from './spatial';

// Bake turbulent opacity once. Rotated copies can share one draw per blend mode.
const plume = function (glow: boolean) {
	const n = 96;
	const data = new Uint8Array(n * n * 4);
	const noise = Float32Array.from({ length: 64 * 64 }, () => Math.random());
	const sample = function (x: number, y: number) {
		const a = Math.floor(x), b = Math.floor(y);
		const cell = function (i: number, j: number) { return noise[i % 64 + (j % 64) * 64] ?? 0; };
		return lerp(lerp(cell(a, b), cell(a + 1, b), x - a), lerp(cell(a, b + 1), cell(a + 1, b + 1), x - a), y - b);
	};
	for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
		const i = (x + y * n) * 4;
		const r = Math.hypot(x - n / 2, y - n / 2) / (n / 2);
		let turbulence = 0;
		for (let f = 1; f <= 16; f *= 2) turbulence += (sample(x * f / 15, y * f / 15) - .45) / f;
		const alpha = glow ? Math.pow(Math.max(0, 1 - r), 4.5) : clamp((1 - r + turbulence * .43) * 1.6, 0, 1) * clamp(2 - r * 2, 0, 1);
		data[i] = data[i + 1] = data[i + 2] = glow ? 255 : clamp(177 + turbulence * 120, 60, 255);
		data[i + 3] = alpha * 255;
	}
	const map = new T.DataTexture(data, n, n);
	map.magFilter = map.minFilter = T.LinearFilter;
	map.needsUpdate = true;
	return map;
};

const sprites = function (scene: T.Scene, camera: T.Camera, glow: boolean) {
	const map = plume(glow);
	const shape = new T.PlaneGeometry();
	const alpha = new T.InstancedBufferAttribute(new Float32Array(480), 1);
	shape.setAttribute('fade', alpha);
	const mat = new T.MeshBasicMaterial({ map, depthWrite: false, transparent: true,
		blending: glow ? T.AdditiveBlending : T.NormalBlending });
	mat.onBeforeCompile = function (shader) {
		shader.vertexShader = 'attribute float fade; varying float opacityFactor;\n' + shader.vertexShader
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nopacityFactor = fade;');
		shader.fragmentShader = 'varying float opacityFactor;\n' + shader.fragmentShader
			.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= opacityFactor;');
	};
	const mesh = new T.InstancedMesh(shape, mat, alpha.count);
	mesh.frustumCulled = false;
	mesh.renderOrder = glow ? 4 : 3;
	const m = new T.Object3D(), ink = new T.Color();
	scene.add(mesh);
	let count = 0;
	return {
		draw(p: Point, size: number, color: number, opacity: number, rotation = 0) {
			if (count >= alpha.count) return;
			m.position.set(p.x, p.y, p.z);
			m.quaternion.copy(camera.quaternion);
			m.rotateZ(rotation);
			m.scale.set(size, size, 1);
			m.updateMatrix();
			alpha.setX(count, opacity);
			mesh.setMatrixAt(count, m.matrix);
			mesh.setColorAt(count++, ink.setHex(color));
		},
		flush() {
			mesh.count = count;
			mesh.instanceMatrix.needsUpdate = alpha.needsUpdate = true;
			if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
			count = 0;
		},
		dispose() { map.dispose(); mat.dispose(); shape.dispose(); mesh.dispose(); },
	};
};

interface Puff extends Point {
	age: number; life: number; size: number;
	lift: number; seed: number; color: number; fire: boolean;
}

export const createExhaust = function (scene: T.Scene, camera: T.Camera) {
	const smoke = sprites(scene, camera, false), glow = sprites(scene, camera, true);
	const live: Puff[] = [];
	const puff = function (p: Point, size: number, life: number, lift: number, color: number, fire = false) {
		if (live.length >= 360) return;
		live.push({ x: p.x, y: p.y, z: p.z, age: 0, life, size, lift, color, seed: Math.random() * 6.28, fire });
	};
	return {
		cue(e: Event) {
			if (e.kind === 'boom') {
				for (let n = 0; n < 9; n++) {
					const radius = e.size * (1.1 + Math.random() * .8);
					puff(e.at, radius, .83 + Math.random() * 1.6, 2 + Math.random() * 5, 0x302c26, true);
				}
			} else if (e.kind === 'launch' || e.kind === 'hit' || e.kind === 'spark') {
				puff(e.at, e.size * 1.9, .44, 1.6, 0x716758, true);
			} else if (e.kind === 'step' || e.kind === 'jump') {
				puff(e.at, e.size * 3.1, .76, 1.15, 0xac9277);
			}
		},
		render(dt: number, shots: Shot[], units: Unit[]) {
			for (const s of shots) {
				const missile = s.gun === 'hunter' || s.gun === 'sworn' || s.gun === 'breach' || s.gun === 'wire';
				const flame = s.gun === 'torch' || s.gun === 'flux';
				if ((missile || flame) && Math.random() < dt * 23) puff(s, flame ? 2.3 : 1.1, .57, .8, 0xb2a697, flame);
				glow.draw(s, missile ? 3.4 : 2, s.hostile ? 0xff6735 : 0xffc573, .78);
			}
			for (const u of units) {
				if (u.hp < u.data.hp * .32 && Math.random() < dt * 10) {
					puff({ x: u.x, y: u.center.y + 1, z: u.z }, u.size * 3, 1.8, 4, 0x2f2c29);
				}
				if (u.jet && Math.random() < dt * 16) puff(u, u.size * 2, .65, -.75, 0xa69c8b);
			}
			for (let n = live.length - 1; n >= 0; n--) {
				const p = live[n];
				if (!p) continue;
				p.age += dt;
				const t = p.age / p.life;
				if (t >= 1) { live.splice(n, 1); continue; }
				const drift = (.1 + .56 * Math.sqrt(t)) * p.size;
				const pos = { x: p.x + Math.sin(p.seed) * drift + p.age * 1.3, y: p.y + p.age * p.lift, z: p.z + Math.cos(p.seed) * drift };
				smoke.draw(pos, p.size * (.45 + 1.1 * t), p.color, .55 * (1 - t), p.seed + t * .65);
				if (p.fire && t < .38) glow.draw(pos, p.size * 2.8, t < .12 ? 0xffb354 : 0xfa500b, 1 - t / .38);
			}
			smoke.flush();
			glow.flush();
		},
		clear() { live.length = 0; smoke.flush(); glow.flush(); },
		dispose() { smoke.dispose(); glow.dispose(); },
	};
};
