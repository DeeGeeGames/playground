// Original carton illustrations. One grid square is 48 drawing units.
export type Kind = 'egg' | 'hammer' | 'anvil' | 'plant' | 'vase' | 'chandelier' | 'machine' | 'idol' | 'ball' | 'bottle';

const ink = '#202137';
const cream = '#fff3ca';
const shine = '#fffef2';
const gold = '#ffc328';
const amber = '#e57715';
const red = '#f54733';
const jade = '#14b78b';
const pine = '#087065';
const aqua = '#7ef3e4';
const steel = '#53587d';
const silver = '#a0bade';
const paths = new Map<string, Path2D>();

const pen = function(ctx: CanvasRenderingContext2D) {
	const paint = function(path: Path2D, fill: string, width: number, stroke = ink) {
		if (fill) {
			ctx.fillStyle = fill;
			ctx.fill(path);
		}
		if (width) {
			ctx.lineWidth = width;
			ctx.strokeStyle = stroke;
			ctx.stroke(path);
		}
	};
	const shape = function(data: string, fill: string, width = 0, stroke = ink) {
		let path = paths.get(data);
		if (!path) {
			path = new Path2D(data);
			paths.set(data, path);
		}
		paint(path, fill, width, stroke);
	};
	const line = function(data: string, width = 2, stroke = ink) {
		shape(data, '', width, stroke);
	};
	const oval = function(x: number, y: number, rx: number, ry: number, fill: string, width = 0) {
		const path = new Path2D();
		path.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
		paint(path, fill, width);
	};
	const box = function(x: number, y: number, w: number, h: number, r: number, fill: string, width = 2.5) {
		const path = new Path2D();
		path.roundRect(x, y, w, h, r);
		paint(path, fill, width);
	};
	return { ctx, shape, line, oval, box };
};

type Pen = ReturnType<typeof pen>;

const egg = function({ shape, line, oval }: Pen, broken: boolean) {
	if (broken) {
		shape('M4 12Q10 0 23 4T40 17L29 12L25 19L19 11L12 17L10 11Z', cream, 2.6);
		shape('M27 8L34 11Q30 6 25 6Z', '#e69c58');
		shape('M5 30Q0 23 10 22L14 27Q24 19 32 25Q46 20 45 30L38 34Q45 43 33 43L21 41Q4 48 8 39Q-3 37 5 30', cream, 2.5);
		oval(23, 32, 12, 9, amber, 2);
		oval(21, 30, 9, 6, gold);
		line('M16 31l4 4m0-4l-4 4M25 31l4 4m0-4l-4 4', 1.9);
		oval(21, 27, 3, 1.4, shine);
		return;
	}
	shape('M24 2C14 2 5 19 5 28C5 52 43 51 43 28C43 18 34 2 24 2Z', '#e79958', 3);
	shape('M24 3.5C14 3.5 6.5 21 6.5 28Q7 38 18 40C34 43 40 25 34 12Q30 4 24 3.5', cream);
	line('M13 18Q16 11 20 9', 3.6, shine);
	oval(13, 31, 3, 1.7, '#ff9975');
	oval(32, 31, 3, 1.7, '#ff9975');
	oval(17.5, 25, 2.3, 4, ink);
	oval(28, 25, 2.3, 4, ink);
	line('M13 20Q17 20 19 16 M26 16Q28 20 32 20 M19 35Q22 30 26 34', 2.2);
};

const hammer = function({ shape, line, box, oval }: Pen) {
	shape('M7 14L101 17V31L7 35Q3 36 3 30V19Q3 14 7 14Z', '#ee8a34', 3.8);
	shape('M53 28L99 24V30L52 31Z', '#b7462d');
	line('M58 19L83 20', 3, cream);
	line('M64 25L78 24M60 30L65 29', 1.7, '#b7462d');
	box(3, 12, 52, 24, 5, red, 3.5);
	shape('M5 27H53V31Q53 34 50 34H8Q5 34 5 31Z', '#b92d3e');
	line('M10 17H47', 3, '#ffa96a');
	line('M20 14L14 34M32 14L26 34M44 14L38 34', 2.7);
	box(89, 14, 15, 20, 2, gold);
	line('M93 18H98', 2, shine);
	box(101, 5, 30, 38, 4, steel, 3.6);
	shape('M103 30L129 22V41H103Z', '#383550');
	shape('M103 7H128V11H109L103 19Z', silver);
	oval(116, 24, 6.7, 6.7, gold, 2.7);
	line('M114 26L118 22', 2);
	for (const top of [2, 35]) {
		box(95, top, 43, 11, 2, silver, 3);
		line(`M100 ${top + 3}h15`, 2.6, shine);
		line(`M131 ${top + 2}l-5 7M121 ${top + 7}l2-3`, 2, steel);
	}
};

