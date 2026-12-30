import { MeshPhongMaterial, type Texture } from 'three';

// Reuse the valley's three noise bands (mottling, fine detail, grain). Project in
// each joint's own coordinates so stains stay put through recoil and articulation.
export const weatheredPaint = function (map: Texture, noise: Texture, scale: number) {
	const material = new MeshPhongMaterial({ vertexColors: true, map, shininess: 26, specular: 0x454e56 });
	material.onBeforeCompile = function (shader) {
		shader.uniforms['weatherMap'] = { value: noise };
		shader.uniforms['weatherScale'] = { value: scale };
		const varyings = 'varying vec2 wearUv; varying vec3 surface;\n';
		shader.vertexShader = varyings + 'attribute vec4 finish; uniform float weatherScale;\n' + shader.vertexShader
			.replace('#include <begin_vertex>', `
				#include <begin_vertex>
				vec3 axis = abs(normal);
				// Resolve 45-degree bevels consistently despite normal rounding at the vertices.
				const float tie = .0001;
				wearUv = weatherScale * (axis.y > max(axis.x,axis.z) + tie ? position.xz :
					vec2(axis.x > axis.z + tie ? position.z : position.x, position.y));
				wearUv.x += finish.w;
				surface = finish.xyz;
			`);
		shader.fragmentShader = varyings + 'uniform sampler2D weatherMap;\n' + shader.fragmentShader
			.replace('#include <specularmap_fragment>', `
				#include <specularmap_fragment>
				vec3 stain = texture2D(weatherMap, wearUv * vec2(.37,.115) + .31).rgb;
				vec3 grit = texture2D(weatherMap, wearUv * .81).rgb;
				// Water collects at joints. Paint breaks into small islands along the lip.
				vec2 rim = abs(fract(vMapUv * 4.) - .5);
				float edge = smoothstep(.34,.475,max(rim.x,rim.y));
				float dirt = smoothstep(.55,.96, stain.r + .34 * grit.g + .19 * edge);
				float scar = .56 * grit.r + .32 * stain.g + .19 * grit.b + .34 * edge * surface.x;
				float chip = smoothstep(.95,1.06,scar);
				float oxide = smoothstep(.82,.97,scar) - chip;
				vec3 paint = diffuseColor.rgb * (.55 + .56*stain.g + .44*grit.r + .28*(grit.b-.5));
				paint *= 1. - .51*dirt;
				paint = mix(paint, diffuse * vec3(.16,.063,.022), .48*oxide);
				paint = mix(paint, diffuse * vec3(.28,.275,.25), .61*chip);
				// Dry road dust and clumps of earth thrown up by the running gear.
				float mud = smoothstep(.42,1.07,surface.z + .45*(stain.r-.41) + .39*(grit.g-.5));
				vec3 earth = vec3(.115,.083,.051) * (.32 + grit.r + .67*stain.g);
				// Preserve the tread grooves and bolt shadows beneath the dirt.
				earth *= .33 + .79*sampledDiffuseColor.r;
				paint = mix(paint, diffuse * earth, .68*mud);
				diffuseColor.rgb = mix(diffuseColor.rgb, paint, surface.x);
				specularStrength *= surface.y * (1. - surface.x * (.65*dirt + .35*mud)) + .53*chip*surface.x;
			`);
	};
	return material;
};
