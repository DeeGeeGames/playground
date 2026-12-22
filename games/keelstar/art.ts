import type { Biome, Owner, Planet } from './campaign';

export const colors: Record<Owner, string> = { 0: '#48efdc', 1: '#ff634f', 2: '#c184ff', [-1]: '#a9bce0' };
export const gold = '#ffcf60';
export const tau = 2 * Math.PI;
export const random = function (seed: number) {
	let n = seed | 0;
	return function () {
		n = (Math.imul(1664525, n) + 1013904223) | 0;
		return (n >>> 0) / 4294967296;
	};
};
export const surface = function (w: number, h: number) {
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw Error('Canvas unavailable');
	return ctx;
};

type Ink = readonly [string, string, string, string, string, string, string, string];
// Shadows, lowlands, highlands, clouds and atmosphere.
const palettes: Record<Biome, Ink> = {
	Terran: ['#141450', '#203998', '#1971d7', '#20b8fe', '#159571', '#65ce68', '#efffce', '#78fffa'],
	Ocean: ['#151349', '#21388c', '#1566be', '#11bacb', '#5ae6da', '#9af9e3', '#ebfff5', '#4df6ff'],
	Glacial: ['#262459', '#37559c', '#5093dc', '#7ecbfd', '#bebff9', '#d7f5ff', '#ffffff', '#90e9ff'],
	Dune: ['#411b4a', '#893763', '#c95a3f', '#ef893d', '#ffb94b', '#ffd77b', '#ffeda2', '#ffb353'],
	Volcanic: ['#1f1039', '#42193d', '#722448', '#c23538', '#fc5a27', '#ffa834', '#fff598', '#ff5939'],
	Amethyst: ['#261347', '#47237e', '#763ab0', '#ac53db', '#f580c8', '#ffacd6', '#ffeed1', '#ff87ee'],
};
const smooth = function (n: number) {
	return n * n * (3 - 2 * n);
};
const noise = function (x: number, y: number, seed: number) {
	const hash = function (i: number, j: number) {
		const v = Math.sin(i * 127.1 + j * 311.7 + seed) * 43758.5453;
		return v - Math.floor(v);
	};
	const a = Math.floor(x),
		b = Math.floor(y),
		u = smooth(x - a),
		v = smooth(y - b);
	return (
		(1 - v) * ((1 - u) * hash(a, b) + u * hash(a + 1, b)) + v * ((1 - u) * hash(a, b + 1) + u * hash(a + 1, b + 1))
	);
};

