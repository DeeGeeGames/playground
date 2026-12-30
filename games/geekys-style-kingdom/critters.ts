import { shape } from './ink';

export type Animal = 'bunny' | 'fox' | 'bear' | 'squirrel';
type Mood = 'idle' | 'happy' | 'leap' | 'snuggle' | 'sip' | 'fierce';
type Canvas = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;

const ink = '#59263e';
const cream = '#fff8df';
const peach = '#ffc2a3';
const furs = {
	bunny: { coat: '#fff5df', shade: '#f6bdac', shadow: '#dc7b82', shine: '#fff', bow: '#ff5992', dark: '#c92265', eyes: '#bd3c69', height: 91 },
	fox: { coat: '#ff862f', shade: '#e14b21', shadow: '#a42829', shine: '#ffc952', bow: '#15c29d', dark: '#006a76', eyes: '#00807f', height: 99 },
	bear: { coat: '#d88845', shade: '#a44630', shadow: '#743036', shine: '#ffbf5e', bow: '#66b8ff', dark: '#3752aa', eyes: '#7b48bf', height: 100 },
	squirrel: { coat: '#bf603c', shade: '#933135', shadow: '#6c2136', shine: '#f99242', bow: '#b777ed', dark: '#733fbc', eyes: '#ab411c', height: 96 },
};
type Fur = typeof furs[Animal];

const draw = function(c: Canvas, data: string, fill: Paint, stroke?: string, width = 3): void {
	shape(c, data, fill, stroke ? width : 0, stroke);
};

const oval = function(c: Canvas, x: number, y: number, rx: number, ry: number, fill: Paint, stroke?: string, width = 3): void {
	c.beginPath();
	c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
	c.fillStyle = fill;
	c.fill();
	if (stroke) {
		c.lineWidth = width;
		c.strokeStyle = stroke;
		c.stroke();
	}
};

const mirrored = function(c: Canvas, paint: (side: number) => void): void {
	for (const side of [-1, 1]) {
		c.save();
		c.scale(side, 1);
		paint(side);
		c.restore();
	}
};

const star = function(c: Canvas, x: number, y: number, size: number, color: string): void {
	c.save();
	c.translate(x, y);
	c.scale(size, size);
	draw(c, 'M0 -1 Q.1 -.13 .8 0 Q.09 .11 0 1 Q-.1 .1 -.8 0 Q-.1 -.12 0 -1', color);
	c.restore();
};

const tail = function(c: Canvas, animal: Animal, angle: number): void {
	const fur = furs[animal];
	c.save();
	c.translate(30, -29);
	c.rotate(angle);
	if (animal === 'bunny') {
		draw(c, 'M-2 -12 Q-1 -32 14 -25 Q30 -31 30 -17 Q39 -8 31 0 Q30 16 15 10 Q-4 12 -2 -12', cream, ink);
	} else if (animal === 'fox') {
		c.translate(8, -4);
		const plume = 'M-22 4 C-11 -48 43 -18 41 -79 C77 -55 74 -8 55 -5 L62 -5 Q46 23 3 13 Z';
		draw(c, plume, fur.shade, ink);
		draw(c, 'M-13 6 C-4 -42 46 -15 42 -76 C69 -45 49 17 -13 6', fur.coat);
		draw(c, 'M25 -35 Q44 -47 42 -76 Q67 -54 65 -33 Q63 -41 57 -39 L55 -26 Q51 -36 41 -37 L38 -27 Q33 -36 25 -35', cream);
		draw(c, 'M46 -65 Q46 -48 36 -45 Q44 -49 49 -59 L52 -53 Q52 -63 46 -65', '#fff');
		draw(c, 'M7 -19 Q32 -28 32 -32 Q30 -23 18 -20 L23 -20 Q17 -16 7 -19', fur.shine);
	} else if (animal === 'squirrel') {
		draw(c, 'M-15 6 C4 20 58 26 72 -14 Q75 -26 71 -34 L78 -31 Q82 -44 73 -57 Q81 -102 46 -111 L55 -115 Q26 -125 9 -103 Q1 -92 7 -76 C20 -53 53 -71 35 -85 Q43 -57 25 -37 Z', fur.shade, ink);
		draw(c, 'M33 8 Q65 1 66 -39 Q72 -61 61 -73 L70 -66 Q73 -102 40 -111 L47 -115 Q14 -116 9 -93 Q4 -72 24 -69 C48 -68 31 -99 27 -79 Q26 -94 41 -91 C72 -79 40 -31 11 -13 Z', fur.coat);
		draw(c, 'M12 -82 C6 -103 32 -117 53 -104 Q24 -111 21 -93 L18 -99 Q12 -93 12 -82 M55 -86 Q76 -56 47 -28 Q74 -62 43 -90 Z', fur.shine);
		draw(c, 'M25 -72 Q36 -70 37 -80 Q37 -90 29 -87 Q25 -86 26 -81 Q22 -82 23 -89 C34 -103 52 -81 37 -71 Z', fur.shadow);
		draw(c, 'M34 -111 Q42 -112 47 -109 L41 -108 Z', cream);
	}
	c.restore();
};

