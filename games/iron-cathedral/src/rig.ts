import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const black = 0x10161e;
const iron = 0x283442;
const steel = 0x617080;
const bone = 0xe3decb;
const amber = 0xff9818;
const light = 0x66faff;
const sides = [-1, 1] as const;
const shoulder = 2.25;

// Bake the paint into each moving assembly so the small fittings and markings
// don't need their own draw calls.
const assembly = function () {
	const pieces: THREE.BufferGeometry[] = [];
	const add = function (source: THREE.BufferGeometry, paint: number, x: number, y: number, z: number) {
		const geometry = source.index ? source.toNonIndexed() : source;
		const tint = new THREE.Color(paint);
		const colors = new Float32Array(geometry.getAttribute('position').count * 3);
		for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
		geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
		geometry.deleteAttribute('uv');
		pieces.push(geometry.translate(x, y, z));
	};
	const box = function (paint: number, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0) {
		add(new THREE.BoxGeometry(w, h, d).rotateZ(roll), paint, x, y, z);
	};
	const plate = function (paint: number, x: number, y: number, z: number, w: number, h: number, d: number, cut: number) {
		const bevel = Math.min(0.04, cut * 0.35);
		const a = w / 2 - bevel;
		const b = h / 2 - bevel;
		const shape = new THREE.Shape();
		shape.moveTo(-a, b - cut);
		shape.lineTo(-a + cut, b);
		shape.lineTo(a - cut, b);
		shape.lineTo(a, b - cut);
		shape.lineTo(a, -b + cut);
		shape.lineTo(a - cut, -b);
		shape.lineTo(-a + cut, -b);
		shape.lineTo(-a, -b + cut);
		shape.closePath();
		const panel = new THREE.ExtrudeGeometry(shape, {
			depth: d - 2 * bevel, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1,
		});
		add(panel, paint, x, y, z - d / 2 + bevel);
	};
	const drum = function (paint: number, x: number, y: number, z: number, radius: number, length: number, segments = 10) {
		add(new THREE.CylinderGeometry(radius, radius, length, segments).rotateX(Math.PI / 2), paint, x, y, z);
	};
	const attach = function (parent: THREE.Object3D, material: THREE.Material) {
		const mesh = new THREE.Mesh(mergeGeometries(pieces), material);
		parent.add(mesh);
		return mesh;
	};
	return { add, box, plate, drum, attach };
};

const chassis = function (hero: boolean) {
	const base = assembly();
	if (hero) {
		// A captive carriage runs on the two rails under the player's feet.
		base.plate(iron, 0, 0.12, 0, 4.7, 0.36, 3.2, 0.12);
		base.box(amber, 0, 0.2, 1.62, 3.9, 0.085, 0.055);
		for (const s of sides) base.box(steel, s * 2, 0.25, 0, 0.4, 0.5, 3.4);
	}
	base.plate(iron, 0, 2.34, 0, 2.48, 0.79, 1.26, 0.24);
	base.add(new THREE.CylinderGeometry(0.79, 0.66, 0.7, 12), steel, 0, 2.83, 0);
	for (const s of sides) {
		const x = 1.12 * s;
		base.plate(steel, x, 0.24, -0.1, 1.26, 0.48, 2, 0.14);
		base.box(black, x, 1.01, -0.17, 0.74, 1.51, 0.85);
		base.box(iron, x, 1.94, -0.13, 0.9, 1.35, 0.95, 0.26 * s);
		base.plate(bone, x, 1.26, -0.61, 0.94, 1.29, 0.65, 0.2);
		base.plate(steel, 1.33 * s, 2.24, 0, 0.49, 1.24, 1.38, 0.11);
		base.box(iron, x, 0.96, -0.93, 0.54, 0.21, 0.06);
		if (!hero) continue;
		base.plate(amber, x, 1.59, -0.95, 0.77, 0.21, 0.11, 0.06);
		base.box(black, x, 0.14, -0.1, 1.29, 0.26, 2.1);
		for (const offset of [-0.21, 0.21]) {
			base.add(new THREE.CylinderGeometry(0.09, 0.09, 1.8, 8), steel, x + offset, 1.26, 0.4);
			base.add(new THREE.CylinderGeometry(0.14, 0.14, 0.8, 8), iron, x + offset, 0.85, 0.4);
		}
	}
	return base;
};