const globes = new Map<string, HTMLCanvasElement>();
const globe = function (p: Planet) {
	const key = p.biome + p.id;
	const cached = globes.get(key);
	if (cached) return cached;
	const ctx = surface(144, 104);
	const ink = palettes[p.biome],
		rand = random(9175 + p.id * 132),
		seed = rand() * 90;
	const ringed = p.biome === 'Dune' || p.biome === 'Amethyst' || p.id === 0;
	const rings = function (front: boolean) {
		if (!ringed) return;
		const tilt = p.id % 2 ? 0.32 : -0.32;
		for (let j = 0; j < 104; j++)
			for (let i = 0; i < 144; i++) {
				const x = i - 72,
					y = j - 52;
				const h = -x * Math.sin(tilt) + y * Math.cos(tilt);
				const r = Math.hypot(x * Math.cos(tilt) + y * Math.sin(tilt), h * 3.9);
				if (front !== h > 0 || r < 43 || r > 71 || (r > 54 && r < 58) || (r > 65 && r < 68)) continue;
				ctx.fillStyle = r < 46 || r > 68 ? ink[7] : r < 52 || r > 63 ? ink[6] : ink[3];
				ctx.globalAlpha = (r < 49 ? 0.26 : 0.68) + rand() * 0.28;
				ctx.fillRect(i, j, 1, 1);
			}
		ctx.globalAlpha = 1;
	};
	rings(false);
	for (let j = -36; j < 36; j++)
		for (let i = -36; i < 36; i++) {
			const x = (i + 0.5) / 36,
				y = (j + 0.5) / 36,
				r2 = x * x + y * y;
			if (r2 > 1) continue;
			const z = Math.sqrt(1 - r2);
			const u = 3.4 * Math.atan2(x, z + 0.21) + seed,
				v = 3.4 * Math.asin(y);
			const land =
				noise(u, v, seed) * 0.45 +
				noise(2 * u, 2 * v, seed) * 0.3 +
				noise(5 * u, 5 * v, seed) * 0.18 +
				rand() * 0.07;
			const cloud = noise(u * 1.2, v * 4 + land * 2, seed + 1) * 0.75 + noise(u * 4, v * 9, seed) * 0.25;
			const light = -x * 0.65 - y * 0.55 + z * 0.49 + (rand() - 0.5) * 0.045;
			const day = light > 0.3;
			let layer = Math.floor(land * 6.9);
			if (p.biome === 'Terran') layer = land < 0.47 ? 2 : land < 0.505 ? 3 : land < 0.61 ? 4 : 5;
			if (p.biome === 'Volcanic') layer = Math.abs(land - 0.55) < 0.045 ? 5 : land < 0.48 ? 1 : 3;
			else if (cloud > 0.68 || (p.biome === 'Terran' && Math.abs(y) > 0.94)) layer = 6;
			if (day && light > 0.76 && p.biome !== 'Terran') layer++;
			ctx.fillStyle = ink[Math.min(6, layer)] ?? ink[0];
			ctx.fillRect(72 + i, 52 + j, 1, 1);
			if (!day) {
				ctx.fillStyle = light < -0.14 ? '#0d0b38da' : light < 0.1 ? '#17113d9f' : '#2116525a';
				ctx.fillRect(72 + i, 52 + j, 1, 1);
				if (land > 0.5 && rand() > 0.964) {
					ctx.fillStyle = ink[5];
					ctx.fillRect(72 + i, 52 + j, 1, 1);
				}
			}
			if ((r2 > 0.91 && light > -0.2) || r2 > 0.95) {
				ctx.fillStyle = light > 0.52 ? ink[6] : light > -0.2 ? ink[7] : ink[1];
				ctx.fillRect(72 + i, 52 + j, 1, 1);
			}
		}
	rings(true);
	globes.set(key, ctx.canvas);
	return ctx.canvas;
};

export const glow = function (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
	const g = ctx.createRadialGradient(x, y, 0, x, y, r);
	g.addColorStop(0, color);
	g.addColorStop(1, color.slice(0, 7) + '00');
	ctx.fillStyle = g;
	ctx.fillRect(x - r, y - r, r * 2, r * 2);
};
export const planetArt = function (ctx: CanvasRenderingContext2D, p: Planet, x: number, y: number, r: number) {
	ctx.imageSmoothingEnabled = false;
	glow(ctx, x, y, r * 1.85, palettes[p.biome][7] + '90');
	ctx.drawImage(globe(p), Math.round(x - r * 2), Math.round(y - (r * 52) / 36), r * 4, (r * 104) / 36);
};

