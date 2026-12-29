import * as T from 'three';
import type { Block } from './maps';
import { atmosphere, exhaust, gritTexture, weathered } from './terrain-materials';

const palettes = [
	{
		sky: 0x556773, horizon: 0xe3d7bd, sun: 0xffecd8, haze: 0xb8aca0,
		rock: 0x8f6954, ridge: 0xac8c6e, cliff: 0x7e5b4a, sand: '#b69d7d', grit: '#4d3e37',
		road: '#766d62', paint: '#bfae88', steel: 0x4c5150, panel: 0x9e9a86, accent: 0xb78949,
		ambient: 0xcccccf, bounce: 0x98877e,
	},
	{
		sky: 0x40536a, horizon: 0xccd4d2, sun: 0xf2fcff, haze: 0xb7c2cc,
		rock: 0x698091, ridge: 0xc6d9de, cliff: 0x536775, sand: '#bbcad2', grit: '#495560',
		road: '#737e89', paint: '#c9caca', steel: 0x3f4852, panel: 0x8d9da3, accent: 0xaf682c,
		ambient: 0xc6d7e4, bounce: 0x959ea9,
	},
	{
		sky: 0x3a3641, horizon: 0xd78764, sun: 0xffbf96, haze: 0x916460,
		rock: 0x544a4a, ridge: 0x695855, cliff: 0x403a3c, sand: '#746764', grit: '#302b2b',
		road: '#4d4749', paint: '#bba389', steel: 0x343134, panel: 0x90847b, accent: 0xb05b32,
		ambient: 0xc5b5b8, bounce: 0xb18d84,
	},
] as const;
type Palette = typeof palettes[number];
type Point = [x: number, y: number, z: number];
type Random = () => number;
const tau = Math.PI * 2;