const ear = function(c: Canvas, animal: Animal, tilt: number): void {
	const fur = furs[animal];
	if (animal === 'bunny') {
		c.translate(23, -31);
		c.rotate(tilt + .12);
		draw(c, 'M-13 13 C-20 -3 -17 -61 5 -63 C27 -65 23 -10 9 11 Z', fur.coat, ink);
		draw(c, 'M-8 4 C-12 -15 -7 -50 4 -51 Q19 -50 6 4 Z', '#f57f8b');
		draw(c, 'M-7 4 C-8 -17 -5 -39 4 -41 Q12 -39 4 4 Z', '#ffb5ab');
		draw(c, 'M-10 -33 Q-8 -60 6 -59 Q0 -56 -4 -45 L-5 -48 Z', '#fff');
	} else if (animal === 'bear') {
		c.translate(42, -38);
		c.rotate(tilt);
		oval(c, 0, 0, 22, 22, fur.shade, ink);
		oval(c, 0, -3, 21, 18, fur.coat);
		oval(c, 1, 0, 13, 13, fur.shadow);
		oval(c, 2, 3, 10, 9, '#eb867b');
		draw(c, 'M-16 -11 Q-7 -25 8 -18 Q-4 -20 -16 -11', fur.shine);
	} else if (animal === 'fox') {
		c.translate(39, -24);
		c.rotate(tilt);
		draw(c, 'M-22 -6 Q-4 -49 22 -53 Q31 -26 16 26 Z', fur.coat, ink);
		draw(c, 'M-16 -5 Q1 -35 18 -43 Q20 -20 9 6 Z', fur.shadow);
		draw(c, 'M-11 -2 Q4 -29 15 -34 Q17 -15 9 8 Z', '#ff9180');
		draw(c, 'M-15 0 Q-12 -13 -5 -18 L-6 -10 Q3 -22 11 -19 L4 -10 L14 -12 Q12 1 6 6 Z', cream);
		draw(c, 'M-2 -35 Q8 -48 22 -53 Q28 -40 23 -22 L20 -30 L18 -26 L17 -40 L5 -34 L7 -40 Z', ink);
	} else {
		c.translate(37, -27);
		c.rotate(tilt);
		draw(c, 'M-19 2 Q-17 -27 -2 -37 L-4 -45 Q9 -43 12 -34 L15 -42 Q29 -23 15 25 Z', fur.coat, ink);
		draw(c, 'M-10 -3 Q-10 -28 6 -28 Q22 -29 13 9 Z', fur.shadow);
		draw(c, 'M-8 -2 Q-8 -24 6 -20 Q15 -21 12 9 Z', '#fc8e82');
		draw(c, 'M-12 -19 Q-10 -31 0 -35 L0 -39 L6 -33 Q-5 -32 -12 -19', fur.shine);
	}
};

const cheekFur = 'M-63 2 Q-56 -48 0 -48 Q56 -48 63 2 L71 -1 Q71 8 64 14 L70 15 Q56 45 0 45 Q-56 45 -70 15 L-64 14 Q-71 8 -71 -1 Z';
const roundFur = 'M-61 1 C-59 -37 -30 -49 0 -49 C30 -49 59 -37 61 1 C74 29 37 47 0 47 C-37 47 -74 29 -61 1 Z';