// A low-resolution vista of the colony, also used as the combat horizon.
export const panorama = function (ctx: CanvasRenderingContext2D, p: Planet) {
	const ink = palettes[p.biome],
		rand = random(p.id * 113 + 257);
	const w = ctx.canvas.width,
		h = ctx.canvas.height;
	const g = ctx.createLinearGradient(0, 0, 0, h);
	g.addColorStop(0, '#080d2e');
	g.addColorStop(0.34, ink[1]);
	g.addColorStop(0.67, ink[3]);
	g.addColorStop(0.8, ink[6]);
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, w, h);
	glow(ctx, w * 0.66, h * 0.64, h * 0.7, ink[5] + '88');
	for (let i = 0; i < w * 0.65; i++) {
		ctx.fillStyle = rand() > 0.5 ? '#ccf7ff' : ink[7];
		ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h * 0.65), 1, 1);
	}
	planetArt(ctx, p, w * 0.66, h * 0.47, h * 0.37);
	for (let i = 0; i < w * 0.5; i++) {
		ctx.fillStyle = rand() > 0.6 ? ink[6] + '38' : ink[4] + '33';
		ctx.fillRect(
			Math.floor(rand() * w),
			Math.floor(h * (0.45 + rand() * 0.25)),
			Math.floor(1 + rand() * w * 0.18),
			1 + Math.floor(rand() * 2),
		);
	}
	for (let l = 0; l < 3; l++) {
		const phase = rand() * 18;
		for (let x = 0; x < w; x++) {
			const hill = noise((x / h) * 2.3, phase, 5) * 0.27 + noise((x / h) * 7, phase, 1) * 0.12 + rand() * 0.024;
			const y = Math.floor(h * (0.82 + l * 0.11 - hill));
			ctx.fillStyle = ['#363383', '#151945', '#090e27'][l] ?? '#000';
			ctx.fillRect(x, y, 1, h);
			if (noise((x / h) * 7 + 0.12, phase, 1) < noise((x / h) * 7, phase, 1)) {
				ctx.fillStyle = ink[5] + (l === 0 ? '9f' : '5f');
				ctx.fillRect(x, y, 1, Math.floor(rand() * 5));
			}
		}
	}
	for (let i = 0; i < 44; i++) {
		const x = Math.floor((0.28 + 0.072 * (rand() + rand() - 1) * 3) * w);
		const tall = i === 42;
		const y = Math.floor(h * (tall ? 0.31 : 0.55 + rand() * 0.36));
		const width = tall ? 6 : 2 + Math.floor(rand() * 9);
		ctx.fillStyle = '#0a0e25';
		ctx.fillRect(x, y, width, h);
		ctx.fillRect(x + 1, y - 3, 1, 3);
		if (tall) {
			ctx.fillRect(x + 1, y - 13, 1, 18);
			ctx.fillRect(x - 2, y + 4, width + 4, 5);
			ctx.fillStyle = '#ff6661';
			ctx.fillRect(x + 1, y - 13, 1, 2);
		}
		ctx.fillStyle = ink[2];
		ctx.fillRect(x + width - 1, y, 1, h);
		for (let j = y + 1; j < h; j += 3) {
			ctx.fillStyle = rand() > 0.6 ? '#ffcb64' : ink[3];
			ctx.fillRect(x + 1, j, Math.floor(rand() * width), 1);
		}
	}
};

