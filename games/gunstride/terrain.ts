import * as THREE from 'three';
import { obstacles } from './types';
import { landingPad, paintSand, sandGrain, sandSize } from './terrain-sand';
import { makeSky } from './terrain-sky';

const tau = 2 * Math.PI;
const steel = 0x39435a, slate = 0x5a667c, shell = 0xf4e4c0, oxide = 0xd44b2d;
const cube = new THREE.BoxGeometry().toNonIndexed().getAttribute('position');

// Bake each static assembly into a single draw with per-face colors.
const batch = function() {
	const xyz: number[] = [], colors: number[] = [];
	const color = new THREE.Color();
	const v = new THREE.Vector3();
	const vertex = function(p: THREE.Vector3) {
		xyz.push(p.x, p.y, p.z);
		colors.push(color.r, color.g, color.b);
	};
	const tri = function(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, tint: number) {
		color.setHex(tint);
		vertex(a);
		vertex(b);
		vertex(c);
	};
	const box = function(x: number, y: number, z: number, w: number, h: number, d: number,
		tint: number, yaw = 0, roll = 0, pitch = 0) {
		const transform = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
		transform.scale(new THREE.Vector3(w, h, d)).setPosition(x, y, z);
		color.setHex(tint);
		for (let i = 0; i < cube.count; i++) vertex(v.fromBufferAttribute(cube, i).applyMatrix4(transform));
	};
	const geometry = function() {
		const geo = new THREE.BufferGeometry();
		geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
		geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
		geo.computeVertexNormals();
		return geo;
	};
	return { tri, box, geometry };
};

type Assembly = ReturnType<typeof batch>;

// Exposed strata have a shared, irregular footprint and differently eroded edges.
const sandstone = function(land: Assembly, random: () => number,
	x: number, z: number, r: number, height: number, layers: boolean) {
	const count = layers ? 9 : 5;
	const offset = random() * tau;
	const profile = Array.from({ length: count }, function(_, i) {
		const a = offset + i * tau / count;
		const radius = r * (0.76 + random() * 0.36);
		return new THREE.Vector3(radius * Math.sin(a), random() * 0.09, radius * Math.cos(a));
	});
	const rim = function(elevation: number, scale: number) {
		const dx = r * elevation * 0.16;
		return profile.map(function(p) {
			const s = scale + random() * 0.05;
			return new THREE.Vector3(x + p.x * s + dx, height * (elevation + p.y - 0.055), z + p.z * s);
		});
	};
	let lower = rim(-0.05, 1.1);
	const layer = function(y: number, width: number, tint: number) {
		const upper = rim(y, width);
		for (const [i, a] of lower.entries()) {
			const j = (i + 1) % count;
			const b = lower[j], c = upper[j], d = upper[i];
			if (!b || !c || !d) continue;
			land.tri(a, b, c, tint);
			land.tri(a, c, d, tint);
		}
		lower = upper;
	};
	if (layers) {
		layer(0.26, 0.80, 0xb25e45);
		layer(0.34, 0.76, 0xd17d4b);
		layer(0.60, 0.66, 0xad4931);
		layer(0.64, 0.67, 0xf49559);
		layer(0.85, 0.59, 0xb25138);
		layer(0.87, 0.65, 0x8f412d);
	}
	layer(1, layers ? 0.57 : 0.47, layers ? 0xca6740 : 0xb46040);
	const peak = new THREE.Vector3(x, height, z);
	for (const [i, point] of lower.entries()) {
		const next = lower[(i + 1) % count];
		if (next) land.tri(peak, point, next, 0xf1a261);
	}
};

