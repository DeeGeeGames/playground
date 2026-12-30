import * as T from 'three';
import type { Terrain } from './terrain';
import { palettes } from './land-biomes';
import { mountains, noiseTile, skyDome, sunlight } from './land-air';
import { installations } from './land-base';
import { forest, groves, routes, valley, verge } from './land-valley';

const plumes = function (noise: T.Texture, clock: { value: number }, { map, ground }: Terrain) {
	const stacks = map.obstacles.filter(o => o.site === 'stack');
	const vents = [...stacks, ...map.vents.map(p => ({ ...p, h: 0 }))];
	const geo = new T.InstancedBufferGeometry();
	const square = new T.PlaneGeometry();
	geo.setAttribute('position', square.getAttribute('position'));
	geo.setIndex(square.index);
	const sources: number[] = [];
	for (const { x, z, h } of vents) {
		for (let i = 0; i < 9; i++) sources.push(x, ground(x, z) + h, z, i / 9);
	}
	geo.setAttribute('source', new T.InstancedBufferAttribute(new Float32Array(sources), 4));
	geo.instanceCount = sources.length / 4;
	const mat = new T.ShaderMaterial({
		uniforms: { noiseMap: { value: noise }, clock },
		transparent: true, depthWrite: false,
		vertexShader: `
			attribute vec4 source;
			uniform float clock;
			varying vec2 offset;
			varying float phase, density;
			void main() {
				phase = fract(source.w + clock * .047 + source.x * .018);
				offset = position.xy;
				vec3 vent = source.xyz + vec3(73.*phase*phase,phase*95.,phase*13.);
				vec4 view = modelViewMatrix * vec4(vent,1.);
				view.xy += offset * (20. + phase * 67.);
				density = smoothstep(0.,.14,phase)*(1.-phase)*(1.-smoothstep(320.,1100.,-view.z));
				gl_Position = projectionMatrix * view;
			}`,
		fragmentShader: `
			varying vec2 offset;
			varying float phase, density;
			uniform sampler2D noiseMap;
			void main() {
				float n = texture2D(noiseMap, offset*.48 + phase * vec2(.84,1.72)).r;
				float alpha = 1. - smoothstep(.16,.5,length(offset) + .26*(n-.5));
				gl_FragColor = vec4(mix(vec3(.035,.047,.058),vec3(.42,.39,.35),n*n + phase*.26),alpha*density*.68);
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}`,
	});
	const smoke = new T.Mesh(geo, mat);
	smoke.frustumCulled = false;
	return smoke;
};

const scatter = function () {
	let seed = 322199;
	return function () {
		seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
		return seed / 4294967296;
	};
};

// Model materials keep the noise tile for the lifetime of the renderer.
export const surfaceNoise = function () { return noiseTile(scatter()); };

export const buildLandscape = function (scene: T.Scene, noise: T.Texture, terrain: Terrain) {
	const { map, ground, extent } = terrain;
	const palette = palettes[map.biome];
	const random = scatter(), roads = routes(terrain), trees = groves(random, terrain, roads);
	const clock = { value: 0 }, sky = skyDome(noise, clock, map.biome);
	const haze = new T.FogExp2(palette.haze, .00074), mapEdge = new T.Color(0x0c1a23);
	scene.fog = haze;
	const floor = valley(trees, random, noise, terrain, roads), pines = forest(trees, random, terrain);
	const smoke = plumes(noise, clock, terrain), grass = verge(random, clock, terrain, roads);
	const meshes = [sky, mountains(noise, terrain), floor, installations(noise, terrain), smoke];
	if (pines) meshes.push(pines);
	if (grass) meshes.push(grass.mesh);
	scene.add(...meshes);

	const sun = new T.DirectionalLight(palette.sun, 3.45);
	const shadow = sun.shadow;
	shadow.mapSize.set(1536, 1536);
	shadow.normalBias = .16;
	shadow.bias = -.00029;
	shadow.camera.near = 1;
	const ambient = new T.HemisphereLight(palette.ambient, palette.bounce, 1.63);
	scene.add(ambient, sun, sun.target);

	const update = function (eye: T.Vector3, time: number) {
		clock.value = time;
		grass?.update(eye);
		sky.position.copy(eye);
		const altitude = eye.y - ground(eye.x, eye.z);
		// The ground texture already includes overhead tree crowns.
		sky.visible = smoke.visible = altitude < 250;
		if (pines) pines.visible = sky.visible;
		scene.background = sky.visible ? haze.color : mapEdge;
		haze.density = .00074 / Math.max(1, altitude / 130);
		// Keep nearby shadows sharp at ground level. Snap the light to a grid to
		// avoid crawling edges when a unit stops or the tactical camera scrolls.
		const overhead = altitude > 175;
		const span = overhead ? Math.ceil(extent * Math.SQRT2) : 144;
		const distance = overhead ? span + 150 : 850;
		if (shadow.camera.right !== span) {
			shadow.camera.left = shadow.camera.bottom = -span;
			shadow.camera.right = shadow.camera.top = span;
			shadow.camera.far = 2 * distance;
			shadow.camera.updateProjectionMatrix();
		}
		const x = overhead ? 0 : Math.round(eye.x / 5) * 5;
		const z = overhead ? 0 : Math.round(eye.z / 5) * 5;
		sun.target.position.set(x, overhead ? 0 : ground(x, z), z);
		sun.position.copy(sun.target.position).addScaledVector(sunlight, distance);
	};
	const dispose = function () {
		scene.remove(ambient, sun, sun.target, ...meshes);
		sun.dispose();
		for (const mesh of meshes) {
			if (mesh instanceof T.InstancedMesh) mesh.dispose();
			if (mesh.material instanceof T.MeshLambertMaterial) mesh.material.map?.dispose();
			mesh.material.dispose();
			mesh.geometry.dispose();
		}
	};
	return { map, update, dispose, sun };
};
