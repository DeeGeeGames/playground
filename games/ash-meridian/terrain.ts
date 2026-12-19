import type { Battle, Hex, Tile } from './combat-types';
import type { Biome } from './model';
import { COLUMNS, ROWS, random } from './combat-map';

type Pen = CanvasRenderingContext2D;
type Palette = readonly [string, string, string, string, string, string, string];
interface Land {
	earth: Palette;
	stone: Palette;
	leaves: Palette;
	water: Palette;
	grid: string;
	twilight: string;
}
const pools = ['#152138', '#254156', '#2a6573', '#3a8289', '#5ba4a4', '#91c9c1', '#daf4d0'] as const;
const lands: Record<Biome, Land> = {
	desert: {
		earth: ['#70434b', '#955148', '#af6550', '#be7356', '#c9805d', '#d98f63', '#f5b779'],
		stone: ['#3a3042', '#543545', '#7c4548', '#994d43', '#b96a50', '#d88154', '#ffc184'],
		leaves: ['#443749', '#47414a', '#606146', '#929152', '#adb054', '#c8ba5c', '#ffdc83'],
		water: pools, grid: '#45243570', twilight: '#341d37',
	},
	tundra: {
		earth: ['#3a4a68', '#567094', '#728cad', '#8ca4bf', '#aac1d1', '#c3d7dd', '#e4efee'],
		stone: ['#1a2d48', '#2b4663', '#406282', '#4c7293', '#6686a3', '#8daeba', '#dce9e9'],
		leaves: ['#162944', '#223d5d', '#2a5367', '#4e7389', '#6598a4', '#a3c9d2', '#eaf6ee'],
		water: ['#182947', '#22436b', '#266693', '#387ba6', '#6eabc0', '#a9d8e6', '#ebffff'],
		grid: '#1b375983', twilight: '#142b51',
	},
	marsh: {
		earth: ['#1c3441', '#314d4b', '#4c6958', '#678355', '#849454', '#98a65c', '#ced076'],
		stone: ['#1f3040', '#28394b', '#405453', '#57645b', '#6b7b65', '#89956e', '#c3c779'],
		leaves: ['#102837', '#143e41', '#215648', '#34784d', '#609852', '#9fbf50', '#dfd762'],
		water: pools, grid: '#122a3c88', twilight: '#0c2c38',
	},
};

export const tileWidth = 76;
const half = tileWidth / 2;
const first = { x: 66, y: 84 };
export const worldWidth = first.x * 2 + (COLUMNS - .5) * tileWidth;
export const worldHeight = first.y + (ROWS - 1) * 57 + 60;
const margin = 300;
export const screen = function (h: Hex, elevation = 0) {
	return { x: first.x + tileWidth * h.x + (h.y % 2) * half, y: first.y + h.y * 57 - Math.max(0, elevation) * 7 };
};

export const outline = function (c: Pen, x: number, y: number, radius = half) {
	const r = radius;
	c.beginPath();
	c.moveTo(x, y - r);
	c.lineTo(x + r, y - r / 2);
	c.lineTo(x + r, y + r / 2);
	c.lineTo(x, y + r);
	c.lineTo(x - r, y + r / 2);
	c.lineTo(x - r, y - r / 2);
	c.closePath();
};

const fill = function (c: Pen, color: string, x: number, y: number, w: number, h: number) {
	c.fillStyle = color;
	c.fillRect(Math.round(x), Math.round(y), w, h);
};

