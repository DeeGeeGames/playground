import { rng, type Planet } from './campaign';

type Surface = {
	tilt: number;
	light: number;
	haze: string;
	ocean: readonly [number, number, number, number];
	rock: readonly [number, number, number, number];
	cloud: number;
};

export const globeStyles: Record<Planet, Surface> = {
	brine: {
		tilt: 0.31, light: 0x66ecff, haze: '#45bacc',
		ocean: [0x155591, 0x1687b5, 0x1fc9ca, 0x8cf8dd], rock: [0xd7c191, 0x72a78c, 0x478272, 0xcfe4cd], cloud: 0xffffe6,
	},
	cinder: {
		tilt: -0.58, light: 0xff802b, haze: '#e56236',
		ocean: [0x723744, 0x8e3730, 0x963227, 0xf48728], rock: [0x57293b, 0x984437, 0xc86339, 0xffba67], cloud: 0xffbb67,
	},
	rime: {
		tilt: -0.32, light: 0x97d8ff, haze: '#8875df',
		ocean: [0x2b5182, 0x2d84ab, 0x60e5ef, 0xabfffc], rock: [0x52bdd5, 0x8ae6f2, 0xc4f9ff, 0xfffff6], cloud: 0xf6f8ff,
	},
	verdant: {
		tilt: 0.67, light: 0xade68c, haze: '#59bda7',
		ocean: [0x0a3750, 0x095b65, 0x288586, 0xa0dfbe], rock: [0xcdd980, 0x92bf54, 0x3c924b, 0xedf69e], cloud: 0xfff3cf,
	},
	umbra: {
		tilt: 0.11, light: 0xe591ff, haze: '#8b5aee',
		ocean: [0x221749, 0x362067, 0x6a3b9f, 0xb07dd5], rock: [0xb06aa9, 0x573574, 0x8345a4, 0xd786c7], cloud: 0xd8abe7,
	},
};

export const layer = function (width: number, height: number) {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Orbit needs a 2D canvas');
	return ctx;
};

// Periodic maps keep the planet seamless for a full revolution. Use the same
// tides and weather field at different longitudes for each member of the system.
const width = 512, height = 256;
const field = function (seed: number, stretch: number) {
	const r = rng(seed);
	const map = new Float32Array(width * height);
	for (let scale = 8; scale <= 128; scale *= 2) {
		const rows = scale * stretch;
		const cells = new Float32Array((rows + 1) * scale);
		for (let i = 0; i < cells.length; i++) cells[i] = r();
		const weight = Math.pow(8 / scale, 0.54), span = width / scale;
		for (let y = 0; y < height; y++) {
			const v = y * rows / height, i = Math.floor(v) * scale, t = v % 1;
			let k = y * width;
			for (let a = 0; a < scale; a++) {
				const b = (a + 1) % scale;
				const left = (cells[i + a] ?? 0) * (1 - t) + (cells[i + a + scale] ?? 0) * t;
				const right = (cells[i + b] ?? 0) * (1 - t) + (cells[i + b + scale] ?? 0) * t;
				const slope = weight * (right - left) / span;
				let value = weight * (left - 0.5);
				for (let dx = 0; dx < span; dx++) {
					map[k] = (map[k] ?? 0) + value;
					k++;
					value += slope;
				}
			}
		}
	}
	return map;
};

const emission = 0x1000000;
const terrain = function (planet: Planet, elevation: number, detail: number, ice: number, light: number) {
	const { ocean, rock } = globeStyles[planet];
	if (planet === 'cinder') {
		const lava = Math.abs(elevation + 0.11 * detail);
		if (lava < 0.021) return emission + 0xffdc64;
		if (lava < 0.055) return emission + 0xff5815;
		if (lava < 0.1) return emission + 0xab251d;
		return rock[lava < 0.23 ? 0 : lava < 0.32 ? 1 : lava < 0.5 ? 2 : 3];
	}
	if (planet === 'umbra') {
		const vein = Math.abs(elevation - 0.15);
		if (vein < 0.028 && detail > 0) return emission + 0xe6c4ff;
		if (vein < 0.077 && detail > -0.1) return emission + 0x9b43fa;
	}
	const altitude = elevation + (planet === 'brine' ? -0.025 : planet === 'verdant' ? 0.28 : planet === 'rime' ? 0.21 : 0);
	if (planet !== 'umbra' && ice + altitude * 0.16 + detail * 0.075 > (planet === 'rime' ? 0.68 : 0.83)) return 0xe5f9fd;
	if (altitude < 0) return ocean[altitude < -0.37 ? 0 : altitude < -0.13 ? 1 : altitude < -0.039 ? 2 : 3];
	if (altitude < 0.12 && detail > 0.22 && light > 0.78) return emission + (planet === 'umbra' ? 0xfaa3fe : 0xffca61);
	return rock[altitude < 0.047 ? 0 : altitude < 0.23 ? 1 : altitude < 0.55 ? 2 : 3];
};

