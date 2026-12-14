type Context = CanvasRenderingContext2D;
type Random = () => number;
type Paint = string | CanvasGradient;
type CloudColors = readonly [shade: string, middle: string, light: string, rim: string];

const bands = function (ctx: Context, ...stops: [number, string][]): CanvasGradient {
	const sky = ctx.createLinearGradient(0, 0, 0, 360);
	for (const [y, color] of stops) sky.addColorStop(y / 360, color);
	return sky;
};

const block = function (ctx: Context, paint: Paint, x: number, y: number, width = 1, height = 1) {
	ctx.fillStyle = paint;
	ctx.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height));
};

// Fill each scanline on the art grid. Canvas paths would antialias the edges.
const shape = function (ctx: Context, paint: Paint, ...corners: [number, number][]) {
	const rows = corners.map(([, y]) => Math.round(y));
	const bottom = Math.max(...rows);
	for (let y = Math.min(...rows); y < bottom; y++) {
		const hits: number[] = [];
		for (const [i, [ax, ay]] of corners.entries()) {
			const b = corners[(i + 1) % corners.length];
			if (!b || (ay > y + 0.5) === (b[1] > y + 0.5)) continue;
			hits.push(Math.round(ax + (b[0] - ax) * (y + 0.5 - ay) / (b[1] - ay)));
		}
		hits.sort((a, b) => a - b);
		for (let i = 1; i < hits.length; i += 2) {
			const l = hits[i - 1], r = hits[i];
			if (l !== undefined && r !== undefined) block(ctx, paint, l, y, r - l);
		}
	}
};

const glow = function (ctx: Context, x: number, y: number, radius: number, color: string) {
	const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
	light.addColorStop(0, color);
	light.addColorStop(1, color.slice(0, 7) + '00');
	block(ctx, light, x - radius, y - radius, 2 * radius, 2 * radius);
};

const eclipse = function (ctx: Context, random: Random) {
	const x = 320, y = 118;
	glow(ctx, x, y + 26, 203, '#ff6f45e6');
	glow(ctx, x, y, 98, '#ff9915');
	glow(ctx, x, y, 70, '#fff253');
	// Escaping streamers and the irregular white-hot inner ring.
	for (let i = 0; i < 1100; i++) {
		const a = i / 175;
		const plume = 1 + Math.sin(7 * a) * 0.46 + Math.sin(17 * a) * 0.32 + Math.sin(23 * a) * 0.26;
		const length = 41 + plume * (2 + random() ** 3 * 12);
		for (let r = 38; r < length; r++) {
			const angle = a + Math.sin(r * 0.28 + a * 6) * (r - 38) * 0.004;
			const paint = r < 41 + plume ? '#ffffd4' : r < 43 + plume * 2 ? '#ffeb71' : '#ffdc6444';
			block(ctx, paint, x + r * Math.cos(angle), y + r * Math.sin(angle));
		}
	}
	for (const a of [0.26, -0.21, -0.65, -0.85, 0.85, 1.02, 2.56, 2.7, 3.42, 3.66, 4.19]) {
		const r = 90 + Math.cos(a * 41) * 42;
		const cx = x + Math.cos(a) * 40, cy = y + Math.sin(a) * 40;
		const ray = ctx.createLinearGradient(cx, cy, x + r * Math.cos(a), y + r * Math.sin(a));
		ray.addColorStop(0, '#ffff7b55');
		ray.addColorStop(1, '#fefa7700');
		shape(ctx, ray, [cx, cy], [x + r * Math.cos(a + 0.04), y + r * Math.sin(a + 0.04)],
			[x + r * Math.cos(a - 0.02), y + r * Math.sin(a - 0.02)]);
	}
	const disk = bands(ctx, [79, '#1c133b'], [122, '#321539'], [151, '#631d3b'], [158, '#b33438']);
	for (let j = -39; j <= 39; j++) {
		const half = Math.round(Math.sqrt(39.4 ** 2 - j * j));
		block(ctx, disk, x - half, y + j, half * 2 + 1);
	}
	for (const [cx, cy, radius] of [[287, 96, 24], [357, 136, 36], [299, 152, 12]] as const) {
		glow(ctx, cx, cy, radius, '#ffab2dbb');
		glow(ctx, cx, cy, radius / 2, '#fff48a');
		block(ctx, '#fff5a799', cx - radius, cy, radius * 2);
		block(ctx, '#ffffeb', cx - 6, cy - 1, 13, 3);
		block(ctx, '#fffbc6', cx, cy - 6, 1, 13);
	}
};

