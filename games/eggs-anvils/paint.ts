import { drawCargo } from './cargo';
import { cells, cols, fits, goods, rows, size, type Card, type Parcel } from './orders';
import type { Bench } from './bench';
import { stage, type Journey } from './journey';
import { paintScene } from './scenery';

const ink = '#222036';
type Pen = CanvasRenderingContext2D;

export const geometry = function(w: number, h: number) {
	const u = Math.min(w / 14.1, h / 7.85);
	return { u, left: (w - cols * u) / 2, top: (h - rows * u) / 2 };
};

const block = function(c: Pen, x: number, y: number, w: number, h: number, color: string, stroke = '', width = .05, r = .06) {
	c.beginPath();
	c.roundRect(x, y, w, h, r);
	c.fillStyle = color;
	c.fill();
	if (stroke) {
		c.strokeStyle = stroke;
		c.lineWidth = width;
		c.stroke();
	}
};

const carton = function(c: Pen, grid: boolean) {
	block(c, -.23, -.23, cols + .46, rows + .52, '#9a5333', ink, .09);
	block(c, -.21, -.22, cols + .42, rows + .43, '#ffce76', ink, .055);
	const kraft = c.createLinearGradient(0, 0, 0, rows);
	kraft.addColorStop(0, '#bd7445');
	kraft.addColorStop(.08, '#d79155');
	kraft.addColorStop(1, '#f4b966');
	c.fillStyle = kraft;
	c.fillRect(0, 0, cols, rows);
	for (let x = 0; x < cols; x += .155) {
		for (const y of [-.11, rows + .1]) {
			block(c, x, y - .041, .092, .082, '#a35c33');
		}
	}
	for (const x of [-.135, cols + .01]) for (let y = 0; y < rows; y += .155) {
		block(c, x, y, .105, .09, '#a35c33');
	}
	c.fillStyle = '#70372c17';
	for (let x = 0; x < cols; x += .082) c.fillRect(x, 0, .02, rows);
	for (const x of [.7, cols - 1.4]) {
		for (const y of [-.245, rows - .035]) {
			block(c, x, y, .7, .315, '#ed6033', '#773629', .03, 0);
			c.fillStyle = '#ff9a56';
			c.fillRect(x + .05, y + .055, .6, .035);
		}
	}
	if (grid) {
		c.fillStyle = '#71392e2b';
		for (let x = 1; x < cols; x++) c.fillRect(x - .012, 0, .024, rows);
		for (let y = 1; y < rows; y++) c.fillRect(0, y - .012, cols, .024);
		for (let x = 1; x < cols; x++) for (let y = 1; y < rows; y++) {
			c.fillRect(x - .055, y - .019, .11, .038);
			c.fillRect(x - .019, y - .055, .038, .11);
		}
	}
	c.lineWidth = .06;
	c.strokeStyle = '#63352c';
	c.strokeRect(0, 0, cols, rows);
};

const support = function(c: Pen, card: Card) {
	const fold = card.type === 'fold';
	for (const { x, y } of cells(card)) {
		c.save();
		c.translate(x + .5, y + .5);
		c.rotate(card.turn * Math.PI / 2);
		block(c, -.48, -.47, .96, .99, '#74402c', ink);
		block(c, -.48, -.48, .96, .85, fold ? '#4dbea9' : '#ffe29e', ink);
		for (let i = -.35; i < .4; i += .14) {
			block(c, i, -.4, .066, .695, fold ? '#24777b' : '#c38650');
		}
		block(c, -.48, -.16, .96, .23, fold ? '#a0eed0' : '#f39744', ink, .025, .01);
		c.restore();
	}
};

const draw = function(c: Pen, p: Parcel, x: number, y: number, angle: number, broken: boolean) {
	const { w, h, limit } = goods[p.kind];
	c.save();
	c.translate(x, y);
	c.rotate(angle);
	if (p.wrap && limit) {
		block(c, -w / 2, -h / 2, w, h, '#82e6fa9e', '#18617b', .05, .24);
		c.scale(.87, .87);
	}
	drawCargo(c, p.kind, w, h, broken);
	if (p.wrap) {
		if (limit) {
			for (let i = 0; i < 4; i++) {
				const x = (i % 2 ? 1 : -1) * (w / 2 - .065);
				const y = (i < 2 ? -1 : 1) * (h / 2 - .065);
				block(c, x - .095, y - .095, .19, .19, '#aff5fcad', '#e4ffff', .035, .1);
			}
		} else {
			block(c, -.14, -h / 2, .28, h, '#ed552e', ink, .04);
			block(c, -.21, -.14, .42, .28, '#ffcc50', ink, .05);
		}
	}
	c.restore();
};

