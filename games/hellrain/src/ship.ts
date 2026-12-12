import * as T from 'three';
import { assembly } from './geometry';
import { altitude, type Ground } from './flight';
import type { Battle } from './simulation';

const dark = 0x151726;
const seam = 0x080e19;
const steel = 0x50617a;
const paint = 0xe7edef;
const orange = 0xff5213;
const light = 0x72faff;

const mount = function (side: number) {
	const turret = new T.Group();
	const plate = assembly();
	plate.hull(steel, 0, 0, 0, 1.04, 0.76, 1.64);
	plate.hull(paint, 0, 0.1, -0.26, 1.12, 0.76, 0.87);
	plate.box(orange, 0, 0.49, -0.26, 0.36, 0.03, 0.86);
	plate.hull(seam, 0, 0, 0.84, 0.7, 0.4, 0.09);
	for (const x of [-0.23, 0.23]) {
		plate.jet(dark, x, 0, -1.36, 0.13, 0.18, 1.34, 8);
		plate.jet(steel, x, 0, -1.94, 0.17, 0.17, 0.3, 8);
	}
	turret.add(plate.mesh());
	const muzzle = new T.Object3D();
	muzzle.position.z = -2.1;
	turret.add(muzzle);
	turret.position.set(side * 1.78, 1.48, -0.22);
	return { turret, muzzle };
};

