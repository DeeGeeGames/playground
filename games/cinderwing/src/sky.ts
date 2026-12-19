const generator = function (seed: number) {
	return function () { return (seed = seed * 16807 % 2147483647) / 2147483647; };
};

const daylight = ['#fff9dd', '#ffeece', '#bbcbeb', '#6991ce'] as const;
const light = [
	daylight,
	['#ffecca', '#ffd0a6', '#df927d', '#ab6172'],
	['#ffd29a', '#f08a73', '#986381', '#4e406b'],
	['#99ecff', '#5ea8e5', '#4259af', '#1d326c'],
	['#b6aeff', '#7d66bf', '#453778', '#261b4c'],
	['#fffbd2', '#ffc182', '#cf8a8e', '#826ba5'],
] as const;

// Paint the same billows and windblown edges each flight. Cache these small
// layers separately from the landscape so they can pass at different speeds.
const bank = function (level: number, seed: number) {
	const canvas = document.createElement('canvas');
	canvas.width = 640;
	canvas.height = 200;
	const c = canvas.getContext('2d');
	if (!c) throw new Error('Missing cloud canvas');
	const random = generator(seed + 79 * level);
	const detail = generator(seed + 31);
	const [rim, sun, mist, shadow] = light[level] ?? daylight;
	const billow = function (x: number, y: number, radius: number, depth: number) {
		c.moveTo(x + radius * 1.35, y);
		c.ellipse(x, y, radius * 1.35, radius, 0, 0, Math.PI * 2);
		if (depth === 0) return;
		for (let i = 0; i < 8; i++) {
			const angle = random() * 3.9 - 3.5;
			const offset = radius * (0.81 + random() * 0.22);
			billow(x + 1.35 * Math.cos(angle) * offset, y + Math.sin(angle) * offset, radius * (0.08 + random() * 0.31), depth - 1);
		}
	};
	c.scale(1, 0.8);
	for (let i = 0; i < 28; i++) {
		const x = 65 + random() * 510;
		const height = Math.sin((x - 65) * Math.PI / 510);
		const radius = 6 + height * (13 + 35 * random());
		const y = 165 - radius * (0.12 + random() * 0.98);
		const ink = c.createLinearGradient(x + radius * 0.5, y - radius, x, y + radius);
		ink.addColorStop(0, rim);
		ink.addColorStop(0.18, sun);
		ink.addColorStop(0.48, mist);
		ink.addColorStop(1, shadow);
		c.fillStyle = ink;
		c.beginPath();
		billow(x, y, radius, 2);
		c.fill();
		c.globalAlpha = 0.22;
		for (let k = 0; k < 12; k++) {
			const angle = detail() * 5 - 3.7;
			const offset = detail() * radius;
			c.fillStyle = k % 3 ? sun : shadow;
			c.beginPath();
			billow(x + 1.35 * offset * Math.cos(angle), y + offset * Math.sin(angle), (0.1 + detail() * 0.23) * radius, 1);
			c.fill();
		}
		c.globalAlpha = 1;
	}
	c.globalCompositeOperation = 'destination-in';
	const fade = c.createLinearGradient(0, 125, 0, 210);
	fade.addColorStop(0, '#fff');
	fade.addColorStop(1, '#fff0');
	c.fillStyle = fade;
	c.fillRect(0, 0, 640, 250);
	return canvas;
};

const banks = new WeakMap<HTMLImageElement, HTMLCanvasElement[]>();

const clouds = function (ctx: CanvasRenderingContext2D, background: HTMLImageElement, level: number, time: number) {
	let shapes = banks.get(background);
	if (!shapes) {
		shapes = [bank(level, 37), bank(level, 291)];
		banks.set(background, shapes);
	}
	for (const [index, image] of shapes.entries()) {
		const x = 1020 - (time * 88 + index * 944 + 326) % 1888;
		ctx.globalAlpha = level === 3 || level === 5 ? 0.15 : 0.3;
		ctx.drawImage(image, x, 51 + 53 * index, 570, 63);
		ctx.globalAlpha = 0.4;
		ctx.drawImage(image, 1030 - (time * 132 + index * 1160 + 740) % 2320, 312 + index * 60, 620, 103);
		ctx.globalAlpha = 0.84;
		ctx.drawImage(image, 980 - (time * 517 + index * 1190 + 1300) % 2380, 409 + index * 16, 845, 168);
	}
};

const flock = function (ctx: CanvasRenderingContext2D, time: number) {
	const x = 1090 - (time * 102 + 253) % 2100;
	const y = 155 + 74 * Math.sin(time * 0.31);
	ctx.globalAlpha = 0.8;
	ctx.fillStyle = '#fffaf3';
	ctx.beginPath();
	for (let i = 0; i < 7; i++) {
		const px = x + Math.sin(i * 49) * 77;
		const py = y + Math.sin(i * 14 + time * 0.72) * 22;
		const height = 2 + Math.sin(9 * time + i) * 2.8;
		ctx.moveTo(px - 6, py - height);
		ctx.quadraticCurveTo(px - 3, py - 2, px, py);
		ctx.quadraticCurveTo(px + 3, py - 2, px + 6, py - height);
		ctx.quadraticCurveTo(px + 3, py - 1, px, py + 2);
		ctx.closePath();
	}
	ctx.fill();
};

