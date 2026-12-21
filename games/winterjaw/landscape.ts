import * as THREE from 'three';
import { coast, dune, extent, height, obstacles, pitch, randomStream, smooth, snow, springs, track, width } from './terrain';
import { groundMaterial, rockMaterial, surfaceMap, type SurfaceMap } from './materials';
import { meadow } from './meadow';
import { forest } from './trees';
import { springReflection, waterMaterial } from './water';
import { arch, breadth, distance, edge, fenLevel, lookout, neck, rim } from './world';

export { height, obstacles } from './terrain';

type Vec = [number, number, number];
type Random = () => number;
const tau = Math.PI * 2;
const tint = function(hex: number, gain = 1) {
	return new THREE.Color(hex).multiplyScalar(gain);
};

// Batch by patch of land, not by individual trees or blades of grass.
class Facets {
	private readonly positions: number[] = [];
	private readonly colors: number[] = [];

	face(a: Vec, b: Vec, c: Vec, ca: THREE.Color, cb = ca, cc = ca): void {
		this.positions.push(...a, ...b, ...c);
		this.colors.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
	}

	mesh(material: THREE.Material): THREE.Mesh {
		const geometry = new THREE.BufferGeometry();
		geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
		const packed = new Uint8ClampedArray(this.colors.length);
		for (let i = 0; i < packed.length; i++) packed[i] = (this.colors[i] ?? 0) * 255;
		geometry.setAttribute('color', new THREE.BufferAttribute(packed, 3, true));
		geometry.computeVertexNormals();
		geometry.computeBoundingSphere();
		return new THREE.Mesh(geometry, material);
	}
}

type Ring = { center: Vec; radius: number; color: THREE.Color; roughness?: number };

// Build the weathered edges of boulders, ice and coastal stacks.
const rings = function(batch: Facets, rand: Random, sides: number, levels: Ring[], stretch = 1): void {
	const rotation = rand() * tau;
	let last: { points: Vec[]; color: THREE.Color } | undefined;
	for (const { center: [x, y, z], radius, color, roughness = 0 } of levels) {
		const points: Vec[] = [];
		for (let i = 0; i <= sides; i++) {
			const angle = rotation + tau * i / sides;
			const r = radius * (0.84 + rand() * 0.32);
			const next: Vec = [x + Math.cos(angle) * r, y + r * roughness * (rand() - 0.5), z + Math.sin(angle) * r * stretch];
			const v = i === sides ? points[0] ?? next : next;
			points.push(v);
			const u = points[i - 1];
			const a = last?.points[i - 1];
			const b = last?.points[i];
			if (!last || !u || !a || !b) continue;
			batch.face(a, u, b, last.color, color, last.color);
			if (radius > 0) batch.face(b, u, v, last.color, color, color);
		}
		last = { points, color };
	}
};

const rock = function(batch: Facets, rand: Random, x: number, y: number, z: number, r: number, h: number, ice = 0): void {
	const base = tint(0x4a4351).lerp(tint(0x88604b), dune(x, z)).multiplyScalar(0.72 + rand() * 0.6);
	const cap = base.clone().multiplyScalar(1.8).lerp(tint(0xc0d9eb), ice);
	const dx = (rand() - 0.5) * r;
	if (r < 0.3) {
		rings(batch, rand, 4, [
			{ center: [x, y - r * 0.24, z], radius: r * 1.41, color: base },
			{ center: [x + dx, y + h, z], radius: 0, color: cap },
		]);
		return;
	}
	rings(batch, rand, r > 0.5 ? 12 : 8, [
		{ center: [x, y - 0.44 * r, z], radius: r * 1.17, color: base.clone().multiplyScalar(0.44) },
		{ center: [x, y + h * 0.42, z], radius: r, color: base, roughness: 0.27 },
		{ center: [x + dx, y + h * 0.91, z], radius: 0.61 * r, color: cap, roughness: 0.17 },
		{ center: [x + dx, y + h, z], radius: 0, color: cap },
	], 0.89);
};