const sky = function (ctx: Context, random: Random) {
	block(ctx, bands(ctx, [0, '#0d0d2a'], [44, '#292054'], [80, '#793078'], [115, '#e54d79'],
		[145, '#ff8466'], [179, '#ffd588'], [220, '#f79978']), 0, 0, 640, 360);
	for (let i = 0; i < 165; i++) {
		const x = random() * 640, y = random() * 112;
		block(ctx, i % 5 === 0 ? '#ffcfac' : '#f4b8ff6b', x, y);
		if (i % 18 === 0) {
			block(ctx, '#fedcfe81', x - 1, y, 3);
			block(ctx, '#fedcfe81', x, y - 2, 1, 5);
		}
	}
	eclipse(ctx, random);

	const cloud = function (x: number, y: number, w: number, h: number, slope: number, [shade, middle, light, rim]: CloudColors) {
		const seed = random() * 100;
		for (let i = 0; i < w; i++) {
			const u = i / w;
			const t = u * 12 + seed;
			const arch = Math.sin(u * Math.PI) ** 0.7 * h;
			const noise = Math.sin(t * 2.3) + Math.sin(t * 4.7) * 0.5 + Math.sin(t * 12) * 0.27;
			const top = Math.round(y + u * slope - arch * (0.84 + noise * 0.23) - random() * h * 0.06);
			const base = Math.round(y + u * slope + arch * (0.12 + 0.08 * Math.sin(t)));
			const low = Math.round(base + arch * (0.25 + 0.08 * noise));
			block(ctx, rim, x + i, top, 1, low - top + 1);
			block(ctx, light, x + i, top, 1, low - top);
			block(ctx, middle, x + i, top, 1, base - top);
			block(ctx, shade, x + i, top, 1, (base - top) * (0.65 + 0.13 * Math.sin(t * 2.1)));
		}
		for (let j = 0; j < w / 9; j++) {
			const u = random();
			block(ctx, random() > 0.6 ? light : rim, x + u * w, y + u * slope + (random() - 0.1) * h * 0.74, 1 + random() ** 2 * 21);
		}
	};
	const dusk = ['#341f56', '#612164', '#a73471', '#fa516c'] as const;
	const rose = ['#ae3869', '#dc426d', '#fa6665', '#ffa16e'] as const;
	const gold = ['#ff8261', '#ff9962', '#ffb45e', '#ffda78'] as const;
	cloud(-50, 48, 300, 22, 39, dusk);
	cloud(410, 82, 305, 21, -32, dusk);
	cloud(-57, 94, 225, 23, 21, rose);
	cloud(133, 102, 111, 5, 12, rose);
	cloud(384, 108, 169, 8, -16, rose);
	cloud(461, 126, 202, 30, -24, rose);
	cloud(46, 125, 247, 9, 12, gold);
	cloud(187, 148, 145, 5, -2, gold);
	cloud(339, 126, 122, 4, -3, gold);
	cloud(353, 145, 227, 6, -10, gold);
};

// Displace the ridgeline between the main peaks. Each sunward slope has a
// stepped band of reflected light running down into the shadow of the valley.
const range = function (ctx: Context, random: Random, shade: Paint, face: string, edge: string, ...peaks: [number, number][]) {
	for (const [i, [x, y]] of peaks.entries()) {
		const next = peaks[i + 1];
		if (!next) break;
		const length = next[0] - x;
		const slope = (next[1] - y) / length;
		const lit = x < 320 ? slope > 0 : slope < 0;
		const phase = random() * Math.PI;
		for (let j = 0; j < length; j++) {
			const t = j / length;
			const rough = Math.sin(j * 0.35 + phase) * 2 + Math.sin(j * 0.95) + random() * 1.5;
			const f = Math.sin(t * Math.PI);
			const top = Math.round(y + slope * j + rough * f);
			block(ctx, shade, x + j, top, 1, 360 - top);
			if (!lit) continue;
			const strata = 0.6 + 0.4 * Math.sin(phase + j * 0.31);
			const h = 1 + f * (strata * 5 + random() * 3) + Math.min(15, length * 0.4) * (x < 320 ? 1 - t : t) * strata;
			block(ctx, face, x + j, top, 1, h);
			block(ctx, edge, x + j, top, 1, h * 0.3);
		}
	}
};