const ball = function({ shape, line, oval }: Pen) {
	oval(24, 24, 21.5, 21.5, '#372451', 3.2);
	oval(21, 21, 16.7, 16.7, '#674287');
	shape('M5 23Q6 8 20 5Q12 9 12 21Q7 33 5 23', '#ac6acc');
	line('M8 18Q10 12 14 10', 3.4, shine);
	line('M29 41Q38 38 40 30', 2, '#de75bd');
	for (const [x, y] of [[23, 14], [33, 17], [25, 25]] as const) {
		oval(x, y + 1, 4, 4, '#c188cd');
		oval(x, y, 4, 4, ink);
	}
};

const anvil = function({ shape, line, box, oval }: Pen) {
	shape('M10 86L14 69Q41 68 44 47L28 43V8H128V42L104 45Q104 68 128 69L133 87H10Z', steel, 4.4);
	shape('M44 44L103 43Q98 62 123 72L73 71Q86 51 43 56Z', '#363453');
	shape('M21 71L35 66Q46 58 47 48H59Q58 64 44 71Z', silver);
	shape('M5 5H115V16H140Q136 42 105 46H37L26 39H5Z', steel, 4);
	shape('M7 7H113V18H7Z', silver);
	shape('M114 18H137L132 27L110 37Z', '#7c88aa');
	shape('M8 32H23L32 36L36 31H106L116 42L104 44H38L27 37H7Z', '#34324e');
	line('M7 17H113L107 36', 2.9);
	line('M12 10H58M65 10H74M120 20H134', 3.5, shine);
	line('M98 7L89 16M106 9L101 15', 2.5, steel);
	oval(73, 33, 13, 13, amber, 3);
	oval(73, 31, 10, 9, gold);
	shape('M75 21L65 33H71L69 42L81 29H75Z', ink);
	box(9, 72, 125, 16, 3, steel, 3.6);
	shape('M12 74H129L119 79H12Z', silver);
	box(5, 82, 132, 10, 2, '#383650', 3.4);
	line('M16 76H36', 3, shine);
};

const plant = function({ shape, line, box }: Pen, broken: boolean) {
	if (broken) {
		shape('M6 47Q16 20 45 44Q32 66 6 47M49 50Q49 23 87 27Q88 57 49 50Z', '#ab9c34', 3.2);
		line('M41 52Q37 41 21 42M51 52Q61 39 78 36', 3, pine);
		line('M47 49L49 25L41 30L45 17', 4.8);
		shape('M30 21C2 27 13 -6 30 21M56 16C55 -4 81 6 56 16Z', '#fe679d', 2.6);
	} else {
		line('M46 51Q41 31 48 20', 8);
		line('M46 51Q41 31 48 20', 3, jade);
		shape('M46 52Q17 57 4 18Q41 12 46 52M49 52Q47 18 91 13Q86 56 49 52Z', jade, 3.3);
		shape('M7 20Q34 17 41 40Q30 23 7 20M51 46Q57 18 89 15Q68 22 51 46', '#ace95a');
		shape('M18 37L25 38L24 45M68 48L70 40L76 44', ink);
		line('M18 27Q42 42 45 55M49 57Q58 38 78 26', 3, pine);
		shape('M48 10C53 -3 76 3 63 19Q59 23 55 22C62 33 49 37 48 31C44 38 33 32 40 22C18 23 32 -7 48 10Z', '#fe679d', 3);
		shape('M31 10Q37 2 46 12Q35 9 31 10M49 12Q55 3 62 7Q55 8 49 12', cream);
		shape('M40 17Q48 11 56 17L48 26Z', gold, 2.4);
	}
	shape('M22 56H74L66 88Q65 92 60 92H36Q31 92 30 88Z', '#b13932', 3.7);
	shape('M25 60H64L59 84Q58 89 54 90H35Q33 90 32 87Z', '#ff6b35');
	line('M29 66H69', 3, '#b13932');
	line('M34 71L37 83', 3, '#ffb463');
	box(17, 51, 62, 12, 3, red, 3.4);
	line('M22 55H61', 3, '#ffad5e');
	if (broken) {
		shape('M51 50L45 63L51 64L40 76L48 75L42 93L55 71L48 72L60 61L53 60L58 50Z', ink);
		shape('M72 83L79 71L88 88Z', red, 2.8);
	} else {
		shape('M49 86Q32 72 43 70Q47 69 49 74Q55 66 59 72Q63 76 49 86Z', cream, 2.1);
	}
};

