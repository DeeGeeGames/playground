import { rng, type Planet } from './campaign';
import type { Station } from './company';
import { globe, globeStyles, layer } from './orbit-art';

type Context = CanvasRenderingContext2D;
const tau = Math.PI * 2;
const halo = function (c: Context, x: number, y: number, r: number, tone: string, alpha: number) {
	const glow = c.createRadialGradient(x, y, 0, x, y, r);
	glow.addColorStop(0, tone);
	glow.addColorStop(1, tone + '00');
	c.save();
	c.globalAlpha *= alpha;
	c.fillStyle = glow;
	c.fillRect(x - r, y - r, 2 * r, 2 * r);
	c.restore();
};

const parentWorld = function (c: Context, x: number, y: number, r: number) {
	const rift = rng(617);
	const bands = ['#281d46', '#402447', '#76334c', '#a44456', '#b05e61', '#7f4056', '#573052'];
	c.save();
	c.translate(x + 2.6 * r, y - 2.53 * r);
	c.rotate(0.21);
	const radius = 3.12 * r;
	for (let i = Math.ceil(-radius); i <= radius; i++) {
		const half = Math.sqrt(radius * radius - i * i);
		const stripe = Math.sin(i / radius * 19 + Math.sin(i * 0.05) + rift() * 0.36);
		c.fillStyle = bands[Math.floor((stripe + 1) * 3.45)] ?? '#582347';
		c.fillRect(-half, i, 2 * half, 1.3);
	}
	c.beginPath();
	c.arc(0, 0, radius, 0, tau);
	c.clip();
	const edge = c.createRadialGradient(0, 0, 0, 0, 0, radius);
	edge.addColorStop(0.1, '#0607220a');
	edge.addColorStop(0.92, '#060628c8');
	edge.addColorStop(0.997, '#b551698f');
	edge.addColorStop(1, '#ffd3a0');
	c.fillStyle = edge;
	c.fillRect(-radius, -radius, radius * 2, radius * 2);
	c.restore();
};

const moon = function (c: Context, x: number, y: number, r: number) {
	const random = rng(1128);
	const shades = ['#211f38', '#3c3c5b', '#6b7894', '#a1acbe', '#d8cfba', '#ffedce'];
	halo(c, x, y, r * 1.9, '#b4c2ff', 0.24);
	for (let b = -r; b <= r; b++) {
		for (let a = -r; a <= r; a++) {
			const z = Math.sqrt(r * r - a * a - b * b);
			if (!Number.isFinite(z)) continue;
			const tone = Math.floor(1.3 + 3.1 * (z * 0.25 - a - b * 0.72) / r + random());
			c.fillStyle = shades[Math.max(0, tone)] ?? '#fff5da';
			c.fillRect(Math.round(x + a), Math.round(y + b), 1, 1);
		}
	}
};

const sky = function (c: Context, planet: Planet, x: number, y: number, r: number, portrait: boolean) {
	const { width, height } = c.canvas;
	const random = rng(991);
	const { haze } = globeStyles[planet];
	c.fillStyle = '#050b1b';
	c.fillRect(0, 0, width, height);
	halo(c, x, y, r * 4.3, haze, 0.26);
	// Offset dust lanes and a sparse field of pinprick stars.
	for (let i = 0; i < 450; i++) {
		const t = random() * 7 - 4;
		const dy = 0.35 * Math.sin(t * 2.4) - t * 0.39 + 0.7 * (random() + random() - 1);
		halo(c, x + t * r, y + dy * r, r * (0.05 + random() * 0.59), i % 3 ? haze : '#8c689e', 0.065);
	}
	for (let i = 0; i < 1800; i++) {
		const a = Math.floor(random() * width), b = Math.floor(random() * height);
		c.globalAlpha = 0.12 + random() * 0.6;
		c.fillStyle = i % 6 ? '#bedaff' : '#ffd291';
		c.fillRect(a, b, 1, 1);
	}
	c.globalAlpha = 1;
	if (planet === 'umbra') parentWorld(c, x, y, r);
	if (planet === 'brine') moon(c, x + r * 1.35, y - r * 0.52, Math.round(r * 0.16));
	if (planet === 'verdant') {
		moon(c, x - r * 1.12, y - r * 0.52, Math.round(r * 0.2));
		moon(c, x - r * 1.52, y - r * 0.12, Math.round(r * 0.09));
	}
	const fade = portrait ? c.createLinearGradient(0, 0, 0, height) : c.createLinearGradient(0, 0, width, 0);
	fade.addColorStop(0, portrait ? '#040e1b00' : '#040e1be6');
	fade.addColorStop(0.4, portrait ? '#040e1bd0' : '#040e1bb0');
	fade.addColorStop(0.65, portrait ? '#040e1bee' : '#040e1b00');
	c.fillStyle = fade;
	c.fillRect(0, 0, width, height);
	halo(c, x, y, r * 1.52, haze, 0.65);
	halo(c, x - r * 0.7, y - r * 0.7, r * 0.74, '#ffdea2', 0.35);
};