// Soft patches of wind-blown dust / snow / moss, stepped into a small ramp.
// Map geometry seeds all texture so a loaded save has the same scenery.
const soil = function (c: Pen, land: Land, rng: () => number) {
	const w = c.canvas.width, h = c.canvas.height;
	const pixels = c.createImageData(w, h);
	const ramp = land.earth.map(hex => Number.parseInt(hex.slice(1), 16));
	const grid = Float32Array.from({ length: 256 * 256 }, rng);
	const noise = function (u: number, v: number) {
		const x = Math.floor(u), y = Math.floor(v);
		const dx = u - x, dy = v - y;
		const top = (y & 255) * 256, bottom = ((y + 1) & 255) * 256;
		const a = x & 255, b = (x + 1) & 255;
		return ((grid[top + a] ?? 0) * (1 - dx) + (grid[top + b] ?? 0) * dx) * (1 - dy)
			+ ((grid[bottom + a] ?? 0) * (1 - dx) + (grid[bottom + b] ?? 0) * dx) * dy;
	};
	for (let y = 0; y < h; y += 2) {
		for (let x = 0; x < w; x += 2) {
			const large = noise(x / 144, y / 86);
			const ridge = noise(x / 29, y / 16 + large * 1.8);
			const fine = noise(x / 8, y / 4);
			const grain = large * 3.1 + ridge * 1.7 + fine * .85 + rng() * .36;
			const color = ramp[Math.floor(1.1 + grain)] ?? 0;
			const p = (x + w * y) * 4;
			for (let j = 0; j < 2; j++) {
				const i = p + j * w * 4;
				pixels.data[i] = pixels.data[i + 4] = color >> 16;
				pixels.data[i + 1] = pixels.data[i + 5] = color >> 8 & 255;
				pixels.data[i + 2] = pixels.data[i + 6] = color & 255;
				pixels.data[i + 3] = pixels.data[i + 7] = 255;
			}
		}
	}
	c.putImageData(pixels, 0, 0);
};

const boulder = function (c: Pen, p: Palette, x: number, y: number, w: number, h: number, tip: number) {
	fill(c, '#10112355', x - w * .4, y - 2, w + Math.round(h * .4), 3);
	for (let i = 0; i < h; i++) {
		const height = i / h;
		const breadth = Math.floor(w * Math.min(1, 1.4 - height, .8 + i / 4));
		const left = x - breadth * .5 + i * tip * .2;
		const ridge = Math.floor(breadth * (.26 + height * .4));
		const cap = height > .85;
		const fault = i % 9 === 2 || i % 11 === 1;
		fill(c, cap ? p[5] : fault ? p[1] : p[2], left, y - i, breadth, 1);
		fill(c, cap ? p[6] : i === 0 ? p[1] : fault ? p[3] : p[4], left, y - i, ridge, 1);
		if (!cap) {
			fill(c, height > .75 ? p[3] : p[1], left + breadth - 2, y - i, 2, 1);
			if (h > 15) fill(c, height > .55 ? p[6] : p[5], left, y - i, 2, 1);
		}
	}
};
const fir = function (c: Pen, p: Palette, x: number, y: number, h: number, rng: () => number) {
	for (let i = 0; i < h / 2; i++) {
		fill(c, '#0b152e60', x + i * 1.5, y + i, Math.round((h - 2 * i) * .5), 1);
	}
	fill(c, p[0], x - 2, y - h * .58, 4, Math.round(h * .6));
	for (let k = 0; k < 3; k++) {
		const b = Math.round(y - (k * .21 + .12) * h);
		const length = Math.round((.55 - k * .04) * h);
		for (let i = 0; i < length; i++) {
			const w = Math.max(1, Math.floor((h - 4 * k) * .37 * (1 - i / length) + rng() * 2));
			fill(c, i < 3 ? p[0] : p[1], x - w, b - i, w * 2, 1);
			const light = i < length * .2 ? p[2] : k === 2 ? p[5] : p[4];
			fill(c, light, x - w, b - i, w, 1);
			fill(c, k === 2 ? p[6] : p[5], x - w, b - i, Math.max(1, Math.round(w * .45)), 1);
			if (w > 2) fill(c, p[3], x - 1 + i % 2, b - i, Math.floor(w * .5), 1);
		}
	}
};

const escarpment = function (c: Pen, t: Tile, land: Land, rng: () => number) {
	const { x, y } = screen(t, t.height);
	const p = land.stone;
	outline(c, x + t.height * 6, y + t.height * 10);
	c.fillStyle = '#1c193455';
	c.fill();
	for (let i = t.height * 7; i > 0; i--) {
		outline(c, x, y + i);
		c.fillStyle = i % 7 === 1 ? p[1] : i % 7 === 2 ? p[4] : p[2];
		c.fill();
	}
	for (let i = -half; i < half; i += 3) {
		const h = Math.floor(rng() * 7);
		fill(c, i < 0 ? p[5] : p[0], x + i, y + half - Math.abs(i) / 2, 2, h);
	}
	outline(c, x, y);
	c.fillStyle = t.terrain === 'rock' ? p[3] : land.earth[t.height === 2 ? 6 : 5];
	c.fill();
	c.strokeStyle = p[6];
	c.lineWidth = 2;
	c.stroke();
};

