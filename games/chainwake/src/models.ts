// Local +X points to the bow. Model origins lie on the waterline.
import {
	BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DodecahedronGeometry,
	Float32BufferAttribute, Group, IcosahedronGeometry, Mesh, MeshLambertMaterial,
	Quaternion, TorusGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import type { Enemy, Loadout } from './rules';

export type VesselKind = 'tug' | 'convoy' | Enemy;

const pitch = 0x151929;
const iron = 0x2b3444;
const steel = 0x556478;
const rim = 0x94b6bc;
const bone = 0xffefd0;
const glass = 0x125572;
const gold = 0xffb619;
const red = 0xf13926;
const wine = 0x981e29;
const teal = 0x1ec8ac;
const sides = [-1, 1];
type Point = [number, number, number];
const up = new Vector3(0, 1, 0);

// Flatten the miniature to a single draw call. Faces share a material, but
// keep sharp normals and their own paint, including the bands on the hull.
class Foundry {
	private readonly parts: BufferGeometry[] = [];

	add(shape: BufferGeometry, paint: number, x: number, y: number, z: number, glow = 1) {
		const part = shape.index ? shape.toNonIndexed() : shape;
		part.translate(x, y, z);
		part.deleteAttribute('uv');
		part.deleteAttribute('normal');
		// Shade the lower edge of each casting. Windows catch the blue
		// horizon at their base and turn dark under the wheelhouse eaves.
		const upper = new Color(paint).multiplyScalar(glow);
		const lower = paint === glass ? new Color(0x51b9ce) : upper.clone().multiplyScalar(0.59);
		const position = part.getAttribute('position');
		const colors = new Float32Array(position.count * 3);
		part.computeBoundingBox();
		const low = part.boundingBox?.min.y ?? y;
		const span = (part.boundingBox?.max.y ?? y) - low;
		const color = new Color();
		for (let i = 0; i < position.count; i++) {
			const mix = span > 0 ? (position.getY(i) - low) / span : 1;
			color.lerpColors(lower, upper, mix).toArray(colors, 3 * i);
		}
		part.setAttribute('color', new BufferAttribute(colors, 3));
		this.parts.push(part);
	}

	box(paint: number, x: number, y: number, z: number, length: number, height: number, width: number, yaw = 0) {
		this.add(new BoxGeometry(length, height, width).rotateY(yaw), paint, x, y, z);
	}

	drum(paint: number, x: number, y: number, z: number, h: number, radius: number, top = radius, n = 8) {
		this.add(new CylinderGeometry(top, radius, h, n), paint, x, y, z);
	}

	rod(paint: number, start: Point, end: Point, radius: number, tip = radius, n = 6) {
		const delta = new Vector3(...end).sub(new Vector3(...start));
		const mid = delta.clone().multiplyScalar(0.5).add(new Vector3(...start));
		const shape = new CylinderGeometry(tip, radius, delta.length(), n);
		shape.applyQuaternion(new Quaternion().setFromUnitVectors(up, delta.normalize()));
		this.add(shape, paint, mid.x, mid.y, mid.z);
	}

	// Sections run aft to fore as [station, half beam]. Flare the hull at
	// the gunwale and inset the deck without triangulating an extruded curve.
	strake(sections: readonly [number, number][], paint: number, low: number, high: number, base: number, top: number, offset = 0) {
		const outline = [...sections, ...[...sections].reverse().map(function ([x, z]): [number, number] { return [x, -z]; })];
		const verts: number[] = [];
		let [ax, az] = outline.at(-1) ?? [0, 0];
		for (const [bx, bz] of outline) {
			const a: Point = [ax * base, low, az * base + offset];
			const b: Point = [bx * base, low, bz * base + offset];
			const c: Point = [bx * top, high, bz * top + offset];
			const d: Point = [ax * top, high, az * top + offset];
			verts.push(...a, ...b, ...c, ...a, ...c, ...d, 0, high, offset, ...d, ...c);
			ax = bx;
			az = bz;
		}
		const shape = new BufferGeometry();
		shape.setAttribute('position', new Float32BufferAttribute(verts, 3));
		this.add(shape, paint, 0, 0, 0);
	}

	finish() {
		const geometry = mergeGeometries(this.parts);
		geometry.computeVertexNormals();
		const model = new Group();
		const mesh = new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true }));
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		model.add(mesh);
		return model;
	}
}

