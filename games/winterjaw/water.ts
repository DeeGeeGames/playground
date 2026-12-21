import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { smooth, springs } from './terrain';
import { distance, type Point } from './world';

const ripples = `
	uniform float clock;
	vec3 wave(vec2 p) {
		float k = clock * .84;
		float a = sin(p.x * 2.7 + sin(p.y * 5.3 - k) + k);
		float w = sin(p.y * 16. + a + 1.63 * k) + .66 * sin(p.y * 33. + p.x * 5. - k + 1.6 * a)
			+ .31 * sin(p.y * 66. + p.x * 1.4 + k);
		float shift = sin(p.x * 3.4 + p.y * 12. + a * .7 - k);
		return vec3(.004 * (a + .34 * w), .005 * w + .003 * shift, w + .36 * a);
	}
`;

export const waterMaterial = function(clock: T.Uniform<number>, dusk: T.Uniform<number>) {
	const material = new T.MeshBasicMaterial({ vertexColors: true, transparent: true });
	material.onBeforeCompile = function(shader) {
		shader.uniforms['clock'] = clock;
		shader.uniforms['dusk'] = dusk;
		shader.vertexShader = 'varying vec3 surface;\n' + shader.vertexShader.replace(
			'#include <begin_vertex>', '#include <begin_vertex>\nsurface = position;'
		);
		shader.fragmentShader = 'varying vec3 surface; uniform float dusk;\n' + ripples +
			shader.fragmentShader.replace('#include <color_fragment>', `
				#include <color_fragment>
				vec2 p = surface.xz;
				vec3 swell = wave(p);
				vec3 view = normalize(cameraPosition - surface);
				float close = 1. - smoothstep(18., 55., length(cameraPosition - surface));
				float light = smoothstep(1.5, 2.32, swell.z) * close;
				float sky = pow(1. - max(view.y, 0.), 4.);
				float shore = p.y - 167. - 5. * sin(p.x * .076) - 2. * sin(p.x * .24);
				if (p.y > 150.) {
					float foam = sin(shore * 1.75 + clock * 1.25 + swell.x * 95.);
					light += smoothstep(.75, 1., foam) * (1. - smoothstep(0., 13., shore));
				}
				float glint = pow(max(0., dot(normalize(view + vec3(swell.xy * 16., 0.)),
					normalize(vec3(.15,.19,1.)))), 180.);
				diffuseColor.a = .88 - .29 * diffuseColor.g + sky * .12;
				diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.40,.52,.54), sky * .78);
				diffuseColor.rgb *= 1. + swell.z * close * .072;
				diffuseColor.rgb += vec3(1.,.76,.48) * (.51 * light + glint);
				diffuseColor.rgb *= mix(vec3(1.), vec3(.14,.28,.49), dusk);
				if (p.x > 203. && abs(p.y) < 100.) {
					float silk = .5 + .5 * sin(p.x * .19 + .37 * p.y + swell.z * .6 + clock * .4);
					diffuseColor.rgb += mix(vec3(.011,.023,.13), vec3(.013,.24,.27), silk * silk);
					diffuseColor.rgb += vec3(.21,.82,1.) * light * .55;
				}
			`);
	};
	return material;
};

// All springs share one small reflection pass. The regular water shader still
// supplies the shallows, distant pools and low-detail rendering.
export const springReflection = function(clock: T.Uniform<number>) {
	const disk = new T.CircleGeometry(1, 48);
	const mirror = new Reflector(disk, { textureWidth: 512, textureHeight: 288, multisample: 0, clipBias: .001 });
	mirror.getRenderTarget().texture.type = T.UnsignedByteType;
	mirror.rotation.x = -Math.PI / 2;
	mirror.renderOrder = 1;
	const strength = new T.Uniform(0);
	const material = mirror.material;
	if (!(material instanceof T.ShaderMaterial)) throw new Error('Expected a reflection shader');
	material.transparent = true;
	material.depthWrite = false;
	material.uniforms['clock'] = clock;
	material.uniforms['strength'] = strength;
	material.vertexShader = `
		uniform mat4 textureMatrix;
		varying vec4 reflected;
		varying vec3 surface;
		void main() {
			surface = (modelMatrix * vec4(position, 1.)).xyz;
			reflected = textureMatrix * vec4(position, 1.);
			gl_Position = projectionMatrix * viewMatrix * vec4(surface, 1.);
		}`;
	material.fragmentShader = ripples + `
		uniform float strength;
		uniform sampler2D tDiffuse;
		varying vec4 reflected;
		varying vec3 surface;
		void main() {
			vec3 w = wave(surface.xz);
			vec3 env = texture2D(tDiffuse, reflected.xy / reflected.w + w.xy).rgb;
			float grazing = 1. - normalize(cameraPosition - surface).y;
			gl_FragColor = vec4(env * vec3(.83, .94, .98), strength * (.15 + .41 * grazing + .025 * w.z));
			#include <colorspace_fragment>
		}`;
	const update = function(eye: Point, quality: boolean) {
		mirror.visible = false;
		if (!quality) return;
		for (const pool of springs) {
			const edge = distance(eye, pool) - pool.radius;
			if (edge > 15) continue;
			mirror.visible = true;
			strength.value = 1 - smooth(8, 15, edge);
			mirror.position.set(pool.x, pool.level + .003, pool.z);
			mirror.scale.setScalar(pool.radius + .58);
			return;
		}
	};
	return { mirror, update, dispose: function() { disk.dispose(); mirror.dispose(); } };
};
