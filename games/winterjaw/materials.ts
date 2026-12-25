import * as THREE from 'three';

// Open a clear path from the chase camera to the wolf without changing shadows or collisions.
export const sightline = `
	vec3 ray = focus - cameraPosition;
	vec3 samplePoint = world - cameraPosition;
	float t = clamp(dot(ray, samplePoint) / max(0.001, dot(ray, ray)), 0., 1.);
	float separation = length(samplePoint - t * ray);
	float coverRadius = mix(3.6, .9, smoothstep(.14, .88, t));
	float coverage = smoothstep(coverRadius, coverRadius + .95, separation)
		* smoothstep(2., 3.7, length(samplePoint));
	float dither = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00583))));
	if (coverage <= dither) discard;
`;

export const surfaceMap = function(name: 'grass' | 'gneiss' | 'loam') {
	// Keep the existing biome colours until the detail map is available.
	const pixel = name === 'grass' ? [115, 103, 60, 255] : [112, 112, 112, 255];
	const placeholder = new THREE.DataTexture(new Uint8Array(pixel), 1, 1);
	placeholder.needsUpdate = true;
	const uniform = new THREE.Uniform<THREE.Texture>(placeholder);
	const map = new THREE.TextureLoader().load('./textures/' + name + '.webp', function(texture) {
		uniform.value = texture;
	});
	map.wrapS = map.wrapT = THREE.RepeatWrapping;
	map.anisotropy = 4;
	return { uniform, dispose: function() { placeholder.dispose(); map.dispose(); } };
};
export type SurfaceMap = ReturnType<typeof surfaceMap>;

// Keep each floating gem or band out of the same sightline as its stone.
export const markerMaterial = function(color: number, focus: THREE.Vector3) {
	const material = new THREE.MeshBasicMaterial({ color });
	material.onBeforeCompile = function(shader) {
		shader.uniforms['focus'] = new THREE.Uniform(focus);
		shader.vertexShader = 'varying vec3 world;\n' + shader.vertexShader.replace('#include <begin_vertex>',
			'#include <begin_vertex>\nworld = (modelMatrix * vec4(position, 1.)).xyz;');
		shader.fragmentShader = 'uniform vec3 focus; varying vec3 world;\n' +
			shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + sightline);
	};
	return material;
};

// Neutral detail maps are sampled as linear multipliers on the biome colours.
// Project in world space so the pattern crosses chunk and geometry boundaries.
export const rockMaterial = function(stone: SurfaceMap, focus?: THREE.Vector3) {
	const material = new THREE.MeshLambertMaterial({ vertexColors: true });
	material.customProgramCacheKey = function() { return focus ? 'outcrop' : 'granite'; };
	material.onBeforeCompile = function(shader) {
		shader.uniforms['stone'] = stone.uniform;
		if (focus) shader.uniforms['focus'] = new THREE.Uniform(focus);
		shader.vertexShader = 'varying vec3 world;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
			#include <begin_vertex>
			world = (modelMatrix * vec4(position, 1.)).xyz;
		`);
		shader.fragmentShader = 'uniform sampler2D stone; varying vec3 world; uniform vec3 focus;\n' +
			shader.fragmentShader.replace('#include <normal_fragment_maps>', `
				#include <normal_fragment_maps>
				${focus ? sightline : ''}
				vec3 weights = pow(abs((vec4(normal, 0.) * viewMatrix).xyz), vec3(4.));
				weights /= max(.001, weights.x + weights.y + weights.z);
				vec3 p = world * .34;
				vec3 rock = texture2D(stone, p.zy).rgb * weights.x
					+ texture2D(stone, p.xz).rgb * weights.y
					+ texture2D(stone, p.xy).rgb * weights.z;
				diffuseColor.rgb *= pow(rock * 2.25, vec3(1.64));
			`);
	};
	return material;
};

export const groundMaterial = function(stone: SurfaceMap, loam: SurfaceMap, grass: SurfaceMap) {
	const material = new THREE.MeshLambertMaterial({ vertexColors: true });
	const paws = new THREE.Uniform(Array.from({ length: 4 }, () => new THREE.Vector3()));
	material.onBeforeCompile = function(shader) {
		shader.uniforms['grass'] = grass.uniform;
		shader.uniforms['loam'] = loam.uniform;
		shader.uniforms['stone'] = stone.uniform;
		shader.uniforms['paws'] = paws;
		shader.vertexShader = 'attribute float cover; varying float growth; varying vec3 world;\n' + shader.vertexShader.replace(
			'#include <begin_vertex>', '#include <begin_vertex>\nworld = position; growth = cover;'
		);
		shader.fragmentShader = `
			uniform sampler2D loam;
			uniform sampler2D grass;
			varying float growth;
			uniform sampler2D stone;
			uniform vec3 paws[4];
			varying vec3 world;
		` + shader.fragmentShader.replace('#include <color_fragment>', `
			#include <color_fragment>
			vec2 p = world.xz;
			vec2 r = mat2(.8, -.6, .6, .8) * p;
			float gravel = texture2D(loam, p * .34).g;
			float wash = texture2D(loam, r * .115).g;
			float ledge = 1. - smoothstep(1.65, 3.85, length(p - vec2(0., 32.)) + gravel - wash);
			float snow = smoothstep(.34, .76, diffuseColor.b);
			float shore = smoothstep(60., 135., world.z);
			float dust = mix(gravel, wash, .34) * 2.31;
			vec3 grit = vec3(clamp(dust * dust, .22, 2.24));
			grit = mix(grit, .91 + grit * .075, max(snow, shore * .84));
			vec3 slate = texture2D(stone, r * .23).rgb * 2.27;
			vec3 blades = texture2D(grass, p * .43).rgb * vec3(2.22, 2.48, 4.25);
			float cover = smoothstep(.18, .59, growth + .62 * (wash - .43) + .43 * (gravel - .41));
			vec3 turf = blades * (.3 + blades * .71) * (.35 + wash * 1.46);
			diffuseColor.rgb *= mix(mix(grit, turf, cover), slate * slate * .74, ledge);

			// Use the actual animated sole heights so lifted feet leave the ground shadow.
			float shade = 0.;
			for (int i = 0; i < 4; i++) {
				vec3 gap = world - paws[i];
				gap.y *= .78;
				float d = dot(gap, gap);
				shade += .78 * exp(-62. * d) + .23 * exp(-9. * d);
			}
			diffuseColor.rgb *= mix(vec3(1.), vec3(.12, .15, .21), min(1., shade));
		`);
	};
	const update = function(soles: readonly THREE.Vector3[]) {
		soles.forEach(function(point, i) { paws.value[i]?.copy(point); });
	};
	return { material, update };
};
