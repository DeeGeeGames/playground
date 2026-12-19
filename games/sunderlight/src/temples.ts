import {
	BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3, type Scene,
} from 'three';

interface Palette {
	shadow: number;
	sun: number;
	halo: number;
	horizon: number;
	cloud: number;
	light: number;
}

const { sin, cos, PI } = Math;
const tau = PI * 2;

// Build the skyline in radial sections. +Z is always the inward face of
// an ornament, so its detailing is legible from across the lake.
const masonry = function () {
	const positions: number[] = [];
	const colors: number[] = [];
	const indices: number[] = [];
	let facing = 0;
	let radius = 0;
	let elevation = 0;
	const place = function (angle: number, distance: number, y = 0) {
		facing = angle;
		radius = distance;
		elevation = y;
	};
	const at = function (x: number, y: number, z = 0) {
		return new Vector3(x * cos(facing) + (radius - z) * sin(facing), y + elevation,
			x * sin(facing) - (radius - z) * cos(facing));
	};
	const quad = function (tone: Color, a: Vector3, b: Vector3, c: Vector3, d: Vector3) {
		const start = positions.length / 3;
		indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
		for (const v of [a, b, c, d]) {
			positions.push(v.x, v.y, v.z);
			colors.push(tone.r, tone.g, tone.b);
		}
	};
	const stone = function (tone: Color, x: number, y: number, z: number, w: number, h: number, depth: number, taper = 1) {
		const dx = w * .5;
		const dz = depth * .5;
		const a = at(x - dx, y, z + dz);
		const b = at(x + dx, y, z + dz);
		const c = at(x + dx, y, z - dz);
		const d = at(x - dx, y, z - dz);
		const e = at(x - dx * taper, y + h, z + dz * taper);
		const f = at(x + dx * taper, y + h, z + dz * taper);
		const g = at(x + dx * taper, y + h, z - dz * taper);
		const k = at(x - dx * taper, y + h, z - dz * taper);
		quad(tone, a, b, f, e);
		quad(tone.clone().multiplyScalar(.55), b, c, g, f);
		quad(tone, c, d, k, g);
		quad(tone.clone().multiplyScalar(1.45), d, a, e, k);
		quad(tone.clone().multiplyScalar(1.8), e, f, g, k);
		if (y + elevation > 0) quad(tone.clone().multiplyScalar(.33), a, b, c, d);
	};
	const ring = function (tone: Color, y: number, z: number, r: number, width: number, start = 0, end = tau) {
		const count = Math.ceil((end - start) * (r > 4 ? 7 : 2.55));
		for (let i = 0; i < count; i++) {
			const a = start + (end - start) * i / count;
			const b = start + (end - start) * (i + 1) / count;
			const inner = r - width;
			quad(tone, at(r * sin(a), y + r * cos(a), z), at(r * sin(b), y + r * cos(b), z),
				at(inner * sin(b), y + inner * cos(b), z), at(inner * sin(a), y + inner * cos(a), z));
		}
	};
	const geometry = function () {
		const mesh = new BufferGeometry();
		mesh.setAttribute('position', new Float32BufferAttribute(positions, 3));
		mesh.setAttribute('color', new Float32BufferAttribute(colors, 3));
		mesh.setIndex(indices);
		return mesh;
	};
	return { place, at, quad, stone, ring, geometry };
};

