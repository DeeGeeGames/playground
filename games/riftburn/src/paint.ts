import { floor, tau } from './model';

export type Brush = CanvasRenderingContext2D;
export const ink = '#0b0a1d';
export const gold = '#ffcf22';
export const white = '#fff9ea';
export const cyan = '#58f8ff';
export const coral = '#ff4c50';
export const load = async function (file: string) {
	const art = new Image();
	art.src = './' + file + '.webp';
	await art.decode();
	return art;
};
export const imageSet = async function () {
	const [cover, logo, first, second, third] = await Promise.all(['cover', 'logo', '0', '1', '2'].map(load));
	if (!cover || !logo || !first || !second || !third) throw new Error('Missing artwork');
	return { cover, logo, stages: [first, second, third] };
};
export type Art = Awaited<ReturnType<typeof imageSet>>;
type Color = string | CanvasGradient;
export const poly = function (c: Brush, color: Color, x: number, y: number, ...points: number[]) {
	c.fillStyle = color;
	c.beginPath();
	c.moveTo(x, y);
	for (let i = 0; i < points.length; i += 2) c.lineTo(points[i] ?? 0, points[i + 1] ?? 0);
	c.closePath();
	c.fill();
};
export const slant = function (c: Brush, color: Color, x: number, y: number, w: number, h: number, lean = h * 0.24) {
	poly(c, color, x + lean, y, x + w + lean, y, x + w, y + h, x, y + h);
};
export const text = function (
	c: Brush,
	label: string,
	x: number,
	y: number,
	size: number,
	color = white,
	align: CanvasTextAlign = 'left',
	body = false,
	max = 1250,
) {
	c.fillStyle = color;
	c.font = body ? '600 ' + size + 'px Body, sans-serif' : '700 ' + size + 'px Head, sans-serif';
	c.textAlign = align;
	c.textBaseline = 'middle';
	c.fillText(label, x, y, max);
};
export const title = function (
	c: Brush,
	label: string,
	x: number,
	y: number,
	size: number,
	color = white,
	align: CanvasTextAlign = 'left',
	max = 1200,
) {
	c.save();
	c.translate(x, y);
	c.transform(1, 0, -0.19, 1, 0, 0);
	text(c, label, 2, 4, size, ink, align, false, max);
	text(c, label, 0, 0, size, color, align, false, max);
	c.restore();
};
export const line = function (c: Brush, color: Color, width: number, x: number, y: number, x2: number, y2: number) {
	c.strokeStyle = color;
	c.lineWidth = width;
	c.beginPath();
	c.moveTo(x, y);
	c.lineTo(x2, y2);
	c.stroke();
};
export const ellipse = function (c: Brush, color: Color, x: number, y: number, w: number, h = w, thickness = 0) {
	c.beginPath();
	c.ellipse(x, y, w, h, 0, 0, tau);
	if (thickness) {
		c.lineWidth = thickness;
		c.strokeStyle = color;
		c.stroke();
	} else {
		c.fillStyle = color;
		c.fill();
	}
};
export const glow = function (c: Brush, color: string, x: number, y: number, r: number) {
	const g = c.createRadialGradient(x, y, 0, x, y, r);
	g.addColorStop(0, color);
	g.addColorStop(1, color.slice(0, 7) + '00');
	c.fillStyle = g;
	c.fillRect(x - r, y - r, r * 2, r * 2);
};
export const embers = function (c: Brush, t: number, speed: number, color: string, lift = 0) {
	for (let j = 0; j < 62; j++) {
		const x = (((j * 417.7 + t * (10 + (j % 4)) * speed) % 1310) + 1310) % 1310;
		const y = 718 - ((j * 97.43 + t * (20 + (j % 8) * 2) * speed + 720 - lift * 0.8) % 720);
		const r = 1 + (j % 3);
		c.globalAlpha = 0.3 + 0.25 * Math.cos(j + t * 2);
		line(c, color, r, x, y, x + r * 1.6, y - r);
		if (j % 5 === 0) glow(c, color, x, y, 11);
	}
	c.globalAlpha = 1;
};