const upperBody = function (hero: boolean, pivot: THREE.Group, armor: THREE.Material, lights: THREE.Material) {
	const body = assembly();
	const lamps = assembly();
	body.plate(iron, 0, -0.16, 0, 2.83, 2.22, 1.71, 0.43);
	body.plate(black, 0, 0.88, -0.32, 1.19, 0.95, 1.16, 0.24);
	body.plate(bone, 0, 1.15, -0.33, 1.25, 0.51, 1.29, 0.15);
	lamps.box(light, 0, 0.89, -0.91, 0.79, 0.1, 0.06);
	body.plate(steel, 0, -0.07, -0.87, 2.44, 1.16, 0.37, 0.31);
	body.plate(black, 0, -0.26, -1.02, 0.82, 1.22, 0.26, 0.21);
	for (let i = 0; i < 3; i++) lamps.box(light, 0, 0.01 - 0.21 * i, -1.15, 0.45, 0.08, 0.04);
	body.plate(steel, 0, 0, 0.76, 1.37, 1.86, 0.9, 0.21);
	body.plate(bone, 0, 0.31, 1.21, 1.23, 1.09, 0.25, 0.16);
	body.box(black, 0, -0.5, 1.22, 1.1, 0.46, 0.1);
	for (const s of sides) {
		body.box(bone, 0.73 * s, 0.03, -1.06, 0.97, 0.26, 0.1, 0.37 * s);
		body.plate(steel, 1.52 * s, 0.22, 0, 0.85, 1.51, 1.58, 0.23);
		body.plate(amber, 1.52 * s, 0.71, 0, 0.94, 0.82, 1.85, 0.19);
		body.plate(black, 0.96 * s, -0.09, 0.85, 0.63, 1.7, 0.75, 0.14);
		for (let i = 0; i < 4; i++) {
			lamps.box(light, 0.96 * s, 0.35 - i * 0.2, 1.23, 0.36, 0.075, 0.04);
		}
		if (!hero) continue;
		body.plate(bone, 1.52 * s, 0.79, 0.02, 0.98, 0.72, 1.39, 0.2);
		body.box(iron, 1.52 * s, 0.69, 0.93, 0.59, 0.2, 0.04);
		body.box(black, 1.52 * s, 1.15, 0.04, 0.32, 0.05, 0.75);
		for (const offset of [-0.21, 0.21]) {
			body.drum(steel, 1.52 * s + offset, 0.92, 0.935, 0.039, 0.04, 6);
		}
		for (let stripe = -1; stripe <= 1; stripe++) {
			body.box(amber, (1.52 + stripe * 0.16) * s, 0.69, 0.96, 0.08, 0.19, 0.02, -0.47);
		}
		for (const y of [0.55, -0.42]) {
			body.box(steel, 0.96 * s, y, 1.22, 0.61, 0.09, 0.15);
			body.drum(black, 0.49 * s, y > 0 ? 0.67 : -0.06, 1.34, 0.04, 0.03, 6);
		}
		body.plate(steel, 0.96 * s, 0.82, 0.63, 0.46, 0.48, 0.95, 0.08);
		body.plate(amber, 0.96 * s, -0.73, 0.89, 0.54, 0.4, 0.71, 0.1);
		body.drum(black, 1.56 * s, -0.09, 0.77, 0.36, 0.33);
		body.drum(steel, 1.56 * s, -0.09, 0.95, 0.26, 0.08);
		body.drum(iron, 1.56 * s, -0.09, 1.01, 0.13, 0.08, 6);
		for (const offset of [0, 0.13]) {
			const conduit = new THREE.CatmullRomCurve3([
				new THREE.Vector3(0.5 * s, -0.71, 1.02),
				new THREE.Vector3(0.88 * s, -1.36 - offset, 1.22),
				new THREE.Vector3(1.53 * s, -1.21 - offset, 1.06),
				new THREE.Vector3((1.45 + offset) * s, -0.2, 0.64),
			]);
			body.add(new THREE.TubeGeometry(conduit, 12, 0.065, 6), offset ? black : steel, 0, 0, 0);
		}
	}
	if (hero) {
		body.plate(iron, 0, 1.15, 0.32, 0.86, 0.28, 0.12, 0.08);
		lamps.box(light, 0, 1.15, 0.38, 0.52, 0.07, 0.025);
		// Split stencil on the service hatch.
		for (const s of sides) {
			body.box(iron, -0.14 + s * 0.115, 0.32, 1.34, 0.09, 0.45, 0.02);
			body.box(iron, -0.14, 0.32 + s * 0.219, 1.34, 0.21, 0.089, 0.02);
		}
		body.box(iron, 0.22, 0.32, 1.34, 0.11, 0.52, 0.02);
		body.box(iron, 0.145, 0.489, 1.34, 0.13, 0.1, 0.02, 0.58);
		for (let i = -3; i <= 3; i++) {
			body.box(steel, i * 0.14, -0.5, 1.29, 0.058, 0.41, 0.11, -0.25);
		}
		body.box(iron, -0.93, 1.44, 0.41, 0.055, 1.21, 0.055);
		lamps.box(amber, -0.93, 2.05, 0.41, 0.058, 0.08, 0.058);
	}
	body.attach(pivot, armor);
	lamps.attach(pivot, lights);
};

