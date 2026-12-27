import { BALL_RADIUS, LAUNCH, guide, inRing, type Flight, type FlightEvent, type Point } from './flight';
import type { Kind } from './routes';

type Ctx = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
const TAU = Math.PI * 2;
const ink = '#09243a';
const ivory = '#fff8d7';
const jewel: Record<Kind, string> = {
	bell: '#ffce42',
	peg: '#80fbed',
	bomb: '#ff6c44',
	split: '#e098ff',
	relay: '#51e7ff',
	bumper: '#91ff82',
};

// Complex enamel, metal and paper details are painted once, at twice the board resolution.
const illustration = function (width: number, height: number, paint: (c: Ctx) => void) {
	const sheet = document.createElement('canvas');
	sheet.width = width * 2;
	sheet.height = height * 2;
	const c = sheet.getContext('2d');
	if (!c) throw new Error('Canvas 2D unavailable');
	c.scale(2, 2);
	c.lineJoin = 'round';
	c.lineCap = 'round';
	paint(c);
	return sheet;
};

const colors = function (g: CanvasGradient, stops: readonly string[]) {
	stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
	return g;
};
const metal = function (c: Ctx, x: number) {
	return colors(c.createLinearGradient(-x, 0, x, 0), ['#894421', '#ffc454', '#fff5a5', '#f7b049', '#c8752c', '#e69944', '#793327']);
};
const vertical = function (c: Ctx, y0: number, y1: number, ...stops: string[]) {
	return colors(c.createLinearGradient(0, y0, 0, y1), stops);
};
const disk = function (c: Ctx, x: number, y: number, r: number, fill: Paint, edge?: Paint, width = 1) {
	c.beginPath();
	c.arc(x, y, r, 0, TAU);
	c.fillStyle = fill;
	c.fill();
	if (edge) {
		c.strokeStyle = edge;
		c.lineWidth = width;
		c.stroke();
	}
};
const ring = function (c: Ctx, x: number, y: number, r: number, edge: Paint, width: number, start = 0, end = TAU) {
	c.beginPath();
	c.arc(x, y, r, start, end);
	c.strokeStyle = edge;
	c.lineWidth = width;
	c.stroke();
};
const path = function (c: Ctx, d: string, fill: Paint | undefined, edge?: Paint, width = 1) {
	const shape = new Path2D(d);
	if (fill) {
		c.fillStyle = fill;
		c.fill(shape);
	}
	if (edge) {
		c.strokeStyle = edge;
		c.lineWidth = width;
		c.stroke(shape);
	}
};
const bar = function (c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: Paint, edge?: Paint, width = 1) {
	c.beginPath();
	c.roundRect(x, y, w, h, r);
	c.fillStyle = fill;
	c.fill();
	if (edge) {
		c.strokeStyle = edge;
		c.lineWidth = width;
		c.stroke();
	}
};
const shine = function (c: Ctx, x: number, y: number, r: number, fill: Paint) {
	c.beginPath();
	c.moveTo(x, y - r);
	c.quadraticCurveTo(x + 0.12 * r, y - 0.13 * r, x + r * 0.8, y);
	c.quadraticCurveTo(x + 0.12 * r, y + 0.13 * r, x, y + r);
	c.quadraticCurveTo(x - 0.12 * r, y + 0.13 * r, x - r * 0.8, y);
	c.quadraticCurveTo(x - 0.12 * r, y - 0.13 * r, x, y - r);
	c.fillStyle = fill;
	c.fill();
};
const halo = function (c: Ctx, x: number, y: number, r: number, color: string) {
	disk(c, x, y, r, colors(c.createRadialGradient(x, y, 0, x, y, r), [color, color + '96', color + '2b', color + '00']));
};

const medallion = function (c: Ctx, rim: Paint, face: Paint) {
	disk(c, 0, 2.8, 23.5, '#0318298c');
	disk(c, 0, 1.3, 23.1, ink, ink, 2);
	disk(c, 0, 0, 23, rim, ink, 1.3);
	disk(c, 0, 0, 19.9, face, '#072035ac', 1.5);
	ring(c, 0, 0, 22.3, '#fffdddcc', 1.4, 3.55, 5.47);
	ring(c, 0, 0, 19.8, '#fffddd7a', 1.5, 0.8, 2.6);
};

