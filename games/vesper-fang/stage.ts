import type { Battle } from './contract';
import { wallPositions } from './techniques';

type Brush = CanvasRenderingContext2D;
const ink = '#090d1c';
const themes = [
	{ sky: '#082138', haze: '#7dd7cf', stone: '#435871', rim: '#98d4d5', lacquer: '#863a39', petal: '#fa5d3d', gold: '#ffc67a' },
	{ sky: '#241328', haze: '#fb713d', stone: '#774549', rim: '#ffbd7c', lacquer: '#62282a', petal: '#ffac44', gold: '#ffac53' },
	{ sky: '#1e163b', haze: '#c39cef', stone: '#59547b', rim: '#c1b9f2', lacquer: '#62407e', petal: '#ffafea', gold: '#ffd88a' },
	{ sky: '#402143', haze: '#ffbc70', stone: '#896063', rim: '#ffde9a', lacquer: '#9b3737', petal: '#ffde7c', gold: '#ffce67' },
] as const;
type Palette = typeof themes[number];

const wrap = function(n: number, period: number) {
	return n - Math.floor(n / period) * period;
};

const seeded = function(seed: number) {
	return function(limit = 1) {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed * limit / 4294967296;
	};
};

const tile = function(w: number, h: number, paint: (c: Brush) => void) {
	const sheet = document.createElement('canvas');
	sheet.width = w;
	sheet.height = h;
	const c = sheet.getContext('2d');
	if (c) paint(c);
	return sheet;
};

const shape = function(c: Brush, color: string, ...points: number[]) {
	c.beginPath();
	for (let i = 0; i < points.length; i += 2) c.lineTo(points[i] ?? 0, points[i + 1] ?? 0);
	c.closePath();
	c.fillStyle = color;
	c.fill();
};

const box = function(c: Brush, color: string | CanvasGradient, x: number, y: number, w: number, h: number) {
	c.fillStyle = color;
	c.fillRect(x, y, w, h);
};

const shade = function(c: Brush, y: number, h: number, ...colors: string[]) {
	const tint = c.createLinearGradient(0, y, 0, y + h);
	colors.forEach((color, i) => tint.addColorStop(i / (colors.length - 1), color));
	return tint;
};

const halo = function(c: Brush, x: number, y: number, radius: number, color: string) {
	const glow = c.createRadialGradient(x, y, 0, x, y, radius);
	glow.addColorStop(0, color + 'd4');
	glow.addColorStop(0.32, color + '66');
	glow.addColorStop(1, color + '00');
	box(c, glow, x - radius, y - radius, radius * 2, radius * 2);
};

const panorama = function(c: Brush, palette: Palette) {
	const random = seeded(72);
	box(c, shade(c, 0, 590, palette.sky, palette.haze), 0, 0, 1440, 590);
	halo(c, 848, 205, 245, palette.rim);
	c.fillStyle = '#ffefd5';
	c.beginPath();
	c.arc(848, 205, 94, 0, 2 * Math.PI);
	c.fill();
	for (let layer = 0; layer < 4; ++layer) {
		const ridge = [0, 600];
		let height = 295 + layer * 61;
		for (let x = 0; x <= 1440; x += 12) {
			height += (305 + 61 * layer - height) * 0.07 + random(40) - 20;
			ridge.push(x, height + 54 * Math.sin(0.013 * x + layer * 7));
		}
		shape(c, palette.sky + '69', ...ridge, 1440, 600);
	}
	for (let i = 0; i < 4; ++i) {
		const x = [105, 500, 1125, 1370][i] ?? 0;
		const y = 349 + random(71);
		box(c, palette.sky, x - 36, y - 70, 72, 260);
		box(c, palette.sky, x - 2, y - 162, 4, 103);
		for (let j = 0; j < 4; ++j) {
			const top = y - 65 + 36 * j;
			const w = 56 + 8 * j;
			shape(c, palette.sky, x - w, top - 8, x - 47, top - 9, x, top - 41, x + 47, top - 9, x + w, top - 8,
				x + w + 10, top - 17, x + w, top, x, top + 5, x - w, top, x - w - 10, top - 17);
			for (let k = -3; k <= 3; ++k) box(c, palette.gold + 'b8', x + k * 9 - 2, top + 9, 4, 7);
		}
	}
};