let terrain: { id: string; image: HTMLCanvasElement } | undefined;
export const landscape = function (ctx: CanvasRenderingContext2D, p: Planet, w: number, h: number, time: number) {
	const id = p.biome + p.id;
	const ink = palettes[p.biome];
	if (terrain?.id !== id) {
		const land = surface(720, 440);
		const rand = random(536 + p.id * 734);
		const sky = land.createLinearGradient(0, 0, 0, 184);
		sky.addColorStop(0, ink[0]);
		sky.addColorStop(0.58, ink[2]);
		sky.addColorStop(1, ink[5]);
		land.fillStyle = sky;
		land.fillRect(0, 0, 720, 440);
		for (let n = 0; n < 300; n++) {
			land.fillStyle = ink[6] + '80';
			land.fillRect(Math.floor(rand() * 720), Math.floor(rand() * 125), 1, 1);
		}
		glow(land, 112, 112, 108, ink[6] + 'af');
		land.fillStyle = ink[6];
		land.beginPath();
		land.arc(112, 112, 27, 0, tau);
		land.fill();
		for (let j = 0; j < 225; j++) {
			land.fillStyle = ink[5] + '36';
			land.fillRect(
				Math.floor(rand() * 720),
				Math.floor(85 + rand() * 63),
				Math.floor(rand() * 110),
				1 + Math.floor(rand() * 2),
			);
		}
		for (let l = 0; l < 4; l++) {
			for (let x = 0; x < 720; x++) {
				const ridge = noise(x / 54, l * 2, 121) * 66 + noise(x / 24, l * 3, 57) * 20 + rand() * 4;
				const y = Math.floor(165 + l * 26 - ridge);
				land.fillStyle = [ink[2], ink[1], ink[0], '#0a132b'][l] ?? ink[0];
				land.fillRect(x, y, 1, 440 - y);
				land.fillStyle = ink[5] + '60';
				land.fillRect(x, y, 1, Math.floor(rand() * ridge * 0.19));
			}
		}
		for (let i = 0; i < 130; i++) {
			const x = Math.floor(rand() * 720),
				width = 2 + Math.floor(rand() * 14);
			const y = Math.floor(148 + rand() * 68);
			land.fillStyle = '#0e1530';
			land.fillRect(x, y, width, 230 - y);
			land.fillRect(x + 2, y - 9, 1, 15);
			land.fillStyle = '#ffab72';
			land.fillRect(x + 2, y - 10, 1, 2);
			for (let j = y + 3; j < 216; j += 4) {
				land.fillStyle = rand() < 0.3 ? ink[5] : ink[1];
				land.fillRect(x + 1, j, Math.floor(rand() * width), 1);
			}
		}
		const plain = land.createLinearGradient(0, 211, 0, 440);
		plain.addColorStop(0, ink[2]);
		plain.addColorStop(0.14, ink[1]);
		plain.addColorStop(1, ink[0]);
		land.fillStyle = plain;
		land.fillRect(0, 211, 720, 229);
		for (let i = 0; i < 3300; i++) {
			const y = rand(),
				x = rand() * 720;
			land.fillStyle = rand() < 0.65 ? '#11153750' : ink[4] + '35';
			land.fillRect(Math.floor(x), Math.floor(211 + y * 230), Math.floor(rand() * 18), Math.ceil(y * 3));
		}
		for (let i = 0; i < 95; i++) {
			const x = Math.floor(rand() * 720),
				y = Math.floor(rand() * 224) + 216;
			const size = Math.floor((y - 210) * rand() * 0.1 + 2);
			land.fillStyle = '#090d234a';
			land.fillRect(x - size, y, size * 6, size * 0.58);
			boulder(land, x, y, size, ink[2]);
		}
		land.fillStyle = '#08092465';
		land.fillRect(0, 0, 720, 440);
		terrain = { id, image: land.canvas };
	}
	ctx.imageSmoothingEnabled = false;
	const width = Math.min(720, (440 * w) / h);
	const height = Math.min(440, (720 * h) / w);
	ctx.drawImage(
		terrain.image,
		Math.max(0, 112 - width * 0.17),
		Math.max(0, 112 - height * 0.38),
		width,
		height,
		0,
		0,
		w,
		h,
	);
	const rand = random(174);
	for (let n = 0; n < 105; n++) {
		ctx.fillStyle = ink[5] + '8a';
		ctx.fillRect((rand() * w + time * (12 + rand() * 25)) % w, rand() * h + Math.sin(n + time) * 8, 3, 2);
	}
};

export const boulder = function (
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	size: number,
	top = '#e5b37a',
) {
	const pixel = size / 7;
	const rows = ['  aaa ', ' aaabb', 'aaabbbb', 'bbbccbc', 'bbccccc', 'ccccc '];
	for (const [j, row] of rows.entries()) {
		for (let i = 0; i < row.length; i++) {
			if (row[i] === ' ') continue;
			ctx.fillStyle = row[i] === 'a' ? top : row[i] === 'b' ? '#735978' : '#272344';
			ctx.fillRect(
				Math.round(x + (i - 3) * pixel),
				Math.round(y + (j - 5) * pixel),
				Math.ceil(pixel),
				Math.ceil(pixel),
			);
		}
	}
};