const ring = function (c: Context, x: number, y: number, r: number, near: boolean) {
	c.save();
	c.translate(x, y);
	c.rotate(globeStyles.rime.tilt);
	c.scale(1, 0.22);
	const bands = ['#8c83c498', '#d3bcffbf', '#30265787', '#afa2e5', '#fff2ef', '#ab8acf', '#31294c66', '#e6baf3', '#d1adf458'];
	bands.forEach(function (color, i) {
		c.strokeStyle = color;
		c.lineWidth = r * (i === 3 ? 0.076 : 0.044);
		c.beginPath();
		c.arc(0, 0, r * (1.28 + i * 0.064), near ? 0 : Math.PI, near ? Math.PI : tau);
		c.stroke();
	});
	c.restore();
};

const painter = function (c: Context) {
	return function (a: number, b: number, w: number, h: number, color: string) {
		c.fillStyle = color;
		c.fillRect(a, b, w, h);
	};
};

// Commissioned stations share a spine and lighthouse. Freight traffic docks
// between the amber gantries. Salvage platforms carry outboard collector arms.
const stationView = function (c: Context, type: Station, time: number) {
	const box = painter(c);
	const steel = '#496477', shade = '#071423', glow = '#ffe8ba';
	const hue = type === 'freight' ? '#ff8835' : '#43ffe1';
	for (const side of [-1, 1]) {
		c.save();
		c.scale(side, 1);
		box(3, -4, 24, 5, shade);
		box(3, -5, 23, 3, steel);
		box(5, -5, 20, 1, glow);
		if (type === 'freight') {
			for (const a of [8, 15, 22]) {
				box(a, 1, 6, 12, shade);
				box(a, 2, 5, 6, '#953926');
				box(a, 1, 5, 3, hue);
				box(a, 10, 4, 1, glow);
			}
			box(22, -10, 4, 13, shade);
			box(22, -10, 4, 4, hue);
		} else {
			for (let i = 0; i < 5; i++) {
				box(23 - i * 2, i * 3, 5, 6, shade);
				box(23 - i * 2, i * 3, 2, 4, steel);
				box(23 - i * 2, i * 3, 2, 1, '#80bbc7');
			}
			box(21, -6, 7, 8, shade);
			box(21, -7, 6, 3, hue);
			box(12, 13, 4, 4, hue);
			box(15, -13, 2, 9, steel);
			box(15, -14, 2, 2, glow);
		}
		c.restore();
	}
	box(-6, -11, 12, 23, shade);
	box(-4, -20, 7, 35, steel);
	box(-3, -20, 2, 35, glow);
	box(-8, -10, 16, 5, shade);
	box(-7, -11, 14, 2, glow);
	box(-6, -8, 11, 2, hue);
	box(-4, 9, 8, 4, shade);
	box(-2, 15, 3, 5, steel);
	box(-2, -24, 2, 6, shade);
	halo(c, -1, -24, 10 + 4 * Math.sin(time * 4), hue, 0.8);
	box(-2, -25, 2, 2, '#ffffff');
};

// A side-lit salvage tug beneath the limb. Navigation lamps blink independently of the drive.
const tug = function (c: Context, x: number, y: number, time: number, warp: number) {
	c.save();
	c.translate(Math.round(x), Math.round(y));
	const box = painter(c);
	const hull = '#10182d', steel = '#526479', sun = '#ffe2af', safety = '#ff6e20', lamp = '#60ffff';
	const plume = Math.round(7 + Math.sin(time * 37) * 2 + 56 * warp);
	box(-plume, -2, plume + 2, 4, '#3c9ce5');
	box(-plume - 5, 0, plume + 5, 1, '#91eaff');
	halo(c, 0, 0, 14, '#5affff', 0.6);
	box(-5, -1, 9, 2, '#fffbdb');
	box(1, -4, 9, 8, hull);
	box(3, -5, 7, 3, steel);
	box(4, -5, 7, 1, sun);
	box(7, -2, 45, 6, hull);
	box(8, -4, 35, 3, steel);
	box(13, -9, 6, 6, hull);
	box(14, -9, 5, 2, sun);
	box(15, -7, 5, 1, lamp);
	box(13, -16, 1, 8, steel);
	box(9, -12, 7, 1, steel);
	if (time % 2 < 0.24) box(13, -16, 1, 2, '#ff4325');
	for (let i = 0; i < 3; i++) {
		const a = 17 + i * 7;
		box(a, -6, 6, 13, hull);
		box(a, -6, 6, 4, i === 1 ? '#bec6c8' : safety);
		box(a, -6, 5, 1, sun);
		box(a, -2, 5, 6, i === 1 ? steel : '#ae3921');
		box(a + 1, -1, 1, 4, '#232134');
	}
	box(40, -7, 8, 5, steel);
	box(41, -7, 6, 2, sun);
	box(43, -5, 6, 1, lamp);
	box(39, -2, 14, 1, sun);
	box(44, -11, 1, 4, steel);
	box(44, -11, 1, 1, lamp);
	box(43, 3, 4, 3, steel);
	box(44, 5, 4, 2, hull);
	box(9, 3, 6, 2, steel);
	box(9, 5, 6, 1, safety);
	box(10, 6, 3, 1, hull);
	box(1, 2, 4, 1, steel);
	box(51, -3, 4, 4, steel);
	box(52, -3, 4, 1, safety);
	box(44, 2, 3, 1, '#ffbc4b');
	box(10, 2, 3, 1, lamp);
	c.restore();
};

