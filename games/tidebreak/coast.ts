// Paint the six coastlines once at their native pixel resolution. The extra
// width accommodates lateral tracking, plus displacement in the water.
const horizon = 215;
const margin = 64;
const width = 640 + margin * 2;

type Ramp = readonly [string, string, string, string];
interface Palette {
	sky: Ramp;
	cloud: Ramp;
	land: Ramp;
	sea: Ramp;
	sun: readonly [number, number, number];
	glow: string;
}

const bay: Palette = {
	sky: ['#164097', '#148ada', '#72d7f2', '#ffefd1'],
	cloud: ['#95c6ec', '#bee6fb', '#e9faff', '#fffdf0'],
	land: ['#315578', '#508fb1', '#83bbca', '#ffc04e'],
	sea: ['#3387b7', '#32cbd4', '#168ead', '#104078'],
	sun: [468, 85, 21], glow: '#fffddf',
};
const palettes: readonly Palette[] = [
	bay,
	{
		sky: ['#4e336f', '#d35d70', '#ff9b5e', '#ffe087'],
		cloud: ['#9e4869', '#d45c60', '#f58563', '#ffbf7f'],
		land: ['#47355b', '#865071', '#cb6f72', '#ffbe61'],
		sea: ['#c56275', '#ad4c6e', '#743868', '#321e4d'],
		sun: [397, 153, 49], glow: '#fff3af',
	},
	{
		sky: ['#251a38', '#692444', '#ef4e36', '#ffb340'],
		cloud: ['#372139', '#64233d', '#a62e39', '#fb6830'],
		land: ['#301d33', '#682742', '#9f343e', '#ff8433'],
		sea: ['#bb4140', '#973649', '#59213e', '#20162e'],
		sun: [316, 111, 0], glow: '#ffb331',
	},
	{
		sky: ['#0e123e', '#32266e', '#7545ad', '#ff82b4'],
		cloud: ['#382968', '#50389f', '#6c55c1', '#a483e6'],
		land: ['#1f204b', '#40357f', '#6654aa', '#ff88cb'],
		sea: ['#514f9f', '#415295', '#282561', '#0a123a'],
		sun: [264, 113, 31], glow: '#cbf4ff',
	},
	{
		sky: ['#16223d', '#3d5271', '#849ab4', '#e2f1de'],
		cloud: ['#1d2f48', '#354965', '#596e87', '#aac5d0'],
		land: ['#273953', '#425877', '#75899c', '#ff7141'],
		sea: ['#57859a', '#446981', '#274762', '#101d39'],
		sun: [300, 115, 0], glow: '#ccdfe1',
	},
	{
		sky: ['#634477', '#bf6780', '#ffc161', '#fff5b6'],
		cloud: ['#ab5370', '#e1746a', '#fca261', '#ffdf79'],
		land: ['#4d3655', '#905671', '#d07a68', '#ffdd8c'],
		sea: ['#db8264', '#cc6364', '#983f5b', '#42264f'],
		sun: [298, 167, 79], glow: '#fff9bb',
	},
];

const randomSource = function (seed: number) {
	return function () {
		seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
		return seed / 4294967296;
	};
};

type Context = CanvasRenderingContext2D;
const { round, sin, cos, abs, sqrt } = Math;
const brush = function (ctx: Context) {
	const rect = function (x: number, y: number, w: number, h: number, color: string) {
		ctx.fillStyle = color;
		ctx.fillRect(round(x), round(y), round(w), round(h));
	};
	const line = function (x: number, y: number, endX: number, endY: number, color: string, size = 1) {
		const steps = Math.max(1, round(Math.max(abs(endX - x), abs(endY - y))));
		for (let i = 0; i <= steps; i++) {
			rect(x + (endX - x) * i / steps, y + (endY - y) * i / steps, size, size, color);
		}
	};
	const oval = function (x: number, y: number, w: number, h: number, color: string) {
		ctx.fillStyle = color;
		for (let i = -Math.floor(h); i <= h; i++) {
			const d = round(w * sqrt(1 - (i / h) ** 2));
			ctx.fillRect(round(x) - d, round(y) + i, d * 2 + 1, 1);
		}
	};
	const wash = function (top: number, bottom: number, colors: Ramp) {
		const gradient = ctx.createLinearGradient(0, top, 0, bottom);
		colors.forEach(function (color, i) { gradient.addColorStop(i / 3, color); });
		ctx.fillStyle = gradient;
		ctx.fillRect(-margin, top, width, bottom - top);
	};
	return { rect, line, oval, wash };
};
type Brush = ReturnType<typeof brush>;
type Random = () => number;

