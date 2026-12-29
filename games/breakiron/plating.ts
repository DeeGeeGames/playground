import {
	BufferGeometry, Color, Euler, Float32BufferAttribute, Group, Mesh,
	MeshBasicMaterial, MeshPhongMaterial, Vector3,
} from 'three';

export const iron = 0x3b4141, carbon = 0x202424, steel = 0x747871, edge = 0xb7b8ab;
export const bone = 0xc0b493, brass = 0xb8863f, black = 0x0f1313;
export const sides = [-1, 1] as const;

// Cross sections are ordered nose to tail for Z, sole to roof for Y.
// Each section has a center offset and full dimensions in the transverse plane.
type Section = [along: number, x: number, offset: number, width: number, height: number, chamfer?: number];

// Emit one flat-shaded, vertex-painted mesh per moving part. No draw call per bolt.
export class Plating {
	private readonly vertices: number[] = [];
	private readonly colors: number[] = [];
	private readonly paint = new Color();
	private readonly panels: number[] = [];

	private triangle(a: Vector3, b: Vector3, c: Vector3, flat = true) {
		if (flat) this.panels.push(0,0,1,1, 0,0,1,1, 0,0,1,1);
		this.vertices.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
		const { r, g, b: blue } = this.paint;
		this.colors.push(r, g, blue, r, g, blue, r, g, blue);
	}

	private hull(rings: Vector3[][], color: number) {
		this.paint.setHex(color);
		let previous: Vector3[] | undefined;
		for (const [layer, ring] of rings.entries()) {
			const first = ring[0];
			for (const [i, point] of ring.entries()) {
				const j = (i + 1) % ring.length;
				const next = ring[j];
				if (!next || !first) continue;
				if (previous) {
					const a = previous[i], b = previous[j];
					if (a && b) {
						this.triangle(a, point, next, false);
						this.triangle(a, next, b, false);
						const w = a.distanceTo(b) * .5, h = a.distanceTo(point) * .5;
						const bevel = ring.length === 8 && (layer !== 2 || i % 2 === 1);
						const rim = bevel ? -w : w;
						this.panels.push(-w,-h,rim,h, -w,h,rim,h, w,h,rim,h, -w,-h,rim,h, w,h,rim,h, w,-h,rim,h);
					}
				}
				if (i > 0 && j > 0) {
					if (!previous) this.triangle(first, point, next);
					if (ring === rings.at(-1)) this.triangle(first, next, point);
				}
			}
			previous = ring;
		}
	}

	// Sweep armor over a set of offset octagonal cross sections. Change the
	// section shape as well as size to form raked glazing and tapered castings.
	shell(axis: 'y' | 'z', color: number, sections: Section[]) {
		this.hull(sections.map(function ([along, x, offset, width, height, chamfer = .48]) {
			const a = width / 2, b = height / 2, c = a * chamfer, d = b * chamfer;
			const p = function (u: number, v: number) {
				return axis === 'y' ? new Vector3(x + u, along, offset + v) : new Vector3(x + u, offset - v, along);
			};
			return [p(c-a, -b), p(a-c, -b), p(a, d-b), p(a, b-d), p(a-c, b), p(c-a, b), p(-a, b-d), p(-a, d-b)];
		}), color);
	}

	// Clipped corners and bevels catch the light as the chassis turns.
	plate(x: number, y: number, z: number, w: number, h: number, d: number, color: number, pitch = 0, roll = 0) {
		const cut = Math.min(w, d) * .15, bevel = Math.min(w, h, d) * .069;
		const rotation = new Euler(pitch, 0, roll);
		const ring = function (v: number, inset: number) {
			const a = w / 2 - inset, b = d / 2 - inset, c = cut - inset * .55;
			const p = function (u: number, t: number) {
				const point = new Vector3(u, v, t);
				if (pitch || roll) point.applyEuler(rotation);
				point.x += x;
				point.y += y;
				point.z += z;
				return point;
			};
			return [p(c-a, -b), p(a-c, -b), p(a, c-b), p(a, b-c), p(a-c, b), p(c-a, b), p(-a, b-c), p(-a, c-b)];
		};
		this.hull([
			ring(-h / 2, bevel), ring(bevel - h / 2, 0),
			ring(h / 2 - bevel, 0), ring(h / 2, bevel),
		], color);
	}