const hull = function (f: Foundry, length: number, width: number, deck: number, paint: number, nose = 0.1, offset = 0) {
	const l = length / 2;
	const w = width / 2;
	const profile: [number, number][] = [
		[-l, w * 0.66], [-l * 0.8, w], [l * 0.38, w], [l * 0.76, w * (0.55 + nose * 0.42)], [l, w * nose],
	];
	f.strake(profile, pitch, -0.22, deck * 0.29, 0.84, 0.93, offset);
	f.strake(profile, paint, deck * 0.29, deck * 0.81, 0.93, 1, offset);
	f.strake(profile, iron, deck * 0.81, deck * 0.96, 1.015, 1.015, offset);
	f.strake(profile, paint, deck * 0.96, deck, 1, 0.99, offset);
	f.strake(profile, steel, deck, deck + 0.016, 0.85, 0.85, offset);
};

const funnel = function (f: Foundry, x: number, y: number, z: number, size: number, stripe = red) {
	f.drum(iron, x, y + 0.2 * size, z, 0.4 * size, 0.34 * size, 0.3 * size);
	f.drum(pitch, x, y + 0.72 * size, z, 0.72 * size, 0.26 * size, 0.22 * size);
	f.drum(stripe, x, y + 0.84 * size, z, 0.2 * size, 0.255 * size);
	f.drum(steel, x, y + 1.08 * size, z, 0.12 * size, 0.275 * size);
	f.drum(pitch, x, y + 1.14 * size, z, 0.025 * size, 0.205 * size);
};

const pennant = function (f: Foundry, x: number, y: number, z: number, size: number, paint: number) {
	f.drum(iron, x, y + size * 0.59, z, size * 1.18, size * 0.032);
	f.drum(bone, x, y + size * 1.16, z, size * 0.11, size * 0.06);
	f.box(paint, x - size * 0.19, y + size, z + size * 0.05, size * 0.4, size * 0.27, size * 0.035, 0.28);
	f.box(paint, x - size * 0.52, y + size * 0.94, z + size * 0.03, size * 0.36, size * 0.24, size * 0.035, -0.44);
};

const cabin = function (f: Foundry, x: number, y: number, z: number, size: number, roof: number, body: number) {
	f.box(iron, x, y + 0.09 * size, z, 1.09 * size, 0.18 * size, 1.27 * size);
	f.box(body, x, y + 0.31 * size, z, size, 0.4 * size, 1.15 * size);
	f.box(glass, x, y + 0.64 * size, z, 0.99 * size, 0.3 * size, 1.13 * size);
	for (const side of sides) {
		f.box(body, x, y + 0.64 * size, z + size * side * 0.556, 0.055 * size, 0.3 * size, 0.05 * size);
		f.box(body, x + 0.49 * size, y + 0.64 * size, z + size * side * 0.19, 0.045 * size, 0.3 * size, 0.06 * size);
		for (const end of sides) f.box(body, x + 0.47 * size * end, y + 0.64 * size, z + 0.54 * size * side, 0.08 * size, 0.3 * size, 0.08 * size);
	}
	f.box(iron, x, y + 0.79 * size, z, 1.18 * size, 0.07 * size, 1.32 * size);
	f.box(roof, x, y + 0.88 * size, z, 1.15 * size, 0.14 * size, 1.29 * size);
};

