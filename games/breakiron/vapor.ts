import * as T from 'three';
import { lerp, type Point } from './spatial';

// Two scales of turbulence share a seamless tile. Rotating and advecting the
// high frequencies independently lets the edge of a plume change as it rises.
const turbulence = function () {
	const n = 128;
	const tile = new Uint8Array(n * n * 4);
	let seed = 7351;
	const octave = function (size: number) {
		const lattice = Float32Array.from({ length: size * size }, function () {
			seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
			return seed / 4294967296;
		});
		const at = function (x: number, y: number) { return lattice[(x % size) + size * (y % size)] ?? 0; };
		const ease = function (v: number) { return v * v * (3 - 2 * v); };
		return function (x: number, y: number) {
			x *= size / n;
			y *= size / n;
			const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j);
			return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v);
		};
	};
	const broad = octave(5), medium = octave(12), fine = octave(27), grit = octave(57);
	for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
		const i = (x + y * n) * 4;
		tile[i] = 255 * (.54 * broad(x,y) + .27 * medium(x,y) + .13 * fine(x,y) + .06 * grit(x,y));
		tile[i+1] = 255 * (.56 * fine(x,y) + .44 * grit(x,y));
		tile[i+2] = 255 * medium(x,y);
		tile[i+3] = 255;
	}
	const map = new T.DataTexture(tile, n, n);
	map.wrapS = map.wrapT = T.RepeatWrapping;
	map.magFilter = T.LinearFilter;
	map.minFilter = T.LinearMipmapLinearFilter;
	map.generateMipmaps = true;
	map.needsUpdate = true;
	return map;
};

const vertex = `
	attribute vec4 start;
	attribute vec4 finish;
	attribute vec4 ink;
	varying vec2 local;
	varying vec4 shade;
	varying float energy;
	varying float age;
	void main() {
		local = position.xy * 2.;
		shade = vec4(ink.rgb, finish.w);
		energy = ink.w;
		age = finish.y;
		vec3 a = (viewMatrix * vec4(start.xyz, 1.)).xyz;
		vec3 p = a;
		#ifdef RIBBON
			vec3 b = (viewMatrix * vec4(finish.xyz, 1.)).xyz;
			vec2 delta = b.xy * a.z - a.xy * b.z;
			float len = length(delta);
			vec2 side = len < .00001 ? vec2(1.,0.) : vec2(delta.y, -delta.x) / len;
			p = mix(a, b, uv.x);
			// Keep distant tracers readable at a shallow viewing angle.
			p.xy += local.y * side * max(start.w, -p.z * .0024);
		#else
			float c = cos(finish.x), s = sin(finish.x);
			local = mat2(c,-s,s,c) * local;
			#ifdef SCORCH
				gl_Position = projectionMatrix * viewMatrix * vec4(start.xyz + vec3(position.x,0.,position.y) * start.w, 1.);
				return;
			#else
				p.xy += position.xy * start.w;
			#endif
		#endif
		shade.a *= smoothstep(.24, 1.42, -p.z) * (1. - smoothstep(115.,240.,-p.z));
		gl_Position = projectionMatrix * vec4(p, 1.);
	}
`;

const fragment = `
	uniform sampler2D noiseMap;
	varying vec2 local;
	varying vec4 shade;
	varying float energy;
	varying float age;
	void main() {
		#if defined(RIBBON)
			float w = abs(local.y);
			float along = local.x * .5 + .5;
			float width = mix(.15 + .8 * along, 1., energy);
			float d = w / width;
			float intensity = (exp(-d*d*6.) * .44 + exp(-d*d*85.) * 2.8) * mix(along, 1., energy);
			gl_FragColor = vec4(shade.rgb + vec3(.48) * exp(-d*d*215.), shade.a * intensity);
		#elif defined(FLARE)
			float r = length(local);
			float corona = pow(max(0.,1. - r), 4.);
			float star = exp(-abs(local.y)*82.) * max(0.,1.-abs(local.x)) * energy;
			gl_FragColor = vec4(shade.rgb + .75 * vec3(exp(-r*r*240.)), shade.a * (corona + star * .54));
		#else
			float r = length(local);
			vec2 uv = local * .47 + .5;
			vec3 detail = texture2D(noiseMap, uv*1.41 + vec2(0.,age * .32)).rgb;
			vec3 cloud = texture2D(noiseMap, uv + .095 * (detail.bg-.5) - vec2(age*.09,0.)).rgb;
			float density = (.89-r) + .94*(cloud.r-.5) + .34*(detail.r-.5) + .13*(cloud.g-.5);
			float mask = 1. - smoothstep(.72,1.,r);
			#ifdef SCORCH
				gl_FragColor = vec4(shade.rgb, shade.a * mask * smoothstep(.01,.78,density));
			#else
				float alpha = smoothstep(.02,.69,density) * mask;
				vec3 smoke = shade.rgb * (.31 + 1.17*cloud.r + .39*detail.g);
				float hot = clamp(density * .96 + .69 * (detail.r-.5) + 1.3 * energy - 1.01, 0., 1.);
				vec3 flame = mix(vec3(.34,.042,.008),vec3(1.5,.34,.018),smoothstep(.01,.53,hot));
				flame = mix(flame,vec3(2.,1.76,1.06),smoothstep(.42,1.,hot));
				gl_FragColor = vec4(mix(smoke,flame,smoothstep(.01,.35,hot)),shade.a*alpha);
			#endif
		#endif
		#include <colorspace_fragment>
	}
`;

