import * as T from 'three';
import { breach, core } from './sight';

const tau = Math.PI * 2;
const iron = 0x293546;
const steel = 0x4b6175;
const dark = 0x101928;
const ice = 0x95efff;
const gold = 0xff992b;

// Keep thousands of repeating structural details in two draws.
const beams = function (scene: T.Scene, lit: boolean) {
	const beams = new Array<{ transform: T.Matrix4; color: T.Color }>();
	const piece = new T.Object3D();
	const add = function (color: number, angle: number, radius: number, y: number, w: number, h: number, d: number,
		pitch = 0, offset = 0, z = 0) {
		piece.position.set(Math.sin(angle) * radius + Math.cos(angle) * offset, y, z + Math.cos(angle) * radius - Math.sin(angle) * offset);
		piece.rotation.set(pitch, angle, 0, 'YXZ');
		piece.scale.set(w, h, d);
		piece.updateMatrix();
		beams.push({ transform: piece.matrix.clone(), color: new T.Color(color) });
	};
	const bake = function () {
		const material = lit ? new T.MeshLambertMaterial() : new T.MeshBasicMaterial();
		const mesh = new T.InstancedMesh(new T.BoxGeometry(), material, beams.length);
		beams.forEach(function ({ transform, color }, index) {
			mesh.setMatrixAt(index, transform);
			mesh.setColorAt(index, color);
		});
		scene.add(mesh);
	};
	return { add, bake };
};

const ring = function (scene: T.Scene, color: number, x: number, y: number, z: number,
	radius: number, depth: number, light = false) {
	const material = light ? new T.MeshBasicMaterial({ color }) : new T.MeshLambertMaterial({ color });
	const mesh = new T.Mesh(new T.TorusGeometry(radius, depth, 6, 96), material);
	mesh.rotation.x = Math.PI / 2;
	mesh.position.set(x, y, z);
	scene.add(mesh);
	return mesh;
};

export const glowMap = function () {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 128;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Cannot create glow texture');
	const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
	for (const stop of [0, 0.08, 0.24, 0.48, 0.72, 1]) {
		gradient.addColorStop(stop, 'rgba(255,255,255,' + (1 - stop) ** 4 + ')');
	}
	ctx.fillStyle = gradient;
	ctx.fillRect(0, 0, 128, 128);
	return new T.CanvasTexture(canvas);
};

const glow = function (scene: T.Scene, map: T.Texture, color: number, scale: number, position: T.Vector3) {
	const sprite = new T.Sprite(new T.SpriteMaterial({
		map, color, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false,
	}));
	sprite.position.copy(position);
	sprite.scale.setScalar(scale);
	scene.add(sprite);
	return sprite;
};