const bell = function (c: Ctx) {
	halo(c, 0, 0, 40, '#ffb423');
	disk(c, 0, 3, 23.8, '#412514bd');
	disk(c, 0, 0, 22.6, vertical(c, -22, 22, '#fffcec', '#ffb71c', '#cc531b', '#ffac13'), '#692f24', 1.4);
	disk(c, 0, 0, 19.9, vertical(c, -20, 19, '#923921', '#d75510', '#903019'), '#ffe778', 1.6);
	for (let i = 0; i < 16; i++) {
		c.rotate(TAU / 16);
		path(c, 'M-2 -19 L0 -8 L2 -19 Z', '#ffab30a1');
	}
	c.rotate(0.18);
	disk(c, 0, 12.8, 4.2, '#fff3b2', '#923415', 1.8);
	disk(c, 0, -13, 4.7, '#ffb328', '#822916', 1.8);
	disk(c, 0, -13, 2.1, '#a74c10');
	path(
		c,
		'M-16 9 C-15 6 -11 7 -11 -1 Q-10 -12 0 -12 Q10 -12 11 -1 C11 6 15 6 16 9 Q6 12 -16 9Z',
		colors(c.createLinearGradient(-11, 0, 11, 0), ['#ffbe1f', '#ffffbe', '#ffe548', '#ffb100', '#f38805']),
		'#7a2414',
		2,
	);
	path(c, 'M-9 0 Q-8 -12 2 -10 M-13 7 Q-1 5 13 7', undefined, '#fffdd2', 2.5);
	path(c, 'M-16 9 Q0 6 16 9 Q17 12 14 12 L-13 12 Q-16 12 -16 9Z', '#ffcc20', '#ad4410', 1);
	ring(c, 0, 0, 22.4, ivory, 1.6, 2.8, 5.2);
	shine(c, -15, -13, 7, '#fffff5');
};
const letter = function (c: Ctx) {
	medallion(c, vertical(c, -22, 22, '#afffeb', '#429d9b', '#1e636c'), vertical(c, -21, 20, '#2a96a1', '#11546f'));
	bar(c, -15.8, -9, 31.6, 21.3, 3.5, '#09455a', ink, 1.4);
	bar(c, -16, -11, 32, 21.5, 3, vertical(c, -11, 10, '#ffffec', '#ffd28a'), '#693e31', 1.6);
	path(c, 'M-15 9 L-2 -2 H2 L15 9 Z', '#ffffde', '#d49a6d', 1.2);
	path(c, 'M-15 -10 L-2 2 Q0 4 2 2 L15 -10 Z', '#ffffe6', '#c88557', 1.5);
	disk(c, 0, 2, 4.1, '#ed4831', '#992d23', 1.5);
	ring(c, 0, 2, 2.7, '#ffae66', 1.1, 3, 5);
};
const firecracker = function (c: Ctx) {
	medallion(c, vertical(c, -22, 22, '#ffc06c', '#ef5631', '#922340'), vertical(c, -19, 20, '#ff6542', '#b21836'));
	path(c, 'M6 -8 Q6 -18 15 -15 T20 -20', undefined, '#542539', 5);
	path(c, 'M6 -8 Q6 -18 15 -15 T20 -20', undefined, '#ffe099', 2.8);
	disk(c, -2, 2, 13.2, vertical(c, -11, 15, '#73203d', '#480d34'), '#ffbb65', 1.4);
	path(c, 'M-1 -10 L1 -3 L8 -6 L5 1 L11 5 L3 6 L2 13 L-2 8 L-8 12 L-7 5 L-14 2 L-7 -1 L-9 -7 L-4 -4Z', '#ff782d');
	shine(c, -2, 2, 8.8, '#fff4aa');
	shine(c, 20, -20, 9, '#ffb700');
	shine(c, 20, -20, 6, '#fffdd9');
};
const triple = function (c: Ctx) {
	medallion(c, vertical(c, -21, 21, '#ffdbf0', '#ff86f7', '#8b44de'), vertical(c, -18, 20, '#ac5be9', '#5e2faf'));
	for (let i = 0; i < 3; i++) {
		path(c, 'M-4 -9 Q-3 -3 0 2 Q3 -3 4 -9Z', '#f0aaff');
		disk(c, 0, -11, 5.7, ivory, '#e78efe', 1.7);
		c.rotate(TAU / 3);
	}
	disk(c, 0, 0, 2.3, ivory);
};
const lightning = function (c: Ctx) {
	medallion(c, vertical(c, -22, 22, '#88ffff', '#34d8ff', '#1c77e9'), vertical(c, -20, 20, '#237eda', '#173999'));
	ring(c, 0, 0, 14.3, '#76eaff', 2.5, -0.35, 1.03);
	ring(c, 0, 0, 14.3, '#76eaff', 2.5, 2.8, 4.17);
	path(c, 'M4 -16 H11 L4 -4 H11 L-7 17 L-4 4 H-11 L0 -16Z', '#ffffe0', '#35daff', 1.3);
};
const bumper = function (c: Ctx) {
	medallion(c, vertical(c, -22, 22, '#d7ff90', '#41dd83', '#149277'), '#144e57');
	for (let i = 0; i < 12; i++) {
		bar(c, -2.5, -18.5, 5, 4, 1, '#62e898');
		c.rotate(TAU / 12);
	}
	disk(c, 0, 0, 13.1, vertical(c, -13, 13, '#45aa75', '#074349'), '#031f30', 1.5);
	path(c, 'M-7 -2 L0 -8 L7 -2 M-7 6 L0 0 L7 6', undefined, '#ceff9c', 3.5);
};

