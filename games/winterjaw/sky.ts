import * as THREE from 'three';

// Treat the horizon as part of the sky. The foothills dissolve into the same
// haze as the terrain, leaving open water to the south.
export const skyDome = function() {
	const ridge = new THREE.TextureLoader().load('./textures/ridge.webp');
	ridge.colorSpace = THREE.SRGBColorSpace;
	ridge.wrapS = THREE.MirroredRepeatWrapping;
	const uniforms = {
		ridge: new THREE.Uniform(ridge),
		aurora: new THREE.Uniform(0),
		clock: new THREE.Uniform(0),
		dawn: new THREE.Uniform(1),
		dusk: new THREE.Uniform(0),
		mist: new THREE.Uniform(new THREE.Color()),
	};
	const material = new THREE.ShaderMaterial({
		side: THREE.BackSide, depthWrite: false, uniforms,
		vertexShader: `
			varying vec3 dir;
			void main() {
				dir = position;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
			}`,
		fragmentShader: `
			uniform float aurora, clock;
			uniform float dawn;
			uniform float dusk;
			uniform vec3 mist;
			uniform sampler2D ridge;
			varying vec3 dir;
			void main() {
				vec3 v = normalize(dir);
				float y = smoothstep(.02, .67, v.y);
				vec3 day = mix(vec3(.94, .69, .48), vec3(.07, .28, .55), y);
				vec3 night = mix(vec3(.13, .23, .37), vec3(.01, .026, .091), y);
				vec3 rose = mix(vec3(.99, .49, .27), vec3(.06, .10, .26), smoothstep(.09, .49, v.y));
				vec3 sky = mix(mix(day, night, dusk), rose, dawn);
				vec3 sun = normalize(vec3(-.15, .19, -1.));
				float d = length(v - sun);
				vec3 amber = mix(vec3(1., .56, .21), vec3(.23, .36, .46), dusk);
				sky += amber * (.56 * exp(-d * 5.) + 1.2 * exp(-d * 16.));
				sky += vec3(1., .9, .68) * (1. - smoothstep(.0, .002, d - mix(.027, .084, dawn)));

				float a = atan(v.x, -v.z) + .15;
				float h = v.y / max(.01, length(v.xz));
				float coast = smoothstep(1.44, 2.32, abs(a));
				vec4 rock = texture2D(ridge, vec2(.53 + a / 1.32, (h + .076 + .44 * coast) / .399));
				vec3 peaks = rock.rgb * mix(vec3(1., .95, .94), vec3(.085, .16, .31), dusk);
				float depth = smoothstep(-.005, .30, h);
				peaks = mix(mist, peaks, (1. - .19 * dawn) * (.33 + .51 * depth));
				peaks += amber * (.32 * exp(-d * 6.) + .59 * exp(-d * 16.));
				if (aurora > .001) {
					float t = clock * .14;
					float line = v.y - .36 - .12 * sin(4. * a + t) - .05 * sin(11. * a - t);
					float ray = .72 + .18 * sin(82. * a + t) + .1 * cos(175. * a - t);
					float ribbon = smoothstep(-.035, .016, line) * exp(-6. * max(0., line));
					sky += aurora * ray * ribbon * mix(vec3(.03,.88,.67), vec3(.61,.19,1.), smoothstep(.0,.2,line));
					vec2 st = vec2(a, asin(v.y)) * 93.;
					float star = fract(sin(dot(floor(st), vec2(12.99,78.23))) * 43758.);
					sky += aurora * step(.972, star) * (1. - smoothstep(.0,.14,length(fract(st) - .5)));
				}
				// Where atan wraps, the coarse ridge mip can draw a line in the open southern sky.
				float ridgeAlpha = (1. - coast) * smoothstep(.25, .78, rock.a);
				vec3 color = mix(sky, peaks, ridgeAlpha);
				color = mix(mist, color, smoothstep(-.02, .079, v.y));
				gl_FragColor = vec4(color, 1.);
				#include <colorspace_fragment>
			}`,
	});
	const mesh = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 20), material);
	const update = function(dawn: boolean, dusk: number, mist: THREE.Color, eye: THREE.Vector3, time: number, aurora: number) {
		uniforms.clock.value = time;
		uniforms.aurora.value = aurora;
		uniforms.dawn.value = dawn ? 1 : 0;
		uniforms.dusk.value = dusk;
		uniforms.mist.value.copy(mist);
		mesh.position.copy(eye);
	};
	const dispose = function() {
		mesh.geometry.dispose();
		material.dispose();
		ridge.dispose();
	};
	return { mesh, update, dispose };
};
