import {
	BufferGeometry, Color, EdgesGeometry, Float32BufferAttribute, Group, LineBasicMaterial,
	LineSegments, Matrix4, Mesh, MeshBasicMaterial, ShaderMaterial, Vector3, Vector4, type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// One light rig per scene. Sunlight is quantized in view space. Brief local
// sources (muzzles and impacts) illuminate the actual surface under the flash.
export const createInk = function () {
	const sun = new Vector3(-.46, .76, .44).normalize();
	const lights = Array.from({length: 4}, () => new Vector4(0, 0, 0, 0));
	const tints = lights.map(() => new Color(0));
	const paint = new ShaderMaterial({
		uniforms: { sun: { value: sun }, lights: { value: lights }, tints: { value: tints } },
		polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
		vertexShader: `
			attribute vec4 pigment;
			varying vec4 dye;
			varying vec3 n, world, eye;
			void main() {
				vec4 p = modelMatrix * vec4(position, 1.);
				vec4 view = viewMatrix * p;
				world = p.xyz;
				eye = -view.xyz;
				n = normalMatrix * normal;
				dye = pigment;
				gl_Position = projectionMatrix * view;
			}`,
		fragmentShader: `
			uniform vec3 sun;
			uniform vec4 lights[4];
			uniform vec3 tints[4];
			varying vec4 dye;
			varying vec3 n, world, eye;
			float band(float x, float edge) {
				float w = min(.055, .001 + fwidth(x) * .45);
				return smoothstep(edge - w, edge + w, x);
			}
			void main() {
				vec3 N = normalize(n);
				vec3 L = mat3(viewMatrix) * sun;
				vec3 V = isOrthographic ? vec3(0.,0.,1.) : normalize(eye);
				float dl = dot(N,L);
				vec3 lighting = mix(vec3(.115,.157,.27), vec3(.41,.48,.60), band(dl,-.14));
				lighting = mix(lighting, vec3(.84,.82,.78), band(dl,.30));
				lighting = mix(lighting, vec3(1.26,1.10,.92), band(dl,.68));
				vec3 rgb = dye.rgb * lighting + vec3(.003,.006,.018);
				float spec = band(dot(N, normalize(V+L)), .966);
				float rim = band(1.-abs(dot(N,V)), .78);
				rgb += vec3(.23,.18,.115) * spec + rim * mix(vec3(.035,.1,.16),vec3(.45,.29,.10),band(dl,.18));
				rgb = mix(rgb, dye.rgb * 1.35, dye.a);
				for(int i=0; i<4; i++) {
					vec3 ray = lights[i].xyz - world;
					float falloff = max(0.,1.-length(ray)*lights[i].w);
					float incidence = max(0.,dot(N,mat3(viewMatrix)*normalize(ray+vec3(.0001))));
					rgb += tints[i] * falloff * falloff * (.28 + .72*incidence);
				}
				gl_FragColor = vec4(rgb,1.);
				#include <colorspace_fragment>
			}`,
	});
	const outline = new LineBasicMaterial({color: 0x060f20, transparent: true, opacity: .64, depthWrite: false});
	let cursor = 0;
	return {
		sun, paint, outline,
		reset() {
			for (const tint of tints) tint.set(0);
			cursor = 0;
		},
		flash(position: Vector3, color: Color, radius: number, intensity: number) {
			lights[cursor]?.set(position.x, position.y, position.z, 1 / radius);
			tints[cursor]?.copy(color).multiplyScalar(intensity);
			cursor++;
		},
		dispose() { paint.dispose(); outline.dispose(); },
	};
};
export type Ink = ReturnType<typeof createInk>;

export const disposeGeometry = function (root: Object3D) {
	root.traverse(function (obj) {
		if (obj instanceof Mesh || obj instanceof LineSegments) obj.geometry.dispose();
	});
};

// Bake in the assembly's local frame so that e.g. a gun can still traverse
// and recoil. Vertex pigments avoid a separate draw call per paint color.
export const bake = function (root: Group, ink: Ink) {
	root.updateWorldMatrix(true, true);
	const inverse = new Matrix4().copy(root.matrixWorld).invert();
	const parts: BufferGeometry[] = [];
	const edges: BufferGeometry[] = [];
	root.traverse(function (mesh) {
		if (!(mesh instanceof Mesh) || !(mesh.material instanceof MeshBasicMaterial)) return;
		const source: BufferGeometry = mesh.geometry;
		const shape = source.index ? source.toNonIndexed() : source.clone();
		shape.applyMatrix4(new Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
		if (!shape.hasAttribute('normal')) shape.computeVertexNormals();
		for (const name of Object.keys(shape.attributes)) {
			if (name !== 'position' && name !== 'normal') shape.deleteAttribute(name);
		}
		const count = shape.getAttribute('position').count;
		const tint = new Float32Array(count * 4);
		const {r, g, b} = mesh.material.color;
		const glow = mesh.userData['glow'] ? 1 : 0;
		for (let j = 0; j < tint.length; j += 4) {
			tint[j] = r; tint[j+1] = g; tint[j+2] = b; tint[j+3] = glow;
		}
		shape.setAttribute('pigment', new Float32BufferAttribute(tint, 4));
		parts.push(shape);
		shape.computeBoundingSphere();
		if (!glow && (shape.boundingSphere?.radius ?? 0) > 4.5 && mesh.userData['outline'] !== false) {
			edges.push(new EdgesGeometry(shape, 44));
		}
		source.dispose();
		mesh.material.dispose();
	});
	root.clear();
	if (parts.length) root.add(new Mesh(mergeGeometries(parts), ink.paint));
	if (edges.length) root.add(new LineSegments(mergeGeometries(edges), ink.outline));
	for (const item of [...parts, ...edges]) item.dispose();
};
