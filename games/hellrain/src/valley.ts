import * as T from 'three';
import { entry, lane, pass, route } from './flight';
import { duration } from './simulation';
import { assembly, triangles } from './geometry';

const backdrop = function (rng: () => number) {
	const canvas = document.createElement('canvas');
	canvas.width = 4096;
	canvas.height = 768;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Missing sky canvas');
	const sky = ctx.createLinearGradient(0, 90, 0, 618);
	['#302655', '#6a4579', '#b86176', '#ff875a', '#ffe195'].forEach((c, i) => sky.addColorStop(i / 4, c));
	ctx.fillStyle = sky;
	ctx.fillRect(0, 0, 4096, 768);
	const sun = 2090;
	const light = ctx.createRadialGradient(sun, 534, 45, sun, 534, 445);
	light.addColorStop(0, '#ffed9c');
	light.addColorStop(0.35, '#ffb04377');
	light.addColorStop(1, '#ff924400');
	ctx.fillStyle = light;
	ctx.fillRect(0, 0, 4096, 768);
	ctx.fillStyle = '#ffffda';
	ctx.beginPath();
	ctx.arc(sun, 534, 54, 0, Math.PI * 2);
	ctx.fill();
	for (let i = 0; i < 730; i++) {
		const x = rng() * 4096;
		const y = 165 + 410 * rng();
		const w = 25 + rng() ** 3 * 285;
		const h = w * rng() * 0.14;
		ctx.fillStyle = y > 460 ? '#ff965e44' : '#51286327';
		ctx.beginPath();
		ctx.moveTo(x, y);
		for (let j = 0; j < 10; j++) ctx.lineTo(x + w * j / 10, y - h * (rng() * 0.4 + 0.6) * Math.sin(j * 0.31));
		ctx.lineTo(x + w * 1.4, y + h * 0.12);
		ctx.fill();
		ctx.fillStyle = '#ffd49352';
		ctx.fillRect(x + w * 0.52, y, w * 0.37, rng() * 2);
	}
	for (const [i, color] of ['#f39a72', '#ce7770', '#995e70', '#75566e'].entries()) {
		ctx.fillStyle = color;
		ctx.beginPath();
		ctx.moveTo(0, 768);
		for (let x = 0; x <= 4100; x += 5) {
			const jag = 25 * Math.sin(x * 0.019 + i * 2) + 12 * Math.sin(x * 0.046 + i * 4) + rng() * 10;
			ctx.lineTo(x, 558 + i * 22 - jag);
		}
		ctx.lineTo(4100, 768);
		ctx.fill();
	}
	const map = new T.CanvasTexture(canvas);
	map.colorSpace = T.SRGBColorSpace;
	const skyPlane = new T.Mesh(new T.PlaneGeometry(2048, 384), new T.MeshBasicMaterial({ map, fog: false }));
	skyPlane.position.set(0, 106, -420);
	return { skyPlane, map };
};