const brokenRing = function(land: Assembly) {
	const pitch = 0.65, yaw = -0.21;
	const tilt = new THREE.Euler(pitch, yaw, 0, 'YXZ');
	// Parts of the outer skin have fallen away, exposing the longerons.
	for (let i = -17; i <= 17; i++) {
		const a = i * tau / 72;
		const panel = function(r: number, depth: number, w: number, h: number, d: number, color: number) {
			const p = new THREE.Vector3(-Math.sin(a) * r, Math.cos(a) * r, depth).applyEuler(tilt);
			land.box(p.x + 14, p.y - 3, p.z - 158, w, h, d, color, yaw, a, pitch);
		};
		panel(82, 0, 7.35, 6, 9, steel);
		panel(77.5, 3.7, 7, 1.45, 1.25, slate);
		panel(77.5, -3.7, 7, 1.45, 1.25, slate);
		panel(78, 0, 0.95, 4, 8, steel);
		if (i === 6 || i === 7 || i === -12 || i === 16) continue;
		panel(84, 0, 7.05, 5.75, 10.2, i % 5 === 0 ? oxide : 0x9ba6a9);
		panel(84.9, 4.6, 6.5, 1.8, 1.6, shell);
		panel(80, 4.65, 5.25, 0.46, 0.75, 0xff9e45);
		if (i % 4 === 0) {
			panel(83, 0, 2.1, 11, 11, slate);
			panel(91, 3.7, 0.56, 5, 0.55, steel);
		}
	}
};

const turbineBlades = function() {
	const rotor = batch();
	for (let i = 0; i < 3; i++) {
		const a = i * tau / 3;
		const blade = function(r: number, w: number, length: number, tint: number) {
			rotor.box(-Math.sin(a) * r, Math.cos(a) * r, 0, w, length, 0.36, tint, 0, a);
		};
		blade(1.2, 0.7, 2.4, steel);
		blade(4.2, 1.4, 5.2, shell);
		blade(8.3, 1.0, 3, shell);
		blade(10.6, 0.88, 1.6, oxide);
		blade(11.9, 0.71, 1, shell);
	}
	rotor.box(0, 0, 0, 2.3, 2.3, 1.7, oxide);
	return rotor.geometry();
};

const skyline = function(land: Assembly, random: () => number) {
	brokenRing(land);
	for (let i = 0; i < 56; i++) {
		const a = i * tau / 56;
		const distance = 128 + random() * 76;
		const x = Math.sin(a) * distance, z = Math.cos(a) * distance;
		const r = 14 + random() * 20, h = 6 + random() ** 2 * (z < -100 ? 20 : 53);
		sandstone(land, random, x, z, r, h, true);
		sandstone(land, random, x + r * 0.52, z + r * 0.37, r * 0.63, h * 0.78, false);
	}
	return Array.from({ length: 12 }, function(_, i) {
		const a = (Math.floor(i / 3) + 0.054 + i % 3 * 0.117) * Math.PI / 2;
		const d = 115 + random() * 10;
		const x = Math.sin(a) * d, z = Math.cos(a) * d, y = 23 + random() * 12;
		land.box(x, y / 2, z, 1.24, y, 1.24, shell, a);
		land.box(x, 3, z, 1.6, 6, 1.6, oxide, a);
		land.box(x, y, z, 2.5, 2.5, 5, shell, a);
		return { x: x - Math.sin(a) * 3, y, z: z - Math.cos(a) * 3, a, spin: random() * tau };
	});
};