// Paint the entire mine floor in map coordinates, including service roads and worn striping.
const ground = function (p: Palette, index: number, random: Random, noise: T.Texture) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 2048;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Cannot draw the arena surface');
	ctx.translate(1024, 1024);
	ctx.scale(8, 8);
	ctx.fillStyle = p.sand;
	ctx.fillRect(-128, -128, 256, 256);
	const rubble = function (count: number, size: number) {
		for (let i = 0; i < count; i++) {
			const x = random() * 256 - 128, z = random() * 256 - 128;
			const w = size * (.1 + random()), d = w * (.1 + .5 * random());
			ctx.fillStyle = random() < .5 ? p.grit : p.paint;
			ctx.globalAlpha = .04 + random() * (size > 2 ? .08 : .24);
			ctx.beginPath();
			ctx.moveTo(x, z);
			ctx.lineTo(x + w, z + random() * d);
			ctx.lineTo(x + w * random(), z + d);
			ctx.lineTo(x - w * random(), z + d * .6);
			ctx.fill();
		}
		ctx.globalAlpha = 1;
	};
	rubble(1400, 13);
	const road = function (x: number, z: number, angle: number, length: number, width: number) {
		ctx.save();
		ctx.translate(x, z);
		ctx.rotate(angle);
		ctx.fillStyle = p.road;
		ctx.fillRect(-width / 2, -length / 2, width, length);
		for (const side of [-1, 1]) {
			ctx.fillStyle = p.grit;
			ctx.fillRect(side * width * .5 - .32, -length / 2, .64, length);
			ctx.fillStyle = p.paint;
			ctx.fillRect(side * (width * .5 - 1), -length / 2, .2, length);
			ctx.globalAlpha = .24;
			ctx.fillStyle = p.sand;
			ctx.fillRect(side * 2.2, -length / 2, .95, length);
			ctx.globalAlpha = 1;
		}
		for (let i = -length / 2; i < length / 2; i += 10) {
			ctx.fillStyle = p.paint;
			ctx.fillRect(-.13, i, .26, 3);
			ctx.fillStyle = p.grit;
			ctx.fillRect(-width / 2, i, width, .11);
			ctx.fillStyle = p.road;
			for (let j = 0; j < 18; j++) {
				ctx.fillRect(random() * .6 - .3, i + random() * 3, random() * .4, random() * .5);
			}
		}
		ctx.restore();
	};
	if (index === 0) {
		road(-45, 0, .09, 224, 10);
		road(35, 0, -.28, 226, 10);
		road(0, 16, 1.62, 226, 14);
	} else if (index === 1) {
		for (const x of [-35, 0, 35]) road(x, 0, 0, 224, 12);
		for (const z of [-63, -28, 32, 62]) road(0, z, Math.PI / 2, 224, 11);
	} else {
		for (const direction of [-1, 1]) road(0, 0, direction * .83, 314, 10);
	}
	for (const z of [-78, 0, 78]) {
		ctx.save();
		ctx.translate(0, z);
		ctx.fillStyle = p.road;
		ctx.beginPath();
		ctx.arc(0, 0, 10, 0, tau);
		ctx.fill();
		ctx.lineWidth = .35;
		ctx.strokeStyle = p.paint;
		ctx.setLineDash([3, .4]);
		ctx.beginPath();
		ctx.arc(0, 0, 8.65, 0, tau);
		ctx.stroke();
		ctx.fillStyle = p.paint;
		ctx.textAlign = 'center';
		ctx.font = 'bold 4px monospace';
		ctx.fillText('0' + (2 + z / 78), 0, 1.45);
		ctx.restore();
	}
	ctx.strokeStyle = p.grit;
	ctx.globalAlpha = .46;
	ctx.lineWidth = .13;
	for (let i = 0; i < 150; i++) {
		let x = random() * 212 - 106, z = random() * 212 - 106;
		ctx.beginPath();
		ctx.moveTo(x, z);
		for (let j = 0; j < 6; j++) {
			x += random() * 2.5 - 1;
			z += random() * 2;
			ctx.lineTo(x, z);
		}
		ctx.stroke();
	}
	// Repeated traffic and blast craters overlap the painted lines.
	ctx.fillStyle = p.grit;
	for (let i = 0; i < 35; i++) {
		ctx.save();
		ctx.translate(random() * 190 - 95, random() * 190 - 95);
		ctx.rotate(random() * tau);
		for (let j = 0; j < 90; j++) {
			ctx.translate(0, .47);
			ctx.rotate(.012 * Math.sin(i));
			ctx.globalAlpha = random() * .38;
			for (const side of [-1, 1]) {
				ctx.fillRect(side * 1.4 - .36, 0, .72, .21);
				ctx.fillRect(side * 1.4 - .18, 0, .36, .38);
			}
		}
		ctx.restore();
	}
	for (let i = 0; i < 42; i++) {
		const x = random() * 200 - 100, y = random() * 200 - 100, size = 2 + random() * 5;
		const soot = ctx.createRadialGradient(x, y, .3, x, y, size);
		soot.addColorStop(0, '#151312');
		soot.addColorStop(.46, '#251d1ab8');
		soot.addColorStop(1, '#251d1a00');
		ctx.fillStyle = soot;
		ctx.fillRect(x - size, y - size, size * 2, size * 2);
	}
	rubble(14000, .8);
	for (let i = 0; i < 4; i++) {
		ctx.fillStyle = p.road;
		ctx.fillRect(-101, 98.5, 202, 3);
		ctx.fillStyle = '#c69745';
		for (let j = -100; j < 100; j += 4) {
			ctx.beginPath();
			ctx.moveTo(j, 99);
			ctx.lineTo(j + 2, 99);
			ctx.lineTo(j + 3, 101);
			ctx.lineTo(j + 1, 101);
			ctx.fill();
		}
		ctx.rotate(Math.PI / 2);
	}
	const texture = new T.CanvasTexture(canvas);
	texture.colorSpace = T.SRGBColorSpace;
	texture.anisotropy = 4;
	const floor = new T.Mesh(new T.PlaneGeometry(256, 256), weathered(noise, 'ground', texture));
	floor.rotation.x = -Math.PI / 2;
	floor.receiveShadow = true;
	return floor;
};

