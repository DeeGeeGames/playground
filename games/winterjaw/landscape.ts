import * as THREE from 'three';
import { coast, dune, extent, height, obstacles, pitch, randomStream, smooth, snow, springs, track } from './terrain';
import { distance, lookout } from './world';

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

// Irregular rings form the silhouettes of trunks, outcrops and tree crowns.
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
	rings(batch, rand, r > 0.5 ? 7 : 4, [
		{ center: [x, y - 0.44 * r, z], radius: r * 1.17, color: base.clone().multiplyScalar(0.44) },
		{ center: [x, y + h * 0.42, z], radius: r, color: base, roughness: 0.34 },
		{ center: [x + dx, y + h * 0.91, z], radius: 0.61 * r, color: cap, roughness: 0.17 },
		{ center: [x + dx, y + h, z], radius: 0, color: cap },
	], 0.89);
};

const pine = function(batch: Facets, rand: Random, x: number, y: number, z: number, h: number, frost: number): void {
	const leaves = h > 20 ? tint(0x9f4332) : tint(0x194a48).lerp(tint(0x557248), rand() * 0.74).lerp(tint(0x244459), frost);
	const width = h * (0.13 + rand() * 0.1);
	const drift = rand() * 0.5;
	const tiers = h > 8 ? 5 : 4;
	for (let j = 0; j < tiers; j++) {
		const t = j / tiers;
		const w = width * (1 - 0.73 * t);
		const skirt = y + h * ((h > 20 ? 0.17 : 0.29) + t * 0.61);
		const tip = y + h * (0.63 + t * 0.49);
		const edge = leaves.clone().multiplyScalar(0.58 + 0.47 * t);
		const top = leaves.clone().multiplyScalar(1.27 + t * 0.91).lerp(tint(0xe8f5ff), frost);
		const a = drift * t;
		const segments = 12;
		const phase = rand() * tau;
		let first: Vec | undefined;
		let previous: Vec | undefined;
		for (let i = 0; i <= segments; i++) {
			const angle = phase + i * tau / segments;
			const r = w * (i % 2 === 0 ? 1.15 : 0.68) * (0.81 + rand() * 0.33);
			const v: Vec = i === segments && first ? first : [
				x + a + Math.cos(angle) * r, skirt + 0.61 * (w - r), z + Math.sin(angle) * r,
			];
			if (previous) {
				batch.face(previous, [x + a + 0.12, tip, z], v, edge, top, edge);
				batch.face(v, [x + a, skirt + w * 0.34, z], previous, edge.clone().multiplyScalar(0.42));
			}
			first ??= v;
			previous = v;
		}
	}
};

const feature = function(batch: Facets, rand: Random, tree: typeof obstacles[number]): void {
	const { x, z, kind, size: h, radius: r } = tree;
	const y = height(x, z);
	const frost = snow(x, z);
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
		return;
	}
	const birch = kind === 'aspen';
	const bare = kind === 'snag' || kind === 'hide';
	const bark = tint(birch ? 0xd4bc92 : bare ? 0x897064 : 0x5f4037);
	const lean = bare ? 1.18 : 0;
	rings(batch, rand, 6, [
		{ center: [x, y - r, z], radius: r * 1.75, color: tint(0x392d31) },
		{ center: [x, y + r * 2, z], radius: r, color: bark },
		{ center: [x + lean * 0.38, y + h * 0.37, z], radius: r * 0.72, color: bark },
		{ center: [x + lean, y + h * 0.79, z], radius: 0, color: bark },
	]);
	if (kind === 'pine') {
		pine(batch, rand, x, y, z, h, frost);
		return;
	}
	const leaves = tint(0xe4bf50).lerp(tint(0xd15a27), rand());
	for (let j = 0; j < 4; j++) {
		const angle = j * 2.4;
		const k = (0.2 - j * 0.046) * h;
		const u = x + k * Math.cos(angle) + lean * 0.4;
		const v = z + k * Math.sin(angle);
		const b = y + h * (0.5 + 0.119 * j);
		rings(batch, rand, 4, [
			{ center: [x + lean * 0.42, b - 0.21 * h, z], radius: r * 0.48, color: bark },
			{ center: [(x + u) / 2, b - h * 0.16, (v + z) / 2], radius: r * 0.32, color: bark },
			{ center: [u, b, v], radius: 0, color: bark },
		]);
		if (kind === 'hide' && j === 0) {
			const red = tint(0xb93221);
			const bottom: Vec = [u - 0.44, b - 1.9, v + 0.41];
			const knot: Vec = [u, b - 0.12, v];
			for (const side of [-1, 1]) {
				const flap: Vec = [u - 0.2 + 0.33 * side, b - 0.62, v + 0.41 * side];
				batch.face(knot, flap, bottom, red, tint(0xed6b39), red);
				batch.face(knot, bottom, flap, red);
			}
		}
		if (birch) {
			rings(batch, rand, 7, [
				{ center: [u, b - h * 0.1, v], radius: h * 0.09, color: tint(0x733527) },
				{ center: [u, b, v], radius: h * 0.16, color: leaves, roughness: 0.44 },
				{ center: [u, b + h * 0.12, v], radius: h * 0.12, color: leaves, roughness: 0.29 },
				{ center: [u, b + h * 0.2, v], radius: 0, color: tint(0xffdc71) },
			], 0.81);
		}
	}
};

