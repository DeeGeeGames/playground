import {
	AdditiveBlending, BufferGeometry, Color, DataTexture, Float32BufferAttribute, Group, LinearFilter,
	LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, Sprite, SpriteMaterial, Vector3,
} from 'three';

type Point = readonly [x: number, y: number, z: number];
// The cross sections of a hull run from bow to stern in local coordinates.
export type Frame = readonly [z: number, x: number, y: number, halfWidth: number, halfHeight: number];
type Light = { center: Point, radius: number, color: number };

// One repeating sheet of inset plates, rivets and inspection hatches. Use
// linear values so the same map also works on painted and bare metal surfaces.
const makePlating = function () {
	const n = 512;
	const data = new Uint8Array(n * n * 4);
	let seed = 12039;
	const sample = function () {
		seed = Math.imul(1664525, seed) + 1013904223 >>> 0;
		return seed / 4294967296;
	};
	const tile = function (x: number, y: number, w: number, h: number) {
		if ((w > 130 || h > 130) || (w > 30 && h > 30 && sample() < .74)) {
			const vertical = w > h;
			const cut = Math.round((.26 + .48 * sample()) * (vertical ? w : h));
			if (vertical) {
				tile(x, y, cut, h);
				tile(x + cut, y, w - cut, h);
			} else {
				tile(x, y, w, cut);
				tile(x, y + cut, w, h - cut);
			}
			return;
		}
		const plate = 171 + sample() * 68;
		const vent = sample() < .13;
		for (let i = 0; i < w; i++) {
			for (let j = 0; j < h; j++) {
				const slot = vent && j > 5 && j < h - 6 && i > 6 && i < 14 && j % 4 < 2;
				const base = i === 0 || j === 0 ? 77 : i === 1 || j === 1 ? 252 : plate;
				const value = slot || (j === 4 && (i === 4 || i === w - 4)) ? 37 : base - Math.round(sample() * 16);
				const index = 4 * (x + i + n * (y + j));
				data[index] = data[index + 1] = data[index + 2] = value;
				data[index + 3] = 255;
			}
		}
	};
	tile(0, 0, n, n);
	const map = new DataTexture(data, n, n);
	map.wrapS = map.wrapT = RepeatWrapping;
	map.generateMipmaps = true;
	map.magFilter = LinearFilter;
	map.minFilter = LinearMipmapLinearFilter;
	map.anisotropy = 4;
	map.needsUpdate = true;
	return map;
};

const makeGlow = function () {
	const n = 64;
	const data = new Uint8Array(n * n * 4);
	for (let i = 0; i < n * n; i++) {
		const r = Math.hypot(i % n - 31.5, Math.floor(i / n) - 31.5) / 32;
		const light = Math.max(0, 1 - r);
		data.set([255, 255, 255, 255 * (light ** 3 * .75 + light ** 8 * .25)], 4 * i);
	}
	const map = new DataTexture(data, n, n);
	map.magFilter = map.minFilter = LinearFilter;
	map.needsUpdate = true;
	return map;
};

const armor = new MeshStandardMaterial({ map: makePlating(), roughness: .55, metalness: .28, vertexColors: true });
const lamps = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const glow = makeGlow();
const flares = new Map<number, SpriteMaterial>();

// Bake all surfaces into two draw calls per ship. Flat normals keep the
// individual armor planes visible even at long range.
class Surface {
	readonly points: number[] = [];
	readonly colors: number[] = [];
	readonly uvs: number[] = [];
	private readonly ab = new Vector3();
	private readonly ac = new Vector3();

	triangle(tint: Color, a: Point, b: Point, c: Point, tintB = tint, tintC = tint) {
		this.ab.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
		this.ac.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
		const normal = this.ab.cross(this.ac);
		const vertical = Math.abs(normal.y) > Math.abs(normal.x);
		const end = Math.abs(normal.z) > Math.max(Math.abs(normal.y), Math.abs(normal.x));
		for (const [point, base] of [[a, tint], [b, tintB], [c, tintC]] as const) {
			const [x, y, z] = point;
			this.points.push(x, y, z);
			this.colors.push(base.r, base.g, base.b);
			this.uvs.push((end || vertical ? x : y) * .4, (end ? y : z) * .4);
		}
	}

	mesh(material: MeshStandardMaterial | MeshBasicMaterial) {
		const geometry = new BufferGeometry();
		geometry.setAttribute('position', new Float32BufferAttribute(this.points, 3));
		geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
		geometry.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2));
		geometry.computeVertexNormals();
		return new Mesh(geometry, material);
	}
}