const clouds = function ({ rect, oval }: Brush, rand: Random, x: number, y: number, size: number, palette: Ramp) {
	const [low, mid, high, rim] = palette;
	// Jagged sunlit tops, overlapping scallops of shadow and wind-sheared bases.
	const lobes = Array.from({ length: 14 }, function () {
		const t = rand() * 2 - 1;
		const h = size * (0.1 + (1 - abs(t)) * (0.06 + rand() * 0.24));
		return { u: x + size * t, v: y - h * (0.2 + rand()), h, r: h * (0.6 + rand() * 0.8) };
	});
	for (const { u, v, r, h } of lobes) oval(u, v, r, h, rim);
	for (const { u, v, r, h } of lobes) {
		oval(u - 2, v + 2, r, h, high);
		oval(u - h * 0.1, v + h * 0.4, r, h * 0.68, mid);
	}
	for (const { u, v, r, h } of lobes) {
		oval(u, v + h * 0.79, r, h * 0.5, low);
		rect(u - r * 1.8, y + rand() * 5, r * 3.3, h * 0.12, low);
		rect(u - r, v + rand() * h * 1.3, r * rand() * 2, 1, high);
		rect(u - r * 1.2, v + h * 0.77, r * 1.7, 1, mid);
	}
};

const sky = function (ctx: Context, b: Brush, stage: number, p: Palette, rand: Random) {
	const { rect, oval, wash } = b;
	wash(0, horizon, p.sky);
	if (stage === 3) {
		for (let i = 0; i < 350; i++) {
			const x = rand() * width - margin;
			const y = rand() * 147;
			rect(x, y, 1, 1, rand() < 0.2 ? p.glow : '#907bce');
			if (i % 26 === 1) {
				rect(x - 1, y, 3, 1, p.glow);
				rect(x, y - 1, 1, 3, p.glow);
			}
		}
	}
	const [x, y, r] = p.sun;
	const radius = r + 77;
	const glow = ctx.createRadialGradient(x, y, r, x, y, radius);
	glow.addColorStop(0, p.glow + 'cd');
	glow.addColorStop(0.28, p.glow + '55');
	glow.addColorStop(1, p.glow + '00');
	ctx.fillStyle = glow;
	if (stage !== 4) ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
	if (r > 0) oval(x, y, r, r, p.glow);
	if (stage === 3) {
		for (let i = 0; i < 29; i++) {
			oval(x - 10 + rand() * 28, y - 17 + rand() * 37, 1 + rand() * 6, 2 + rand() * 3, '#a2d6ff78');
		}
	}
	if (stage === 1) {
		for (let i = 0; i < 8; i++) rect(x - r, y + i * 6, r * 2, i * 0.44, '#ffb472');
	}
	for (let i = 0; i < 82; i++) {
		const k = rand() * 2 - 1;
		rect(320 + k * 390, rand() * 148 + 38, 5 + rand() * 131, 1 + rand() * 2, p.cloud[3] + '37');
	}
	if (stage === 4 || stage === 2) {
		for (let i = -80; i < 760; i += 135) {
			clouds(b, rand, i, 47 + rand() * 42, 139, p.cloud);
		}
	}
	clouds(b, rand, -18, 134, 157, p.cloud);
	clouds(b, rand, 657, 114, 170, p.cloud);
	for (let i = 0; i < 12; i++) {
		const size = 18 + rand() * 69;
		const u = rand() * width - margin;
		const v = 149 + rand() * 34;
		clouds(b, rand, u, stage === 1 && abs(u - x) < 99 ? v + 41 : v, size, p.cloud);
	}
};