// Horizontal beds of pale sandstone and iron-rich rock, eroded into flutes.
const spire = function(batch: Facets, rand: Random, x: number, z: number, r: number, h: number) {
	const y = height(x, z);
	const levels = [
		[-.18, 1.33, 0x492530], [.14, 1.1, 0x8c3829], [.32, .83, 0xd76a35], [.34, .89, 0xf59554],
		[.39, .81, 0x943025], [.67, .7, 0xc95c37], [.71, .78, 0xffb769], [.73, .81, 0xe78847],
		[.83, .65, 0x9d3625], [.96, .68, 0xf89552], [1, .42, 0xefaa6d], [1.01, 0, 0xffc78a],
	] as const;
	rings(batch, rand, 10, levels.map(([rise, scale, color]) => ({
		center: [x + rise * r * .14, y + h * rise, z], radius: r * scale, color: tint(color), roughness: .17,
	})));
};
const arches = function(batch: Facets, rand: Random) {
	for (const x of [arch.x, -228, -327]) {
		for (const sign of [-1, 1]) {
			const y = height(x, sign * 15);
			rings(batch, rand, 11, [
				{ center: [x, y + 9, sign * 15], radius: 3, color: tint(0x742b26) },
				{ center: [x, y + 14, sign * 12], radius: 4, color: tint(0xb14d27) },
				{ center: [x, 21, sign * 9], radius: 4.8, color: tint(0xdb692d) },
				{ center: [x, 22.5, sign * 4], radius: 5.8, color: tint(0xd85c32) },
				{ center: [x, 24, sign * 4], radius: 6.3, color: tint(0xefa867) },
				{ center: [x, 25, sign * 7], radius: 5.7, color: tint(0xcc5931) },
				{ center: [x, y + 23, sign * 13], radius: 4.8, color: tint(0xed7946) },
				{ center: [x, y + 24, sign * 14], radius: 0, color: tint(0xe7ac77) },
			], 1.42);
		}
	}
};
const feature = function(batch: Facets, rand: Random, tree: typeof obstacles[number]): void {
	const { x, z, kind, size: h, radius: r } = tree;
	const y = height(x, z);
	const frost = snow(x, z);
	if (kind === 'spire') spire(batch, rand, x, z, r, h);
	if (kind === 'rock') {
		rock(batch, rand, x, y, z, r, h, frost);
		return;
	}
	if (kind === 'rib') {
		const d = h * tree.side;
		const bone = tint(0xead2af);
		rings(batch, rand, 6, [
			{ center: [x, y - 0.28, z], radius: r * 1.27, color: tint(0x916552) },
			{ center: [x, y + 0.38 * h, z + d * 0.035], radius: r, color: bone },
			{ center: [x, y + 0.74 * h, z - d * 0.09], radius: r * 0.82, color: bone },
			{ center: [x, y + 0.94 * h, z - d * 0.33], radius: r * 0.62, color: bone },
			{ center: [x, y + h, z - d * 0.54], radius: 0, color: tint(0xfff4db) },
		]);
		return;
	}
	if (kind === 'ice') {
		const lean = Math.sign(x) * (0.21 + rand() * 0.49) * r;
		rings(batch, rand, 6, [
			{ center: [x, y - r, z], radius: r * 1.27, color: tint(0x305379) },
			{ center: [x, y + h * 0.51, z], radius: r * 0.78, color: tint(0x6ec7e8), roughness: 1.5 },
			{ center: [x + lean, y + h * 0.83, z], radius: r * 0.52, color: tint(0xabdfed), roughness: 1.1 },
			{ center: [x + lean * 1.84, y + h, z], radius: 0, color: tint(0xfbffff) },
		]);
	}
};

