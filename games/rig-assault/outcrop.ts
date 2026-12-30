import { CylinderGeometry, DodecahedronGeometry, Mesh, MeshBasicMaterial, Raycaster, Vector3, type BufferGeometry, type Intersection } from 'three';
import { palettes } from './land-biomes';
import type { Biome, Cover, Elevation } from './terrain';
import type { Position } from './types';

const stone = new DodecahedronGeometry(1, 0);
const basalt = new CylinderGeometry(.86, 1, 1, 6);
const crystal = new CylinderGeometry(.18, 1, 1, 6);
const slab = new CylinderGeometry(.86, 1, 1, 8);
const rock = new MeshBasicMaterial();

// The silhouettes are irregular. Use the same solids for the landscape batch
// and the narrow phase of line-of-sight, muzzle, camera and projectile traces.
export const outcrop = function (biome: Biome, ground: Elevation, { x, z, r, h }: Cover) {
	const palette = palettes[biome], pillar = biome === 'alpine' ? crystal : basalt;
	const y = ground(x, z);
	let seed = (Math.imul(x, 65537) + z) >>> 0;
	const random = function () {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	};
	const pieces: { mesh: Mesh; colour: number }[] = [];
	const point = new Vector3();
	let radius = 0, summit = y;
	const part = function (shape: BufferGeometry, colour: number, px: number, py: number, pz: number,
		w: number, height: number, depth: number, pitch: number, yaw: number, bank: number) {
		const mesh = new Mesh(shape, rock);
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

	if (biome === 'mesa') {
		// A broken crown with narrower fins peeling away from the core.
		const lean = (random() - .5) * .17;
		const cap = .54 + random() * .32;
		for (let i = 0; i < 13; i++) {
			const a = i * 2.4 + x, offset = i ? r * (.45 + random() * .35) : 0;
			const px = x + offset * Math.sin(a), pz = z + offset * Math.cos(a);
			const size = i ? (r - offset) * (.65 + random() * .47) : .94 * r;
			const height = i ? h * (.23 + random() * .74) : h;
			const shoulder = height * (.42 + random() * .37);
			const neck = size * (i ? .73 : cap);
			const base = Math.min(ground(px, pz), y) - size * .68;
			part(slab, i % 2 ? 0x9e492c : 0xa65536, px, (base + y + shoulder) * .5, pz,
				size, y + shoulder - base, size * .96, .02, a, lean);
			part(slab, i % 3 ? 0xab573c : 0x98402a, px, y + (height + shoulder) * .5, pz,
				neck, height - shoulder + 2, neck * .93, .035, a, lean);
			if (i % 3 !== 1) part(slab, 0xc07449, px, y + height - 1, pz,
				neck * .92, 2 + random() * 3, neck, .027, a + .12, lean);
		}
	} else if (biome === 'alpine' || biome === 'caldera') {
		// Broken ice fins and jointed basalt both extend below the hillside.
		const ice = biome === 'alpine';
		for (let i = 0; i < 19; i++) {
			const a = i * 2.4, offset = r * .8 * Math.sqrt(i / 18);
			const width = r * (i === 0 ? .52 : .23 + random() * .13);
			const top = h * (i === 0 ? 1 : (.76 + random() * .3) * (1 - i / 31));
			const px = x + offset * Math.sin(a), pz = z + offset * Math.cos(a);
			const bottom = Math.min(ground(px, pz), y) - r * .6;
			const colour = ice ? (i % 2 ? 0x84c1d6 : 0xb5e5f2) : (i % 3 ? 0x423a41 : 0x53454b);
			part(pillar, colour, px, (y + top + bottom) / 2, pz, width, y + top - bottom, width,
				ice ? .2 * Math.sin(a) : .04, x, ice ? .29 * Math.cos(a) : .02);
		}
	} else part(stone, palette.stone, x, y, z, r, h * 1.09, r, .14, x, .18);
	for (let i = 0; i < 17; i++) {
		const a = i * 2.4, offset = r * (.49 + random() * .44);
		const size = (r - offset) * .94 + 2;
		const px = x + offset * Math.sin(a), pz = z + offset * Math.cos(a);
		part(stone, random() > .55 ? palette.cliff : palette.stone, px, ground(px, pz), pz,
			size * 1.14, Math.min(h, size * (.74 + random())), size, .32, a, .21);
	}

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
	return { pieces, radius, summit, trace };
};
