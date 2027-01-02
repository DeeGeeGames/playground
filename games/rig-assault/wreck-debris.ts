import {
	Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, MeshLambertMaterial, Object3D,
	type Scene, type Texture,
} from 'three';
import { Foundry } from './model-foundry';
import { uploadInstances } from './instances';
import type { Battle, Wreck } from './types';

// One batch for flaking panels and shattered armor. Derive each trajectory from
// simulation time so paused views, fast-forward and camera changes agree.
export const wreckDebris = function (scene: Scene, map: Texture | null) {
	const capacity = 2048;
	const metal = new Foundry();
	metal.hull(0xffffff, [0, 0, 0], [[-.5, 1, 1], [.5, .82, .87, .07, -.08]]);
	const geometry = metal.geometry();
	// Taper one torn edge and bend the opposite corner up out of the plate.
	const vertices = geometry.getAttribute('position');
	for (let i = 0; i < vertices.count; i++) {
		const x = vertices.getX(i), z = vertices.getZ(i);
		if (x > 0 && z > 0) vertices.setX(i, .12);
		if (x < 0 && z < 0) vertices.setY(i, vertices.getY(i) + .52);
	}
	geometry.computeVertexNormals();
	const opacity = new InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(DynamicDrawUsage);
	geometry.setAttribute('opacityScale', opacity);
	const material = new MeshLambertMaterial({ map, vertexColors: true, transparent: true, depthWrite: false });
	material.onBeforeCompile = function (shader) {
		shader.vertexShader = 'attribute float opacityScale; varying float fade;\n' + shader.vertexShader
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nfade = opacityScale;');
		shader.fragmentShader = 'varying float fade;\n' + shader.fragmentShader
			.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= fade;');
	};
	const panels = new InstancedMesh(geometry, material, capacity);
	panels.instanceMatrix.setUsage(DynamicDrawUsage);
	panels.frustumCulled = false;
	panels.receiveShadow = true;
	const stamp = new Object3D();
	const color = new Color();
	const steel = [0x302b29, 0x725141, 0x403c39, 0x57534d] as const;
	for (let i = 0; i < capacity; i++) panels.setColorAt(i, color.setHex(steel[i % 4] ?? steel[0]));
	scene.add(panels);

	const scatter = function (wreck: Wreck, age: number, count: number, size: number, fade: number) {
		for (let i = 0; i < count && panels.count < capacity; i++) {
			const angle = wreck.unit.id * 1.91 + i * 2.4;
			const variation = (i * .37 + .53) % 1;
			const flight = .65 + variation * .62;
			const t = Math.min(1, age / flight);
			const distance = wreck.r * (.3 + (.85 + .7 * Math.sin(i * 11.4)) * (2 * t - t * t));
			const x = wreck.x + Math.sin(angle) * distance;
			const z = wreck.z + Math.cos(angle) * distance;
			const y = wreck.unit.terrain.ground(x, z);
			const width = size * (.35 + variation);
			const lift = (1 - t) * (wreck.top - y) * .55 + 7 * flight ** 2 * t * (1 - t);
			stamp.position.set(x, y + width * .13 + lift, z);
			stamp.scale.set(width, width * (.1 + i % 3 * .08), width * (.3 + i % 5 * .12));
			stamp.rotation.set((1 - t) * 8 + .18 * Math.sin(angle), angle + t * (2 + variation * 4), (1 - t) * 6, 'YXZ');
			stamp.updateMatrix();
			opacity.setX(panels.count, fade);
			panels.setMatrixAt(panels.count++, stamp.matrix);
		}
	};
	return function (battle: Battle) {
		panels.count = 0;
		for (const wreck of battle.terrain.wrecks) {
			if (wreck.collapsedAt !== null) {
				const age = battle.time - wreck.collapsedAt;
				scatter(wreck, age, 32, wreck.r * .43, Math.min(1, (10 - age) / 6));
			} else if (wreck.integrity <= .2) {
				const age = (battle.time + wreck.unit.id * .37) % 2;
				scatter(wreck, age, 4, .46, Math.min(1, 4 - 2 * age));
			}
		}
		uploadInstances(panels.instanceMatrix, panels.count);
		uploadInstances(opacity, panels.count);
	};
};
