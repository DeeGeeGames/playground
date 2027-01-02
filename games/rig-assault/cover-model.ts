import { Mesh, MeshBasicMaterial, Raycaster, Vector3, type BufferGeometry, type Intersection } from 'three';
import type { Position } from './types';

const material = new MeshBasicMaterial();

// Build the landscape batch and exact trace surfaces from the same solids.
// Bounds include overhangs and rooftop fixtures outside the movement volume.
export const coverModel = function (x: number, y: number, z: number) {
	const pieces: { mesh: Mesh; colour: number }[] = [];
	const point = new Vector3();
	let radius = 0, summit = y;
	const part = function (shape: BufferGeometry, colour: number, px: number, py: number, pz: number,
		w: number, height: number, depth: number, pitch = 0, yaw = 0, bank = 0) {
		const mesh = new Mesh(shape, material);
		mesh.position.set(px, py, pz);
		mesh.scale.set(w, height, depth);
		mesh.rotation.set(pitch, yaw, bank);
		mesh.updateMatrixWorld();
		pieces.push({ mesh, colour });
		const positions = shape.getAttribute('position');
		for (let i = 0; i < positions.count; i++) {
			point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
			radius = Math.max(radius, Math.hypot(point.x - x, point.z - z));
			summit = Math.max(summit, point.y);
		}
	};

	const caster = new Raycaster();
	const hits: Intersection[] = [];
	const trace = function (from: Position, dx: number, dy: number, dz: number) {
		const length = Math.hypot(dx, dy, dz);
		if (!length) return Infinity;
		caster.ray.origin.set(from.x, from.y, from.z);
		caster.ray.direction.set(dx, dy, dz).divideScalar(length);
		caster.far = length;
		hits.length = 0;
		for (const { mesh } of pieces) mesh.raycast(caster, hits);
		let time = Infinity;
		for (const hit of hits) time = Math.min(time, hit.distance / length);
		return time;
	};
	return { part, finish: () => ({ pieces, radius, summit, trace }) };
};