const mountains = function ({ rect }: Brush, rand: Random, stage: number, palette: Ramp) {
	for (let layer = 0; layer < 2; layer++) {
		const color = layer === 0 ? palette[2] : palette[1];
		let jag = 0;
		for (let x = -margin; x < 640 + margin; x++) {
			jag = jag * 0.91 + (rand() - 0.5) * 3.3;
			const u = x + layer * 380;
			const ridge = 0.56 + sin(u / 57) * 0.24 + sin(u / 24) * 0.14 + sin(u / 11) * 0.08;
			const amplitude = stage === 0 ? 68 : 42;
			const height = round(ridge * (0.43 + abs(x - 320) / 570) * amplitude * (1 - layer * 0.42) + jag);
			rect(x, horizon, 1, -height, color);
			if (jag < 0) rect(x, horizon - height, 1, rand() * height * 0.65, '#ffffff10');
		}
	}
};

const city = function ({ rect }: Brush, rand: Random, stage: number, p: Palette) {
	const [dark, mid, far, warm] = p.land;
	const night = stage === 3;
	// Keep roofs below the skyline in the middle of the ring.
	for (let k = 0; k < 2; k++) {
		const shade = k === 0 ? mid : dark;
		const lit = k === 0 ? far : mid;
		for (let x = -margin; x < 640 + margin; x += 4 + rand() * 11) {
			const w = round(6 + rand() * (night ? 20 : 9));
			const distance = abs(x - 320) / 320;
			const max = night ? 54 + distance * 85 : 10 + distance * 37;
			const h = round((rand() * max + 5) * (1 - k * 0.42));
			const y = horizon - h;
			const light = night && rand() < 0.46 ? '#7beaf3' : warm;
			const sign = rand();
			rect(x, y, w, h, shade);
			rect(x, y, w / 3, h, lit);
			rect(x - 1, y, w + 1, 1, far);
			rect(x + 1, y - 3, w / 2, 3, shade);
			if (sign < 0.32) {
				rect(x + 2, y, 1, -12, shade);
				rect(x + 2, y - 12, 1, 1, light);
			}
			if (night && sign > 0.52) rect(x + 1, y, 1, h - 3, light);
			for (let r = y + 3; r < horizon; r += 4) {
				for (let c = x + 2; c < x + w - 2; c += 4) {
					if (rand() < 0.6) rect(c, r, 2, 1, rand() < (night ? 0.5 : 0.18) ? light : far);
				}
				if (sign > 0.89) rect(x, r, w, 1, lit);
			}
		}
	}
};

const bridge = function ({ rect }: Brush, x: number, p: Palette) {
	const [shade, lit, , lamp] = p.land;
	const y = horizon - 23;
	for (const tower of [x, x + 180]) {
		rect(tower - 5, y + 13, 17, 10, shade);
		rect(tower, y - 62, 4, 77, shade);
		rect(tower + 6, y - 62, 4, 77, shade);
		rect(tower, y - 61, 1, 74, lit);
		rect(tower + 6, y - 61, 1, 74, lit);
		for (let k = -55; k < 0; k += 12) rect(tower, y + k, 10, 3, shade);
		rect(tower, y - 63, 3, 1, lamp);
	}
	for (let i = -90; i < 270; i++) {
		const span = i < 0 ? (i + 90) : i > 180 ? i - 270 : i - 90;
		const d = 7 + 50 * (span / 90) ** 2;
		rect(x + 3 + i, y - d, 1, i % 6 === 0 ? d : 2, shade);
		if (i % 8 === 0) rect(x + 3 + i, y - 1, 2, 1, lamp);
	}
	rect(x - 87, y, 360, 5, shade);
	rect(x - 87, y + 1, 360, 1, lit);
};

