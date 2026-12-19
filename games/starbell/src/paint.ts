export type Pen = CanvasRenderingContext2D;
export const tau = Math.PI * 2;
export const unit = function (n: number) { return Math.max(0, Math.min(1, n)); };
export const ease = function (n: number) {
	const t = unit(n);
	return t * t * (3 - t * 2);
};
export const loadImage = async function (name: string) {
	const img = new Image();
	img.src = './' + name + '.webp';
	await img.decode();
	return img;
};

const strips = [
	'glide', 'pitch', 'speed', 'cast', 'recoil', 'turn', 'pip', 'fairy', 'run',
	'sticky', 'toad', 'moth', 'boar', 'snake', 'bat', 'bee', 'ghost', 'flower', 'knight',
] as const;
export type Strip = typeof strips[number];

export const loadArt = async function () {
	const images = new Map<string, HTMLImageElement>();
	await Promise.all([
		'hedge', 'scene0', 'scene1', 'scene2', 'scene3', 'scene4', 'ending',
		...strips.map(name => 'motion/' + name),
	].map(async function (name) {
		images.set(name, await loadImage(name));
	}));
	return function (name: string) {
		const img = images.get(name);
		if (!img) throw new Error('Missing artwork ' + name);
		return img;
	};
};
export type Art = Awaited<ReturnType<typeof loadArt>>;

export const sprite = function (p: Pen, img: HTMLImageElement, x: number, y: number, width: number, angle = 0, facing = 1) {
	const h = width * img.height / img.width;
	p.save();
	p.translate(x, y);
	p.rotate(angle);
	p.scale(facing, 1);
	p.drawImage(img, -width / 2, -h / 2, width, h);
	p.restore();
};
export const disc = function (p: Pen, x: number, y: number, r: number, color: string) {
	p.fillStyle = color;
	p.beginPath();
	p.arc(x, y, r, 0, tau);
	p.fill();
};

export const ring = function (p: Pen, x: number, y: number, r: number, color: string, w: number, progress = 1) {
	p.lineWidth = w;
	p.strokeStyle = color;
	p.beginPath();
	p.arc(x, y, r, -tau / 4, tau * (progress - 0.25));
	p.stroke();
};

export const halo = function (p: Pen, x: number, y: number, r: number, color: string) {
	const g = p.createRadialGradient(x, y, 0, x, y, r);
	g.addColorStop(0, color);
	g.addColorStop(1, color.slice(0, 7) + '00');
	p.fillStyle = g;
	p.fillRect(x - r, y - r, r * 2, r * 2);
};

export const star = function (p: Pen, x: number, y: number, r: number, fill: string, border: string, angle = 0, tips = 5) {
	p.beginPath();
	for (let i = 0; i < tips * 2; i++) {
		const a = angle + Math.PI * i / tips;
		const radius = i % 2 ? r * (tips === 4 ? 0.25 : 0.55) : r;
		p.lineTo(x + Math.sin(a) * radius, y - Math.cos(a) * radius);
	}
	p.closePath();
	if (border) {
		p.lineJoin = 'round';
		p.lineWidth = Math.max(1.4, r * 0.24);
		p.strokeStyle = border;
		p.stroke();
	}
	p.fillStyle = fill;
	p.fill();
};

export const heart = function (p: Pen, x: number, y: number, r: number, active = true) {
	p.save();
	p.translate(x, y);
	p.scale(r, r);
	p.beginPath();
	p.moveTo(0, 0.96);
	p.bezierCurveTo(-1.97, -0.37, -0.6, -1.48, 0, -0.63);
	p.bezierCurveTo(0.6, -1.48, 1.97, -0.37, 0, 0.96);
	p.lineJoin = 'round';
	p.lineWidth = 0.42;
	p.strokeStyle = '#3d174a';
	p.stroke();
	p.lineWidth = 0.22;
	p.strokeStyle = active ? '#ffebaf' : '#af8baa';
	p.stroke();
	const fill = p.createLinearGradient(0, -0.75, 0, 0.85);
	fill.addColorStop(0, '#ffb7dd');
	fill.addColorStop(0.42, '#ff376c');
	fill.addColorStop(1, '#b60853');
	p.fillStyle = active ? fill : '#4f315f';
	p.fill();
	if (active) disc(p, -0.5, -0.48, 0.165, '#fff9ef');
	p.restore();
};