const lamp = function(c: Brush, x: number, y: number, p: Palette) {
	c.save();
	c.translate(x, y);
	box(c, ink, -6, 15, 12, 127);
	box(c, p.stone, -6, 22, 3, 86);
	shape(c, ink, -19, 14, 19, 14, 17, 21, -17, 21);
	shape(c, ink, -17, -16, 17, -16, 14, 16, -14, 16);
	halo(c, 0, 6, 82, '#ff802c');
	box(c, shade(c, -14, 28, '#ff7024', '#fff6aa', '#ff8026'), -12, -14, 24, 28);
	for (const i of [-8, 7]) box(c, '#532539', i, -14, 1, 28);
	box(c, '#7b2827', -12, 9, 24, 1);
	shape(c, ink, -27, -12, -21, -15, -4, -25, 0, -40, 4, -25, 22, -15, 27, -12);
	shape(c, p.stone, -27, -12, -5, -25, 1, -25, -12, -15);
	box(c, p.stone, -20, 15, 40, 2);
	c.restore();
};

const grass = function(c: Brush, x: number, y: number, size: number, tint: string, random: ReturnType<typeof seeded>) {
	for (let blade = 0; blade < 10; ++blade) {
		const dx = (random() - 0.5) * size * 1.7;
		const h = size * (0.25 + random());
		shape(c, tint, x - 4, y, x + dx * 0.27 - 2, y - 0.56 * h, x + dx, y - h,
			x + dx * 0.27 + 3, y - 0.52 * h, x + 7, y);
	}
};

const railing = function(c: Brush, p: Palette, stage: number) {
	const random = seeded(438 + stage);
	for (let i = 0; i < 8; i++) {
		const x = i * 120;
		if (stage === 1 && i % 2 === 0) {
			for (let j = 0; j < 24; j++) {
				const t = j / 24;
				c.strokeStyle = ink;
				c.lineWidth = 4;
				c.beginPath();
				c.ellipse(x + j * 10 + 12, 137 + 128 * t * (1 - t), 8, j % 2 ? 2 : 4, (0.5 - t) * 0.94, 0, 2 * Math.PI);
				c.stroke();
			}
		} else if (stage !== 1 && (i !== 2 && i !== 6 || stage === 3)) {
			for (const y of [146, 174]) {
				box(c, ink, x, y, 120, y === 146 ? 12 : 5);
				box(c, p.lacquer, x, y, 120, y === 146 ? 7 : 3);
				box(c, p.rim + 'a6', x, y, 120, 1);
			}
			for (let j = 0; j < 6; ++j) box(c, ink, x + 20 * j, 158, 5, 51);
			if (stage === 3) {
				shape(c, p.gold, x + 14, 158, x + 62, 173, x + 110, 158, x + 62, 179);
				box(c, p.gold, x, 146, 120, 2);
			}
		}
		if (stage === 1 && i % 2 !== 0) continue;
		box(c, ink, x, 133, 16, 88);
		box(c, p.lacquer, x + 2, 133, 8, 61);
		shape(c, ink, x - 3, 137, x + 8, 125, x + 19, 137);
		box(c, p.gold + '9c', x - 2, 137, 20, 2);
	}
	if (stage === 1) {
		for (let i = 0; i < 38; ++i) {
			const x = random(960);
			const y = 180 + random(27);
			shape(c, ink, x - 45, 215, x - 8, y + 4, x + 18, y, x + 31, 211);
			shape(c, p.lacquer, x - 26, y + 14, x - 8, y + 4, x + 18, y, x + 2, y + 7);
		}
		for (const x of [248, 728]) {
			halo(c, x, 97, 118, '#ff761e');
			shape(c, ink, x - 31, 110, x + 31, 110, x + 10, 138, x - 10, 138);
			box(c, p.petal, x - 30, 110, 60, 3);
		}
	} else {
		for (let i = 0; i < 29; ++i) grass(c, random(960), 211, 18 + random(31), ink, random);
		for (const x of [128, 608]) lamp(c, x, 100, p);
	}
};