const lighthouse = function ({ rect, oval }: Brush, rand: Random) {
	const white = '#fff8de';
	const red = '#d54e46';
	const dark = '#315578';
	const x = 79;
	const y = 122;
	for (let i = 0; i < 67; i++) {
		const w = 5 + Math.floor(i / 15);
		const stripe = i % 38 < 16;
		rect(x - w, y + i, 2 * w + 1, 1, stripe ? '#933c4a' : '#92bbe1');
		rect(x - w / 2, y + i, w * 1.5, 1, stripe ? red : white);
		if (i % 19 < 6) rect(x - 2, y + i, 2, 1, dark);
	}
	rect(x - 9, y - 2, 19, 3, dark);
	rect(x - 5, y - 12, 11, 10, dark);
	rect(x - 3, y - 10, 6, 7, '#ffd553');
	rect(x, y - 26, 1, 12, dark);
	for (let i = 0; i < 7; i++) rect(x - i, y - 19 + i, 1 + i * 2, 2, red);
	for (let i = -9; i < 10; i += 3) rect(x + i, y - 6, 1, 4, dark);
	rect(x - 9, y - 7, 19, 1, dark);
	for (let i = 0; i < 16; i++) {
		const u = rand() * 154;
		const v = 164 + rand() * 17;
		rect(u, v, 18, 26, '#a7bedd');
		rect(u + 5, v, 13, 26, white);
		rect(u - 1, v - 3, 19, 4, red);
		rect(u + 8, v + 3, 3, 7, dark);
	}
	for (let i = 0; i < 80; i++) {
		const u = rand() * 258 - margin;
		const v = 178 + Math.max(0, u - 105) * 0.38 + rand() * 11;
		oval(u, v, 11, 7, '#4aa479');
		oval(u, v + 4, 12, 7, '#2d8077');
		rect(u - 10, v + 6, 20, horizon - v - 6, '#346284');
		rect(u + 3, v + 8, 7, rand() * 19, '#608da6');
	}
};

const crane = function ({ rect, line }: Brush, x: number, h: number, side: number, p: Palette) {
	const [shade, lit, , lamp] = p.land;
	const y = horizon - h;
	for (const dir of [-1, 1]) {
		line(x, y, x + dir * 19, horizon, shade, 4);
		line(x, y, x + dir * 18, horizon, lit);
	}
	rect(x - 7, y - 3, 18, 12, shade);
	rect(x - 5, y, 10, 3, lamp);
	line(x, y, x + side * 6, y - 30, shade, 2);
	line(x + side * 6, y - 30, x - side * 34, y - 7, shade);
	line(x + side * 6, y - 30, x + side * 82, y - 7, shade);
	rect(x - (side === 1 ? 34 : 82), y - 7, 116, 5, shade);
	rect(x - (side === 1 ? 34 : 82), y - 7, 116, 1, lamp);
	for (let t = -31; t < 76; t += 4) rect(x + t * side, y - 5, 2, 2, lit);
	rect(x - side * 30 - 6, y - 2, 16, 7, shade);
	rect(x + 61 * side, y - 2, 1, 32, shade);
	rect(x + 65 * side, y - 2, 1, 32, shade);
	rect(x + 63 * side - 3, y + 29, 7, 5, shade);
	rect(x + side * 6, y - 31, 2, 1, lamp);
	if (h > 68) {
		const hook = x + 63 * side;
		line(hook, y + 34, hook - 12, y + 40, shade);
		line(hook, y + 34, hook + 12, y + 40, shade);
		rect(hook - 15, y + 40, 30, 12, shade);
		rect(hook - 15, y + 40, 30, 1, lamp);
		for (let i = -13; i < 15; i += 4) rect(hook + i, y + 42, 2, 9, lit);
	}
};

const relay = function ({ rect, line, oval }: Brush, x: number, p: Palette) {
	const [shade, lit, , neon] = p.land;
	rect(x - 3, 95, 7, 92, shade);
	rect(x - 1, 70, 3, 77, lit);
	for (const sign of [1, -1]) {
		line(x, 92, x + sign * 9, 153, shade, 3);
		line(x + sign * 9, 153, x + sign * 26, horizon, shade, 3);
		line(x + sign * 9, 153, x + sign * 26, horizon, neon);
		line(x + sign * 11, 162, x - sign * 16, 187, lit, 2);
	}
	for (const y of [99, 144, 157]) {
		const w = y === 144 ? 21 : 13;
		oval(x, y, w, 6, shade);
		oval(x, y - 2, w, 3, neon);
		oval(x, y - 3, w, 3, lit);
		rect(x - w + 3, y + 2, 2 * w - 6, 1, p.glow);
	}
};