const pegs = { bell, peg: letter, bomb: firecracker, split: triple, bumper, relay: lightning };
const icons = new Map<Kind, HTMLCanvasElement>();
export const drawPeg = function (c: Ctx, kind: Kind, x: number, y: number, r: number) {
	let sprite = icons.get(kind);
	if (!sprite) {
		sprite = illustration(80, 80, function (g) {
			g.translate(40, 40);
			pegs[kind](g);
		});
		icons.set(kind, sprite);
	}
	const half = (r * 40) / 23;
	c.drawImage(sprite, x - half, y - half, half * 2, half * 2);
};

const mirrored = function (c: Ctx, draw: () => void) {
	draw();
	c.save();
	c.scale(-1, 1);
	draw();
	c.restore();
};
const wing = function (c: Ctx) {
	path(c, 'M19 -9 Q38 -20 73 -16 Q71 -7 60 -6 Q60 0 51 3 Q44 11 19 9Z', metal(c, 73), '#172836', 3);
	path(c, 'M23 -7 Q39 -16 68 -14 Q66 -10 58 -9 L29 -4 M29 -2 L56 -6 Q53 -1 44 0 L29 2 M25 6 L46 3 Q41 8 25 7', ivory);
};
const cannonBase = function (c: Ctx) {
	c.translate(104, 46);
	bar(c, -21, -52, 42, 50, 4, metal(c, 23), ink, 3);
	for (let i = -45; i < -25; i += 8) bar(c, -23, i, 46, 6, 3, metal(c, 21), '#6f4426', 1.5);
	mirrored(c, wing.bind(null, c));
	disk(c, 0, 3, 31, '#04142180');
	disk(c, 0, 0, 31, vertical(c, -31, 31, '#fff7af', '#db8c31', '#98512c'), ink, 2.5);
	disk(c, 0, 0, 25, '#204056', '#5e362b', 2);
	for (let i = 0; i < 10; i++) {
		c.rotate(TAU / 10);
		disk(c, 0, -28, 1.7, '#ffe886', '#723a23');
	}
};
const cannon = function (c: Ctx) {
	c.translate(36, 32);
	const brass = metal(c, 19);
	path(c, 'M-19 -4 L-14 39 H14 L19 -4Z', brass, ink, 3);
	bar(c, -12, 20, 24, 18, 6, '#157e81', ink, 2);
	bar(c, -10, 26, 5, 9, 2, '#85ede0');
	bar(c, -17, 32, 34, 5, 2, brass, '#714330', 1.5);
	bar(c, -20, 37, 40, 10, 3, brass, ink, 2.5);
	bar(c, -14, 43, 28, 4, 2, '#367381', ink, 1);
	disk(c, 0, 0, 23.3, vertical(c, -23, 23, '#fe7c53', '#da3627', '#832127'), ink, 2);
	disk(c, 0, 0, 17.5, brass, '#641615', 1.6);
	disk(c, 0, 0, 13.4, '#123451', '#673927', 2.5);
	ring(c, 0, 0, 21, '#ffb67a', 3.3, 3, 4.5);
	shine(c, 0, 0, 9, '#55aba9');
};
const sun = function (c: Ctx) {
	c.translate(48, 48);
	halo(c, 0, 0, 47, '#ffcc47');
	disk(
		c,
		0,
		0,
		BALL_RADIUS,
		colors(c.createRadialGradient(-4, -4, 1, 0, 0, BALL_RADIUS), ['#ffffff', '#ffffdd', '#ffe836', '#ff8e13']),
		ivory,
		2.6,
	);
	shine(c, -5, -6, 6, '#ffffff');
};
const catcher = function (c: Ctx, width: number) {
	// Keep the glowing landing strip aligned to the catcher's physics opening.
	const half = width / 2;
	c.translate(half + 62, 25);
	c.save();
	c.translate(half - 22, 7);
	c.scale(0.76, 0.8);
	wing(c);
	c.restore();
	c.save();
	c.translate(22 - half, 7);
	c.scale(-0.76, 0.8);
	wing(c);
	c.restore();
	bar(c, -half + 5, 3, width - 10, 21, 10, vertical(c, 3, 24, '#ffffff', '#ffedca', '#c6875b'), ink, 3);
	c.save();
	c.beginPath();
	c.roundRect(-half + 7, 6, width - 14, 17, 8);
	c.clip();
	for (let x = -half; x <= half; x += 30) {
		c.save();
		c.translate(x, 0);
		path(c, 'M0 4 H15 L7 24 H-8Z', vertical(c, 5, 23, '#ff805a', '#e83721', '#a71916'));
		c.restore();
	}
	c.restore();
	bar(c, 10 - half, 22, width - 20, 5, 2, metal(c, half), ink, 1.8);
	bar(c, -half, -3, width, 9, 4, vertical(c, -4, 6, '#afffff', '#1fd9bb', '#167f87'), ink, 2);
	bar(c, 2 - half, -2, width - 4, 2, 1, '#f1ffbd');
	mirrored(c, function () {
		disk(c, half - 1, 1, 7.5, vertical(c, -6, 8, '#fff68c', '#e8951b', '#83402b'), ink, 2);
		disk(c, half - 3, -2, 2.3, ivory);
	});
	disk(c, 0, 14, 13, vertical(c, 2, 25, '#fff79f', '#ffbe40', '#e2772a'), ink, 2);
	disk(c, 0, 14, 9.8, '#1b6661', '#8f441d', 1.5);
	bar(c, -6, 12, 12, 4, 1, ivory);
	bar(c, -2, 8, 4, 12, 1, ivory);
};

