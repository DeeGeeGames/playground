import * as T from 'three';
import { coast, dune, height, randomStream, smooth, snow, springs, track } from './terrain';
import { distance, fenLevel, lookout, neck } from './world';

// Sparser stems break up the silhouettes of the larger bunches in the atlas.
// One small cutout is shared by the whole meadow, including the wind animation.
const stems = function() {
	const canvas = document.createElement('canvas');
	canvas.width = 512;
	canvas.height = 256;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Missing grass canvas');
	const random = randomStream(1703);
	for (let i = 0; i < 62; i++) {
		const root = 120 + random() * 274;
		const lean = (random() - .5) * 193 + (root - 256) * .21;
		const top = 6 + 140 * random() + Math.abs(lean) * .24;
		const width = 1.43 + 2.42 * random();
		const shade = .52 + .69 * random();
		ctx.fillStyle = `rgb(${shade * 183},${shade * 157},${shade * 78})`;
		ctx.beginPath();
		ctx.moveTo(root - width, 256);
		ctx.quadraticCurveTo(root - width * .58 + .32 * lean, top + 23, root + lean, top);
		ctx.quadraticCurveTo(root + width * .85 + .32 * lean, top + 23, root + width, 256);
		ctx.fill();
	}
	const texture = new T.CanvasTexture(canvas);
	texture.colorSpace = T.SRGBColorSpace;
	texture.premultiplyAlpha = true;
	return texture;
};

// Two crossed planes per tuft. Store only a root, size, orientation and atlas tile
// per instance, and progressively hide the fine growth beyond the camera.
const span = 16;
const patch = function(x0: number, z0: number) {
	const random = randomStream(4729 + (x0 + 208) * 409 + z0);
	const roots: number[] = [];
	const leaves: number[] = [];
	const pools = springs.filter(p => distance(p, { x: x0 + span / 2, z: z0 + span / 2 }) < 24);
	for (let i = 0; i < span * span * 10; i++) {
		const x = x0 + random() * span, z = z0 + random() * span;
		if (z > coast(x) - .8) continue;
		const y = height(x, z);
		const pool = pools.find(p => distance(p, { x, z }) < p.radius + 1.1);
		const frost = snow(x, z), sand = dune(x, z);
		const ledge = distance(lookout, { x, z });
		const fen = x > neck;
		const reed = fen ? y > fenLevel - .09 && y < fenLevel + .16 : pool && frost < .5 && y < pool.level + .11;
		if (fen && y < fenLevel - .09 || x < -neck && random() < .94) continue;
		if (pool && y < pool.level - .055) continue;
		const path = track(x, z);
		const cluster = Math.sin(x * .93 + z) * Math.sin(z * 1.54) + .4 * Math.cos(x * 3.5 - z * 1.8);
		const cover = (1 - frost * .94) * (1 - sand * .90) * smooth(1.43, 2.79, ledge)
			* smooth(.27, 1.91, path + cluster * .52) * (.85 + .34 * cluster);
		if (random() > (reed ? .039 : cover)) continue;
		const cell = reed ? 5 : frost > .45 || sand > .48 ? 2 : random() < .048
			? (random() < .57 ? 3 : 4) : Math.floor(random() * 3);
		const size = reed ? .39 + (fen ? .96 : .42) * random() : (.088 + .163 * random()) * (.94 + .31 * cluster) * (1 - .36 * frost);
		roots.push(x, y - size * .08, z, size);
		leaves.push(cell % 3, cell < 3 ? 1 : 0, random() * Math.PI, .63 + random() * .59);
	}
	if (!roots.length) return;
	const geo = new T.InstancedBufferGeometry();
	geo.setAttribute('position', new T.Float32BufferAttribute([
		-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0,
		0, 0, -.5, 0, 0, .5, 0, 1, .5, 0, 1, -.5,
	], 3));
	geo.setAttribute('normal', new T.Float32BufferAttribute(Array.from({ length: 8 }, () => [0, 1, 0]).flat(), 3));
	geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2));
	geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
	geo.setAttribute('tuft', new T.InstancedBufferAttribute(new Float32Array(roots), 4));
	geo.setAttribute('leaf', new T.InstancedBufferAttribute(new Float32Array(leaves), 4));
	geo.instanceCount = roots.length / 4;
	const x = x0 + span / 2, z = z0 + span / 2;
	geo.boundingSphere = new T.Sphere(new T.Vector3(x, height(x, z), z), span);
	return geo;
};

