import {
	Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshPhongMaterial, RepeatWrapping,
} from 'three';

// Bake one seamless grime field for every vehicle. Keeping it in part space
// makes stains travel with pistons and armor, even through a chassis change.
const size = 256;
const grime = function () {
	let seed = 765241;
	const random = function () {
		seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
		return seed / 4294967296;
	};
	const layer = function (cols: number, rows: number) {
		const samples = Float32Array.from({ length: cols * rows }, random);
		const read = function (x: number, y: number) { return samples[x % cols + y % rows * cols] ?? 0; };
		return function (x: number, y: number) {
			const u = x * cols / size, v = y * rows / size, i = Math.floor(u), j = Math.floor(v);
			const s = u - i, t = v - j;
			const top = read(i, j) * (1 - s) + read(i + 1, j) * s;
			const bottom = read(i, j + 1) * (1 - s) + read(i + 1, j + 1) * s;
			return top * (1 - t) + bottom * t;
		};
	};
	const cloud = layer(7, 7), mottling = layer(21, 21), spots = layer(61, 61);
	const runoff = layer(79, 5), scuffs = layer(128, 23);
	const pixels = new Uint8Array(size * size * 4);
	for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
		const i = 4 * (y * size + x);
		const grain = random(), stains = mottling(x, y), pits = spots(x, y);
		pixels[i] = 255 * (.52 * cloud(x, y) + .28 * stains + .2 * pits);
		pixels[i + 1] = 255 * (.44 * runoff(x, y) + .36 * scuffs(x, y) + .2 * grain);
		pixels[i + 2] = 255 * (.4 * grain + .44 * pits + .16 * stains);
		pixels[i + 3] = 255 * grain;
	}
	return pixels;
};

let pixels: Uint8Array | undefined;

export const armorMaterial = function () {
	const texture = new DataTexture(pixels ??= grime(), size, size);
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.generateMipmaps = true;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.magFilter = LinearFilter;
	texture.needsUpdate = true;
	const field = { value: new Color(0) };
	const material = Object.assign(new MeshPhongMaterial({ vertexColors: true, specular: 0x999998, shininess: 30 }), { field });
	material.addEventListener('dispose', function () { texture.dispose(); });
	material.onBeforeCompile = function (shader) {
		shader.uniforms['grit'] = { value: texture };
		shader.uniforms['field'] = field;
		shader.vertexShader = `
			attribute vec4 panel;
			varying vec4 vPanel;
			varying vec2 vPlateUv;
		` + shader.vertexShader.replace('#include <begin_vertex>', `
			#include <begin_vertex>
			vPanel = panel;
			vec3 n = abs(normal);
			vec2 uv = n.x > max(n.y, n.z) ? position.zy : n.z > n.y ? position.xy : position.xz;
			vPlateUv = uv * 0.54 + position.xz * 0.021;
		`);
		shader.fragmentShader = `
			uniform sampler2D grit;
			uniform vec3 field;
			varying vec4 vPanel;
			varying vec2 vPlateUv;
		` + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
			#include <normal_fragment_maps>
			vec4 marks = texture2D(grit, vPlateUv);
			vec4 stains = texture2D(grit, vPlateUv.yx * vec2(.96, .58) + .35);
			float gritScale = max(length(dFdx(vPlateUv)), length(dFdy(vPlateUv)));
			float closeUp = 1. - smoothstep(.007, .043, gritScale);

			// Distance to the actual edge of this polygon, in local model units.
			// Negative width denotes a vulnerable, exposed bevel.
			vec2 border = abs(vPanel.zw) - abs(vPanel.xy);
			float edgeDist = min(border.x, border.y);
			float bevel = 1. - step(0., vPanel.z);
			float scuff = max(bevel * .7, 1. - smoothstep(.003, .045, edgeDist));
			float bare = smoothstep(.694, .777, marks.b + .195 * scuff + .07 * (stains.g-.5));
			float rust = smoothstep(.21, .38, marks.r + .25 * (marks.g-.5));
			float dust = smoothstep(.56, .86, stains.r + .36 * (marks.g-.5));
			float pits = (marks.a - .5) * closeUp;
			vec3 coat = diffuseColor.rgb * (.36 + .87 * marks.r + .36 * (marks.g-.5) + .47 * pits);
			coat = mix(vec3(.049,.024,.013), coat, .46 + .54 * rust);
			coat = mix(coat, vec3(.23,.183,.121), dust * .41);
			coat *= 1. + (stains.g - .5) * .46;
			coat = mix(coat, vec3(.27,.264,.236) * (.68 + marks.a), bare * (.54 + .45 * scuff));
			coat += vec3(.041,.04,.036) * scuff * (.36 + marks.g);

			// Recessed joints and fasteners on wide load-bearing panels.
			float panelSize = min(vPanel.z, vPanel.w);
			float detail = smoothstep(.145,.245,panelSize) * closeUp;
			float line = 1. - smoothstep(.002,.011,abs(edgeDist - .034));
			float socket = length(border - vec2(.077));
			float recess = 1. - smoothstep(.021,.034,socket);
			float head = 1. - smoothstep(.009,.019,socket);
			coat *= 1. - detail * .72 * max(line, recess);
			coat += vec3(.28,.27,.245) * head * detail;
			diffuseColor.rgb = max(coat, vec3(.002));
			specularStrength *= .12 + .24 * marks.r + .32 * scuff + .59 * bare;
			normal = normalize(normal + vec3(marks.ba - .5, stains.b - .5) * .16 * closeUp);
		`).replace('#include <opaque_fragment>', `
			float rim = pow(1. - max(dot(normalize(vViewPosition), normal), 0.), 3.);
			outgoingLight += rim * vec3(.085,.10,.115) * (.45 + marks.r + .35 * bevel);
			// A powered plate picks up cold light at grazing angles and recessed seams.
			// Keep the camouflage and silhouette visible through the effect.
			outgoingLight += field * (.045 + .83 * rim + .55 * detail * line);
			#include <opaque_fragment>
		`);
	};
	return material;
};