// Bake flat-shaded parts into a single geometry per destructible object.
class Assembly {
	private readonly positions: number[] = [];
	private readonly colors: number[] = [];

	private triangle(a: Point, b: Point, c: Point, color: T.Color) {
		this.positions.push(...a, ...b, ...c);
		for (let i = 0; i < 3; i++) this.colors.push(color.r, color.g, color.b);
	}

	private join(base: readonly Point[], top: readonly Point[], tint: number, cap?: Point) {
		const color = new T.Color(tint);
		for (const [i, a] of base.entries()) {
			const next = (i + 1) % base.length;
			const b = base[next], c = top[next], d = top[i];
			if (!b || !c || !d) continue;
			this.triangle(a, d, c, color);
			this.triangle(a, c, b, color);
			if (cap) this.triangle(cap, c, d, color);
		}
	}

	box(tint: number, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0) {
		const point = function (sx: number, sy: number, sz: number): Point {
			return [
				x + (sx * w * Math.cos(roll) - sy * h * Math.sin(roll)) / 2,
				y + (sy * h * Math.cos(roll) + sx * w * Math.sin(roll)) / 2,
				z + sz * d / 2,
			];
		};
		const ring = (s: number) => [point(-1, s, -1), point(1, s, -1), point(1, s, 1), point(-1, s, 1)] as const;
		const bottom = ring(-1), top = ring(1), color = new T.Color(tint);
		this.join(bottom, top, tint);
		this.triangle(bottom[0], bottom[1], bottom[2], color);
		this.triangle(bottom[0], bottom[2], bottom[3], color);
		this.triangle(top[0], top[2], top[1], color);
		this.triangle(top[0], top[3], top[2], color);
	}

	drum(tint: number, x: number, y: number, z: number, radius: number, h: number, top = radius) {
		const sides = radius < 1 ? 6 : 12;
		const ring = (r: number, height: number) => Array.from({ length: sides }, function (_, i): Point {
			return [x + Math.cos(i * tau / sides) * r, height, z + Math.sin(i * tau / sides) * r];
		});
		this.join(ring(radius, y), ring(top, y + h), tint, [x, y + h, z]);
	}

	mesa(p: Palette, x: number, z: number, w: number, h: number, d: number, random: Random, peak = .87) {
		// A fractured sandstone profile. The taper is gentler on playable outcrops
		// to keep the rock near its collision bounds.
		const near = Math.max(Math.abs(x), Math.abs(z)) < 100;
		const layers = near ? 8 : h < 8 ? 2 : 4;
		const drift = near ? 0 : (random() - .5) * .44;
		const phase = random() * tau;
		const ring = function (t: number) {
			const scale = 1 - (1 - peak) * t;
			return Array.from({ length: near ? 18 : 10 }, function (_, i): Point {
				const angle = phase + tau * i / (near ? 18 : 10);
				const jitter = near ? .105 : .27;
				const axis = function (v: number) {
					const f = near ? Math.sign(v) * Math.abs(v) ** .36 : v;
					return f * (scale - random() * jitter * scale);
				};
				return [
					x + (axis(Math.cos(angle)) + drift * t) * w / 2,
					h * (t - (near ? .095 : .19) * random()),
					z + axis(Math.sin(angle)) * d / 2,
				];
			});
		};
		let base = ring(0);
		for (let i = 1; i <= layers; i++) {
			const top = ring(i / layers);
			const tint = i === layers ? p.ridge : random() > .7 || i === 1 ? p.cliff : p.rock;
			this.join(base, top, tint, i === layers ? [x + drift * w / 2, h, z] : undefined);
			base = top;
		}
	}

	mesh(material: T.Material) {
		const geo = new T.BufferGeometry();
		geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
		geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
		geo.computeVertexNormals();
		return new T.Mesh(geo, material);
	}
}

