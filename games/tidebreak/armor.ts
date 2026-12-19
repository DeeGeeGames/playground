// Plate and trim each have a rim light, base, half-tone and shadow.
type Finish = readonly [string, string, string, string];
type Paint = { plate: Finish; trim: Finish; lamp: string; accent: string };
const ivory: Finish = ['#fffdeb', '#dce6ed', '#91abc0', '#505d83'];
const cobalt: Finish = ['#58dbff', '#1889df', '#1350a4', '#162d64'];
const gold: Finish = ['#fffaaf', '#ffbf30', '#df741c', '#903a24'];
const graphite: Finish = ['#9095ac', '#4c5873', '#28324b', '#151932'];
const orange: Finish = ['#ffe2a0', '#ff5028', '#c42315', '#731831'];
const crimson: Finish = ['#ffb187', '#f7433b', '#a7223d', '#5d1b39'];
const teal: Finish = ['#c8fff5', '#22dace', '#0e8198', '#1b425f'];
const iris: Finish = ['#e0ccff', '#aa79fc', '#6840c2', '#33227e'];
const white = '#fffef8';
const ink = '#090e24';
const steel = '#303e57';
const hinge = '#596b86';
const chrome = '#9db4c8';

const paints: readonly Paint[] = [
	{ plate: ivory, trim: cobalt, lamp: '#20fbff', accent: '#ff581d' },
	{ plate: gold, trim: graphite, lamp: '#53ffed', accent: '#ff5321' },
	{ plate: teal, trim: ivory, lamp: '#ff434c', accent: '#ff5443' },
	{ plate: crimson, trim: graphite, lamp: '#ffda51', accent: '#ff6b1c' },
	{ plate: iris, trim: graphite, lamp: '#fe4da8', accent: '#5af6ff' },
	{ plate: graphite, trim: gold, lamp: '#ff4351', accent: '#ff354c' },
];
const alternate: Paint = { plate: crimson, trim: ivory, lamp: '#84ff92', accent: '#f5f049' };
const echo: Paint = { plate: cobalt, trim: teal, lamp: '#fef554', accent: '#ffd34e' };

// Each piece is painted at its native pixel scale, centered on its pivot.
const panel = function (size: number) {
	const image = document.createElement('canvas');
	image.width = image.height = size;
	const ctx = image.getContext('2d');
	if (!ctx) throw new Error('Could not create armor sprite');
	ctx.translate(size / 2, size / 2);
	const box = function (color: string, x: number, y: number, w: number, h: number) {
		ctx.fillStyle = color;
		ctx.fillRect(x, y, w, h);
	};
	// Rasterize facets once on a whole-pixel grid so neighboring plates share edges.
	const face = function (color: string, ...points: number[]) {
		const edges: number[] = [];
		const rows = points.filter((_, i) => i % 2);
		const bottom = Math.max(...rows);
		for (let row = Math.min(...rows); row < bottom; row++) {
			edges.length = 0;
			const y = row + 0.5;
			for (let i = 0; i < points.length; i += 2) {
				const next = (i + 2) % points.length;
				const ax = points[i] ?? 0;
				const ay = points[i + 1] ?? 0;
				const bx = points[next] ?? 0;
				const by = points[next + 1] ?? 0;
				if ((y < ay) !== (y < by)) edges.push(Math.round(ax + (bx - ax) * (y - ay) / (by - ay)));
			}
			edges.sort((a, b) => a - b);
			for (let i = 1; i < edges.length; i += 2) {
				const x = edges[i - 1] ?? 0;
				box(color, x, row, (edges[i] ?? x) - x, 1);
			}
		}
	};
	const bolt = function (x: number, y: number) {
		box(ink, x - 2, y - 2, 4, 4);
		box(chrome, x - 1, y - 1, 2, 1);
		box(hinge, x - 1, y, 2, 1);
	};
	return { image, box, face, bolt };
};