const landscape = function (rng: () => number) {
	const { face, geometry } = triangles();
	const v = function (x: number, y: number, z: number) { return new T.Vector3(x, y, z); };
	// A level bed keeps the ground sight exact. Wind-scoured facets and
	// strata at its edge follow the same narrows that funnel the crowd.
	for (const side of [-1, 1]) {
		let previous: T.Vector3[] = [];
		const profile = [
			[0, 0], [0.4, 0], [0.86, 0], [1, 0], [1.06, 1.5], [1.18, 5],
			[1.4, 14], [1.53, 21], [1.9, 18], [2.5, 44], [4.8, 64], [12, 132],
		] as const;
		for (let i = -64; i <= 25; i++) {
			const z = i * 5;
			const width = lane(z);
			const ridge = 1.2 + 0.46 * Math.cos((z - pass) * 0.068) + 0.26 * Math.sin(z * 0.19 + side);
			const row = profile.map(function ([ratio, height], j) {
				const rock = j > 3;
				const x = j < 4 ? ratio * width : width + (ratio - 1) * 39;
				return v(side * (x + (j === 0 || j === 3 ? 0 : (rng() - 0.5) * 5)),
					rock ? height * ridge * (0.6 + rng() * 0.57) : 0,
					z + (j === 0 ? 0 : (rng() - 0.5) * 4));
			});
			const tri = function (a: T.Vector3, b: T.Vector3, c: T.Vector3, j: number) {
				const y = (a.y + b.y + c.y) / 3;
				const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize().multiplyScalar(side);
				const sun = Math.max(0, n.dot(new T.Vector3(0.49, 0.45, -0.74)));
				const base = j <= 3 ? new T.Color(0x664956).lerp(new T.Color(0x453d50), rng() * 0.62)
					: new T.Color(0x191b30).lerp(new T.Color(0x68506a), Math.min(1, y / 50 + rng() * 0.22))
						.lerp(new T.Color(y > 29 ? 0xffbd8a : 0xd56b54), sun ** 3 * 0.92);
				face(base, a, b, c);
			};
			row.forEach(function (d, j) {
				const a = previous[j - 1], b = row[j - 1], c = previous[j];
				if (!a || !b || !c) return;
				tri(a, b, c, j);
				tri(b, d, c, j);
			});
			previous = row;
		}
		// Long shadows, broken scree and streaks of ash on the valley floor.
		for (let i = 0; i < 2150; i++) {
			const z = rng() * 200 - 145;
			if (Math.abs(z - route - 5) < 7) continue;
			const x = side * rng() * lane(z);
			const r = (0.09 + rng() ** 3 * 0.66) * (Math.abs(x) > lane(z) - 5 ? 3 : 1);
			const a = v(x - r, 0.01, z), b = v(x + r, 0.01, z + r * 0.3);
			const c = v(x + r * 0.2, r * rng() * 0.65, z - r * 0.37);
			face(0x352f40, a, b, v(x - r * 2.2, 0.01, z + r * 2));
			face(rng() > 0.85 ? 0x995958 : 0x433749, a, b, c);
		}
	}
	// The far side of the ridge fades into an unbroken mass beyond the
	// playable approach. Bake these distant silhouettes as scenery.
	for (let i = 0; i < 5800; i++) {
		const x = (rng() - 0.5) * 107;
		const z = entry - rng() * 169;
		const h = 0.86 + rng() * 0.9;
		face(0x281729, v(x - 1, 0, z), v(x + 1.2, 0, z), v(x, h, z - 0.5));
		face(0xd53218, v(x - 0.6, h * 0.42, z), v(x + 0.6, h * 0.45, z), v(x, h, z));
	}
	return new T.Mesh(geometry(), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
};

export const buildValley = function (scene: T.Scene) {
	let seed = 297;
	const random = function () { return (seed = seed * 16807 % 2147483647) / 2147483647; };
	const { skyPlane, map } = backdrop(random);
	scene.background = new T.Color(0xd98177);
	scene.fog = new T.Fog(0xd78578, 75, 313);
	scene.add(skyPlane, landscape(random), new T.HemisphereLight(0xe1eaff, 0xb987ab, 2.08));
	const sunset = new T.DirectionalLight(0xffbf84, 3.25);
	sunset.position.set(8, 8, -10);
	const rim = new T.DirectionalLight(0x9bbfff, 1.04);
	rim.position.set(-4, 3, 4);
	scene.add(sunset, rim);
	const civil = assembly();
	const neon = assembly();
	const aqua = 0x76faff;
	const road = route + 5;
	civil.box(0x222436, 0, 0.11, road, 180, 0.22, 9);
	for (const side of [-1, 1]) {
		neon.box(aqua, 0, 0.3, road + side * 4.3, 180, 0.1, 0.17);
		for (let i = -6; i <= 6; i++) {
			const x = i * 11;
			civil.box(0x242639, x, 1.1, road + side * 4.6, 0.31, 2.3, 0.31);
			neon.box(aqua, x, 2.4, road + side * 4.6, 0.34, 0.78, 0.34);
			neon.box(0xc4efff, x, 0.26, road + side * 0.24, 3.2, 0.04, 0.07);
		}
		for (const z of [pass, pass + 7, -14, 13]) {
			const x = side * (lane(z) + 1);
			const h = z === pass ? 14 : 6;
			civil.box(0x292535, x, h / 2, z, 2.75, h, 2.75);
			civil.box(0x575366, x, h * 0.66, z, 3, h * 0.27, 3);
			neon.box(0xff692b, x, h + 0.1, z, 2.82, 0.5, 2.82);
			neon.box(0xffb346, x, h * 0.54, z + 1.52, 0.4, h * 0.65, 0.16);
		}
	}
	scene.add(civil.mesh(), neon.mesh(false));
	const convoy = assembly();
	const windows = assembly();
	for (let i = 0; i < 4; i++) {
		const x = -i * 9;
		convoy.box(0x151f34, x, 0.8, 0, 6.2, 1.15, 2.34);
		convoy.box(0xbecfd5, x, 1.56, 0, 5.69, 1.1, 2.15);
		windows.box(0x32e4ff, x, 1.46, 0, 5.88, 0.48, 2.22);
		windows.box(0xecffff, x + 3.15, 0.9, 0, 0.2, 0.31, 2.26);
		convoy.box(0x365774, x, 2.16, 0, 3, 0.16, 1.5);
	}
	const bus = new T.Group();
	bus.add(convoy.mesh(), windows.mesh(false));
	const trains = Array.from({ length: 4 }, () => bus.clone());
	scene.add(...trains);
	const update = function (t: number, title: boolean) {
		skyPlane.position.x = title ? 90 : 0;
		trains.forEach(function (group, i) {
			// The tail of the last convoy clears the far gate at time zero.
			const x = 84 + (title ? t % 96 - 96 : t - duration) * 11 + 48 * i;
			const cycles = Math.floor((114 - x) / 192);
			group.visible = cycles >= 0;
			group.position.set(x + cycles * 192, 0, road + (i % 2 ? -1.85 : 1.85));
		});
	};
	return { update, map };
};