	drum(x: number, y: number, z: number, radius: number, length: number, color: number, axis: 'x' | 'y' | 'z' = 'z', tip = radius) {
		const segments = radius < .15 ? 6 : 10;
		const ring = function (v: number, r: number) {
			return Array.from({ length: segments }, function (_, i) {
				const t = (i + .5) * Math.PI * 2 / segments;
				const a = r * Math.cos(t), b = r * Math.sin(t);
				if (axis === 'z') return new Vector3(x + a, y - b, z + v);
				if (axis === 'x') return new Vector3(x + v, y - a, z + b);
				return new Vector3(x + a, y + v, z + b);
			});
		};
		this.hull([ring(-length / 2, radius), ring(length / 2, tip)], color);
	}

	// A bent hydraulic line shares cross-sections at bends.
	hose(path: [number, number, number][], radius: number, color: number) {
		const points = path.map(([x, y, z]) => new Vector3(x, y, z));
		const guide = new Vector3(0, 1, .2).normalize();
		const rings = points.map(function (p, i) {
			const tangent = new Vector3().subVectors(points[i + 1] ?? p, points[i - 1] ?? p).normalize();
			const across = new Vector3().crossVectors(guide, tangent).normalize();
			guide.crossVectors(tangent, across);
			return Array.from({ length: 6 }, function (_, j) {
				const theta = j * Math.PI / 3;
				return p.clone().addScaledVector(guide, radius * Math.cos(theta)).addScaledVector(across, radius * Math.sin(theta));
			});
		});
		this.hull(rings, color);
	}

	// Unit number in segmented stencil paint. Horizontal strokes have a small break.
	serial(x: number, y: number, z: number, id: number, size: number) {
		const facing = z > 0 ? 1 : -1;
		for (const [i, digit] of [Math.floor(id / 10), id % 10].entries()) {
			const mask = [119, 36, 93, 109, 46, 107, 123, 37, 127, 111][digit] ?? 0;
			const cx = x + (i - .5) * size * .76 * facing;
			for (let bit = 0; bit < 7; bit++) {
				if (!(mask & (1 << bit))) continue;
				if (bit % 3 === 0) {
					this.stripe(cx, y + (1 - bit / 3) * .45 * size, z, .46 * size, .12 * size, 0, bone);
				} else {
					const sx = cx + (bit % 3 === 1 ? -1 : 1) * .22 * size * facing;
					this.stripe(sx, y + (bit < 3 ? 1 : -1) * .22 * size, z, .12 * size, .32 * size, 0, bone);
				}
			}
		}
	}

	stripe(x: number, y: number, z: number, w: number, h: number, lean: number, color: number) {
		const a = new Vector3(x - w / 2 - lean, y - h / 2, z);
		const b = new Vector3(x + w / 2 - lean, y - h / 2, z);
		const c = new Vector3(x + w / 2 + lean, y + h / 2, z);
		const d = new Vector3(x - w / 2 + lean, y + h / 2, z);
		this.paint.setHex(color);
		this.triangle(a, b, c);
		this.triangle(a, c, d);
		this.triangle(a, c, b);
		this.triangle(a, d, c);
	}

	fit(parent: Group, material: MeshPhongMaterial | MeshBasicMaterial) {
		const geometry = new BufferGeometry();
		geometry.setAttribute('position', new Float32BufferAttribute(this.vertices, 3));
		geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
		if (material instanceof MeshPhongMaterial) geometry.setAttribute('panel', new Float32BufferAttribute(this.panels, 4));
		geometry.computeVertexNormals();
		const mesh = new Mesh(geometry, material);
		mesh.castShadow = mesh.receiveShadow = material instanceof MeshPhongMaterial;
		parent.add(mesh);
		return mesh;
	}
}

export const joint = function (parent: Group, x: number, y: number, z: number) {
	const group = new Group();
	group.position.set(x, y, z);
	parent.add(group);
	return group;
};