const helmet = function (id: number, { plate: p, trim: t, lamp, accent }: Paint) {
	const { image, face, box, bolt } = panel(88);
	// Rear crest, fins and exhausts.
	if (id === 2) {
		face(ink, -7, 1, -34, -16, -19, -16, -7, -13, -19, -25, 2, -18, 8, -11);
		face(p[1], -2, -10, -15, -22, 1, -16, 5, -10);
		face(t[1], -8, -2, -29, -14, -20, -14, -7, -11);
		face(p[0], -11, -20, 1, -16, 4, -13);
	}
	if (id === 4) {
		face(ink, -13, -5, -19, -21, -9, -15, -5, -31, 5, -21, 4, -11);
		face(p[1], -13, -9, -15, -17, -8, -12, -5, -27, 2, -20, 2, -13);
		face(p[0], -5, -27, -2, -24, -6, -14);
	}
	if (id === 1 || id === 3) {
		box(ink, -13, -22, 4, 21);
		box(chrome, -12, -20, 1, 13);
		box(accent, -13, -22, 4, 4);
		box(ink, -18, -13, 3, 16);
		box(hinge, -17, -12, 1, 14);
	}
	if (id === 5) {
		face(ink, -13, -3, -24, -28, -11, -17, -10, -31, 1, -20, 3, -34, 13, -11, 12, 0);
		face(gold[1], -12, -6, -20, -22, -8, -12, -8, -25, 2, -14, 4, -28, 11, -10);
		face(gold[0], -8, -25, -1, -18, -5, -18, -6, -12);
	}
	face(ink, -16, -1, -12, -12, -4, -16, 9, -15, 16, -8, 17, 2, 14, 6, 13, 13, 8, 17, -6, 15, -14, 8);
	face(p[3], -14, -2, -10, -11, -4, -14, 9, -13, 14, -8, 15, -4, -4, 2, -5, 13, -12, 7);
	face(p[1], -13, -4, -10, -10, -3, -14, 8, -13, 14, -8, 15, -4, 6, -2, 0, -4, -6, -6);
	face(p[0], -11, -8, -4, -14, 8, -13, 10, -11, -4, -11);
	face(p[2], -5, -6, 2, -10, 9, -9, 14, -4, 5, -2);
	face(ink, -6, -5, 7, -2, 16, -5, 15, 2, 11, 8, 2, 5);
	face(lamp, -2, -2, 7, 0, 15, -3, 14, 1, 8, 4, 2, 2);
	box(white, 5, 1, 6, 1);
	if (id === 1) {
		face(ink, -11, -6, -7, -14, 11, -14, 16, -9, 22, -7, 22, -4, 6, -2);
		face(p[1], -10, -7, -6, -12, 10, -12, 15, -7, 21, -6, 6, -4);
		box(p[0], -5, -12, 15, 2);
		box(ink, 4, -10, 7, 5);
		box(white, 6, -9, 4, 3);
	} else if (id === 4) {
		face(ink, -19, -7, -14, -14, -3, -19, 8, -17, 22, -7, 21, -4, 5, -2);
		face(p[1], -16, -8, -13, -13, -3, -17, 6, -16, 19, -7, 5, -4);
		face(p[3], -12, -9, -2, -16, 6, -15, 11, -10, 4, -6);
		face(lamp, 2, -14, 9, -9, 7, -6);
		face(p[0], -14, -12, -3, -17, 6, -16, 12, -12, -4, -14);
	} else if (id === 0 || id === 5) {
		face(ink, 5, -3, -13, -24, 5, -14, 10, -9, 23, -22, 17, -8, 10, 0);
		face(gold[2], 5, -4, -9, -20, 4, -12, 9, -7, 20, -18, 15, -8, 10, -2);
		face(gold[1], 7, -5, -9, -20, 4, -12, 9, -7, 20, -18, 10, -4);
		face(gold[0], -9, -20, 3, -13, 7, -8, 0, -13);
		face(ink, 4, -9, 8, -12, 12, -10, 11, -4, 8, -2, 5, -4);
		box(accent, 6, -9, 4, 5);
		box(white, 7, -9, 2, 2);
	} else {
		face(t[1], -6, -6, 0, -12, 8, -11, 18, -5, 8, -3, 0, -5);
		face(t[0], -2, -9, 0, -12, 8, -11, 13, -8);
	}
	face(p[2], -5, 1, 1, 4, 8, 6, 13, 3, 11, 11, 7, 14, 0, 12, -5, 8);
	face(p[0], -4, 1, 3, 5, 6, 9, 1, 8);
	face(t[2], 3, 8, 8, 6, 13, 5, 11, 12, 8, 15, 5, 13);
	face(id === 0 ? accent : t[0], 7, 8, 11, 6, 10, 12, 8, 14, 6, 12);
	if (id === 3 || id === 1) {
		box(ink, 1, 6, 11, 6);
		for (let x = 2; x < 12; x += 3) box(lamp, x, 7, 1, 4);
	}
	if (id === 2 || id === 4) {
		face(ink, -8, 1, 9, 5, 16, 1, 15, 9, 9, 16, -7, 13);
		face(t[2], -5, 4, 8, 7, 14, 4, 13, 8, 8, 14, -4, 12);
		if (id === 2) {
			face(white, -4, 4, 8, 6, 14, 4, 12, 10, 10, 7, 7, 12, 5, 7, 2, 11);
		} else {
			face(p[1], -3, 4, 8, 6, 6, 8, -4, 6);
		}
	}
	face(ink, -17, -4, -12, -8, -5, -6, -3, 6, -10, 10, -17, 5);
	face(t[2], -15, -3, -12, -6, -7, -5, -5, 5, -10, 8, -15, 4);
	box(t[0], -13, -5, 5, 2);
	bolt(-10, 1);
	return image;
};

