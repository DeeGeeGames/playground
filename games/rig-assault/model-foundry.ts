import {
	BufferGeometry, CanvasTexture, Color, Euler, Float32BufferAttribute,
	Object3D, SRGBColorSpace, Vector3, type Mesh, type Texture,
} from 'three';
import { weatheredPaint } from './model-wear';

export const muzzle = function (parent: Object3D, x: number, y: number, z: number) {
	const tip = new Object3D();
	tip.position.set(x, y, z);
	parent.add(tip);
	return tip;
};

export const iron = 0x454c50, dark = 0x252b2f, rubber = 0x141b20, steel = 0x8b9290;
export const ivory = 0xe1deca, orange = 0xff8f29, glass = 0x5dbacf;
export const sides = [-1, 1] as const;
export const livery = function (enemy: boolean) {
	return enemy
		? { paint: 0xa24232, trim: 0x71312b, band: 0xe9b78c, light: 0xff5632 }
		: { paint: 0x5a8198, trim: 0x3a5262, band: ivory, light: 0x59faff };
};
export type Paint = ReturnType<typeof livery>;

const surfaces = [
	'metal', 'armor', 'grate', 'glass', 'signal', 'stripe', 'tread', 'fan',
	'roundel', 'hazard', 'indicator', 'hub', '72', '13', '04', '39',
] as const;
type Surface = typeof surfaces[number] | 'plate' | 'matte';