const detail = function (c: Pen, t: Tile, land: Land, rng: () => number) {
	const { x, y } = screen(t, t.height);
	const water = t.terrain === 'water';
	const wood = t.terrain === 'woods' || t.terrain === 'forest';
	if (t.height > 0) escarpment(c, t, land, rng);
	if (water || wood || t.terrain === 'rough') {
		outline(c, x, y, half);
		c.fillStyle = water ? land.water[2] : wood ? land.leaves[1] + '85' : land.stone[1] + '70';
		c.fill();
	}
	const p = water ? land.water : land.earth;
	for (let i = 0; i < (water ? 44 : 20); i++) {
		const dx = Math.round((rng() - .5) * 62);
		const dy = Math.round((rng() - .5) * (66 - Math.abs(dx)));
		const w = Math.ceil(rng() * (water ? 15 : 8));
		fill(c, i % 3 ? p[water ? 3 : 2] : p[5], x + dx - w / 2, y + dy, w, water ? 2 : 1);
		if (!water && i < 3) {
			fill(c, p[1], x + dx, y + dy, 4, 2);
			fill(c, p[6], x + dx, y + dy - 1, 3, 1);
		}
	}
	if (wood) {
		const count = t.terrain === 'forest' ? 10 : 4;
		for (let i = 0; i < count; i++) {
			const dx = (i % 2 ? 1 : -1) * (rng() * 16 + 6);
			fir(c, land.leaves, x + dx, y - 7 + i * (30 / count), Math.round(20 + rng() * 18), rng);
		}
	} else if (t.terrain === 'rock') {
		for (let i = 0; i < 8; i++) {
			const size = i < 3 ? 21 : 9;
			const dx = i < 3 ? (i - 1) * 20 : (i - 5) * 12;
			const dy = i < 3 ? -5 : 13 + rng() * 6;
			boulder(c, land.stone, x + dx, y + dy,
				Math.round(size + rng() * 8), Math.round(size * .75 + rng() * size * 1.2), i % 2 ? -1 : 1);
		}
	} else if (t.terrain === 'rough') {
		for (let i = 0; i < 14; i++) {
			boulder(c, land.stone, x - 24 + rng() * 48, y - 15 + i * 2.7, Math.round(5 + rng() * 11), Math.round(4 + rng() * 8), 1);
		}
	} else if (t.terrain === 'clear' && rng() < .6) {
		const dx = rng() * 50 - 25, dy = rng() * 30 - 15;
		for (let i = 0; i < 12; i++) {
			const u = x + dx + rng() * 12 - 6, v = y + dy + rng() * 5;
			const h = Math.floor(rng() * 4 + 1);
			fill(c, p[1], u, v - h, 1, h);
			fill(c, p[6], u - 1, v - h - 1, 1, 2);
		}
	}
	outline(c, x, y);
	c.strokeStyle = land.grid;
	c.lineWidth = 1.25;
	c.stroke();
	if (t.height > 0 && t.terrain !== 'rock') {
		for (let i = 0; i < t.height; i++) {
			c.beginPath();
			c.moveTo(x - 6, y + 27 - i * 5);
			c.lineTo(x, y + 24 - i * 5);
			c.lineTo(x + 6, y + 27 - i * 5);
			c.strokeStyle = land.stone[1];
			c.lineWidth = 2.5;
			c.stroke();
		}
	}
};

// Survey pylons along the edge of the operation area.
const pylon = function (c: Pen, x: number, y: number) {
	for (let i = 0; i < 4; i++) {
		fill(c, '#162032', x - 9 + i, y - i * 3, 18 - i * 2, 3);
		fill(c, '#637083', x - 9 + i, y - i * 3, 6, 2);
	}
	fill(c, '#192637', x - 3, y - 50, 6, 40);
	fill(c, '#8892a1', x - 3, y - 50, 2, 40);
	for (let i = 0; i < 3; i++) {
		fill(c, '#1d2634', x - 10, y - 44 + 6 * i, 20, 3);
		fill(c, '#8d7d66', x - 10, y - 44 + 6 * i, 20, 1);
	}
	fill(c, '#fb6741', x - 1, y - 52, 3, 3);
};