const shoulder = function (id: number, { plate: p, trim: t, lamp, accent }: Paint) {
	const { image, face, box, bolt } = panel(128);
	if (id === 4) {
		// Overlapping plates on Wraith's blade arm.
		for (let i = 2; i >= 0; i--) {
			const x = i * -4;
			const y = i * 12 - 22;
			face(ink, x - 35, y + 17, x - 14, y, x + 9, y, x + 20, y + 9, x + 7, y + 24, x - 10, y + 21);
			face(p[2], x - 29, y + 15, x - 14, y + 2, x + 8, y + 2, x + 17, y + 10, x + 6, y + 21, x - 10, y + 19);
			face(p[1], x - 29, y + 15, x - 14, y + 2, x + 8, y + 2, x + 14, y + 8, x - 9, y + 12);
			face(p[0], x - 29, y + 15, x - 14, y + 2, x + 8, y + 2, x - 12, y + 5);
			face(lamp, x - 24, y + 14, x - 12, y + 9, x - 6, y + 9);
			bolt(x + 2, y + 14);
		}
	} else if (id === 2) {
		face(ink, 18, 9, -8, 18, -32, 20, -24, 10, -50, 5, -35, -1, -55, -23, -12, -19, 8, -14, 21, -5);
		face(p[3], 16, 8, -9, 16, -27, 17, -19, 8, -43, 4, -21, -5, 10, -10, 18, -4);
		face(p[1], -49, -20, -13, -17, 5, -12, 14, -7, -21, 2);
		face(p[0], -49, -20, -13, -17, 5, -12, -22, -14);
		face(p[2], -49, -20, -22, -11, -5, -5, -21, 2);
		face(t[1], -43, 4, -27, -1, -16, 7, -25, 7);
		face(t[1], -11, -2, 11, -8, 18, -4, -1, 5, -19, 9);
		face(lamp, -9, 5, 12, -3, 8, 1);
	} else {
		if (id === 5) {
			face(ink, -25, 0, -44, -36, -23, -25, -24, -46, -5, -29, -2, -38, 10, -15, 4, 2);
			face(gold[1], -21, -8, -39, -31, -21, -21, -21, -41, -4, -25, -1, -32, 7, -16);
			face(gold[0], -21, -41, -4, -25, 1, -18, -17, -30);
		}
		const y = id === 1 || id === 3 ? -26 : -21;
		face(ink, -30, 8, -30, y + 11, -17, y, 7, y, 21, y + 12, 23, 5, 12, 15, -18, 18, -29, 14);
		face(p[3], -28, 7, -28, y + 12, -16, y + 2, 6, y + 2, 19, y + 13, 21, 4, 11, 13, -17, 16, -27, 13);
		face(p[2], -28, 6, -28, y + 12, -16, y + 2, 5, y + 2, 12, y + 10, 15, 6, -14, 12);
		face(p[1], -24, 1, -22, y + 10, -14, y + 3, 6, y + 3, 12, y + 10, 12, 4, -14, 7);
		face(p[0], -27, y + 12, -16, y + 2, 6, y + 2, 11, y + 8, -13, y + 6);
		face(p[0], -23, 0, -22, y + 10, -18, y + 9);
		face(t[2], -27, 8, -13, 11, 14, 7, 18, 5, 10, 12, -16, 15, -27, 12);
		face(t[0], -13, 11, 14, 7, 11, 9, -14, 13);
		face(p[3], 4, y + 8, 8, y + 8, 12, y + 13, 12, y + 16);
		if (id === 0) {
			// Painted wave insignia.
			face(t[1], -17, 0, -10, -9, -2, -9, -7, -3, 5, -5, -2, 2, -10, 3, -7, 0);
			box(accent, -3, -10, 6, 3);
			box(accent, -27, -6, 4, 8);
			box(p[3], -23, 3, 3, 2);
			box(p[3], -20, 2, 2, 1);
			box(p[0], -21, 5, 3, 1);
		} else if (id === 1) {
			box(ink, -24, -11, 35, 10);
			for (let x = -23; x <= 1; x += 8) face(p[1], x, -1, x + 5, -11, x + 9, -11, x + 4, -1);
			box(p[0], -13, -16, 14, 2);
		} else if (id === 3) {
			box(ink, -20, -13, 29, 15);
			for (let x = -18; x < 7; x += 5) {
				box(accent, x, -11, 3, 11);
				box(lamp, x, -5, 2, 5);
			}
		} else {
			face(gold[1], -23, -11, -12, -6, -8, -14, -2, -7, 8, -13, 2, 0, -14, 3);
			face(gold[0], -21, -9, -8, -2, -14, 2);
			box(accent, -8, -6, 4, 5);
		}
		bolt(-17, 6);
		bolt(9, 3);
	}
	return image;
};