const vase = function({ shape, line, box, oval }: Pen, broken: boolean) {
	const blue = '#3052ba';
	const shade = '#78bee7';
	shape('M11 85Q-5 49 13 34Q22 27 13 10H35Q25 27 35 34Q53 49 37 85Z', shade, 3.5);
	shape('M13 84Q-2 48 15 35Q23 27 16 10H29Q24 28 31 35Q42 49 28 84Z', shine);
	shape('M10 37Q23 33 38 37L41 44Q20 41 7 45Z', blue);
	line('M9 76Q25 80 39 76M17 25H31', 5, blue);
	line('M10 71Q22 74 38 71M17 18H31', 2, blue);
	shape('M20 70Q20 61 8 60Q8 67 20 70M24 71Q38 69 39 53Q29 54 24 71', blue);
	for (const [x, y] of [[15, 52], [20, 47], [26, 51], [24, 57], [17, 58]] as const) {
		oval(x, y, 5, 5, blue);
	}
	oval(21, 53, 3, 3, gold);
	box(9, 84, 30, 8, 2, gold, 3);
	box(9, 4, 30, 9, 2, gold, 3);
	line('M13 7H23', 2, shine);
	if (broken) {
		shape('M13 15L24 32L16 39L29 49L14 68L34 58L24 88L41 50L25 57L37 48L22 39L28 32Z', ink);
		shape('M2 25L8 12L14 27Z', cream, 2);
		shape('M35 25L43 17L45 31Z', shade, 2);
		line('M38 52L29 71L35 77', 2);
	}
};

const bottle = function({ ctx, shape, line, oval, box }: Pen, broken: boolean) {
	if (broken) {
		shape('M6 78Q17 65 34 74Q52 82 40 89Q21 96 5 90Q0 87 6 78', '#b62c64', 2.6);
		ctx.translate(-6, 2);
		ctx.rotate(-0.106);
	}
	shape('M17 11H31V31C31 40 42 37 42 52V85Q42 92 36 92H12Q6 92 6 85V52C6 37 17 40 17 31Z', pine, 3.2);
	shape('M19 13H25V35Q34 42 32 52V86H10V50Q10 46 14 43Q19 41 19 33Z', jade);
	line('M13 50Q13 46 17 44M21 23V33', 3, aqua);
	box(14, 4, 20, 12, 3, red, 3);
	line('M18 8H26', 2.5, '#ffb665');
	box(16, 17, 16, 6, 1, gold, 1.8);
	shape('M8 54Q23 57 40 54V79Q24 82 8 79Z', cream, 2.2);
	shape('M24 55L35 67L24 80L13 67Z', red, 2.2);
	shape('M24 59L26 65L31 67L26 69L24 75L22 69L17 67L22 65Z', cream);
	if (broken) {
		shape('M9 46L21 51L13 59L26 63L12 81L34 61L21 57L28 50Z', ink);
		oval(32, 42, 4, 6, '#e84572', 2);
	}
};

const idol = function({ ctx, shape, line, box, oval }: Pen, broken: boolean) {
	shape('M7 82Q2 69 12 56L14 36H34L36 56Q46 65 41 82Z', amber, 3);
	shape('M10 81Q4 70 16 56L16 41H28L33 80Z', gold);
	line('M17 63L15 81M24 66V81M31 63L33 81', 2);
	shape('M11 41Q24 50 37 41Q36 59 24 62Q12 59 11 41Z', jade, 2.5);
	shape('M24 45L30 52L24 59L18 52Z', red, 2);
	box(4, 82, 40, 10, 2, gold, 3);
	line('M9 87H38', 3, pine);
	if (broken) {
		shape('M24 56L16 66L24 69L18 83L32 65L24 64L31 57Z', ink);
		ctx.translate(-4, 12);
		ctx.rotate(-0.24);
	}
	shape('M5 5L17 16Q25 14 31 16L43 5L42 26Q47 42 24 47Q1 42 6 26Z', amber, 3.3);
	shape('M7 9L16 18Q24 16 32 18L38 12L36 32Q35 42 22 45Q3 41 8 26Z', gold);
	shape('M9 14L15 21L10 23ZM39 14L33 21L38 23Z', '#b64e32');
	shape('M24 16L28 21L24 27L20 21Z', jade, 1.6);
	shape('M8 26Q19 26 21 33Q13 36 8 26M40 26Q29 26 27 33Q35 36 40 26M20 36H28L24 40Z', ink);
	oval(15, 30, 1.6, 1.6, aqua);
	oval(33, 30, 1.6, 1.6, aqua);
	line('M12 39L17 41', 2.3, cream);
	if (broken) shape('M28 15L19 27L25 33L16 45L29 35L24 28L33 17Z', ink);
};