const tug = function (f: Foundry, paint: number) {
	hull(f, 4.5, 2.01, 0.62, paint, 0.5);
	f.box(paint, -0.45, 0.76, 0, 2.47, 0.27, 1.55);
	cabin(f, -0.13, 0.88, 0, 1.03, paint, bone);
	funnel(f, -1.12, 0.89, 0, 1);
	pennant(f, -0.46, 1.81, -0.44, 0.95, red);
	// Wheelhouse hatch, searchlights and a brass foghorn.
	f.drum(iron, -0.12, 1.88, 0, 0.06, 0.245);
	f.drum(bone, -0.12, 1.92, 0, 0.045, 0.19);
	f.box(steel, -0.12, 1.964, 0, 0.048, 0.053, 0.214);
	f.box(rim, -0.12, 1.99, 0, 0.054, 0.015, 0.214);
	f.box(iron, -0.15, 0.911, 0, 1.35, 0.055, 1.481);
	f.box(steel, -0.15, 0.941, 0, 1.19, 0.022, 1.382);
	f.drum(iron, -0.46, 1.872, -0.44, 0.17, 0.073);
	f.rod(gold, [-0.41, 2, 0.42], [0.02, 2, 0.42], 0.045, 0.105);
	f.rod(pitch, [0.01, 2, 0.42], [0.03, 2, 0.42], 0.07);
	for (const s of sides) {
		// White bands stitched over the orange life ring, and brass portholes.
		const ring = function (paint: number, start: number, arc: number, size: number) {
			const shape = new TorusGeometry(0.128, size, 5, Math.ceil(arc * 2), arc).rotateZ(start);
			f.add(shape, paint, 0.116, 1.201, s * 0.626);
		};
		ring(red, 0, Math.PI * 2, 0.046);
		for (let i = 0; i < 4; i++) ring(bone, Math.PI * i / 2 + 0.58, 0.46, 0.05);
		f.rod(gold, [-0.369, 1.231, 0.58 * s], [-0.369, 1.231, 0.62 * s], 0.117, 0.117, 10);
		f.rod(iron, [-0.369, 1.231, 0.62 * s], [-0.369, 1.231, 0.63 * s], 0.084, 0.084, 10);
		f.box(red, -0.39, 0.786, s * 0.775, 2.1, 0.076, 0.026);
		f.box(pitch, -0.51, 0.671, s * 0.776, 2.24, 0.033, 0.023);
		f.rod(iron, [0.29, 1.87, s * 0.46], [0.48, 1.87, s * 0.46], 0.107);
		f.rod(0xfff5b0, [0.48, 1.87, s * 0.46], [0.5, 1.87, s * 0.46], 0.09);
		f.box(iron, -1.28, 0.915, s * 0.55, 0.59, 0.07, 0.28);
		for (let i = 0; i < 4; i++) f.box(rim, -1.48 + 0.13 * i, 0.964, s * 0.55, 0.049, 0.035, 0.26);
		for (const x of [-1.41, -0.4, 0.61]) {
			f.box(bone, x, 0.606, s * 0.98, 0.065, 0.186, 0.12);
			f.add(new TorusGeometry(0.184, 0.082, 4, 10), pitch, x, 0.378, s * 1.012);
		}
		// Raked bow derrick and twin cable stays.
		f.rod(paint, [0.75, 0.64, 0.67 * s], [1.65, 1.33, 0.45 * s], 0.121, 0.105, 4);
		f.rod(iron, [1.78, 0.63, 0.51 * s], [1.65, 1.33, 0.45 * s], 0.071);
		f.rod(steel, [0.47, 1.69, 0.53 * s], [1.65, 1.33, 0.45 * s], 0.02);
		f.rod(paint, [1.24, 0.85, 0.32 * s], [1.24, 0.85, 0.4 * s], 0.295, 0.295, 10);
		f.rod(iron, [1.24, 0.85, 0.4 * s], [1.24, 0.85, 0.448 * s], 0.137, 0.137, 8);
		f.rod(rim, [1.24, 0.85, 0.448 * s], [1.24, 0.85, 0.487 * s], 0.074);
		f.rod(iron, [1.65, 1.33, 0.46 * s], [1.65, 1.33, 0.553 * s], 0.135);
		f.rod(rim, [1.65, 1.33, 0.553 * s], [1.65, 1.33, 0.566 * s], 0.069);
		f.drum(iron, -1.88, 0.729, 0.53 * s, 0.22, 0.074);
		f.drum(steel, -1.88, 0.838, 0.53 * s, 0.055, 0.106);
	}
	f.box(pitch, 1.36, 0.655, 0, 0.96, 0.044, 1.05);
	f.rod(iron, [1.24, 0.85, -0.32], [1.24, 0.85, 0.32], 0.22);
	f.box(gold, 2.06, 0.649, 0, 0.274, 0.063, 1.046);
	for (let i = -2; i <= 2; i++) {
		f.rod(rim, [1.24, 0.85, 0.13 * i - 0.043], [1.24, 0.85, 0.13 * i + 0.043], 0.23);
		f.box(pitch, 2.06, 0.695, 0.185 * i, 0.21, 0.026, 0.085, 0.49);
	}
	f.rod(red, [1.65, 1.33, -0.54], [1.65, 1.33, 0.54], 0.109);
	f.box(pitch, 2.26, 0.4, 0, 0.12, 0.48, 1.05);
};