const reactor = function (id: number, { plate: p, trim: t, lamp, accent }: Paint) {
	const { image, face, box, bolt } = panel(140);
	if (id === 1 || id === 3) {
		// Salvage derrick or blast pipes.
		const top = id === 1 ? -47 : -50;
		for (const x of [-37, -26]) {
			box(ink, x, top, 12, 50);
			box(steel, x + 2, top + 2, 8, 46);
			box(chrome, x + 3, top + 2, 3, 42);
			box(t[2], x + 2, top + 4, 8, 6);
			for (let y = top + 6; y < top + 16; y += 4) box(ink, x + 2, y, 8, 2);
			box(id === 3 ? lamp : p[0], x + 2, top + 2, 8, 2);
		}
		if (id === 1) {
			box(ink, -47, top - 1, 35, 10);
			box(p[1], -45, top + 1, 31, 5);
			box(p[0], -45, top + 1, 29, 1);
			box(ink, -44, top + 8, 3, 18);
			box(ink, -47, top + 21, 10, 8);
			box(t[0], -45, top + 23, 5, 3);
		}
	} else if (id === 2 || id === 5) {
		face(ink, -13, 13, -46, -48, -15, -32, -9, -22, -13, -48, 8, -28, 12, -2);
		face(t[2], -13, 8, -41, -43, -19, -30, -7, -12, -10, -42, 6, -26, 9, -5);
		face(t[0], -41, -43, -19, -30, -11, -18, -22, -27);
		face(p[1], -41, -43, -22, -27, -10, -5);
	}
	face(ink, -31, -22, 16, -24, 34, -9, 32, 12, 20, 23, 16, 37, -22, 37, -29, 17, -38, 5);
	face(steel, -19, -17, 15, -20, 26, -1, 19, 21, 11, 35, -19, 35, -25, 14);
	face(t[3], -24, 5, 24, 8, 20, 17, 5, 24, -18, 18);
	for (let y = 19; y <= 33; y += 6) {
		face(ink, -16, y - 3, 7, y + 1, 18, y - 4, 16, y, 7, y + 5, -16, y + 1);
		face(hinge, -13, y - 3, 7, y + 1, 16, y - 3, 15, y - 1, 7, y + 3, -13, y);
	}
	face(t[2], -26, -14, -11, -21, 19, -21, 32, -8, 30, 10, 13, 18, -21, 8);
	face(t[1], -18, -17, -11, -21, 18, -21, 31, -8, 14, 3, -18, -5);
	face(t[0], -16, -16, 15, -17, 26, -15, 30, -9, 14, -9);
	face(p[1], -20, -7, 9, -4, 14, 6, -10, 3);
	face(p[0], -20, -7, 8, -5, 12, 0);
	face(p[2], 18, -4, 31, -11, 31, -6, 17, 5);
	face(ink, -10, 4, 14, 10, 30, 1, 27, 9, 14, 16, -9, 9);
	for (let i = 0; i < 4; i++) box(id === 3 ? lamp : accent, -5 + i * 4, 7 + i, 3, 3);
	face(ink, 6, -9, 16, -10, 23, -6, 22, 3, 14, 11, 7, 3);
	face(accent, 8, -6, 16, -8, 21, -5, 20, 1, 14, 8, 9, 2);
	face(lamp, 11, -4, 18, -5, 18, 0, 14, 4, 11, 0);
	box(white, 12, -4, 5, 2);
	bolt(25, -7);
	return image;
};

