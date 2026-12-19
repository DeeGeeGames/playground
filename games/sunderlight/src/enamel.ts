import {
	BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial,
	Vector3, type Group,
} from 'three';

export const gold = 0xeba341;
export const gilt = 0xffdf86;
export const brass = 0xa45625;
export const ink = 0x0b0c20;
export const light = 0x73ffff;
export const ember = 0xff5b17;

// A view-space key keeps the silhouettes legible through a full camera orbit.
// Gold and enamel get a sharp reflected band, inlaid light bypasses shading.
export const enamel = function (hero: boolean) {
	const power = { value: 0 };
	const material = new ShaderMaterial({
		side: DoubleSide, vertexColors: true,
		uniforms: { power, fire: { value: new Color(hero ? 0x37edff : 0xff6815) } },
		vertexShader: `
			attribute float finish;
			varying vec3 pigment;
			varying vec3 face;
			varying vec3 eye;
			varying float glaze;
			void main() {
				vec4 p = modelViewMatrix * vec4(position, 1.);
				face = normalMatrix * normal;
				eye = -p.xyz;
				pigment = color;
				glaze = finish;
				gl_Position = projectionMatrix * p;
			}
		`,
		fragmentShader: `
			uniform float power;
			uniform vec3 fire;
			varying vec3 pigment;
			varying vec3 face;
			varying vec3 eye;
			varying float glaze;
			void main() {
				vec3 n = normalize(face) * (gl_FrontFacing ? 1. : -1.);
				vec3 view = normalize(eye);
				vec3 key = normalize(vec3(-.52, .74, .41));
				float diffuse = dot(n, key);
				vec3 shade = mix(vec3(.26, .28, .47), vec3(.73, .71, .79),
					smoothstep(-.03, .05, diffuse));
				shade += vec3(.44, .39, .27) * smoothstep(.54, .6, diffuse);
				float rim = pow(1. - clamp(dot(n, view), 0., 1.), 3.);
				float shine = smoothstep(.93, .977, dot(n, normalize(key + view)));
				vec3 base = pigment * shade + shine * min(glaze, 1.) * vec3(.76, .63, .46);
				base += mix(vec3(.15, .22, .36), vec3(1., .68, .29),
					smoothstep(.15, .65, n.y - n.x)) * rim * .75;
				base += fire * power * (.03 + .8 * rim);
				if (glaze > 1.) base = pigment * (1.4 + power) + .14 * power;
				gl_FragColor = vec4(base, 1.);
				#include <colorspace_fragment>
			}
		`,
	});
	return { material, power };
};

export type Point = readonly [x: number, y: number, z: number];
type Section = readonly [y: number, width: number, depth: number, z?: number, slope?: number, x?: number];

// All the facets of a rigid part are baked into one vertex-coloured mesh.
export class Facets {
	private readonly points: number[] = [];
	private readonly colors: number[] = [];
	private readonly finishes: number[] = [];
	private readonly tint = new Color();

	triangle(paint: number, a: Point, b: Point, c: Point) {
		this.points.push(...a, ...b, ...c);
		const { r, g, b: blue } = this.tint.setHex(paint);
		this.colors.push(r, g, blue, r, g, blue, r, g, blue);
		const finish = paint === light || paint === ember ? 2 :
			paint === gold || paint === gilt || paint === brass ? 1 : 0.055;
		this.finishes.push(finish, finish, finish);
	}

	// Join successive elliptical cross-sections. Slope raises the outer edges
	// to cut chevrons in the plates without extra overlay meshes.
	shell(paint: number, rows: readonly Section[], sides = 10) {
		let previous: Point[] = [];
		for (const [y, width, depth, z = 0, slope = 0, x = 0] of rows) {
			const ring = Array.from({ length: sides }, function (_, i): Point {
				const angle = i * Math.PI * 2 / sides;
				const s = Math.sin(angle);
				return [x + s * width, y + slope * Math.abs(s), z - Math.cos(angle) * depth];
			});
			for (let i = 0; i < sides; i++) {
				const next = (i + 1) % sides;
				const a = previous[i], b = previous[next], c = ring[i], d = ring[next];
				if (!a || !b || !c || !d) continue;
				this.triangle(paint, a, b, c);
				this.triangle(paint, b, d, c);
			}
			previous = ring;
		}
	}

	// A ridged taper runs along a bent centre line. Its broad faces point
	// toward the given normal, so the same cut works on boots, horns and hair.
	plume(paint: number, start: Point, bend: Point, end: Point, width: number,
		depth = width * 0.6, facing: Point = [0, 0, -1]) {
		const along = new Vector3(...end).sub(new Vector3(...start)).normalize();
		const across = along.clone().cross(new Vector3(...facing));
		if (across.lengthSq() < 0.001) across.crossVectors(along, new Vector3(0, 1, 0));
		across.normalize();
		const ridge = across.clone().cross(along);
		const edge = function (axis: Vector3, scale: number): Point {
			return [bend[0] + axis.x * scale, bend[1] + axis.y * scale, bend[2] + axis.z * scale];
		};
		const left = edge(across, -width), right = edge(across, width);
		const top = edge(ridge, depth), bottom = edge(ridge, -depth);
		for (const tip of [start, end]) {
			this.triangle(paint, tip, left, top);
			this.triangle(paint, tip, top, right);
			this.triangle(paint, tip, right, bottom);
			this.triangle(paint, tip, bottom, left);
		}
	}

	// Thin annular sun seals are also used for the guardian halos.
	arc(paint: number, center: Point, radius: number, width: number, from = 0, to = Math.PI * 2) {
		const [x, y, z] = center;
		const point = function (r: number, i: number): Point {
			const angle = from + i * (to - from) / 48;
			return [x + r * Math.cos(angle), y + r * Math.sin(angle), z];
		};
		for (let i = 0; i < 48; i++) {
			const a = point(radius, i), b = point(radius, i + 1);
			const c = point(radius - width, i), d = point(radius - width, i + 1);
			this.triangle(paint, a, b, c);
			this.triangle(paint, b, d, c);
		}
	}

	attach(parent: Group, material: ShaderMaterial) {
		const geometry = new BufferGeometry();
		geometry.setAttribute('position', new Float32BufferAttribute(this.points, 3));
		geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
		geometry.setAttribute('finish', new Float32BufferAttribute(this.finishes, 1));
		geometry.computeVertexNormals();
		parent.add(new Mesh(geometry, material));
	}
}