const dots = function (c: Ctx, points: Point[], t: number) {
	// Sample the trajectory by distance. Rapidly moving shots otherwise leave gaps.
	let d = (t * 44) % 15;
	let length = 0;
	let prev = points[0];
	if (!prev) return;
	for (const next of points) {
		const dx = next.x - prev.x;
		const dy = next.y - prev.y;
		// A straight shot can retrace the exact same line back to the launcher.
		// Keep one flowing sequence of dots on this shared segment.
		if (next.x === LAUNCH.x && dx === 0 && dy < 0) {
			prev = next;
			continue;
		}
		const segment = Math.hypot(dx, dy);
		while (d < segment) {
			const x = prev.x + (dx * d) / segment;
			const y = prev.y + (dy * d) / segment;
			const r = Math.max(2.25, 4.4 - (length + d) / 300);
			disk(c, x, y, r, '#ffffd7', '#0b425482', 2);
			d += 15;
		}
		d -= segment;
		length += segment;
		prev = next;
	}
	disk(c, prev.x, prev.y, BALL_RADIUS, '#fffec424', '#fffde5', 2);
	shine(c, prev.x, prev.y, 6, '#fffce3');
};

// The printed playmat is a duotone travel poster. Keep the skyline below the
// center so it is visible as the last letters are cleared without obscuring play.
const regions = [
	['#0a3342', '#1a7076', '#6dceb7', '#0b3441'],
	['#0a3149', '#0f708f', '#68dfcb', '#073454'],
	['#332a54', '#78516b', '#ffa575', '#351e42'],
	['#101e45', '#274b79', '#6adedb', '#112340'],
	['#251c49', '#493875', '#fa8c9a', '#1e1844'],
	['#142645', '#51537c', '#ffcd79', '#212047'],
] as const;

const scenic = function (c: Ctx, region: number, night: string, glow: string) {
	// Faded clouds at the horizon, cut-paper ridges and foreground landmarks.
	c.save();
	if (region === 3) {
		const green = vertical(c, 15, 320, '#67b2fa00', '#4af49338', '#39dfdd00');
		path(c, 'M0 0 H690 Q521 42 675 90 Q764 132 531 145 Q71 176 0 290Z', green);
		path(c, 'M0 0 H540 Q42 64 470 141 Q735 219 340 267 Q8 331 73 414 L0 415Z', green);
	}
	const sunlight = vertical(c, 242, 636, glow + '00', glow + '32');
	c.save();
	c.translate(360, 601);
	c.rotate(-1.1);
	for (let i = 0; i < 8; i++) {
		path(c, 'M0 0 L-32 -576 H39Z', sunlight);
		c.rotate(0.33);
	}
	c.restore();
	c.globalAlpha = 0.12;
	for (let i = 0; i < 16; i++) {
		c.save();
		c.translate(((i * 385.79) % 920) - 157, 313 + i * 21);
		const size = 0.42 + (i % 5) * 0.2;
		c.scale(size, size * 0.75);
		path(
			c,
			'M0 0 Q6 -9 25 -7 Q31 -27 56 -18 C61 -50 120 -63 133 -23 Q165 -33 177 -10 Q225 -12 228 0 Z',
			vertical(c, -46, 0, ivory, glow, glow + '50'),
		);
		bar(c, 31, 7, 44, 4, 2, glow);
		bar(c, 82, 7, 117, 4, 2, glow);
		c.restore();
	}
	c.globalAlpha = 0.24;
	path(c, 'M-5 431 L128 530 L247 451 L310 527 L345 499 L444 602 L600 412 L736 528 V800 H-5Z', night);
	path(c, 'M181 495 L247 451 L292 503 L251 483 L243 507 L232 481 Z M525 505 L600 412 L674 475 L603 447 L587 478 L577 467 Z', glow);
	c.globalAlpha = 0.36;
	path(c, 'M0 504 Q224 709 354 670 T726 493 V800 H0Z', night);
	c.globalAlpha = 0.54;
	c.translate(360, 0);
	mirrored(c, function () {
		path(c, 'M0 782 Q38 727 92 734 Q112 668 204 669 Q272 582 364 596 V800 H-4Z', night);
		switch (region) {
			case 1:
				path(
					c,
					'M240 668 Q252 560 210 513 Q262 557 254 658Z M210 517 Q166 509 147 538 Q150 496 207 510 Q129 473 130 516 Q110 445 208 504 Q179 431 135 450 Q180 397 215 502 Q255 433 320 458 Q270 458 227 504 Q313 467 316 530 Q278 495 231 515 Q275 520 280 568 Q244 520 210 517Z',
					night,
				);
				break;
			case 2:
				path(c, 'M201 680 L218 519 L247 519 L264 680 Z M198 524 L233 484 L268 524Z', night);
				c.save();
				c.translate(233, 515);
				c.rotate(0.56);
				for (let i = 0; i < 4; i++) {
					c.rotate(TAU / 4);
					path(c, 'M-2 2 V-100 H21 V-31 H3 V2 Z', night);
				}
				c.restore();
				break;
			case 4:
				for (let i = 0; i < 10; i++) {
					const x = 48 + i * 33;
					const top = 640 - i * 9 - ((i * 817) % 73);
					c.save();
					c.translate(x, top);
					path(c, 'M-6 0 L17 -45 L40 0 H34 V128 H0 V0Z', night);
					for (let y = 7; y < 91; y += 23) bar(c, 12, y, 8, 12, 3, glow);
					c.restore();
				}
				break;
			case 5:
				path(
					c,
					'M125 710 V560 Q125 532 154 532 H181 V579 H158 V708 Z M216 670 V474 H258 V665Z M275 650 V481 H307 V660Z M209 484 V453 H236 V427 H285 V445 H319 V489Z M225 417 L258 376 L288 409Z M278 359 L294 333 L317 351 L302 376Z',
					night,
				);
				break;
			default:
				for (let i = 0; i < 18; i++) {
					c.save();
					c.translate(84 + i * 17, 747 - i * 7.2);
					const scale = 0.18 + ((i * 1.841) % 1.1) + i * 0.02;
					c.scale(scale, scale);
					path(c, 'M0 -123 L21 -70 H11 L29 -41 H16 L36 -10 H4 V20 H-4 V-10 H-36 L-16 -41 H-29 L-11 -70 H-21 Z', night);
					c.restore();
				}
		}
	});
	c.restore();
};