const valley = function (ctx: Context, random: Random) {
	range(ctx, random, bands(ctx, [134, '#c54568'], [183, '#ef656d'], [196, '#ffb177']), '#ff8a66', '#ffc16f',
		[0, 130], [42, 153], [70, 131], [119, 165], [154, 152], [180, 167], [220, 146], [237, 164],
		[251, 159], [283, 176], [296, 173], [320, 183], [366, 163], [380, 167], [393, 153], [414, 166],
		[442, 155], [474, 162], [528, 142], [548, 156], [590, 136], [640, 160]);
	range(ctx, random, bands(ctx, [135, '#89366e'], [187, '#b54472'], [207, '#fa776f']), '#d7536a', '#ff9464',
		[0, 142], [65, 157], [94, 144], [134, 164], [182, 137], [208, 161], [223, 158], [245, 181],
		[258, 175], [279, 187], [309, 179], [347, 197], [389, 172], [407, 178], [441, 152], [481, 166],
		[517, 143], [546, 149], [595, 127], [640, 147]);
	range(ctx, random, bands(ctx, [147, '#4d2b61'], [204, '#77366c'], [230, '#b24879']), '#a44670', '#ec6f77',
		[0, 140], [61, 166], [75, 163], [107, 180], [135, 174], [178, 191], [213, 172], [245, 191], [261, 189],
		[291, 215], [318, 204], [354, 212], [382, 197], [411, 201], [478, 150], [510, 184], [527, 176],
		[560, 188], [597, 158], [620, 164], [640, 143]);
	range(ctx, random, bands(ctx, [189, '#342154'], [240, '#592971'], [264, '#a2447a'], [360, '#231732']), '#61336c', '#ad4878',
		[0, 183], [47, 201], [76, 196], [145, 219], [186, 203], [229, 222], [269, 222], [331, 248],
		[399, 220], [425, 224], [467, 201], [500, 207], [546, 203], [581, 189], [612, 192], [640, 181]);
	for (const [x, y, w] of [[228, 225, 9], [243, 239, 5], [379, 224, 8], [394, 219, 13], [408, 230, 5]] as const) {
		const column = bands(ctx, [y, '#3d2458'], [268, '#883571']);
		const base = x - (x - 320) / 14;
		shape(ctx, column, [x, y + 2], [x + w * 0.4, y], [x + w, y + 4], [base + w, 274], [base, 274]);
		block(ctx, '#502869', x - 1, y + 6, w + 2, 3);
		block(ctx, '#a34372', x < 320 ? x + w : x - 1, y + 4, 1, 8);
	}
	range(ctx, random, bands(ctx, [225, '#281a47'], [265, '#482665'], [290, '#693372'], [360, '#191232']), '#582968', '#8e3c75',
		[0, 220], [93, 228], [126, 247], [149, 238], [186, 255], [204, 247], [257, 267], [284, 266],
		[329, 285], [374, 261], [407, 267], [464, 226], [500, 252], [640, 218]);
	glow(ctx, 106, 206, 79, '#ec79885a');
	glow(ctx, 534, 206, 79, '#ec79885a');
};

