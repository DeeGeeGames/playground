import * as T from 'three';
import type { Terrain, Biome } from './terrain';
import { palettes } from './land-biomes';

export const sunlight = new T.Vector3(-.72, .56, -.75).normalize();

const smooth = function (t: number) { return t * t * (3 - 2 * t); };

// A periodic field shared between the cloud deck, rock strata and surface wear.
// Red carries the entire octave stack, green the fine structure and blue grit.
export const noiseTile = function (random: () => number) {
	const side = 512;
	const pixels = new Uint8ClampedArray(side * side * 4);
	const sum = new Float32Array(side * side);
	for (let scale = 128; scale >= 1; scale /= 2) {
		const n = side / scale;
		const cells = Float32Array.from({ length: n * n }, () => random() - .5);
		const amplitude = 172 * (scale / 128) ** .36;
		for (let y = 0; y < side; y++) {
			const sy = Math.floor(y / scale) * n, ny = (sy + n) % cells.length;
			const fy = smooth(y % scale / scale);
			for (let x = 0; x < side; x++) {
				const sx = Math.floor(x / scale), nx = (sx + 1) % n;
				const fx = smooth(x % scale / scale);
				const a = (cells[sy + sx] ?? 0) * (1 - fx) + (cells[sy + nx] ?? 0) * fx;
				const b = (cells[ny + sx] ?? 0) * (1 - fx) + (cells[ny + nx] ?? 0) * fx;
				const p = y * side + x;
				const value = (sum[p] ?? 0) + (a * (1 - fy) + b * fy) * amplitude;
				sum[p] = value;
				if (scale === 16) pixels[p * 4 + 1] = 128 + value;
				if (scale === 1) {
					pixels[p * 4] = 128 + value;
					pixels[p * 4 + 1] = 128 + 2.7 * (value + 128 - (pixels[p * 4 + 1] ?? 128));
					pixels[p * 4 + 2] = 255 * random();
					pixels[p * 4 + 3] = 255;
				}
			}
		}
	}
	const texture = new T.DataTexture(new Uint8Array(pixels.buffer), side, side);
	texture.wrapS = texture.wrapT = T.RepeatWrapping;
	texture.magFilter = T.LinearFilter;
	texture.minFilter = T.LinearMipmapLinearFilter;
	texture.generateMipmaps = true;
	texture.needsUpdate = true;
	return texture;
};

export const skyDome = function (noise: T.Texture, clock: { value: number }, biome: Biome) {
	const palette = palettes[biome];
	const material = new T.ShaderMaterial({
		side: T.BackSide, depthWrite: false,
		uniforms: {
			noiseMap: { value: noise }, clock, sun: { value: sunlight },
			horizon: { value: new T.Color(palette.haze) }, zenith: { value: new T.Color(palette.zenith) },
			cloudTint: { value: new T.Color(biome === 'caldera' ? 0x806972 : palette.sun) },
		},
		vertexShader: `
			varying vec3 direction;
			void main() {
				direction = position;
				gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.)).xyww;
			}`,
		fragmentShader: `
			varying vec3 direction;
			uniform float clock;
			uniform vec3 sun, horizon, zenith, cloudTint;
			uniform sampler2D noiseMap;
			void main() {
				vec3 d = normalize(direction);
				float h = max(0., d.y);
				float glint = max(dot(sun,d),0.);
				vec3 sky = mix(horizon, zenith, 1.-exp(-4.2*h));
				vec3 warmth = vec3(1.,.65,.32);
				sky += warmth * (.48 * pow(glint,11.) + .64 * pow(glint,120.) + 2.4 * smoothstep(.9998,.99992,glint));
				vec2 uv = d.xz * vec2(.156,.207) / (h + .055) + clock * vec2(.0015,.00016);
				float n = texture2D(noiseMap, uv).r * .81 + texture2D(noiseMap, uv*3.1).r * .19;
				float edge = texture2D(noiseMap, uv + .014*sun.xz).r;
				vec3 cloud = mix(mix(zenith,cloudTint,.36),cloudTint, smoothstep(-.4,.09, .41 - edge));
				cloud += warmth * (.42 + .95*pow(glint,7.)) * smoothstep(.18,.46, n-edge);
				sky = mix(sky, cloud, smoothstep(.43,.66,n) * smoothstep(.035,.28,h) * .93);
				gl_FragColor = vec4(sky,1.);
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}`,
	});
	const sky = new T.Mesh(new T.SphereGeometry(1, 24, 16), material);
	sky.renderOrder = 10;
	sky.frustumCulled = false;
	return sky;
};