export const createOrbit = function (canvas: HTMLCanvasElement) {
	const c = canvas.getContext('2d');
	if (!c) throw new Error('Orbit needs a 2D canvas');
	const background = layer(1, 1);
	const random = rng(1732);
	const stars = Array.from({ length: 128 }, () => ({ u: random(), v: random(), seed: random() }));
	let body: ReturnType<typeof globe> | undefined;
	let last: Planet | undefined, installed: Station | undefined, tick = -1;
	const draw = function (planet: Planet, time: number, travel: number, station?: Station) {
		const w = canvas.clientWidth, h = canvas.clientHeight;
		if (!w || !h) return;
		const portrait = w <= h * 0.8;
		const scale = Math.min(1000 / Math.max(w, h), 430 / Math.min(w, h));
		const width = Math.round(w * scale), height = Math.round(h * scale);
		const x = Math.round((portrait ? 0.5 : 0.73) * width), y = Math.round((portrait ? 0.145 : 0.31) * height);
		// Leave the outer ring clear of the edge on tablets and square displays.
		const radius = Math.round(portrait ? Math.min(width * 0.25, height * 0.115)
			: Math.min(width * (planet === 'rime' ? 0.138 : 0.17), height * 0.215));
		const next = Math.floor(time * 30);
		if (canvas.width !== width || canvas.height !== height || last !== planet) {
			canvas.width = background.canvas.width = width;
			canvas.height = background.canvas.height = height;
			c.imageSmoothingEnabled = false;
			sky(background, planet, x, y, radius, portrait);
			last = planet;
		} else if (tick === next && travel === 0 && installed === station) return;
		tick = next;
		installed = station;
		c.drawImage(background.canvas, 0, 0);
		const warp = Math.sin(Math.PI * travel) ** 2;
		const size = travel < 0.2 ? 1 - Math.sqrt(5 * travel) : Math.min(1, Math.max(0, (travel - 0.31) * 1.45));
		const r = Math.round(radius * size * (2 - size));
		for (const { u, v, seed } of stars) {
			const a = Math.floor(u * width), b = Math.floor(v * height);
			if (planet === 'umbra' && (a - x - 2.6 * radius) ** 2 + (b - y + 2.53 * radius) ** 2 < (3.12 * radius) ** 2) continue;
			c.globalAlpha = 0.55 + 0.4 * Math.sin(time * 1.82 + seed * 15);
			c.fillStyle = seed > 0.24 ? '#b2faff' : '#ffd689';
			c.fillRect(a, b, 1, 1);
			if (warp > 0) {
				const t = (seed + travel * 2.7) % 1;
				const dx = (a - x) * t * 1.63, dy = (b - y) * t * 1.63;
				c.strokeStyle = '#c8fffe';
				c.beginPath();
				c.moveTo(x + dx, y + dy);
				c.lineTo(x + dx * (1 + warp * 0.6), y + dy * (1 + warp * 0.6));
				c.stroke();
			} else if (seed > 0.88) {
				c.fillRect(a - 1, b, 3, 1);
				c.fillRect(a, b - 2, 1, 5);
			}
		}
		c.globalAlpha = 1;
		if (r > 0) {
			body ??= globe();
			if (planet === 'rime') ring(c, x, y, r, false);
			c.drawImage(body(planet, time), x - r, y - r, r * 2, r * 2);
			if (planet === 'rime') ring(c, x, y, r, true);
		}
		if (station && size > 0) {
			c.save();
			c.globalAlpha = size;
			c.translate(Math.round(Math.min(width - 36, x + radius * 1.37)), Math.round(y + radius * 0.32 + Math.sin(time * 0.61) * 2));
			c.scale(size, size);
			stationView(c, station, time);
			c.restore();
		}
		if (warp > 0) halo(c, x, y, width * 0.76, '#b6fbff', warp * 0.76);
		tug(c, x - radius * (1.36 - Math.sin(time * 0.17) * 0.27) + warp * radius, y + radius * 0.79 + 4 * Math.sin(time * 0.41), time, warp);
	};
	return {
		draw,
		dispose() {
			body = undefined;
			last = undefined;
			background.canvas.width = background.canvas.height = 1;
			canvas.width = canvas.height = 1;
		},
	};
};