const lightning = function (ctx: CanvasRenderingContext2D, time: number) {
	const phase = (time + 1.5) % 6.3;
	if (phase > 0.75) return;
	const cycle = Math.floor((time + 1.5) / 6.3);
	const x = 480 + 360 * Math.sin(cycle * 8.8);
	ctx.globalAlpha = (0.75 - phase) * (phase > 0.12 && phase < 0.23 ? 0.3 : 0.9);
	const glow = ctx.createRadialGradient(x, 105, 0, x, 105, 390);
	glow.addColorStop(0, '#eee4ff');
	glow.addColorStop(1, '#917fff00');
	ctx.fillStyle = glow;
	ctx.fillRect(0, 0, 960, 540);
	const random = generator(cycle + 137);
	const fork = function (px: number, py: number, drift: number, length: number) {
		ctx.moveTo(px, py);
		for (let i = 0; i < length; i++) {
			px += drift + (random() - 0.5) * 10;
			py += (random() - 0.12) * 8;
			ctx.lineTo(px, py);
			if (length > 30 && i % 16 === 3) {
				fork(px, py, random() < 0.5 ? -4 : 4, 17);
				ctx.moveTo(px, py);
			}
		}
	};
	ctx.beginPath();
	fork(x, 0, random() * 3 - 1.5, 90);
	const bolt = ctx.createLinearGradient(0, 0, 0, 242);
	bolt.addColorStop(0, '#fff');
	bolt.addColorStop(1, '#e3d2ff00');
	ctx.strokeStyle = bolt;
	ctx.lineJoin = 'round';
	ctx.lineWidth = 1.3;
	ctx.stroke();
	ctx.globalAlpha *= 0.26;
	ctx.lineWidth = 5;
	ctx.stroke();
};

// Drift in virtual pixels per second. The length of each trail follows
// its movement over a short exposure, so nearby rain streaks the most.
const weather = [
	undefined,
	{ count: 42, speed: 289, fall: -20, color: '#ffe1a5', alpha: 0.42 },
	{ count: 36, speed: 241, fall: -75, color: '#ffb559', alpha: 0.74 },
	{ count: 84, speed: 245, fall: 65, color: '#d5faff', alpha: 0.55 },
	{ count: 150, speed: 733, fall: 585, color: '#e4edff', alpha: 0.26 },
];

const wind = function (ctx: CanvasRenderingContext2D, level: number, time: number) {
	const random = generator(9407);
	const air = weather[level];
	if (air) {
		ctx.strokeStyle = air.color;
		ctx.lineCap = 'round';
		for (let i = 0; i < air.count; i++) {
			const depth = 0.45 + random();
			const t = time * depth;
			const x = 972 - (random() * 1120 + t * air.speed) % 1120;
			const y = ((random() * 600 + t * air.fall) % 600 + 600) % 600;
			const exposure = depth * (level === 4 ? 0.026 : 0.012);
			ctx.globalAlpha = air.alpha * (0.7 + 0.3 * Math.sin(i * 14 + t * 3.6));
			ctx.lineWidth = level === 4 ? 1 : 1.4 * depth;
			ctx.beginPath();
			ctx.moveTo(x, y);
			ctx.lineTo(x + air.speed * exposure, y - air.fall * exposure);
			ctx.stroke();
		}
	}
	ctx.fillStyle = '#fff';
	ctx.globalAlpha = 0.17;
	ctx.beginPath();
	for (let i = 0; i < 24; i++) {
		const speed = 770 + random() * 790;
		const x = 963 - (random() * 1430 + time * speed) % 1430;
		const y = random() * 540;
		ctx.moveTo(x, y);
		ctx.lineTo(x + speed * 0.017, y + 1.65);
		ctx.lineTo(x + speed * 0.106, y);
		ctx.closePath();
	}
	ctx.fill();
};

export const drawSky = function (ctx: CanvasRenderingContext2D, background: HTMLImageElement, level: number, seconds: number): void {
	ctx.save();
	// Keep the moon and lighthouse inside the crop as the camera advances.
	const pan = Math.tanh(seconds / 68);
	const x = level === 5 ? -65 - 18 * pan : -8 - 72 * pan;
	const y = (level === 3 || level === 5 ? -13 : -41) + 4 * Math.sin(seconds * 0.39);
	ctx.drawImage(background, x, y, 1048, 590);
	if (level === 3 || level === 5) {
		ctx.fillStyle = '#fff';
		for (let i = 0; i < 45; i++) {
			const u = x + (i * 661 % 1048);
			const v = y + (i * 71 % 140);
			ctx.globalAlpha = Math.max(0, Math.sin(i + seconds * 1.7)) ** 8;
			ctx.fillRect(u - 2, v, 5, 0.7);
			ctx.fillRect(u, v - 2, 0.7, 5);
		}
	}
	if (level === 4) lightning(ctx, seconds);
	clouds(ctx, background, level, seconds);
	if (level === 0 || level === 5) flock(ctx, seconds);
	wind(ctx, level, seconds);
	ctx.restore();
};
