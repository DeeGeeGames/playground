import {
	Color, DoubleSide, InstancedBufferAttribute, InstancedMesh, Object3D, OrthographicCamera,
	RingGeometry, Scene, ShaderMaterial, SphereGeometry, type WebGLRenderer,
} from 'three';
import { sectorSize, type Site } from './universe';

const tilts = [.32,.42,-.24,.51,-.38,-.51,.12,.24];
const pitches = [.25,.32,.52,.23,.27,.39,-.35,.41];

// Keep the surface features fixed to the rotating globe, while the sun
// and the terminator stay fixed in chart space.
const vertexShader = `
	varying vec3 localPoint, chartPoint, pigment;
	#ifdef GLOBE
		attribute vec2 geology;
		varying vec2 region;
	#endif
	void main() {
		localPoint = position;
		pigment = instanceColor;
		#ifdef GLOBE
			region = geology;
		#endif
		chartPoint = mat3(instanceMatrix) * position / length(instanceMatrix[0].xyz);
		gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
	}
`;

const light = `
	varying vec3 localPoint, chartPoint, pigment;
	const vec3 sun = vec3(-0.68, 0.64, 0.36);
	const vec3 ink = vec3(0.009, 0.017, 0.055);
	const vec3 cream = vec3(1.0, 0.81, 0.51);
	// Antialias the boundary of each cel as small globes turn under the light.
	float band(float threshold, float value) {
		float edge = max(0.0001, fwidth(value) * 0.48);
		return smoothstep(threshold - edge, threshold + edge, value);
	}
`;

const globeShader = light + `
	varying vec2 region;
	void main() {
		vec3 p = normalize(localPoint);
		vec3 n = normalize(chartPoint);
		float day = dot(sun, n);
		vec3 w = p * 4.2 + sin(3.6 * p.zxy + region.y);
		float rock = sin(w.y - w.z) * sin(w.x + w.z) + 0.48 * cos(dot(w, vec3(1.5, 1.8, 1.2)));
		float lat = p.y + 0.07 * rock;
		float jet = sin(lat * 15.0 + 0.6 * p.x) + 0.36 * sin(lat * 38.0 + p.z);
		vec3 land;
		if (region.x < 0.5) {
			// Wind-carved mesas and salt flats.
			land = pigment * (0.65 + 0.35 * band(-0.1, rock));
			land = mix(land, cream, 0.58 * band(0.77, rock + jet * 0.32));
		} else if (region.x < 1.5) {
			land = pigment * (0.52 + 0.48 * band(-0.6, jet));
			land = mix(land, cream, band(0.74, jet) * 0.45);
		} else if (region.x < 2.5) {
			land = mix(vec3(0.03, 0.21, 0.37), pigment, band(-0.15, rock));
			land = mix(land, cream, 0.64 * band(0.68, rock));
		} else {
			float ice = abs(lat) + rock * 0.25;
			land = pigment * (0.58 + 0.42 * band(0.23, ice));
			land = mix(land, vec3(0.83, 0.96, 1.0), 0.82 * band(0.56, ice));
		}

		// Two daylight bands, twilight and the deep blue nightside.
		vec3 night = ink + land * vec3(0.09, 0.11, 0.23);
		vec3 color = mix(night, land * 0.46 + ink, band(-0.10, day));
		color = mix(color, land, band(0.11, day));
		color = mix(color, land * 1.24 + 0.095 * cream, band(0.69, day));
		float rim = 1.0 - smoothstep(0.0, 0.44, n.z);
		color += rim * (pigment + 0.18) * (0.37 + 0.75 * band(0.0, day));
		gl_FragColor = vec4(color, 1.0);
		#include <colorspace_fragment>
	}
`;

const ringShader = light + `
	void main() {
		float r = length(localPoint);
		vec3 dust = mix(pigment, cream, 0.44 + 0.46 * band(1.53, r));
		if (r > 1.45 && r < 1.53) discard;
		if (dot(chartPoint, sun) < 0.0 && length(cross(chartPoint, sun)) < 1.0)
			dust = mix(ink, dust, 0.22);
		gl_FragColor = vec4(dust, 1.0);
		#include <colorspace_fragment>
	}
`;

export const createPlanets = function () {
	const scene = new Scene();
	const camera = new OrthographicCamera(0, 1, 1, 0, .1, 1000);
	camera.position.z = 500;
	const planets = new InstancedMesh(
		new SphereGeometry(1, 32, 20),
		new ShaderMaterial({ vertexShader, fragmentShader: globeShader, defines: { GLOBE: 1 } }),
		sectorSize,
	);
	const rings = new InstancedMesh(
		new RingGeometry(1.16, 1.68, 64).rotateX(-Math.PI / 2),
		new ShaderMaterial({ vertexShader, fragmentShader: ringShader, side: DoubleSide }),
		sectorSize,
	);
	const geology = new InstancedBufferAttribute(new Float32Array(sectorSize * 2), 2);
	planets.geometry.setAttribute('geology', geology);
	let loaded: readonly Site[] | undefined;
	let offset = -1;
	const load = function (world: readonly Site[], start: number) {
		loaded = world;
		offset = start;
		let ring = 0;
		for (let i=0; i<sectorSize; i++) {
			const site = world[start+i];
			if (!site) continue;
			const pigment = new Color(site.color);
			const terrain = site.sky === 'ring' ? 1 : site.sky === 'ice' ? 3 : i % 4 < 2 ? 0 : 2;
			geology.setXY(i, terrain, (start+i)*2.8);
			planets.setColorAt(i,pigment);
			if (site.sky === 'ring') rings.setColorAt(ring++,pigment);
		}
		rings.count = ring;
		geology.needsUpdate = true;
		if (planets.instanceColor) planets.instanceColor.needsUpdate = true;
		if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
	};
	// Every instance has an on-chart anchor, including after rotation of the device.
	planets.frustumCulled = rings.frustumCulled = false;
	scene.add(planets, rings);
	const pose = new Object3D();
	return {
		draw(renderer: WebGLRenderer, width: number, height: number, diameter: number, time: number, world: readonly Site[], start: number) {
			if (width <= 0 || height <= 0 || diameter <= 0) return;
			if (world !== loaded || start !== offset) load(world,start);
			camera.right = width;
			camera.top = height;
			camera.updateProjectionMatrix();
			pose.scale.setScalar(diameter / 2);
			let ring = 0;
			for (let i=0; i<sectorSize; i++) {
				const site = world[start+i];
				if (!site) continue;
				const tilt = tilts[i] ?? 0, pitch = pitches[i] ?? 0;
				pose.position.set(site.x * width / 100, (100 - site.y) * height / 100, 0);
				pose.rotation.set(pitch, time * (.11 + .017 * (i % 4)), tilt, 'ZXY');
				pose.updateMatrix();
				planets.setMatrixAt(i, pose.matrix);
				if (site.sky === 'ring') rings.setMatrixAt(ring++, pose.matrix);
			}
			planets.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = true;
			renderer.render(scene, camera);
		},
		dispose() {
			for (const batch of [planets, rings]) {
				batch.geometry.dispose();
				batch.material.dispose();
				batch.dispose();
			}
		},
	};
};