const battery = function (f: Foundry, x: number, y: number, z: number, size: number, tubes = 1, direction = 1) {
	f.drum(pitch, x, y + 0.135 * size, z, 0.27 * size, 0.64 * size, 0.54 * size);
	f.drum(red, x, y + 0.48 * size, z, 0.45 * size, 0.58 * size, 0.45 * size);
	f.box(iron, x, y + 0.7 * size, z, 0.31 * size, 0.07 * size, 0.64 * size);
	f.box(bone, x, y + 0.75 * size, z, 0.12 * size, 0.04 * size, 0.66 * size);
	for (let i = 0; i < tubes; i++) {
		const offset = z + (i - (tubes - 1) / 2) * 0.295 * size;
		const barrel = function (a: number, b: number, radius: number, paint: number) {
			const point = function (d: number): Point { return [x + direction * d * size, y + (0.41 + 0.09 * d) * size, offset]; };
			f.rod(paint, point(a), point(b), radius * size);
		};
		barrel(0.36, 0.78, 0.15, iron);
		barrel(0.77, 1.44, 0.09, rim);
		barrel(1.34, 1.63, 0.131, pitch);
		barrel(1.45, 1.53, 0.137, red);
	}
};

const patrol = function (f: Foundry, kind: 'skiff' | 'gunner' | 'ram' | 'mortar') {
	if (kind === 'skiff') {
		hull(f, 3, 1.36, 0.44, red);
		f.add(new DodecahedronGeometry(1).scale(0.64, 0.36, 0.41), iron, -0.15, 0.51, 0);
		f.box(red, -0.36, 0.8, 0, 0.38, 0.08, 0.52);
		f.rod(pitch, [0.34, 0.577, 0], [1.34, 0.62, 0], 0.136, 0.083);
		f.rod(rim, [1.11, 0.611, 0], [1.27, 0.62, 0], 0.109);
		for (const s of sides) {
			f.rod(iron, [-1.56, 0.42, s * 0.4], [-0.72, 0.42, s * 0.4], 0.175, 0.256);
			f.rod(red, [-1.48, 0.42, s * 0.4], [-1.24, 0.42, s * 0.4], 0.225);
			f.box(red, 0.57, 0.48, s * 0.31, 0.9, 0.16, 0.32, s * 0.39);
			f.box(bone, 0.49, 0.57, s * 0.32, 0.14, 0.045, 0.33, s * 0.39);
		}
		return;
	}
	if (kind === 'ram') {
		hull(f, 4.8, 2.15, 0.64, wine);
		cabin(f, -0.84, 0.64, 0, 0.88, red, iron);
		for (const s of sides) {
			f.rod(iron, [-2.39, 0.64, 0.73 * s], [-0.19, 0.64, 0.73 * s], 0.31, 0.43);
			f.rod(red, [-2.16, 0.64, 0.73 * s], [-1.82, 0.64, 0.73 * s], 0.365);
			f.rod(pitch, [-2.44, 0.64, 0.73 * s], [-2.33, 0.64, 0.73 * s], 0.247);
			for (let i = 0; i < 3; i++) f.box(i === 1 ? bone : red, 0.07 + i * 0.42, 0.72, 0.45 * s, 0.32, 0.16, 1.14, -0.5 * s);
			f.box(red, 1.71, 0.5, s * 0.64, 1.93, 0.84, 0.37, s * 0.69);
			f.box(iron, 1.84, 0.56, s * 0.76, 2.08, 0.93, 0.29, s * 0.69);
			f.box(rim, 1.88, 0.86, s * 0.79, 2.11, 0.11, 0.37, s * 0.69);
		}
		return;
	}
	const mortar = kind === 'mortar';
	hull(f, mortar ? 4.5 : 4, mortar ? 2.46 : 1.84, 0.58, red, mortar ? 0.59 : 0.12);
	cabin(f, mortar ? -1.28 : -0.72, 0.58, 0, 0.8, red, iron);
	if (mortar) {
		for (const s of sides) funnel(f, -1.47, 0.58, 0.82 * s, 0.84);
		f.drum(iron, 0.47, 0.83, 0, 0.53, 1.04, 0.85, 10);
		f.drum(red, 0.47, 1.11, 0, 0.12, 0.9, 0.86, 10);
		f.rod(iron, [0.48, 1.14, 0], [1.03, 2, 0], 0.58, 0.46, 10);
		f.rod(gold, [0.96, 1.89, 0], [1.15, 2.19, 0], 0.52, 0.54, 10);
		f.rod(pitch, [1.12, 2.15, 0], [1.17, 2.22, 0], 0.39, 0.39, 10);
	} else {
		funnel(f, -1.51, 0.58, 0, 0.75);
		battery(f, 0.63, 0.58, 0, 1, 2);
		for (const s of sides) f.box(red, -0.32, 0.64, 0.77 * s, 2.21, 0.23, 0.26);
	}
};