const bake = function (battle: Battle) {
	const canvas = document.createElement('canvas');
	canvas.width = worldWidth + 2 * margin;
	canvas.height = worldHeight + 2 * margin;
	const c = canvas.getContext('2d');
	if (!c) throw new Error('Could not paint terrain');
	const land = lands[battle.biome];
	const state = { seed: battle.tiles.reduce((n, t) => (n * 31 + t.height + t.terrain.length) >>> 0, 3) };
	const rng = function () { return random(state); };
	soil(c, land, rng);
	c.translate(margin, margin);
	for (let i = 0; i < 1300; i++) {
		const x = Math.round(rng() * canvas.width - margin);
		const y = Math.round(rng() * canvas.height - margin);
		if (x > 20 && x < worldWidth - 20 && y > 32 && y < worldHeight - 13) continue;
		const size = Math.round(11 + rng() * 35);
		if (battle.biome !== 'desert' && rng() < .6) fir(c, land.leaves, x, y, size + 10, rng);
		else boulder(c, land.stone, x, y, size, Math.round(size * (.35 + rng() * .6)), -1);
	}
	for (const y of [30, worldHeight + 50]) {
		for (let x = -80; x < worldWidth + 80; x += 148) {
			c.strokeStyle = '#152030';
			for (const dx of [-9, 9]) {
				c.beginPath();
				c.moveTo(x + dx, y - 43);
				c.quadraticCurveTo(x + dx + 74, y - 14, x + dx + 148, y - 43);
				c.stroke();
			}
			pylon(c, x, y);
		}
	}
	// A shaded perimeter distinguishes playable ground from the landscape.
	c.fillStyle = land.twilight + 'a8';
	c.beginPath();
	c.rect(-margin, -margin, canvas.width, canvas.height);
	for (const t of battle.tiles) {
		const {x, y} = screen(t);
		c.moveTo(x, y - half);
		c.lineTo(x - half, y - half / 2);
		c.lineTo(x - half, y + half / 2);
		c.lineTo(x, y + half);
		c.lineTo(x + half, y + half / 2);
		c.lineTo(x + half, y - half / 2);
		c.closePath();
	}
	c.fill();
	for (const t of battle.tiles) detail(c, t, land, rng);
	const light = c.createLinearGradient(0, 0, 220, worldHeight);
	light.addColorStop(0, '#ffe69a18');
	light.addColorStop(.24, '#ffedbc04');
	light.addColorStop(.7, '#27183a0e');
	light.addColorStop(1, '#20182c47');
	c.fillStyle = light;
	c.fillRect(-margin, -margin, canvas.width, canvas.height);
	const shade = c.createRadialGradient(worldWidth / 2, worldHeight / 2, 250, worldWidth / 2, worldHeight / 2, 860);
	shade.addColorStop(0, '#10172c00');
	shade.addColorStop(.56, '#10172c36');
	shade.addColorStop(1, '#081425db');
	c.fillStyle = shade;
	c.fillRect(-margin, -margin, canvas.width, canvas.height);
	// Extremely wide or tall viewports can show beyond the painted perimeter.
	for (const [dx,dy] of [[1,0], [0,1]] as const) {
		const fade = c.createLinearGradient(-margin * dx, -margin * dy,
			(worldWidth + margin) * dx, (worldHeight + margin) * dy);
		fade.addColorStop(0, '#0b1524');
		fade.addColorStop(.13, '#0b152400');
		fade.addColorStop(.87, '#0b152400');
		fade.addColorStop(1, '#0b1524');
		c.fillStyle = fade;
		c.fillRect(-margin, -margin, canvas.width, canvas.height);
	}
	return canvas;
};

let ground: { key: string; canvas: HTMLCanvasElement } | undefined;
export const paintTerrain = function (c: Pen, battle: Battle) {
	const key = battle.biome + battle.tiles.map(t => t.terrain[0] + String(t.height)).join('');
	if (ground?.key !== key) ground = { key, canvas: bake(battle) };
	c.drawImage(ground.canvas, -margin, -margin);
};