const head = function(c: Canvas, animal: Animal): void {
	const fur = furs[animal];
	const silhouette = animal === 'fox' || animal === 'squirrel' ? cheekFur : roundFur;
	const color = c.createLinearGradient(0, -49, 0, 46);
	color.addColorStop(0, fur.shine);
	color.addColorStop(.42, fur.coat);
	color.addColorStop(.8, fur.coat);
	color.addColorStop(1, fur.shade);
	draw(c, silhouette, color, ink);
	if (animal === 'fox' || animal === 'squirrel') {
		draw(c, 'M-69 2 Q-65 3 -61 1 Q-41 2 -30 12 Q-15 24 0 10 Q15 24 30 12 Q41 2 61 1 L69 2 Q69 9 60 14 L67 16 Q54 43 0 43 Q-54 43 -67 16 L-60 14 Q-69 9 -69 2', cream);
		draw(c, 'M-50 30 Q3 47 50 30 Q3 58 -50 30', peach);
	} else if (animal === 'bear') {
		oval(c, 0, 19, 25, 21, fur.shade);
		oval(c, 0, 17, 25, 20, '#ffe5b0');
	}
	if (animal === 'squirrel') {
		mirrored(c, function() {
			draw(c, 'M7 -46 Q23 -26 15 -10 Q31 -26 20 -44 Z M28 -40 Q39 -29 36 -18 Q42 -23 40 -33 Z', fur.shadow);
			draw(c, 'M20 -43 Q28 -31 22 -18 Q32 -27 28 -40 Z', '#ffb657');
		});
	} else if (animal !== 'bunny') {
		draw(c, 'M-29 -35 Q-20 -40 -14 -32 L-12 -39 L0 -31 L11 -36 Q8 -24 -3 -21 L-4 -25 Q-12 -24 -16 -16 Q-21 -29 -29 -35', fur.shine);
	}
	draw(c, 'M-46 -23 Q-37 -39 -15 -42 Q-30 -39 -40 -27 L-40 -30 Z', '#fffcdfac');
	oval(c, -30, -27, 3, 2, '#fffcdfb8');
	mirrored(c, function() {
		const rouge = c.createRadialGradient(40, 19, 1, 40, 19, 15);
		rouge.addColorStop(0, '#ff7086dd');
		rouge.addColorStop(1, '#ff7f8600');
		c.translate(40, 19);
		c.scale(1, .56);
		c.translate(-40, -19);
		oval(c, 40, 19, 15, 15, rouge);
		oval(c, 43, 16, 2.7, 2.2, '#fff2d2ca');
		oval(c, 36, 17, 1.3, 1.8, '#fff2d2ca');
	});
};

const eye = function(c: Canvas, side: number, fur: Fur, mood: Mood, blink: number): void {
	c.translate(27, 0);
	if (mood === 'snuggle' || mood === 'sip') {
		draw(c, 'M-11 -2 Q-2 8 12 -2 Q2 14 -11 -2', ink);
	} else if (mood === 'happy' || mood === 'leap' || blink < .09) {
		draw(c, 'M-12 5 Q-2 -17 13 3 Q2 -7 -12 5', ink);
	} else {
		c.scale(1, blink);
		draw(c, 'M6 -10 Q13 -9 16 -15 Q16 -9 11 -6 Q15 -5 17 -8 Q16 -2 10 -2 Z', ink);
		oval(c, 0, 0, 12, 14, '#381c37');
		oval(c, 0, 3, 10, 10, fur.eyes);
		oval(c, 0, 0, 7.3, 9.9, '#3b1a39');
		draw(c, 'M-8 7 Q0 13 8 7 Q2 17 -8 7', '#ffdb9a');
		oval(c, -4 * side, -6, 4.8, 4.1, '#fff');
		oval(c, 5 * side, 4, 2.4, 2.4, '#fff');
		oval(c, -4 * side, 8.6, 1.2, 1.2, '#fff9dc');
		if (mood === 'fierce') {
			draw(c, 'M-16 -3 Q-3 -5 13 -19 Q7 -7 -16 0', ink, ink, 1.8);
		}
	}
};