export const buildChamber = function (scene: T.Scene, map: T.Texture) {
	scene.background = new T.Color(0x0a131d);
	scene.fog = new T.FogExp2(0x203549, 0.014);
	const rim = new T.DirectionalLight(0x8beaff, 2.35);
	rim.position.set(7, 6, -8);
	const key = new T.DirectionalLight(0xffdac0, 1.95);
	key.position.set(-8, 10, 3);
	const furnace = new T.PointLight(0xff772a, 1450, 44, 1.65);
	furnace.position.copy(breach).y -= 6;
	const reactor = new T.PointLight(0x43eaff, 220, 29, 1.7);
	reactor.position.copy(core);
	scene.add(rim, key, furnace, reactor, new T.HemisphereLight(0xc1dbff, 0x353449, 1.3));

	const structure = beams(scene, true);
	const light = beams(scene, false);
	const box = structure.add;
	const lamp = light.add;
	// Vault ribs, stacked galleries, service windows and suspended cables.
	for (let i = 0; i < 32; i++) {
		const a = tau * i / 32;
		box(dark, a, 57, 10, 11.5, 72, 3);
		box(iron, a, 48, 7, 4, 60, 6);
		box(steel, a, 44.9, 7, 2.4, 60, 0.64);
		box(dark, a, 44.5, 7, 1.3, 59, 0.3);
		box(iron, a, 39, 27, 2.9, 24, 3.8, -0.69);
		box(steel, a, 37, 26, 1.7, 24, 1, -0.69);
		box(dark, a, 39, 16, 3.5, 1.8, 13);
		box(steel, a, 33, 16, 4, 3.2, 1.1);
		lamp(ice, a, 32.42, 15, 2.3, 0.18, 0.1);
		for (let j = 0; j < 5; j++) {
			const y = j * 8 - 9;
			box(dark, a, 50, y, 10.5, 1.35, 5);
			lamp(i % 4 ? 0x85cce0 : gold, a, 44.2, y + 1, 0.27, 4.8, 0.1);
			for (let k = 0; k < 4; k++) {
				if (Math.random() < 0.35) continue;
				lamp((j + k + i) % 4 ? 0x8ebdce : 0xffc879, a, 54, y + 2.7, 0.6, 1.2, 0.1, 0, 2.6 + k * 1.5);
			}
		}
		if (i % 2) continue;
		const curve = new T.CatmullRomCurve3([0, 1, 2].map(function (k) {
			const b = a + k * tau / 32;
			return new T.Vector3(34 * Math.sin(b), k === 1 ? 17 + 4 * Math.sin(a * 5) : 31, 34 * Math.cos(b));
		}));
		scene.add(new T.Mesh(new T.TubeGeometry(curve, 20, 0.135, 5), new T.MeshLambertMaterial({ color: dark })));
	}
	for (const y of [-4, 7, 16, 34]) {
		ring(scene, dark, 0, y, 0, 41, 1.1);
		ring(scene, 0x5dabbc, 0, y + 0.3, 0, 40, 0.1, true);
	}
	// Layered shattered roof centred on the mouth of the breach.
	for (let i = 0; i < 64; i++) {
		const a = i * tau / 64;
		const r = 10 + Math.random() * 2.2;
		box(iron, a, 36, 38, 6, 3, 48, 0, 0, breach.z);
		box(dark, a, r + 4, 36.8, 2.3, 1 + Math.random() * 4, 10, Math.random() * 0.5 - 0.25, 0, breach.z);
		lamp(i % 3 ? 0xff5716 : 0xffb134, a, r - 1, 36, 1.4, 2 + Math.random() * 4, 0.35, 0, 0, breach.z);
		if (i % 4) continue;
		box(steel, a, 24, 35.7, 1, 2, 24, 0, 0, breach.z);
		lamp(gold, a, 24, 34.6, 0.25, 0.12, 13, 0, 0, breach.z);
		box(dark, a, r, 33, 0.14, Math.random() * 10, 0.17, Math.random() * 0.6 - 0.3, 0, breach.z);
	}
	const opening = new T.Mesh(new T.CircleGeometry(14, 48), new T.MeshBasicMaterial({ color: 0xff9651, fog: false }));
	opening.position.copy(breach).y += 2.5;
	opening.rotation.x = Math.PI / 2;
	scene.add(opening);
	const flare = glow(scene, map, 0xff681e, 56, new T.Vector3(0, 34, -10));
	flare.scale.y = 34;
	glow(scene, map, 0xffdf8b, 24, new T.Vector3(0, 35, -10));
	for (const r of [14, 25, 32]) ring(scene, steel, 0, 35, breach.z, r, 0.58);

	// Gun deck over the central well, rail lights and inset radial conduits.
	for (let i = 0; i < 96; i++) {
		const a = tau * i / 96;
		box(dark, a, 22, -0.92, 1.85, 1.5, 10);
		box(i % 2 ? iron : steel, a, 22, -0.12, 1.4, 0.22, 9.6);
		box(steel, a, 17.6, -1.6, 1, 3.5, 1.35);
		lamp(i % 3 ? gold : 0xffc154, a, 16.9, -0.12, 0.75, 0.18, 0.13);
		lamp(ice, a, 25.6, 0.01, 1.1, 0.08, 0.16);
		if (i % 8) continue;
		box(iron, a, 13, -2, 1.9, 1.7, 16);
		lamp(ice, a, 13, -1.1, 0.3, 0.1, 10);
		box(iron, a, 22, -9, 4.2, 16, 6);
	}
	for (const r of [17.2, 22.5, 25, 26.5]) ring(scene, dark, 0, 0.04, 0, r, 0.16);

	const column = function (radius: number, y: number, height: number, color: number, emissive = false) {
		const material = emissive ? new T.MeshBasicMaterial({ color }) : new T.MeshLambertMaterial({ color });
		const mesh = new T.Mesh(new T.CylinderGeometry(radius, radius, height, 32), material);
		mesh.position.y = y;
		scene.add(mesh);
		return mesh;
	};
	column(5.5, -9, 22, iron);
	column(4, 2, 2, dark);
	const fuel = column(2.1, 5.3, 5, 0xafffff, true);
	column(3.35, 7.77, 0.65, steel);
	column(2.75, 8.2, 0.25, dark);
	for (const y of [2.2, 3, 7.4, 8]) ring(scene, 0x47ffff, 0, y, 0, 3.1, 0.12, true);
	for (let i = 0; i < 16; i++) {
		const a = tau * i / 16;
		box(steel, a, 2.85, 5.2, 0.37, 4.5, 0.65);
		if (i % 2) continue;
		box(iron, a, 4.2, 2, 1.15, 5, 1);
		lamp(ice, a, 4.2, 4.55, 1, 0.14, 0.9);
	}
	structure.bake();
	light.bake();
	const halo = glow(scene, map, 0x00dcff, 19, new T.Vector3(0, 5.8, 3.7));
	return function (time: number, strike: boolean) {
		flare.material.opacity = 0.7 + Math.sin(time * 8) * 0.08;
		furnace.intensity = 1500 + 120 * Math.cos(time * 12);
		reactor.intensity = 240 + 50 * Math.cos(time * 4);
		halo.material.opacity = 0.82 + 0.14 * Math.sin(time * 8);
		halo.material.color.setHex(strike ? 0xff362a : 0x00dcff);
		fuel.material.color.setHex(strike ? 0xffaa65 : 0xafffff);
	};
};