const foundry = function (b: Brush, rand: Random, x: number, p: Palette) {
	const { rect, line } = b;
	const [shade, lit, , lamp] = p.land;
	for (let i = 0; i < 6; i++) {
		const u = x + rand() * 112;
		const y = 104 + rand() * 75;
		rect(u, y, 9, horizon - y, shade);
		rect(u + 1, y, 3, horizon - y, lit);
		rect(u - 1, y, 11, 3, lamp);
		for (let k = 14; k < 38; k += 11) rect(u - 2, y + k, 13, 3, lit);
	}
	for (let i = 0; i < 9; i++) {
		const u = x + i * 17;
		const y = 164 + rand() * 29;
		rect(u, y, 17, horizon - y, shade);
		rect(u, y - 3, 10, 3, shade);
		for (let k = 0; k < 15; k += 4) rect(u + k, y + 5, 2, 3, lamp);
		line(u, y - 3, u + 34, y + 19, lit, 2);
		rect(u, y + 14, 4, 26, lit);
	}
};

const caldera = function (b: Brush, rand: Random, p: Palette) {
	const { rect, oval, line } = b;
	const [shade, lit, far, hot] = p.land;
	for (let i = 36; i >= 0; i--) {
		const x = 317 + rand() * (49 + 2 * i) + i * 2 - 27;
		const y = 99 - i * 3;
		oval(x, y, 9 + i, 5 + i, i < 6 ? hot : lit);
		oval(x, y - 3, 9 + i, 5 + i, i > 8 ? shade : far);
		oval(x + i / 3, y - 4, 9 + i * 0.9, 4 + i, i > 6 ? shade : lit);
	}
	for (let i = 0; i < 97; i++) {
		const x = 314 + (rand() - 0.5) * 138;
		const y = 110 - rand() * 62;
		rect(x, y, 1, rand() * 4, hot);
	}
	for (let i = -224; i <= 224; i++) {
		const v = Math.max(0, abs(i) - 30) / 194;
		const start = 106 + 109 * (1 - (1 - v) ** 1.9) + sin(i / 5) * 2 + rand() * 3;
		rect(316 + i, start, 1, horizon - start, lit);
		if (abs(i) < 33) rect(316 + i, start - 4, 1, 8, '#ffd467');
	}
	for (let i = 0; i < 80; i++) {
		const n = (rand() - 0.5) * 2;
		const color = i > 71 ? hot : i % 4 === 0 ? far : shade;
		let x = 316 + n * 27;
		for (let y = 109; y < horizon - 3; y += 4) {
			const u = x + n * (2 + (y - 109) / 29) + (rand() - 0.5) * 5;
			line(x, y, u, y + 4, color, i > 71 ? 2 : 4);
			if (i > 71 && rand() > 0.6) line(x, y, u, y + 4, '#ffea80');
			x = u;
		}
	}
	foundry(b, rand, -15, p);
	foundry(b, rand, 512, p);
};

const spire = function (b: Brush, p: Palette) {
	const { rect, line } = b;
	const [shade, lit, edge, lamp] = p.land;
	const cx = 320;
	const tower = function (x: number, top: number, w: number) {
		rect(x - w, top, w * 2, horizon - top, shade);
		rect(x - w, top, w * 0.4, horizon - top, lit);
		rect(x - w, top, 1, horizon - top, lamp);
		rect(x - 2, top - w, 4, w, shade);
		rect(x, top - w - 10, 1, 14, shade);
		rect(x, top - w - 12, 1, 2, lamp);
		for (let y = top + 6; y < horizon; y += 5) {
			rect(x - w + 1, y, w * 2 - 2, 1, lit);
			rect(x - w + 1, y, w, 1, lamp);
		}
	};
	for (const side of [1, -1]) {
		for (let i = 0; i < 5; i++) {
			const x = cx + side * (49 + i * 4);
			line(x, 108 + i * 4, cx + side * (128 + i * 30), horizon - 4, lit);
		}
		for (let i = 0; i < 6; i++) tower(cx + side * (41 + i * 14), 110 + i * 11, 7);
		tower(cx + side * 26, 85, 9);
		line(cx + side * 26, 91, cx + side * 26, 60, shade, 3);
	}
	tower(cx, 49, 11);
	tower(cx, 89, 18);
	for (let y = 0; y < 54; y++) {
		const w = round(106 - y * 0.6 - 2 * Math.floor(y / 9));
		rect(cx - w, y + 148, w * 2, 1, y % 9 < 3 ? lit : shade);
		if (y % 9 === 2) rect(cx - w, y + 148, w * 2, 1, lamp);
	}
	for (let i = -2; i <= 2; i++) {
		const x = cx + i * 27;
		rect(x - 10, 177, 21, 38, shade);
		rect(x - 10, 177, 3, 38, lit);
		rect(x - 11, 187, 23, 4, edge);
		rect(x - 3, 193, 7, 22, lamp);
	}
	for (const x of [87, 556]) {
		tower(x, 102, 7);
		tower(x + 20, 125, 11);
	}
};