const workshop = function(c: Pen, b: Bench, hover: boolean, time: number) {
	const plan = b.preview;
	const valid = fits(plan);
	const pulse = .5 + .12 * Math.sin(time * 6);
	for (const card of b.plan.cards) support(c, card);
	const selected = b.selected;
	if (hover || b.anchor || b.held) {
		const cutting = b.tool === 'Fold' || b.tool === 'Cut';
		const focus = b.held ? plan.cargo[b.plan.cargo.indexOf(b.held)] : cutting ? b.card : selected ?? b.support;
		const color = valid || (cutting && !b.anchor && b.support) ? '#fff99d' : '#ff3742';
		for (const { x, y } of focus ? cells(focus) : [b.cursor]) {
			block(c, x + .02, y + .02, .96, .96, color + '75', color, .06);
		}
		if (cutting && valid) {
			c.save();
			c.globalAlpha = pulse;
			support(c, b.card);
			c.restore();
		}
	}
	plan.cargo.forEach(function(p, i) {
		const { w, h } = size(p);
		const held = b.plan.cargo[i] === b.held;
		const x = p.x + w / 2;
		const y = p.y + h / 2;
		c.save();
		block(c, p.x + .04, p.y + h - .18, w - .08, .19, '#5b2b2638', '', 0, .1);
		if (held) c.globalAlpha = valid ? .85 : .45;
		draw(c, p, x, y - (held ? .11 + pulse * .07 : 0), p.turn * Math.PI / 2, false);
		if (!held && b.damage?.has(p)) {
			c.translate(p.x + w - .2, p.y + .2);
			block(c, -.23, -.23, .46, .46, '#c5292a', ink, .04, .23);
			c.rotate(Math.PI / 4);
			block(c, -.15, -.04, .3, .08, '#fff3d3');
			block(c, -.04, -.15, .08, .3, '#fff3d3');
		}
		c.restore();
	});
	if (hover || b.held || b.anchor) {
		const { x, y } = b.cursor;
		block(c, x, y, 1, 1, 'transparent', ink, .1, .12);
		block(c, x, y, 1, 1, 'transparent', valid || !b.held && !b.anchor && b.support ? '#fff888' : '#f44239', .055, .12);
	}
};

const transit = function(c: Pen, b: Bench, trip: Journey) {
	for (const card of b.plan.cards) support(c, card);
	for (const { body, parcel, broken } of trip.cargo) {
		const { x, y } = body.getPosition();
		draw(c, parcel, x, y, body.getAngle(), broken);
	}
	for (const hit of trip.impacts) {
		const t = trip.time - hit.t;
		if (t > .53) continue;
		c.save();
		c.translate(hit.x, hit.y);
		c.globalAlpha = Math.max(0, 1 - t * 2);
		for (let i = 0; i < 10; i++) {
			c.rotate(Math.PI / 5);
			const reach = (hit.broke ? 2 : .6) * t * (1 + i % 3);
			block(c, reach + .2, -.05, hit.broke ? .28 : .14, .12, hit.broke && i % 2 ? '#ff422b' : '#fff9ae', ink, .025);
		}
		c.restore();
	}
};

// Postal gloves grip the rim, then open and slide clear before the porch impact.
const unload = function(c: Pen, t: number) {
	if (t < 4.8 || t > 5.94) return;
	const reach = Math.min(1, (t - 4.8) / .28);
	const release = Math.max(0, (t - 5.4) / .54);
	const away = (1 - reach) ** 2 + release ** 2;
	for (const right of [false, true]) {
		c.save();
		c.translate(right ? cols : 0, 3.85);
		if (right) c.scale(-1, 1);
		c.translate(-away * 5, .45 * away);
		c.rotate(-.22 * release);
		block(c, -8, -.42, 7.1, .84, '#185270', ink, .075);
		block(c, -1.45, -.53, .46, 1.06, '#398396', ink, .075, .14);
		block(c, -1.18, -.54, 1.15, 1.12, '#ebbd85', ink, .07, .4);
		block(c, -1.32, -.5, .32, .98, '#fff0c9', ink, .065, .15);
		c.save();
		c.translate(-.77, -.35);
		c.rotate(-.66 - release * .62);
		block(c, -.18, -.2, .98, .44, '#fff2ce', ink, .07, .21);
		c.restore();
		for (const i of [1, 0, -1]) {
			c.save();
			c.translate(-.73, .31 * i + .08);
			c.rotate(i * .27 * release);
			block(c, -.16, -.2, .97 - Math.abs(i) * .1, .41, '#fff0c9', ink, .06, .22);
			block(c, -.04, -.13, .42, .07, '#fffcf0');
			c.restore();
		}
		c.restore();
	}
};

export const paint = function(canvas: HTMLCanvasElement, bench: Bench, trip: Journey | undefined, time: number, hover: boolean) {
	const c = canvas.getContext('2d');
	const w = canvas.clientWidth;
	const h = canvas.clientHeight;
	if (!c || !w || !h) return;
	const scale = Math.min(2, devicePixelRatio);
	if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
		canvas.width = Math.round(w * scale);
		canvas.height = Math.round(h * scale);
	}
	c.setTransform(scale, 0, 0, scale, 0, 0);
	const { u, left, top } = geometry(w, h);
	const floor = top + (rows + .32) * u;
	const t = trip?.time ?? 0;
	paintScene(c, w, h, floor, time, trip ? stage(t) : 'bench', t % 2.4);
	c.save();
	c.translate(left, top);
	c.scale(u, u);
	block(c, -.44, rows + .14, cols + .88, .29, '#22193380', '', 0, .18);
	if (trip) {
		const bounce = trip.hits.reduce(function(sum, hit) {
			const age = t - hit.t;
			return sum + (age < 0 ? 0 : Math.sin(age * 31) * Math.exp(-age * 9) * Math.sign(hit.x));
		}, 0);
		const lift = t > 5.2 && t < 6.06 ? Math.sin((t - 5.2) * Math.PI / .86) : 0;
		const bob = t < 4.8 ? .026 * Math.sin(t * 32) : 0;
		c.translate(cols / 2 - .24 * bounce, rows / 2 + bob - .32 * lift - .16 * Math.abs(bounce));
		c.rotate(.035 * bounce + .039 * lift + bob * .15);
		c.translate(-cols / 2, -rows / 2);
	}
	carton(c, !trip);
	if (trip) {
		transit(c, bench, trip);
		unload(c, trip.time);
	} else workshop(c, bench, hover, time);
	c.restore();
};