const cannon = function (hero: boolean, pivot: THREE.Group, armor: THREE.Material, side: number) {
	const joint = new THREE.Group();
	joint.position.x = side * shoulder;
	pivot.add(joint);
	const mount = assembly();
	mount.plate(iron, 0, 0, -0.09, 1.23, 1.27, 2.63, 0.28);
	mount.plate(amber, 0, 0, -0.72, 1.38, 1.42, 0.69, 0.26);
	mount.plate(steel, 0, 0, 0.36, 1.35, 1.36, 1.24, 0.26);
	mount.drum(black, 0, 0, 1.17, 0.56, 0.31);
	mount.drum(steel, 0, 0, 1.32, 0.33, 0.09);
	mount.drum(black, 0, 0, -1.52, 0.57, 0.49);
	if (hero) {
		mount.plate(bone, 0, 0.38, 0.36, 1.33, 0.72, 1.46, 0.23);
		mount.box(black, 0, 0.74, 0.37, 0.67, 0.05, 0.99);
		for (let i = -2; i <= 2; i++) mount.box(steel, 0, 0.79, 0.37 + i * 0.18, 0.62, 0.07, 0.083);
		mount.drum(iron, 0, 0, 1.39, 0.22, 0.09, 6);
		for (let i = 0; i < 8; i++) {
			const angle = i * Math.PI / 4;
			mount.drum(steel, Math.cos(angle) * 0.45, Math.sin(angle) * 0.45, 1.34, 0.042, 0.07, 6);
		}
		mount.drum(steel, 0, 0, -1.69, 0.62, 0.19, 16);
		mount.drum(amber, 0, 0, -1.82, 0.58, 0.11, 16);
		mount.box(iron, 0, 0.71, -0.71, 0.72, 0.028, 0.3);
		for (let stripe = -1; stripe <= 1; stripe++) {
			mount.box(amber, stripe * 0.18, 0.73, -0.71, 0.09, 0.025, 0.21);
		}
	}
	mount.attach(joint, armor);

	const tubes = assembly();
	if (hero) {
		for (let i = 0; i < 6; i++) {
			const angle = i * Math.PI / 3;
			const x = Math.cos(angle) * 0.34;
			const y = Math.sin(angle) * 0.34;
			tubes.drum(steel, x, y, -3.18, 0.126, 3.16, 8);
			tubes.drum(iron, x, y, -4.82, 0.14, 0.3, 8);
		}
		tubes.drum(iron, 0, 0, -2.45, 0.54, 0.23, 12);
		tubes.drum(iron, 0, 0, -3.66, 0.54, 0.19, 12);
		tubes.drum(amber, 0, 0, -4.55, 0.54, 0.16, 12);
	} else {
		tubes.drum(steel, 0, 0, -3.16, 0.37, 3.54, 8);
		tubes.drum(black, 0, 0, -4.94, 0.24, 0.04, 8);
	}
	tubes.drum(black, 0, 0, -4.33, 0.56, 0.31, 12);
	const rotor = tubes.attach(joint, armor);
	const muzzle = new THREE.Object3D();
	muzzle.position.z = -5;
	rotor.add(muzzle);
	return { joint, rotor, muzzle, side };
};

export const createRig = function (hero: boolean) {
	const root = new THREE.Group();
	const pivot = new THREE.Group();
	root.add(pivot);
	const armor = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.34, roughness: 0.59, flatShading: true });
	const lights = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
	const legs = chassis(hero).attach(root, armor);
	pivot.position.y = 4.15;
	upperBody(hero, pivot, armor, lights);
	const left = cannon(hero, pivot, armor, -1);
	const right = cannon(hero, pivot, armor, 1);
	const guns = [left, right];
	const local = new THREE.Vector3();
	const aim = function (target: THREE.Vector3, spread: boolean, time: number, health: number, fell: number) {
		const wreck = health <= 0;
		const drop = wreck ? THREE.MathUtils.smoothstep(time - fell, 0, 0.42) : 0;
		armor.color.setScalar(1 - drop * 0.925);
		lights.color.setScalar(wreck ? 0 : health < 0.3 ? 0.55 + 0.45 * Math.sin(time * 36) : 1);
		legs.scale.y = 1 - drop * 0.46;
		pivot.position.y = 4.15 - drop * 2.5 + (wreck ? 0 : Math.sin(time * 63) * 0.025);
		root.worldToLocal(local.copy(target)).sub(pivot.position);
		const distance = Math.hypot(local.x, local.z);
		if (wreck) pivot.rotation.set(-0.15 * drop, pivot.rotation.y, -0.31 * drop, 'YXZ');
		else pivot.rotation.set(0, Math.atan2(-local.x, -local.z), 0, 'YXZ');
		const pitch = Math.atan2(local.y, Math.hypot(distance, shoulder));
		const convergence = Math.atan2(shoulder, distance) - (spread ? 0.12 : 0);
		for (const { joint, rotor, side } of guns) {
			const kick = !wreck ? Math.pow((1 + side * Math.sin(time * 72)) / 2, 3) : 0;
			joint.rotation.set(THREE.MathUtils.lerp(pitch + kick * 0.022, -0.19, drop),
				side * THREE.MathUtils.lerp(convergence, -0.45, drop), 0, 'YXZ');
			joint.position.z = kick * 0.13;
			rotor.position.z = kick * 0.18;
			rotor.rotation.z = (wreck ? fell : time) * side * 21;
		}
	};
	return { root, aim, left: left.muzzle, right: right.muzzle };
};
