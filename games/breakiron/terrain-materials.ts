import * as T from 'three';

// Periodic value noise. Pack several scales of weathering and a fine grain into one tile
// shared by the clouds, smoke, rock, concrete and steel.
export const gritTexture = function (random: () => number) {
	const side = 512;
	const data = new Uint8ClampedArray(side * side * 4);
	const noise = new Float32Array(side * side);
	const blend = function (a: number, b: number, f: number) { return a + (b - a) * f; };
	const cubic = function (n: number) { return n * n * (3 - 2 * n); };
	for (let scale = 128; scale >= 1; scale /= 2) {
		const size = side / scale;
		const values = Float32Array.from({ length: size * size }, function () { return random() - .5; });
		const amplitude = 215 * (scale / 128) ** .45;
		for (let y = 0; y < side; y++) {
			const a = Math.floor(y / scale) * size, b = (a + size) % values.length;
			const ty = cubic(y % scale / scale);
			for (let x = 0; x < side; x++) {
				const l = Math.floor(x / scale), r = (l + 1) % size;
				const tx = cubic(x % scale / scale);
				const lo = blend(values[a + l] ?? 0, values[a + r] ?? 0, tx);
				const hi = blend(values[b + l] ?? 0, values[b + r] ?? 0, tx);
				const i = y * side + x;
				const sample = (noise[i] ?? 0) + blend(lo, hi, ty) * amplitude;
				noise[i] = sample;
				if (scale === 16) data[i * 4 + 1] = sample + 128;
				if (scale === 1) {
					data[i * 4] = sample + 128;
					data[i * 4 + 2] = 128 + (sample + 128 - (data[i * 4 + 1] ?? 128)) * 3.7;
					data[i * 4 + 3] = random() * 255;
				}
			}
		}
	}
	const texture = new T.DataTexture(new Uint8Array(data.buffer), side, side);
	texture.wrapS = texture.wrapT = T.RepeatWrapping;
	texture.magFilter = T.LinearFilter;
	texture.minFilter = T.LinearMipmapLinearFilter;
	texture.generateMipmaps = true;
	texture.needsUpdate = true;
	return texture;
};

export const weathered = function (noise: T.Texture, kind: 'ground' | 'steel' | 'rock', map: T.Texture | null = null) {
	const material = new T.MeshPhongMaterial({
		map, vertexColors: !map, specular: kind === 'steel' ? 0x262525 : 0x101010, shininess: 12,
	});
	// Terrain is static. Project world units instead of repeating the same UVs on every part.
	material.onBeforeCompile = function (program) {
		program.uniforms['gritMap'] = { value: noise };
		program.uniforms['surface'] = { value: kind === 'ground' ? 0 : kind === 'steel' ? 1 : 2 };
		program.vertexShader = 'varying vec3 site;\n' + program.vertexShader.replace('#include <begin_vertex>', `
			#include <begin_vertex>
			vec3 n = abs(normal);
			vec2 projected = n.y > max(n.x,n.z) ? position.xz : vec2(n.x > n.z ? position.z : position.x,position.y);
			site = vec3(projected,position.y);
		`);
		program.fragmentShader = `
			varying vec3 site;
			uniform sampler2D gritMap;
			uniform int surface;
		` + program.fragmentShader.replace('#include <color_fragment>', `
			#include <color_fragment>
			vec4 mottling = texture2D(gritMap,site.xy * .027);
			vec4 grit = texture2D(gritMap,site.xy * .092);
			vec4 fleck = texture2D(gritMap,site.xy * .45);
			float relief = grit.b + fleck.b * .32;
			float dirt = .53 + .49 * mottling.r + .34 * grit.b + .27 * fleck.a;
			if (surface == 0) {
				vec4 soil = texture2D(gritMap,site.xy * .011);
				float seams = smoothstep(.91,.99,1.-abs(soil.r-.5)*4.);
				dirt *= .38 + soil.g*.54 + grit.r*.45 - seams*.24;
				relief += seams*.32;
			} else {
				dirt *= mix(.47,1.,smoothstep(-.5,2.+grit.r*2.,site.z));
				if (surface == 1) {
					vec4 streak = texture2D(gritMap,site.xy*vec2(.23,.021));
					float rust = smoothstep(.56,.89,streak.b*.83 + fleck.b*.29);
					diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.13,.059,.026),rust*.62);
					dirt *= .5 + .85*streak.r;
					vec2 seam = abs(fract(site.xy*vec2(.45,.33))-.5);
					float weld = smoothstep(.48,.5,max(seam.x,seam.y));
					float bolt = 1.-smoothstep(.01,.023,length(seam-.458));
					float scorch = smoothstep(.74,.93,grit.r*.68 + mottling.b*.24 + fleck.b*.17);
					dirt *= 1.-weld*.52 - scorch*.37 + bolt*.7;
					relief += (bolt-weld)*.27 - scorch*.74;
				} else {
					vec4 strata = texture2D(gritMap,site.xy*vec2(.039,.27) + .05*mottling.r);
					float cracks = smoothstep(.88,.99,1.-abs(grit.r-.44)*3.);
					dirt *= .35+strata.r*.68+grit.b*.64-cracks*.37;
					relief += strata.b*.7 - cracks*.65;
				}
			}
			diffuseColor.rgb *= max(.09,dirt);
		`).replace('#include <normal_fragment_maps>', `
			#include <normal_fragment_maps>
			// Tangent-free fine relief fades with distance to suppress shimmering.
			vec3 gradient = dFdx(relief)*normalize(dFdx(vViewPosition)) + dFdy(relief)*normalize(dFdy(vViewPosition));
			normal = normalize(normal + gradient * (surface == 2 ? .96 : .65) * (1.-smoothstep(9.,79.,vViewPosition.z)));
		`);
	};
	return material;
};