const ring = function ([z, x, y, w, h]: Frame, bevel: boolean): Point[] {
	if (!bevel) return [[x - w, y - h, z], [x + w, y - h, z], [x + w, y + h, z], [x - w, y + h, z]];
	return [
		[x - w * .68, y - h, z], [x + w * .68, y - h, z], [x + w, y - h * .45, z],
		[x + w, y + h * .38, z], [x + w * .68, y + h, z], [x - w * .68, y + h, z],
		[x - w, y + h * .38, z], [x - w, y - h * .45, z],
	];
};

export class Shipwright {
	private readonly shell = new Surface();
	private readonly lit = new Surface();
	private readonly lights: Light[] = [];
	private readonly rotation = new Vector3(0, 1, 0);
	private angle = 0;

	// Repeat a set of modules around a station or a radial drive.
	radial(count: number, build: () => void, axis: 'y' | 'z' = 'y') {
		this.rotation.set(0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
		for (let i = 0; i < count; i++) {
			this.angle = i * Math.PI * 2 / count;
			build();
		}
		this.angle = 0;
	}

	loft(color: number | readonly number[], frames: readonly Frame[], lit = false, bevel = true) {
		const surface = lit ? this.lit : this.shell;
		let tint = new Color(typeof color === 'number' ? color : color[0]);
		let previous: Point[] = [];
		for (const [index, frame] of frames.entries()) {
			const section = ring(frame, bevel);
			const next = typeof color === 'number' ? tint : new Color(color[index]);
			if (this.angle) {
				for (const [j, p] of section.entries()) {
					section[j] = new Vector3(...p).applyAxisAngle(this.rotation, this.angle).toArray();
				}
			}
			for (const [i, a] of section.entries()) {
				const j = (i + 1) % section.length;
				const b = section[j];
				const u = previous[i];
				const v = previous[j];
				const start = section[0];
				if (!b || !start) continue;
				if (u && v) {
					surface.triangle(tint, u, v, b, tint, next);
					surface.triangle(tint, u, b, a, next, next);
				}
				if (i === 0 || j === 0) continue;
				if (index === 0) surface.triangle(next, start, b, a);
				if (index === frames.length - 1) surface.triangle(next, start, a, b);
			}
			tint = next;
			previous = section;
		}
	}

	block(color: number, x: number, y: number, z: number, w: number, h: number, length: number, lit = false) {
		this.loft(color, [[z - length / 2, x, y, w / 2, h / 2], [z + length / 2, x, y, w / 2, h / 2]], lit, Math.min(w, h) > .14);
	}

	// Each window is a single quad just above an inset band. Traverse the
	// deck left to right as seen from outside to keep its winding outward.
	deck(from: Point, to: Point, color: number, count: number, height = .028) {
		const [x, y, z] = from;
		const dx = to[0] - x, dy = to[1] - y, dz = to[2] - z;
		const lift = .005 / Math.hypot(dx, dz);
		const strip = function (surface: Surface, tint: Color, start: number, end: number, h: number, normal: number) {
			const point = function (t: number, rise: number): Point {
				return [x + dx * t - dz * normal, y + dy * t + rise, z + dz * t + dx * normal];
			};
			const a = point(start, -h), b = point(end, -h), c = point(end, h), d = point(start, h);
			surface.triangle(tint, a, b, c);
			surface.triangle(tint, a, c, d);
		};
		strip(this.shell, new Color(0x121e32), 0, 1, height, 0);
		const lamp = new Color(color);
		const pale = lamp.clone().lerp(new Color(0xffffff), .62);
		for (let i = 0; i < count; i++) {
			if (i % 7 === 3 || i % 11 === 6) continue;
			strip(this.lit, i % 4 ? lamp : pale, (i + .18) / count, (i + .82) / count, height * .5, lift);
		}
	}

	light(color: number, x: number, y: number, z: number, radius: number) {
		this.lights.push({ color, center: [x, y, z], radius });
	}

	build() {
		const group = new Group();
		group.add(this.shell.mesh(armor), this.lit.mesh(lamps));
		for (const { color, center, radius } of this.lights) {
			let material = flares.get(color);
			if (!material) {
				material = new SpriteMaterial({ map: glow, color, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
				flares.set(color, material);
			}
			const flare = new Sprite(material);
			flare.position.set(...center);
			flare.scale.set(radius, radius, radius);
			group.add(flare);
		}
		return group;
	}
}

export const disposePlating = function () {
	armor.map?.dispose();
	armor.dispose();
	lamps.dispose();
	glow.dispose();
	for (const material of flares.values()) material.dispose();
	flares.clear();
};