const belt = function ({ plate: p, trim: t, accent }: Paint) {
	const { image, face, box, bolt } = panel(68);
	face(ink, -23, -12, 20, -10, 28, 6, 19, 16, -2, 14, -26, 11);
	face(t[2], -21, -10, 19, -8, 25, 5, 17, 13, -23, 8);
	face(p[2], -21, -8, -6, -7, -3, 11, -24, 8);
	face(p[0], -21, -8, -6, -7, -5, -4, -20, -5);
	face(p[1], 1, -7, 15, -7, 19, 9, 10, 14, 1, 7);
	box(ink, 4, -5, 11, 7);
	box(accent, 6, -3, 7, 3);
	bolt(-16, 2);
	return image;
};

// Long bones and piston sleeves run along local +X, ending at x=36.
const piston = function ({ trim: t, lamp }: Paint) {
	const { image, face, box, bolt } = panel(100);
	face(ink, -8, -8, 1, -12, 15, -10, 36, -10, 45, -4, 45, 5, 39, 11, 20, 10, 14, 13, -7, 10);
	box(steel, -5, -7, 44, 15);
	box(chrome, 8, -6, 28, 3);
	box(white, 10, -6, 18, 1);
	box(hinge, 8, 4, 29, 2);
	for (let x = 11; x <= 29; x += 8) box(ink, x, -8, 3, 16);
	face(t[2], -6, -6, 4, -10, 17, -8, 21, 7, 15, 10, -5, 8);
	box(t[0], 1, -8, 11, 2);
	box(t[1], -4, -5, 18, 8);
	box(ink, 29, -6, 13, 12);
	box(hinge, 31, -4, 9, 8);
	box(lamp, 32, -3, 6, 2);
	bolt(4, -1);
	bolt(36, 1);
	return image;
};