// Texture coordinates follow each individual plate, including moving armor and joints.
// Draw the wear, inspection covers, and unit stencils once for the whole motor pool.
export const finish = function (noise: Texture) {
	const sheet = document.createElement('canvas');
	sheet.width = sheet.height = 1024;
	const ctx = sheet.getContext('2d');
	if (!ctx) throw new Error('Unable to paint armor');
	let seed = 17751;
	const rand = function () {
		seed = Math.imul(seed, 16807) >>> 0;
		return seed / 4294967296;
	};
	for (const [i, face] of surfaces.entries()) {
		ctx.save();
		ctx.translate(i % 4 * 256, Math.floor(i / 4) * 256);
		ctx.beginPath();
		ctx.rect(0, 0, 256, 256);
		ctx.clip();
		const fill = function (color: string, x: number, y: number, w: number, h: number) {
			ctx.fillStyle = color;
			ctx.fillRect(x, y, w, h);
		};
		const disc = function (color: string, x: number, y: number, r: number) {
			ctx.fillStyle = color;
			ctx.beginPath();
			ctx.arc(x, y, r, 0, Math.PI * 2);
			ctx.fill();
		};
		const highlight = ctx.createLinearGradient(65, 0, 115, 256);
		highlight.addColorStop(0, '#ffffff');
		highlight.addColorStop(.72, '#e4e1dc');
		highlight.addColorStop(1, '#b8b5ae');
		ctx.fillStyle = highlight;
		ctx.fillRect(0, 0, 256, 256);
		if (face === 'armor' || face === 'stripe') {
			if (face === 'stripe') {
				fill('#323232', 0, 82, 256, 4);
				fill('#525252', 0, 105, 256, 63);
			}
			ctx.strokeStyle = '#25282bc2';
			ctx.lineWidth = 3;
			ctx.strokeRect(14, 14, 228, 228);
			for (const x of [27, 229]) for (const y of [27, 229]) {
				const runoff = ctx.createLinearGradient(x, y, x + 1, y + 72);
				runoff.addColorStop(0, '#2e1b10af');
				runoff.addColorStop(1, '#58351300');
				ctx.fillStyle = runoff;
				ctx.fillRect(x - 4, y, 8, 72);
				disc('#333432', x, y, 7);
				disc('#c3c4bf', x, y + 1, 4);
				fill('#5c5c5a', x - 3, y, 6, 2);
			}
		} else if (face === 'grate' || face === 'tread') {
			fill('#212328', 6, 6, 244, 244);
			for (let j = 8; j < 247; j += face === 'grate' ? 15 : 30) {
				fill('#bababa', 9, j, 238, 3);
				fill('#7e7e7e', 9, j + 3, 238, face === 'grate' ? 7 : 18);
			}
			for (const x of [2, 122, 244]) fill('#909090', x, 0, 10, 256);
		} else if (face === 'glass') {
			const sky = ctx.createLinearGradient(0, 0, 0, 256);
			sky.addColorStop(0, '#3d556c');
			sky.addColorStop(.4, '#e7ffff');
			sky.addColorStop(.46, '#717b7d');
			sky.addColorStop(1, '#192332');
			ctx.fillStyle = sky;
			ctx.fillRect(0, 0, 256, 256);
			for (let j = 0; j < 13; j++) fill('#343b4660', j * 23, 118 - rand() * 30, 25, 75);
			ctx.save();
			ctx.transform(1, 0, -.58, 1, 88, 0);
			fill('#ffffff5c', 3, 0, 46, 256);
			fill('#ffffff36', 55, 0, 7, 256);
			ctx.restore();
		} else if (face === 'hub') {
			// Recessed bearing cap with a ring of fasteners around the axle.
			disc('#484542', 128, 128, 109);
			disc('#cbc9bf', 128, 131, 98);
			disc('#8e8983', 128, 128, 94);
			disc('#403d39', 128, 128, 52);
			disc('#bcbab3', 128, 125, 43);
			for (let j = 0; j < 8; j++) {
				const x = 128 + 74 * Math.cos(j * Math.PI / 4), y = 128 + 74 * Math.sin(j * Math.PI / 4);
				disc('#302d29', x, y, 13);
				disc('#e8e5dd', x, y - 2, 8);
			}
		} else if (face === 'fan') {
			for (const r of [124, 112, 103, 87]) disc(r === 124 || r === 103 ? '#333538' : '#979998', 128, 128, r);
			disc('#0c0d11', 128, 128, 93);
			ctx.save();
			ctx.translate(128, 128);
			for (let j = 0; j < 10; j++) {
				ctx.rotate(Math.PI / 5);
				fill('#676967', 7, 0, 79, 15);
				fill('#979995', 7, 0, 79, 3);
			}
			disc('#454445', 0, 0, 34);
			disc('#bbbbbb', 0, 0, 20);
			ctx.restore();
		} else if (face === 'roundel' || face === 'hazard') {
			ctx.save();
			ctx.transform(1, 0, -.42, 1, 56, 0);
			const step = face === 'hazard' ? 64 : 86;
			for (let j = -step; j < 352; j += step) fill('#1e252b', j, 0, step * .55, 256);
			ctx.restore();
		} else if (face === 'signal') {
			// Inset lenses with a bright core and a recessed rim.
			fill('#303437', 0, 0, 256, 256);
			const lens = ctx.createLinearGradient(0, 17, 0, 239);
			lens.addColorStop(0, '#969a99');
			lens.addColorStop(.35, '#ffffff');
			lens.addColorStop(.72, '#e4e7e6');
			lens.addColorStop(1, '#6c7478');
			ctx.fillStyle = lens;
			ctx.fillRect(15, 17, 226, 222);
			for (let j = 28; j < 238; j += 24) fill('#1416184a', j, 18, 3, 220);
		} else if (face !== 'metal' && face !== 'indicator') {
			fill('#20262a', 0, 0, 256, 256);
			ctx.fillStyle = '#fff';
			ctx.font = '900 194px sans-serif';
			ctx.textAlign = 'center';
			ctx.fillText(face, 128, 198, 209);
			fill('#20262a', 0, 125, 256, 6);
			fill('#fff', 32, 211, 192, 6);
		}
		if (face !== 'signal' && face !== 'indicator') {
			// Oil trails pool along seams. Use the same atlas at every distance so
			// the fine damage resolves to a quiet, mottled finish in the map view.
			for (let j = 0; j < 84; j++) {
				const x = rand() * 256;
				const y = rand() * 192;
				fill('#492f1715', x, y, rand() * 7, rand() * 74);
				fill('#fffaf324', x, y, rand() * 26, 1.8);
			}
			for (let j = 0; j < 3500; j++) {
				const x = rand() * 256, y = rand() * 256;
				const edge = Math.min(x, y, 256 - x, 256 - y) < 12;
				const ink = rand() < .46;
				fill(ink ? edge ? '#422717b0' : '#24171241' : edge ? '#ffffffac' : '#ffffff29',
					x, y, rand() * 3.5, j % 31 ? rand() * 3 : rand() * 24);
			}
		}
		ctx.restore();
	}
	const map = new CanvasTexture(sheet);
	map.colorSpace = SRGBColorSpace;
	map.anisotropy = 4;
	const paint = weatheredPaint(map, noise, 1);
	const charred = weatheredPaint(map, noise, 1);
	charred.color.setHex(0x675d56);
	charred.specular.setHex(0x151312);
	const interior = weatheredPaint(map, noise, 12);
	interior.emissive.setHex(0x050709);
	paint.addEventListener('dispose', function () { map.dispose(); });
	return { paint, charred, interior };
};