export const label = function (p: Pen, text: string, x: number, y: number, size: number, color = '#fffbed', align: CanvasTextAlign = 'center') {
	p.font = '900 ' + size + 'px Nunito, sans-serif';
	p.textAlign = align;
	p.textBaseline = 'middle';
	p.lineWidth = size * 0.23;
	p.lineJoin = 'round';
	p.strokeStyle = '#23123b';
	p.strokeText(text, x, y);
	p.fillStyle = color;
	p.fillText(text, x, y);
};

export const tongue = function (p: Pen, x: number, y: number, tx: number, ty: number, r: number, bend = 0) {
	p.save();
	p.lineCap = 'round';
	const length = Math.hypot(tx - x, ty - y);
	p.translate(x, y);
	p.rotate(Math.atan2(ty - y, tx - x));
	const path = function (offset: number, width: number, color: string) {
		p.strokeStyle = color;
		p.lineWidth = width * r;
		p.beginPath();
		p.moveTo(0, offset * r);
		p.bezierCurveTo(length * 0.27, bend + offset * r, length * 0.65, -bend + offset * r, length, offset * r);
		p.stroke();
	};
	path(0, 2.1, '#490933');
	path(0, 1.87, '#ba1254');
	path(-0.16, 1.46, '#fa4876');
	path(-0.53, 0.27, '#ffa7bc');
	disc(p, length, 0, r * 1.1, '#5c1038');
	disc(p, length, 0, r * 0.98, '#eb2158');
	disc(p, length + r * 0.32, -r * 0.39, r * 0.33, '#ffadc4');
	p.restore();
};

// Transparent square cels share an anchor in each single-row strip.
export const cel = function (
	p: Pen, art: Art, name: Strip, phase: number, x: number, y: number, width: number, angle = 0, facing = 1,
) {
	const img = art('motion/' + name);
	const edge = img.height;
	const index = Math.round(unit(phase) * (img.width / edge - 1));
	p.save();
	p.translate(x, y);
	p.rotate(angle);
	p.scale(facing, 1);
	p.drawImage(img, index * edge, 0, edge, edge, -width / 2, -width / 2, width, width);
	p.restore();
	return index;
};

// Waist and star registrations in stage units, shared by the show and flight.
const costumes = {
	glide: { width: 123, tips: [[34, -18]] },
	speed: { width: 126, tips: [[30, -16], [30, -15], [29, -15], [30, -14], [30, -12], [30, -11], [31, -10], [33, -9]] },
	pitch: { width: 127, tips: [[29, -28], [31, -20], [32, -14], [31, -8], [32, -5], [34, 0], [33, 8], [33, 13]] },
	cast: { width: 130, tips: [[32, -17], [30, -17], [30, -14], [31, -13], [31, -12], [31, -11], [31, -12], [33, -13]] },
	recoil: { width: 125, tips: [] },
	turn: { width: 94, tips: [] },
} as const;
export interface Pose { strip: keyof typeof costumes; phase: number }
export const drawStarbell = function (
	p: Pen, art: Art, pose: Pose, x: number, y: number, angle: number, scale = 1,
) {
	const { width, tips } = costumes[pose.strip];
	const index = cel(p, art, pose.strip, pose.phase, x, y, width * scale, angle);
	const tip = tips[index] ?? tips[0];
	if (!tip) return null;
	const [dx, dy] = tip;
	return {
		x: x + (Math.cos(angle) * dx - Math.sin(angle) * dy) * scale,
		y: y + (Math.sin(angle) * dx + Math.cos(angle) * dy) * scale,
	};
};