const coast = function (ctx: Context, b: Brush, stage: number, rand: Random, p: Palette) {
	const { rect } = b;
	mountains(b, rand, stage, p.land);
	if (stage === 0) {
		city(b, rand, stage, p);
		bridge(b, 429, p);
		lighthouse(b, rand);
	} else if (stage === 1) {
		city(b, rand, stage, p);
		foundry(b, rand, 556, p);
		crane(b, 215, 60, 1, p);
		crane(b, 99, 94, 1, p);
		crane(b, 510, 78, -1, p);
	} else if (stage === 2) {
		caldera(b, rand, p);
	} else if (stage === 3) {
		city(b, rand, stage, p);
		relay(b, 541, p);
		bridge(b, 31, p);
	} else if (stage === 5) {
		city(b, rand, stage, p);
		spire(b, p);
	}
	rect(-margin, horizon - 4, width, 4, p.land[0]);
	for (let i = 0; i < 173; i++) {
		rect(rand() * width - margin, horizon - 3, rand() * 6, 1, p.land[3]);
	}
	// Salt mist flattens contrast behind the fighters.
	const mist = ctx.createLinearGradient(0, 65, 0, horizon);
	const tint = stage === 3 ? '#c687d8' : stage === 2 ? '#ff8b48' : p.sky[2];
	mist.addColorStop(0, tint + '00');
	mist.addColorStop(1, tint + '61');
	ctx.fillStyle = mist;
	ctx.fillRect(-margin, 65, width, horizon - 65);
};

const layer = function (height: number) {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Cannot paint shore');
	ctx.translate(margin, 0);
	return ctx;
};

const paint = function (stage: number, p: Palette) {
	const ctx = layer(360);
	const shore = layer(horizon);
	const rand = randomSource(93134 + stage);
	const b = brush(shore);
	sky(shore, b, stage, p, rand);
	coast(shore, b, stage, rand, p);
	ctx.drawImage(shore.canvas, -margin, 0);
	const { rect, wash } = brush(ctx);
	wash(horizon, 360, p.sea);
	// Broken reflections get longer and less distinct toward the camera.
	for (let y = horizon; y < 360; y++) {
		const d = (y - horizon) / 145;
		ctx.globalAlpha = 0.54 - 0.45 * d;
		const shift = round((rand() - 0.5) * (d * 46 + 8));
		ctx.drawImage(shore.canvas, 0, horizon - 1 - round((0.6 + rand()) * d * 137), width, 1, -margin + shift, y, width, 1);
		ctx.globalAlpha = 1;
		for (let i = 0; i < 21 - 15 * d; i++) {
			const x = rand() * width - margin;
			const w = (rand() * (1 + d * 2) + 0.15) * 14;
			rect(x, y, w, 1, rand() < 0.6 ? p.glow + '48' : p.sea[3] + '70');
		}
		if (stage !== 4) {
			for (let i = 0; i < 5; i++) {
				const x = p.sun[0] + (rand() - rand()) * (24 + d * 106);
				rect(x, y, rand() * (8 + d * 27), 1, p.glow + (rand() < 0.13 ? 'cc' : '69'));
			}
		}
	}
	return ctx.canvas;
};

