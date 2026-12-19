import {
	BufferGeometry, Color, DataTexture, DirectionalLight, Float32BufferAttribute, FogExp2, HemisphereLight,
	LinearFilter, LinearMipmapLinearFilter, LineSegments, Mesh, PlaneGeometry, RedFormat, RepeatWrapping,
	ShaderMaterial, Vector3, type Scene,
} from 'three';
import { buildTemples } from './temples';

const worlds = [
	{ zenith: 0x1d539f, middle: 0x36b2e7, horizon: 0xffd6bb, sun: 0xff9046, halo: 0xffe897,
		cloud: 0x699bc4, light: 0xfff8e9, water: 0x107f94, foam: 0x7de9e6, shadow: 0x24415b, moon: 0.115 },
	{ zenith: 0x080d2c, middle: 0x2b4876, horizon: 0x75a7ca, sun: 0x75caff, halo: 0xb7fcff,
		cloud: 0x152140, light: 0xaccce6, water: 0x102847, foam: 0x44aad6, shadow: 0x101935, moon: 0.09 },
	{ zenith: 0x4d2672, middle: 0xdf5266, horizon: 0xffba61, sun: 0xff7046, halo: 0xffd977,
		cloud: 0x883366, light: 0xffcc9c, water: 0x472458, foam: 0xfb8190, shadow: 0x35153b, moon: 0.154 },
	{ zenith: 0x050622, middle: 0x201e68, horizon: 0x448ac0, sun: 0x44aaff, halo: 0xb6ffff,
		cloud: 0x231958, light: 0x8da7ff, water: 0x0f1641, foam: 0x6c94ff, shadow: 0x110f32, moon: 0.127 },
	{ zenith: 0x090618, middle: 0x640c2b, horizon: 0xff5940, sun: 0xff2211, halo: 0xffae42,
		cloud: 0x340d27, light: 0xff7750, water: 0x2c0e22, foam: 0xff7454, shadow: 0x150d20, moon: 0.184 },
];

// Tiled noise shared by the cloud banks, solar corona and water. Mip filtering
// keeps the reflected sky and the distant surface from sparkling as you fly.
const noiseMap = function (random: () => number) {
	const tex = new DataTexture(Uint8Array.from({ length: 256 * 256 }, () => random() * 256), 256, 256, RedFormat);
	tex.wrapS = tex.wrapT = RepeatWrapping;
	tex.generateMipmaps = true;
	tex.minFilter = LinearMipmapLinearFilter;
	tex.magFilter = LinearFilter;
	tex.needsUpdate = true;
	return tex;
};

const shared = /* glsl */`
	uniform sampler2D noiseMap;
	uniform float time, stage;
	uniform vec3 sun, halo, horizon, sunDir;
	varying vec3 ray;
	float noiseAt(vec2 p) { return texture2D(noiseMap, p / 256.).r; }
	float stroke(float x, float radius) {
		float pixel = max(0.0001, fwidth(x));
		return 1. - smoothstep(radius - pixel * .5, radius + pixel * .5, abs(x));
	}
`;

