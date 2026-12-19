// Each cut of costume or armour is a static vector shape. Only the silhouette
// of the fabric and sword trails changes from one frame to the next.
const shapes = new Map<string, Path2D>();
export const black = '#0c0d20';
export const gold = '#ffc26b';
export const ivory = '#fff5d5';

export class Ink {
	constructor(readonly ctx: CanvasRenderingContext2D) {}

	part(x: number, y: number, angle = 0, width = 1, height = width) {
		this.ctx.save();
		this.ctx.translate(x, y);
		if (angle) this.ctx.rotate(angle);
		if (width !== 1 || height !== 1) this.ctx.scale(width, height);
	}

	end() {
		this.ctx.restore();
	}

	shape(color: string, path: string, edge = '', weight = 1.6) {
		let shape = shapes.get(path);
		if (!shape) {
			shape = new Path2D(path);
			shapes.set(path, shape);
		}
		this.paint(shape, color, edge, weight);
	}

	paint(path: Path2D, color: string, edge = '', weight = 1.6) {
		const c = this.ctx;
		if (color) {
			c.fillStyle = color;
			c.fill(path);
		}
		if (edge) {
			c.strokeStyle = edge;
			c.lineWidth = weight;
			c.stroke(path);
		}
	}

	dot(x: number, y: number, radius: number, color: string) {
		const c = this.ctx;
		c.beginPath();
		c.arc(x, y, radius, 0, Math.PI * 2);
		c.fillStyle = color;
		c.fill();
	}

	// Rotate the local positive Y axis from a joint towards its endpoint.
	bone(x: number, y: number, endX: number, endY: number, length: number) {
		const dx = endX - x;
		const dy = endY - y;
		this.part(x, y, Math.atan2(-dx, dy), 1, Math.hypot(dx, dy) / length);
	}
}

export const clamp = function(value: number) {
	return Math.max(0, Math.min(1, value));
};

export const mix = function(a: number, b: number, t: number) {
	return a + (b - a) * t;
};

export const ease = function(value: number) {
	const t = clamp(value);
	return t * t * (3 - 2 * t);
};

// Draw a tapered crescent back from the live edge. Secondary dry-brush cuts
// follow the main arc at different radii with the same angular velocity.
export const slash = function(p: Ink, x: number, y: number, angle: number, radius: number,
	sweep: number, color: string, alpha: number, squash = 1) {
	if (alpha <= 0 || !sweep) return;
	p.part(x, y, 0, radius, radius * squash);
	const ctx = p.ctx;
	ctx.rotate(angle);
	if (sweep < 0) ctx.scale(1, -1);
	const opacity = ctx.globalAlpha * alpha;
	const stroke = function(length: number, r: number, width: number, tint: string, amount: number) {
		const path = new Path2D();
		path.arc(0, 0, r, -length, 0);
		for (let i = 0; i <= 14; i++) {
			const f = i / 14;
			const distance = r - width * (1 - f) * (0.34 + 1.8 * Math.sin(f * Math.PI));
			path.lineTo(Math.cos(length * f) * distance, -Math.sin(length * f) * distance);
		}
		ctx.globalAlpha = opacity * amount;
		p.paint(path, tint);
	};
	const arc = Math.min(5.6, Math.abs(sweep));
	stroke(arc, 1, 0.32, color, 0.25);
	stroke(arc * 0.87, 1, 0.135, color, 0.95);
	stroke(arc * 0.68, 1, 0.052, '#ffffef', 1);
	ctx.rotate(-arc * 0.16);
	stroke(arc * 0.6, 1.052, 0.018, color, 0.95);
	ctx.rotate(-arc * 0.21);
	stroke(arc * 0.53, 0.8, 0.014, '#fff', 0.7);
	p.end();
};