export const meadow = function() {
	const root = new T.Group();
	const atlas = new T.TextureLoader().load('./textures/meadow.webp');
	atlas.colorSpace = T.SRGBColorSpace;
	const clock = new T.Uniform(0);
	const range = new T.Uniform(38);
	const fine = stems();
	const material = new T.MeshLambertMaterial({
		map: atlas, side: T.DoubleSide, alphaTest: .35,
	});
	material.onBeforeCompile = function(shader) {
		shader.uniforms['clock'] = clock;
		shader.uniforms['fine'] = new T.Uniform(fine);
		shader.uniforms['range'] = range;
		shader.vertexShader = `
			attribute vec4 tuft;
			attribute vec4 leaf;
			uniform float clock;
			uniform float range;
			varying vec3 tone;
			varying vec3 blade;
		` + shader.vertexShader.replace('#include <begin_vertex>', `
			blade = vec3(uv, float(leaf.y > .5 && leaf.w > .648));
			vec2 growth = uv;
			// Leave most of the dense root ball below ground, exposing the fine stems.
			if (leaf.y > .5) growth.y = mix(.33 + .104 * sin(leaf.z * 7.), 1., uv.y);
			vMapUv = (leaf.xy + .012 + growth * .976) / vec2(3., 2.);
			float far = smoothstep(range * .56, range, distance(cameraPosition, tuft.xyz));
			float height = tuft.w * (1. - far);
			float c = cos(leaf.z), s = sin(leaf.z);
			vec3 transformed = position * height;
			transformed.xz = mat2(c,-s,s,c) * transformed.xz * (leaf.y > .5 ? 3.12 : 1.15);
			transformed.x += sin(clock * 2. + dot(tuft.xz, vec2(.76,.44))) * height * .098 * uv.y;
			transformed += tuft.xyz;
			tone = mix(vec3(.52,.55,.33), vec3(1.65,1.42,1.24), uv.y) * leaf.w;
			if (leaf.y > .5) tone *= mix(vec3(.47,.65,.39), vec3(.89,.81,.69), .5 + .48 * sin(tuft.x * .41 + tuft.z * .45));
		`);
		shader.fragmentShader = 'uniform sampler2D fine; varying vec3 blade; varying vec3 tone;\n' + shader.fragmentShader
			.replace('#include <map_fragment>', `
				vec4 plant = blade.z > .5 ? texture2D(fine, blade.xy, -.84) : texture2D(map, vMapUv);
				if (blade.z > .5) plant.rgb /= max(plant.a, .12);
				diffuseColor *= vec4(plant.rgb * tone, plant.a);
			`)
			.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;');
	};
	type Patch = { i: number; j: number; mesh: T.Mesh<T.InstancedBufferGeometry> | undefined };
	const tiles = new Map<string, Patch>();
	let last = '';
	const update = function(x: number, z: number, time: number, quality: boolean) {
		clock.value = time;
		const ix = Math.floor(x / span), iz = Math.floor(z / span);
		const key = [ix, iz, quality].join();
		if (last === key) return;
		last = key;
		const reach = quality ? 3 : 2;
		range.value = quality ? 41 : 23;
		// Retain one neighbouring band for turns. Long trips and fast travel
		// shouldn't keep the whole valley's instance buffers on the GPU.
		for (const [id, { i, j, mesh }] of tiles) {
			const steps = Math.max(Math.abs(ix - i), Math.abs(iz - j));
			if (mesh) mesh.visible = steps <= reach;
			if (steps <= reach + 1) continue;
			mesh?.removeFromParent();
			mesh?.geometry.dispose();
			tiles.delete(id);
		}
		for (let i = ix - reach; i <= ix + reach; i++) {
			for (let j = iz - reach; j <= iz + reach; j++) {
				const id = i + ',' + j;
				if (tiles.has(id)) continue;
				const geometry = patch(i * span, j * span);
				const mesh = geometry ? new T.Mesh(geometry, material) : undefined;
				tiles.set(id, { i, j, mesh });
				if (!mesh) continue;
				mesh.receiveShadow = true;
				root.add(mesh);
			}
		}
	};
	const dispose = function() {
		for (const { mesh } of tiles.values()) mesh?.geometry.dispose();
		tiles.clear();
		material.dispose();
		atlas.dispose();
		fine.dispose();
		root.clear();
	};
	return { root, update, dispose };
};
