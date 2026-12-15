import {
	BackSide, Color, DirectionalLight, DodecahedronGeometry, Float32BufferAttribute,
	FogExp2, HemisphereLight, InstancedMesh, MathUtils, Mesh, MeshStandardMaterial,
	Object3D, PlaneGeometry, ShaderMaterial, SphereGeometry, type Scene,
} from 'three';

export const LIMIT = 500;
const EDGE = 680;
const CELL = 4;
const CELLS = EDGE * 2 / CELL;
const STRIDE = CELLS + 1;
const { clamp, smoothstep, seededRandom } = MathUtils;

const land = new PlaneGeometry(EDGE * 2, EDGE * 2, CELLS, CELLS).rotateX(-Math.PI / 2);
const vertices = land.getAttribute('position');

// The plane splits each cell along its NE–SW diagonal. Sample the same triangle
// for feet and camera collisions, including at the rim of a mesa.
export const groundAt = function (x: number, z: number): number {
	const u = clamp((x + EDGE) / CELL, 0, CELLS);
	const v = clamp((z + EDGE) / CELL, 0, CELLS);
	const col = Math.min(CELLS - 1, Math.floor(u));
	const row = Math.min(CELLS - 1, Math.floor(v));
	const index = row * STRIDE + col;
	const a = u - col;
	const b = v - row;
	const east = vertices.getY(index + 1);
	const south = vertices.getY(index + STRIDE);
	return a + b <= 1
		? vertices.getY(index) * (1 - a - b) + east * a + south * b
		: vertices.getY(index + STRIDE + 1) * (a + b - 1) + east * (1 - b) + south * (1 - a);
};

type Mesa = readonly [x: number, z: number, width: number, depth: number, height: number];

const formations = function () {
	const mesas: Mesa[] = [
		[-50, -78, 31, 50, 28], [-62, -86, 25, 29, 56], [-41, -108, 14, 18, 46],
		[45, -52, 26, 29, 17], [67, -64, 28, 26, 33],
		[94, -180, 70, 44, 56], [56, -174, 20, 20, 74],
		[-101, -240, 74, 96, 43], [-88, -226, 36, 44, 92],
		[-62, -402, 41, 54, 66], [94, -378, 57, 89, 92],
		[-21, -556, 90, 50, 98], [32, -558, 39, 52, 143],
	];
	for (let i = 0; i < 125; i++) {
		const x = seededRandom() * 1220 - 610;
		const z = seededRandom() * 1220 - 610;
		if (Math.abs(x) < 155 && z < 130) continue;
		const width = 18 + seededRandom() * 63;
		mesas.push([x, z, width, 24 + seededRandom() * 64, width * (0.6 + seededRandom())]);
	}
	return mesas;
};

const sculpt = function () {
	const relief = new Float32Array(vertices.count);
	for (const [cx, cz, width, depth, height] of formations()) {
		const left = Math.max(0, Math.floor((cx - width + EDGE) / CELL));
		const right = Math.min(CELLS, Math.ceil((cx + width + EDGE) / CELL));
		const top = Math.max(0, Math.floor((cz - depth + EDGE) / CELL));
		const bottom = Math.min(CELLS, Math.ceil((cz + depth + EDGE) / CELL));
		for (let row = top; row <= bottom; row++) {
			for (let col = left; col <= right; col++) {
				const i = row * STRIDE + col;
				const x = vertices.getX(i);
				const z = vertices.getZ(i);
				const radius = Math.hypot((x - cx) / width, (z - cz) / depth)
					+ Math.sin(x * 0.28 + z * 0.11) * 0.043 + Math.cos(z * 0.33) * 0.036;
				const base = 1 - smoothstep(radius, 0.45, 1);
				const cliff = 1 - smoothstep(radius, 0.32, 0.64);
				relief[i] = Math.max(relief[i] ?? 0, height * (0.24 * base + 0.76 * cliff));
			}
		}
	}
	for (let i = 0; i < vertices.count; i++) {
		const x = vertices.getX(i);
		const z = vertices.getZ(i);
		const wash = smoothstep(Math.abs(x), 10, 80);
		const dunes = Math.sin(x / 23 + z / 31) * 4 + Math.cos(x / 12 - z / 19) * 2;
		const sand = wash * dunes + smoothstep(Math.abs(z), 12, 72) * (1 - Math.cos(z / 22));
		const rim = smoothstep(Math.max(Math.abs(x), Math.abs(z)), 510, EDGE);
		vertices.setY(i, sand + (relief[i] ?? 0) + rim * (95 + 36 * Math.sin(x / 31 + z / 45) + seededRandom() * 43));
	}
};

