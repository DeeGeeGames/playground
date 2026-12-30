import * as T from 'three';
import { ground, obstacles } from './terrain';

const steel = 0x526066, iron = 0x293339, cement = 0x868680, enamel = 0xc6c6b6;
const rust = 0xa74621, paint = 0xe48b2c, glass = 0x17292e;

// Static compounds are assembled once, then sent as a single indexed draw.
// World coordinates let panel seams and weathering span adjacent parts.
export const installations = function (noise: T.Texture, random: () => number) {
	const positions: number[] = [], colours: number[] = [], indices: number[] = [];
	const cube = new T.BoxGeometry(), drum = new T.CylinderGeometry(1, 1, 1, 16);
	const stone = new T.DodecahedronGeometry(1, 0);
	const point = new T.Vector3(), tilt = new T.Euler(), tint = new T.Color();
	const part = function (shape: T.BufferGeometry, colour: number, x: number, y: number, z: number,
		w: number, h: number, d: number, pitch = 0, yaw = 0, bank = 0) {
		const attr = shape.getAttribute('position');
		const first = positions.length / 3;
		tilt.set(pitch, yaw, bank);
		tint.setHex(colour);
		for (let i = 0; i < attr.count; i++) {
			point.set(attr.getX(i) * w, attr.getY(i) * h, attr.getZ(i) * d).applyEuler(tilt);
			positions.push(point.x + x, point.y + y, point.z + z);
			colours.push(tint.r, tint.g, tint.b);
		}
		if (shape.index) {
			for (const i of shape.index.array) indices.push(first + i);
		} else for (let i = 0; i < attr.count; i++) indices.push(first + i);
	};

	for (const { site, x, z, r, h } of obstacles) {
		const y = ground(x, z), top = y + h;
		if (site === 'bluff') {
			part(stone, 0x615f5a, x, y, z, r, h * 1.09, r, .14, x, .18);
			for (let i = 0; i < 17; i++) {
				const a = i * 2.4, offset = r * (.49 + random() * .44);
				const size = (r - offset) * .94 + 2;
				part(stone, random() > .55 ? 0x777467 : 0x555859, x + offset * Math.sin(a), y, z + offset * Math.cos(a),
					size * 1.14, size * (.74 + random()), size, .32, a, .21);
			}
			continue;
		}

		const box = function (colour: number, dx: number, dy: number, dz: number,
			w: number, height: number, depth: number, yaw = 0) {
			part(cube, colour, x + dx, y + dy, z + dz, w, height, depth, 0, yaw);
		};
		const cylinder = function (colour: number, dy: number, radius: number, height: number) {
			part(drum, colour, x, y + dy, z, radius, height, radius);
		};

		cylinder(cement, -1.4, r, 5.8);
		cylinder(iron, 1.55, r * .98, .4);
		if (site === 'reservoir') {
			cylinder(enamel, h * .5, r * .91, h - 1);
			for (let i = 3; i < h - 1; i += 3) cylinder(steel, i, r * .919, .18);
			cylinder(rust, h * .7, r * .925, h * .23);
			cylinder(paint, h * .86, r * .93, .54);
			cylinder(steel, h - .4, r * .96, .68);
			cylinder(cement, h, r * .91, .4);
			cylinder(iron, h + .35, r * .25, .56);
			for (let i = 0; i < 16; i++) {
				const a = i * Math.PI / 8;
				box(iron, r * .91 * Math.sin(a), h + .63, r * .91 * Math.cos(a), .14, 1.25, .14);
				box(paint, r * .89 * Math.sin(a), h + 1.25, r * .89 * Math.cos(a), r * .37, .12, .12, a);
			}
			for (const side of [-1, 1]) {
				box(iron, side * r * .925, h / 2, 0, 1, h, 1.9);
				box(rust, side * r * .96, h / 2, 0, .73, h, 1.4);
			}
			continue;
		}
		if (site === 'stack') {
			cylinder(steel, h * .48, r * .78, h * .9);
			for (let i = 0; i < 8; i++) {
				const a = i * Math.PI / 4;
				box(iron, r * .77 * Math.sin(a), h * .46, r * .77 * Math.cos(a), 1.3, h * .91, 2, a);
			}
			for (let j = 0; j < 4; j++) {
				const dy = (j + 1) * h * .24;
				cylinder(j === 3 ? paint : cement, dy, r * .9, .68);
				cylinder(iron, dy - .66, r * .92, .65);
			}
			cylinder(iron, h - .43, r * .76, .86);
			cylinder(steel, h, r * .56, .7);
			cylinder(iron, h + .35, r * .51, .25);
			continue;
		}

		const w = r * .79, d = r * .66;
		box(steel, 0, h * .5, 0, w * 2, h, d * 2);
		box(iron, 0, h - .51, 0, w * 2.15, 1, d * 2.15);
		box(cement, 0, h, 0, w * 2.04, .37, d * 2.04);
		for (const side of [-1, 1]) {
			box(enamel, 0, h * .74, side * d, w * 2, h * .25, .48);
			box(glass, 0, h * .76, side * (d + .25), w * 1.95, h * .1, .3);
			for (let j = -2; j <= 2; j++) {
				box(iron, w * j * .48, h / 2, side * (d + .51), .48, h, .6);
				box(paint, w * j * .48, h * .63, side * (d + .84), .52, .65, .11);
			}
			box(iron, side * w, h * .28, 0, .52, h * .59, d * 1.36);
			box(rust, side * (w + .3), h * .28, 0, .35, h * .54, d * 1.25);
			for (let j = 2; j < h * .53; j += .7) box(iron, side * (w + .51), j, 0, .1, .13, d * 1.25);
			box(paint, side * w, h * .77, 0, .54, h * .12, 2 * d);
		}
		if (site === 'relay') {
			cylinder(iron, h + 1.2, 3.8, 2.5);
			for (let i = 0; i < 3; i++) {
				box(i === 1 ? rust : enamel, 0, h + 4.7 + i * 5, 0, 1.12 - i * .23, 5, 1.12 - i * .23);
				box(iron, 0, h + 7 + i * 5, 0, 8 - i * 2, .45, .56);
			}
			for (const side of [-1, 1]) box(enamel, 4 * side, h + 7, 0, .95, 3.8, .75);
			box(paint, 0, h + 17.6, 0, .9, .8, .9);
		} else {
			for (let j = -1; j <= 1; j++) {
				box(steel, w * j * .5, h + .7, d * .45, 4.71, 1.54, 3.5);
				for (let i = -2; i <= 2; i++) box(iron, w * j * .5, h + 1.5, d * .45 + i * .55, 4, .24, .37);
			}
			part(cube, rust, x, top + .25, z - d * .41, w * 1.73, .11, 2);
		}
	}

	const geometry = new T.BufferGeometry();
	geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
	geometry.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
	geometry.setIndex(indices);
	geometry.computeVertexNormals();
	const material = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
	material.onBeforeCompile = function (shader) {
		shader.uniforms['noiseMap'] = { value: noise };
		shader.vertexShader = 'varying vec3 world;\n' + shader.vertexShader.replace('#include <begin_vertex>',
			'#include <begin_vertex>\nworld = position;');
		shader.fragmentShader = 'uniform sampler2D noiseMap; varying vec3 world;\n' + shader.fragmentShader
			.replace('#include <color_fragment>', `
				#include <color_fragment>
				vec3 face = abs(normalize(cross(dFdx(world),dFdy(world))));
				vec2 uv = face.y > .7 ? world.xz : vec2(face.x > .7 ? world.z : world.x, world.y);
				vec3 patina = texture2D(noiseMap, uv*vec2(.072,.019)).rgb;
				vec3 grit = texture2D(noiseMap, uv*.213).rgb;
				vec3 strata = texture2D(noiseMap, uv*vec2(.022,.13) + .041*patina.r).rgb;
				float seam = min(fract(uv.x*.36), fract(uv.y*.36));
				float runoff = smoothstep(.74,.95,patina.r + grit.g*.22);
				float plate = .36 + .79*patina.r + .41*grit.g - (1.-smoothstep(.0,.016,seam))*.26;
				float rock = .19 + strata.r*.87 + grit.g*.54 - .24*smoothstep(.41,.5,strata.g);
				float metal = smoothstep(.93,.98,max(face.y,max(face.x,face.z)));
				diffuseColor.rgb *= mix(rock,plate,metal);
				diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.15,.065,.025),metal*runoff*.54);
			`);
	};
	const base = new T.Mesh(geometry, material);
	base.castShadow = base.receiveShadow = true;
	return base;
};
