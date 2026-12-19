import { CanvasTexture, type Color, DoubleSide, MeshLambertMaterial, Vector3 } from 'three';
import { randomStream } from './terrain';

// Four small locks of hair share a cutout map. The white margin at the bottom
// is sampled by solid surfaces, so the coat and the animal remain one draw.
const fibers = function() {
	const canvas = document.createElement('canvas');
	canvas.width = 512;
	canvas.height = 256;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Missing coat canvas');
	const random = randomStream(734);
	ctx.fillStyle = '#fff';
	ctx.fillRect(0, 240, 512, 16);
	for (let cell = 0; cell < 4; cell++) {
		const center = cell * 128 + 64;
		const sweep = random() * 26 - 13;
		for (let j = 0; j < 65; j++) {
			const x = random() * 88 - 44;
			const y = 4 + random() * 58 + Math.abs(x) * .61;
			const end = sweep + x * .6 + random() * 24 - 12;
			const bend = x * .89 - sweep * .21 + random() * 14 - 7;
			const width = .84 + random() * 1.81;
			const tone = 120 + 135 * random();
			ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
			ctx.beginPath();
			ctx.moveTo(center + x - width, 232);
			ctx.quadraticCurveTo(center + bend - width * .31, 140, center + end, y);
			ctx.quadraticCurveTo(center + bend + width * .31, 140, center + end + .24, y);
			ctx.lineTo(center + x + width, 232);
			ctx.fill();
		}
	}
	// Keep cutout mipmaps free from dark halos. Divide by the sampled
	// coverage again before shading.
	const texture = new CanvasTexture(canvas);
	texture.premultiplyAlpha = true;
	return texture;
};