const firelight = function(c: Brush, camera: number, time: number, forge: boolean) {
	const first = forge ? 248 : 128;
	for (let x = first - wrap(camera, 480) - 480; x < 1360; x += 480) {
		if (x < -80) continue;
		const phase = (x + camera) * 0.019 + time * 8;
		if (!forge) {
			c.globalAlpha = 0.17 + 0.09 * Math.cos(phase);
			halo(c, x, 470, 62, '#ffbd75');
			continue;
		}
		c.globalAlpha = 0.77;
		for (let j = -2; j <= 2; ++j) {
			const bend = 7 * Math.sin(phase * 1.57 + j);
			const top = 429 + 11 * Math.abs(j) + 9 * Math.cos(phase + j);
			const base = x + j * 8;
			c.fillStyle = j === 0 ? '#fff3aa' : Math.abs(j) === 1 ? '#ffc23d' : '#ff6b21';
			c.beginPath();
			c.moveTo(base - 10, 480);
			c.bezierCurveTo(base - 14, 462, base + bend, 458, base + 2 * bend, top);
			c.bezierCurveTo(base + bend, 464, base + 14, 454, base + 8, 480);
			c.fill();
		}
	}
};

// Pointed crowns and an unbroken shaft distinguish the bounce posts from
// the wide, bright surfaces the player can land on.
const shrine = function(c: Brush, p: Palette) {
	c.translate(64, 0);
	box(c, ink, -17, 63, 34, 345);
	box(c, shade(c, 65, 330, p.lacquer, '#341a32', p.lacquer), -14, 65, 28, 330);
	box(c, '#24182a', -9, 65, 18, 330);
	for (const side of [-1, 1]) {
		c.save();
		c.scale(side, 1);
		box(c, '#d89152', 13, 62, 1, 332);
		shape(c, ink, 0, 0, 7, 29, 31, 50, 43, 43, 36, 61, 24, 65, 19, 73, 0, 77);
		shape(c, p.stone, 1, 21, 6, 35, 24, 52, 12, 51);
		shape(c, p.gold, 0, 52, 31, 55, 41, 47, 34, 58, 0, 57);
		shape(c, '#b27142', 0, 62, 25, 62, 17, 68, 0, 67);
		shape(c, ink, 0, 378, 19, 368, 24, 385, 31, 391, 32, 410, 0, 410);
		shape(c, p.stone, 0, 382, 17, 375, 21, 386, 0, 391);
		shape(c, p.gold, 0, 394, 29, 389, 29, 392, 0, 396);
		c.restore();
	}
	shape(c, p.gold, 0, 7, 4, 32, 0, 45, -4, 32);
	shape(c, '#831d38', -20, 72, 20, 82, 20, 96, -20, 87);
	shape(c, '#d63435', -20, 83, 20, 71, 20, 83, -20, 96);
	for (const y of [131, 232, 333]) {
		shape(c, ink, 0, y - 42, 23, y, 0, y + 42, -23, y);
		shape(c, '#ab673f', 0, y - 35, 20, y, 0, y + 35, -20, y);
		shape(c, '#391e31', 0, y - 29, 16, y, 0, y + 29, -16, y);
		halo(c, 0, y, 33, '#d95614');
		for (const s of [-1, 1]) {
			shape(c, '#ffe192', s, y - 14, 14 * s, y, s, y + 14, s, y + 6, 6 * s, y, s, y - 6);
		}
	}
};

const posts = function(c: Brush, b: Battle, time: number, post: HTMLCanvasElement) {
	for (const x of wallPositions(b.width)) {
		if (x < b.camera - 80 || x > b.camera + 1360) continue;
		let gap = Math.abs(b.hero.x - x);
		for (const foe of b.enemies) gap = Math.min(gap, Math.abs(foe.x - x));
		c.save();
		c.translate(x - b.camera, 172);
		c.globalAlpha = .52 + .42 * Math.min(1, gap / 96);
		c.drawImage(post, -64, 0);
		// The short ends of the binding flutter independently in the wind.
		c.translate(-18, 85);
		const wave = Math.sin(time * 4 + x);
		shape(c, '#92172f', 4, 0, -8, 1, -19, 23, -26 + 4 * wave, 31, -15, 28, -15, 33, -7, 21);
		shape(c, '#df3634', 3, -2, -8, 2, -9, 29, -21 - 5 * wave, 58, -9, 50, -9, 58, -1, 34);
		shape(c, '#ff8352', 3, -2, -7, 2, -9, 20, -5, 6);
		c.restore();
	}
};