export const buildShip = function () {
	const root = new T.Group();
	const body = assembly();
	const lamps = assembly();
	const sides = [-1, 1];
	const mounts = sides.map(mount);
	const mains: T.Object3D[] = [];
	const engines: T.Object3D[] = [];
	body.hull(dark, 0, -0.12, -0.1, 3.5, 2.0, 6.2, 0.77);
	body.hull(steel, 0, 0.1, -3.8, 2.62, 1.4, 1.9, 0.4);
	body.hull(paint, 0, 0.56, -0.78, 2.71, 1.21, 4.2, 0.84);
	body.hull(seam, 0, 1.07, -1.32, 1.84, 1.1, 3.1, 0.44);
	body.hull(0x197b9a, 0, 1.13, -1.55, 1.74, 1.12, 2.42, 0.47);
	body.hull(orange, 0, 0.9, 0.95, 1.54, 1.1, 1.45, 1.17);
	body.hull(dark, 0, 0.56, 2.04, 1.4, 1.24, 1.09);
	for (let i = 0; i < 5; i++) body.box(steel, 0, 1.2, 1.83 + i * 0.15, 0.94, 0.08, 0.065);
	for (const s of sides) {
		body.hull(dark, s * 1.92, 0, -0.04, 1.75, 1.9, 4.86, 0.93);
		body.hull(paint, s * 1.92, 0.28, -0.22, 1.77, 1.58, 3.4);
		body.box(seam, s * 1.79, 1.08, -0.23, 1.02, 0.19, 1.24);
		// Swept wings with contrasting identification bands and end plates.
		const bands = [
			[dark, 3.99, 4.9], [paint, 3.82, 2.83], [orange, 5.22, 0.74], [paint, 5.77, 0.31], [dark, 6.16, 0.36],
		] as const;
		bands.forEach(function ([color, x, width], i) {
			body.box(color, s * x, i === 0 ? -0.17 : 0.06, 0.34 + (x - 3.9) * 0.53,
				width, i === 0 ? 0.46 : 0.12, i === 0 ? 2.16 : 1.92, 0, -s * 0.48);
		});
		body.hull(steel, s * 6.15, 0.08, 1.36, 0.48, 0.46, 2.56, 0.49);
		body.box(orange, s * 6.31, 0.47, 1.93, 0.14, 1.14, 1.21, -s * 0.38);
		lamps.box(light, s * 6.17, 0.1, 2.68, 0.24, 0.16, 0.11);
		// Outboard thrust pods, heat shields and luminous exhaust throats.
		const x = s * 3.85;
		body.jet(dark, x, 0.04, 0.34, 0.83, 0.98, 4.6);
		body.hull(orange, x, 0.17, -0.25, 1.93, 1.86, 2.84, 0.88);
		body.hull(paint, x, 0.13, 1.18, 2.04, 1.98, 0.98);
		body.box(dark, x, 1.1, 0.57, 0.49, 0.11, 1.94);
		for (let i = 0; i < 4; i++) body.box(steel, x, 1.17, 0.77 + i * 0.2, 0.41, 0.06, 0.085);
		body.jet(steel, x, 0, 2.1, 1.04, 0.9, 0.44);
		body.jet(seam, x, 0, 2.63, 0.95, 0.73, 0.73);
		body.jet(steel, x, 0, 2.93, 0.83, 0.78, 0.17);
		lamps.jet(0x0583ff, x, 0, 3.06, 0.7, 0.6, 0.12);
		lamps.jet(light, x, 0, 3.13, 0.49, 0.49, 0.16);
		lamps.jet(0xffffff, x, 0, 3.24, 0.34, 0.24, 0.2);
		const exhaust = new T.Object3D();
		exhaust.position.set(x, 0, 3.34);
		engines.push(exhaust);
		root.add(exhaust);
		// Twin vertical stabilizers and rear service hatches.
		body.box(dark, s * 2.24, 1.29, 1.8, 0.26, 2.4, 1.48, -s * 0.26);
		body.box(orange, s * 2.55, 2.44, 1.8, 0.27, 0.39, 1.49, -s * 0.26);
		body.box(paint, s * 2.45, 2.1, 1.8, 0.28, 0.19, 1.5, -s * 0.26);
		body.hull(steel, s * 1.77, 0.04, 2.23, 1.3, 1.46, 1.02);
		body.hull(seam, s * 1.77, 0.05, 2.83, 1.07, 1.01, 0.27);
		for (let j = 0; j < 3; j++) lamps.box(light, s * 1.77, -0.2 + j * 0.21, 2.98, 0.6, 0.08, 0.05);
		body.hull(dark, s * 2.56, -0.64, -2.32, 1.0, 0.99, 2.42);
		body.jet(steel, s * 2.56, -0.62, -3.91, 0.32, 0.47, 1.67);
		const barrel = new T.Object3D();
		barrel.position.set(s * 2.56, -0.62, -4.76);
		mains.push(barrel);
		root.add(barrel);
	}
	body.hull(steel, 0, -0.06, 2.98, 2.24, 1.26, 0.38);
	body.hull(seam, 0, -0.04, 3.21, 1.87, 0.91, 0.19);
	for (const s of sides) {
		body.box(orange, s * 0.93, 0.45, 3.05, 0.26, 0.24, 0.32, -s * 0.68);
		for (let j = 0; j < 3; j++) body.box(steel, s * 0.41, -0.25 + j * 0.18, 3.32, 0.56, 0.08, 0.06);
	}
	lamps.box(0xff4011, 0, 0.7, 2.9, 0.64, 0.12, 0.11);
	root.add(body.mesh(), lamps.mesh(), ...mounts.map(m => m.turret));
	const local = new T.Vector3();
	const aim = function (battle: Battle, t: number, title: boolean) {
		const { ship } = battle;
		root.position.set(ship.x, altitude + Math.sin(t * 2.7) * 0.19, ship.z);
		root.rotation.set(ship.vz * 0.003 - 0.09, ship.yaw, ship.bank + Math.sin(t * 2) * 0.025, 'YXZ');
		root.updateMatrixWorld();
		mounts.forEach(function ({ turret }, i) {
			const point: Ground = title ? { x: i * 18 - 13, z: -19 } : battle.turrets[i]?.point ?? battle.target;
			local.set(point.x, 0, point.z);
			root.worldToLocal(local).sub(turret.position);
			turret.rotation.set(Math.atan2(local.y, Math.hypot(local.x, local.z)), Math.atan2(-local.x, -local.z), 0, 'YXZ');
		});
	};
	return { root, mounts, engines, mains, aim };
};
