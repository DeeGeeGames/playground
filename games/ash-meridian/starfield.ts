import { factions, type Flag, worlds } from './career-data';

const width = 600;
const height = 432;
type Point = { x: number; y: number };

// Tilt the navigation grid relative to the chart without changing jump distances.
const chartPoint = function ({x, y}: Point) {
	const angle = .22;
	const u = x - width / 2, v = y - height / 2;
	return {
		x: width / 2 + u * Math.cos(angle) - v * Math.sin(angle),
		y: height / 2 + .88 * (v * Math.cos(angle) + u * Math.sin(angle)) - 9,
	};
};
export const systems = worlds.map(chartPoint);

const sequence = function () {
	let seed = 285391;
	return function () {
		seed = Math.imul(seed, 1664525) + 1013904223 | 0;
		return (seed >>> 0) / 4294967296;
	};
};

const random = sequence();
const noise = Float32Array.from({length: 65536}, () => random() - .5);
const row = function (i: number, j: number, t: number) {
	const l = noise[(i & 255) + (j & 255) * 256] ?? 0;
	const r = noise[((i + 1) & 255) + (j & 255) * 256] ?? 0;
	return l + (r - l) * t;
};
const sample = function (x: number, y: number) {
	const i = Math.floor(x), j = Math.floor(y);
	const a = x - i, b = y - j;
	const t = a * a * (3 - 2 * a);
	const top = row(i, j, t);
	return top + (row(i, j + 1, t) - top) * b * b * (3 - 2 * b);
};

const dust = function (x: number, y: number) {
	return sample(x, y) + sample(2 * x, 2 * y) * .55 + sample(x * 5, y * 5) * .28
		+ sample(x * 11, y * 11) * .14 + sample(x * 25, y * 25) * .07;
};

const palette = function (flag: Flag) {
	const color = Number.parseInt(factions[flag].color.slice(1), 16);
	return { r: color >> 16, g: (color >> 8) & 255, b: color & 255 };
};

// A warped Voronoi diagram of the nearest friendly and hostile systems.
// A smaller difference in distance to each side produces a brighter border.
const clouds = function (owners: readonly Flag[], sky: CanvasRenderingContext2D) {
	const colors = owners.map(palette);
	const plane = sky.createImageData(width, height);
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const u = dust(x / 78, y / 70), v = dust(y / 57, x / 65 + 25);
			const a = x + u * 52, b = y + v * 42;
			let near = Infinity, rival = Infinity, index = 0;
			for (let i = 0; i < systems.length; i++) {
				const point = systems[i];
				if (!point) continue;
				const d = (a - point.x) ** 2 + (b - point.y) ** 2;
				if (d < near) {
					if (owners[i] !== owners[index]) rival = near;
					index = i;
					near = d;
				} else if (owners[i] !== owners[index] && d < rival) rival = d;
			}
			const color = colors[index];
			if (!color) continue;
			const distance = Math.sqrt(near);
			const gap = Math.sqrt(rival) - distance;
			const edge = Math.max(0, 1 - gap / 3);
			const aura = 1 / (1 + gap * .07);
			const band = (y - 376 + x * .56 + u * 106 + v * 48) / 90;
			const cloud = Math.max(0, .51 + v * .75 + dust(x / 31, y / 34) * .65);
			const light = cloud * cloud / (1 + band * band);
			const intensity = .04 + Math.max(0, 1 - distance / 148) * .14 + .17 * aura + .4 * edge + .32 * light;
			const i = (x + y * width) * 4;
			plane.data[i] = 3 + color.r * intensity + light * 19 + edge * 55;
			plane.data[i + 1] = 9 + color.g * intensity * .83 + light * 43 + edge * 55;
			plane.data[i + 2] = 20 + color.b * intensity + light * 84 + edge * 55;
			plane.data[i + 3] = 255;
		}
	}
	sky.putImageData(plane, 0, 0);
};

const stars = function (ctx: CanvasRenderingContext2D) {
	const roll = sequence();
	ctx.globalCompositeOperation = 'lighter';
	for (let i = 0; i < 7100; i++) {
		const x = roll() * width;
		const y = i < 2400 ? 376 - x * .56 + (roll() + roll() - 1) * 130 : roll() * height;
		const size = roll() ** 6;
		ctx.globalAlpha = (.2 + size * .75) * (.3 + roll() * .7);
		const color = roll() < .3 ? '#ffe6bc' : '#c6e2ff';
		if (roll() < .017) {
			const r = 3 + 6 * size;
			const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
			glow.addColorStop(0, color);
			glow.addColorStop(.25, color + '36');
			glow.addColorStop(1, color + '00');
			ctx.fillStyle = glow;
			ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
			ctx.fillStyle = color;
			ctx.fillRect(x - r * .7, y, r * 1.4, .5);
			ctx.fillRect(x, y - r * .45, .5, r * .9);
		}
		ctx.fillStyle = color;
		ctx.fillRect(x, y, .32 + size, .32 + size);
	}
	ctx.globalAlpha = 1;
	ctx.globalCompositeOperation = 'source-over';
};

// Reuse one backdrop while changing selection, panning and returning to the chart.
let cached: { key: string; sky: HTMLCanvasElement } | undefined;
export const starfield = function (canvas: HTMLCanvasElement, owners: readonly Flag[]) {
	const key = owners.join();
	if (canvas.dataset['territory'] === key) return;
	if (!cached || cached.key !== key) {
		const sky = document.createElement('canvas');
		sky.width = width * 2;
		sky.height = height * 2;
		const surface = sky.getContext('2d');
		if (!surface) return;
		clouds(owners, surface);
		surface.scale(2, 2);
		surface.drawImage(sky, 0, 0, width, height, 0, 0, width, height);
		stars(surface);
		cached = {key, sky};
	}
	canvas.width = cached.sky.width;
	canvas.height = cached.sky.height;
	canvas.getContext('2d')?.drawImage(cached.sky, 0, 0);
	canvas.dataset['territory'] = key;
};