const mix = function (a: number, b: number, t: number) {
	return (((a >> 16) * (1 - t) + (b >> 16) * t) << 16) |
		((((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t) << 8) |
		(((a & 255) * (1 - t) + (b & 255) * t) | 0);
};

const size = 176;
export const globe = function () {
	const ground = field(143, 0.5), vapor = field(89, 2);
	const target = layer(size, size);
	const image = target.createImageData(size, size);
	const count = size * size;
	const texel = new Uint32Array(count);
	const sunlight = new Float32Array(count), rim = new Float32Array(count), flare = new Float32Array(count);
	let last: Planet | undefined, turn = 0, wind = 0, phase = 0;
	const prepare = function (planet: Planet) {
		const { tilt } = globeStyles[planet];
		const c = Math.cos(tilt), s = Math.sin(tilt);
		const r = rng(372);
		phase = Math.floor((1 + tilt) * 154);
		// A fixed view of a spinning globe. Only longitude changes between frames.
		for (let i = 0; i < count; i++) {
			const x = (2 * (i % size) + 1) / size - 1, y = (2 * Math.floor(i / size) + 1) / size - 1;
			if (x * x + y * y > 1) continue;
			const z = Math.sqrt(1 - x * x - y * y);
			const u = Math.atan2(x * c + y * s, z) / (2 * Math.PI) + 0.5;
			const v = Math.asin(y * c - x * s) / Math.PI + 0.5;
			texel[i] = Math.floor(v * height) * width + Math.floor(u * width);
			if (last) continue;
			const sun = -x * 0.68 - y * 0.61 + z * 0.36;
			const day = Math.max(0, Math.min(1, Math.floor((sun + 0.16 + 0.036 * (r() - 0.5)) * 14) / 11));
			sunlight[i] = day;
			rim[i] = Math.max(0, 1 - z * 1.95) * (0.32 + 0.68 * day);
			flare[i] = Math.max(0, 1 - z * 4.6) * day;
			image.data[i * 4 + 3] = 255;
		}
	};
	return function (planet: Planet, time: number) {
		const spin = Math.floor(time * 7), gust = Math.floor(time * 10);
		if (last === planet && spin === turn && gust === wind) return target.canvas;
		if (last !== planet) prepare(planet);
		last = planet;
		turn = spin;
		wind = gust;
		const style = globeStyles[planet];
		const coverage = planet === 'umbra' ? 2 : planet === 'cinder' ? 0.52 : planet === 'rime' ? 0.31 : 0.17;
		const data = image.data;
		for (let p = 0; p < count; p++) {
			const index = p * 4;
			if (!data[index + 3]) continue;
			const u = texel[p] ?? 0, row = u & ~(width - 1);
			const day = sunlight[p] ?? 0;
			const i = row + ((u - turn) & (width - 1));
			const ice = Math.abs(row / ground.length * 2 - 1);
			const detail = vapor[(i + 231) % vapor.length] ?? 0;
			const k = (i + phase + Math.round(detail * 11)) & (width - 1);
			const j = (i + phase * 913) % ground.length;
			const elevation = (ground[row + k] ?? 0) * 0.74 + (ground[j] ?? 0) * 0.39 + detail * 0.15;
			const city = (Math.imul(i ^ (i >>> 5), 0x45d9f3b) >>> 22) / 1024;
			const surface = terrain(planet, elevation, detail, ice, city);
			const cloud = (vapor[row + ((u - wind) & (width - 1))] ?? 0) - coverage;
			let color = surface & 0xffffff;
			if (cloud > 0) color = mix(color, style.cloud, cloud > 0.19 ? 0.96 : cloud > 0.09 ? 0.73 : 0.37);
			if (surface < emission || cloud > 0) color = mix(0x080d28, color, 0.13 + day * 0.87);
			if (rim[p]) color = mix(color, style.light, rim[p] ?? 0);
			if (flare[p]) color = mix(color, 0xfffbdb, flare[p] ?? 0);
			data[index] = color >> 16;
			data[index + 1] = (color >> 8) & 255;
			data[index + 2] = color & 255;
		}
		target.putImageData(image, 0, 0);
		return target.canvas;
	};
};