// The gold clasps, ceramic tiles and knotted straw ties stay attached to
// their landing. The dark undercut keeps the collision edge legible in fog.
const ledge = function(c: Brush, p: Palette, w: number, stage: number) {
	const random = seeded(w);
	c.translate(8, 11);
	const mid = w / 2;
	shape(c, ink, -6, -5, 12, 0, w - 12, 0, w + 6, -5, w - 5, 12, w - 31, 20, 33, 20, 5, 12);
	shape(c, p.lacquer, 15, 9, w - 15, 9, w - 30, 16, 27, 16);
	box(c, ink, 14, 7, w - 28, 3);
	box(c, p.gold, 24, 13, w - 48, 1);
	for (let i = 15; i < w - 26; i += 22) {
		shape(c, p.stone, i, 0, i + 20, 0, i + 17, 6, i + 4, 6);
		box(c, p.rim + '75', i + 4, 4, 14, 1);
	}
	for (const side of [-1, 1]) {
		c.save();
		c.translate(mid - (mid - 5) * side, 0);
		c.scale(side, 1);
		shape(c, '#a36c4a', -8, -3, 12, 5, 26, 5, 36, 21, 19, 18, -1, 10);
		shape(c, p.gold, -8, -5, 11, 2, 20, 2, 28, 11, 11, 7);
		shape(c, ink, 4, 5, 22, 9, 24, 14);
		c.restore();
	}
	box(c, p.rim, 0, -1, w, 3);
	box(c, '#fff9d5', 0, -1, w, 1);
	for (let i = 0; i < w / 5; ++i) {
		const x = 9 + random(w - 23);
		shape(c, random() > 0.44 ? p.petal : p.rim, x, 0, x + 4, -1 - random(3), x + 7, 0);
	}
	c.beginPath();
	c.moveTo(29, 19);
	c.quadraticCurveTo(mid, 50, w - 29, 19);
	c.strokeStyle = '#241929';
	c.lineWidth = 4;
	c.stroke();
	c.strokeStyle = '#c18a56';
	c.lineWidth = 2;
	c.stroke();
	for (const t of [0.18, 0.5, 0.82]) {
		const x = 29 + t * (w - 58);
		const y = 19 + 62 * t * (1 - t);
		if (stage === 2) {
			for (let k = 0; k < 4; ++k) {
				const hang = 3 + random(11);
				for (let j = 0; j < hang; j++) {
					const dx = x + 6 * k + random(4) - 10;
					const dy = y + 3 * j;
					shape(c, j < 4 ? '#7e55ab' : p.petal, dx, dy, dx - 4, dy + 2, dx - 2, dy + 6, dx + 2, dy + 3);
				}
			}
		} else {
			shape(c, '#a96542', x, y - 2, x + 4, y, x + 3, y + 5, x - 3, y + 5, x - 4, y);
			shape(c, t === 0.5 ? p.petal : '#d7bf98', x - 3, y + 4, x + 3, y + 4, x + 6, y + 20,
				x + 1, y + 16, x - 3, y + 23);
			box(c, '#6d3433', x - 1, y + 7, 2, 6);
		}
	}
};

const bridge = function(c: Brush, p: Palette, stage: number) {
	const random = seeded(stage * 81 + 853);
	box(c, shade(c, 0, 154, p.stone, ink, '#070918'), 0, 0, 960, 164);
	for (let x = 0; x < 960; x += 120) {
		shape(c, '#070c1a', x, 0, x + 119, 0, x + 115, 9, x + 3, 9);
		shape(c, p.rim + 'bd', x, 0, x + 118, 0, x + 114, 7, x + 4, 7);
		shape(c, ink, x, 11, x + 118, 11, x + 109, 29, x + 13, 29);
		shape(c, p.stone, x + 5, 13, x + 112, 13, x + 107, 25, x + 13, 25);
		shape(c, p.rim + '7f', x + 4, 13, x + 112, 13, x + 105, 16, x + 13, 16);
	}
	box(c, ink, 0, 30, 960, 23);
	box(c, p.lacquer, 0, 34, 960, 9);
	box(c, p.gold + '99', 0, 35, 960, 2);
	box(c, p.stone, 0, 48, 960, 2);
	for (let x = 60; x < 960; x += 120) {
		shape(c, ink, x - 30, 25, x, 14, x + 30, 25, x, 71);
		shape(c, p.lacquer, x - 21, 28, x, 20, x + 21, 28, x, 62);
		shape(c, p.gold, x - 13, 31, x, 24, x + 13, 31, x, 47);
		shape(c, '#472034', x - 8, 32, x, 29, x + 8, 32, x, 41);
	}
	for (let i = 0; i < 280; ++i) {
		const x = random(956);
		const y = random(49);
		box(c, random() > 0.48 ? '#ffecd832' : '#0d122944', x, y, 1 + random(19), 1 + random(2));
	}
	for (let i = 0; i < 110; ++i) {
		const x = random(955);
		const y = random(8);
		shape(c, i % 2 ? p.petal : p.lacquer, x, y, x - 6, y - random(5), x + 3, y - random(4), x + 7, y);
	}
	box(c, p.rim, 0, 0, 960, 2);
};

