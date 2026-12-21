// The workshop and route share a 1000-unit proscenium. The package rests on y = 470.
type Phase = 'bench' | 'belt' | 'truck' | 'door';
const navy = '#202137';
const brass = '#f3b04a';
const cream = '#ffe4a0';
const shapes = new Map<string, Path2D>();
let halftone: CanvasPattern | null = null;

const printDots = function(ctx: CanvasRenderingContext2D) {
	const screen = document.createElement('canvas');
	screen.width = screen.height = 10;
	const pen = screen.getContext('2d');
	if (!pen) return null;
	pen.fillStyle = '#1612321f';
	pen.beginPath();
	pen.arc(2, 2, 1.6, 0, Math.PI * 2);
	pen.moveTo(8.6, 7);
	pen.arc(7, 7, 1.6, 0, Math.PI * 2);
	pen.fill();
	return ctx.createPattern(screen, 'repeat');
};

const brushes = function(c: CanvasRenderingContext2D, w: number, h: number, floor: number) {
	// The nearly 2:1 carton is centered in the frame. Scale props into the
	// exposed margins so they don't disappear behind it on a narrow bench.
	const margin = Math.min(1, Math.max(.54, (w / 2 - 1.9 * (floor - h / 2)) / (.1 * w)));
	const headroom = Math.min(1, Math.max(.5, (h - floor) / (.16 * h)));
	const roundScale = (floor / 470) / (w / 1000);
	const paint = function(path: Path2D, color: string, weight = 0, edge = navy) {
		if (color) {
			c.fillStyle = color;
			c.fill(path);
		}
		if (weight) {
			c.strokeStyle = edge;
			c.lineWidth = weight;
			c.stroke(path);
		}
	};
	const shape = function(d: string, color: string, weight = 0, edge = navy) {
		let path = shapes.get(d);
		if (!path) {
			path = new Path2D(d);
			shapes.set(d, path);
		}
		paint(path, color, weight, edge);
	};
	const tile = function(x: number, y: number, w: number, h: number, color: string) {
		c.fillStyle = color;
		c.fillRect(x, y, w, h);
	};
	const disc = function(x: number, y: number, radius: number, color: string, weight = 0) {
		const circle = new Path2D();
		circle.arc(x, y, radius, 0, Math.PI * 2);
		paint(circle, color, weight);
	};
	const sides = function(draw: (right: boolean) => void) {
		for (const x of [0, 1000]) {
			c.save();
			c.translate(x, 0);
			if (x) c.scale(-1, 1);
			draw(x !== 0);
			c.restore();
		}
	};
	return { c, shape, tile, disc, sides, margin, headroom, roundScale };
};

type Brushes = ReturnType<typeof brushes>;

const parcel = function({ c, shape, tile }: Brushes, x: number, y: number, scale: number, fragile = false) {
	c.save();
	c.translate(x, y);
	c.scale(scale, scale);
	shape('M0 0V-80H114V0Z', '#b56c41', 5);
	shape('M3 -77H110L67 -46L3 -18Z', '#ce8950');
	tile(45, -77, 24, 74, fragile ? '#dd4430' : '#e1a85c');
	if (fragile) {
		tile(7, -62, 33, 42, cream);
		shape('M12 -56H35Q34 -40 25 -40V-32L33 -27H14L22 -32V-40Q13 -40 12 -56Z', '#cb362b');
	} else {
		shape('M12 -15V-39L5 -31L12 -39L19 -31M30 -15V-39L23 -31L30 -39L37 -31M7 -9H36', '', 4, '#763d3d');
	}
	tile(77, -67, 27, 22, '#e2c892');
	tile(82, -63, 16, 4, '#98674b');
	tile(82, -56, 12, 2, '#98674b');
	c.restore();
};