const sleeve = function (id: number, { plate: p, trim: t, lamp, accent }: Paint, leg: boolean) {
	const { image, face, box, bolt } = panel(114);
	const a = leg || id === 0 && p === ivory ? p : t;
	const b = leg || id === 0 && p === ivory ? t : p;
	const w = id === 1 || id === 3 ? 19 : 16;
	face(ink, -8, -8, 6, -14, 19, -w, 37, -w, 43, -9, 41, 12, 32, w, 9, 13, -6, 9);
	face(a[3], -6, -5, 8, -12, 20, 2 - w, 35, 2 - w, 41, -8, 39, 11, 32, w - 2, 12, 11, -5, 7);
	face(a[2], 1, -6, 9, -12, 20, 2 - w, 35, 2 - w, 37, 6, 28, 9, 11, 6);
	face(a[1], 4, -7, 18, 4 - w, 34, 4 - w, 35, 0, 20, 4, 7, 2);
	face(a[0], 7, -10, 20, 2 - w, 35, 2 - w, 32, 5 - w, 20, 5 - w);
	face(a[0], 8, -9, 18, 5 - w, 16, -8, 10, -6);
	face(b[2], 27, 2 - w, 34, 2 - w, 39, -9, 38, 10, 32, w - 2, 29, 9);
	face(b[0], 27, 2 - w, 34, 2 - w, 37, -8, 29, -5);
	face(b[1], 29, -6, 37, -8, 37, 1, 29, 5);
	box(ink, 14, -7, 11, 5);
	box(lamp, 16, -6, 7, 2);
	box(accent, 10, 6, 9, 2);
	for (let x = 20; x < 28; x += 3) {
		box(a[3], x, 2, 1, 5);
		box(a[1], x + 1, 3, 1, 4);
	}
	bolt(7, -1);
	if (leg) {
		face(ink, -13, -10, -5, -16, 7, -15, 14, -8, 8, 7, -4, 10, -12, 5);
		face(b[2], -11, -9, -4, -14, 6, -13, 12, -7, 6, 5, -4, 8, -10, 4);
		face(b[1], -11, -9, -4, -14, 6, -13, 10, -7, 0, -4, -10, 1);
		box(b[0], -5, -13, 9, 2);
		bolt(-3, 1);
		box(b[3], 0, -10, 5, 1);
		box(b[3], 1, -8, 5, 1);
		box(b[3], 2, -6, 5, 1);
	} else if (id === 2) {
		face(ink, -4, 8, -26, -29, 6, -18, 14, -8, 8, 2);
		face(p[1], -3, 6, -21, -25, 5, -16, 11, -9, 6, 1);
		face(p[0], -21, -25, 5, -16, 10, -10);
		face(p[2], -21, -25, 4, -4, -2, 4);
	}
	if (id === 5 && leg) {
		face(ink, 8, -12, 0, -28, 14, -21, 22, -23, 23, -13, 15, -3);
		face(t[1], 9, -12, 4, -24, 14, -18, 20, -20, 21, -14, 15, -7);
		face(t[0], 4, -24, 14, -18, 15, -9);
	}
	return image;
};

const boot = function ({ plate: p, trim: t, accent }: Paint) {
	const { image, face, box, bolt } = panel(68);
	face(ink, -17, -16, -10, -23, 6, -23, 13, -15, 24, -11, 30, -5, 30, 1, -18, 1);
	face(t[2], -15, -15, -9, -21, 5, -21, 12, -13, 23, -9, 28, -4, 28, -2, -15, -2);
	face(t[1], -15, -12, 9, -14, 22, -9, 26, -6, -15, -6);
	face(t[0], 8, -14, 20, -10, 10, -9, 1, -13);
	face(p[1], -13, -15, -7, -21, 3, -21, 6, -13, -3, -9, -12, -11);
	bolt(-5, -15);
	box(accent, 14, -7, 9, 2);
	for (let x = -11; x < 21; x += 8) box(ink, x, -4, 3, 4);
	return image;
};

