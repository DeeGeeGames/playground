export type Pen = CanvasRenderingContext2D;
export interface Point { x: number; y: number }
export const clamp = function(x: number, min = 0, max = 1) { return Math.max(min, Math.min(x, max)); };
export const distance = function(a: Point, b: Point) { return Math.hypot(a.x - b.x, a.y - b.y); };
export const mix = function(a: Point, b: Point, u: number): Point {
	return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
};
export const place = function(c: Pen, x: number, y: number, scale = 1, angle = 0) {
	c.save();
	c.translate(x, y);
	c.rotate(angle);
	c.scale(scale, scale);
	c.lineJoin = c.lineCap = 'round';
};
export const plum = '#542338';
type Paint = string | CanvasGradient;
const paths = new Map<string, Path2D>();
export const shape = function(c: Pen, path: string | Path2D, fill: Paint, width = 0, stroke: Paint = plum) {
	let p = path;
	if (typeof p === 'string') {
		const cached = paths.get(p);
		const built = cached ?? new Path2D(p);
		if (!cached) paths.set(p, built);
		p = built;
	}
	if (fill) {
		c.fillStyle = fill;
		c.fill(p);
	}
	if (width) {
		c.lineWidth = width;
		c.strokeStyle = stroke;
		c.stroke(p);
	}
};
export const oval = function(c: Pen, x: number, y: number, rx: number, ry: number, color: Paint, width = 0, stroke: Paint = plum) {
	const p = new Path2D();
	p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
	shape(c, p, color, width, stroke);
};
export const gloss = function(c: Pen, y: number, bottom: number, ...colors: string[]) {
	const g = c.createLinearGradient(0, y, 0, bottom);
	colors.forEach(function(color, i) { g.addColorStop(i / (colors.length - 1), color); });
	return g;
};
export const star = function(c: Pen, x: number, y: number, r: number, color = '#fff8b5', line = 0) {
	place(c, x, y, r / 20);
	shape(c, 'M0 -22 Q4 -4 18 0 Q4 4 0 22 Q-4 4 -18 0 Q-4 -4 0 -22', color, line, '#b65e26');
	c.restore();
};
export const heart = function(c: Pen, x: number, y: number, r: number, color = '#fa3e80') {
	place(c, x, y, r / 20);
	shape(c, 'M0 18 C-8 10 -25 1 -20 -12 Q-12 -24 0 -12 Q12 -24 20 -12 C25 1 8 10 0 18', color, 2.6, '#fff4cb');
	oval(c, -11, -9, 4, 3, '#fff9f9');
	c.restore();
};
export const bow = function(c: Pen, color: string) {
	for (const side of [-1, 1]) {
		place(c, 0, 0);
		c.scale(side, 1);
		shape(c, 'M0 5 Q28 8 38 38 L22 32 L16 45 Q20 30 2 13Z', color, 3);
		shape(c, 'M0 -5 C18 -25 47 -43 47 -9 C47 26 38 32 6 10Z', color, 3);
		shape(c, 'M10 0 Q45 -13 27 0 L38 9 Q30 13 10 6', '#780e653f');
		shape(c, 'M14 -9 Q39 -32 40 -14 Q35 -20 14 -9', '#fff4e4');
		c.restore();
	}
	oval(c, 0, 1, 14, 15, '#ffcd4a', 2.5);
	heart(c, 0, 2, 10, '#e72859');
};
export const wand = function(c: Pen) {
	shape(c, 'M-7 32 Q-4 102 -10 144 Q0 166 10 144 Q4 95 7 32Z', '#ed3b82', 3);
	shape(c, 'M-3 50 L-4 140', '', 3, '#ffadc3');
	oval(c, 0, 43, 13, 8, '#ffbd40', 3);
	oval(c, 0, 0, 34, 47, gloss(c, -47, 47, '#fff9a2', '#f39f2b', '#ffe452'), 3.8);
	oval(c, 0, 0, 27, 39, gloss(c, -39, 39, '#ff768d', '#d32767', '#8a214b'), 2);
	for (let i = -2; i <= 2; i++) {
		for (let j = -3; j <= 3; j++) {
			if (i * i + j * j < 11) oval(c, i * 9, j * 10, 2.3, 3, '#fff0af');
		}
	}
	heart(c, 0, 0, 14);
	star(c, 20, -32, 12);
	oval(c, 0, 147, 10, 10, '#fad549', 3);
};