const face = function(c: Canvas, animal: Animal, mood: Mood, blink: number): void {
	mirrored(c, function(side) { eye(c, side, furs[animal], mood, blink); });
	if (mood === 'happy' || mood === 'leap' || mood === 'fierce') {
		draw(c, 'M-10 17 Q-5 19 0 15 Q5 19 10 17 C9 36 -9 36 -10 17', '#931f4d', ink, 2);
		draw(c, 'M-7 24 Q0 20 7 24 Q1 35 -7 24', '#ff8795');
		if (mood === 'fierce') {
			draw(c, 'M-9 18 L-4 18 L-6 22 Z M9 18 L4 18 L6 22 Z', '#fff');
		}
	} else if (mood === 'sip') {
		oval(c, 0, 18, 3, 4, '#7e3246');
	} else {
		draw(c, 'M-10 15 Q-6 22 0 15 Q6 22 10 15 Q7 25 0 18 Q-7 25 -10 15', ink, ink, .9);
	}
	c.scale(animal === 'bear' ? 1.4 : animal === 'bunny' ? .75 : 1, 1);
	draw(c, 'M-6 10 C-7 5 7 5 6 10 Q0 19 -6 10', animal === 'bunny' ? '#de5470' : ink, ink, 1.2);
	oval(c, -2, 8.4, 2.4, 1, '#ffd1b3');
};

const bow = function(c: Canvas, fur: Fur, tilt: number): void {
	c.rotate(tilt);
	mirrored(c, function() {
		draw(c, 'M2 2 Q13 3 21 18 L13 16 L9 23 L1 6 Z', fur.dark, ink, 1.9);
		draw(c, 'M3 -2 Q27 -21 24 1 Q28 20 2 4 Z', fur.bow, ink, 2.3);
		draw(c, 'M4 3 Q17 3 19 -3 Q17 1 17 4 Q22 5 23 3 Q21 12 4 3', fur.dark);
		draw(c, 'M10 -4 Q21 -12 21 -5 Q18 -8 10 -4', '#fff8d7');
	});
	oval(c, 0, 0, 10, 10, '#ffa436', ink, 2.4);
	oval(c, 0, -1, 9, 8, '#ffe871');
	oval(c, 0, 0, 6, 6, fur.dark, '#ac462d', 1.3);
	oval(c, 0, 1, 5, 4, fur.bow);
	star(c, -2, -2, 4, '#fff');
};

const foot = function(c: Canvas, fur: Fur, kick: number): void {
	c.translate(34, -13 - kick * 5);
	c.rotate(.25 + kick * .3);
	oval(c, 0, 0, 17, 12, fur.coat, ink);
	oval(c, 1, 3, 14, 8, cream);
	if (kick > .1) {
		c.globalAlpha *= Math.min(1, (kick - .1) * 3);
		oval(c, 0, 3, 7, 4, '#ff98a3');
		for (const x of [-7, 0, 7]) oval(c, x, -3, 2.4, 2.4, '#ff98a3');
	} else {
		draw(c, 'M4 10 Q3 6 6 5 L6 10 M-2 11 Q-4 7 -1 5 L0 11', '#c37464');
	}
};

const arm = function(c: Canvas, fur: Fur, angle: number, pads: boolean): void {
	c.rotate(angle);
	draw(c, 'M-9 -4 C-14 4 -13 22 -9 29 C-6 38 9 38 11 28 Q15 6 8 0 Q-2 -8 -9 -4', fur.shade, ink, 2.6);
	draw(c, 'M-6 -4 Q-12 7 -6 27 C-4 34 9 34 10 24 Q14 5 6 0 Q0 -5 -6 -4', fur.coat);
	oval(c, 1, 25, 10, 9, cream);
	if (pads) {
		oval(c, 1, 23, 5.5, 4, '#fb9098');
		for (const x of [-4, 1, 6]) oval(c, x, x === 1 ? 30 : 28, 1.8, 2, '#fb9098');
	}
};