// Paper flecks, cached with the rest of the print instead of sampled per frame.
const grain = function (c: Ctx) {
	const tile = illustration(64, 64, function (g) {
		const pixels = g.createImageData(128, 128);
		let seed = 329;
		for (let i = 0; i < pixels.data.length; i += 4) {
			seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
			const value = seed > 0 ? 255 : 0;
			pixels.data.fill(value, i, i + 3);
			pixels.data[i + 3] = Math.abs(seed >> 27);
		}
		g.putImageData(pixels, 0, 0);
	});
	const flecks = c.createPattern(tile, 'repeat');
	if (flecks) {
		c.fillStyle = flecks;
		c.fillRect(0, 0, 720, 800);
	}
};

const playmat = function (c: Ctx, region: number) {
	const [top, middle, glow, night] = regions[region] ?? regions[0];
	c.fillStyle = vertical(c, 0, 800, top, middle, middle, night);
	c.fillRect(0, 0, 720, 800);
	c.save();
	c.globalAlpha = 0.42;
	halo(c, 360, 639, 459, glow);
	c.restore();
	scenic(c, region, night, glow);
	const shade = c.createRadialGradient(360, 394, 114, 360, 394, 506);
	shade.addColorStop(0, '#0011261c');
	shade.addColorStop(0.75, '#00122654');
	shade.addColorStop(1, '#000e1ebf');
	c.fillStyle = shade;
	c.fillRect(0, 0, 720, 800);
	grain(c);

	// The same weathered brass frame and sight quadrant travel between regions.
	c.save();
	c.translate(360, 0);
	mirrored(c, function () {
		bar(c, 351, 0, 10, 800, 0, '#04172d');
		bar(c, 352, 0, 5, 800, 0, vertical(c, 0, 800, '#ab6f40', '#ffe38b', '#a56837', '#e6ac5d', '#865028'));
		bar(c, 346, 0, 1.5, 800, 0, '#fadd9256');
		for (let y = 97; y < 745; y += 140) {
			bar(c, 350, y, 11, 22, 2, '#644638', ink, 1.5);
			bar(c, 351, y + 1, 9, 19, 2, vertical(c, y, y + 20, '#ffe99e', '#ad6033', '#ffc46a'));
			disk(c, 355, y + 10, 2.4, '#723720');
		}
		path(c, 'M104 10 H281 Q284 45 332 54 V116 M113 16 H272 Q280 48 325 60 V101', undefined, '#ffcf7c74', 1.2);
		path(c, 'M310 10 H347 V44 Q316 39 310 10Z', '#ffcf7c51', '#ffe696b0', 1.4);
		shine(c, 331, 23, 10, '#ffecb9');
		shine(c, 254, 36, 6, '#ffcc77a6');
		shine(c, 239, 30, 3, '#ffcc77a6');
	});
	c.translate(0, LAUNCH.y);
	for (const r of [72, 86]) ring(c, 0, 0, r, '#fcd6833d', 1.6, -0.13, Math.PI + 0.13);
	c.rotate(Math.PI);
	for (let i = -18; i <= 18; i++) {
		c.save();
		c.rotate((i * Math.PI) / 36);
		bar(c, -1, -86, 2, i % 3 === 0 ? 13 : 6, 1, '#ffecb390');
		c.restore();
	}
	c.restore();
	// A thin dashed drain line is the physical edge of the collection zone.
	c.save();
	c.setLineDash([6, 11]);
	c.strokeStyle = '#fff0ae66';
	c.lineWidth = 2;
	c.beginPath();
	c.moveTo(12, 769);
	c.lineTo(708, 769);
	c.stroke();
	c.restore();
	for (let i = 1; i <= 133; i++) {
		const x = 19 + (Math.sin(i * 123.452) + 1) * 336;
		const y = 14 + ((i * 413.67) % 721);
		if (i % 9 === 0) shine(c, x, y, 4 + (i % 4), '#fff4c04b');
		else disk(c, x, y, ((i * 123.86) % 1.8) + 0.38, '#e4ffff4d');
	}
};

