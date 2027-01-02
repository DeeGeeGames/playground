import * as T from 'three';
import type { Terrain } from './terrain';

// Static compounds are assembled once, then sent as a single indexed draw.
// World coordinates let panel seams and weathering span adjacent parts.
export const installations = function (noise: T.Texture, { covers }: Terrain) {
	const positions: number[] = [], colours: number[] = [], indices: number[] = [];
	const point = new T.Vector3(), tint = new T.Color();
	const append = function (shape: T.BufferGeometry, colour: number, transform: T.Matrix4) {
		const attr = shape.getAttribute('position');
		const first = positions.length / 3;
		tint.setHex(colour);
		for (let i = 0; i < attr.count; i++) {
			point.fromBufferAttribute(attr, i).applyMatrix4(transform);
			positions.push(point.x, point.y, point.z);
			colours.push(tint.r, tint.g, tint.b);
		}
		if (shape.index) {
			for (const i of shape.index.array) indices.push(first + i);
		} else for (let i = 0; i < attr.count; i++) indices.push(first + i);
	};

	for (const { model } of covers) {
		for (const { mesh, colour } of model.pieces) append(mesh.geometry, colour, mesh.matrixWorld);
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
				float bed = texture2D(noiseMap, vec2((world.x+world.z)*.002, world.y*.023 + .008*strata.r)).r;
				float seam = min(fract(uv.x*.36), fract(uv.y*.36));
				float runoff = smoothstep(.74,.95,patina.r + grit.g*.22);
				float plate = .36 + .79*patina.r + .41*grit.g - (1.-smoothstep(.0,.016,seam))*.26;
				float rock = .19 + strata.r*.87 + grit.g*.54 - .24*smoothstep(.41,.5,strata.g);
				float metal = smoothstep(.93,.98,max(face.y,max(face.x,face.z)));
				diffuseColor.rgb *= mix(rock * (.48 + bed),plate,metal);
				diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.15,.065,.025),metal*runoff*.54);
			`);
	};
	const base = new T.Mesh(geometry, material);
	base.castShadow = base.receiveShadow = true;
	return base;
};