const depot = function(b: Brushes, time: number, belt: boolean) {
	const { c, shape, tile, disc, sides, margin, headroom } = b;
	tile(0, 0, 1000, 470, belt ? '#276376' : '#316a6f');
	const sky = c.createLinearGradient(0, 0, 0, 98);
	sky.addColorStop(0, belt ? '#317f94' : '#6fd3c9');
	sky.addColorStop(1, '#ffe7a0');
	c.fillStyle = sky;
	c.fillRect(107, 0, 786, 260);
	shape('M106 121V56H248V41H279V7H302V39H319V68L389 35V71L460 44L567 91V60H638V20H664V9H679V19H729V65H890V135Z', '#29627862');
	shape('M142 -10H186L115 103H71ZM196 -10H209L140 103H127ZM662 -10H747L678 103H592Z', '#fff2ba36');
	for (let x = 100; x < 950; x += 100) {
		tile(x, 0, 11, 260, '#25445a');
		tile(x + 11, 0, 4, 260, '#639a94');
	}
	tile(0, 0, 1000, 14, '#20324999');
	tile(0, 89, 1000, 13, '#273a51');
	sides(function(right) {
		tile(0, 0, 120, 450, '#21384e');
		tile(123, 0, 12, 450, '#20213777');
		for (let n = 0; n < 3; n++) {
			const y = 112 + n * 122;
			const stack = n === (right ? 0 : 1);
			parcel(b, 11 - n * 7, y, stack ? .72 : .98, right ? n === 1 : n !== 1);
			if (stack) parcel(b, -4, y - 58, .61, !right);
			tile(0, y, 116, 20, '#182439');
			tile(0, y, 116, 13, '#437080');
			tile(0, y, 116, 4, '#81abac');
		}
		tile(100, 0, 24, 427, navy);
		tile(104, 0, 15, 424, '#37586a');
		tile(104, 0, 4, 424, '#659398');
	});
	// Keep the shelves one value behind the carton.
	tile(0, 0, 1000, 435, belt ? '#1320447a' : '#152b4836');
	if (belt) {
		c.save();
		const parcelScale = Math.max(.69, headroom);
		c.scale(parcelScale, Math.max(.55, headroom));
		for (let x = (time * 160) % 265 - 265; x < 1000 / parcelScale; x += 265) {
			parcel(b, x, 58, .83, true);
			parcel(b, x + 102, 58, .59);
		}
		c.scale(1 / parcelScale, 1);
		tile(0, 58, 1000, 28, navy);
		tile(0, 64, 1000, 12, '#496283');
		tile(0, 64, 1000, 3, '#7496a8');
		c.restore();
		sides(function() {
			c.scale(margin, margin);
			tile(36, 0, 28, 130, navy);
			shape('M19 141V108A31 31 0 0 1 81 108V141Z', '#9b3344', 6);
			shape('M12 133H88V148H12Z', '#5d8095', 5);
			const flash = (1 + Math.sin(10 * time)) * .5;
			c.globalAlpha = flash;
			disc(50, 107, 55, '#ff902631');
			disc(50, 107, 26, '#fe6635');
			disc(50, 107, 15, cream);
			c.globalAlpha = 1;
			shape('M31 107Q33 96 43 92', '', 6, cream);
		});
		return;
	}
	sides(function() {
		c.translate(198, -15 * headroom);
		c.scale(headroom, headroom);
		c.rotate(.03 * Math.sin(time * 1.5));
		shape('M-42 68L-174 390H169L42 68Z', '#ffe88018');
		tile(-4, 0, 8, 54, navy);
		disc(0, 61, 19, cream, 4);
		shape('M-54 67L-16 38V27H16V38L54 67Z', '#175b61', 5);
		shape('M-39 58L-13 41H6L-6 58Z', '#3a9c8c');
		shape('M-54 63H54V70H-54Z', brass, 4);
	});
	c.save();
	c.translate(500, 41 * headroom);
	c.scale(headroom * b.roundScale, headroom);
	disc(0, 0, 36, '#234454', 4);
	disc(0, 0, 30, '#ffdfa1', 3);
	shape('M0 -26V-22M26 0H22M0 26V22M-26 0H-22', '', 3);
	shape('M-12 -9L0 0L7 -20', '', 5);
	c.rotate(time * Math.PI / 30);
	shape('M0 -26V8', '', 2, '#d34232');
	disc(0, 0, 4, navy);
	c.restore();
};

