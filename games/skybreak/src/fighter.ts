import {
	BufferGeometry,
	CircleGeometry,
	DoubleSide,
	Float32BufferAttribute,
	Group,
	IcosahedronGeometry,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	RingGeometry,
	Scene,
	Vector3,
} from 'three';
import { WINDUP, type Flight } from './flight';
import { groundAt } from './terrain';

export const createFighter = function (scene: Scene) {
	const body = new Group();
	scene.add(body);
	const shell = new IcosahedronGeometry(1, 1);
	const ink = new MeshStandardMaterial({ color: 0x161a36, flatShading: true });
	const blue = new MeshStandardMaterial({ color: 0x323e74, flatShading: true });
	const white = new MeshStandardMaterial({ color: 0xf1f7ff, flatShading: true });
	const scarf = new MeshBasicMaterial({ color: 0xff4618, side: DoubleSide });
	const light = new MeshBasicMaterial({ color: 0x80ffff });
	const part = function (
		parent: Group,
		material: Mesh['material'],
		x: number,
		y: number,
		z: number,
		w: number,
		h: number,
		d: number,
	) {
		const mesh = new Mesh(shell, material);
		mesh.position.set(x, y, z);
		mesh.scale.set(w, h, d);
		parent.add(mesh);
		return mesh;
	};
	const pivot = function (parent: Group, x: number, y: number, z: number) {
		const group = new Group();
		group.position.set(x, y, z);
		parent.add(group);
		return group;
	};
	part(body, ink, 0, 0, 0, 0.22, 0.34, 0.16);
	part(body, blue, 0, 0.29, 0, 0.32, 0.33, 0.2);
	part(body, white, 0, 0.4, 0, 0.34, 0.2, 0.21);
	part(body, ink, 0, 0.34, 0.18, 0.14, 0.18, 0.055);
	part(body, light, 0, 0.35, 0.228, 0.056, 0.09, 0.021);
	part(body, ink, 0, 0.74, 0, 0.185, 0.22, 0.18);
	part(body, white, 0, 0.79, 0.025, 0.193, 0.184, 0.177);
	part(body, light, 0, 0.73, -0.14, 0.16, 0.044, 0.05);
	part(body, scarf, 0, 0.56, 0, 0.25, 0.092, 0.226);
	const limbs = [-1, 1].map(function (side) {
		const arm = pivot(body, side * 0.325, 0.412, 0);
		part(arm, ink, 0, -0.17, 0, 0.105, 0.25, 0.11);
		part(arm, white, 0, -0.04, 0, 0.141, 0.14, 0.15);
		const elbow = pivot(arm, 0, -0.36, 0);
		part(elbow, blue, 0, -0.128, 0, 0.11, 0.19, 0.11);
		part(elbow, light, 0, -0.23, 0, 0.096, 0.03, 0.099);
		part(elbow, ink, 0, -0.316, 0, 0.096, 0.106, 0.108);
		const leg = pivot(body, side * 0.134, -0.112, 0);
		part(leg, blue, 0, -0.17, 0, 0.131, 0.248, 0.134);
		const knee = pivot(leg, 0, -0.39, 0);
		part(knee, ink, 0, -0.204, 0, 0.105, 0.238, 0.117);
		part(knee, white, 0, -0.16, 0, 0.114, 0.16, 0.127);
		part(knee, ink, 0, -0.39, -0.062, 0.11, 0.093, 0.182);
		const glow = part(knee, light, 0, -0.46, 0, 0.09, 0.045, 0.1);
		return { arm, elbow, leg, knee, glow, side };
	});
	const ribbon = new BufferGeometry();
	const edge = new Float32BufferAttribute(new Float32Array(66), 3);
	ribbon.setAttribute('position', edge);
	ribbon.setIndex(
		Array.from({ length: 10 }, (_, i) => {
			const j = i * 2;
			return [j, j + 1, j + 2, j + 2, j + 1, j + 3];
		}).flat(),
	);
	const cloth = new Mesh(ribbon, scarf);
	cloth.frustumCulled = false;
	body.add(cloth);
	const shadow = new Mesh(
		new CircleGeometry(1, 24),
		new MeshBasicMaterial({ color: 0x391f35, transparent: true, opacity: 0.45, depthWrite: false }),
	);
	shadow.rotation.x = -Math.PI / 2;
	scene.add(shadow);
	const pulse = new Mesh(
		new RingGeometry(0.954, 1, 48),
		new MeshBasicMaterial({ color: 0x98ffff, transparent: true, side: DoubleSide, depthWrite: false }),
	);
	pulse.rotation.x = -Math.PI / 2;
	scene.add(pulse);
	const streaks = Array.from({ length: 28 }, function (_, i) {
		const mesh = new Mesh(
			shell,
			new MeshBasicMaterial({ color: 0xafffff, transparent: true, depthWrite: false }),
		);
		scene.add(mesh);
		return { mesh, angle: i * 2.4 };
	});
	const up = new Vector3(0, 1, 0);
	let stride = 0;
	return function (f: Flight, t: number, dt: number) {
		const speed = f.velocity.length();
		const buildup = f.windup ? 1 - f.windup / WINDUP : 0;
		const run = f.grounded && !f.skating ? Math.min(speed / 9, 1) : 0;
		const fly = f.grounded ? (f.skating ? 0.25 : 0) : Math.min(speed / 42, 1);
		stride += run * dt * 15;
		body.position.copy(f.position);
		body.position.y +=
			1 + run * Math.abs(Math.sin(stride)) * 0.075 + (f.powered ? 0.043 * Math.sin(t * 4) : 0);
		const lean = fly * Math.min(1.38, Math.hypot(f.velocity.x, f.velocity.z) / 32);
		const tilt = f.boosting ? f.boostPitch - 1.38 : -lean - run * 0.25 - buildup * (0.56 - f.boostPitch);
		body.rotation.set(tilt, -f.heading, 0, 'YXZ');
		for (const { arm, elbow, leg, knee, glow, side } of limbs) {
			const swing = side * Math.sin(stride) * run;
			arm.rotation.z = side * (0.18 + (f.charging ? 0.65 : 0) + fly * 0.14);
			arm.rotation.x = -buildup * 0.9 - swing * 0.93 - fly * 0.25;
			elbow.rotation.x = buildup * 1.3 + 0.18 + run * 0.82 + (f.charging ? 0.92 : 0);
			leg.rotation.x = swing * 0.84 + (side === 1 && !f.grounded ? 0.46 : 0.04);
			leg.rotation.z = side * 0.12;
			knee.rotation.x = -0.09 - Math.max(0, -swing) * 1.06 - (side === 1 && !f.grounded ? 0.65 : 0);
			glow.visible = f.windup > 0 || f.powered || f.boosting || f.skating;
		}
		for (let i = 0; i <= 10; i++) {
			const u = i / 10;
			const wave = Math.sin(t * 7 - u * 6) * u;
			const y = 0.58 - u * (0.53 + fly * 0.6) + wave * 0.08;
			const z = 0.18 + u * (0.52 + run * 0.43) + wave * 0.07;
			const x = -0.11 - u * 0.5 + wave * 0.09;
			edge.setXYZ(i * 2, x, y, z);
			edge.setXYZ(i * 2 + 1, x + 0.13, y - 0.083, z);
		}
		edge.needsUpdate = true;
		const { x, y, z } = f.position;
		const floor = groundAt(x, z);
		shadow.position.set(x, floor + 0.035, z);
		shadow.quaternion.setFromUnitVectors(
			new Vector3(0, 0, 1),
			new Vector3(
				groundAt(x - 0.5, z) - groundAt(x + 0.5, z),
				1,
				groundAt(x, z - 0.5) - groundAt(x, z + 0.5),
			).normalize(),
		);
		shadow.material.opacity = 0.46 / (1 + (y - floor) * 0.035);
		shadow.scale.setScalar(0.57 + Math.min(1.3, (y - floor) * 0.05));
		pulse.visible = f.charging;
		pulse.position.copy(shadow.position);
		pulse.quaternion.copy(shadow.quaternion);
		pulse.scale.setScalar(0.5 + 3 * ((t * 2) % 1));
		pulse.material.opacity = 1 - ((t * 2) % 1);
		for (const { mesh, angle } of streaks) {
			if (f.windup) {
				// Pull the speed lines inward before they stream away on launch.
				mesh.visible = true;
				const radius = 0.52 + (1 - buildup) * (1.6 + angle % 2);
				mesh.position.set(Math.cos(angle), Math.sin(angle), Math.sin(angle * 3.7));
				mesh.quaternion.setFromUnitVectors(up, mesh.position.normalize());
				mesh.position.multiplyScalar(radius).add(body.position);
				mesh.material.opacity = 0.25 + buildup * 0.75;
				mesh.scale.set(0.018, 0.3 - buildup * 0.17, 0.018);
				continue;
			}
			mesh.visible = f.charging || speed > 24;
			if (!mesh.visible) continue;
			const phase = (t * 2.2 + angle * 0.31) % 1;
			const radius = f.charging ? 0.82 : 1.5 + (angle % 3);
			mesh.position.set(
				Math.cos(angle) * radius,
				f.charging ? phase * 2.7 : Math.sin(angle) * radius,
				f.charging ? Math.sin(angle) * radius : 0,
			);
			if (!f.charging) {
				mesh.quaternion.setFromUnitVectors(up, f.velocity.clone().normalize());
				mesh.position.applyQuaternion(mesh.quaternion).addScaledVector(f.velocity, (0.5 - phase) * 0.14);
			} else mesh.quaternion.identity();
			mesh.position.add(body.position);
			mesh.material.opacity = Math.sin(phase * Math.PI) * (f.charging || f.boosting ? 0.84 : 0.38);
			mesh.scale.set(0.014, f.charging ? 0.18 : speed * 0.008, 0.014);
		}
	};
};