type Pulse = { source: FlightEvent; age: number; total: number };
type Trail = Point & { life: number; id: number };
const clamp = function (n: number) {
	return Math.max(0, Math.min(1, n));
};

const popText = function (c: Ctx, x: number, y: number, label: string, size: number, fill: string) {
	c.font = `900 ${size}px Nunito, sans-serif`;
	c.textAlign = 'center';
	c.textBaseline = 'middle';
	c.lineWidth = size * 0.23;
	c.strokeStyle = '#0b2539';
	c.fillStyle = fill;
	c.strokeText(label, x, y + 0.6);
	c.fillText(label, x, y);
};
const shock = function (c: Ctx, e: FlightEvent, t: number, color: string) {
	const radius = e.r * (1 - (1 - t) ** 4);
	c.save();
	c.translate(e.x, e.y);
	c.globalAlpha = 1 - t;
	halo(c, 0, 0, radius + 9, color);
	ring(c, 0, 0, radius, color, 13 - 11 * t);
	ring(c, 0, 0, radius, '#fffdf4', 4);
	ring(c, 0, 0, radius * t, ivory, 2);
	c.rotate(e.x + t * 0.4);
	for (let i = 0; i < 12; i++) {
		c.rotate(TAU / 12);
		const offset = radius * (1 + (i % 3) * 0.07);
		if (i % 3 === 1) shine(c, 0, offset, 17 * (1 - t), ivory);
		else bar(c, -1.9, offset + 1, 3.8, 15 * (1 - t), 1, ivory);
	}
	c.restore();
};
const spark = function (c: Ctx, e: FlightEvent, t: number, color: string) {
	c.save();
	c.globalAlpha = 1 - t;
	const hit = e.type === 'hit';
	const count = hit ? 10 : 6;
	const spread = (hit ? 61 : 38) * Math.sqrt(t);
	for (let i = 0; i < count; i++) {
		const a = e.y + (i * TAU) / count;
		const r = spread * (0.65 + Math.sin(a * 6) * 0.27);
		const x = e.x + Math.cos(a) * r;
		const y = e.y + Math.sin(a) * r + 35 * t * t;
		if (i % 3 === 0) shine(c, x, y, 14 - 11 * t, ivory);
		else disk(c, x, y, ((i % 2) + 3) * (1 - t), color);
	}
	if (t < 0.6) {
		c.globalAlpha = 1 - t / 0.6;
		disk(c, e.x, e.y, e.r * (1 + t), color + '66', ivory, 3);
		shine(c, e.x, e.y, e.r * 1.4, '#fff9eb');
	}
	c.restore();
};

const discharge = function (c: Ctx, from: Point, to: Point, age: number) {
	const dx = to.x - from.x;
	const dy = to.y - from.y;
	const count = Math.ceil(Math.hypot(dx, dy) / 25);
	c.save();
	c.globalAlpha = 1 - age * 4;
	c.beginPath();
	c.moveTo(from.x, from.y);
	for (let i = 1; i < count; i++) {
		const bend = i * 15 + Math.floor(age * 24) * 2;
		c.lineTo(from.x + (dx * i) / count + Math.cos(bend) * 12, from.y + (dy * i) / count + Math.sin(bend) * 12);
	}
	c.lineTo(to.x, to.y);
	c.lineWidth = 7;
	c.strokeStyle = '#3adfff';
	c.stroke();
	c.lineWidth = 3;
	c.strokeStyle = '#f6feff';
	c.stroke();
	c.restore();
};