const sky = /* glsl */`
	${shared}
	uniform vec3 zenith, middle, cloud, light;
	uniform float size;

	float clouds(vec2 p) {
		float f = noiseAt(p) * .47 + noiseAt(p * 2.25) * .28 + noiseAt(p * 5.25) * .15;
		return f + noiseAt(p * 12.1) * .07 + noiseAt(p * 25.6) * .03;
	}

	void main() {
		vec3 d = normalize(ray);
		if (d.y < 0.) {
			d.y = -d.y;
			d.xz += .015 * (noiseAt(d.xz / (.04 + d.y) * 23. + time) - .5);
		}
		float y = d.y;
		vec3 radiance = mix(horizon, middle, smoothstep(.02, .40, y));
		radiance = mix(radiance, zenith, smoothstep(.27, .86, y));
		vec2 stars = d.xz / (.15 + y) * 50.;
		float point = texture2D(noiseMap, (floor(stars) + .5) / 256.).r;
		float star = length(fract(stars) - .5);
		float sparkle = smoothstep(.974, 1., point) * (1. - smoothstep(.0, .125, star));
		if (stage == 3.) {
			float trail = noiseAt(stars * .007 + .044 * time) * .7 + noiseAt(stars * .023) * .3;
			radiance += vec3(.023, .25, .6) * pow(trail, 4.) * smoothstep(.09, .6, y);
			radiance += .92 * sparkle * smoothstep(.12, .32, y);
			vec2 drift = 17. * d.xz / (.5 + y) + vec2(.029 * time, .0);
			float marker = texture2D(noiseMap, (floor(drift) + .5) / 256.).r;
			vec2 crosshair = abs(fract(drift) - .5);
			float starburst = pow(max(.0, 1. - length(crosshair) * 4.7), 3.);
			starburst += .22 * (1. - smoothstep(.0, .28, length(crosshair))) * (1. - smoothstep(.0, .027, min(crosshair.x, crosshair.y)));
			radiance += halo * starburst * smoothstep(.81, .995, marker) * smoothstep(.14, .31, y);
		}
		radiance += sparkle * (.5 + .4 * sin(time + point * 170.)) * smoothstep(.25, .7, y);

		// A dark disk cuts through the corona. Ragged jets hit two precise
		// thin halos, echoing the temple's solar motifs.
		vec3 v = d - sunDir;
		float r = length(v) / size;
		float angle = atan(v.y, v.x);
		vec2 rim = vec2(sin(angle), cos(angle));
		float jets = noiseAt(rim * 13. + time * .34) * .7 + noiseAt(rim * 94. - time * .49) * .3;
		float glow = exp(-max(0., r - 1.) * 1.15);
		radiance += sun * (glow * (.48 + jets * .48) + .085 / (.6 + r));
		radiance += halo * exp(-abs(r - 1.) * (28. - 25. * jets)) * 2.2;
		radiance += halo * (stroke(r - 1.34, .005) * .66 + stroke(r - 1.4, .003) * .25);
		vec3 dark = mix(zenith * .065, middle * .086, .55 - v.y / size * .45);
		dark += sun * .27 * smoothstep(.88, 1., r);
		radiance = mix(dark, radiance, smoothstep(.941, .964, r));
		radiance += halo * 2.8 * stroke(r - .98, .024);

		// Five chains bind the eclipse. Each defeated guardian releases one.
		float spoke = (angle + .73) * .795775;
		float delta = (fract(spoke) - .5) * 1.25664;
		vec2 uv = length(v.xy) * vec2(cos(delta), sin(delta));
		float along = mod(uv.x, .046) - .023;
		float link = abs(length(vec2(along * .49, uv.y)) - .0072);
		float chain = max(stroke(link, .0016), stroke(uv.y, .0019) * smoothstep(.006, .01, abs(along)));
		chain *= step(stage, mod(floor(spoke) + 1., 5.)) * smoothstep(.99, 1.04, r);
		chain *= 1. - smoothstep(.4, .85, length(v));
		radiance = mix(radiance, sun * .45 + halo * 1.22, chain);

		vec2 p = d.xz / (.13 + y) * 2.6 + vec2(time * .036, .0);
		float f = clouds(p);
		float density = .457 + .15 * y + (stage == 1. ? -.117 : stage == 3. ? .081 : .0);
		float coverage = smoothstep(density, density + .045, f);
		vec3 cloudsRGB = mix(light, mix(light, cloud, .6), smoothstep(density + .03, density + .045, f));
		cloudsRGB = mix(cloudsRGB, cloud, smoothstep(density + .115, density + .13, f));
		cloudsRGB += glow * sun * .58;
		coverage *= smoothstep(.025, .22, y) * (.013 + .95 * smoothstep(.97, 2.4, r));
		radiance = mix(radiance, cloudsRGB, coverage);
		radiance += sun * .28 * smoothstep(.68, .91, jets) * smoothstep(1., 1.6, r) * glow;
		gl_FragColor = vec4(radiance, 1.);
		#include <colorspace_fragment>
	}
`;

const water = /* glsl */`
	${shared}
	uniform vec3 water, foam;
	void main() {
		vec2 p = ray.xz;
		vec3 view = normalize(ray - cameraPosition);
		float distanceToEye = length(ray - cameraPosition);
		float detail = 1. - smoothstep(24., 105., distanceToEye);
		float r = length(p);
		float angle = atan(p.x, p.y + .00001);
		float n = noiseAt(p * vec2(.82, 2.7) + vec2(.0, time * 1.18));
		float chop = noiseAt(p * vec2(2.4, 8.2) - vec2(time * .2, time * 2.28));
		float ripple = .53 * n + .47 * chop;
		float crest = smoothstep(.70, .75, ripple) * detail;
		float shine = max(0., dot(view.xz / max(length(view.xz), .001), normalize(sunDir.xz)));
		float glint = pow(shine, 64.) * (1. - smoothstep(.0, .69, -view.y));
		vec3 surface = mix(water, foam, .041 * n + .034 * chop + .15 * crest);
		surface += halo * glint * (.04 + .78 * smoothstep(.53, .64, ripple) + crest);
		surface += foam * .65 * smoothstep(.81, .86, ripple) * detail;

		// Submerged concentric courses of masonry and a gold sunburst. Fade
		// fine engraving at grazing angles so the fight stays readable.
		float radius = r + (ripple - .5) * .12;
		float tile = mod(radius + 2., 4.) - 2.;
		float block = angle * 48. / 6.2831853 + .5 * floor(radius / 4.);
		float seam = max(stroke(tile, .023), stroke((fract(block) - .5) * .13 * r, .023));
		surface *= 1. - .27 * seam * detail;
		float spoke = abs(fract(angle * 24. / 6.2831853 + .5) - .5);
		float bands = mod(radius + 10., 20.) - 10.;
		float gold = max(stroke(abs(bands) - .32, .065), stroke(bands, .045));
		gold = max(gold, stroke(abs(bands) + spoke * 7. - 3.7, .06));
		gold = max(gold, stroke(abs(bands) + spoke * 7. - 3.4, .04));
		gold = max(gold, stroke(abs(bands) + spoke * 5. - 1.5, .4));
		gold *= smoothstep(3., 9., r) * detail * (1. - smoothstep(.06, .7, fwidth(radius)));
		surface = mix(surface, vec3(.94,.62,.18), gold * .43);
		float edge = max(stroke(r - 74., .53), stroke(r - 72.6, .14));
		surface += halo * (.87 * edge + .65 * exp(-abs(r - 74.) * 1.45));
		float opacity = .48 + .33 * smoothstep(.0, .56, -view.y) + .17 * ripple;
		opacity *= 1. - smoothstep(91., 239., r);
		surface = mix(surface, horizon, .72 * smoothstep(74., 250., r));
		gl_FragColor = vec4(surface, max(edge, opacity));
		#include <colorspace_fragment>
	}
`;