const tower = function (f: Foundry) {
	for (const i of sides) for (const j of sides) {
		f.drum(iron, i, 0.26, j, 1.06, 0.48, 0.33);
		f.drum(red, i, 0.5, j, 0.21, 0.47);
	}
	f.drum(pitch, 0, 0.9, 0, 0.48, 1.6, 2);
	f.drum(red, 0, 1.19, 0, 0.21, 2);
	f.drum(steel, 0, 1.31, 0, 0.1, 1.79);
	battery(f, -0.26, 1.35, 0, 1.56, 3);
	for (const s of sides) {
		f.drum(iron, 0, 1.62, 1.51 * s, 0.62, 0.19);
		f.drum(gold, 0, 2, 1.51 * s, 0.22, 0.15);
	}
};

const convoy = function (f: Foundry) {
	hull(f, 6, 2.64, 0.77, teal, 0.36);
	f.box(bone, -1.85, 1, 0, 1.17, 0.5, 1.88);
	cabin(f, -1.8, 1.24, 0, 1.29, teal, bone);
	funnel(f, -2.59, 0.78, 0, 1.28, teal);
	pennant(f, -1.71, 2.44, 0, 0.94, gold);
	for (const s of sides) {
		for (let i = 0; i < 2; i++) {
			const x = -0.46 + i * 1.45;
			const z = 0.51 * s;
			f.box((s < 0) === (i === 1) ? teal : bone, x, 1.14, z, 1.34, 0.73, 0.95);
			for (const rail of sides) f.box(steel, x + 0.41 * rail, 1.17, z, 0.09, 0.74, 0.96);
		}
		f.rod(teal, [1.98, 0.81, s * 0.63], [1.83, 2.01, s * 0.51], 0.108);
	}
	f.rod(teal, [1.83, 2.01, -0.6], [1.83, 2.01, 0.6], 0.108);
};

export const makeBall = function (head: Loadout['head'] = 'iron'): Group {
	const f = new Foundry();
	const glow = head === 'shock' ? 0x46faff : head === 'razor' ? 0xff5c29 : gold;
	f.add(new IcosahedronGeometry(0.735, 1), iron, 0, 0, 0);
	for (const s of sides) {
		f.add(new TorusGeometry(0.642, 0.063, 5, 16).rotateX(Math.PI / 2), glow, 0, s * 0.36, 0, 2.1);
		f.drum(pitch, 0, s * 0.67, 0, 0.17, 0.35);
		f.add(new CylinderGeometry(0.221, 0.221, 0.069, 8), glow, 0, s * 0.77, 0, 2.3);
	}
	if (head === 'razor') {
		f.drum(steel, 0, 0, 0, 0.13, 0.82, 0.82, 16);
		for (let i = 0; i < 12; i++) {
			const a = i * Math.PI / 6;
			f.box(bone, 0.809 * Math.cos(a), 0, 0.809 * Math.sin(a), 0.33, 0.094, 0.32, 0.61 - a);
		}
	} else {
		for (let i = 0; i < 8; i++) {
			const position = function (r: number): Point { return [Math.cos(i * Math.PI / 4) * r, 0, Math.sin(i * Math.PI / 4) * r]; };
			f.rod(pitch, position(0.63), position(0.78), 0.21, 0.17);
			f.rod(head === 'shock' ? glow : rim, position(0.78), position(1), 0.153, head === 'shock' ? 0.133 : 0, 5);
		}
	}
	return f.finish();
};

