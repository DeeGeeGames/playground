import {
	BackSide, BufferGeometry, Color, Euler, Float32BufferAttribute, Group, Mesh,
	ShaderMaterial, Vector3,
} from 'three';

type Point = readonly [x: number, y: number, z: number];
type Ring = readonly [x: number, y: number, z: number, width: number, depth?: number];

const signedPower = function (n: number, exponent: number) {
	return Math.sign(n) * Math.abs(n) ** exponent;
};

const xAxis = new Vector3(1, 0, 0);
const zAxis = new Vector3(0, 0, 1);
const black = new Color(0x120e25);

// A fixed key and rim in view space keep eyes, armour edges and dark skin legible
// against both the sunlit and night arenas. The luminous swatch carries charge.
export const makeInk = function () {
	const uniforms = { power: { value: 0 }, hit: { value: 0 }, ko: { value: 0 } };
	const fill = new ShaderMaterial({
		uniforms,
		vertexShader: `
			attribute vec4 dye;
			varying vec4 tint;
			varying vec3 n;
			varying vec3 view;
			void main() {
				n = normalMatrix * normal;
				tint = dye;
				vec4 pos = modelViewMatrix * vec4(position, 1.);
				view = -pos.xyz;
				gl_Position = projectionMatrix * pos;
			}`,
		fragmentShader: `
			varying vec3 n;
			varying vec3 view;
			varying vec4 tint;
			uniform float power, hit, ko;
			void main() {
				vec3 N = normalize(n);
				vec3 V = normalize(view);
				vec3 L = normalize(vec3(-.55, .9, .52));
				float diff = dot(N, L);
				float rim = 1. - clamp(dot(N, V), 0., 1.);
				float edge = smoothstep(.54, .88, rim);
				vec3 shade = mix(vec3(.30, .29, .48), vec3(.71, .73, .91), smoothstep(-.15, -.09, diff));
				shade = mix(shade, vec3(1.08, 1.04, 1.), smoothstep(.34, .40, diff));
				vec3 c = tint.rgb * mix(shade, vec3(1.35 + power), tint.a);
				c += vec3(.17, .16, .15) * smoothstep(.956, .97, dot(N, normalize(V + L)));
				c += edge * vec3(.085, .13, .19);
				c += smoothstep(.23, .84, rim) * power * power * vec3(.62, .31, .018);
				c = mix(c, vec3(1., .73, .46), hit * hit * .62);
				gl_FragColor = vec4(c * (1. - .45 * ko), 1.);
				#include <colorspace_fragment>
			}`,
	});
	const line = new ShaderMaterial({
		side: BackSide,
		uniforms: { ink: { value: black } },
		vertexShader: `
			void main() {
				vec4 pos = modelViewMatrix * vec4(position, 1.);
				pos.xyz += normalize(normalMatrix * normal) * .024;
				gl_Position = projectionMatrix * pos;
			}`,
		fragmentShader: `
			uniform vec3 ink;
			void main() {
				gl_FragColor = vec4(ink, 1.);
				#include <colorspace_fragment>
			}`,
	});
	return { fill, line, uniforms };
};

// Sculpt a joint in local coordinates. Sweep elliptical cross sections along
// an arbitrary spine, transporting the width axis around each bend. All the
// coloured parts on this joint are baked into the same indexed draw.
export class Sculpt extends Group {
	private readonly positions: number[] = [];
	private readonly dyes: number[] = [];
	private readonly indices: number[] = [];

	constructor(parent: Group, x = 0, y = 0, z = 0) {
		super();
		this.position.set(x, y, z);
		parent.add(this);
	}