const groundColor = function(x: number, z: number): THREE.Color {
	const shade = Math.sin(x * 0.125 + z * 0.184) + 0.67 * Math.sin(x * 0.45 - z * 0.31);
	const damp = smooth(-1.6, 1.6, shade);
	const frost = snow(x, z);
	const trail = (1 - smooth(0.48, 2.9, track(x, z))) * (0.77 + 0.2 * damp);
	const loam = tint(0x406954).lerp(tint(0xb5a24c), damp)
		.lerp(tint(0xa16f49), trail)
		.lerp(tint(0xbddef2).lerp(tint(0xe5eff0), damp).lerp(tint(0x7793af), trail), frost)
		.lerp(tint(0xd6ac75).lerp(tint(0xf1d6a6), damp).lerp(tint(0xba8855), trail), dune(x, z))
		.lerp(tint(0x966449), smooth(-9, 0, z - coast(x)));
	const ridge = distance(lookout, { x, z });
	loam.lerp(tint(0x69606b), 1 - smooth(2.5, 6.7, ridge));
	for (const pool of springs) {
		const edge = distance({ x, z }, pool) - pool.radius;
		if (edge < 2) loam.lerp(tint(0x47746b), 1 - smooth(-0.4, 2, edge));
	}
	return loam;
};

const earth = function(batch: Facets, ox: number, oz: number, span: number): void {
	const row = function(x: number) {
		return Array.from({ length: 1 + span / pitch }, function(_, i) {
			const z = oz + i * pitch;
			const point: Vec = [x, height(x, z), z];
			return { point, color: groundColor(x, z) };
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
		}
		left = right;
	}
};

const earthMaterial = function() {
	const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
	material.onBeforeCompile = function(shader) {
		shader.vertexShader = 'varying vec2 plain;\n' + shader.vertexShader.replace(
			'#include <begin_vertex>', '#include <begin_vertex>\nplain = position.xz;'
		);
		shader.fragmentShader = `
			varying vec2 plain;
			float grain(vec2 p) {
				vec3 n = fract(p.xyx * vec3(0.1031, 0.11369, 0.13787));
				n += dot(n, n.yzx + 19.19);
				return fract((n.x + n.y) * n.z);
			}
			float fleck(vec2 p) {
				vec2 q = floor(p), t = fract(p);
				float a = grain(q), b = grain(q + 1.);
				float c = t.x > t.y ? grain(q + vec2(1.,0.)) : grain(q + vec2(0.,1.));
				return a * (1. - max(t.x,t.y)) + b * min(t.x,t.y) + c * abs(t.x-t.y);
			}
		` + shader.fragmentShader.replace('#include <color_fragment>', `
			#include <color_fragment>
			vec2 r = mat2(0.8, -0.6, 0.6, 0.8) * plain;
			float stain = fleck(r * 1.73) + fleck(plain * vec2(3.5, 7.)) - 1.;
			float wash = fleck(r * vec2(7.2,17.1));
			float nearby = 1. - smoothstep(13., 33., length(vViewPosition));
			diffuseColor.rgb *= 1. + nearby * (.2 * stain + .15 * (wash - .5) + .12 * step(.83, wash));
		`);
	};
	return material;
};

// A second, slower-moving horizon preserves distant peaks from the edge of the range.
const horizon = function(rand: Random): THREE.Mesh {
	const batch = new Facets();
	for (let layer = 0; layer < 2; layer++) {
		const count = 112;
		const radius = 128 + 48 * layer;
		const far = layer === 1;
		for (let i = 0; i < count; i++) {
			const angle = i * tau / count;
			const r = radius + 6 * rand();
			const x = Math.sin(angle) * r;
			const z = -Math.cos(angle) * r;
			const altitude = smooth(-0.67, 0.91, Math.cos(angle));
			const summit = 0.22 * (1 + Math.cos(angle * 13 + layer)) +
				0.19 * (1 + Math.cos(angle * 6.1 - 0.7)) + 0.34 * rand();
			// Leave a saddle where the sun rises behind the lookout.
			const notch = smooth(0.045, 0.27, Math.abs(Math.sin(angle) + 0.15));
			const h = r * ((far ? 0.078 : 0.024) + 0.31 * summit) * altitude * (0.46 + 0.54 * notch);
			const base = tint(far ? 0x5d7792 : 0x345462);
			const cliffs = tint(far ? 0x879ab1 : 0x56718a);
			const ice = tint(0xe3eaf3).lerp(cliffs, 1 - smooth(16, 34, h));
			const w = r * (0.15 + 0.07 * rand());
			const dx = (rand() - 0.5) * w;
			rings(batch, rand, 7, [
				{ center: [x, -36, z], radius: w * 1.7, color: base },
				{ center: [x, h * 0.19, z], radius: w, color: base, roughness: 0.22 },
				{ center: [x + dx * 0.77, h * 0.72, z], radius: w * 0.38, color: cliffs, roughness: 0.68 },
				{ center: [x + dx * 0.82, h * 0.78, z], radius: w * 0.33, color: ice, roughness: 0.58 },
				{ center: [x + dx, h, z], radius: 0, color: ice },
			]);
		}
	}
	const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
	material.onBeforeCompile = function(shader) {
		shader.vertexShader = 'varying float altitude;\n' + shader.vertexShader.replace(
			'#include <begin_vertex>', '#include <begin_vertex>\naltitude = position.y;'
		);
		shader.fragmentShader = 'varying float altitude;\n' + shader.fragmentShader.replace('#include <fog_fragment>', `
			#ifdef USE_FOG
				float mist = 0.33 + 0.35 * smoothstep(115., 185., length(vViewPosition))
					+ 0.76 * (1. - smoothstep(1., 29., altitude));
				gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, min(1., mist));
			#endif
		`);
	};
	return batch.mesh(material);
};

const water = function(clock: THREE.Uniform<number>): THREE.Mesh {
	const batch = new Facets();
	for (const pool of springs) {
		const center: Vec = [pool.x, pool.level, pool.z];
		const rim = function(angle: number): Vec {
			const r = pool.radius + 0.58;
			return [pool.x + Math.cos(angle) * r, pool.level, pool.z + Math.sin(angle) * r];
		};
		const edge = tint(0x85dad1);
		for (let i = 0; i < 32; i++) {
			batch.face(center, rim(tau * (i + 1) / 32), rim(tau * i / 32), tint(0x1a7799), edge, edge);
		}
	}
	const sea = function(x: number, t: number): Vec {
		return [x, 0, coast(x) - 3 + t];
	};
	const turquoise = tint(0x5ed0c4);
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
	const material = new THREE.MeshBasicMaterial({ vertexColors: true });
	material.onBeforeCompile = function(shader) {
		shader.uniforms['clock'] = clock;
		shader.vertexShader = 'varying vec3 surface;\n' + shader.vertexShader.replace(
			'#include <begin_vertex>',
			'#include <begin_vertex>\nsurface = position;',
		);
		shader.fragmentShader = 'varying vec3 surface; uniform float clock;\n' +
			shader.fragmentShader.replace('#include <color_fragment>', `
				#include <color_fragment>
				vec2 p = surface.xz;
				float ripple = sin(p.x * 6.7 + clock) * 0.3 + 0.6 * sin(p.x * 1.5 - clock);
				float streak = sin(p.y * 24.0 + clock * 2.1 + ripple) +
					sin(p.x * 3.4 + p.y * 5.9 + clock) + sin(p.y * 9.6 - clock);
				float light = smoothstep(2.25, 2.91, streak) * (1. - smoothstep(22.,48.,length(cameraPosition - surface)));
				if (p.y > 150.) {
					float shore = p.y - 167. - 5. * sin(p.x * .076) - 2. * sin(p.x * .24);
					float foam = sin(shore * 1.75 + clock * 1.25 + ripple);
					light += smoothstep(0.82, 1., foam) * (1. - smoothstep(0., 15., shore));
				}
				diffuseColor.rgb += min(1., light) * 0.55 + streak * 0.009;
			`);
	};
	return batch.mesh(material);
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
		bluff(i, -202, 10 + rand() * 31);
		if (i > 173) continue;
		for (const side of [-1, 1]) {
			bluff(202 * side, i, 5 + rand() * 21);
		}
	}
};

