import * as T from 'three';
import { locationPalette, platformArt, skyArt, tau } from './arena-paint';

// All buildings and landmarks share a small number of draw calls, regardless
// of how many windows, lanterns or architectural details have been placed.
const shapes = function (root: T.Group) {
	const batches = new Map<T.BufferGeometry, Array<{matrix: T.Matrix4; tint: T.Color}>>();
	const shape = function (geometry: T.BufferGeometry) {
		const instances: Array<{matrix: T.Matrix4; tint: T.Color}> = [];
		batches.set(geometry, instances);
		return function (
			color: string, x: number, y: number, z: number,
			w: number, h: number, d: number, roll = 0, yaw = 0, pitch = 0,
		) {
			const matrix = new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch, yaw, roll));
			matrix.scale(new T.Vector3(w, h, d));
			matrix.setPosition(x, y, z);
			instances.push({matrix, tint: new T.Color(color)});
		};
	};
	const box = shape(new T.BoxGeometry());
	const pillar = shape(new T.CylinderGeometry(0.5, 0.5, 1, 10));
	const pyramid = shape(new T.CylinderGeometry(0.12, 0.5, 1, 4));
	const cliff = shape(new T.CylinderGeometry(0.5, 0.23, 1, 7));
	const rock = shape(new T.DodecahedronGeometry(0.58));
	const hoop = shape(new T.TorusGeometry(0.5, 0.016, 5, 48));
	const finish = function () {
		for (const [geometry, instances] of batches) {
			if (!instances.length) {
				geometry.dispose();
				continue;
			}
			// Bake the light per face to avoid a shader/light pass on mobile.
			const normal = geometry.getAttribute('normal');
			const colors = new Float32Array(normal.count * 3);
			for (let i = 0; i < normal.count; i++) {
				const light = 0.6 + 0.4 * normal.getY(i) - 0.16 * normal.getX(i) + 0.12 * normal.getZ(i);
				colors.set([light, light, 0.11 + light * 0.88], i * 3);
			}
			geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
			const batch = new T.InstancedMesh(geometry, new T.MeshBasicMaterial({vertexColors: true}), instances.length);
			instances.forEach(function (instance, i) {
				batch.setMatrixAt(i, instance.matrix);
				batch.setColorAt(i, instance.tint);
			});
			root.add(batch);
		}
	};
	return {box, pillar, rock, hoop, cliff, pyramid, finish};
};

// Motes stay behind the playable ring. Their speed and silhouette distinguish
// floating embers, snow, lanterns and leaves from actual projectiles.
const weather = function (root: T.Group, stage: number, random: () => number) {
	const count = stage === 3 ? 32 : 140;
	const palette = ['#ffffff', '#ffcb46', '#ffffff', '#ff914f', '#e0ff73'];
	const material = new T.MeshBasicMaterial({color: palette[stage] ?? '#ffffff'});
	const motes = new T.InstancedMesh(stage === 3 ? new T.BoxGeometry() : new T.OctahedronGeometry(), material, count);
	motes.frustumCulled = false;
	root.add(motes);
	const transform = new T.Matrix4();
	const scale = new T.Vector3();
	const up = stage === 1 || stage === 3;
	const points = Array.from({length: count}, function () {
		return {
			x: random() * 70 - 35,
			z: -20 - random() * 10,
			height: random() * 22,
			width: (stage === 3 ? 0.21 : 0.045) * (1 + random()),
			speed: (stage === 3 ? 0.35 : 1.4) * (1 + random()),
		};
	});
	return function (time: number) {
		for (let i = 0; i < count; i++) {
			const point = points[i];
			if (!point) continue;
			const height = (point.height + time * point.speed) % 22;
			const x = point.x + 1.72 * Math.sin(point.height + time * 0.64);
			const width = point.width * Math.min(1, height, 22 - height);
			const roll = Math.sin(i + time * (stage === 4 ? 3 : 1)) * (up ? 0.12 : 1.2);
			transform.makeRotationZ(roll).scale(scale.set(width, width * (up ? 1.6 : 1.13), width));
			transform.setPosition(x, up ? height : 22 - height, point.z);
			motes.setMatrixAt(i, transform);
		}
		motes.instanceMatrix.needsUpdate = true;
	};
};