// Batch by blend mode, with 3D endpoints for streaks and view-aligned quads
// for rolling smoke. Only the active part of each buffer is drawn.
const layer = function (scene: T.Scene, map: T.Texture, kind: 'RIBBON' | 'FLARE' | 'PLUME' | 'SCORCH', capacity: number, order: number) {
	const shape = new T.InstancedBufferGeometry();
	const quad = new T.PlaneGeometry();
	shape.setAttribute('position', quad.getAttribute('position'));
	shape.setAttribute('uv', quad.getAttribute('uv'));
	shape.setIndex(quad.index);
	const buffer = function (key: string) {
		const attr = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage);
		shape.setAttribute(key, attr);
		return attr;
	};
	const starts = buffer('start'), ends = buffer('finish'), ink = buffer('ink');
	const glow = kind === 'FLARE' || kind === 'RIBBON';
	const material = new T.ShaderMaterial({
		defines: { [kind]: 1 }, uniforms: { noiseMap: { value: map } },
		vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false,
		side: T.DoubleSide, forceSinglePass: true, blending: glow ? T.AdditiveBlending : T.NormalBlending,
	});
	const mesh = new T.Mesh(shape, material);
	mesh.visible = false;
	mesh.renderOrder = order;
	mesh.frustumCulled = false;
	scene.add(mesh);
	let used = 0;
	const tint = new T.Color();
	const add = function (p: Point, width: number, color: number, opacity: number, k: number, x: number, y: number, z: number) {
		if (used >= capacity || opacity <= 0 || width <= 0) return;
		tint.setHex(color);
		starts.setXYZW(used, p.x, p.y, p.z, width);
		ends.setXYZW(used, x, y, z, opacity);
		ink.setXYZW(used++, tint.r, tint.g, tint.b, k);
	};
	return {
		billboard(p: Point, size: number, color: number, alpha: number, heat = 0, angle = 0, age = 0) {
			add(p, size, color, alpha, heat, angle, age, 0);
		},
		streak(start: Point, end: Point, radius: number, color: number, alpha: number, even = false) {
			add(start, radius, color, alpha, even ? 1 : 0, end.x, end.y, end.z);
		},
		flush() {
			mesh.visible = used > 0;
			shape.instanceCount = used;
			if (used) for (const attr of [starts, ends, ink]) {
				attr.clearUpdateRanges();
				attr.addUpdateRange(0, used * 4);
				attr.needsUpdate = true;
			}
			used = 0;
		},
		dispose() {
			mesh.removeFromParent();
			material.dispose();
			shape.dispose();
			quad.dispose();
		},
	};
};

export const createVapor = function (scene: T.Scene) {
	const tile = turbulence();
	const soot = layer(scene, tile, 'SCORCH', 42, 1);
	const fumes = layer(scene, tile, 'PLUME', 1050, 3);
	const fire = layer(scene, tile, 'FLARE', 400, 4);
	const rays = layer(scene, tile, 'RIBBON', 680, 5);
	const layers = [soot, fumes, fire, rays];
	return {
		scorch: soot.billboard, plume: fumes.billboard, glow: fire.billboard, streak: rays.streak,
		flush() { for (const l of layers) l.flush(); },
		dispose() { for (const l of layers) l.dispose(); tile.dispose(); },
	};
};
export type Vapor = ReturnType<typeof createVapor>;