const ferry = function (b: Brush, time: number, p: Palette) {
	const { rect, line } = b;
	const u = round((time * 3 + 430) % 880 - 176);
	const y = 224 + round(sin(time * 2));
	const dark = p.land[0];
	rect(u, y - 7, 71, 7, dark);
	line(u + 70, y - 7, u + 62, y, dark, 2);
	rect(u + 6, y - 19, 48, 12, p.glow);
	rect(u + 16, y - 24, 33, 5, p.glow);
	rect(u + 24, y - 29, 6, 8, dark);
	rect(u + 24, y - 30, 6, 4, '#d65336');
	rect(u + 41, y - 32, 1, 9, dark);
	rect(u + 36, y - 22, 13, 2, dark);
	for (let i = 0; i < 11; i++) rect(u + 8 + i * 4, y - 16, 2, 3, dark);
	rect(u + 6, y - 10, 48, 2, '#d65336');
	rect(u - 3, y - 7, 78, 2, dark);
	rect(u - 7, y - 1, 79, 2, '#dcfaff');
	rect(u - 17, y + 2, 33, 1, '#dcfaff');
	for (let i = 0; i < 5; i++) {
		rect(u + sin(time * 3 + i) * 6 + i * 2, y + 1 + i * 2, 62 - 5 * i, 1, dark + '97');
	}
	// The very same distress call the pilot sees from deck after the fight.
	const phase = Math.floor(time * 6) % 34;
	if ('101010001110111011100010101'.charAt(phase) === '1') {
		rect(u + 39, y - 33, 5, 5, '#ffb640');
		rect(u + 40, y - 32, 3, 3, '#fffdda');
	}
};

const windFarm = function ({ rect, line, oval }: Brush, time: number, p: Palette) {
	for (const [i, x] of [18, 89, 215, 324, 401, 551, 662].entries()) {
		const h = 46 + cos(i * 1.26 - 1) * 42;
		const y = horizon - h - 23;
		const color = h > 60 ? p.land[0] : p.land[1];
		rect(x - 1, y, 3, horizon - y, color);
		rect(x - 4, horizon - 9, 9, 9, color);
		oval(x, y, 4, 4, color);
		for (let j = 0; j < 3; j++) {
			const a = time * 1.7 + j * Math.PI * 2 / 3 + i;
			line(x, y, x + cos(a) * h * 0.7, y + sin(a) * h * 0.7, color);
			line(x, y, x + cos(a) * h * 0.39, y + sin(a) * h * 0.39, color, 2);
		}
		if (sin(time * 3) > 0) rect(x, y - 3, 2, 2, p.land[3]);
	}
};

// Perspective bands of foam. Each crest rises, spills forward and dissolves
// while the displaced reflection underneath continues to roll.
const whitecaps = function (ctx: Context, p: Palette, time: number, pan: number, rough: boolean) {
	const { rect } = brush(ctx);
	const foam = rough ? '#c2f3ff' : p.glow;
	for (let i = 0; i < 42; i++) {
		const d = (i % 7 + 1) / 7;
		const t = time * (rough ? 2.8 : 1.6) + i * 5.59;
		const h = sin(t) * 0.5 + 0.5;
		if (h < 0.16) continue;
		const x = round(320 + (i * 137 % 790) - 395 + sin(t) * 4 - pan * (0.25 + d * 0.21));
		const y = round(horizon + d * d * 127 + 4 + 7 * cos(i * 9.4) - d * 4 * cos(t));
		const w = round((9 + d * 49) * h);
		const crest = round(1 + d * h * (rough ? 8 : 5));
		rect(x - w, y + 1, w * 2, 1, p.sea[3] + '8f');
		for (let k = 0; k < crest; k++) {
			const spread = w * (1 - k * 0.55 / crest);
			const offset = k * 1.7;
			rect(x - spread - offset, y - k, spread * 1.87, 1, p.sea[2] + 'af');
			rect(x - spread - offset, y - k, spread * (0.52 + k / crest), 1, p.sea[1] + 'b0');
		}
		rect(x - w * 1.19, y, w * 0.66, 1, foam + '7f');
		rect(x - w * 0.81, y - crest * 0.5, w * 0.42, 1, foam);
		rect(x - w * 0.56, y - crest, w * 0.84, 1, foam + 'cc');
		rect(x - w * 0.37, y - crest - 1, w * 0.24, 1, foam);
		rect(x + w * 0.3, y - crest * 0.6, w * 0.27, 1, foam + 'b0');
		rect(x + w * 0.62, y, w * 0.35, 1, foam + '88');
		rect(x - w * 0.84, y + 2, w * 0.09, 1, foam + '99');
		rect(x - w * 0.41, y + 3, w * 0.23, 1, foam + '66');
	}
};