const rain = function (random: () => number, time: { value: number }) {
	const positions: number[] = [];
	for (let i = 0; i < 1850; i++) {
		const x = random() * 64;
		const y = random() * 64;
		const z = random() * 64;
		positions.push(x, y, z, x, y, z);
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
	const drops = new LineSegments(geometry, new ShaderMaterial({
		uniforms: { time }, transparent: true, depthWrite: false,
		vertexShader: `
			uniform float time;
			varying float alpha;
			void main() {
				vec3 fall = vec3(.18, -1., .0);
				vec3 offset = mod(position + fall * time * 31. - cameraPosition, 64.) - 32.;
				float tail = mod(float(gl_VertexID), 2.);
				vec3 world = cameraPosition + offset - fall * tail;
				float fade = smoothstep(5., 15., length(offset)) * (1. - smoothstep(19., 32., length(offset)));
				alpha = .32 * (1. - tail) * fade * smoothstep(.0, .9, world.y);
				gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
			}
		`,
		fragmentShader: `
			varying float alpha;
			void main() {
				gl_FragColor = vec4(.76, .95, 1., alpha);
			}
		`,
	}));
	drops.frustumCulled = false;
	return drops;
};

export const createArena = function (scene: Scene, index: number) {
	const theme = worlds[index];
	if (!theme) throw new RangeError('Unknown arena');
	let seed = 8465 + index * 378;
	const random = function () {
		seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
		return seed / 4294967296;
	};
	const texture = noiseMap(random);
	const sunDir = new Vector3(.34, index === 4 ? .232 : .25, -1).normalize();
	const uniforms = {
		time: { value: 0 }, stage: { value: index }, noiseMap: { value: texture }, sunDir: { value: sunDir },
		zenith: { value: new Color(theme.zenith) }, middle: { value: new Color(theme.middle) },
		horizon: { value: new Color(theme.horizon) }, sun: { value: new Color(theme.sun) },
		halo: { value: new Color(theme.halo) }, cloud: { value: new Color(theme.cloud) },
		light: { value: new Color(theme.light) }, size: { value: theme.moon },
		water: { value: new Color(theme.water) }, foam: { value: new Color(theme.foam) },
	};
	const skybox = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
		uniforms, depthWrite: false, fragmentShader: sky,
		vertexShader: /* glsl */`
			varying vec3 ray;
			void main() {
				vec2 slope = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
				ray = vec3(position.xy / slope, -1.) * mat3(viewMatrix);
				gl_Position = vec4(position.xy, 1., 1.);
			}
		`,
	}));
	skybox.material.addEventListener('dispose', () => texture.dispose());
	skybox.frustumCulled = false;
	skybox.renderOrder = 20;

	const lake = new Mesh(new PlaneGeometry(1100, 1100).rotateX(-Math.PI / 2), new ShaderMaterial({
		uniforms, transparent: true, fragmentShader: water,
		vertexShader: /* glsl */`
			varying vec3 ray;
			void main() {
				ray = position;
				gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
			}
		`,
	}));
	lake.renderOrder = -100;
	const mainLight = new DirectionalLight(theme.light, 2.45);
	mainLight.position.set(-.65, 1., .6);
	const rim = new DirectionalLight(theme.halo, 3.2);
	rim.position.copy(sunDir);
	scene.fog = new FogExp2(theme.horizon, .0043);
	scene.background = new Color(theme.horizon);
	scene.add(skybox, lake, mainLight, rim, new HemisphereLight(0xd3e6ff, theme.foam, 1.65));
	const animate = buildTemples(scene, index, random, theme);
	if (index === 1) scene.add(rain(random, uniforms.time));
	return function (time: number) {
		uniforms.time.value = time;
		animate(time);
	};
};