export const furMaterial = function() {
	const material = new MeshLambertMaterial({
		vertexColors: true, side: DoubleSide, map: fibers(), alphaTest: .35,
	});
	material.onBeforeCompile = function(shader) {
		// Hair follows the coat normal even when the back of a lock is visible.
		shader.vertexShader = 'varying vec3 coatPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
			#include <begin_vertex>
			coatPoint = position;
		`);
		shader.fragmentShader = `
			varying vec3 coatPoint;
			float strand(vec2 p) {
				vec3 r = fract(p.xyx * vec3(.1031,.1030,.111));
				r += dot(r, r.yzx+33.33);
				return fract((r.x+r.y)*r.z);
			}
			float fleece(vec2 p) {
				vec2 i = floor(p), t = fract(p);
				t = t*t*(3.-2.*t);
				return mix(mix(strand(i), strand(i+vec2(1.,0.)), t.x),
					mix(strand(i+vec2(0.,1.)), strand(i+1.), t.x), t.y);
			}
		` + shader.fragmentShader.replace('#include <map_fragment>', `
			#include <map_fragment>
			diffuseColor.rgb /= max(diffuseColor.a, .01);
		`).replace('#include <normal_fragment_begin>', `
			#include <normal_fragment_begin>
			if (vMapUv.y > .08) normal *= faceDirection;
		`).replace('#include <opaque_fragment>', `
			#if NUM_DIR_LIGHTS > 0
				vec3 lightDir = directionalLights[0].direction;
				vec3 viewDir = normalize(vViewPosition);
				float edge = pow(max(0., 1. - abs(dot(viewDir, normal))), 2.8);
				vec2 xy = vec2(coatPoint.z + .43*coatPoint.x, coatPoint.y);
				xy.x += .012*fleece(vec2(xy.x*8.,xy.y*19.));
				float incline = smoothstep(.38,.88,xy.y);
				vec2 strandDir = mix(vec2(xy.y,xy.x + .03 * coatPoint.x), vec2(xy.x,xy.y-.43*xy.x),incline);
				if (vMapUv.y > .08) strandDir = vMapUv.yx * vec2(.48, .93);
				// Fade fine fibers below pixel size when the coat turns edge-on.
				float footprint = fwidth(strandDir.y);
				float coarse = 1. - smoothstep(.003, .009, footprint);
				float fine = 1. - smoothstep(.0015, .0045, footprint);
				float grain = coarse * .32 * (fleece(strandDir*vec2(32.,185.))-.5)
					+ fine * .17 * (fleece(strandDir*vec2(46.,390.))-.5);
				outgoingLight *= 1. + (1. - smoothstep(4.,10.,length(vViewPosition))) * grain;
				float back = smoothstep(.0, .96, -dot(viewDir, lightDir));
				float facing = smoothstep(-.31, .85, dot(normal, lightDir));
				float up = dot(normal, viewMatrix[1].xyz);
				float tip = smoothstep(.24, .89, vMapUv.y);
				float glow = edge * (.13 + .9 * facing) + tip * (.012 + .168 * facing + .051 * max(up,0.));
				outgoingLight += directionalLights[0].color * (.14 + .86 * back) *
					glow * (.29 + sqrt(diffuseColor.rgb));
			#endif
			#include <opaque_fragment>
		`);
	};
	return material;
};

// Length and density per square metre. Shorter, denser fibers at the face and
// paws keep the animal's features legible. The ruff follows the selected cut.
const coats = {
	back: [.14, 360], ruff: [.214, 560], brush: [.178, 411], thigh: [.129, 332],
	bib: [.168, 602], cheek: [.14, 1118], ear: [.055, 1540], leg: [.054, 209], short: [.06, 78],
} as const;

export type Groom = keyof typeof coats;
type Surface = { p: Vector3; color: Color; radial: Vector3 };
type Vertex = (p: Vector3, color: Color, n: Vector3, u: number, v: number) => number;

// Scatter locks by patch area, interpolate the markings at their roots and
// project the direction of the coat onto the skin. Each lock bends once.
export const groom = function(cut: number, indices: number[]) {
	const random = randomStream(915);
	return function(style: Groom, axis: 'y' | 'z', a: Surface, b: Surface, c: Surface, d: Surface, vertex: Vertex) {
		const [length, density] = coats[style];
		const along = b.p.clone().sub(a.p).lerp(c.p.clone().sub(d.p), .5);
		const across = d.p.clone().sub(a.p).lerp(c.p.clone().sub(b.p), .5);
		const face = along.cross(across);
		const count = Math.floor(face.length() * density + random());
		if (!count) return;
		const upright = axis === 'y';
		face.normalize();
		if (upright) face.negate();

		for (let i = 0; i < count; i++) {
			const v = random();
			const u = random();
			const root = a.p.clone().lerp(b.p, v).lerp(d.p.clone().lerp(c.p, v), u);
			const color = a.color.clone().lerp(b.color, v).lerp(d.color.clone().lerp(c.color, v), u);
			const outward = a.radial.clone().lerp(d.radial, u).lerp(face, .52).normalize();
			if (style === 'cheek' && (root.z > .166 || (root.z > .085 && root.y > -.053 && root.y < .13))) continue;
			if (style === 'bib' && outward.z < -.12) continue;
			if (style === 'ear' && root.y > .18) continue;
			const crown = Math.max(0, outward.y);
			const sweep = style === 'ear' ? .91 : upright ? -.94 : 1.16 * crown - 1;
			const direction = new Vector3(.09 * outward.x, sweep, upright ? -.19 : -.81);
			if (style === 'ear') direction.x -= .8 * Math.sign(root.x);
			if (style === 'cheek') direction.y *= .57;
			if (style === 'ruff' && root.y < .2) direction.z = -.31;
			direction.addScaledVector(outward, -direction.dot(outward)).normalize();
			direction.addScaledVector(outward, style === 'ruff' || style === 'bib' ? .33 : .21);
			const width = direction.clone().cross(outward).normalize();
			direction.addScaledVector(width, random() * .25 - .125).normalize();
			const variation = style === 'ruff' || style === 'brush' || style === 'cheek' || style === 'bib' ? .48 + .28 * cut : 1;
			const taper = style === 'cheek' ? Math.min(1, (.208 - root.z) * 7)
				: style === 'ear' && (outward.z < .35 || root.y > .18) ? .35 : 1;
			const scale = length * taper * variation * (.66 + random() * .74);
			const span = length * taper * (.11 + random() * .101);
			const tint = color.multiplyScalar(.88 + random() * .24);
			const cell = Math.floor(random() * 4) * .25;
			const curl = (random() - .5) * .19;
			let start = 0;
			for (const t of [0, .5, 1]) {
				const p = root.clone().addScaledVector(direction, scale * t)
					.addScaledVector(outward, scale * (.074 - .7 * (t - .56) ** 2))
					.addScaledVector(width, scale * t * t * curl);
				const tone = tint.clone().multiplyScalar(.76 + t * .97);
				const edge = span * (1 - t * t * .62);
				const normal = outward.clone().addScaledVector(direction, t * .11);
				const left = vertex(p.clone().addScaledVector(width, -edge), tone, normal.clone().addScaledVector(width, -.135), cell, .1 + .9 * t);
				vertex(p.addScaledVector(width, edge), tone, normal.addScaledVector(width, .135), cell + .25, .1 + .9 * t);
				if (t > 0) indices.push(start, left, left + 1, start, left + 1, start + 1);
				start = left;
			}
		}
	};
};