const cup = function(c: Canvas, sip: number): void {
	c.scale(1, 1 - sip * .12);
	oval(c, 27, 9, 10, 8, '#fffbdc', ink, 2.5);
	oval(c, 27, 9, 5.6, 4, '#fcaa73', ink, 1.8);
	draw(c, 'M-26 0 Q-25 21 -10 25 L-11 28 L11 28 L10 25 Q25 21 26 0 Z', '#fffbe7', ink, 2.5);
	draw(c, 'M-23 6 Q-17 21 12 21 L7 24 L-7 24 Q-18 21 -23 6', '#dec7ea');
	oval(c, 0, 0, 26, 6, '#ffce54', ink, 2);
	oval(c, 0, 0, 23, 4, '#af4832');
	oval(c, 0, 1, 20, 2.5, '#ee8439');
	draw(c, 'M0 19 C-17 11 -3 6 0 11 C3 6 17 11 0 19', '#f9628d');
	star(c, -23, 0, 6, '#fff');
};

const phase = { bunny: 0, fox: 2.3, bear: 3.8, squirrel: 5.7 };

export const drawAnimal = function(c: Canvas, animal: Animal, time: number, mood: Mood): void {
	const fur = furs[animal];
	const t = time + phase[animal];
	const leap = mood === 'leap';
	const happy = mood === 'happy';
	const fierce = mood === 'fierce';
	const cuddle = mood === 'snuggle';
	const drinking = mood === 'sip';
	const breath = Math.sin(t * 3.7);
	const twitch = Math.sin(t * 12);
	const sip = .5 + .5 * Math.sin(t * 3);
	const cycle = ((t * 1.56) % 1 - .25) / .75;
	const hop = cycle < 0 ? 0 : 4 * cycle * (1 - cycle);
	const spring = cycle < 0 ? Math.sin(cycle * Math.PI * 3) * 6 : Math.sin(cycle * Math.PI * 2) * 2;
	const energy = happy ? 1 : fierce ? .55 : 0;
	const lift = fur.height + breath * 1.8 + spring * energy + (leap ? 5 : fierce ? -6 : 0);
	const lean = cuddle ? .15 * Math.sin(t * 3) : fierce ? .07 * twitch : .04 * Math.sin(t * 2.3);
	const blink = Math.min(1, Math.abs(Math.sin(t * .91 + .7)) * 14);

	c.save();
	c.lineJoin = 'round';
	c.lineCap = 'round';
	c.translate(0, -hop * 12 * energy);
	tail(c, animal, .1 * Math.sin(t * (fierce ? 15 : 4)) - energy * hop * .12);
	const shoulders = -lift + 45;
	const haunch = 15 - shoulders / 2;
	oval(c, 0, -haunch - 2, 44, haunch, fur.shade, ink);
	oval(c, 0, -haunch - 4, 41, haunch - 4, fur.coat);
	oval(c, 0, -haunch + 6, 29, haunch - 10, cream);
	mirrored(c, function() { foot(c, fur, leap ? 1 : hop * energy); });

	const sway = Math.sin(t * 2) * 2 + (cuddle ? Math.sin(t * 3) * 6 : 0);
	c.save();
	c.translate(sway, -lift);
	c.rotate(lean);
	mirrored(c, function(side) {
		const flick = Math.sin(t * 4 + side) * .06 + Math.pow(Math.max(0, Math.cos(t * 3.5 + side)), 12) * .23;
		ear(c, animal, flick + (cuddle ? .41 : fierce ? .27 : .05) + hop * energy * .25);
	});
	head(c, animal);
	face(c, animal, mood, blink);
	c.restore();
	c.save();
	c.translate(0, shoulders + 4);
	bow(c, fur, -lean * .9);
	c.restore();

	if (drinking) {
		c.save();
		c.translate(sway, -lift + 27 - sip * 10);
		cup(c, sip);
		c.restore();
	}
	mirrored(c, function(side) {
		c.translate(30, shoulders + 6);
		if (drinking) {
			c.translate(sway * side, 5 - sip * 9);
			arm(c, fur, 2.89, false);
		} else if (cuddle) {
			c.translate(sway * side, 0);
			arm(c, fur, 3.47 + breath * .13, false);
		} else if (leap || fierce || happy) {
			const reach = leap ? 1.65 : fierce ? 2.1 + twitch * side * .5 : 1.02 + hop * 1.35 + twitch * side * .3;
			arm(c, fur, -reach, true);
		} else {
			arm(c, fur, .28 - breath * .08, false);
		}
	});
	c.restore();
};
