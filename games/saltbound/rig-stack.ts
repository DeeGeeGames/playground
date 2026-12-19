import {
	BufferAttribute, BufferGeometry, Group, Points, ShaderMaterial,
	UniformsLib, UniformsUtils,
} from 'three';

// Art is specified in 1/8 m texels on the 14 m frame. Each joint has its
// own stack of horizontal XZ slices, so the pose never gets baked in.
export interface Plate {
	x: number;
	y: number;
	z: number;
	w: number;
	h: number;
	d: number;
	paint: number;
	bevel: number;
	rake: number;
}

export type Stamp = (x: number, y: number, z: number, w: number, h: number, d: number,
	paint: number, bevel?: number, rake?: number) => void;

export const lamp = (1 << 24);
export const ignition = (2 << 24);

const sample = function (draw: (stamp: Stamp) => void, step: number) {
	const plates: Plate[] = [];
	draw(function (x, y, z, w, h, d, paint, bevel = 0, rake = 0) {
		plates.push({ x, y, z, w, h, d, paint, bevel, rake });
	});
	const lowX = Math.floor(Math.min(...plates.map(p => p.x - p.w / 2)) / step) - 2;
	const lowY = Math.floor(Math.min(...plates.map(p => p.y - p.h / 2)) / step) - 2;
	const lowZ = Math.floor(Math.min(...plates.map(p => p.z - (p.d + Math.abs(p.rake)) / 2)) / step) - 2;
	const nx = Math.ceil(Math.max(...plates.map(p => p.x + p.w / 2)) / step) - lowX + 2;
	const ny = Math.ceil(Math.max(...plates.map(p => p.y + p.h / 2)) / step) - lowY + 2;
	const nz = Math.ceil(Math.max(...plates.map(p => p.z + (p.d + Math.abs(p.rake)) / 2)) / step) - lowZ + 2;
	const layer = nx * nz;
	const field = new Uint32Array(layer * ny);
	for (const p of plates) {
		const w = Math.max(1, Math.round(p.w / step));
		const h = Math.max(1, Math.round(p.h / step));
		const d = Math.max(1, Math.round(p.d / step));
		const x0 = Math.round(p.x / step - w / 2) - lowX;
		const y0 = Math.round(p.y / step - h / 2) - lowY;
		for (let y = 0; y < h; y++) {
			const z0 = Math.round((p.z + p.rake * ((y + .5) / h - .5)) / step - d / 2) - lowZ;
			const ey = Math.min(y, h - 1 - y);
			for (let z = 0; z < d; z++) {
				const ez = Math.min(z, d - 1 - z);
				const bevel = Math.floor(p.bevel / step);
				if (ey + ez < Math.min(bevel, Math.floor((Math.min(h, d) - 1) / 2))) continue;
				const cut = Math.min((w - 1) >> 1, Math.max(0, bevel - Math.min(ey, ez)));
				const start = (y0 + y) * layer + (z0 + z) * nx + x0;
				field.fill(p.paint, start + cut, start + w - cut);
			}
		}
	}

	// Compact only the visible texels. Recesses pick up grime, raised edges
	// catch metal highlights, and paint chips stay fixed to the moving part.
	const positions: number[] = [], normals: number[] = [], paint: number[] = [];
	for (let y = 1; y < ny - 1; y++) for (let z = 1; z < nz - 1; z++) for (let x = 1; x < nx - 1; x++) {
		const i = y * layer + z * nx + x;
		const color = field[i];
		if (!color) continue;
		const lx = +!field[i - 1], rx = +!field[i + 1];
		const ly = +!field[i - layer], ry = +!field[i + layer];
		const lz = +!field[i - nx], rz = +!field[i + nx];
		const faces = lx + rx + ly + ry + lz + rz;
		if (!faces) continue;
		positions.push((x + lowX + .5) * step, (y + lowY + .5) * step, (z + lowZ + .5) * step);
		normals.push((rx - lx) * 127, (ry - ly) * 127, (rz - lz) * 127);
		const noise = Math.imul(i ^ (i >>> 8), 0x372ea93d) >>> 24;
		const gleam = faces > 1 ? (noise < 22 ? 55 : 12) : 0;
		const shade = color >= lamp ? 0 : gleam - (noise > 246 ? 35 : noise % 10);
		paint.push((color >> 16 & 255) + shade, (color >> 8 & 255) + shade,
			(color & 255) + shade, color >> 24);
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
	geometry.setAttribute('normal', new BufferAttribute(new Int8Array(normals), 3, true));
	geometry.setAttribute('paint', new BufferAttribute(new Uint8ClampedArray(paint), 4));
	return geometry;
};

// Rig instances share immutable buffers while keeping separate flash and
// damage uniforms. Dispose the buffers when the final user leaves the scene.
const cache = new Map<string, { geometry: BufferGeometry; refs: number }>();

export const createStack = function (step: number) {
	const height = { value: 1 }, flash = { value: 0 }, wreck = { value: 0 }, charge = { value: 0 };
	const makeMaterial = function (contour: boolean) {
		return new ShaderMaterial({
			uniforms: {
				...UniformsUtils.merge([UniformsLib.fog, UniformsLib.lights]),
				height, flash, wreck, charge,
			},
			fog: true,
			lights: true,
			toneMapped: false,
			defines: { CONTOUR: contour ? 1 : 0, PITCH: step.toFixed(1) },
			vertexShader: `
				#include <common>
				#include <fog_pars_vertex>
				#include <lights_pars_begin>
				attribute vec4 paint;
				uniform float height, flash, wreck, charge;
				varying vec3 ink;
				void main() {
					vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
					float depth = isPerspectiveMatrix(projectionMatrix) ? max(.1, -mvPosition.z) : 1.;
					float pitch = PITCH * length(modelViewMatrix[0].xyz);
					float size = .5 * height * projectionMatrix[1][1] * pitch / depth;
					gl_PointSize = max(1.24, size * 1.73);
					#if CONTOUR == 1
						float tuck = pitch * 5.;
						if (isPerspectiveMatrix(projectionMatrix)) mvPosition.xy *= 1. + tuck / depth;
						mvPosition.z -= tuck;
						gl_PointSize += clamp(size * 1.4, 1.6, 4.);
						ink = vec3(.006,.009,.022);
					#else
						vec3 n = normalize(normalMatrix * normal + vec3(0., .0001, 0.));
						vec3 light = vec3(.32,.36,.50);
						#if NUM_HEMI_LIGHTS > 0
							HemisphereLight sky = hemisphereLights[0];
							light += .25 * mix(sky.groundColor, sky.skyColor, .5 + .5 * dot(n,sky.direction));
						#endif
						#if NUM_DIR_LIGHTS > 0
							DirectionalLight sun = directionalLights[0];
							float band = floor(max(dot(n, sun.direction),0.) * 4. + .5) / 4.;
							light += (.45 * band) * sun.color;
						#endif
						vec3 pigment = paint.rgb / 255.;
						ink = pigment * pigment * light;
						if (paint.w == 1.) ink = pigment * pigment * 1.35;
						if (paint.w == 2.) {
							ink = mix(ink, vec3(1.,.68,.14), charge);
							// Keep the last glint of a charging barrel visible at range.
							gl_PointSize += 2.6 * charge * charge * (1. - smoothstep(.6, 2., size));
						}
						ink = mix(ink, vec3(.016,.019,.028) + .15 * ink, wreck);
						ink = mix(ink, vec3(1.,.85,.64), flash * .8);
					#endif
					gl_Position = projectionMatrix * mvPosition;
					#include <fog_vertex>
				}
			`,
			fragmentShader: `
				#include <fog_pars_fragment>
				varying vec3 ink;
				void main() {
					gl_FragColor = vec4(ink, 1.);
					#include <colorspace_fragment>
					#include <fog_fragment>
				}
			`,
		});
	};
	const body = makeMaterial(false), line = makeMaterial(true);
	const keys: string[] = [];
	const attach = function (parent: Group, name: string, draw: (stamp: Stamp) => void) {
		const key = step + '-' + name;
		const part = cache.get(key) ?? { geometry: sample(draw, step), refs: 0 };
		part.refs++;
		keys.push(key);
		cache.set(key, part);
		const pivot = new Group();
		pivot.name = name;
		for (const mat of [line, body]) {
			const points = new Points(part.geometry, mat);
			points.onBeforeRender = function (renderer) {
				height.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
			};
			pivot.add(points);
		}
		parent.add(pivot);
		return pivot;
	};
	const dispose = function () {
		for (const key of keys) {
			const part = cache.get(key);
			if (part && --part.refs === 0) {
				part.geometry.dispose();
				cache.delete(key);
			}
		}
		keys.length = 0;
		body.dispose();
		line.dispose();
	};
	return { attach, flash, wreck, charge, dispose };
};