	private sweep(color: number, rings: readonly Ring[], sides: number, axis: Vector3, square: number) {
		const start = this.positions.length / 3;
		const dye = new Color(color);
		const centers = rings.map(([x, y, z]) => new Vector3(x, y, z));
		const u = axis.clone();
		const v = new Vector3();
		const t = new Vector3();
		const p = new Vector3();
		for (const [i, center] of centers.entries()) {
			const ring = rings[i];
			if (!ring) continue;
			const [, , , width, depth = width] = ring;
			t.subVectors(centers[i + 1] ?? center, centers[i - 1] ?? center).normalize();
			if (Math.abs(u.dot(t)) > .985) u.copy(Math.abs(t.z) < .9 ? zAxis : xAxis);
			v.crossVectors(t, u).normalize();
			u.crossVectors(v, t);
			const offset = start + i * sides;
			for (let j = 0; j < sides; j++) {
				const angle = 2 * Math.PI * j / sides;
				p.copy(center)
					.addScaledVector(u, signedPower(Math.cos(angle), square) * width)
					.addScaledVector(v, signedPower(Math.sin(angle), square) * depth);
				this.positions.push(p.x, p.y, p.z);
				this.dyes.push(dye.r, dye.g, dye.b, 0);
				const a = offset + j;
				const b = offset + (j + 1) % sides;
				if (i > 0) this.indices.push(a - sides, b - sides, a, a, b - sides, b);
				if (j > 0 && j < sides - 1) {
					if (i === 0) this.indices.push(offset, b, a);
					if (i === rings.length - 1) this.indices.push(offset, a, b);
				}
			}
		}
	}

	loft(color: number, rings: readonly Ring[], axis: Point = [1, 0, 0], sides = 10, square = 1) {
		this.sweep(color, rings, sides, new Vector3(...axis).normalize(), square);
	}

	oval(color: number, center: Point, radii: Point, rotation: Point = [0, 0, 0], square = 1) {
		const size = Math.max(...radii);
		const divisions = size >= .6 ? 9 : size >= .23 ? 7 : 5;
		const turn = new Euler(...rotation);
		const rings: Ring[] = [];
		for (let i = 0; i <= divisions; i++) {
			const angle = Math.PI * (i / divisions - .5);
			const p = new Vector3(0, signedPower(Math.sin(angle), square) * radii[1], 0).applyEuler(turn);
			const k = Math.max(.008, signedPower(Math.cos(angle), square));
			rings.push([center[0] + p.x, center[1] + p.y, center[2] + p.z, radii[0] * k, radii[2] * k]);
		}
		this.sweep(color, rings, divisions + 3, xAxis.clone().applyEuler(turn), square);
	}

	fang(color: number, from: Point, to: Point, width: number, bend: Point = [0, 0, 0]) {
		const [x, y, z] = from;
		this.loft(color, [
			[x, y, z, width],
			[(x + to[0]) / 2 + bend[0], (y + to[1]) / 2 + bend[1], (z + to[2]) / 2 + bend[2], width * .58],
			[...to, .004],
		], [1, 0, 0], 7);
	}

	// Curve a thin sheet between two wing fingers. Emit both faces so the
	// same material can light the back of the membrane independently.
	membrane(color: number, wrist: Point, a: Point, b: Point, arc: number) {
		const dye = new Color(color);
		const origin = new Vector3(...wrist);
		const left = new Vector3(...a);
		const right = new Vector3(...b);
		const normal = new Vector3().crossVectors(left.clone().sub(origin), right.clone().sub(origin)).normalize();
		const p = new Vector3();
		const count = 6;
		for (const side of [-1, 1]) {
			const base = this.positions.length / 3;
			this.positions.push(...wrist);
			this.dyes.push(dye.r, dye.g, dye.b, 0);
			for (let i = 0; i <= count; i++) {
				const t = i / count;
				p.lerpVectors(left, right, t).lerp(origin, arc * Math.sin(Math.PI * t));
				p.addScaledVector(normal, .019 * side);
				this.positions.push(p.x, p.y, p.z);
				this.dyes.push(dye.r, dye.g, dye.b, 0);
				if (i > 0) {
					if (side > 0) this.indices.push(base, base + i, base + i + 1);
					else this.indices.push(base, base + i + 1, base + i);
				}
			}
		}
	}

	bake(ink: ReturnType<typeof makeInk>, energy: number) {
		if (!this.indices.length) return;
		const geometry = new BufferGeometry();
		geometry.setIndex(this.indices);
		geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
		const swatch = new Color(energy);
		for (let i = 0; i < this.dyes.length; i += 4) {
			if (this.dyes[i] === swatch.r && this.dyes[i + 1] === swatch.g && this.dyes[i + 2] === swatch.b) {
				this.dyes[i + 3] = 1;
			}
		}
		geometry.setAttribute('dye', new Float32BufferAttribute(this.dyes, 4));
		geometry.computeVertexNormals();
		this.add(new Mesh(geometry, ink.fill), new Mesh(geometry, ink.line));
		this.positions.length = this.indices.length = this.dyes.length = 0;
		return geometry;
	}
}