const shoreline = function(batch: Facets, spring: typeof springs[number], rand: Random): void {
	const ice = snow(spring.x, spring.z);
	for (let i = 0; i < 7; i++) {
		const start = tau * rand();
		const stones = ice > 0.6 || i % 3 === 0;
		for (let j = 0; j < 8; j++) {
			const t = start + 0.52 * rand();
			const r = spring.radius + 0.95 * rand() - 0.75;
			const x = spring.x + r * Math.cos(t);
			const z = spring.z + r * Math.sin(t);
			const y = height(x, z);
			const h = 0.29 + 0.62 * rand();
			if (stones) {
				rock(batch, rand, x, y - 0.06, z, h * 0.62, h * 0.48, ice);
				continue;
			}
			const stem = tint(0x5c722f);
			const straw = tint(0xccbb61);
			for (let n = -2; n <= 2; n++) {
				const u: Vec = [x + 0.11 * n, y + h * (1.2 - 0.32 * Math.abs(n)), z + rand() * 0.2];
				batch.face([x - 0.04, y - 0.07, z], u, [x + 0.04, y - 0.07, z], stem, straw, stem);
				if (n === 0 && j % 2 === 0) {
					rings(batch, rand, 4, [
						{ center: [x, u[1] - 0.16, u[2]], radius: 0.036, color: tint(0x58312a) },
						{ center: u, radius: 0.042, color: tint(0xa75d31) },
						{ center: [x, u[1] + 0.046, u[2]], radius: 0, color: straw },
					]);
				}
			}
		}
	}
};