const workshop = function(b: Brushes, time: number) {
	const { c, shape, tile, disc, headroom, margin } = b;
	depot(b, time, false);
	tile(0, 416, 1000, 200, '#784048');
	tile(0, 423, 1000, 85, '#bb6944');
	tile(0, 428, 1000, 5, '#e19952');
	shape('M0 448H1000M0 483H1000M280 423L225 507M759 423L812 507M0 510H1000', '', 3, '#854343');
	shape('M56 490L188 493L140 497M826 491L974 495L884 498M0 474H137M832 470L1000 467', '', 3, '#dc8650');
	// Brass ruler set into the bench edge.
	c.save();
	c.translate(0, 470 * (1 - headroom));
	c.scale(1, headroom);
	tile(0, 506, 1000, 36, '#583245');
	tile(0, 509, 1000, 26, '#d68e45');
	tile(0, 509, 1000, 4, '#ffca74');
	for (let i = 0; i < 100; i++) tile(8 + 10 * i, 510, 2, i % 5 ? 8 : 16, '#7c4340');
	for (const x of [24, 972]) disc(x, 526, 4, navy);
	c.restore();
	// Enamel mug and wisps of steam.
	c.save();
	c.translate(0, 447 * (1 - margin));
	c.scale(margin, margin);
	shape('M14 447Q14 437 49 437Q99 437 99 449Q99 458 59 458Q14 458 14 447', '#68354090');
	shape('M24 398Q-10 399 11 428L26 432M18 393H78L73 438Q73 449 48 449Q23 449 23 438Z', '#ce5040', 5);
	shape('M19 407Q3 410 20 421Z', '#332341');
	shape('M51 407L55 416L65 417L57 424L59 434L51 428L43 434L45 424L37 417L47 416Z', cream);
	shape('M28 397L32 431Q32 439 46 439', '', 6, '#f78450');
	shape('M17 390H79V398H17Z', '#fff3c6', 4);
	for (let i = 0; i < 2; i++) {
		c.save();
		c.translate(38 + i * 17 + Math.sin(time * 2 + i * 1.7) * 4, 380 + 6 * Math.cos(time * 2 + i));
		shape('M0 0C-9 -14 17 -19 2 -38', '', 5, '#ffe9c376');
		c.restore();
	}
	c.restore();
	c.save();
	c.translate(1000 * (1 - margin), 447 * (1 - margin));
	c.scale(margin, margin);
	shape('M908 447Q908 435 976 436H1000V456H956Q908 456 908 447', '#68354090');
	shape('M942 400L911 321L919 307L932 316L961 397M962 397L975 290L986 277L995 292L981 398', brass, 5);
	shape('M914 317L919 307L928 314ZM977 288L986 277L994 290Z', navy);
	shape('M955 400L944 308L958 306L971 400', '#df5446', 5);
	shape('M914 383H995L989 444Q952 456 920 444Z', '#166364', 5);
	shape('M912 376H995V388H912Z', '#89c4b5', 4);
	shape('M928 395L932 431', '', 5, '#44928a');
	c.restore();
};

const conveyor = function(b: Brushes, time: number) {
	const { c, shape, disc, tile, headroom } = b;
	depot(b, time, true);
	c.save();
	c.translate(0, 470 * (1 - headroom));
	const rollerWidth = headroom * b.roundScale;
	c.scale(rollerWidth, headroom);
	for (let x = 0; x <= 1000 / rollerWidth + 28; x += 56) {
		c.save();
		c.translate(x, 497);
		disc(0, 0, 25, '#6587a5', 4);
		shape('M-22 0A22 22 0 0 1 18 -13L8 -4Z', '#9dcacf');
		shape('M-17 -13Q-7 -24 7 -20', '', 4, cream);
		c.rotate(time * 9);
		disc(0, 0, 11, '#334363', 3);
		shape('M-6 0H6', '', 4, '#97bdc6');
		c.restore();
	}
	c.scale(1 / rollerWidth, 1);
	tile(0, 523, 1000, 30, '#293448');
	for (let x = -50; x < 1000; x += 50) {
		c.save();
		c.translate(x, 526);
		shape('M27 0H52L25 28H0Z', brass);
		c.restore();
	}
	c.restore();
};

const truck = function({ c, shape, disc, tile, sides, headroom, margin, roundScale }: Brushes, elapsed: number) {
	tile(0, 0, 1000, 480, '#325973');
	c.save();
	const sky = Math.max(.6, headroom);
	c.scale(1, sky);
	tile(0, 0, 1000, 169, '#f7b76a');
	shape('M0 0H1000V28L0 56Z', '#ed8a61');
	c.save();
	c.translate(766 - elapsed * 20, 47);
	c.scale(sky * roundScale, 1);
	disc(0, 0, 33, '#fff0ac');
	c.restore();
	// Speed up and brake with the two jolts of the delivery truck.
	const distance = elapsed * 170 + Math.min(1.15, Math.max(0, elapsed - .41)) * 420;
	for (let x = -(distance * .22 % 405); x < 1000; x += 405) {
		c.save();
		c.translate(x, 0);
		shape('M0 68L56 41L123 64L144 57L168 67L265 30L347 51L382 48L405 68V179H0Z', '#b56363');
		shape('M0 86L66 62L148 81L216 58L300 72L381 69L405 86V180H0Z', '#6a465d');
		c.restore();
	}
	for (let x = 260 - distance % 550; x < 1550; x += 550) {
		c.save();
		c.translate(x, 0);
		shape('M-550 22Q-266 78 0 22M-550 30Q-253 105 0 30', '', 3, '#433147');
		shape('M-5 9H5V138H-5ZM-21 18H21V24H-21Z', '#433147');
		c.restore();
	}
	tile(0, 168, 1000, 14, navy);
	c.restore();
	tile(0, 361, 1000, 8, navy);
	sides(function() {
		c.scale(margin, 1);
		shape('M-10 -5H145Q103 5 103 39V130Q103 175 154 175H235V469H-10Z', '#3c5e78', 7);
		tile(11, 0, 8, 470, '#668ba0');
		tile(72, 0, 19, 465, '#284259');
		const rivetHeight = margin / roundScale;
		c.scale(1, rivetHeight);
		for (let y = 28; y < 425; y += 86) {
			disc(43, y / rivetHeight, 11, '#527893', 4);
			disc(40, y / rivetHeight - 3, 4, '#8bb3bf');
		}
	});
	c.save();
	c.translate(0, 470 * (1 - headroom));
	c.scale(1, headroom);
	tile(0, 470, 1000, 140, '#24344f');
	tile(0, 470, 1000, 20, '#597891');
	tile(0, 471, 1000, 5, '#87a3b4');
	tile(0, 498, 1000, 29, '#b33b3d');
	tile(0, 498, 1000, 5, '#f66343');
	for (let x = 39; x < 1000; x += 184) tile(x, 506, 87, 15, '#ffd9a0');
	c.restore();
};

