import {
	BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute,
	Group, Mesh, MeshBasicMaterial, Object3D, SphereGeometry,
} from 'three';
import { bake, type Ink } from './cel';

const sides = [-1, 1] as const;
const mounts = [-60, -20, 20, 60] as const;
const frontier = {
	hull: 0xf4dfb4, panel: 0xffefcb, trim: 0xb59976, stripe: 0xff9f1a, rust: 0xac502a,
	steel: 0x587385, keel: 0x2b455b, iron: 0x152537, pit: 0x0b1524, glow: 0x56fbff, lamp: 0xffcb6c,
};
const raider = {
	hull: 0xec4830, panel: 0xff643e, trim: 0x972d30, stripe: 0xffbb3e, rust: 0x771c31,
	steel: 0x685165, keel: 0x4f3248, iron: 0x2b2035, pit: 0x120e1a, glow: 0xff8035, lamp: 0xffdc6c,
};

// Sections run aft to bow. Offset the center of successive sections to sweep
// a fin or make a forked prow without mirroring geometry inside-out.
type Section = [x: number, radius: number, bottom: number, top: number, chamfer: number, z?: number];
type Vertex = [number, number, number];
const section = function([x, radius, bottom, top, cut, z = 0]: Section): Vertex[] {
	const a = z - radius, b = z + radius;
	return [
		[x, top, a + cut], [x, top, b - cut], [x, top - cut, b], [x, bottom + cut, b],
		[x, bottom, b - cut], [x, bottom, a + cut], [x, bottom + cut, a], [x, top - cut, a],
	];
};
const loft = function(frames: Section[]) {
	const vertices: number[] = [];
	const rings = frames.map(section);
	const cap = function(ring: Vertex[], sign: number) {
		const anchor = ring[0];
		if (!anchor) return;
		for (let i = 2; i < ring.length; i++) {
			const a = ring[i - 1], b = ring[i];
			if (a && b) vertices.push(...anchor, ...(sign > 0 ? a : b), ...(sign > 0 ? b : a));
		}
	};
	for (const [k, ring] of rings.entries()) {
		const next = rings[k + 1];
		if (!k) cap(ring, -1);
		if (!next) { cap(ring, 1); break; }
		for (const [i, a] of ring.entries()) {
			const j = (i + 1) % ring.length;
			const b = ring[j], c = next[j], d = next[i];
			if (b && c && d) vertices.push(...a, ...b, ...c, ...a, ...c, ...d);
		}
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
	geometry.computeVertexNormals();
	return geometry;
};

const fixture = function(parent: Object3D, x: number, y: number, z: number) {
	const node = new Object3D();
	node.position.set(x, y, z);
	parent.add(node);
	return node;
};

const tools = function(root: Group) {
	const materials = new Map<number, MeshBasicMaterial>();
	const mesh = function(color: number, geometry: BufferGeometry, x = 0, y = 0, z = 0, lit = false) {
		let paint = materials.get(color);
		if (!paint) {
			paint = new MeshBasicMaterial({ color });
			materials.set(color, paint);
		}
		const shape = new Mesh(geometry, paint);
		if (lit) shape.userData['glow'] = 1;
		shape.position.set(x, y, z);
		root.add(shape);
		return shape;
	};
	const box = function(color: number, x: number, y: number, z: number, w: number, h: number, d: number, lit = false) {
		return mesh(color, new BoxGeometry(w, h, d), x, y, z, lit);
	};
	const disk = function(color: number, x: number, y: number, z: number, r: number, h: number, lit = false) {
		return mesh(color, new CylinderGeometry(r, r, h, 12), x, y, z, lit);
	};
	const tube = function(color: number, rear: number, front: number, y: number, z: number, r: number, r2 = r, lit = false) {
		const tube = mesh(color, new CylinderGeometry(r2, r, front - rear, 10), (rear + front) / 2, y, z, lit);
		tube.rotation.z = -Math.PI / 2;
		return tube;
	};
	const plate = function(color: number, ...frames: Section[]) { return mesh(color, loft(frames)); };
	const dash = function(color: number, x: number, y: number, z: number, dx: number, dz: number, width: number) {
		box(color, x + dx / 2, y + .14, z + dz / 2, Math.hypot(dx, dz), .26, width).rotation.y = -Math.atan2(dz, dx);
	};
	return { mesh, box, disk, tube, plate, dash };
};

// Build one gun and share the baked parts between eight separately trainable
// mounts. The sleeves stay in the mantlet as the twin barrels kick back.
const battery = function(root: Group, p: typeof frontier, ink: Ink) {
	const base = new Group(), slide = new Group();
	const { plate, box, disk, tube } = tools(base);
	disk(p.iron, 0, .4, 0, 11.5, 2);
	disk(p.steel, 0, 1.8, 0, 10, 1.2);
	plate(p.hull, [-11, 6, 2, 8, 1.7], [-6, 10.5, 2, 12, 2.4], [5, 9.5, 2, 10, 2], [9, 7.8, 3, 8, 1]);
	box(p.iron, 3.8, 7, 0, 12, 6, 14);
	box(p.stripe, -5.7, 12.1, 0, 3, .65, 13).rotation.z = -.16;
	const rods = tools(slide);
	for (const z of [-3.7, 3.7]) {
		tube(p.keel, 6, 13, 7, z, 3.5, 2.8);
		rods.tube(p.steel, 7, 25, 7, z, 2.1, 1.6);
		rods.tube(p.iron, 23, 29, 7, z, 2.5, 2.2);
		rods.tube(p.trim, 25, 26.7, 7, z, 2.56);
		rods.tube(p.pit, 28.8, 29.2, 7, z, 1.6);
	}
	bake(base, ink);
	bake(slide, ink);
	const turrets = sides.map(side => mounts.map(x => {
		const pivot = base.clone();
		const recoil = slide.clone();
		pivot.position.set(x, 8, side * 37);
		pivot.add(recoil);
		root.add(pivot);
		const tip = fixture(recoil, 29, 7, 0);
		return { pivot, recoil, tip, side };
	}));
	return turrets;
};

export const createHull = function(hull: number, enemy: boolean, ink: Ink) {
	const p = enemy ? raider : frontier;
	const root = new Group();
	const { plate, mesh, box, disk, tube, dash } = tools(root);
	const heavy = hull >= 2;
	const cutter = hull === 1;
	const dread = hull === 3;
	const flank = heavy ? 44 : 40;
	const engines: Object3D[] = [];
	const engineZ = hull === 0 ? 30 : 33;
	const louvers = function(x: number, y: number, z: number, width: number, n: number) {
		box(p.pit, x, y + .16, z, n * 3.1 + 1, .56, width);
		for (let i = 0; i < n; i++) {
			box(p.steel, x + (i - (n - 1) / 2) * 3.1, y + .85, z, 1.5, 1, width - 2).rotation.z = -.25;
		}
	};
	// Profile below the belt. Deep chamfers turn the underside into one
	// long blue keel, with the side batteries carried on overhanging sponsons.
	plate(p.iron, [-118, 15, -14, 7, 4], [-88, flank - 4, -22, 8, 7],
		[69, flank - 4, -22, 8, 7], [cutter ? 101 : 127, 19, -16, 7, 6], [cutter ? 115 : 144, 7, -7, 7, 3]);
	plate(p.keel, [-109, 18, -20, 1, 5], [-72, 31, -25, 1, 8],
		[83, 31, -25, 1, 8], [cutter ? 105 : 127, 16, -18, 1, 4]);
	plate(p.steel, [-106, 13, -3, 15, 4], [-66, 28, -4, 17, 6], [69, 28, -4, 17, 6], [109, 22, -2, 13, 3]);
	for (const side of sides) {
		const z = side * flank;
		plate(p.keel, [-86, 8, -7, 6, 3, 32 * side], [-74, 13, -11, 7.5, 4, 34 * side],
			[71, 13, -11, 7.5, 4, 34 * side], [92, 6, -5, 7, 2, 32 * side]);
		// Two tiers of lit service corridors cut into the flank.
		for (const x of mounts) {
			plate(p.hull, [x - 16, 6, -5, 8, 2, 35 * side], [x - 12, 11, -7, 8, 3, 38 * side],
				[x + 12, 11, -7, 8, 3, 38 * side], [x + 16, 6, -5, 8, 2, 35 * side]);
			box(p.keel, x, .25, 49 * side, 17, 4, .7);
			for (const shift of [-5, 0, 5]) box(p.lamp, x + shift, .25, 49.5 * side, 3, 1.7, .55, true);
			box(p.steel, x, -12, z - side * 3, 30, 7, 8);
			box(p.iron, x, -12, z + side, 17, 3.5, .5);
			for (const shift of [-5, 0, 5]) box(p.glow, x + shift, -12, z + side * 1.4, 3, 1.3, .55, true);
		}
		for (const x of [-39.5, .5, 40.5]) {
			const reach = heavy ? 20 : 14;
			plate(dread ? p.panel : p.hull, [x - 7, reach - 2, -7, 9, 2, 32 * side],
				[x - 4, reach, -10, 11, 3, 32 * side], [x + 5, reach - 1, -10, 11, 3, 32 * side]);
			box(p.stripe, x + .3, 11.1, 32 * side, 5.4, .4, (reach - 4) * 2);
		}
		box(p.pit, 0, 12, 27.3 * side, 143, 6, 2.4);
		for (let i = -10; i <= 10; i++) {
			box(i % 4 ? p.lamp : p.glow, i * 6.6, 13, 28.6 * side, 4, 1.65, .8, true);
		}
		box(p.trim, -.5, 16, 25.5 * side, 143, 2, 3);
	}
	// A banded drive housing sits over ceramic cooling ribs and a recessed hot bell.
	const drive = function(x: number, z: number) {
		tube(p.iron, x, x + 32, 0, z, 11.2, 8.5);
		tube(p.glow, x - .3, x + 1, 0, z, 9.4, 9.4, true);
		tube(p.glow, x + 13, x + 15.5, 0, z, 10.5, 10.5, true);
		for (const a of [4, 9, 18, 22, 26, 30]) tube(p.steel, x + a, x + a + 2, 0, z, a < 16 ? 11.6 : 11);
		plate(p.iron, [x + 29, 12, -12, 11, 5, z], [x + 52, 16, -15, 17, 6, z], [x + 84, 10, -9, 13, 3, z]);
		plate(p.hull, [x + 32, 13, -11, 13, 4, z], [x + 39, 16, -12, 17, 6, z]);
		plate(p.stripe, [x + 39.1, 16, -12, 17, 6, z], [x + 47, 16, -12, 17, 6, z]);
		plate(p.panel, [x + 47.2, 16, -12, 17, 6, z], [x + 61, 16, -12, 17, 6, z], [x + 79, 10, -6, 13, 4, z]);
		louvers(x + 54, 17, z, 15, 4);
	};
	for (const side of sides) {
		const z = engineZ * side;
		if (cutter || enemy) {
			plate(p.trim, [-144, 1, 1, 4, .5, side * 64], [-108, 10, -6, 6, 2, side * 45], [-78, 8, -4, 6, 2, z]);
			plate(p.hull, [-140, 1, 2, 5, .5, side * 62], [-107, 10, -3, 8, 3, side * 44], [-79, 6, 1, 8, 2, z]);
		} else if (heavy) {
			plate(p.keel, [-132, 10, -5, 4, 2, side * 49], [-102, 14, -10, 7, 3, side * 46], [-69, 6, -7, 6, 3, z]);
			plate(p.hull, [-130, 10, 3, 8, 2, side * 48], [-111, 13, 4, 11, 2, side * 45], [-81, 9, -3, 9, 3, side * 39]);
			box(p.stripe, -112, 10.9, side * 52, 6, .8, 8);
		}
		drive(-150, z);
		if (dread || enemy) {
			plate(p.iron, [-127, 1.4, 1, 26, 1, z], [-111, 3, 0, 21, 2, z], [-98, 3, 0, 13, 2, z]);
		}
	}
	if (heavy) drive(-142, 0);
	else {
		plate(p.keel, [-117, 12, -11, 11, 4], [-93, 19, -16, 12, 6], [-76, 22, -15, 15, 5]);
		louvers(-104, 11.9, 0, 16, 6);
	}
	// The cutter has two scimitar prongs. The freighter carries a square tug
	// bumper, while the dreadnought wears a reinforced double-edged ram.
	for (const side of sides) {
		if (cutter) {
			plate(p.keel, [55, 8, -10, 9, 4, 27 * side], [82, 14, -13, 12, 4, 32 * side],
				[111, 12, -10, 10, 3, 27 * side], [148, 3, -6, 6, 1, 19 * side]);
			plate(p.hull, [70, 7, 0, 12, 3, 32 * side], [84, 12, -6, 15, 4, 34 * side], [97, 12, -5, 15, 3, 31 * side]);
			plate(p.stripe, [97.15, 12, -5, 15, 3, 31 * side], [105, 11, -4, 14, 3, 30 * side]);
			plate(p.panel, [105.2, 11, -4, 14, 3, 30 * side], [150, 2, -2, 8, 1, 18 * side]);
		} else if (heavy) {
			const w = (dread ? 38 : 35) * side;
			plate(p.iron, [61, 8, -12, 9, 4, side * 29], [84, 18, -16, 11, 5, w], [117, 14, -14, 12, 5, side * 27], [140, 5, -8, 7, 2, side * 13]);
			plate(p.hull, [73, 9, -5, 12, 3, side * 34], [83, 16, -13, 16, 5, w], [94, 15, -12, 17, 5, w - side * 3]);
			plate(p.stripe, [94.1, 15, -12, 17, 5, w - side * 3], [103, 14, -12, 17, 5, 31 * side]);
			plate(p.panel, [103.15, 14, -12, 17, 5, 31 * side], [123, 12, -11, 14, 4, (dread ? 18 : 25) * side], [141, 4, -5, 9, 2, 14 * side]);
		}
		if (enemy && !cutter) {
			plate(p.iron, [73, 5, -6, 6, 2, 34 * side], [89, 8, -10, 6, 3, 42 * side], [139, 1, -4, 3, .8, 38 * side]);
			plate(p.panel, [82, 5, 2, 9, 1, 40 * side], [98, 8, 3, 11, 2, 40 * side], [138, 1, 2, 5, .8, 38 * side]);
		}
	}
	const nose = cutter ? 118 : 148;
	const beam = cutter ? 15 : dread ? 22 : 29;
	const edge = nose - 29;
	plate(p.iron, [60, 24, -15, 13, 5], [edge, beam - 2, -18, 13, 6], [nose - 2, 6, -8, 9, 3]);
	plate(p.hull, [65, 26, -6, 17, 6], [edge - 10, beam + 1, -14, 18, 7]);
	plate(p.stripe, [edge - 9.9, beam + 1, -14, 18, 7], [edge, beam, -13, 18, 7]);
	plate(p.panel, [edge + .2, beam, -13, 18, 7], [nose - 9, 16, -7, 16, 5], [nose, 8, -5, 11, 4]);
	// A line of cabins follows the outside chamfer of the gunship's bow,
	// or the lower edge of each wider hull's ramming prongs.
	const cabins = function(x: number, y: number, z: number, slope: number) {
		for (const side of sides) {
			const angle = -side * Math.atan(slope);
			const offset = z * side;
			box(p.keel, x, y, offset, 17, 4.4, 1).rotation.y = angle;
			for (const dx of [-4, 0, 4]) {
				box(p.lamp, x + dx, y, offset + side * (slope * dx + .6), 2.5, 1.9, .9, true).rotation.y = angle;
			}
		}
	};
	if (heavy) {
		const width = dread ? 56 : 53;
		cabins(100.5, -5.5, (width + 41) / 2, (41 - width) / 33);
	} else if (cutter) cabins(124, .5, 33, -17 / 37);
	else cabins(129.1, 4, 22.5, -13 / 19.8);
	const axis = cutter ? 12 : 18;
	plate(p.keel, [104, 9, axis - 6, axis + 2, 2], [111, 11, axis - 6, axis + 4, 3], [119, 9, axis - 5, axis + 3, 2]);

	// Offset bridge with a panoramic belt of windows, a raised pilot house,
	// and a rotating rangefinder clear of the planes of the gun mounts.
	const bridgeX = cutter ? 31 : 40;
	const height = dread ? 10 : cutter ? -3 : 0;
	const bridge = function(bottom: number, top: number, width: number, color: number) {
		const b = bottom + height, t = top + height;
		const chamfer = Math.min(3, (t - b) * .4);
		plate(color,
			[bridgeX - 21, width * .52, b, t, chamfer, -3],
			[bridgeX - 9, width, b, t, chamfer, -3],
			[bridgeX + 11, width, b, t, chamfer, -3],
			[bridgeX + 23, width * .48, b, t, chamfer, -3]);
	};
	bridge(10 - height, 24, 17, p.hull);
	bridge(23, 28, 20, p.trim);
	bridge(27.5, 33.5, 17, p.iron);
	bridge(33, 36, 18.6, p.panel);
	for (const side of sides) {
		if (dread) {
			box(p.keel, bridgeX, 25, -3 + 17 * side, 18, 4.3, .85);
			for (const x of [-6, 0, 6]) box(p.glow, bridgeX + x, 25, -3 + 17.5 * side, 4, 1.75, .75, true);
		}
		for (let k = -1; k <= 2; k++) box(p.lamp, bridgeX + k * 5, 30.3 + height, -3 + 17 * side, 3.5, 2.9, .85, true);
		for (const a of [0, 1, 2]) box(p.glow, bridgeX + 23, 30 + height, -3 + side * (1.5 + a * 2.5), .8, 2.5, 1.8, true);
		box(p.iron, bridgeX - 6, 42 + height, -3 + side * 9, 1, 14, 1);
		box(p.lamp, bridgeX - 6, 49 + height, -3 + side * 9, 1.2, 1.5, 1.2, true);
	}
	disk(p.keel, bridgeX - 6, 36.4 + height, -3, 5.5, 3);
	mesh(p.hull, new SphereGeometry(5, 10, 7), bridgeX - 6, 39 + height, -3);
	box(p.iron, bridgeX + 6, 43 + height, -3, 1.5, 15, 1.5);
	box(p.steel, bridgeX + 6, 44 + height, -3, 1.5, 1, 20);
	box(p.glow, bridgeX + 6, 51 + height, -3, 1.75, 1.8, 1.75, true);

	// Raised forecastle. Keep its face flat so the inset markings read even
	// when the cutter dips toward camera.
	plate(p.panel, [60, 12, 13, 17, 1], [73, 14, 13, 20, 2], [99, 14, 13, 20, 2], [106, 10, 13, 18, 2]);
	if (enemy || dread) {
		for (const x of [77, 85, 93]) {
			dash(p.iron, x, 20, -8, 4, 8, 3);
			dash(p.iron, x, 20, 8, 4, -8, 3);
		}
	} else {
		for (const x of [76, 84]) dash(p.iron, x, 20, -6, 0, 13, 2.3);
		for (const z of [-6, 7]) dash(p.iron, 76, 20, z, 8, 0, 2.4);
		dash(p.iron, 87, 20, -6, 10, 0, 2.5);
		dash(p.iron, 97, 20, -6, -6, 14, 2.6);
	}

	// Ribbed dorsal air intakes and a unique profile for each class.
	plate(p.hull, [-95, 11, 5, 16, 3], [-80, 19, 4, 21, 4], [-69, 19, 4, 21, 4], [-50, 15, 7, 17, 3]);
	louvers(-74, 21, 0, 25, 4);
	switch (hull) {
		case 1:
			plate(p.keel, [-69, 9, 6, 21, 3], [-41, 20, 7, 24, 5], [16, 15, 8, 21, 4]);
			for (const side of sides) {
				plate(p.hull, [-64, 3, 10, 23, 2, side * 7], [-34, 7, 9, 26, 4, side * 12], [16, 5, 8, 23, 3, side * 10]);
			}
			box(p.glow, -22, 23.95, 0, 70, 1.6, 5, true);
			for (let x = -50; x < 13; x += 10) box(p.iron, x, 25, 0, 2, 2.5, 16);
			break;
		case 2:
			for (let i = 0; i < 6; i++) {
				const x = -58 + i * 13;
				plate(i % 3 ? p.stripe : p.hull, [x - 6, 21, 9, 28, 5], [x + 6, 21, 9, 28, 5]);
				for (const d of [-3, 2]) box(p.trim, x + d, 28.2, 0, 1.5, .8, 29);
			}
			break;
		case 3:
			plate(p.panel, [-64, 15, 6, 20, 5], [-52, 23, 8, 28, 5], [15, 23, 8, 28, 6], [32, 10, 9, 22, 4]);
			for (const side of sides) {
				box(p.iron, -19, 28.4, side * 9, 62, 2, 13);
				for (let x = -42; x <= 6; x += 12) {
					disk(p.steel, x, 29.8, side * 9, 5.4, 2);
					disk(p.pit, x, 31, side * 9, 3.8, 1);
				}
			}
			box(p.glow, -21, 28, 0, 54, 1, 2.8, true);
			break;
		default:
			plate(p.hull, [-56, 14, 7, 20, 4], [-39, 20, 7, 24, 4], [9, 20, 7, 24, 4], [31, 11, 7, 20, 4]);
			box(p.stripe, -32, 24.25, 0, 9, .65, 32);
			disk(p.iron, -9, 24.5, 0, 12.3, 1.6);
			disk(p.stripe, -9, 25.55, 0, 10.2, .75);
			disk(p.keel, -9, 26, 0, 8.6, .5);
			// An inlaid compass rose on the surveyor's docking hatch.
			plate(p.panel, [-19, .4, 26, 26.7, .1], [-9, 2.5, 26, 26.7, .15], [1, .4, 26, 26.7, .1]);
			plate(p.panel, [-11.5, .4, 26, 26.9, .1], [-9, 10, 26, 26.9, .15], [-6.5, .4, 26, 26.9, .1]);
	}
	// Scuffed ceramic and rivets where the forecastle meets the steel belt.
	for (const side of sides) {
		for (let j = 0; j < 6; j++) {
			const x = 73 + j * 5;
			dash(j % 2 ? p.rust : p.trim, x, 20, side * 10, (j * 7) % 3 + 1, -side * .55, .7);
		}
		for (const x of [-109, -103, -94]) {
			dash(p.rust, x, 17, side * engineZ + 6, 2, 2, .7);
		}
	}
	bake(root, ink);
	for (const side of sides) engines.push(fixture(root, -150, 0, side * engineZ));
	if (heavy) engines.push(fixture(root, -142, 0, 0));
	for (const engine of engines) engine.rotation.y = Math.PI;

	const accelerator = new Group();
	const gun = tools(accelerator);
	for (const side of sides) {
		const z = side * 3.7;
		gun.box(p.iron, 130, axis, z, 42, 5.5, 5);
		gun.box(p.steel, 143, axis, z, 8, 6, 5.5);
		gun.box(p.glow, 130, axis + 3, z, 41, 1, 2.2, true);
	}
	bake(accelerator, ink);
	root.add(accelerator);
	const rail = fixture(accelerator, 151, axis, 0);

	const radar = new Group();
	const aerial = tools(radar);
	aerial.box(p.iron, 0, 0, 0, 2.6, 2, 18);
	aerial.box(p.stripe, .4, 1.5, 0, 2.5, 1.1, 15);
	bake(radar, ink);
	radar.position.set(bridgeX + 6, 47 + height, -3);
	root.add(radar);

	const turrets = battery(root, p, ink);
	const muzzles = turrets.map(row => row.map(gun => gun.tip));
	const pose = function(bearing: number, recoil: readonly number[], side: number, railKick: number, time: number, range = 700) {
		accelerator.position.x = -4 * railKick;
		radar.rotation.y = time * .87;
		const x = Math.cos(bearing) * range, z = Math.sin(bearing) * range;
		for (const row of turrets) {
			for (const [i, gun] of row.entries()) {
				const rest = gun.side * Math.PI / 2;
				// Converge the four bores on the same point, returning them
				// to beam position as the target crosses the bow or stern.
				const offset = gun.pivot.position;
				const sweep = Math.atan2(gun.side * (offset.x - x), gun.side * (z - offset.z));
				const engage = Math.max(0, Math.min(1, gun.side * Math.sin(bearing) * 4));
				gun.pivot.rotation.y = -rest - engage * Math.max(-.96, Math.min(.96, sweep));
				gun.recoil.position.x = gun.side === side ? -5 * (recoil[i] ?? 0) : 0;
			}
		}
	};
	pose(0, [], 0, 0, 0);
	return { root, muzzles, rail, engines, pose };
};