const cranes = function(land: Assembly, random: () => number) {
	for (let i = 0; i < 30; i++) {
		if (i % 5 === 1 || i % 5 === 4) continue;
		const a = i * tau / 30;
		const x = Math.sin(a) * 112, z = Math.cos(a) * 112;
		const h = 6 + random() * 11;
		const block = function(side: number, y: number, offset: number, w: number, height: number, depth: number, tint: number) {
			land.box(x + Math.cos(a) * side - Math.sin(a) * offset, y, z - Math.sin(a) * side - Math.cos(a) * offset,
				w, height, depth, tint, a);
		};
		block(0, 1.5, 0, 10, 3, 10, steel);
		for (const side of [-3, 3]) {
			block(side, h / 2, 4, 0.78, h, 0.85, steel);
			block(side, h - 2, 4.2, 0.82, 1.3, 0.89, 0xfab73f);
		}
		for (let y = 2; y < h - 2; y += 2.8) {
			block(0, y, 4.12, 5, 0.85, 0.34, 0x26293b);
			block(-0.9, y + 0.26, 4.3, 2.4, 0.14, 0.09, 0xff9d3b);
		}
		block(-5.4, h * 0.31, 1, 4.2, h * 0.62, 5.2, 0x85564a);
		block(-5.4, h * 0.62, 1, 4.5, 0.7, 5.8, steel);
		block(5.4, 1.5, 1, 4.2, 3, 5.2, oxide);
		land.box(x, h / 2, z, 7, h, 8, slate, a);
		land.box(x, h - 1, z, 8, 1.1, 9, oxide, a);
		land.box(x, h + 1, z, 5, 3, 5, steel, a);
		land.box(x, h + 4, z, 0.27, 7, 0.27, steel, a);
		if (i % 3 === 0) {
			land.box(x, h + 4, z, 1, 14, 1, steel, a);
			land.box(x, h + 10, z, 20, 1.3, 1.1, oxide, a);
			block(7, h + 6, 0, 0.16, 8, 0.16, steel);
			block(7, h + 2, 0, 1, 1.4, 1, oxide);
			block(-8, h + 9, 0, 3.5, 3, 2, steel);
			block(0, h + 10, 0, 1.7, 3, 1.7, steel);
			land.box(x + 2.4 * Math.cos(a), h + 7.6, z - 2.4 * Math.sin(a), 0.6, 6.7, 0.6, steel, a, -0.78);
		}
	}
};

type Shadow = ReturnType<typeof paintSand>['shadow'];

const scatter = function(land: Assembly, random: () => number, shadow: Shadow) {
	for (const [i, { x, z, r }] of obstacles.entries()) {
		const height = Math.min(3.8, r * 0.71);
		shadow(x, z, r, height);
		sandstone(land, random, x, z, r, height, true);
		if (i % 3 === 0) {
			land.box(x, height * 0.8, z, r * 1.25, 1.6, 2.1, steel, i, -0.26);
			land.box(x, height * 0.85, z, r * 0.76, 1.67, 2.31, oxide, i, -0.26);
			land.box(x, height * 0.85, z, 0.4, 1.72, 2.38, shell, i, -0.26);
		}
		for (let n = 0; n < 10; n++) {
			const a = random() * tau, size = Math.min(0.75, r * (0.07 + 0.21 * random()));
			const dx = x + r * Math.sin(a), dz = z + r * Math.cos(a);
			sandstone(land, random, dx, dz, size, size * 0.78, false);
			shadow(dx, dz, size, size);
		}
	}
	for (let i = 0; i < 860; i++) {
		const a = random() * tau, d = 8 + Math.sqrt(random()) * 92;
		const x = Math.sin(a) * d, z = Math.cos(a) * d;
		const s = 0.08 + random() * 0.3;
		shadow(x, z, i % 11 === 0 && i % 4 ? 0.67 : s, s * 0.7);
		if (i % 4 === 0) {
			const root = new THREE.Vector3(x, 0, z);
			for (let n = 0; n < 8; n++) {
				const angle = n * 2.39;
				const end = new THREE.Vector3(x + Math.cos(angle) * s * 1.4, s * (0.6 + random()), z + Math.sin(angle) * s * 1.4);
				const base = new THREE.Vector3(x + s * Math.sin(angle) * 0.65, 0, z - s * Math.cos(angle) * 0.65);
				const color = n % 2 ? 0xfeb446 : 0xb2712b;
				land.tri(root, base, end, color);
				land.tri(base, root, end, color);
			}
		} else if (i % 11 === 0) {
			land.box(x, 0, z, 1.4, 0.41, 0.7, steel, a, 0.12);
			land.box(x, 0, z, 0.85, 0.45, 0.77, 0xb66a3b, a, 0.12);
		} else sandstone(land, random, x, z, s, s * 0.52, false);
	}
};