const soil = function(x: number, z: number) {
	const shade = Math.sin(x * 0.125 + z * 0.184) + 0.67 * Math.sin(x * 0.45 - z * 0.31);
	const damp = smooth(-1.6, 1.6, shade);
	const frost = snow(x, z);
	const sand = dune(x, z);
	const path = track(x, z);
	const trail = (1 - smooth(0.34, 2.1, path)) * (0.77 + 0.2 * damp);
	const loam = tint(0x4c5439).lerp(tint(0x96814f), damp)
		.lerp(tint(0x85644a), trail)
		.lerp(tint(0xbddef2).lerp(tint(0xe5eff0), damp).lerp(tint(0x7793af), trail), frost)
		.lerp(tint(0xd6ac75).lerp(tint(0xf1d6a6), damp).lerp(tint(0xba8855), trail), sand)
		.lerp(tint(0x966449), smooth(-9, 0, z - coast(x)));
	const ridge = distance(lookout, { x, z });
	loam.lerp(tint(0x6d6160), 1 - smooth(2.5, 6.7, ridge));
	let cover = (1 - frost) * (1 - sand) * smooth(0, 2.2, path);
	if (Math.abs(x) > rim) {
		const weight = smooth(rim, neck, Math.abs(x));
		const rock = tint(0x9c3d2a).lerp(tint(0xffad56), damp).lerp(tint(0xf29b4d), 1 - smooth(1, 9, Math.abs(z)));
		const moss = tint(0x144254).lerp(tint(0x388378), damp);
		loam.lerp(x < 0 ? rock : moss, weight);
		cover *= 1 - weight * (x < 0 || height(x, z) < fenLevel ? 1 : .45);
	}
	for (const pool of springs) {
		const edge = distance({ x, z }, pool) - pool.radius;
		if (edge >= 2) continue;
		loam.lerp(tint(0x29575b), 1 - smooth(-0.4, 1.6, edge));
		cover *= smooth(-.6, 1.3, edge);
	}
	return { color: loam, cover };
};

const earth = function(ox: number, oz: number, span: number, material: THREE.Material) {
	const batch = new Facets();
	const cover: number[] = [];
	const row = function(x: number) {
		return Array.from({ length: 1 + span / pitch }, function(_, i) {
			const z = oz + i * pitch;
			const point: Vec = [x, height(x, z), z];
			return { point, ...soil(x, z) };
		});
	};
	let left = row(ox);
	for (let x = ox; x < ox + span; x += pitch) {
		const right = row(x + pitch);
		for (let i = 0; i < right.length - 1; i++) {
			const a = left[i];
			const b = right[i];
			const c = left[i + 1];
			const d = right[i + 1];
			if (!a || !b || !c || !d) continue;
			batch.face(a.point, d.point, b.point, a.color, d.color, b.color);
			batch.face(a.point, c.point, d.point, a.color, c.color, d.color);
			cover.push(a.cover, d.cover, b.cover, a.cover, c.cover, d.cover);
		}
		left = right;
	}
	const tile = batch.mesh(material);
	tile.geometry.setAttribute('cover', new THREE.Float32BufferAttribute(cover, 1));
	return tile;
};