const thicket = function(batch: Facets, rand: Random, ox: number, oz: number, span: number): void {
	for (let j = 0; j < span * span * 0.61; j++) {
		const x = ox + rand() * span;
		const z = oz + rand() * span;
		if (z > coast(x)) continue;
		const y = height(x, z);
		const trail = track(x, z);
		const shore = dune(x, z);
		const ice = snow(x, z);
		const ledge = distance({ x, z }, lookout);
		const spring = springs.find(function(p) { return distance({ x, z }, p) < p.radius + 1; });
		if (spring && y < spring.level - 0.02) continue;
		if (rand() < 0.036 + 0.063 * ice) {
			const r = 0.048 + rand() ** 3 * (trail < 2 || ledge < 3 ? 0.08 : 0.26);
			rock(batch, rand, x, y - 0.01, z, r, r * (0.39 + rand() * 0.46), ice);
			continue;
		}
		if (ledge < 1.75 || trail < 1.1 && ledge > 4) continue;
		const growth = Math.sin(x * 0.6 + z * 0.35) + Math.cos(z * 0.53);
		if (!spring && ledge > 4 && rand() < 0.27 + 0.45 * ice + 0.31 * shore - 0.26 * growth) continue;
		const scale = (0.1 + rand() * 0.35) * (spring ? 2 : 1);
		const base = tint(0x344527).lerp(tint(0x8c6747), shore).lerp(tint(0x495766), ice);
		const tip = tint(0x99b340).lerp(tint(0xf5bc58), rand() + 0.16 * growth)
			.lerp(tint(0xffdc86), shore).lerp(tint(0xd3d3d9), ice);
		const flowers = !spring && rand() < 0.14;
		const bud = tint(rand() < 0.47 ? 0xed795a : rand() < 0.56 ? 0xa478e6 : 0xffecae);
		for (let k = 0; k < 5; k++) {
			const angle = tau * rand();
			const dx = Math.sin(angle);
			const dz = Math.cos(angle);
			const l = scale * (0.45 + rand() * 0.64);
			const a = x + dx * l * 0.34;
			const b = z + dz * l * 0.34;
			const top: Vec = [a + dx * l * 0.61, y + l, b + dz * l * 0.61];
			batch.face([a + 0.053 * dz, y - 0.04, b - 0.053 * dx], top,
				[a - 0.053 * dz, y - 0.04, b + 0.053 * dx], base, tip, base);
			if (flowers && k < 3) {
				const [u, v, w] = top;
				batch.face([u - 0.057, v + 0.07, w], [u, v, w + 0.049], [u + 0.057, v + 0.07, w], bud);
				batch.face([u - 0.057, v + 0.07, w], [u, v + 0.021, w - 0.063], [u + 0.057, v + 0.07, w], bud);
			}
		}
	}
};