export const makeScenery = function (scene: T.Scene, stage: number) {
	const root = new T.Group();
	scene.add(root);
	const p = locationPalette(stage);
	const {box, pillar, rock, hoop, cliff, pyramid, finish} = shapes(root);
	const random = T.MathUtils.seededRandom;
	random(43260 + stage);
	scene.background = new T.Color(p.mist);
	const mist = new T.Fog(p.mist, 0, 145);
	scene.fog = mist;

	const panorama = new T.Mesh(new T.PlaneGeometry(480, 120),
		new T.MeshBasicMaterial({map: skyArt(stage, random), fog: false}));
	panorama.position.set(0, 34, -123);
	root.add(panorama);

	const sea = new T.Mesh(new T.PlaneGeometry(350, 350), new T.MeshBasicMaterial({color: p.sea}));
	sea.rotation.x = -Math.PI / 2;
	sea.position.set(0, -0.96, 45);
	root.add(sea);
	const waves = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial({color: p.gleam}), 780);
	const wave = new T.Matrix4();
	for (let i = 0; i < waves.count; i++) {
		wave.makeScale(0.2 + random() * 3, 0.025, 0.025 + random() * 0.17);
		wave.setPosition(-65 + 130 * random(), -0.94, 26 - random() * 95);
		waves.setMatrixAt(i, wave);
	}
	root.add(waves);

	const ground = platformArt(stage, random);
	ground.anisotropy = 4;
	const platform = new T.Mesh(new T.CircleGeometry(17.8, 128), new T.MeshBasicMaterial({map: ground}));
	platform.rotation.x = -Math.PI / 2;
	root.add(platform);
	const support = new T.Mesh(new T.CylinderGeometry(17.8, 17.8, 1.4, 96, 1, true), new T.MeshBasicMaterial({color: p.ink}));
	support.position.y = -0.7;
	root.add(support);
	for (let i = 0; i < 72; i++) {
		const angle = i * tau / 72;
		const x = Math.sin(angle);
		const z = Math.cos(angle);
		box(p.ink, x * 17.95, -0.51, z * 17.95, 1.53, 1.04, 0.45, 0, angle);
		box(p.rim, x * 18.2, -0.35, z * 18.2, 1.36, 0.19, 0.07, 0, angle);
		if (z < -0.09 && i % 3 === 0) {
			box(p.ink, x * 17.95, 0.22, z * 17.95, 0.59, 0.45, 0.53, 0, angle);
			box(p.rim, x * 17.95, 0.47, z * 17.95, 0.6, 0.093, 0.54, 0, angle);
		}
	}

	const skyline = function (night: boolean) {
		for (let row = 0; row < 2; row++) {
			for (let i = -22; i <= 22; i++) {
				const x = i * 4 + random() * 1.25;
				const z = -67 + row * 21 + random() * 6;
				const w = 1.9 + random() * 3;
				const h = 3 + random() * (row ? 7 : 13) * (night && x > 3 && x < 23 ? 0.43 : 1);
				const color = night
					? (i % 2 ? '#2b214f' : '#201448')
					: (i % 3 ? '#4b82ac' : '#80b3c4');
				const trim = night ? (i % 3 ? '#fd5481' : '#65e5ff') : (i % 3 ? '#9de4ed' : '#f7eede');
				box(color, x, h / 2 - 1, z, w, h, w);
				const cap = random() * 1.5;
				box(color, x, h + cap / 2 - 1, z, w * 0.62, cap, w * 0.62);
				box(trim, x - w * 0.45, h * 0.5 - 1, z + w / 2, 0.13, h, 0.09);
				if (i % 4 === 1) pillar(trim, x, h + 0.7, z, 0.09, 3.8, 0.09);
				for (let j = 0; j < h - 1; j += 0.64) {
					const width = night ? random() * 0.54 : 0.83;
					if (night && random() < 0.28) continue;
					box(trim, x + w * (night ? random() * 0.42 - 0.18 : 0), j, z + w * 0.5, w * width, 0.12, 0.11);
				}
			}
		}
	};

	const crane = function (x: number, z: number, color: string) {
		box(color, x, 2.3, z, 0.36, 6.4, 0.64);
		box(color, x - 1.5, 4.8, z, 5.85, 0.38, 0.57);
		box(p.ink, x + 1, 4.64, z, 1.19, 1.02, 0.94);
		box(p.paint, x, 5.53, z, 0.15, 1.8, 0.12);
		box(p.ink, x - 1.98, 5.73, z, 4.19, 0.056, 0.063, 0.34);
		box(p.ink, x - 3.32, 3.64, z, 0.047, 2.4, 0.047);
		box(color, x - 3.32, 2.47, z, 0.29, 0.28, 0.17);
	};
	const docks = function (x: number, z: number) {
		box(p.ink, x, -0.6, z, 13, 1, 3.65);
		for (let j = -4; j <= 4; j++) {
			const distance = x + j * 1.24;
			const count = Math.floor(random() * 3) + 1;
			for (let k = 0; k < count; k++) {
				const paint = ['#fb6848', '#3d77a0', '#f0a136', '#dbdecd'][Math.floor(4 * random())] ?? p.rim;
				box(paint, distance, 0.12 + k * 0.52, z + count * 0.2, 1.21, 0.5, 0.64);
			}
		}
	};
	const ferry = new T.Group();
	if (stage === 0) {
		skyline(false);
		const red = '#ef4735';
		const concrete = '#eeeace';
		box(red, 2, 2.75, -34, 83, 0.51, 1.6);
		box(concrete, 2, 3.1, -34, 83, 0.16, 1.63);
		for (const x of [-40, -14, 13, 40]) {
			for (const z of [-35, -33]) box(red, x, 5.48, z, 0.74, 12.9, 0.69);
			box(concrete, x, 0, -34, 1.8, 1.43, 4.2);
			for (let y = 3; y <= 11; y += 2.3) box(red, x, y, -34, 0.66, 0.61, 2.06);
		}
		const sag = function (n: number) {
			return 4.4 + 7 * Math.pow(1 - Math.abs(1 - Math.abs((n + 0.5) / 13.5)), 2);
		};
		for (let x = -40; x < 40; x++) {
			const a = sag(x);
			const b = sag(x + 1);
			box(red, x + 0.5, (a + b) / 2, -33, Math.hypot(1, b - a) + 0.07, 0.16, 0.13, Math.atan(b - a));
			box(red, x, (a + 3.1) / 2, -33, 0.061, a - 3.1, 0.061);
		}
		for (const side of [-1, 1]) docks(side * 20, -22);
		crane(-18, -24, '#ffad26');
		crane(24, -24, '#ffad26');
		const boat = shapes(ferry);
		boat.box('#20435e', 0, -0.62, -27, 4.9, 0.71, 1.53);
		boat.box('#e8fffa', 0, -0.06, -27, 4.41, 0.62, 1.34);
		boat.box('#6eaacc', 0, 0.48, -27, 3.28, 0.49, 1.27);
		boat.box('#f9f0d7', 0, 0.77, -27, 3.59, 0.16, 1.4);
		boat.pillar(red, -1.14, 1.16, -27, 0.43, 0.67, 0.43);
		boat.finish();
		root.add(ferry);
	} else if (stage === 1) {
		// Basalt cliffs and glowing volcanic vents.
		for (let i = -32; i <= 32; i++) {
			const x = i * 2.1;
			const h = 2 + 6 * random() + 2 * Math.max(0, 1 - Math.abs(x - 2) / 14);
			pillar(i % 2 ? '#311c38' : '#411f35', x, h / 2 - 1, -53 - random() * 6, 4, h, 5);
			box('#ff8323', x, h / 2 - 1, -50, 0.17, h, 0.19);
		}
		pyramid('#3d2038', 0, 5.6, -45, 36, 13.2, 36, 0, Math.PI / 4);
		pillar('#ffaf20', 0, 12.3, -45, 7, 0.65, 7);
		for (let i = 0; i < 6; i++) {
			const x = -2.7 + 1.04 * i;
			const h = 2.5 + random() * 3.5;
			rock('#f56026', x, 12.4, -45, 2.1, h, 2.5);
			rock('#ffb422', x, 12.7, -43, 1.45, 0.66 * h, 2);
		}
		for (let i = 0; i < 22; i++) {
			const x = random() * 15 - 7.5;
			const y = 13 + random() * 7;
			rock('#ffbc37', x, y, -44, 0.25, 0.43, 0.27, -x * 0.1);
		}
		for (const side of [-1, 1]) {
			for (let i = 0; i < 3; i++) {
				const x = side * (i + 1);
				box('#ff700c', x * 2.3, 6.1, -36.6, 0.78, 16.8, 0.4, x * 0.154, 0, -0.624);
				box('#ffb51f', x * 2.3, 6.1, -36.35, 0.31, 16.8, 0.4, x * 0.154, 0, -0.624);
			}
			docks(side * 14, -22);
			for (let j = 0; j < 3; j++) {
				const x = side * (11 + j * 3);
				const h = j === 1 ? 10 : 6;
				pillar('#402137', x, 1.1, -26, 2.2, 4, 2.2);
				pillar('#4e253d', x, h / 2, -26, 1.17, h, 1.17);
				for (let k = h - 2; k <= h; k++) pillar('#ff9324', x, k, -26, 1.24, 0.4, 1.24);
				for (let k = 0; k < 5; k++) {
					const r = (1.25 + k * 0.68) * (0.8 + random() * 0.65);
					rock(k % 2 ? '#773642' : '#713247', x + k * 0.75, h + 1.27 + k, -26, r, r, r, random());
				}
			}
		}
	} else if (stage === 2) {
		for (let i = -24; i <= 24; i++) {
			const x = i * 3.6;
			const h = 2 + random() * (Math.abs(x) < 8 ? 6 : 13);
			const z = -68 + random() * 18;
			pyramid(i % 2 ? '#337ab1' : '#5d8fb6', x, h / 2 - 1, z, 17, h, 14, 0.1, 0.53);
			pyramid('#f4faff', x - 0.44, h * 0.81 - 1, z, 11.1, h * 0.49, 9.4, 0.1, 0.53);
			pyramid(i % 3 ? '#b1e5fc' : '#96e3ef', x, 1.97, z + 27, 6, 1 + random() * 6, 6, random() - 0.5, 0.51);
		}
		for (let i = 0; i < 60; i++) {
			const x = random() * 64 - 32;
			const z = -20 - random() * 9;
			rock(p.paint, x, -0.7, z, random() * 4, 1.2, 1.9, 0.32);
		}
		for (const side of [-1, 1]) {
			for (let i = 0; i < 3; i++) {
				const x = side * (i * 5 + 8);
				pillar('#e06336', x, 1.3, -25, 3.88, 4.58, 3.88);
				pillar('#f4f9ff', x, 2.69, -25, 3.92, 0.84, 3.92);
				pillar('#c4d9f0', x, 3.6, -25, 4.1, 0.28, 4.1);
				if (i === 0) pillar('#26335a', x, 5.21, -25, 0.13, 4.2, 0.13);
			}
			crane(side * 15, -21, '#ff7228');
		}
	} else if (stage === 3) {
		skyline(true);
		const vermilion = '#f03953';
		for (const side of [-1, 1]) {
			const x = side * 13;
			for (let i = 0; i < 5; i++) {
				const y = i * 1.9;
				const w = 8 - i * 0.8;
				box('#9b3049', x, y, -28, w - 2.6, 1.81, w - 2.6);
				pyramid('#2d234f', x, y + 1.59, -28, w * 1.51, 1.5, w * 1.51, 0, Math.PI / 4);
				box('#ffae54', x, y + 0.81, -28, w + 0.44, 0.12, w + 0.44);
				for (let j = -1; j <= 1; j++) box('#ff935a', x + j * w * 0.19, y + 0.15, -28 + (w - 2.4) / 2, 0.46, 0.96, 0.14);
			}
			pillar('#fba555', x, 10.19, -28, 0.19, 3, 0.19);
			box(vermilion, side * 3.55, 1.82, -26, 0.39, 5.66, 0.46, -side * 0.06);
			for (let i = 0; i < 33; i++) {
				const left = i * side * 1.5;
				const top = 3.65 + 0.011 * Math.pow(i % 12 - 6, 2) * 4.6;
				box('#422440', left, top + 0.61, -22, 1.61, 0.042, 0.046, side * (i % 12 - 6) * 0.054);
				pillar('#ff4c63', left, top, -22, 0.51, 0.82, 0.51);
				pillar('#ffce72', left, top, -22, 0.53, 0.43, 0.53);
			}
		}
		for (const y of [3.1, 4.21]) box(vermilion, 0, y, -26, 10, 0.27, 0.38);
		box('#3b1a32', 0, 4.47, -26, 10.4, 0.26, 0.61);
	} else {
		for (let i = -10; i <= 10; i++) {
			const x = i * 9 + random() * 2;
			const y = random() * 6 + (i % 2 ? 5 : 2);
			const z = -41 - random() * 15;
			cliff('#5c686b', x, y - 4, z, 12, 8, 10);
			cliff('#87ac54', x, y, z, 13, 1.3, 12);
			for (let k = 0; k < 5; k++) {
				const s = 0.4 + random();
				rock('#53935e', x + 8 * random() - 4, y + 1.02, z + 1.46, s * 4.3, s * 3.2, s * 3.8);
				box(k % 2 ? '#9de7f9' : '#f1fafd', x + k * 0.43, y - 5, z + 5.45, 0.46, 11, 0.22);
			}
		}
		for (const side of [-1, 1]) {
			for (let j = 0; j < 5; j++) {
				const x = side * (6 + j * 4);
				const h = 8 - (j % 3) * 1.65;
				cliff('#689268', x, -0.8, -24, 5.2, 2.5, 4.8);
				pillar('#f6e7ad', x, h * 0.5 - 1, -24, 1.74, h, 1.74);
				for (const y of [0.6, h - 1.6, h - 3]) pillar('#bb9d52', x, y, -24, 1.97, 0.38, 1.97);
				box('#d8d8af', x, h - 1, -24, 2.54, 0.84, 2.45);
				for (let k = 0; k < 7; k++) rock('#91c85c', x + random() * 2 - 1, h - random() * 2, -23, 1.26, 1.4, 1.17);
			}
		}
		hoop('#ebae32', 0, 4.2, -31, 13.4, 13.4, 9);
		hoop('#fff0a0', 0, 4.2, -31, 12.6, 12.6, 8);
		for (let i = 0; i < 16; i++) {
			const a = tau * i / 16;
			box('#ffe5a1', Math.sin(a) * 6.56, 4.2 + Math.cos(a) * 6.56, -31, 0.37, 0.96, 1.06, -a);
		}
	}
	finish();
	const drift = stage === 0 ? function (time: number) {
		ferry.position.set(38 * Math.sin(0.028 * time - 0.13), 0.069 * Math.sin(time * 2.1), 0);
	} : weather(root, stage, random);
	drift(0);

	return {
		update: function (time: number, distance: number) {
			// Keep the ring clear at the longest portrait zoom.
			mist.near = Math.max(0, distance - 18);
			mist.far = distance + 146;
			drift(time);
			waves.position.set(Math.sin(0.27 * time) * 2, 0, Math.sin(0.56 * time) * 0.82);
		},
	};
};