const hash = function (x: number, z: number) {
	const n = Math.sin(17.34 * x + 83.69 * z) * 31587.13;
	return n - Math.floor(n);
};

const ridge = function (x: number, z: number) {
	const ix = Math.floor(x), iz = Math.floor(z);
	const u = smooth(x - ix), v = smooth(z - iz);
	const a = hash(ix, iz) * (1 - u) + hash(ix + 1, iz) * u;
	const b = hash(ix, iz + 1) * (1 - u) + hash(ix + 1, iz + 1) * u;
	return 1 - Math.abs(2 * (a * (1 - v) + b * v) - 1);
};

// Layered, folded ridges. Match the edge of the playable terrain exactly, then
// displace the outer rings to break up both the crest and its silhouette.
export const mountains = function (noise: T.Texture, { map, ground, extent }: Terrain) {
	const palette = palettes[map.biome];
	const vertices: number[] = [], indices: number[] = [];
	const rows = 46, count = extent / 2;
	for (let j = 0; j <= rows; j++) {
		const radius = extent + j * 25;
		for (let i = 0; i < count; i++) {
			const a = i / count * Math.PI * 2;
			const k = radius / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a)));
			const x = Math.sin(a) * k, z = Math.cos(a) * k;
			const summit = ridge(x / 412, z / 405) * .52 + ridge(x / 185, z / 175) * .28
				+ ridge(x / 80, z / 86) * .14 + ridge(x / 27, z / 29) * .06;
			const mass = (164 + 493 * smooth(Math.min(1, j / 34))) * (map.biome === 'woodland' ? .63 : 1);
			const peak = .38 + .62 * ridge(x / 991, z / 840);
			const foot = Math.min(1, j / 6);
			const spine = (summit * .64 + peak * .36) ** 1.53;
			const crest = map.biome === 'mesa' ? Math.min(spine, .27 + peak * .45) * .94 : spine;
			const y = ground(x * extent / radius, z * extent / radius) + foot * mass * crest;
			vertices.push(x, y, z);
			if (j === rows) continue;
			const m = j * count + i, n = j * count + (i + 1) % count;
			indices.push(m, m + count, n, n, m + count, n + count);
		}
	}
	const geometry = new T.BufferGeometry();
	geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
	geometry.setIndex(indices);
	geometry.computeVertexNormals();
	const material = new T.MeshLambertMaterial({ flatShading: true });
	material.onBeforeCompile = function (shader) {
		shader.uniforms['noiseMap'] = { value: noise };
		shader.uniforms['cliff'] = { value: new T.Color(palette.cliff) };
		shader.uniforms['foot'] = { value: new T.Color(palette.low) };
		shader.uniforms['snowLine'] = { value: palette.snowLine };
		shader.uniforms['extent'] = { value: extent };
		shader.vertexShader = 'varying vec3 pos; varying float slope;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
			#include <begin_vertex>
			pos = position;
			slope = normal.y;
		`);
		shader.fragmentShader = 'uniform sampler2D noiseMap; uniform vec3 cliff, foot; uniform float snowLine, extent; varying vec3 pos; varying float slope;\n'
			+ shader.fragmentShader.replace('#include <color_fragment>', `
				vec2 uv = pos.xz * .57 + pos.y * vec2(-.18,.24);
				vec3 veins = texture2D(noiseMap, uv * vec2(.004,.010)).rgb;
				float shelf = texture2D(noiseMap, uv * .0015).r;
				float ice = smoothstep(.54,.74,(pos.y-snowLine+305.)*.0016 + slope*.39 + shelf*.28 + veins.g*.21 - .31);
				vec3 talus = cliff * mix(.43,1.,smoothstep(.0,125.,pos.y));
				diffuseColor.rgb = mix(talus,vec3(.78,.86,.93),ice) * (.25 + veins.r * .86 + veins.g*.52);
				diffuseColor.rgb = mix(foot, diffuseColor.rgb, smoothstep(21.,102.,pos.y + veins.r*30.));
				float edge = smoothstep(546.,1106., max(abs(pos.x),abs(pos.z))-extent);
				diffuseColor.rgb *= 1. - (.76 + .24 * edge) * smoothstep(100.,800.,cameraPosition.y);
			`);
	};
	return new T.Mesh(geometry, material);
};