const brushwood = function(c: Brush, p: Palette, stage: number) {
	const random = seeded(854 + stage);
	if (stage === 1) {
		box(c, shade(c, 70, 90, '#140a1b00', '#581c24a3', '#c44015a6'), 0, 70, 960, 90);
		for (let x = -45; x < 960; x += 43) {
			const y = 108 + random(32);
			shape(c, ink, x - 16, 158, x - 6, y, x + 18, y - 12, x + 47, y - 6, x + 51, 158);
			shape(c, '#ab411f', x - 6, y, x + 18, y - 12, x + 47, y - 6, x + 19, y - 9);
			shape(c, '#3d1927', x - 6, y, x + 19, y - 9, x + 27, y + 8, x - 8, y + 21);
			if (random() > 0.6) {
				shape(c, p.petal, x + 13, y - 9, x + 6, y, x + 14, y + 2, x, y + 13,
					x + 9, y + 4, x + 3, y + 1);
			}
		}
		return;
	}
	for (let x = 0; x < 960; x += 19) {
		const top = 119 - random(27) - Math.cos(x * 0.014) * 14;
		shape(c, '#060916', x, 152, x, top + 18, x + 27, top, x + 56, 152);
		grass(c, x, 143, 11 + random(43), '#050816', random);
		if (random() > 0.77) {
			const y = 119 + random(21);
			shape(c, '#0b101c', x, 146, x + 7, y, x + 5, 146);
			for (let i = 0; i < 6; ++i) {
				const dx = x + random(22) - 3;
				const dy = y - random(11);
				shape(c, i % 2 ? p.lacquer : p.petal, x + 7, y, dx - 2, dy, dx + 5, dy - 1);
			}
		}
	}
};

// Bake all fine brushwork into bounded, reusable layers. Only the
// active biome's tiles are retained as the climb advances.
const scenery = function(stage: number) {
	const p = themes[stage] ?? themes[0];
	let fallback: HTMLCanvasElement | undefined;
	return {
		stage, p,
		fallback() { return fallback ??= tile(1440, 590, c => panorama(c, p)); },
		rail: tile(960, 222, c => railing(c, p, stage)),
		post: tile(128, 408, c => shrine(c, p)),
		floor: tile(960, 164, c => bridge(c, p, stage)),
		foreground: tile(960, 152, c => brushwood(c, p, stage)),
		edges: new Map<number, HTMLCanvasElement>(),
		shade: tile(1280, 580, function(c) {
			box(c, shade(c, 0, 580, '#070e2199', '#0c102109', '#10152a44', '#0b112650', p.haze + '76'), 0, 0, 1280, 580);
		}),
	};
};
let current: ReturnType<typeof scenery> | undefined;

const repeat = function(c: Brush, sheet: HTMLCanvasElement, camera: number, y: number) {
	for (let x = -14 - wrap(camera - 14, sheet.width); x < 1294; x += sheet.width) c.drawImage(sheet, x, y);
};

const motes = function(c: Brush, battle: Battle, time: number, p: Palette, near: boolean) {
	const fire = battle.options.stage === 1;
	const random = seeded(battle.options.seed + (near ? 3200 : 71));
	const count = near ? 16 : 71;
	for (let i = 0; i < count; i++) {
		const depth = near ? 1.34 : 0.31 + random(0.45);
		const spin = random(6.28) + time * (0.85 + random(2.3));
		const x = -36 + wrap(random(1360) + depth * (time * 61 - battle.camera) + 18 * Math.sin(spin), 1360);
		const y = -18 + wrap(random(735) + depth * time * (fire ? -112 : 46 + random(42)), 735);
		const size = depth * (3.4 + random(3.7));
		c.save();
		c.translate(x, y);
		c.rotate(spin);
		c.scale(0.8 + Math.cos(spin * 1.4) * 0.47, 1);
		c.globalAlpha = near ? 0.63 : 0.43 + 0.39 * Math.sin(spin * 0.71);
		shape(c, i % 4 ? p.petal : p.gold, -size, 0, 0, -size * 0.55, 1.3 * size, 0, 0, size * 0.45);
		c.restore();
	}
};

