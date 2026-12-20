import * as T from 'three';
import { black, forge, gold, gunmetal, ice, ivory, orange, pivot, rust, sides, steel, teal } from './mech-forge';
import type { Weapon } from './types';

const barrels = function (part: ReturnType<typeof forge>, type: Weapon) {
	const { box, plate, tube } = part;
	switch (type) {
		case 'vulcan':
			tube(gunmetal, 0, 0, -0.3, 0.17, 0.3);
			tube(steel, 0, 0, -0.43, 0.18, 0.08);
			for (let i = 0; i < 5; i++) {
				const x = Math.sin(i * 2 * Math.PI / 5) * 0.096;
				const y = Math.cos(i * 2 * Math.PI / 5) * 0.096;
				tube(black, x, y, -0.78, 0.051, 0.78);
				tube(steel, x, y, -1.16, 0.051, 0.05);
				tube(black, x, y, -1.187, 0.034, 0.013);
			}
			tube(gunmetal, 0, 0, -1.06, 0.173, 0.123);
			tube(gold, 0, 0, -1.035, 0.177, 0.036);
			tube(steel, 0, 0, -0.68, 0.163, 0.055);
			return 1.2;
		case 'salvo':
			plate(orange, 0, 0, -0.04, 0.62, 0.59, 0.94);
			plate(ivory, 0, 0, 0.18, 0.63, 0.6, 0.15);
			plate(gunmetal, 0, 0, -0.5, 0.63, 0.58, 0.2);
			for (const u of [-0.167, 0, 0.167]) {
				for (const v of [-0.167, 0, 0.167]) {
					tube(black, u, v, -0.6, 0.077, 0.064);
					tube(gold, u, v, -0.64, 0.021, 0.09, 'z', 0.06);
				}
			}
			for (const s of sides) box(black, 0, s * 0.094, 0.436, 0.37, 0.08, 0.02);
			return 0.69;
		case 'rocket':
			tube(black, 0, 0, -0.37, 0.25, 1.19);
			tube(orange, 0, 0, -0.49, 0.27, 0.59);
			for (const z of [-0.64, -0.55]) tube(ivory, 0, 0, z, 0.275, 0.054);
			tube(gunmetal, 0, 0, -0.95, 0.29, 0.27);
			tube(steel, 0, 0, -1.1, 0.29, 0.085);
			tube(black, 0, 0, -1.15, 0.237, 0.028);
			tube(rust, 0, 0, -1.18, 0.06, 0.15, 'z', 0.18);
			box(black, 0, 0.278, -0.46, 0.07, 0.064, 0.44);
			return 1.26;
		case 'rail':
			plate(gunmetal, 0, 0, -0.35, 0.43, 0.42, 0.54);
			for (const s of sides) {
				const y = s * 0.116;
				box(steel, 0, y, -1.135, 0.18, 0.12, 1.35);
				box(black, 0, y, -1.63, 0.25, 0.149, 0.46);
				box(teal, 0, y * 0.42, -1.18, 0.196, 0.027, 1.23);
				box(ivory, 0, y * 1.66, -0.71, 0.32, 0.073, 0.87);
				for (let i = 0; i < 4; i++) box(gold, 0, y, -0.67 - 0.108 * i, 0.26, 0.105, 0.043);
			}
			return 1.87;
		case 'arc':
			tube(gunmetal, 0, 0, -0.39, 0.19, 0.46);
			tube(teal, 0, 0, -0.683, 0.123, 0.5);
			tube(ice, 0, 0, -0.97, 0.03, 0.12, 'z', 0.1);
			for (let i = 0; i < 4; i++) tube(steel, 0, 0, -0.53 - i * 0.092, 0.187 - i * 0.014, 0.051);
			for (const s of sides) {
				box(orange, s * 0.217, 0, -0.7, 0.083, 0.17, 0.72);
				box(black, s * 0.201, 0, -1.013, 0.103, 0.188, 0.13);
				box(teal, s * 0.23, 0, -1.088, 0.081, 0.088, 0.034);
			}
			return 1.12;
		case 'scatter':
			plate(rust, 0, 0, -0.39, 0.57, 0.4, 0.59);
			for (const s of sides) {
				const x = s * 0.139;
				tube(steel, x, 0, -0.666, 0.137, 0.43);
				tube(black, x, 0, -0.88, 0.112, 0.02);
				tube(gold, x, 0, -0.769, 0.144, 0.065);
			}
			box(black, 0, 0.2, -0.411, 0.13, 0.073, 0.48);
			return 0.9;
		case 'drone':
			plate(steel, 0, 0, -0.2, 0.5, 0.58, 0.59);
			tube(black, 0, 0, -0.523, 0.221, 0.13);
			tube(teal, 0, 0, -0.6, 0.159, 0.1);
			tube(gunmetal, 0, 0, -0.64, 0.107, 0.05);
			for (const s of sides) {
				plate(ivory, s * 0.219, 0, -0.41, 0.11, 0.68, 0.48, 0.8, 0.21, s * 0.24);
				box(orange, 0, s * 0.247, -0.347, 0.22, 0.06, 0.48);
			}
			return 0.67;
		case 'nova':
			tube(rust, 0, 0, -0.36, 0.28, 0.5);
			tube(gunmetal, 0, 0, -0.64, 0.316, 0.11);
			tube(teal, 0, 0, -0.71, 0.231, 0.062);
			tube(ice, 0, 0, -0.76, 0.136, 0.097, 'z', 0.194);
			for (let i = 0; i < 6; i++) {
				const a = i * Math.PI / 3;
				box(gold, 0.266 * Math.cos(a), 0.266 * Math.sin(a), -0.561, 0.142, 0.117, 0.54, 0, a);
			}
			return 0.83;
	}
};

export const hardpoint = function (parent: T.Group, x: number, y: number, z: number, type: Weapon, armor: T.Material, light: T.Material) {
	const mount = pivot(parent, x, y, z);
	const part = forge();
	part.plate(gunmetal, 0, 0, 0, 0.4, 0.4, 0.62, 0.84);
	part.plate(orange, 0, 0.04, 0.087, 0.451, 0.35, 0.35, 0.87);
	part.box(black, 0, 0, 0.312, 0.26, 0.21, 0.04);
	part.box(teal, 0, 0.034, 0.339, 0.139, 0.039, 0.017);
	const length = barrels(part, type);
	part.finish(mount, armor, light);
	const tip = pivot(mount, 0, 0, -length);
	const flash = new T.Mesh(new T.OctahedronGeometry(1), light);
	const colors = flash.geometry.getAttribute('position').clone();
	const energy = type === 'arc' || type === 'rail' || type === 'nova';
	for (let i = 0; i < colors.count; i++) colors.setXYZ(i, 1, energy ? 1 : 0.72, energy ? 1 : 0.16);
	flash.geometry.setAttribute('color', colors);
	flash.visible = false;
	tip.add(flash);
	let kick = 0, pitch = 0;
	const update = function (dt: number, aim: number) {
		pitch = aim;
		kick = Math.max(0, kick - dt * (type === 'vulcan' ? 9 : 6));
		mount.position.z = z + 0.17 * kick * kick;
		mount.rotation.x = pitch + 0.046 * kick;
		flash.visible = kick > 0.67;
		flash.scale.set(0.21 * kick, 0.21 * kick, 0.37 * kick);
		flash.position.z = -0.26 * kick;
	};
	const fire = function () {
		kick = 1;
		update(0, pitch);
	};
	return { tip, update, fire };
};