const weather = function (b: Brush, stage: number, time: number, p: Palette) {
	const { rect, line } = b;
	if (stage === 4) {
		const phase = time % 8;
		if (phase > 6.4 && phase < 6.69 && (phase < 6.47 || phase > 6.55)) {
			const x = 90 + Math.floor(time / 8) * 127 % 420;
			line(x, 80, x - 32, 147, '#c9e8ff', 2);
			line(x - 32, 147, x - 8, 136, '#c9e8ff', 2);
			line(x - 8, 136, x - 42, 203, '#c9e8ff');
			rect(-margin, 0, width, horizon, '#c9e8ff33');
		}
		windFarm(b, time, p);
		for (let i = 0; i < 242; i++) {
			const x = (i * 291.7 + time * (96 + i % 5 * 9)) % width - margin;
			const y = (i * 635.13 + time * (288 + i % 5 * 27)) % 360;
			rect(x, y, 1, 3, '#e0faff5f');
			rect(x + 1, y + 3, 1, 3, '#e0faff5f');
		}
	} else if (stage === 2) {
		for (let i = 0; i < 68; i++) {
			const t = (time * (0.36 + i % 5 * 0.021) + i * 0.069) % 1;
			const x = 316 + (i % 2 ? 1 : -1) * (9 + t * (21 + i * 1.8));
			const y = 104 - t * (310 + sin(i) * 83) + t * t * 412;
			rect(x, y, 1, 2, p.glow);
		}
	} else if (stage === 3) {
		if (sin(time * 4) > 0.5) {
			b.oval(541, 70, 6, 6, '#fe6bbd49');
			b.oval(541, 70, 2, 2, '#ff76bd');
			rect(540, 69, 2, 2, '#ffefe4');
		}
	} else {
		for (let i = 0; i < 5; i++) {
			const x = (time * 13 + i * 19 + 197) % 750 - 50;
			const y = 99 + sin(time + i * 7) * 4 + abs(2 - i) * 9;
			const flap = sin(time * 5 + i * 2) * 1.5 - 2;
			line(x, y, x - 4, y + flap, p.land[0]);
			line(x, y, x + 4, y + flap, p.land[0]);
		}
	}
};

const cache = new Map<number, HTMLCanvasElement>();
export const drawCoast = function (ctx: Context, stage: number, time: number, pan: number): void {
	const p = palettes[stage] ?? bay;
	let image = cache.get(stage);
	if (!image) {
		image = paint(stage, p);
		cache.set(stage, image);
	}
	const scroll = round(pan * 0.2);
	ctx.save();
	ctx.drawImage(image, margin + scroll, 0, 640, horizon, 0, 0, 640, horizon);
	// Neighbouring wavelets move together, but layers shear past each other.
	for (let y = horizon; y < 360; y += 2) {
		const d = (y - horizon) / 145;
		const dx = round(scroll + sin(y * 0.4 + time * 2) * (1 + 6 * d) + d * sin(y * 0.1 + time) * 5);
		ctx.drawImage(image, margin + dx, y, 640, 2, 0, y, 640, 2);
	}
	ctx.save();
	ctx.translate(-scroll, 0);
	const b = brush(ctx);
	if (stage === 0) ferry(b, time, p);
	weather(b, stage, time, p);
	ctx.restore();
	whitecaps(ctx, p, time, pan, stage === 4);
	ctx.restore();
};