const light = function (f: Foundry) {
	f.drum(iron, 0, 0.322, 0, 0.088, 0.206, 0.175);
	f.drum(bone, 0, 0.496, 0, 0.289, 0.14, 0.086);
	f.drum(red, 0, 0.501, 0, 0.105, 0.127, 0.103);
	f.drum(iron, 0, 0.647, 0, 0.043, 0.131);
	f.add(new CylinderGeometry(0.073, 0.073, 0.12, 8), 0xffd65e, 0, 0.72, 0, 2.8);
	f.drum(red, 0, 0.817, 0, 0.104, 0.123, 0);
};

const dock = function (f: Foundry) {
	f.box(0xb77749, 0.18, 0.107, 0.76, 0.91, 0.12, 0.29);
	for (const x of [-0.19, 0.02, 0.42, 0.6]) f.drum(iron, x, 0.075, 0.862, 0.28, 0.032);
	for (const x of [-0.108, 0.018]) f.box(x > 0 ? red : bone, x, 0.226, 0.745, 0.12, 0.119, 0.13);
	f.box(steel, 0.12, 0.322, 0.21, 0.53, 0.104, 0.38);
	f.box(gold, 0.06, 0.42, 0.21, 0.25, 0.138, 0.21);
	f.box(glass, 0.088, 0.462, 0.21, 0.2, 0.063, 0.214);
	f.rod(gold, [0.02, 0.393, 0.21], [0.67, 0.731, 0.21], 0.067, 0.032, 4);
	f.rod(iron, [0.02, 0.39, 0.21], [0.02, 0.693, 0.21], 0.021);
	f.rod(iron, [0.02, 0.693, 0.21], [0.67, 0.731, 0.21], 0.009);
	f.rod(iron, [0.67, 0.725, 0.21], [0.67, 0.409, 0.21], 0.008);
	f.box(gold, 0.67, 0.407, 0.21, 0.05, 0.062, 0.047);
};

const wreck = function (f: Foundry) {
	const rust = 0x934434;
	// The broken keel and exposed ribs of a ship stranded on the shoal.
	f.box(iron, 0.04, 0.293, 0, 0.72, 0.051, 0.22);
	for (const s of sides) {
		f.box(rust, -0.217, 0.356, 0.13 * s, 0.3, 0.159, 0.034);
		f.box(rust, 0.287, 0.35, 0.08 * s, 0.239, 0.14, 0.045, 0.5 * s);
		for (let i = 0; i < 5; i++) {
			const x = i * 0.068 - 0.1;
			f.rod(0x5d3841, [x, 0.316, 0], [x, 0.407 - i * 0.014, s * 0.142], 0.011);
		}
	}
	f.box(0xb56942, -0.203, 0.415, 0, 0.216, 0.096, 0.216);
	f.rod(iron, [-0.226, 0.426, 0], [-0.269, 0.572, -0.055], 0.058, 0.049);
	f.rod(rust, [-0.251, 0.527, -0.036], [-0.262, 0.561, -0.049], 0.054);
};

