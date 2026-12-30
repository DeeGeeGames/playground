import * as T from 'three';
import { ground, obstacles } from './terrain';
import { mountains, noiseTile, skyDome, sunlight } from './land-air';
import { installations } from './land-base';
import { forest, groves, valley, verge } from './land-valley';

const plumes = function (noise: T.Texture, clock: { value: number }) {
	const stacks = obstacles.filter(o => o.site === 'stack');
	const vents = [...stacks, { x: 498, z: -410, h: 0 }, { x: -439, z: 331, h: 0 }];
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

export const buildLandscape = function (scene: T.Scene) {
	let seed = 322199;
	const random = function () {
		seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
		return seed / 4294967296;
	};
	const noise = noiseTile(random), trees = groves(random);
	const clock = { value: 0 }, sky = skyDome(noise, clock);
	const haze = new T.FogExp2(0xb9d0dd, .00074), mapEdge = new T.Color(0x0c1a23);
	scene.fog = haze;
	const floor = valley(trees, random, noise), pines = forest(trees, random), smoke = plumes(noise, clock);
	scene.add(sky, mountains(noise), floor, pines, installations(noise, random), smoke);
	const grass = verge(random, clock);
	scene.add(grass.mesh);

	const sun = new T.DirectionalLight(0xffe2b1, 3.45);
	sun.castShadow = true;
	const shadow = sun.shadow;
	shadow.mapSize.set(1536, 1536);
	shadow.normalBias = .16;
	shadow.bias = -.00029;
	shadow.camera.near = 1; shadow.camera.far = 1750;
	scene.add(new T.HemisphereLight(0xc2deff, 0xc9a98a, 1.63), sun, sun.target);

	const update = function (eye: T.Vector3, time: number) {
		clock.value = time;
		grass.update(eye);
		sky.position.copy(eye);
		// The ground texture already includes overhead tree crowns.
		sky.visible = pines.visible = smoke.visible = eye.y < 250;
		scene.background = sky.visible ? haze.color : mapEdge;
		haze.density = .00074 / Math.max(1, eye.y / 130);
		// Keep nearby shadows sharp at ground level. Snap the light to a grid to
		// avoid crawling edges when a unit stops or the tactical camera scrolls.
		const span = eye.y > 140 ? 800 : 144;
		if (shadow.camera.right !== span) {
			shadow.camera.left = shadow.camera.bottom = -span;
			shadow.camera.right = shadow.camera.top = span;
			shadow.camera.updateProjectionMatrix();
		}
		const x = span > 144 ? 0 : Math.round(eye.x / 5) * 5;
		const z = span > 144 ? 0 : Math.round(eye.z / 5) * 5;
		sun.target.position.set(x, 0, z);
		sun.position.copy(sun.target.position).addScaledVector(sunlight, 850);
	};
	update(new T.Vector3(), 0);
	return { update, noise };
};