const structure = function (b: Block, p: Palette, random: Random) {
	const a = new Assembly();
	const { x, z, w, d, h } = b;
	if (b.kind === 'rock') {
		a.mesa(p, x, z, w, h, d, random);
		for (let i = 0; i < 12; i++) {
			const angle = tau * i / 12;
			const size = 1.15 + random() * 2.4;
			a.drum(p.cliff, x + (w - 2) * Math.cos(angle) / 2, 0, z + (d - 2) * Math.sin(angle) / 2, size * .57, size * random(), size * .32);
		}
	} else if (b.kind === 'fuel') {
		a.drum(0x302e2c, x, 0, z, 3, .8);
		a.drum(0xba3926, x, .8, z, 2.75, 5.4);
		a.drum(0x67322a, x, 6.2, z, 2.77, .8, 1.8);
		for (const y of [.7, 1.8, 5.2, 6.1]) a.drum(0x55534f, x, y, z, 2.86, .12);
		a.drum(p.steel, x, 6.96, z, .72, .09);
		for (const side of [-1, 1]) {
			a.drum(p.steel, x + side * .49, .3, z - 2.84, .056, 6.6);
			a.drum(p.steel, x + side * 1.83, .3, z + 2.1, .14, 6);
		}
		for (let y = .66; y < 6.6; y += .53) a.box(p.panel, x, y, z - 2.84, 1, .08, .08);
		for (const y of [1.2, 5.45]) a.drum(0xd5c99c, x, y, z, 2.8, .43);
		for (const s of [-1, 1]) {
			a.box(0xe7d8af, x, 3.5, z + s * 2.75, 1.45, 1.45, .05, Math.PI / 4);
			a.box(0xe7d8af, x + s * 2.75, 3.5, z, .05, 1.6, 1.6);
			for (const y of [3.09, 3.67]) {
				const height = y < 3.5 ? .2 : .67;
				a.box(0x282521, x, y, z + s * 2.8, .23, height, .05);
				a.box(0x282521, x + s * 2.8, y, z, .05, height, .23);
			}
		}
	} else if (b.kind === 'tower') {
		a.box(p.steel, x, 1, z, w, 2, d);
		a.box(p.steel, x, h / 2, z, w - 2, h - 1, d - 2);
		for (const s of [-1, 1]) {
			for (const t of [-1, 1]) {
				a.box(p.panel, x + s * 5, h * .42, z + t * 5, 2, h * .84, 2);
				a.box(p.accent, x + s * 5, h * .72, z + t * 5, 2.1, 1.15, 2.1);
			}
			for (const i of [-2.5, 0, 2.5]) {
				a.box(p.panel, x + i, h * .42, z + s * 5, 2.22, h * .46, .65);
				a.box(p.panel, x + s * 5, h * .42, z + i, .65, h * .46, 2.22);
				a.box(p.steel, x + i, h * .27, z + s * 5.35, 1.45, .6, .1);
				a.box(p.steel, x + s * 5.35, h * .27, z + i, .1, .6, 1.45);
			}
			for (const height of [.06, .17, .64]) {
				a.box(0x383737, x, height * h, z + s * 5.52, 11.83, .22, .29);
				a.box(0x383737, x + s * 5.52, height * h, z, .29, .22, 11.83);
			}
			for (const dx of [-3.97, -3.43, 3.97]) {
				a.drum(p.steel, x + dx, 0, z + s * 5.61, .18, h * .73);
				for (const y of [.18, .33, .62]) a.box(p.panel, x + dx, y * h, z + s * 5.61, .47, .13, .47);
			}
			a.box(0x222729, x + s * 5.37, h * .4, z, .15, 2.4, 5.9);
			for (let i = -3; i <= 3; i++) {
				a.box(p.steel, x + s * 5.5, h * .4 + i * .35, z, .31, .17, 5.87);
			}
			a.box(p.accent, x, h * .59, z + s * 5.36, 8, .43, .12);
			a.box(p.accent, x + s * 5.36, h * .59, z, .12, .43, 8);
			for (let i = -3; i <= 3; i++) {
				const glass = random() < .16 ? 0xe7ba74 : 0x495c5f;
				a.box(glass, x + i, h - 2.2, z + s * 5, .78, .68, .1);
				a.box(glass, x + s * 5, h - 2.2, z + i, .1, .68, .78);
			}
		}
		a.box(p.accent, x, h - 1.23, z, w, .64, d);
		a.box(p.panel, x, h - .77, z, w, .28, d);
		a.box(p.steel, x, h - .3, z, 7, .6, 6);
		for (const s of [-1, 1]) {
			a.box(p.steel, x, h + .1, z + s * 5.78, 11.6, .08, .08);
			for (let i = -5; i <= 5; i += 2) a.box(p.steel, x + i, h - .25, z + s * 5.78, .08, .72, .08);
			a.drum(0x303438, x + s * 1.75, h, z, 1.33, .13);
			for (let i = -2; i <= 2; i++) a.box(p.steel, x + s * 1.75, h + .14, z + i * .46, 2.25, .08, .14);
		}
	} else {
		a.box(p.steel, x, 2.85, z, w - .3, 5.7, d - .3);
		a.box(p.panel, x, 5.75, z, w, .5, d);
		for (const i of [-6, 0, 6]) {
			const dx = w > d ? i : 0, dz = w > d ? 0 : i;
			a.box(p.steel, x + dx, 6, z + dz, 3.2, .08, 3.2);
			a.drum(p.panel, x + dx, 6.05, z + dz, 1.16, .08);
		}
		for (const s of [-1, 1]) {
			a.box(0x282928, x, 2.42, z + s * d / 2, 5.27, 4.86, .2);
			a.box(0x282928, x + s * w / 2, 2.42, z, .2, 4.86, 5.27);
			for (let i = 0; i < 12; i++) {
				a.box(p.steel, x, .22 + i * .35, z + s * (d / 2 + .1), 5.1, .27, .09);
				a.box(p.steel, x + s * (w / 2 + .1), .22 + i * .35, z, .09, .27, 5.1);
			}
			a.box(p.accent, x, 4.5, z + s * d / 2, w - .4, .57, .36);
			a.box(p.accent, x + s * w / 2, 4.5, z, .36, .57, d - .4);
			for (let i = .5; i < w; i += 2) a.box(p.panel, x - w / 2 + i, 2.7, z + s * (d / 2 - .1), .2, 5.4, .25);
			for (let i = .5; i < d; i += 2) a.box(p.panel, x + s * (w / 2 - .1), 2.7, z - d / 2 + i, .25, 5.4, .2);
		}
	}
	return a;
};