const weather = function(c: Brush, battle: Battle, time: number, p: Palette) {
	const { stage, room } = battle.options;
	if (room === 0) return;
	c.save();
	if (room === 3 && (stage === 0 || stage === 2)) {
		box(c, '#191c4560', -14, -14, 1308, 594);
		const random = seeded(782);
		c.beginPath();
		for (let i = 0; i < 210; ++i) {
			const depth = 0.5 + random(0.65);
			const x = wrap(random(1310) - depth * (267 * time + battle.camera), 1310);
			const y = wrap(random(625) + depth * 939 * time, 625) - 40;
			c.moveTo(x, y);
			c.lineTo(x - depth * 6, y + depth * 21);
		}
		c.strokeStyle = '#d6f4ff42';
		c.lineWidth = 1.2;
		c.stroke();
	} else {
		const random = seeded(room * 511);
		const sun = stage >= 2 ? 1020 : 436;
		const color = stage === 1 || stage === 3 ? p.gold : p.haze;
		for (let i = 0; i < 7; ++i) {
			const x = random(1500) - 110;
			const width = 55 + random(112);
			const base = x + (x - sun) * 0.45 + Math.sin(i + time * 0.55) * 27;
			c.globalAlpha = (room === 4 ? 0.117 : 0.078) * (0.73 + Math.sin(i + time) * 0.27);
			const beam = c.createLinearGradient(x, 0, x + width, -(base - x) * width / 590);
			beam.addColorStop(0, color + '00');
			beam.addColorStop(0.41, color);
			beam.addColorStop(1, color + '00');
			c.beginPath();
			c.moveTo(x, 0);
			c.lineTo(x + width + 18, 0);
			c.lineTo(base + width + 18, 580);
			c.lineTo(base, 580);
			c.fillStyle = beam;
			c.fill();
		}
	}
	c.restore();
};

export const drawStage = function(c: Brush, battle: Battle, time: number, background: HTMLImageElement) {
	const stage = battle.options.stage;
	if (current?.stage !== stage) current = scenery(stage);
	const layers = current;
	const camera = battle.camera;
	const progress = battle.width <= 1280 ? 0.5 : camera / (battle.width - 1280);
	const image = background.complete && background.naturalWidth ? background : layers.fallback();
	const w = image.width;
	const h = image.height;
	const zoom = (battle.options.room % 3) * 0.055;
	const scale = Math.max(1440 / w, 608 / h) * (1 + zoom);
	// Leave overscan for hit shake, including at both ends of the arena.
	c.drawImage(image, -14 + (1308 - w * scale) * progress, Math.min(-14, (580 - h * scale) * 0.12), w * scale, h * scale);
	c.drawImage(layers.shade, 0, 0);
	weather(c, battle, time, layers.p);
	c.save();
	c.globalAlpha = 0.63;
	repeat(c, layers.rail, camera * 0.87, 370);
	firelight(c, camera * 0.87, time, stage === 1);
	c.restore();
	posts(c, battle, time, layers.post);
	motes(c, battle, time, layers.p, false);
	repeat(c, layers.floor, camera, 580);
	for (const {x, y, w} of battle.platforms) {
		if (x + w < camera - 14 || x > camera + 1294) continue;
		let platform = layers.edges.get(w);
		if (!platform) {
			platform = tile(w + 16, 104, c => ledge(c, layers.p, w, stage));
			layers.edges.set(w, platform);
		}
		c.drawImage(platform, x - camera - 8, y - 11);
	}
};

export const drawForeground = function(c: Brush, battle: Battle, time: number) {
	if (!current) return;
	c.save();
	c.globalAlpha = 0.59;
	repeat(c, current.foreground, battle.camera * 1.3, 568);
	c.restore();
	motes(c, battle, time, current.p, true);
};
