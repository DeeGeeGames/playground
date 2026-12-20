import {
	AdditiveBlending, Color, DataTexture, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry,
	LinearFilter, Mesh, NormalBlending, PlaneGeometry, RedFormat, RepeatWrapping, ShaderMaterial, Vector3,
} from 'three';

// Tileable density field. Rotating, expanding parcels sample it at different
// scales and offsets so gun smoke keeps rolling as it loses its heat.
const turbulence = function () {
	const size = 128;
	const pixels = new Uint8Array(size * size);
	let seed = 713;
	const lattice = Float32Array.from(pixels, function () {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	});
	const smooth = function (x: number) { return x * x * (3 - 2 * x); };
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			let v = 0;
			for (let n = 4; n <= 128; n *= 2) {
				const u = n * x / size, w = n * y / size;
				const i = Math.floor(u), j = Math.floor(w);
				const dx = smooth(u - i), dy = smooth(w - j);
				const cell = function (a: number, b: number) { return lattice[a % n + (b % n) * size] ?? 0; };
				v += ((cell(i, j) * (1-dx) + cell(i+1, j) * dx) * (1-dy) +
					(cell(i, j+1) * (1-dx) + cell(i+1, j+1) * dx) * dy) * Math.pow(4/n, .76);
			}
			pixels[x + y * size] = Math.min(255, v * 111);
		}
	}
	const texture = new DataTexture(pixels, size, size, RedFormat);
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.magFilter = texture.minFilter = LinearFilter;
	texture.needsUpdate = true;
	return texture;
};

const vertex = `
	attribute vec4 source, endPoint, dye, params;
	varying vec2 p;
	varying vec4 colorant, settings;
	void main() {
		p = uv * 2. - 1.;
		colorant = dye;
		settings = params;
		vec3 a = (viewMatrix * vec4(source.xyz, 1.)).xyz;
		vec3 b = (viewMatrix * vec4(endPoint.xyz, 1.)).xyz;
		vec3 center;
		if (params.x < .5) {
			float s = sin(params.y), c = cos(params.y);
			center = a;
			center.xy += mat2(c, s, -s, c) * (p * vec2(source.w, endPoint.w));
		} else {
			vec2 axis = b.xy - a.xy;
			vec2 dir = axis / max(.0001, length(axis));
			center = mix(a,b,uv.x);
			center.xy += vec2(-dir.y,dir.x) * p.y * mix(source.w, endPoint.w, uv.x);
		}
		gl_Position = projectionMatrix * vec4(center, 1.);
	}`;

const fragment = `
	uniform sampler2D cloud;
	varying vec2 p;
	varying vec4 colorant, settings;
	void main() {
		vec3 c = colorant.rgb;
		float strength;
		#ifdef SMOKE
			vec2 st = p * .32 + settings.z;
			float a = texture2D(cloud,st + vec2(0.,settings.w*.15)).r;
			float b = texture2D(cloud,st*1.6 - vec2(settings.w*.23,0.)).r;
			float f = .6*a + .4*b;
			float density = 1.-length(p) + (f-.54)*1.35;
			strength = smoothstep(.06,.69,density) * (.3 + f) * (1.-smoothstep(.67,1.,length(p)));
			c *= .48 + 1.3*smoothstep(.31,.67,f);
		#else
			if (settings.x < .5) {
				float r = dot(p,p);
				strength = (exp(-r*5.)*.36 + exp(-r*30.)*.75) * (1.-smoothstep(.5,1.,r));
				c = mix(c, vec3(1.),exp(-r*65.)*.65);
			} else {
				float t = p.x*.5+.5;
				float v = abs(p.y);
				float n = texture2D(cloud,vec2(t - settings.z, p.y*.23 + settings.w)).r;
				float edge = smoothstep(0.,.12,t) * (1.-smoothstep(.74,1.,t));
				float core = exp(-v*v*55.);
				strength = edge * (core + .48*exp(-v*v*4.3)) * mix(.52+n,1.,core);
				c = mix(c,vec3(1.),core*.86);
			}
		#endif
		gl_FragColor = vec4(c,min(1.,colorant.a * strength));
		#include <colorspace_fragment>
	}`;

// Two instanced draws, one for translucent soot and one for emitted light.
// Positions, widths, color and age are evaluated from the simulation clock.
const batch = function (mist: boolean, cloud: DataTexture) {
	const limit = mist ? 480 : 1320;
	const geometry = new InstancedBufferGeometry();
	const quad = new PlaneGeometry();
	geometry.setIndex(quad.index);
	for (const k of ['position','uv']) geometry.setAttribute(k, quad.getAttribute(k));
	const attribute = function (name: string) {
		const data = new InstancedBufferAttribute(new Float32Array(limit * 4), 4);
		geometry.setAttribute(name, data.setUsage(DynamicDrawUsage));
		return data;
	};
	const source = attribute('source'), end = attribute('endPoint'), dye = attribute('dye'), params = attribute('params');
	const material = new ShaderMaterial({
		uniforms: { cloud: { value: cloud } },
		defines: mist ? { SMOKE: 1 } : {},
		vertexShader: vertex, fragmentShader: fragment,
		blending: mist ? NormalBlending : AdditiveBlending,
		transparent: true, depthWrite: false,
	});
	const mesh = new Mesh(geometry, material);
	mesh.frustumCulled = false;
	mesh.renderOrder = mist ? 4 : 5;
	let count = 0;
	return {
		mesh,
		add(a: Vector3, b: Vector3, width: number, height: number, color: Color, opacity: number, angle: number, seed: number, age: number) {
			if (opacity <= .001 || count >= limit) return;
			source.setXYZW(count,a.x,a.y,a.z,width);
			end.setXYZW(count,b.x,b.y,b.z,height);
			dye.setXYZW(count,color.r,color.g,color.b,opacity);
			params.setXYZW(count,a === b ? 0 : 1,angle,seed,age);
			count++;
		},
		flush() {
			geometry.instanceCount = count;
			mesh.visible = count > 0;
			if (count) for (const data of [source,end,dye,params]) {
				data.clearUpdateRanges();
				data.addUpdateRange(0, count * 4);
				data.needsUpdate = true;
			}
			count = 0;
		},
		dispose() { geometry.dispose(); material.dispose(); },
	};
};

export const createParticles = function () {
	const texture = turbulence();
	const smoke = batch(true, texture);
	const light = batch(false, texture);
	return {
		meshes: [smoke.mesh, light.mesh],
		mist(center: Vector3, size: number, tint: Color, opacity: number, seed: number, age: number) {
			smoke.add(center, center, size, size, tint, opacity, seed + age * Math.sin(seed * 37), seed * .77, age);
		},
		glow(center: Vector3, radius: number, tint: Color, opacity: number, aspect = 1, angle = 0) {
			light.add(center, center, radius, radius * aspect, tint, opacity, angle, 0, 0);
		},
		streak(a: Vector3, b: Vector3, w1: number, w2: number, tint: Color, opacity: number, t = 0) {
			light.add(a,b,w1,w2,tint,opacity,0,t,0);
		},
		flush() { smoke.flush(); light.flush(); },
		dispose() { smoke.dispose(); light.dispose(); texture.dispose(); },
	};
};
export type Particles = ReturnType<typeof createParticles>;