const perimeter = function(land: Assembly, shadow: Shadow) {
	const signals = batch();
	for (let i = 0; i < 90; i++) {
		const a = i * tau / 90, x = 90 * Math.sin(a), z = 90 * Math.cos(a);
		land.box(x, 0.03, z, 6.32, 0.08, 0.46, steel, a);
		signals.box(x, 0.09, z, 5.92, 0.08, 0.25, 0xff4417, a);
		if (i % 2) continue;
		land.box(x, 0.92, z, 0.76, 1.84, 0.76, steel, a);
		land.box(x, 0.6, z, 0.83, 0.25, 0.83, oxide, a);
		signals.box(x, 1.66, z, 0.82, 0.47, 0.82, 0xff8b20, a);
		shadow(x, z, 0.5, 1.8);
	}
	return signals;
};

const sceneryRandom = function(initial: number) {
	let seed = initial;
	return function() {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	};
};

export const createTerrain = function(scene: THREE.Scene) {
	const world = new THREE.Group();
	scene.add(world);
	const paint = sceneryRandom(73041);
	const sky = makeSky(paint);
	const oldFog = scene.fog;
	scene.fog = new THREE.Fog(0xffddb4, 34, 222);
	const sun = new THREE.DirectionalLight(0xffe4b9, 3.15);
	sun.position.set(-10, 10, -6);
	const fill = new THREE.DirectionalLight(0xd8e8ff, 1.12);
	fill.position.set(4, 2, 7);
	world.add(sun, fill, new THREE.HemisphereLight(0xcae2ff, 0xefa7a0, 1.62), sky.mesh);

	const { texture, shadow } = paintSand(paint);
	const padMap = landingPad(paint);
	const grain = sandGrain(paint);
	const floor = new THREE.Mesh(new THREE.PlaneGeometry(sandSize, sandSize), new THREE.MeshBasicMaterial({
		map: texture, lightMap: grain, lightMapIntensity: Math.PI * 255 / 187,
	}));
	floor.rotation.x = -Math.PI / 2;
	const plain = new THREE.Mesh(new THREE.PlaneGeometry(660, 660), new THREE.MeshBasicMaterial({ color: 0xe0aa73 }));
	plain.position.y = -0.1;
	plain.rotation.x = -Math.PI / 2;
	const pad = new THREE.Mesh(new THREE.CircleGeometry(8, 64), new THREE.MeshBasicMaterial({ map: padMap }));
	pad.position.y = 0.012;
	pad.rotation.x = -Math.PI / 2;
	world.add(floor, plain, pad);

	// Keep the arrangement independent of the painted detail.
	const random = sceneryRandom(2782357889);
	const land = batch();
	const material = new THREE.MeshLambertMaterial({ vertexColors: true });
	const towers = skyline(land, random);
	cranes(land, random);
	scatter(land, random, shadow);
	const signals = perimeter(land, shadow);
	const lamps = new THREE.MeshBasicMaterial({ vertexColors: true });
	const scenery = new THREE.Mesh(land.geometry(), material);
	const boundary = new THREE.Mesh(signals.geometry(), lamps);
	const rotors = new THREE.InstancedMesh(turbineBlades(), material, towers.length);
	rotors.frustumCulled = false;
	world.add(scenery, boundary, rotors);
	const matrix = new THREE.Matrix4(), rotation = new THREE.Euler(0, 0, 0, 'YXZ');
	return {
		update(dt: number, time: number) {
			sky.advance(dt);
			lamps.color.setScalar(1.3 + 0.55 * Math.sin(time * 5));
			for (const [i, tower] of towers.entries()) {
				tower.spin += dt * (0.28 + 0.08 * (i % 3));
				rotation.set(0, tower.a, tower.spin);
				rotors.setMatrixAt(i, matrix.makeRotationFromEuler(rotation).setPosition(tower.x, tower.y, tower.z));
			}
			rotors.instanceMatrix.needsUpdate = true;
		},
		dispose() {
			scene.remove(world);
			scene.fog = oldFog;
			sky.dispose();
			texture.dispose();
			grain.dispose();
			padMap.dispose();
			rotors.dispose();
			rotors.geometry.dispose();
			for (const item of [sky.mesh, plain, floor, pad, scenery, boundary]) {
				item.geometry.dispose();
				item.material.dispose();
			}
		},
	};
};
