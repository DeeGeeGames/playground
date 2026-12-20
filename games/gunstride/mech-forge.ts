import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The same cut corners, two-tone paint and narrow luminous insets tie all four frames together.
export const black = 0x101623, gunmetal = 0x2e3d50, steel = 0x8196aa, ivory = 0xfff1cd;
export const orange = 0xff6418, rust = 0xbf3015, gold = 0xffb330, teal = 0x34ffff, ice = 0xc5ffff;
export const sides = [-1, 1] as const;

export const pivot = function (parent: T.Object3D, x = 0, y = 0, z = 0) {
	const group = new T.Group();
	group.position.set(x, y, z);
	parent.add(group);
	return group;
};

// Stack octagonal cross sections. Clip the corners in plan, bevel the rims,
// then taper and sweep the top independently of the base.
const shell = function (w: number, h: number, d: number, taper: number, sweep: number) {
	const c = Math.min(w, d) * 0.2;
	const b = Math.min(c * 0.43, h * 0.2);
	const vertices: number[] = [];
	const section = function (y: number, inset: number) {
		const u = y / h + 0.5;
		const x = w / 2 - inset, z = d / 2 - inset;
		const points = [
			[-x + c, -z], [x - c, -z], [x, -z + c], [x, z - c],
			[x - c, z], [-x + c, z], [-x, z - c], [-x, -z + c],
		] as const;
		for (const [p, q] of points) vertices.push(p * (1 + u * (taper - 1)), y, q + u * sweep);
	};
	section(-h / 2, b);
	section(-h / 2 + b, 0);
	section(h / 2 - b, 0);
	section(h / 2, b);
	const indices: number[] = [];
	for (let ring = 0; ring < 24; ring += 8) {
		for (let i = 0; i < 8; i++) {
			const a = ring + i, n = ring + (i + 1) % 8;
			indices.push(a, a + 8, n, n, a + 8, n + 8);
		}
	}
	for (let i = 1; i < 7; i++) indices.push(0, i, i + 1, 24, 25 + i, 24 + i);
	const shape = new T.BufferGeometry();
	shape.setIndex(indices);
	shape.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
	return shape;
};

export const forge = function () {
	const parts: T.BufferGeometry[] = [];
	const lamps: T.BufferGeometry[] = [];
	const add = function (source: T.BufferGeometry, paint: number, x: number, y: number, z: number, pitch = 0, roll = 0, yaw = 0) {
		const g = source.index ? source.toNonIndexed() : source;
		g.deleteAttribute('uv');
		g.deleteAttribute('normal');
		if (pitch) g.rotateX(pitch);
		if (roll) g.rotateZ(roll);
		if (yaw) g.rotateY(yaw);
		g.translate(x, y, z);
		const colors = new Float32Array(g.getAttribute('position').count * 3);
		const tint = new T.Color(paint);
		for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
		g.setAttribute('color', new T.BufferAttribute(colors, 3));
		(paint === teal || paint === ice ? lamps : parts).push(g);
	};
	const box = function (paint: number, x: number, y: number, z: number, w: number, h: number, d: number, pitch = 0, roll = 0, yaw = 0) {
		add(new T.BoxGeometry(w, h, d), paint, x, y, z, pitch, roll, yaw);
	};
	const plate = function (paint: number, x: number, y: number, z: number, w: number, h: number, d: number, taper = 1, sweep = 0, roll = 0) {
		add(shell(w, h, d, taper, sweep), paint, x, y, z, 0, roll);
	};
	const tube = function (paint: number, x: number, y: number, z: number, r: number, length: number, axis: 'x' | 'y' | 'z' = 'z', end = r) {
		add(new T.CylinderGeometry(end, r, length, 10), paint, x, y, z,
			axis === 'z' ? Math.PI / 2 : 0, axis === 'x' ? Math.PI / 2 : 0);
	};
	// One draw per joint plus unlit optical elements if present.
	const finish = function (parent: T.Object3D, armor: T.Material, light: T.Material) {
		for (const shapes of [parts, lamps]) {
			if (!shapes.length) continue;
			const combined = mergeGeometries(shapes);
			combined.computeVertexNormals();
			const mesh = new T.Mesh(combined, shapes === parts ? armor : light);
			mesh.castShadow = shapes === parts;
			mesh.receiveShadow = shapes === parts;
			parent.add(mesh);
		}
	};
	return { box, plate, tube, finish };
};