const glove = function (id: number, { plate: p, trim: t, lamp, accent }: Paint) {
	const { image, face, box, bolt } = panel(104);
	const a = id === 0 ? (p === ivory ? orange : t) : p;
	face(ink, -15, -14, -5, -19, 10, -18, 18, -12, 18, 9, 11, 17, -9, 17, -17, 9);
	face(a[2], -13, -12, -4, -17, 9, -16, 16, -11, 16, 8, 10, 15, -8, 15, -15, 8);
	face(a[1], -12, -12, -4, -17, 9, -16, 7, 3, -5, 9, -13, 5);
	face(a[0], -12, -12, -4, -17, 9, -16, 6, -12, -6, -11);
	face(ink, -10, -5, -4, -9, 4, -8, 5, 0, -2, 5, -10, 2);
	face(a[3], -8, -4, -3, -7, 3, -6, 3, -1, -2, 3, -8, 1);
	box(lamp, -6, -4, 7, 2);
	box(ink, 6, -13, 11, 24);
	for (let i = 0; i < 4; i++) {
		const y = -12 + i * 6;
		box(a[2], 8, y, 8, 5);
		box(a[1], 8, y, 5, 4);
		box(a[0], 8, y, 7, 1);
	}
	bolt(-7, 9);
	if (id === 1) {
		for (const side of [-1, 1]) {
			face(ink, 3, side * 15, 7, side * 21, 27, side * 17, 31, side * 5, 17, side * 10, 9, side * 8);
			face(a[1], 6, side * 15, 9, side * 19, 25, side * 16, 28, side * 8, 17, side * 12, 10, side * 11);
			face(a[0], 9, side * 19, 25, side * 16, 28, side * 8, 22, side * 14);
			bolt(11, side * 14);
		}
	} else if (id === 3) {
		box(ink, 13, -16, 8, 30);
		for (let y = -14; y <= 8; y += 7) {
			box(accent, 14, y, 5, 5);
			box(lamp, 16, y, 3, 5);
		}
	} else if (id === 2 || id === 4 || id === 5) {
		const reach = id === 4 ? 48 : 27;
		face(ink, -14, -10, -6, -22, 9, -22, reach, -16, 11, -10);
		face(id === 5 ? gold[1] : p[1], -9, -13, -5, -20, 8, -20, reach - 7, -16, 11, -12);
		face(id === 4 ? lamp : white, -5, -20, 9, -20, reach - 7, -16, 7, -17);
	} else {
		box(t[3], -15, -9, 5, 20);
		box(t[1], -14, -9, 3, 12);
		box(accent, -13, 3, 3, 6);
		box(white, -14, -9, 2, 8);
	}
	return image;
};

// Wind pulls the scarf away from Wraith. Prepaint its short cycle just like armor.
const scarf = function (frame: number, alt: boolean) {
	const { image, box } = panel(208);
	const colors = alt ? cobalt : crimson;
	for (let x = 0; x < 98; x++) {
		const phase = frame * Math.PI / 4 - x / 13;
		const y = Math.round((Math.sin(phase) * .13 - .13) * x);
		const h = Math.round(15 - x * .08 - Math.max(0, x - 83) * .44);
		box(ink, -x, y - 1, 1, h + 3);
		box(colors[2], -x, y + 1, 1, h);
		box(colors[1], -x, y, 1, Math.ceil(h * (.65 + .23 * Math.sin(phase))));
		if (Math.sin(phase) < -.15) box(colors[0], -x, y, 1, 1);
	}
	return image;
};

const forge = function (id: number, alt: boolean) {
	const paint = alt ? (id === 3 ? echo : alternate) : (paints[id] ?? alternate);
	return {
		head: helmet(id, paint),
		chest: reactor(id, paint),
		hip: belt(paint),
		pauldron: shoulder(id, paint),
		joint: piston(paint),
		shin: sleeve(id, paint, true),
		forearm: sleeve(id, paint, false),
		foot: boot(paint),
		fist: glove(id, paint),
		scarves: id === 4 ? Array.from({ length: 8 }, (_, i) => scarf(i, alt)) : [],
	};
};

export type Armor = ReturnType<typeof forge>;
const cache = new Map<number, Armor>();

export const armorFor = function (id: number, alt: boolean): Armor {
	const key = alt ? ~id : id;
	const existing = cache.get(key);
	if (existing) return existing;
	const armor = forge(id, alt);
	cache.set(key, armor);
	return armor;
};