type Point = [x: number, y: number, z: number];
type Row = [y: number, width: number, depth: number, z?: number, x?: number, cut?: number];
type Rotation = [pitch: number, yaw?: number, roll?: number];
const axes = { x: new Euler(0, 0, -Math.PI / 2), y: new Euler(), z: new Euler(Math.PI / 2, 0, 0) };

// Batch all of a joint's rigid parts into a single indexed draw.
export class Foundry {
	private readonly positions: number[] = [];
	private readonly colors: number[] = [];
	private readonly uv: number[] = [];
	private readonly indices: number[] = [];
	private readonly finish: number[] = [];
	private readonly tint = new Color();
	private dust = { bottom: 0, top: 0 };
	wearOffset = 0;

	constructor(private readonly minSegments = 6) {}

	// The dust line follows the moving part, even when a foot lifts off the ground.
	dustLine(bottom: number, top: number) {
		this.dust = { bottom, top };
	}

	private face(points: Vector3[], color: number, face: Surface, shade = 1, cap = false) {
		const first = this.positions.length / 3;
		// The indicator tile has a clean gradient without rivets or paint chips.
		const index = surfaces.indexOf(face === 'matte' ? 'indicator' : face === 'plate' ? 'armor' : face);
		const lit = face === 'signal' || face === 'indicator';
		const wear = lit || face === 'glass' || color === glass ? 0 : face === 'matte' ? .16
			: color === rubber ? .45 : face === 'metal' ? .8 : 1;
		const gloss = face === 'glass' ? 1 : color === rubber || face === 'tread' || face === 'matte' ? .04
			: color === steel ? .64 : face === 'metal' ? .34 : .18;
		const { bottom, top } = this.dust;
		this.tint.setHex(color).multiplyScalar(lit ? 3.2 : shade);
		let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
		let minY = Infinity, maxY = -Infinity;
		if (cap) for (const v of points) {
			minX = Math.min(minX, v.x);
			maxX = Math.max(maxX, v.x);
			minZ = Math.min(minZ, v.z);
			maxZ = Math.max(maxZ, v.z);
			minY = Math.min(minY, v.y);
			maxY = Math.max(maxY, v.y);
		}
		const width = maxX - minX, depth = maxZ - minZ, height = maxY - minY;
		for (const [i, point] of points.entries()) {
			const u = !cap ? (i < 2 ? 1 : 0) : width < .0001 ? (point.y - minY) / height : (point.x - minX) / width;
			const v = !cap ? (i === 1 || i === 2 ? 0 : 1) : depth < .0001 ? (point.y - minY) / height : (point.z - minZ) / depth;
			const t = face === 'matte' ? .2 + v * .3 : .025 + v * .95;
			this.uv.push((index % 4 + .025 + u * .95) / 4, 1 - (Math.floor(index / 4) + t) / 4);
			this.positions.push(point.x, point.y, point.z);
			this.colors.push(this.tint.r, this.tint.g, this.tint.b);
			const dust = top > bottom ? Math.min(1, Math.max(0, (top - point.y) / (top - bottom))) : 0;
			this.finish.push(wear, gloss, dust, this.wearOffset);
			if (i >= 2) this.indices.push(first, first + i - 1, first + i);
		}
	}