const ruins = function (ctx: Context, random: Random, y: number) {
	const stone = bands(ctx, [y, '#41204f'], [180, '#362053'], [249, '#693067']);
	// A pair of collapsed lintels with chipped, inset basalt columns.
	shape(ctx, '#50265b', [0, y + 50], [50, y + 50], [58, y + 42], [61, y + 42], [64, 240], [0, 252]);
	block(ctx, '#ab4264', 59, y + 44, 2, 60);
	block(ctx, '#492159', 48, y + 67, 17, 5);
	block(ctx, '#361a49', 48, y + 69, 16, 1);
	shape(ctx, stone, [0, y - 20], [6, y - 20], [11, y - 23], [17, y - 15], [17, y - 10],
		[25, y - 10], [29, y - 6], [33, y + 21], [33, 216], [51, 234], [52, 252], [0, 252]);
	block(ctx, '#281844', 4, y + 16, 20, 130);
	block(ctx, '#552257', 6, y + 14, 3, 109);
	block(ctx, '#421f53', 15, y + 9, 7, 109);
	block(ctx, '#6f2758', 27, y + 9, 6, 99);
	block(ctx, '#bf4562', 31, y + 6, 2, 65);
	block(ctx, '#f5745d', 32, y + 4, 1, 31);
	for (const dy of [0, 8, 68, 77, 92]) {
		const w = dy === 0 ? 44 : 37;
		block(ctx, '#241640', 0, y + dy, w, 8);
		block(ctx, '#492153', 0, y + dy + 1, w - 5, 3);
		block(ctx, '#973260', w - 6, y + dy, 6, 5);
		block(ctx, '#f2615a', w - 2, y + dy, 2, 4);
		block(ctx, '#ffbc73', w - 9, y + dy, 9);
	}
	shape(ctx, '#371b46', [0, y - 9], [13, y - 12], [23, y - 4], [26, y - 6],
		[37, y - 3], [53, y - 3], [47, y + 2], [43, y + 2], [42, y + 5], [0, y + 5]);
	block(ctx, '#ff8063', 36, y - 3, 17);
	shape(ctx, '#df535d', [37, y - 3], [53, y - 3], [47, y + 2], [43, y + 2], [42, y + 5], [37, y + 5]);
	for (let i = 0; i < 18; i++) {
		const x = random() * 47;
		const h = 2 + random() ** 3 * 23;
		block(ctx, '#25143e', x, y + 2, 1, h);
		block(ctx, '#381944', x + 1, y + h - 2, 1, 3);
	}
	for (let i = 0; i < 65; i++) {
		const x = random() * 51;
		block(ctx, '#24143d', x, 253, 1 + random() * 14, -24 + x * 0.38 - random() * 10);
	}
};

const cliff = function (ctx: Context, random: Random) {
	const ink = '#0e0c24';
	shape(ctx, ink, [0, 252], [185, 252], [188, 259], [181, 269], [176, 269], [170, 287],
		[158, 292], [145, 314], [132, 318], [123, 360], [0, 360]);
	// The broad faces of individual rocks align under the level fighting surface.
	for (let x = -10; x < 165;) {
		const w = Math.min(184 - x, Math.round(15 + random() * 23));
		const h = Math.round(20 + random() * 39);
		const bevel = x + w - 4;
		shape(ctx, '#25163d', [x, 254], [x + w, 254], [bevel, 267], [bevel - 9, 254 + h], [x - 4, 250 + h], [x + 1, 266]);
		shape(ctx, '#40204d', [x, 258], [x + w, 254], [bevel, 266], [x + 4, 263], [x + 1, 268]);
		shape(ctx, '#1a1133', [x, 270], [bevel - 9, 267], [bevel - 6, 278], [x - 3, 267 + h]);
		shape(ctx, '#61305b', [bevel, 261], [bevel + 2, 261], [bevel - 6, 280], [bevel - 5, 270]);
		shape(ctx, '#99506a', [x + 1, 253], [x + w, 253], [bevel, 257], [x + 2, 259]);
		for (let i = 0; i < w; i++) {
			block(ctx, i % 3 === 0 ? '#732e55' : ink, x + random() * (w - 6), 257 + random() ** 2 * 19, 1 + random() * 3);
		}
		x += w;
	}
	shape(ctx, '#89305c', [166, 254], [185, 252], [188, 259], [181, 269], [174, 268], [166, 281], [170, 262]);
	shape(ctx, '#ef5753', [181, 254], [185, 252], [188, 259], [181, 269], [183, 260], [176, 261]);
	shape(ctx, '#311940', [160, 280], [170, 271], [177, 264], [170, 287], [157, 292], [147, 308]);
	shape(ctx, '#973254', [169, 280], [176, 269], [170, 287], [164, 289]);
	shape(ctx, '#64284b', [145, 296], [162, 289], [145, 314], [150, 298]);
	for (let i = 0; i < 26; i++) {
		const x = 124 + random() * 47;
		const y = 293 - (x - 146) * 0.74;
		const length = 6 + random() * 32;
		block(ctx, ink, x, y, 1, length);
		block(ctx, '#2a1234', x + 1, y + length - 4, 1, 3);
	}
	block(ctx, '#f46250', 0, 252, 186, 3);
	block(ctx, '#ffcb77', 0, 252, 186);
	for (let i = 0; i < 130; i++) {
		const x = random() * 180;
		const w = 1 + random() ** 2 * 6;
		block(ctx, random() > 0.55 ? '#913458' : '#ff9a57', x, 253 + random() * 2, w);
	}
	// Tufts grow at the fringes, leaving a clean span underneath both fighters.
	for (let i = 0; i < 155; i++) {
		const x = random() < 0.6 ? random() * 42 : 172 + random() * 11;
		const h = random() ** 2 * (x > 160 ? 8 : 13);
		const color = random() < 0.25 ? '#ff894e' : '#7b2b52';
		shape(ctx, color, [x - 2, 253], [x - h * 0.3, 252 - h], [x + 1, 253]);
	}
};