export const atmosphere = function (noise: T.Texture, zenith: number, horizon: number, sun: number) {
	const time = { value: 0 };
	const material = new T.ShaderMaterial({
		side: T.BackSide, depthWrite: false,
		uniforms: {
			zenith: { value: new T.Color(zenith) }, horizon: { value: new T.Color(horizon) },
			sun: { value: new T.Color(sun) }, time, gritMap: { value: noise },
		},
		vertexShader: `
			varying vec3 ray;
			void main() {
				ray = position;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
			}`,
		fragmentShader: `
			varying vec3 ray;
			uniform vec3 zenith, horizon, sun;
			uniform float time;
			uniform sampler2D gritMap;
			void main() {
				vec3 v = normalize(ray);
				float altitude = max(v.y,0.);
				vec2 uv = v.xz / (altitude + .12) * vec2(.082,.13);
				uv.x += time*.0027;
				vec3 sky = mix(horizon,zenith,1.-exp(-altitude*4.));
				vec3 light = normalize(vec3(-.7,.32,-1.));
				float d = length(v-light);
				float a = texture2D(gritMap,uv).r;
				float b = texture2D(gritMap,uv*2.36 + vec2(time*.002,.12)).r;
				float c = texture2D(gritMap,uv*4.17 + vec2(.12,time*.0009)).r;
				float vapor = a*.55+b*.31+c*.14;
				float cover = smoothstep(.25,.66,vapor) * smoothstep(.02,.21,altitude);
				vec3 cloud = mix(horizon*.97,zenith*.69,smoothstep(.19,.8,vapor));
				sky = mix(sky,cloud,cover);
				sky += sun * (.48*exp(-5.*d) + 1.8*exp(-26.*d) + 4.*(1.-smoothstep(.022,.031,d))) * (1.-cover*.91);
				gl_FragColor = vec4(sky,1.);
				#include <colorspace_fragment>
			}`,
	});
	const dome = new T.Mesh(new T.SphereGeometry(680, 28, 14), material);
	// Draw after opaque geometry so only visible sky pays for the clouds.
	dome.renderOrder = 10;
	return { dome, time };
};

// Billboards share one draw call for all stacks and the dust scooting across the ground.
export const exhaust = function (noise: T.Texture, stacks: readonly [number, number, number][], tint: number) {
	const base = new T.PlaneGeometry(1, 1);
	const geo = new T.InstancedBufferGeometry();
	geo.setIndex(base.index);
	geo.setAttribute('position', base.getAttribute('position'));
	geo.setAttribute('uv', base.getAttribute('uv'));
	const plumes: number[] = [];
	for (const [x, y, z] of stacks) {
		for (let i = 0; i < 6; i++) plumes.push(x, y, z, i / 6 + z * .173);
	}
	for (let i = 0; i < 14; i++) plumes.push(Math.sin(i * 7) * 83, 0, Math.cos(i * 3) * 96, i * .37);
	geo.instanceCount = plumes.length / 4;
	geo.setAttribute('plume', new T.InstancedBufferAttribute(new Float32Array(plumes), 4));
	const time = { value: 0 };
	const material = new T.ShaderMaterial({
		transparent: true, depthWrite: false,
		uniforms: { time, gritMap: { value: noise }, tint: { value: new T.Color(tint) } },
		vertexShader: `
			attribute vec4 plume;
			uniform float time;
			varying vec4 mist;
			void main() {
				bool dust = plume.y == 0.;
				float t = fract(time*.054 + plume.w);
				float scale = dust ? 25.+t*26. : 10.+t*47.;
				vec3 origin = plume.xyz;
				origin.x += dust ? 55.*t-27. : 68.*t*t + sin(plume.w*24.)*3.;
				origin.y += dust ? 2. : 40.*t;
				vec4 pos = modelViewMatrix * vec4(origin,1.);
				pos.xy += position.xy * vec2(scale,dust ? scale*.12 : scale*.89);
				float alpha = dust ? .22*smoothstep(10.,32.,-pos.z) : .54;
				mist = vec4(uv, alpha*smoothstep(0.,.1,t)*(1.-smoothstep(.4,1.,t)), dust ? 1. : 0.);
				gl_Position = projectionMatrix * pos;
			}`,
		fragmentShader: `
			uniform float time;
			uniform vec3 tint;
			uniform sampler2D gritMap;
			varying vec4 mist;
			void main() {
				float n = texture2D(gritMap,mist.xy*.79+time*vec2(-.018,.011)).r;
				float falloff = 1.-smoothstep(.07,.5,length(mist.xy-.5));
				vec3 col = mix(tint*.21,tint*1.4,mist.w);
				gl_FragColor = vec4(col,mist.z*falloff*smoothstep(.12,.73,n));
				#include <colorspace_fragment>
			}`,
	});
	const mesh = new T.Mesh(geo, material);
	mesh.frustumCulled = false;
	return { mesh, time };
};