// Repeating bridge girders and cables move independently of the distant skyline.
export const scenery = function (c: Brush, art: Art, stage: number, camera: number, lift: number, t: number) {
	const sky = art.stages[stage];
	const rim = stage === 1 ? '#68fff3' : stage === 2 ? '#ff3956' : '#ff9868';
	const edge = stage === 1 ? '#304472' : '#503953';
	const top = -60 + lift * 0.19;
	if (sky) c.drawImage(sky, -117 - Math.sin(camera / 3100) * 70, top, 1514, 852);
	// Blend the edge of the painted sky into the upper atmosphere.
	const night = stage === 1 ? '#031535' : stage === 2 ? '#210d2b' : '#26234b';
	const haze = c.createLinearGradient(0, top + 1, 0, top + Math.min(120, 60 + lift * 0.25));
	haze.addColorStop(0, night);
	haze.addColorStop(1, night + '00');
	c.fillStyle = haze;
	c.fillRect(-18, -18, 1320, top + 140);
	c.save();
	c.translate(0, lift * 0.46);
	const fog = c.createLinearGradient(0, 255, 0, 600);
	fog.addColorStop(0, '#14174700');
	fog.addColorStop(1, '#1c133cb0');
	c.fillStyle = fog;
	c.fillRect(-18, 255, 1320, 490);
	for (let k = -1; k <= 3; k++) {
		const x = 683 * k - ((camera * 0.46 + 100) % 683);
		c.fillStyle = '#191432a8';
		c.fillRect(x - 5, 408, 10, 202);
		c.fillRect(x - 24, 429, 48, 4);
		c.fillRect(x - 18, 441, 36, 4);
		for (const h of [0, 12, 24]) {
			c.strokeStyle = '#1914329a';
			c.lineWidth = h === 0 ? 3 : 1.5;
			c.beginPath();
			c.moveTo(x, 429 + h);
			c.quadraticCurveTo(x + 340, 613 + h * 3, x + 683, 429 + h);
			c.stroke();
		}
		for (let j = 0; j < 5; j++) {
			const bx = x - j * 121;
			const top = 508 + 43 * Math.cos(j * 8 + 2);
			c.fillStyle = '#14132dc4';
			c.fillRect(bx, top, 99, 250);
			poly(c, '#14132dc4', bx - 17, top, bx + 27, top - 17, bx + 79, top - 17, bx + 119, top);
			c.fillStyle = rim + '70';
			for (let i = 0; i < 9; i++) if ((i + j) % 4) c.fillRect(bx + 4 + i * 10, top + 9, 5, 10);
		}
	}
	c.restore();
	embers(c, t, 1, rim, lift);
	c.save();
	c.translate(0, lift);
	c.fillStyle = ink;
	c.fillRect(-20, floor - 6, 1320, 160);
	for (let j = -1; j <= 9; j++) {
		const x = j * 170 - (camera % 170);
		c.fillStyle = '#100e24';
		c.fillRect(x, 560, 8, 40);
		c.fillRect(x, 565, 170, 4);
		c.fillRect(x, 584, 170, 2);
		c.fillStyle = rim;
		c.fillRect(x, 560, 8, 4);
		poly(c, edge, x + 15, 598, x + 183, 598, x + 166, 616, x - 2, 616);
		poly(c, '#2b2442', x + 15, 602, x + 178, 602, x + 169, 614, x + 4, 614);
		c.fillStyle = rim;
		c.fillRect(x, 598, 170, 2);
		c.fillRect(x + 20, 619, 124, 2);
		c.fillStyle = '#282138';
		c.fillRect(x + 2, 623, 160, 13);
		for (let i = 0; i < 5; i++) slant(c, '#100e24', x + 5 + i * 14, 623, 7, 13, 8);
		poly(c, '#1c1830', x, 638, x + 59, 638, x + 135, 714, x + 76, 714);
		c.fillStyle = edge;
		c.fillRect(x + 89, 626, 67, 3);
		if (j % 2 === 0) glow(c, rim + '38', x + 90, 606, 65);
	}
	c.restore();
};