const surface = function (w: number, h: number) {
	const layer = document.createElement('canvas');
	layer.width = w;
	layer.height = h;
	const ctx = layer.getContext('2d');
	if (!ctx) throw new Error('The arena requires a 2D canvas');
	return ctx;
};

export const createArena = function (): (ctx: Context, time: number) => void {
	let seed = 147;
	const random = function () {
		seed = seed * 16807 % 2147483647;
		return seed / 2147483647;
	};

	const stage = surface(640, 360);
	sky(stage, random);
	valley(stage, random);
	for (const [x, y] of [[160, 151], [328, 172], [421, 157], [260, 189], [322, 241], [135, 246], [374, 276]] as const) {
		for (let i = 0; i < 43; i++) {
			const width = 4 + random() ** 3 * 45;
			block(stage, '#ffa76c0c', x - width / 2 + (random() - 0.5) * 120, y + (random() - 0.5) * 7, width);
		}
	}
	ruins(stage, random, 117);
	cliff(stage, random);
	stage.save();
	stage.translate(640, 0);
	stage.scale(-1, 1);
	ruins(stage, random, 136);
	cliff(stage, random);
	stage.restore();
	block(stage, bands(stage, [0, '#090b29c7'], [77, '#17083200'], [266, '#140e2b00'], [317, '#090824ac'], [360, '#090821']), 0, 0, 640, 360);

	const stone = surface(16, 15);
	shape(stone, '#24173c', [0, 6], [4, 2], [12, 0], [16, 5], [14, 10], [9, 15], [3, 13]);
	shape(stone, '#712b5c', [0, 6], [4, 2], [12, 0], [10, 4], [3, 7]);
	shape(stone, '#b24867', [10, 4], [12, 0], [16, 5], [14, 10], [10, 13], [12, 7]);
	block(stone, '#fa865d', 9, 1, 4);
	const debris = [
		[191, 123, 6], [201, 127, 3], [221, 241, 7], [207, 251, 3], [194, 282, 12], [213, 291, 4],
		[396, 116, 4], [439, 137, 8], [450, 131, 3], [414, 246, 5], [428, 265, 9], [447, 285, 3],
	] as const;
	const sparks = Array.from({ length: 54 }, () => ({
		x: random() * 640, y: random() * 222, speed: 7 + random() * 14,
	}));

	return function (ctx, time) {
		ctx.save();
		ctx.imageSmoothingEnabled = false;
		ctx.drawImage(stage.canvas, 0, 0);
		for (const [x, y, size] of debris) {
			const bob = Math.round(Math.sin(time * 1.2 + x) * 2);
			ctx.drawImage(stone.canvas, x, y + bob, size, size);
		}
		const opacity = ctx.globalAlpha;
		for (const spark of sparks) {
			const y = (spark.y + time * spark.speed) % 222;
			const x = (spark.x + time * 6 + 7 * Math.sin(y * 0.1)) % 640;
			ctx.globalAlpha = opacity * Math.sin(y * Math.PI / 222);
			block(ctx, spark.speed > 13 ? '#ffcb7b' : '#ff6d56', x, 292 - y, spark.speed > 19 ? 2 : 1);
		}
		ctx.restore();
	};
};