const victory = function (c: Ctx, t: number) {
	c.save();
	c.globalAlpha = clamp((1 - t) * 2);
	const streamers = [ivory, '#ffd346', '#ff7059', '#81ffec'];
	for (let i = 0; i < 95; i++) {
		const dx = ((i * 673.426) % 644) * t;
		const dy = (((i * 966.684) % 908) + 518) * t - 810 * t * t;
		c.save();
		c.translate(i % 2 ? 720 - dx : dx, 760 - dy);
		c.rotate(i + t * 12);
		bar(c, -4, -8, Math.max(2, 8 * Math.abs(Math.cos(i + t * 16))), 15, 1.5, streamers[i % 4] ?? ivory);
		c.restore();
	}
	c.restore();
};
const pulse = function (c: Ctx, fx: Pulse) {
	const e = fx.source;
	switch (e.type) {
		case 'launch':
		case 'bounce':
		case 'hit':
		case 'catch':
			if (fx.age < 0.53) spark(c, e, fx.age / 0.53, e.kind ? jewel[e.kind] : '#ffe473');
			break;
		case 'split':
		case 'relay':
		case 'bomb':
		case 'ring':
			if (fx.age < 0.43) shock(c, e, fx.age / 0.43, e.type === 'ring' ? '#ffcc24' : jewel[e.type]);
			break;
		case 'won':
			victory(c, fx.age / 1.4);
	}
};

const score = function (c: Ctx, fx: Pulse) {
	const e = fx.source;
	if (e.type !== 'catch' && !(e.type === 'hit' && fx.total)) return;
	const refund = e.type === 'catch';
	const t = fx.age / (refund ? 1.1 : 0.69);
	if (t >= 1) return;
	const reward = e.kind === 'bell' || refund || fx.total >= 500;
	const y = e.y - (refund ? 43 : 7) - Math.sqrt(t) * 44;
	const x = Math.max(52, Math.min(668, e.x));
	c.save();
	c.globalAlpha = clamp((1 - t) * 3.4);
	const size = (refund ? 30 : reward ? 26 : 20) * (1 + Math.sin(clamp(t * 4) * Math.PI) * 0.17);
	popText(c, x, y, refund && !e.points ? '+1 SHOT' : '+' + fx.total.toLocaleString('en-US'), size, refund ? '#90ffe7' : reward ? '#ffe457' : ivory);
	c.restore();
};

export class BoardArt {
	private readonly base = illustration(208, 92, cannonBase);
	private readonly tube = illustration(72, 90, cannon);
	private readonly orb = illustration(96, 96, sun);
	private backdrop?: HTMLCanvasElement;
	private region = -1;
	private basket?: HTMLCanvasElement;
	private width = 0;
	private time = 0;
	private recoil = 0;
	private combo = 0;
	private effects: Pulse[] = [];
	private trails: Trail[] = [];
	private sights: { flight: Flight; angle: number; points: Point[] } | undefined;

	event(source: FlightEvent) {
		if (source.type === 'launch') {
			this.recoil = 1;
			this.sights = undefined;
		}
		const fx = { source, age: 0, total: source.points };
		if (source.type === 'hit') {
			this.combo = 1;
			// Combine awards where a single burst would print overlapping labels.
			const near = this.effects.find(
				(other) =>
					other.source.type === 'hit' &&
					other.total &&
					other.age < 0.08 &&
					Math.abs(source.x - other.source.x) < 85 &&
					Math.abs(source.y - other.source.y) < 34,
			);
			if (near) {
				near.total += fx.total;
				fx.total = 0;
			}
		}
		this.effects.push(fx);
	}

	private update(f: Flight, dt: number) {
		this.time += dt;
		this.recoil = Math.max(0, this.recoil - dt * 4);
		this.combo = Math.max(0, this.combo - dt * 3.5);
		for (const fx of this.effects) fx.age += dt;
		this.effects = this.effects.filter((fx) => fx.age < (fx.source.type === 'won' ? 1.4 : 1.1));
		if (dt <= 0) return;
		for (const p of this.trails) p.life -= dt * 5;
		this.trails = this.trails.filter((p) => p.life > 0);
		for (const b of f.balls) this.trails.push({ x: b.x, y: b.y, life: 1, id: b.id });
	}

	private scenery(c: Ctx, f: Flight) {
		if (!this.backdrop || this.region !== f.board.region) {
			this.region = f.board.region;
			this.backdrop = illustration(720, 800, (g) => playmat(g, this.region));
		}
		c.drawImage(this.backdrop, 0, 0, 720, 800);
		for (let i = 1; i <= 25; i++) {
			const t = (this.time * 0.14 + i * 0.74) % 1;
			const x = ((i * 172.88) % 656) + 30 + Math.sin(this.time + i) * 15;
			const y = ((i * 769.34) % 590) + 167 - 97 * t;
			shine(c, x, y, 6 * Math.sin(t * Math.PI), '#ffef9b8f');
		}
		if (!this.basket || this.width !== f.catcher.width) {
			this.width = f.catcher.width;
			this.basket = illustration(this.width + 124, 60, (g) => catcher(g, this.width));
		}
		c.save();
		c.translate(f.catcher.x, f.catcher.y);
		if (f.phase === 'flying' && f.refunded) c.globalAlpha = 0.42;
		c.drawImage(this.basket, -this.width / 2 - 62, -25, this.width + 124, 60);
		const glow = (this.time * 0.71) % 1;
		shine(c, this.width * (glow - 0.5), -2, 10 * Math.sin(glow * Math.PI), '#fffdea');
		c.restore();
	}