export const makeIsland = function (seed: number): Group {
	const f = new Foundry();
	const type = Math.abs(Math.floor(seed)) % 4;
	const scrub = type === 3;
	const turf = scrub ? 0xaf9c64 : 0x648956;
	const stone = scrub ? 0x866c62 : 0x505065;
	// Overlap low ledges with a thin shelf of white surf at their feet.
	f.drum(0x90d9d2, 0, -0.04, 0, 0.065, 1.01, 0.976, 14);
	f.drum(stone, 0, 0.077, 0, 0.205, 0.89, 0.7, 10);
	f.drum(turf, 0, 0.231, 0, 0.116, 0.714, 0.563, 9);
	for (let i = 0; i < 13; i++) {
		const a = seed * 2.7 + i * 2 * Math.PI / 13;
		const size = 0.271 + 0.082 * Math.sin(seed + i * 26);
		const height = 0.211 + 0.118 * Math.cos(seed - i * 2.47);
		const x = 0.689 * Math.cos(a);
		const z = 0.689 * Math.sin(a);
		const ledge = new DodecahedronGeometry(1).scale(size, height, size).rotateY(a);
		f.add(ledge, i % 3 ? stone : 0x757283, x, 0.046, z);
		if (height > 0.235) f.drum(turf, x, height + 0.018, z, 0.087, size * 0.69, size * 0.47, 6);
		if (height < 0.15) {
			f.drum(0xd6f6e9, x * 1.36, -0.015, z * 1.36, 0.03, 0.166, 0.15, 7);
			f.add(new DodecahedronGeometry(0.121), stone, x * 1.36, 0.02, z * 1.36);
		}
	}
	if (type === 0) light(f);
	if (type === 2) dock(f);
	if (scrub) wreck(f);
	for (let i = 0; i < (type === 1 ? 12 : 4); i++) {
		const a = i * 2.4 + seed;
		const r = type === 1 ? 0.542 * Math.sqrt(i / 12) : 0.471;
		const x = Math.cos(a) * r;
		const z = Math.sin(a) * r;
		if (type === 2 && z > -0.04) continue;
		if (scrub) {
			if (Math.abs(z) > 0.24) f.add(new DodecahedronGeometry(0.138).scale(1, 1.17, 1), stone, x, 0.318, z);
			continue;
		}
		const size = 0.105 + 0.045 * Math.sin(i * 41 + seed) + (0.5 - r) * 0.13;
		f.drum(0x5b3d39, x, 0.32, z, 0.11, 0.025);
		f.drum(0x195345, x, 0.319 + size, z, size * 2, size, 0, 6);
		f.drum(i % 3 ? 0x3c8155 : 0x8ab955, x, 0.319 + 1.9 * size, z, size * 2.35, size * 0.84, 0, 6);
	}
	return f.finish();
};

// Sawtooth drives a pair of toothed cutters through the channel.
const dredger = function (f: Foundry) {
	hull(f, 8.4, 4.15, 1.08, wine, 0.57);
	f.box(iron, -0.58, 1.34, 0, 4.99, 0.51, 3.3);
	cabin(f, -1.46, 1.59, 0, 1.73, red, bone);
	pennant(f, -1.73, 3.22, 0, 1.54, red);
	for (const s of sides) {
		funnel(f, -3.12, 1.1, s, 1.82);
		f.box(red, 0.86, 1.67, 0.68 * s, 2.46, 0.17, 1.26);
		for (let i = 0; i < 3; i++) f.box(pitch, 0.12 + 0.72 * i, 1.77, s * 0.67, 0.34, 0.079, 1.25, -s * 0.41);
		for (let i = 0; i < 4; i++) {
			const x = (i - 2) * 1.24;
			f.box(red, x, 1.11, 1.91 * s, 1.12, 0.55, 0.7);
			f.rod(iron, [x, 1.21, 2.21 * s], [x, 1.39, 2.77 * s], 0.18);
		}
		f.box(wine, 2.52, 0.89, s * 1.36, 3, 0.87, 0.85, -s * 0.18);
		const x = 3.77;
		const z = s * 1.54;
		f.drum(pitch, x, 0.65, z, 1.2, 1.18, 1.18, 12);
		f.drum(red, x, 1.26, z, 0.2, 1.24, 0.79, 12);
		f.drum(gold, x, 1.48, z, 0.25, 0.53);
		f.drum(iron, x, 1.6, z, 0.14, 0.31);
		for (let i = 0; i < 12; i++) {
			const a = i * Math.PI / 6;
			f.box(i % 2 ? rim : bone, x + Math.cos(a) * 1.22, 0.65, z + Math.sin(a) * 1.22, 0.54, 1, 0.29, -a + s * 0.68);
			if (i % 2) f.box(pitch, x + Math.cos(a) * 0.42, 1.62, z + Math.sin(a) * 0.42, 0.211, 0.05, 0.164, -a + 0.22);
		}
	}
};

