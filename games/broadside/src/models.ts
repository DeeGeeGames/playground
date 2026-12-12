import {
	BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute,
	Matrix4, type Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const iron = 0x263344;
const inset = 0x101b28;
const steel = 0x51647a;
const plate = 0x91a4b2;
const edge = 0xc7d1d1;
const paint = 0xf39a29;
const light = 0x63f9ff;

// Bake the hard-surface detail into a single vertex-colored mesh per moving part.
// Local forward is -Z. One copy of each mesh serves the entire battery.
const assembly = function () {
	const parts: BufferGeometry[] = [];
	const add = function (shape: BufferGeometry, finish: number, x: number, y: number, z: number) {
		const color = new Color(finish);
		const colors = [];
		for (let i = 0; i < shape.getAttribute('position').count; i++) colors.push(color.r, color.g, color.b);
		shape.setAttribute('color', new Float32BufferAttribute(colors, 3));
		parts.push(shape.translate(x, y, z));
	};
	const box = function (color: number, x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0) {
		add(new BoxGeometry(w, h, d).rotateX(tilt), color, x, y, z);
	};
	const drum = function (color: number, y: number, top: number, bottom: number, height: number) {
		add(new CylinderGeometry(top, bottom, height, 16), color, 0, y, 0);
	};
	const finish = function () {
		const model = mergeGeometries(parts);
		for (const part of parts) part.dispose();
		return model;
	};
	return { add, box, drum, finish };
};

export const turntable = function () {
	const { drum, box, finish } = assembly();
	drum(inset, -2.28, 3.62, 3.86, 0.28);
	drum(steel, -2, 3.04, 3.48, 0.42);
	drum(inset, -1.78, 2.83, 2.84, 0.28);
	drum(paint, -1.6, 2.72, 2.78, 0.14);
	drum(iron, -1.39, 2.42, 2.72, 0.38);
	for (const side of [-1, 1]) {
		box(inset, side * 3.6, -2.22, 0, 0.54, 0.38, 2.15);
		box(plate, side * 3.6, -2, 0, 0.4, 0.12, 1.44);
	}
	return finish();
};

export const cradle = function () {
	const { add, box, drum, finish } = assembly();
	drum(steel, -1.1, 2.24, 2.48, 0.38);
	box(iron, 0, -0.76, 0, 4.4, 1.1, 3.24);
	box(inset, 0, -0.42, 1.9, 3.9, 1.28, 1.1);
	box(steel, 0, -0.85, 2.44, 3.8, 0.38, 0.2);
	for (const side of [-1, 1]) {
		const x = side * 2.12;
		box(inset, x, -0.12, 0, 1.16, 2.3, 3.1);
		box(plate, x, 0.04, 0.25, 1.24, 2.11, 2.8);
		box(edge, x, 0.16, -1.42, 1.25, 1.99, 0.98, 0.36);
		box(steel, x, -0.05, 1.75, 1.27, 1.78, 0.7, -0.32);
		box(paint, x, 0.06, -0.62, 1.29, 2.16, 0.46);
		box(iron, x, 1.111, 0.59, 0.86, 0.074, 1.13);
		for (let i = 0; i < 4; i++) box(steel, x, 1.16, 0.2 + i * 0.26, 0.73, 0.065, 0.115);
		for (const [offset, radius, color] of [[0.71, 0.94, iron], [0.9, 0.68, steel], [1.04, 0.36, inset]] as const) {
			add(new CylinderGeometry(radius, radius, 0.22, 12).rotateZ(Math.PI / 2), color, x + offset * side, 0, 0.14);
		}
		box(paint, x, -0.33, 2.28, 0.94, 0.19, 0.09);
		box(light, side * 1.12, -0.18, 2.48, 1.16, 0.17, 0.1);
	}
	box(plate, 0, 0.17, 2.15, 1.35, 0.72, 0.77);
	box(inset, 0, 0.25, 2.55, 0.98, 0.27, 0.1);
	box(light, 0, 0.27, 2.61, 0.72, 0.14, 0.04);
	return finish();
};

export const emitters = function () {
	const { add, box, finish } = assembly();
	for (const side of [-1, 1]) {
		const x = side * 0.79;
		box(iron, x, 0, -0.97, 1.45, 1.7, 4.1);
		box(steel, x, 0.91, -0.76, 1.29, 0.23, 3.68);
		box(plate, x, 0.95, -1.79, 1.34, 0.31, 1.76);
		box(paint, x, 1.12, -2.35, 1.3, 0.052, 0.33);
		box(inset, x, 1.04, 0.19, 0.9, 0.07, 1.33);
		box(light, x, 1.08, 0.19, 0.14, 0.05, 1.06);
		for (const [z, radius, length, color] of [
			[-3.18, 0.66, 0.83, inset], [-3.8, 0.57, 0.53, steel],
			[-5.76, 0.42, 3.53, iron], [-4.25, 0.47, 0.28, plate], [-5.42, 0.45, 0.24, steel],
			[-7.5, 0.55, 1.21, steel], [-7.1, 0.57, 0.24, paint], [-8.11, 0.56, 0.28, inset],
		] as const) {
			add(new CylinderGeometry(radius, radius, length, 8).rotateX(Math.PI / 2), color, x, 0, z);
		}
		box(plate, x, 0.405, -5.65, 0.18, 0.08, 2.98);
	}
	return finish();
};

// Stepped flight deck, cut into bays. The lip and running lights follow the
// perspective of the row, while the pedestals above it swivel independently.
export const deckBay = function () {
	const { box, finish } = assembly();
	box(inset, 0, -5.75, 0, 9.9, 6.4, 6.4);
	box(steel, 0, -2.57, 0, 9.72, 0.36, 6.32);
	box(iron, 0, -2.38, 0, 9.64, 0.1, 6.09);
	box(inset, 0, -2.29, 2.77, 9.8, 0.19, 0.79);
	box(paint, 0, -2.17, 2.64, 9.58, 0.08, 0.17);
	box(steel, 0, -3.05, 3.26, 9.45, 0.87, 0.19);
	box(inset, 0, -3.01, 3.37, 8.76, 0.49, 0.1);
	box(iron, 0, -3.89, 3.34, 9.59, 0.16, 0.29);
	for (const side of [-1, 1]) {
		box(steel, side * 4.57, -5.45, 3.47, 0.48, 5.6, 0.8);
		box(plate, side * 4.57, -2.5, 3.37, 0.56, 0.29, 0.94);
		box(light, side * 3.2, -3, 3.45, 1.65, 0.13, 0.1);
		box(iron, side * 2.43, -5.81, 3.35, 3.32, 3.15, 0.31);
		box(steel, side * 2.43, -5.71, 3.55, 3.05, 2.91, 0.29);
		box(paint, side * 2.43, -4.58, 3.72, 3.01, 0.37, 0.11);
		for (let i = 0; i < 4; i++) box(iron, side * 2.43, -5.24 - 0.36 * i, 3.74, 2.41, 0.18, 0.19);
	}
	return finish();
};

export const bayTransform = function (position: Vector3, scale: Vector3, spacing: number) {
	return new Matrix4().makeScale(scale.x, scale.y, spacing)
		.multiply(new Matrix4().makeRotationY(-Math.atan2(4, 9)))
		.setPosition(position);
};