const water = function(clock: THREE.Uniform<number>, dusk: THREE.Uniform<number>): THREE.Mesh {
	const batch = new Facets();
	for (const pool of springs) {
		const center: Vec = [pool.x, pool.level, pool.z];
		const rim = function(angle: number): Vec {
			const r = pool.radius + 0.58;
			return [pool.x + Math.cos(angle) * r, pool.level, pool.z + Math.sin(angle) * r];
		};
		const edge = tint(0x54a9a2);
		for (let i = 0; i < 32; i++) {
			batch.face(center, rim(tau * (i + 1) / 32), rim(tau * i / 32), tint(0x096777), edge, edge);
		}
	}
	const poolA: Vec = [neck, fenLevel, -95], poolB: Vec = [width, fenLevel, -95];
	const poolC: Vec = [width, fenLevel, 95], poolD: Vec = [neck, fenLevel, 95];
	batch.face(poolA, poolD, poolB, tint(0x194489), tint(0x18a4bb), tint(0x1987a3));
	batch.face(poolB, poolD, poolC, tint(0x1987a3), tint(0x18a4bb), tint(0x443bbb));
	const sea = function(x: number, t: number): Vec {
		return [x, 0, coast(x) - 3 + t];
	};
	const turquoise = tint(0x379d97);
	const blue = tint(0x175a81);
	for (let x = -300; x < 300; x += 2) {
		for (let i = 0; i < 2; i++) {
			const a = i === 0 ? 0 : 26;
			const b = i === 0 ? 26 : 180;
			const upper = i === 0 ? turquoise : blue;
			batch.face(sea(x, a), sea(x, b), sea(x + 2, a), upper, blue, upper);
			batch.face(sea(x + 2, a), sea(x, b), sea(x + 2, b), upper, blue, blue);
		}
	}
	return batch.mesh(waterMaterial(clock, dusk));
};

// Wrecked cliffs and stacks between the shore and the open ocean.
const skerries = function(batch: Facets, rand: Random): void {
	for (let i = 0; i < 11; i++) {
		const x = -195 + 39 * i;
		const z = 202 + 34 * rand();
		const rise = 5 + 21 * rand();
		for (let j = 0; j < 5; j++) {
			rock(batch, rand, x - 13 + rand() * 26, 0, z + 14 * rand(), 2 + 7 * rand(), rise * (0.16 + rand()));
		}
	}
	// The basalt arch off the middle strand.
	for (const sign of [-1, 1]) {
		const shale = tint(0x734f44);
		const rust = tint(0xb97954);
		rings(batch, rand, 9, [
			{ center: [13 * sign, -3, 207], radius: 8.1, color: tint(0x392f3c) },
			{ center: [12 * sign, 8, 207], radius: 4.5, color: shale, roughness: 0.7 },
			{ center: [9 * sign, 14, 205], radius: 5.8, color: shale },
			{ center: [5 * sign, 19, 204], radius: 7.9, color: rust, roughness: 0.19 },
			{ center: [6 * sign, 20, 204], radius: 0, color: tint(0x928257) },
		]);
	}
	// A broken rim of cliffs beyond the traversable map.
	const bluff = function(x: number, z: number, h: number) {
		const y = height(x, z);
		const ice = snow(x, z);
		const shade = tint(0x68535a).lerp(tint(0x5b7494), ice);
		const crest = tint(0xa3866b).lerp(tint(0xdcecf8), ice);
		rings(batch, rand, 9, [
			{ center: [x, y - 7, z], radius: 15, color: shade },
			{ center: [x, y + h * 0.24, z], radius: 12, color: shade, roughness: 0.84 },
			{ center: [x, y + h * 0.45, z], radius: 13, color: crest, roughness: 0.34 },
			{ center: [x, y + h * 0.74, z], radius: 8, color: shade, roughness: 0.67 },
			{ center: [x, y + h, z], radius: 0, color: crest },
		]);
	};
	for (let i = -205; i <= 205; i += 11) {
		bluff(i, -202, 3 + rand() * 7.5);
		if (i > 173 || Math.abs(i) < 21) continue;
		for (const side of [-1, 1]) {
			bluff(192 * side, i, 12 + rand() * 12);
		}
	}
	arches(batch, rand);
	for (let i = -88; i <= 88; i += 9) {
		bluff(edge + 11, i, 8 + 20 * rand());
		spire(batch, rand, -edge - 10, i, 11, 20 + 28 * rand());
	}
	for (let x = 192; x < width; x += 9) {
		for (const side of [-1, 1]) {
			bluff(x, side * (breadth + 12), 8 + 20 * rand());
			spire(batch, rand, -x, side * (breadth + 10), 11, 18 + 27 * rand());
		}
	}
};