const foliage = function(focus: THREE.Vector3, clock: THREE.Uniform<number>, grass: boolean) {
	const material = new THREE.MeshLambertMaterial({
		vertexColors: true, flatShading: true, side: grass ? THREE.DoubleSide : THREE.FrontSide,
	});
	material.onBeforeCompile = function(shader) {
		shader.uniforms['focus'] = new THREE.Uniform(focus);
		shader.uniforms['clock'] = clock;
		const wind = grass ? `
			transformed.x += sin(clock * 2.6 + position.x + position.z * 0.52) * 0.075 * color.r;
		` : '';
		shader.vertexShader = 'varying vec3 world; uniform float clock;\n' +
			shader.vertexShader.replace('#include <begin_vertex>', `
				#include <begin_vertex>
				${wind}
				world = transformed;
			`);
		// A screen-space stipple opens a sightline without changing collisions or shadows.
		const fade = grass ? 'coverage = 1. - smoothstep(26., 43., length(world - focus));' : '';
		shader.fragmentShader = 'varying vec3 world; uniform vec3 focus;\n' +
			shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
				#include <clipping_planes_fragment>
				vec3 ray = focus - cameraPosition;
				vec3 samplePoint = world - cameraPosition;
				float t = clamp(dot(ray, samplePoint) / max(0.001, dot(ray, ray)), 0., 1.);
				float separation = length(samplePoint - t * ray);
				float coverRadius = mix(3.6, .9, smoothstep(.14, .88, t));
				float coverage = smoothstep(coverRadius, coverRadius + .95, separation)
					* smoothstep(2., 3.7, length(samplePoint));
				${fade}
				float dither = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00583))));
				if (coverage <= dither) discard;
			`);
	};
	material.customProgramCacheKey = function() { return grass ? 'winterjaw-grass' : 'winterjaw-trees'; };
	return material;
};

export const landscape = function() {
	const rand = randomStream(644);
	const root = new THREE.Group();
	const focus = new THREE.Vector3();
	const clock = new THREE.Uniform(0);
	const peaks = horizon(rand);
	const sea = water(clock);
	const stacks = new Facets();
	skerries(stacks, rand);
	const land = earthMaterial();
	const grove = foliage(focus, clock, false);
	const flowers = foliage(focus, clock, true);
	const islands = stacks.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
	root.add(peaks, sea, islands);
	const meshes = [peaks, sea, islands];
	const tiles: { x: number; z: number; ground: THREE.Mesh; trees: THREE.Mesh; herbs: THREE.Mesh }[] = [];
	const span = 40;
	for (let x = -extent; x < extent; x += span) {
		for (let z = -extent; z < extent; z += span) {
			const bed = new Facets();
			const plants = new Facets();
			const scatter = new Facets();
			earth(bed, x, z, span);
			for (const item of obstacles) {
				if (item.x >= x && item.x < x + span && item.z >= z && item.z < z + span) feature(plants, rand, item);
			}
			springs.forEach(function(spring, i) {
				if (spring.x >= x && spring.x < x + span && spring.z >= z && spring.z < z + span) {
					shoreline(scatter, spring, randomStream(27 + i));
				}
			});
			thicket(scatter, rand, x, z, span);
			const ground = bed.mesh(land);
			const trees = plants.mesh(grove);
			const herbs = scatter.mesh(flowers);
			trees.castShadow = true;
			ground.receiveShadow = trees.receiveShadow = herbs.receiveShadow = true;
			root.add(ground, trees, herbs);
			meshes.push(ground, trees, herbs);
			tiles.push({ x: x + span / 2, z: z + span / 2, ground, trees, herbs });
		}
	}
	const update = function(x: number, z: number, time: number): void {
		clock.value = time;
		const y = height(x, z);
		focus.set(x, y + 0.8, z);
		peaks.position.set(0.92 * x, y - 2, 0.92 * z);
		for (const tile of tiles) {
			const d = distance({ x, z }, tile);
			tile.herbs.visible = d < 81;
			tile.ground.visible = tile.trees.visible = d < 197;
		}
	};
	const dispose = function(): void {
		for (const mesh of meshes) mesh.geometry.dispose();
		for (const material of [land, grove, flowers, sea.material, peaks.material, islands.material].flat()) material.dispose();
		root.clear();
	};
	return { root, update, dispose };
};