	private sweep(rings: Vector3[][], color: number, face: Surface, chamfer = false, cap: Surface = 'metal') {
		let prev: Vector3[] | undefined;
		for (const ring of rings) {
			if (!prev) this.face(ring, color, cap, .66, true);
			else for (const [i, v] of ring.entries()) {
				const j = (i + 1) % ring.length;
				const a = prev[i], b = prev[j], c = ring[j];
				if (a && b && c) {
					const bevel = chamfer && i % 2 === 1;
					this.face([a, v, c, b], color, bevel ? 'metal' : face, bevel ? 1.12 : 1);
				}
			}
			prev = ring;
		}
		if (prev) this.face(prev.reverse(), color, cap, 1.05, true);
	}

	// Elliptical sections keep fabric and other soft shapes free of armor bevels.
	oval(color: number, [x, y, z]: Point, rows: Row[], face: Surface = 'matte') {
		const rings = rows.map(function ([h, width, depth, dz = 0, dx = 0]) {
			return Array.from({ length: 12 }, function (_, i) {
				const angle = (i + .5) * Math.PI / 6;
				return new Vector3(x + dx + width * .5 * Math.cos(angle), y + h, z + dz + depth * .5 * Math.sin(angle));
			});
		});
		this.sweep(rings, color, face, false, face);
	}

	// Sweeping a clipped rectangle lets us offset centers and change taper on each plate.
	hull(color: number, [x, y, z]: Point, rows: Row[], face: Surface = 'armor', [rx, ry, rz]: Rotation = [0], cap: Surface = 'plate') {
		const rotation = new Euler(rx, ry, rz);
		const rings = rows.map(function ([h, width, depth, dz = 0, dx = 0, cut = .17]) {
			const a = width / 2, b = depth / 2, c = Math.min(width, depth) * cut;
			const point = function (u: number, v: number) {
				const p = new Vector3(u + dx, h, v + dz).applyEuler(rotation);
				return p.set(x + p.x, y + p.y, z + p.z);
			};
			return [
				point(-a + c, -b), point(a - c, -b), point(a, -b + c), point(a, b - c),
				point(a - c, b), point(-a + c, b), point(-a, b - c), point(-a, -b + c),
			];
		});
		this.sweep(rings, color, face, face !== 'matte', face === 'matte' ? face : cap);
	}

	box(color: number, [x, y, z]: Point, [w, h, d]: Point, face: Surface = 'metal', [rx, ry, rz]: Rotation = [0], cap: Surface = face) {
		const rotation = new Euler(rx, ry, rz);
		const rings = sides.map(function (s) {
			return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(function ([u, v]) {
				const p = new Vector3(u * w / 2, s * h / 2, v * d / 2).applyEuler(rotation);
				return p.set(x + p.x, y + p.y, z + p.z);
			});
		});
		this.sweep(rings, color, face, false, cap);
	}

	tube(color: number, [x, y, z]: Point, r: number, length: number, axis: keyof typeof axes = 'y', tip = r) {
		const count = Math.max(this.minSegments, r < .16 ? 6 : 10);
		this.sweep(sides.map(function (s) {
			return Array.from({ length: count }, function (_, i) {
				const angle = (i + .5) * Math.PI * 2 / count;
				const radius = s < 0 ? r : tip;
				const p = new Vector3(radius * Math.cos(angle), s * length / 2, radius * Math.sin(angle)).applyEuler(axes[axis]);
				return p.set(x + p.x, y + p.y, z + p.z);
			});
		}), color, 'metal', false, axis === 'x' && color === steel && r >= .16 ? 'hub' : 'metal');
	}

	geometry() {
		const geo = new BufferGeometry();
		geo.setIndex(this.indices);
		geo.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
		geo.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
		geo.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
		geo.setAttribute('finish', new Float32BufferAttribute(this.finish, 4));
		geo.computeVertexNormals();
		geo.computeBoundingSphere();
		return geo;
	}
}

export type Piece = (name: string, build: (batch: Foundry) => void, minSegments?: number) => Mesh;