// Red Kite has two floats, torpedo tubes and a stern slip for its skiffs.
const carrier = function (f: Foundry) {
	for (const s of sides) {
		hull(f, 10.45, 2, 1.04, red, 0.13, s * 1.86);
		funnel(f, -3.91, 1.05, s * 1.86, 1.3);
		f.box(iron, -2.18, 1.22, s * 2.04, 2.11, 0.34, 0.84);
		for (let i = 0; i < 6; i++) f.box(rim, i * 0.319 - 2.99, 1.417, s * 2.04, 0.111, 0.082, 0.76);
		f.drum(pitch, 0.97, 1.41, s * 1.99, 0.84, 0.74, 0.68);
		f.drum(gold, 0.97, 1.84, s * 1.99, 0.2, 0.7);
		f.drum(iron, 0.97, 1.98, s * 1.99, 0.11, 0.53);
		for (const j of sides) {
			const z = s * 1.86 + j * 0.32;
			f.rod(iron, [1.87, 1.22, z], [4.29, 1.22, z], 0.28);
			f.rod(red, [3.71, 1.22, z], [4.19, 1.22, z], 0.294);
			f.rod(bone, [4.12, 1.22, z], [4.2, 1.22, z], 0.298);
		}
		f.box(red, -2.11, 1.37, s * 1.05, 3.83, 0.76, 0.37);
		f.box(bone, -2.11, 1.77, s * 1.05, 3.84, 0.084, 0.138);
	}
	f.box(iron, -0.41, 0.9, 0, 5.93, 1.04, 2.4);
	f.add(new BoxGeometry(2.2, 0.3, 1.81).rotateZ(0.48), steel, -4.18, 0.75, 0);
	for (let i = 0; i < 4; i++) f.box(gold, -3.15 + i * 0.54, 1.44, 0, 0.22, 0.08, 1.62);
	cabin(f, -0.13, 1.41, 0, 1.91, red, bone);
	f.box(bone, 0.31, 3.237, 0, 0.713, 0.038, 0.713, Math.PI / 4);
	f.box(red, 0.31, 3.262, 0, 0.287, 0.024, 0.287, Math.PI / 4);
	f.drum(iron, -0.36, 3.79, 0, 1.17, 0.135, 0.075);
	f.box(steel, -0.36, 4.34, 0, 0.24, 0.29, 1.74, 0.5);
	f.box(bone, -0.36, 4.49, 0, 0.19, 0.08, 1.7, 0.5);
	battery(f, 1.81, 1.43, 0, 1.28, 2);
};

const citadel = function (f: Foundry) {
	hull(f, 12, 5.8, 1.4, red, 0.32);
	f.box(iron, -0.16, 1.73, 0, 5.68, 0.68, 4.41);
	for (const s of sides) {
		battery(f, 3.54 * s, 1.43, 0, 1.99, 3, s);
		for (let i = -1; i <= 1; i++) {
			const x = i * 2.11;
			f.drum(pitch, x, 1.63, s * 2.44, 0.63, 0.89);
			f.drum(red, x, 2.07, s * 2.44, 0.41, 0.79, 0.68);
			for (const j of sides) {
				const a = x + 0.236 * j;
				f.rod(iron, [a, 2, s * 2.85], [a, 2.23, s * 3.82], 0.183);
				f.rod(gold, [a, 2.18, s * 3.57], [a, 2.24, s * 3.78], 0.191);
			}
		}
		for (const j of sides) funnel(f, 1.52 * j - 0.13, 2.06, 1.15 * s, 1.67, gold);
	}
	f.drum(wine, 0, 2.58, 0, 1.03, 1.55, 1.32);
	f.drum(bone, 0, 3.13, 0, 0.24, 1.51, 1.51, 10);
	f.drum(glass, 0, 3.52, 0, 0.56, 1.31, 1.41, 10);
	f.drum(red, 0, 3.96, 0, 0.42, 1.56, 1.24, 10);
	f.drum(gold, 0, 4.19, 0, 0.16, 0.96, 0.96, 10);
	f.drum(pitch, 0, 4.27, 0, 0.05, 0.713, 0.713, 10);
	f.drum(red, 0, 4.36, 0, 0.19, 0.47, 0.32, 10);
	for (let i = 0; i < 10; i++) {
		const angle = i * Math.PI / 5;
		f.drum(gold, Math.cos(angle) * 1.18, 4.26, Math.sin(angle) * 1.18, i % 2 ? 0.75 : 1.26, 0.24, 0.071, 4);
	}
	pennant(f, 0, 4.23, 0, 1.81, red);
};

export const makeVessel = function (kind: VesselKind, paint = gold): Group {
	const f = new Foundry();
	switch (kind) {
		case 'tug': tug(f, paint); break;
		case 'tower': tower(f); break;
		case 'convoy': convoy(f); break;
		case 'dredger': dredger(f); break;
		case 'carrier': carrier(f); break;
		case 'citadel': citadel(f); break;
		default: patrol(f, kind);
	}
	return f.finish();
};