const porch = function({ c, shape, tile, disc, sides, margin, headroom }: Brushes, time: number) {
	tile(0, 0, 1000, 470, '#57a695');
	for (let y = 22; y < 470; y += 54) {
		tile(0, y, 1000, 7, '#387e7a');
		tile(0, y - 5, 1000, 5, '#86c5a5');
	}
	shape('M221 -20H779V470H221Z', '#ffd595', 9);
	shape('M254 -10H746V460H254Z', '#a2333d', 7);
	c.save();
	c.scale(1, headroom);
	shape('M299 131Q500 -70 701 131Z', '#553347', 8);
	shape('M330 131Q500 -37 670 131Z', '#73b4b0', 8);
	shape('M398 108L452 57L473 52L422 107ZM442 105L490 49H498L454 105Z', '#ffefbf91');
	shape('M500 45V131M368 98L500 131L623 93', '', 9, '#553347');
	shape('M0 0H1000V20L766 12L765 30H244V9L0 19Z', '#29254b30');
	c.restore();
	// Brass porch bell on the door jamb.
	c.save();
	c.scale(margin, margin);
	shape('M43 80H79V143H43Z', '#bd7633', 5);
	disc(61, 111, 12, cream, 4);
	c.restore();
	tile(0, 444, 1000, 166, '#984b41');
	tile(0, 450, 1000, 51, '#dc8d54');
	tile(0, 504, 1000, 8, '#ffbf6b');
	shape('M129 455H871L917 501H83Z', '#934636', 5);
	shape('M143 463H857L886 492H114Z', '', 5, '#ea994d');
	sides(function(right) {
		c.translate(0, 450 * (1 - margin));
		c.scale(margin, margin);
		shape('M12 356L82 351L72 446Q48 455 28 447Z', '#c04e38', 5);
		shape('M25 373H55L50 438H37Z', '#ed8354');
		shape('M4 338H94V363H4Z', '#ef8350', 5);
		c.translate(46, 336);
		c.rotate(.045 * Math.sin(time * 3 + (right ? 2 : 0)));
		shape('M-5 0C-53 -13 -69 -82 -13 -23Q-40 -181 12 -58Q72 -112 15 -8L10 0Z', '#176458', 5);
		shape('M3 -1Q-38 -94 7 -49Q39 -141 29 -59Q90 -55 13 0Z', '#43945a', 4);
		shape('M12 -6Q12 -43 24 -65M13 -6Q17 -30 42 -42', '', 4, '#79bc65');
		if (right) c.rotate(.24);
		shape('M2 -6Q4 -80 -20 -108', '', 5, '#2e654f');
		shape('M-15 -109Q-43 -139 -24 -145Q-13 -148 -13 -124Q2 -153 11 -140Q20 -132 -1 -122Q28 -128 27 -114Q26 -100 3 -108Q15 -83 -3 -84Q-15 -84 -12 -100Q-29 -80 -37 -95Q-43 -109 -15 -109', '#ffbb45', 4);
		disc(-9, -112, 10, '#dc5630', 4);
	});
};

export const paintScene = function(ctx: CanvasRenderingContext2D, w: number, h: number, floor: number, time: number, phase: Phase, elapsed: number): void {
	if (w <= 0 || h <= 0 || floor <= 0) return;
	ctx.save();
	ctx.lineJoin = 'round';
	ctx.lineCap = 'round';
	ctx.scale(w / 1000, floor / 470);
	const b = brushes(ctx, w, h, floor);
	const bottom = h * 470 / floor;
	b.tile(0, 0, 1000, bottom, navy);
	switch (phase) {
		case 'bench': workshop(b, time); break;
		case 'belt': conveyor(b, elapsed); break;
		case 'truck': truck(b, elapsed); break;
		case 'door': porch(b, time); break;
	}
	halftone ??= printDots(ctx);
	if (halftone) {
		ctx.imageSmoothingEnabled = false;
		ctx.fillStyle = halftone;
		ctx.fillRect(0, 0, 1000, bottom);
	}
	ctx.restore();
};