const skyline = function (p: Palette, index: number, random: Random, stacks: Point[]) {
	const a = new Assembly();
	const mill = function (x: number, z: number, height: number) {
		a.box(p.steel, x, 5, z, 31, 10, 13);
		a.box(p.panel, x, 11, z, 20, 3, 12.8);
		a.box(p.steel, x, 15, z, 8, 5.5, 9);
		a.drum(p.steel, x, 17, z, 3.7, height - 17, 2.4);
		for (const y of [height * .72, height * .88, height]) a.drum(p.accent, x, y, z, 3.3, 1.26);
		stacks.push([x, height, z]);
		for (const s of [-1, 1]) {
			a.drum(p.panel, x + s * 7.2, 0, z, 1.2, height * .78, .86);
			a.box(p.steel, x + s * 4.5, height * .57, z, 8.5, 1, 2.4);
			a.box(p.steel, x + s * 4.5, height * .67, z, 8.5, 1, 2.4);
			a.box(p.panel, x + s * 6, 15, z + 2, .36, 17, .36);
			a.box(p.steel, x + s * 12, 15, z + 2, .45, 15, .45);
			for (let i = 0; i < 3; i++) a.box(p.steel, x + s * 9, 11 + i * 4.5, z + 2, .37, 7.65, .37, .9 * (i % 2 ? -1 : 1));
		}
	};
	// Keep scenery outside the camera's travel, including diagonals at the corners.
	const radial = function (angle: number, distance: number, minimum: number) {
		return Math.max(distance, minimum / Math.max(Math.abs(Math.sin(angle)), Math.abs(Math.cos(angle))));
	};
	for (let i = 0; i < 45; i++) {
		const angle = i * tau / 45, r = radial(angle, 205 + random() * 55, 185);
		const size = 63 + random() * 42;
		const peak = index === 0 ? .4 + random() * .46 : .1 + random() * .18;
		a.mesa(p, Math.cos(angle) * r, Math.sin(angle) * r, size, 16 + random() ** 1.4 * 64, size, random, peak);
	}
	for (let i = 0; i < 28; i++) {
		const angle = i * tau / 28, r = radial(angle, 143 + random() * 17, 145);
		const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
		if (i % 4 === 0) {
			mill(x, z, 33 + random() * 24);
		} else if (index !== 1 || i % 2 === 0) {
			a.mesa(p, x, z, 25 + random() * 25, 6 + random() * 28, 32, random, index === 1 ? .18 : .79);
		}
	}
	for (const sign of [-1, 1]) {
		const z = sign * 142;
		for (let i = -5; i <= 5; i++) {
			const h = 7 + random() * 14, x = i * 21;
			a.box(p.steel, x, h * .5, z, 19, h, 11);
			a.box(p.panel, x, h, z, 16, 1.6, 9);
			a.box(p.steel, x - 3, h + 2.1, z, 7, 4, 6);
			a.box(p.steel, x + 5, h + 3, z, .56, 7, .56);
		}
		const mast = sign * -18;
		for (const s of [-1, 1]) {
			a.box(p.steel, mast + s * 2.75, 25, z, .85, 50, .85);
			a.box(p.steel, mast + s * 7, 24, z, .82, 49, 1, s * .18);
		}
		a.box(p.panel, mast, 47, z, 19, 1, 3);
		a.box(p.steel, mast, 19, z, 15, 1, 2);
		a.box(p.steel, mast, 51, z, .52, 26, .52);
		for (let i = 0; i < 7; i++) a.box(p.steel, mast, 16 + i * 5, z, .49, 7.45, .49, i % 2 ? .83 : -.83);
	}
	if (index === 2) {
		a.drum(p.cliff, -53, 0, -192, 72, 62, 16);
		a.drum(0xff9b36, -53, 61.5, -192, 18, 3, 15);
		stacks.push([-53, 64, -192]);
	} else {
		for (const side of [-1, 1]) {
			const z = side * 123, x = index === 1 ? -25 * side : 59 * side;
			const h = index === 1 ? 37 : 28;
			for (const s of [-1, 1]) {
				a.box(p.steel, x + s * 16, h / 2, z, 3, h, 4);
				a.box(p.accent, x + s * 16, h * .75, z, 3.2, 2, 4.2);
			}
			a.box(p.steel, x, h, z, 66, 1, 4);
			a.box(p.accent, x, h + 5, z, 66, 1, 4);
			for (let j = -8; j < 8; j++) a.box(p.accent, x + j * 4 + 2, h + 2.5, z, .62, 6.6, 2, j % 2 ? .68 : -.68);
			for (const s of [-1, 1]) {
				a.box(p.steel, x + 8 + s * 2, h - 5, z, .17, 10, .17);
				a.box(p.steel, x + s * 12, h + 9.2, z, 26, .31, .31, s * -.36);
				a.box(p.steel, x + s * 2.6, h + 7, z, .64, 14, .84);
			}
			a.box(p.steel, x, h + 14, z, 6, 1.2, 2.1);
			a.box(p.accent, x + 8, h - 11, z, 9, 4, 4);
			a.box(p.panel, x - 25, h + 3, z, 7, 6, 5);
		}
	}
	for (let side = 0; side < 4; side++) {
		const s = side < 2 ? 1 : -1;
		for (let i = -100; i < 100; i += 10) {
			const x = side % 2 ? 102 * s : i, z = side % 2 ? i : 102 * s;
			a.box(p.steel, x, 1.15, z, .62, 2.3, .62);
			a.box(0xffad26, x, 2.46, z, .67, .45, .67);
			const bx = side % 2 ? x : x + 5, bz = side % 2 ? z + 5 : z;
			a.box(p.steel, bx, .47, bz, side % 2 ? .87 : 9.6, .94, side % 2 ? 9.6 : .87);
			a.box(p.panel, bx, 1.18, bz, side % 2 ? .45 : 9.56, .65, side % 2 ? 9.56 : .45);
			const r = 129 + random() * 9;
			a.mesa(p, side % 2 ? r * s : i, side % 2 ? i : r * s, 9 + random() * 8, .7 + random() ** 2 * 6.5, 12, random, .24 + random() * .67);
		}
	}
	return a;
};