const scree = function(batch: Facets, rand: Random, x0: number, z0: number, span: number) {
	for (let i = 0; i < span * span * .36; i++) {
		const x = x0 + rand() * span, z = z0 + rand() * span;
		if (z > coast(x)) continue;
		const radius = .022 + rand() ** 3 * (track(x, z) < 1.6 ? .083 : .16);
		rock(batch, rand, x, height(x, z) - .003, z, radius, radius * (.26 + .38 * rand()), snow(x, z));
	}
	for (const spring of springs) {
		if (spring.x < x0 || spring.x >= x0 + span || spring.z < z0 || spring.z >= z0 + span) continue;
		for (let i = 0; i < 110; i++) {
			const angle = rand() * tau;
			const r = spring.radius + 1.25 * rand() - .95;
			const x = spring.x + r * Math.cos(angle), z = spring.z + r * Math.sin(angle);
			const radius = .04 + rand() ** 3 * .4 * (.69 + .33 * Math.sin(angle * 5));
			rock(batch, rand, x, height(x, z) - .01, z, radius, radius * (.4 + .5 * rand()), snow(x, z));
		}
	}
};

export const landscape = function(stone: SurfaceMap) {
	const rand = randomStream(644);
	const root = new THREE.Group();
	const focus = new THREE.Vector3();
	const clock = new THREE.Uniform(0);
	const woodland = forest();
	const grasses = meadow();
	const dusk = new THREE.Uniform(0);
	const reflection = springReflection(clock);
	const sea = water(clock, dusk);
	const stacks = new Facets();
	skerries(stacks, rand);
	const loam = surfaceMap('loam');
	const grass = surfaceMap('grass');
	const land = groundMaterial(stone, loam, grass);
	const cliffs = rockMaterial(stone, focus);
	const rubble = rockMaterial(stone);
	const islands = stacks.mesh(rubble);
	root.add(sea, reflection.mirror, islands, woodland.root, grasses.root);
	const meshes = [sea, islands];
	const tiles: { x: number; z: number; ground: THREE.Mesh; rocks: THREE.Mesh; pebbles: THREE.Mesh }[] = [];
	const span = 40;
	for (let x = -width; x < width; x += span) {
		for (let z = -extent; z < extent; z += span) {
			if ((x >= 200 || x < -200) && (z >= 80 || z < -80)) continue;
			const ground = earth(x, z, span, land.material);
			const crags = new Facets();
			const scatter = new Facets();
			for (const item of obstacles) {
				if (item.x >= x && item.x < x + span && item.z >= z && item.z < z + span) feature(crags, rand, item);
			}
			scree(scatter, rand, x, z, span);
			const rocks = crags.mesh(cliffs);
			const pebbles = scatter.mesh(rubble);
			rocks.castShadow = true;
			ground.receiveShadow = rocks.receiveShadow = pebbles.receiveShadow = true;
			root.add(ground, rocks, pebbles);
			meshes.push(ground, rocks, pebbles);
			tiles.push({ x: x + span / 2, z: z + span / 2, ground, rocks, pebbles });
		}
	}
	const update = function(x: number, z: number, time: number, quality: boolean, paws: readonly THREE.Vector3[], night: number) {
		woodland.update(x, z, time, quality);
		grasses.update(x, z, time, quality);
		land.update(paws);
		clock.value = time;
		dusk.value = night;
		focus.set(x, height(x, z) + 0.8, z);
		reflection.update(focus, quality);
		for (const tile of tiles) {
			const d = distance(focus, tile);
			tile.pebbles.visible = d < (quality ? 60 : 40);
			tile.ground.visible = tile.rocks.visible = d < 197;
		}
	};
	const dispose = function(): void {
		reflection.dispose();
		woodland.dispose();
		grasses.dispose();
		for (const mesh of meshes) mesh.geometry.dispose();
		for (const resource of [land.material, grass, loam, cliffs, rubble, sea.material].flat()) resource.dispose();
		root.clear();
	};
	return { root, update, dispose };
};