const paint = function () {
	const colors = new Float32BufferAttribute(new Float32Array(vertices.count * 3), 3);
	const sand = new Color(0xffc578);
	const clay = new Color(0xd86a42);
	const shale = new Color(0x983e39);
	const shade = new Color(0x807ba6);
	const color = new Color();
	for (let i = 0; i < vertices.count; i++) {
		const x = vertices.getX(i);
		const y = vertices.getY(i);
		const z = vertices.getZ(i);
		const river = Math.abs(x - Math.sin(z / 18) * 9);
		const strata = Math.sin(y * 0.36 + x * 0.038) + Math.sin(y * 0.75) * 0.4;
		color.copy(sand).lerp(clay, 0.36 * smoothstep(river, 3, 32) + 0.64 * smoothstep(y, 1, 11))
			.lerp(shale, smoothstep(y, 3, 13) * smoothstep(strata, -1, 1) * 0.83)
			.multiplyScalar(0.86 + seededRandom() * 0.23);

		// Bake long shadows once so distant formations cast across the valley
		// without a large shadow map following the player.
		for (let d = CELL; d < 180; d *= 1.25) {
			if (groundAt(x + d * 0.52, z - d) > y + d * 0.53) {
				color.multiply(shade);
				break;
			}
		}
		colors.setXYZ(i, color.r, color.g, color.b);
	}
	land.setAttribute('color', colors);
};

const gravel = function () {
	const stones = new InstancedMesh(new DodecahedronGeometry(1), new MeshStandardMaterial({
		flatShading: true,
	}), 4800);
	const stone = new Object3D();
	const color = new Color();
	for (let i = 0; i < stones.count; i++) {
		const radius = 5 + 540 * seededRandom() ** 1.65;
		const angle = seededRandom() * Math.PI * 2;
		const x = Math.cos(angle) * radius;
		const z = Math.sin(angle) * radius;
		const size = 0.05 + seededRandom() ** 3 * 0.7;
		stone.position.set(x, groundAt(x, z), z);
		stone.rotation.y = angle;
		stone.scale.set(size, size * 0.48, size * 0.72);
		stone.updateMatrix();
		stones.setMatrixAt(i, stone.matrix);
		stones.setColorAt(i, color.setHex(0xc07049).multiplyScalar(0.4 + seededRandom()));
	}
	return stones;
};

const sky = function () {
	const dome = new Mesh(new SphereGeometry(1, 32, 16), new ShaderMaterial({
		side: BackSide,
		depthWrite: false,
		vertexShader: `
			varying vec3 ray;
			void main() {
				ray = position;
				vec3 view = mat3(viewMatrix) * ray;
				gl_Position = (projectionMatrix * vec4(view, 1.)).xyww;
			}
		`,
		fragmentShader: `
			varying vec3 ray;
			void main() {
				vec3 dir = normalize(ray);
				float h = max(dir.y, 0.);
				vec3 haze = vec3(0.98, 0.74, 0.51);
				vec3 blue = mix(vec3(0.085, 0.65, 0.82), vec3(0.016, 0.12, 0.44), smoothstep(0.1, 0.9, h));
				vec3 sky = mix(haze, blue, smoothstep(0., 0.32, h));
				float sun = distance(dir, normalize(vec3(0.52, 0.53, -1.)));
				sky += vec3(1., 0.66, 0.22) * (0.45 * exp(-sun * 6.) + 0.5 * exp(-sun * 20.));
				sky = mix(sky, vec3(1., 1., 0.86), 1. - smoothstep(0.058, 0.06, sun));
				gl_FragColor = vec4(sky, 1.);
				#include <colorspace_fragment>
			}
		`,
	}));
	dome.frustumCulled = false;
	return dome;
};

export const populate = function (scene: Scene): void {
	seededRandom(143);
	sculpt();
	paint();
	const sun = new DirectionalLight(0xffeccd, 2.6);
	sun.position.set(0.52, 0.53, -1);
	scene.fog = new FogExp2(0xffdfbd, 0.0027);
	scene.add(
		sky(), sun, new HemisphereLight(0xfff7ee, 0xcdb1d4, 1.88),
		new Mesh(land, new MeshStandardMaterial({ vertexColors: true, flatShading: true })),
		gravel(),
	);
};
