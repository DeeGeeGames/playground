import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Static fittings share one vertex-painted mesh per articulated part.
export const assembly = function () {
	const pieces: T.BufferGeometry[] = [];
	const paint = function (color: number, geo: T.BufferGeometry, x: number, y: number, z: number) {
		const shape = geo.index ? geo.toNonIndexed() : geo;
		shape.deleteAttribute('uv');
		const c = new T.Color(color);
		const colors = new Float32Array(shape.getAttribute('position').count * 3);
		for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
		shape.setAttribute('color', new T.BufferAttribute(colors, 3));
		pieces.push(shape.translate(x, y, z));
	};
	const box = function (c: number, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0, turn = 0) {
		paint(c, new T.BoxGeometry(w, h, d).rotateZ(roll).rotateY(turn), x, y, z);
	};
	const jet = function (c: number, x: number, y: number, z: number, front: number, back: number, depth: number, sides = 12) {
		paint(c, new T.CylinderGeometry(back, front, depth, sides).rotateX(Math.PI / 2), x, y, z);
	};
	const hull = function (c: number, x: number, y: number, z: number, w: number, h: number, d: number, taper = 1) {
		const shape = new T.CylinderGeometry(1, 1, d, 8, Math.PI / 8).rotateX(Math.PI / 2);
		const p = shape.getAttribute('position');
		for (let i = 0; i < p.count; i++) {
			const ratio = p.getZ(i) > 0 ? 1 : taper;
			p.setXY(i, p.getX(i) * w * ratio * 0.54, p.getY(i) * h * ratio * 0.54);
		}
		shape.computeVertexNormals();
		paint(c, shape, x, y, z);
	};
	const mesh = function (lit = true) {
		const material = lit ? new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.65, metalness: 0.16 })
			: new T.MeshBasicMaterial({ vertexColors: true });
		return new T.Mesh(mergeGeometries(pieces), material);
	};
	return { box, jet, hull, paint, mesh };
};

export const triangles = function () {
	const p: number[] = [];
	const c: number[] = [];
	const face = function (color: T.ColorRepresentation, a: T.Vector3, b: T.Vector3, d: T.Vector3) {
		const { r, g, b: blue } = new T.Color(color);
		for (const vertex of [a, b, d]) {
			p.push(vertex.x, vertex.y, vertex.z);
			c.push(r, g, blue);
		}
	};
	const geometry = function () {
		const geo = new T.BufferGeometry();
		geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
		geo.setAttribute('color', new T.Float32BufferAttribute(c, 3));
		return geo;
	};
	return { face, geometry };
};
