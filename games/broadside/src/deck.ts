import {
	Color, DirectionalLight, Fog, HemisphereLight, InstancedMesh, Matrix4,
	MeshPhongMaterial, PerspectiveCamera, Scene, Vector3, WebGLRenderer,
} from 'three';
import { project } from './field';
import { bayTransform, cradle, deckBay, emitters, turntable } from './models';
import { clamp, GUNS, type Point, type Run } from './simulation';

// Forced perspective keeps the full kilometer of deck legible. The nearer
// tiers are smaller in world space so their barrels clear the tier ahead.
const createStation = function (column: number, row: number, aspect: number, portrait: boolean) {
	const spacing = portrait ? 12 / 7 : 1;
	const horizontal = aspect / (16 / 9);
	const tier = portrait ? row / 2 : row;
	const depth = 1.12 * 0.744 ** tier;
	const size = clamp(horizontal * spacing, 0.46, portrait ? 0.54 : 1);
	const scale = new Vector3(horizontal * spacing, size, size).multiplyScalar(depth);
	const stagger = (row % 2) * 2.45 + (portrait && row > 0 ? 7.5 : 0);
	const pivot = new Vector3(
		(35 - column * 9 * spacing + stagger) * horizontal,
		-10.65 - tier * 3.15,
		-50 - column * 4 * spacing + tier * 4,
	).multiplyScalar(depth);
	const bay = bayTransform(pivot, scale, spacing * depth);
	if (portrait) bay.scale(new Vector3(1, 1, 0.44));
	return { pivot, scale, bay, depth };
};

export const createDeck = function (canvas: HTMLCanvasElement) {
	const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
	const scene = new Scene();
	const camera = new PerspectiveCamera(2 * Math.atan(0.5) * 180 / Math.PI, 1, 1, 240);
	const material = new MeshPhongMaterial({ vertexColors: true, shininess: 22, specular: 0x293345 });
	const key = new DirectionalLight(0xffdfaf, 2.42);
	key.position.set(1, 0.76, -0.59);
	const rim = new DirectionalLight(0x94daff, 1.84);
	rim.position.set(-0.73, 0.52, -0.85);
	scene.add(key, rim, new HemisphereLight(0xb8ddff, 0x676181, 1.48));
	scene.fog = new Fog(0x80a3bf, 42, 186);

	const bays = new InstancedMesh(deckBay(), material, 9 * 20);
	const mounts = new InstancedMesh(turntable(), material, GUNS);
	const swivels = new InstancedMesh(cradle(), material, GUNS);
	const barrels = new InstancedMesh(emitters(), material, GUNS);
	const meshes = [bays, mounts, swivels, barrels];
	for (const mesh of meshes) {
		mesh.frustumCulled = false;
		scene.add(mesh);
	}

	const stations: ReturnType<typeof createStation>[] = [];
	const scale = new Matrix4();
	const resize = function (width: number, height: number, ratio: number) {
		renderer.setPixelRatio(ratio);
		renderer.setSize(width, height, false);
		camera.aspect = width / height;
		camera.updateProjectionMatrix();
		const portrait = camera.aspect < 0.98;
		const columns = portrait ? 8 : 13;
		const rows = portrait ? 7 : 4;
		stations.length = 0;
		let bay = 0;
		for (let column = -3; column < columns + 4; column++) {
			for (let row = 0; row < rows + 2; row++) {
				const slot = createStation(column, row, camera.aspect, portrait);
				bays.setMatrixAt(bay++, slot.bay);
				if (column < 0 || column >= columns || row >= rows) continue;
				if (column === 0 && row >= GUNS - (columns - 1) * rows) continue;
				mounts.setMatrixAt(stations.length, scale.makeScale(...slot.scale.toArray()).setPosition(slot.pivot));
				stations.push(slot);
			}
		}
		bays.count = bay;
		mounts.instanceMatrix.needsUpdate = bays.instanceMatrix.needsUpdate = true;
	};

	const target = new Vector3();
	const yaw = new Matrix4();
	const pose = new Matrix4();
	const recoil = new Matrix4();
	const pitch = new Matrix4();
	const tint = new Color();
	const pointAt = function (station: ReturnType<typeof createStation>, aim: Point) {
		const { pivot } = station;
		const point = project(aim);
		const depth = 72 * station.depth - pivot.z;
		// Undo the layout scaling before rotating, then apply it once to the pose.
		target.set((point.x - 0.5) * camera.aspect * depth, (0.5 - point.y) * depth, -depth).sub(pivot);
		target.divide(station.scale);
		scale.makeScale(station.scale.x, station.scale.y, station.scale.z);
		yaw.makeRotationY(-Math.atan2(target.x, -target.z));
		pitch.makeRotationX(Math.atan2(target.y, Math.hypot(target.x, target.z)));
		pose.multiplyMatrices(scale, yaw).setPosition(pivot);
	};
	const render = function (run: Run) {
		for (const gun of run.guns) {
			const slot = stations[gun.index];
			if (!slot) continue;
			pointAt(slot, gun);
			swivels.setMatrixAt(gun.index, pose);
			const heat = clamp(1 - (run.time - gun.flash) * 9) + 2.5 * clamp(1 - (run.time - gun.heavyFlash) * 4.5);
			pose.multiply(pitch).multiply(recoil.makeTranslation(0, 0, heat * 0.36));
			barrels.setMatrixAt(gun.index, pose);
			barrels.setColorAt(gun.index, tint.setRGB(1 + heat * 2.4, 1 + heat * 0.84, 1));
			swivels.setColorAt(gun.index, tint.setRGB(1 + heat * 0.74, 1 + heat * 0.22, 1));
		}
		for (const mesh of [swivels, barrels]) {
			mesh.instanceMatrix.needsUpdate = true;
			if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
		}
		renderer.render(scene, camera);
	};

	const muzzle = function (index: number, aim: Point) {
		const slot = stations[index];
		if (!slot) throw new Error('Missing battery station');
		pointAt(slot, aim);
		target.set(0, 0, -8.17).applyMatrix4(pose.multiply(pitch)).project(camera);
		return { x: 0.5 + target.x / 2, y: 0.5 - target.y / 2, size: 50 * slot.depth / -slot.pivot.z };
	};
	return {
		resize, render, muzzle,
		dispose: function () {
			for (const mesh of meshes) {
				mesh.geometry.dispose();
				mesh.dispose();
			}
			material.dispose();
			renderer.dispose();
		},
	};
};

export type Deck = ReturnType<typeof createDeck>;