export const buildTerrain = function (scene: T.Scene, index: number, blocks: Block[]) {
	const p = palettes[index] ?? palettes[0];
	let seed = 39451 + index;
	const random = function () {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	};
	const root = new T.Group();
	const key = new T.DirectionalLight(p.sun, 2.5);
	key.position.set(-.72, 1, -.34).multiplyScalar(196);
	key.castShadow = true;
	key.shadow.mapSize.set(2048, 2048);
	const shadowCamera = key.shadow.camera;
	Object.assign(shadowCamera, { near: 15, far: 470, left: -140, right: 140, top: 140, bottom: -140 });
	shadowCamera.updateProjectionMatrix();
	key.shadow.bias = -.00017;
	key.shadow.normalBias = .092;
	const fill = new T.HemisphereLight(p.ambient, p.bounce, 1.44);
	const back = new T.DirectionalLight(p.ambient, .53);
	back.position.set(.44, .17, 1);
	const fog = new T.FogExp2(p.haze, .0051);
	const background = new T.Color(p.horizon);
	scene.fog = fog;
	scene.background = background;

	const noise = gritTexture(random);
	const sky = atmosphere(noise, p.sky, p.horizon, p.sun);
	const floor = ground(p, index, random, noise);
	const plain = new T.Mesh(new T.PlaneGeometry(840, 840), new T.MeshBasicMaterial({ color: p.sand }));
	plain.rotation.x = -Math.PI / 2;
	plain.position.y = -.1;
	const steel = weathered(noise, 'steel');
	const rock = weathered(noise, 'rock');
	const stacks: Point[] = [];
	const rim = skyline(p, index, random, stacks).mesh(rock);
	const smoke = exhaust(noise, stacks, p.haze);
	const cover = blocks.map(function (block) {
		const mesh = structure(block, p, random).mesh(block.kind === 'rock' ? rock : steel);
		mesh.castShadow = mesh.receiveShadow = true;
		return { block, mesh };
	});
	const objects = [sky.dome, smoke.mesh, floor, plain, rim, ...cover.map(c => c.mesh)];
	root.add(key, fill, back, ...objects);
	scene.add(root);
	return {
		update(time: number, camera: T.Camera, state: readonly Block[] = blocks) {
			sky.dome.position.copy(camera.position);
			sky.time.value = smoke.time.value = time;
			for (const [i, { mesh, block }] of cover.entries()) mesh.visible = (state[i]?.hp ?? block.hp) > 0;
		},
		dispose() {
			root.removeFromParent();
			key.dispose();
			if (scene.fog === fog) scene.fog = null;
			if (scene.background === background) scene.background = null;
			for (const obj of objects) obj.geometry.dispose();
			floor.material.map?.dispose();
			noise.dispose();
			for (const material of new Set([...objects.map(obj => obj.material), steel, rock])) material.dispose();
		},
	};
};