export const buildTemples = function (scene: Scene, stage: number, random: () => number, palette: Palette) {
	const { shadow, light, halo, sun, horizon, cloud } = palette;
	const basalt = new Color(shadow);
	const slate = basalt.clone().lerp(new Color(cloud), .3);
	const marble = slate.clone().lerp(new Color(light), .35);
	const gold = new Color(sun).lerp(new Color(halo), .26);
	const spark = new Color(halo).multiplyScalar(2.);
	const ruins = masonry();
	const { place, at, quad, stone, ring } = ruins;
	const hills = function (radius: number, height: number, color: Color, count: number) {
		const ridge: Vector3[] = [];
		const slope: Vector3[] = [];
		for (let i = 0; i < count; i++) {
			const a = tau * i / count;
			const d = radius + random() * 18;
			const gap = 1 - .78 * Math.exp(-((a - .33) ** 2) / .118);
			const y = height * gap * (.53 + .32 * sin(a * 8) + .2 * cos(a * 13.) + random() * .28);
			ridge.push(new Vector3(d * sin(a), y, -d * cos(a)));
			slope.push(new Vector3((d - 34) * sin(a + .03), 0, -(d - 34) * cos(a + .03)));
		}
		for (const [i, p] of ridge.entries()) {
			const q = ridge[(i + 1) % count];
			const a = slope[i];
			const b = slope[(i + 1) % count];
			if (q && a && b) {
				const m = a.clone().lerp(q, .5).multiplyScalar(.97);
				const lit = color.clone().lerp(new Color(horizon), Math.max(0, p.y - q.y) / height * .54);
				quad(lit, p, q, m, p);
				quad(color.clone().multiplyScalar(.66), p, m, a, p);
				quad(color, q, b, a, m);
			}
		}
	};
	hills(331, stage === 1 ? 122 : 88, slate, 192);
	hills(259, stage === 3 ? 41 : 56, basalt, 117);

	const pier = function (height: number, width: number) {
		stone(slate, 0, 0, 0, width * 1.46, height * .2, width * 1.46, .76);
		stone(marble, 0, height * .2, 0, width * 1.13, width * .17, width * 1.13);
		stone(basalt, 0, height * .2 + width * .17, 0, width, height * .8 - width * .17, width);
		for (const s of [-1, 1]) {
			stone(slate, width * .38 * s, height * .2, width * .5, width * .17, height * .8, width * .12);
		}
		stone(gold, 0, height, 0, width * 1.02, width * .06, width * 1.02);
		stone(marble, 0, height + width * .06, 0, width, width * .29, width, 1.4);
		stone(basalt, 0, height * .21, width * .505, width * .51, height * .66, width * .035);
		stone(slate, 0, height * .21, width * .53, width * .4, height * .56, width * .04, .38);
	};
	const span = function (height: number, half: number) {
		const crown = height + half;
		const lip = crown + 1.7;
		const depth = 2.6;
		for (let i = 0; i < 12; i++) {
			const a = PI * i / 12;
			const b = PI * (i + 1) / 12;
			const x = half * cos(a);
			const y = height + half * sin(a);
			const x2 = half * cos(b);
			const y2 = height + half * sin(b);
			quad(slate, at(x, y, depth), at(x2, y2, depth), at(x2, lip, depth), at(x, lip, depth));
			quad(basalt, at(x, y, depth), at(x2, y2, depth), at(x2, y2, -depth), at(x, y, -depth));
			quad(marble, at(x, y, depth + .04), at(x2, y2, depth + .04), at(x2, y2 + .75, depth + .04), at(x, y + .75, depth + .04));
		}
		stone(basalt, 0, lip, 0, half * 2 + .12, 1.1, 6);
		stone(gold, 0, lip + 1.1, 0, half * 2 + .12, .23, 6.4);
	};
	const aqueduct = function (offset: number, distance: number, n: number, height: number) {
		const step = .178;
		for (let i = 0; i <= n; i++) {
			const angle = offset + step * i;
			place(angle, distance);
			pier(height, 5.1);
			if (i === n || random() < (stage === 4 ? .6 : .15)) continue;
			place(angle + step * .5, distance * cos(step * .5));
			span(height + .3, distance * sin(step * .5));
		}
	};
	if (stage === 2) {
		// The Amber Causeway's second tier spans the old procession route.
		aqueduct(-1.96, 158, 10, 34);
		aqueduct(-1.86, 135, 12, 9);
	} else {
		aqueduct(-1.96, 158, 10, 13);
	}
	aqueduct(.63, 142, 8, stage === 1 ? 36 : 16);
	aqueduct(2.36, 173, 9, 23);

	const shrine = function (height: number, w: number) {
		pier(height, w);
		const y = height + .35 * w;
		stone(slate, 0, y, 0, w * 1.56, w * .17, w * 1.56);
		stone(basalt, 0, y + .17 * w, 0, w, w * .55, w, .51);
		stone(gold, 0, y + .72 * w, 0, w * .62, w * .15, w * .62);
		stone(slate, 0, y + .87 * w, 0, w * .53, w * 1.13, w * .53, 0);
		stone(spark, 0, height * .48, w * .565, w * .065, height * .42, w * .025);
		ring(gold, height * .48, w * .59, w * .21, w * .042);
		stone(gold, 0, height * .48, w * .63, w * .12, w * .15, w * .1, 0);
		stone(gold, 0, height * .48, w * .63, w * .12, -w * .15, w * .1, 0);
		for (const s of [-1, 1]) {
			stone(marble, s * w * .64, y, 0, w * .2, w * 1.07, w * .4, .39);
			stone(gold, s * w * .64, y + w * 1.07, 0, w * .12, w * .49, w * .16, 0);
			stone(gold, s * w * .29, height * .3, w * .515, w * .028, height * .69, w * .026);
			stone(marble, s * w * .55, 0, w * .61, w * .28, height * .4, w * .33, .32);
		}
	};
	for (let i = 0; i < 38; i++) {
		const angle = i * tau / 38 - .12;
		if (angle > -.3 && angle < .64) continue;
		place(angle, 184 + random() * 44);
		shrine(13 + random() * (stage === 2 ? 100 : 56), 5 + random() * 7);
	}

	// Processional gateways. The final sanctuary has been torn apart, leaving
	// only broken arcs of its astrolabes high above the water.
	for (let i = 0; i < 4; i++) {
		const width = stage === 4 ? 34 : 18;
		const y = 27 + stage * 4;
		const angle = -.74 + i * PI / 2 + stage * .13;
		place(angle, 120);
		ring(basalt, y, 0, width, 2.25, .1, stage === 4 ? 2.9 : 5.94);
		ring(gold, y, .15, width - .4, .4, .1, stage === 4 ? 2.9 : 5.94);
		ring(gold, y, 0, width - 3.5, .35);
		if (stage === 3) {
			// Each gate becomes an orrery, with the eclipse in miniature.
			ring(spark, y, 0, width * .31, width * .31);
			ring(gold, y, 0, width * .42, .29);
			ring(gold, y, 0, width * .61, .18);
			stone(spark, 0, y + width * .61, 0, 1.8, 1.3, 1.8, 0);
			stone(spark, 0, y + width * .61, 0, 1.8, -1.3, 1.8, 0);
		}
		for (const side of [-1, 1]) {
			place(angle + side * .148, 116);
			shrine(y + random() * 18, 7);
		}
	}
	for (let i = 0; i < 24; i++) {
		const angle = tau * (i + .5) / 24;
		place(angle, 86);
		const w = i % 3 === 0 ? 2.96 : 1.8;
		const h = i % 3 === 0 ? 7.3 : 2.7;
		stone(basalt, 0, 0, 0, w * 2, 1, w * 2, .78);
		stone(marble, 0, 1, 0, w, h, w, .68);
		stone(gold, 0, h + 1, 0, w * .91, .35, w * .91);
		stone(basalt, 0, 1, w * .45, w * .48, h, w * .14, .42);
		stone(gold, 0, 1, w * .56, w * .18, h, w * .05, .11);
		stone(basalt, 0, h + 1.35, 0, w * .77, w * .57, w * .77, 0);
		ring(gold, h + 2.3 + w, 0, w * .66, .12);
		stone(spark, 0, h + 2.3 + w, 0, w * .36, w * .43, w * .36, 0);
		stone(spark, 0, h + 2.3 + w, 0, w * .36, -w * .43, w * .36, 0);
	}

	const islands = masonry();
	for (let i = 0; i < 70; i++) {
		const angle = random() * tau;
		const y = 32 + random() * 89;
		if (angle < .58 && y < 78) continue;
		islands.place(angle, 109 + random() * 86, y);
		const width = (.7 + random() ** 3 * 10) * (stage === 4 ? 1.8 : 1);
		islands.stone(slate, 0, 0, 0, width, -width * 1.4, width, .15);
		islands.stone(marble, 0, 0, 0, width, width * .19, width, .89);
		if (width > 7 && stage !== 4) {
			islands.stone(gold, 0, width * .19, 0, width * .92, .26, width * .92);
			islands.stone(basalt, 0, width * .19 + .26, 0, width * .55, width, width * .55, .28);
		}
	}
	// Haze grows denser across the lake and pools around the foot of the
	// mountains. A single shader shades both the skyline and its reflection.
	const material = new ShaderMaterial({
		side: DoubleSide, vertexColors: true,
		uniforms: { haze: { value: new Color(horizon) }, shadow: { value: new Color(cloud) } },
		vertexShader: `
			uniform vec3 haze, shadow;
			varying vec3 tone;
			void main() {
				vec4 world = modelMatrix * vec4(position, 1.);
				float d = length(cameraPosition.xz - world.xz);
				float height = abs(world.y);
				float mist = (1. - smoothstep(.0, 31., height)) * smoothstep(75., 245., d);
				float shade = smoothstep(200., 300., d) * smoothstep(0., 112., height);
				float fog = 1. - exp(-d * d * .0000105);
				tone = mix(color, mix(haze, shadow, shade * .69), fog * .96);
				tone = mix(tone, haze, mist * .89);
				gl_Position = projectionMatrix * viewMatrix * world;
			}
		`,
		fragmentShader: `
			varying vec3 tone;
			void main() {
				gl_FragColor = vec4(tone, 1.);
				#include <colorspace_fragment>
			}
		`,
	});
	const city = new Mesh(ruins.geometry(), material);
	const skyIslands = new Mesh(islands.geometry(), material);
	// Reflect the two static batches across the lake, then glaze both with
	// the water shader. No second camera, offscreen buffers or readbacks.
	const reflection = city.clone();
	const floatingReflection = skyIslands.clone();
	reflection.scale.y = floatingReflection.scale.y = -1;
	scene.add(city, reflection, skyIslands, floatingReflection);
	return function (time: number) {
		skyIslands.position.y = Math.sin(time * .38) * 1.42;
		floatingReflection.position.y = -skyIslands.position.y;
	};
};