const machine = function({ shape, line, box, oval }: Pen, broken: boolean) {
	box(10, 76, 18, 16, 4, steel, 3);
	box(68, 76, 18, 16, 4, steel, 3);
	box(21, 4, 54, 19, 5, gold, 3.3);
	box(29, 11, 38, 11, 3, ink, 0);
	box(4, 17, 88, 67, 8, pine, 4);
	box(6, 19, 78, 59, 6, broken ? '#376378' : jade, 0);
	line('M9 34V28Q9 22 15 22H69', 3.5, broken ? silver : aqua);
	box(12, 27, 48, 37, 5, ink, 0);
	shape('M16 35Q36 23 56 35V59H16Z', broken ? '#ff9d82' : cream);
	line('M20 39L23 44M28 36L30 41M36 35V40M44 36L42 41M52 39L49 44', 2.4);
	line('M47 34L53 37', 3.8, red);
	if (broken) {
		shape('M28 29L38 41L34 48L50 59L40 48L50 45L40 43L41 38Z', ink);
		line('M35 48L17 40M37 46L32 58', 2.2);
		shape('M70 2L64 18L74 15L69 29L93 8L82 10L86 3Z', gold, 2.8);
	}
	line(broken ? 'M36 55L19 56' : 'M36 55L47 40', 3.4, red);
	oval(36, 56, 5, 5, ink);
	oval(36, 55, 2, 2, silver);
	oval(74, 36, 8, 8, broken ? red : '#d8fc51', 3);
	oval(72, 34, 2.6, 2.1, shine);
	oval(74, 61, 11, 11, ink, 2);
	oval(74, 59, 8, 8, broken ? steel : red);
	line(broken ? 'M68 63L79 55' : 'M72 53L76 65', 3.2, cream);
	line('M17 69H34M17 74H34', 2.5);
	box(40, 67, 18, 9, 2, gold, 2.2);
	line('M46 69L43 74M53 69L50 74', 2);
};

const chandelier = function({ ctx, shape, line, oval, box }: Pen, broken: boolean) {
	box(65, 3, 14, 18, 7, amber, 3);
	const arm = function(data: string) {
		line(data, 10);
		line(data, 5, gold);
	};
	arm('M72 18V71');
	arm('M17 44Q16 78 72 56');
	arm(broken ? 'M72 56L91 67M101 69Q116 84 128 52' : 'M127 44Q128 78 72 56');
	for (const x of [17, 47, 97, 127]) {
		ctx.save();
		ctx.translate(x, (x === 17 || x === 127 ? 43 : 50) + (broken && x > 72 ? 14 : 0));
		if (broken) ctx.rotate(x > 72 ? 0.22 : -0.39);
		shape('M-7 -4C-15 -15 3 -24 0 -35C9 -23 15 -12 7 -4Z', broken ? steel : cream, 3.2);
		shape('M-4 -6L0 -19L5 -6Z', broken ? silver : gold);
		shape('M-13 -6H13Q10 5 0 5Q-11 5 -13 -6Z', amber, 3.2);
		line('M-8 -3H7', 2.8, gold);
		ctx.restore();
	}
	oval(72, 35, 7, 14, aqua, 3);
	line('M71 25L69 33', 2.7, shine);
	shape('M55 48H89L81 63H63Z', amber, 3.4);
	line('M60 52H82', 3.4, gold);
	for (const x of [25, 47, 72, 97, 119]) {
		ctx.save();
		ctx.translate(x, x === 72 || (broken && x > 72) ? 66 : 59);
		if (broken) ctx.rotate(x > 72 ? -0.72 : 0.62);
		line('M0 2V10', 3);
		shape('M0 9L7 17L0 26L-7 17Z', broken ? silver : aqua, 2.8);
		shape('M0 11L-4 17L0 22Z', shine);
		ctx.restore();
	}
};

type Illustration = (pen: Pen, broken: boolean) => void;

const art: Record<Kind, readonly [number, number, Illustration]> = {
	egg: [48, 48, egg],
	hammer: [144, 48, hammer],
	anvil: [144, 96, anvil],
	plant: [96, 96, plant],
	vase: [48, 96, vase],
	chandelier: [144, 96, chandelier],
	machine: [96, 96, machine],
	idol: [48, 96, idol],
	ball: [48, 48, ball],
	bottle: [48, 96, bottle],
};

export const drawCargo = function(ctx: CanvasRenderingContext2D, kind: Kind, w: number, h: number, broken: boolean): void {
	const [width, height, draw] = art[kind];
	ctx.save();
	ctx.translate(-w / 2, -h / 2);
	ctx.scale(w / width, h / height);
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	draw(pen(ctx), broken);
	ctx.restore();
};