	private launcher(c: Ctx, f: Flight, angle: number) {
		c.save();
		c.translate(LAUNCH.x, LAUNCH.y);
		c.drawImage(this.base, -104, -46, 208, 92);
		c.rotate(-angle);
		if (f.phase === 'aim') {
			halo(c, 0, 45, 21, '#fff0a4');
		}
		c.drawImage(this.tube, -36, -32 - Math.sin(this.recoil * Math.PI) * 6, 72, 90);
		if (f.phase === 'aim') c.drawImage(this.orb, -48, -48, 96, 96);
		c.restore();
	}

	private pieces(c: Ctx, f: Flight) {
		for (const p of f.pegs) {
			const glint = (0.5 + 0.5 * Math.sin(this.time * 3.6 + p.id)) ** 6;
			if (p.kind === 'bumper' && f.spent.has(p.id)) {
				c.save();
				c.globalAlpha = 0.24;
				drawPeg(c, p.kind, p.x, p.y, p.r);
				c.restore();
				continue;
			}
			if (inRing(f, p)) {
				if (p.kind === 'bell') {
					halo(c, p.x, p.y, p.r + 25, '#fff69b');
					ring(c, p.x, p.y, p.r + 11, '#ffdf48', 4);
				}
				ring(c, p.x, p.y, p.r + 4, '#ffeb72', 4.5);
				ring(c, p.x, p.y, p.r + 4, '#fffdef', 2.5);
			}
			if (p.kind === 'peg' || p.kind === 'bell') {
				c.save();
				c.translate(p.x, p.y);
				c.rotate(p.kind === 'peg' ? Math.sin(p.id * 73) * 0.2 : Math.sin(this.time * 2.9 + p.id) * 0.095);
				drawPeg(c, p.kind, 0, 0, p.r);
				c.restore();
				if (p.kind === 'bell') shine(c, p.x + 16, p.y + 13, 12 * glint, '#fffee6');
			} else {
				drawPeg(c, p.kind, p.x, p.y, p.r);
				if (p.kind === 'bomb') shine(c, p.x + 17, p.y - 18, 10 * glint, '#fffcd1');
			}
		}
	}

	private flight(c: Ctx, f: Flight) {
		for (const b of f.balls) {
			if (!f.canRing) continue;
			const a = this.time * 0.92;
			disk(c, b.x, b.y, f.radius, '#fefb7e13', '#fff493b0', 2);
			for (let i = 0; i < 4; i++) {
				const t = a + (i * Math.PI) / 2;
				ring(c, b.x, b.y, f.radius, '#fffbd2', 3.4, t, t + 0.24);
			}
		}
		let lastRelay: Point | undefined;
		for (const fx of this.effects) {
			if (fx.source.type === 'relay' && fx.age < 0.25) {
				if (lastRelay) discharge(c, lastRelay, fx.source, fx.age);
				lastRelay = fx.source;
			}
			pulse(c, fx);
		}
		for (const fx of this.effects) score(c, fx);
		const last = new Map<number, Trail>();
		c.strokeStyle = f.canRing ? '#ffdb47' : '#96fff9';
		for (const p of this.trails) {
			const previous = last.get(p.id);
			last.set(p.id, p);
			if (!previous) continue;
			c.globalAlpha = p.life * 0.67;
			c.lineWidth = p.life * BALL_RADIUS * 1.55;
			c.beginPath();
			c.moveTo(previous.x, previous.y);
			c.lineTo(p.x, p.y);
			c.stroke();
		}
		c.globalAlpha = 1;
		for (const b of f.balls) c.drawImage(this.orb, b.x - 48, b.y - 48, 96, 96);
		if (f.combo >= 3 && f.phase === 'flying' && !f.balls.some((b) => b.y < 108 && b.x > 434)) {
			popText(c, 554, 71, f.combo + ' CHAIN', 25 + this.combo * 6, '#fff1a7');
		}
	}

	draw(c: Ctx, f: Flight, angle: number, dt: number) {
		this.update(f, dt);
		c.save();
		c.beginPath();
		c.rect(0, 0, 720, 800);
		c.clip();
		c.lineCap = 'round';
		c.lineJoin = 'round';
		this.scenery(c, f);
		this.pieces(c, f);
		if (f.phase === 'aim') {
			if (this.sights?.flight !== f || this.sights.angle !== angle) {
				this.sights = { flight: f, angle, points: guide(f, angle) };
			}
			dots(c, this.sights.points, this.time);
			c.save();
			c.translate(LAUNCH.x, LAUNCH.y);
			c.rotate(-angle);
			path(c, 'M-5 72 L0 82 L5 72Z', '#ffdf75', '#71452b', 1.6);
			c.restore();
		}
		this.launcher(c, f, angle);
		this.flight(c, f);
		c.restore();
	}
}
