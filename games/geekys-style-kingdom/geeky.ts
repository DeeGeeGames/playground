import { bow, clamp, gloss, heart, oval, place, shape, star, wand, type Pen, type Point } from './ink';
import { palette, side, skinTones, strand, type Lock, type Motion, type Style } from './looks';
import { drawDress } from './wardrobe';

const drawLock = function(c: Pen, lock: Lock, i: number, sway: number) {
	const [, dark, base, light, shine] = palette[lock.color] ?? palette[0];
	const dir = side(i);
	const points = Array.from({ length: 33 }, function(_, j) { return strand(i, lock, sway, j / 32); });
	const ribbon = function(left: number, right: number, color: string | CanvasGradient, line = 0, start = 0, end = 32) {
		const path = new Path2D();
		const edge = function(j: number, offset: number) {
			const p = points[j];
			if (!p) return;
			const width = (j > 24 ? Math.sqrt((32 - j) / 8) : 1) * (j < 10 ? 23 + j * .6 : 29);
			path.lineTo(p.x + (offset * width + (j > 26 ? (j - 26) ** 2 * .54 : 0)) * dir, p.y);
		};
		for (let j = start; j <= end; j++) edge(j, left);
		for (let j = end; j >= start; j--) edge(j, right);
		path.closePath();
		shape(c, path, color, line, '#62203d');
	};
	ribbon(-1, 1, gloss(c, -145, 188, base, dark, base, light), 3.2);
	ribbon(.42, .94, gloss(c, -120, 167, light, base, light));
	ribbon(.56, .66, shine, 0, 12, 27);
	ribbon(-.94, -.7, dark);
	ribbon(.15, .86, '#fff9df5c', 0, 17 + i % 3, 19 + i % 3);
};

const eyes = function(c: Pen, dir: number, closed: boolean, determined: boolean, gaze: Point) {
	place(c, dir * 48, -87);
	c.scale(dir, 1);
	shape(c, determined ? 'M-26 -29 Q8 -39 27 -49' : 'M-21 -40 Q1 -58 24 -47', '', 4, '#82273f');
	if (closed) {
		shape(c, 'M-24 5 Q-6 -21 24 -4 L33 -9 L27 -1 L35 -2 Q31 3 24 4 Q2 -13 -24 5', '#3d1830', 2);
		c.restore();
		return;
	}
	shape(c, 'M-23 15 Q-31 -20 -1 -27 Q33 -33 24 11 Q16 27 -9 24Z', '#fffdfc');
	place(c, dir * clamp(gaze.x, -5, 5) - 2, clamp(gaze.y, -4, 2));
	oval(c, 0, 0, 19, 25, gloss(c, -18, 24, '#221936', '#124991', '#28daec'), 2.8, '#281735');
	oval(c, 0, -4, 11, 17, '#231837');
	shape(c, 'M-15 10 Q0 26 15 10 Q8 25 0 22 Q-10 22 -15 10', '#9ff7f9');
	oval(c, -8 * dir, -13, 8, 9.5, 'white');
	oval(c, 8 * dir, 8, 4.5, 5, '#fff');
	star(c, -7 * dir, 12, 4, 'white');
	c.restore();
	shape(c, 'M-26 1 Q-27 -34 4 -33 Q26 -33 31 -20 L38 -26 Q38 -17 30 -14 L40 -15 Q37 -8 28 -8 L33 -4 L24 -3 Q25 -25 5 -25 Q-18 -27 -26 1', '#34152a', 1.8);
	shape(c, 'M3 25 Q15 24 21 18', '', 2, '#421833');
	c.restore();
};

const fringe = function(c: Pen, style: Style, time: number, bounce: number) {
	const [, dark, base, light, shine] = palette[style.fringe] ?? palette[0];
	const color = gloss(c, -245, -115, light, base, dark);
	place(c, 0, 0, 1, .012 * Math.sin(time * 2) + bounce * .00074);
	shape(c, 'M-92 -75 Q-119 -88 -125 -154 Q-131 -233 -48 -245 Q0 -262 46 -242 Q110 -244 126 -161 Q133 -107 99 -55 Q111 -101 65 -134 Q23 -110 -5 -161 Q-9 -129 -59 -120 L-46 -138 Q-89 -134 -92 -75Z', color, 4);
	shape(c, 'M-111 -121 Q-114 -202 -25 -223 Q-103 -181 -57 -135 L-82 -141 L-71 -116 Q-100 -135 -111 -121', base, 2.5);
	shape(c, 'M-34 -218 Q-101 -148 -34 -121 Q-45 -137 -39 -151 Q-22 -106 19 -122 Q-4 -143 5 -163 C15 -126 54 -117 77 -135 Q48 -146 46 -174 Q68 -146 104 -137 Q88 -229 -34 -218', gloss(c, -197, -119, base, light), 3);
	shape(c, 'M-83 -184 Q-49 -247 42 -230 Q94 -215 104 -169 Q60 -203 28 -197 Q-36 -217 -83 -184', light);
	shape(c, 'M-101 -172 Q-91 -200 -72 -201 L-82 -187 L-68 -194 L-87 -167 L-89 -177Z M-55 -184 Q-44 -205 -21 -207 L-31 -198 L-14 -201 L-38 -186 L-37 -194Z M20 -201 Q53 -204 72 -178 L46 -189 L52 -180 L26 -191Z', shine);
	shape(c, 'M-10 -236 C9 -284 63 -295 69 -259 Q49 -283 9 -236', base, 3);
	shape(c, 'M-3 -239 Q35 -280 57 -249 Q32 -262 9 -231', light, 2.5);
	for (const dir of [-1, 1]) {
		place(c, 100 * dir, -135);
		c.scale(dir, 1);
		shape(c, 'M-13 -8 Q-10 20 6 45 Q25 79 -4 78 Q4 95 20 79 Q44 53 17 12 Q14 8 14 -12', color, 3);
		shape(c, 'M8 2 Q35 56 17 62 Q22 41 8 2', light);
		c.restore();
	}
	c.restore();
	if (style.clip) {
		place(c, 102, -187, .91, .42);
		if (style.clip === 1) bow(c, '#f73980');
		if (style.clip === 2) {
			for (let j = 0; j < 6; j++) {
				c.rotate(Math.PI / 3);
				oval(c, 0, -18, 12, 18, '#fff4fe', 2);
			}
			oval(c, 0, 0, 14, 14, '#ffbf20', 3);
		}
		if (style.clip === 3) star(c, 0, 0, 40, '#ffe56c', 2);
		if (style.clip === 4) bow(c, '#31dbcd');
		if (style.clip === 5) {
			shape(c, 'M-33 18 L-45 -31 L-17 -14 L0 -47 L17 -14 L45 -31 L33 18Z', gloss(c, -30, 20, '#ffc138', '#fff29d', '#ef8217'), 4);
			heart(c, 0, -4, 15);
			for (const x of [-45, 0, 45]) oval(c, x, x ? -31 : -47, 6, 6, '#ffdc4b', 2);
		}
		c.restore();
	}
};

export type Pose = 'relax' | 'wand' | 'hug' | 'sip';
export interface Hero {
	style: Style; motion: readonly Motion[]; time: number; pose: Pose;
	gaze: Point; happy: boolean; cast: number; magic: number; lift: number;
}

// Wand and beam share this pivot, including the recoil of each cast.
export const wandAngle = function(cast: number) { return .48 + .83 * cast; };
export const tip = function(cast: number, magic: number): Point {
	const reach = 112 + 133 * magic;
	return { x: 157 + reach * Math.sin(wandAngle(cast)), y: 41 - reach * Math.cos(wandAngle(cast)) };
};
export const drawHero = function(c: Pen, hero: Hero, held?: () => void) {
	const { style, time, pose, happy, gaze } = hero;
	const [skin, shade] = skinTones[style.skin] ?? skinTones[0];
	const [, dark] = palette[style.fringe] ?? palette[0];
	const blink = time % 3.9 < .13;
	const armUp = pose === 'hug' || pose === 'sip';
	const dress = function(layer: 'body' | 'sleeves' | 'back') {
		drawDress(c, style.dress, time, layer, skin, shade);
	};
	const hair = function(front: boolean) {
		style.locks.forEach(function(lock, i) {
			if ((i % 6 === 5) !== front) return;
			drawLock(c, lock, i, (hero.motion[i]?.sway ?? 0) + Math.sin(time * 1.9 + i * .3) * 6);
		});
	};
	dress('back');
	oval(c, 0, -100, 134, 146, dark, 4);
	hair(false);
	dress('body');
	for (const dir of [-1, 1]) {
		place(c, 0, 0);
		c.scale(dir, 1);
		if (dir === 1 && pose === 'wand') {
			shape(c, 'M62 53 Q62 136 103 143 Q146 144 168 45 L144 32 L107 97 L98 54', skin, 4);
			shape(c, 'M84 124 Q103 159 131 110 Q94 141 84 92', shade);
		} else if (armUp) {
			shape(c, 'M63 51 Q66 187 92 188 Q121 196 110 132 L97 53Z', skin, 4);
		} else {
			place(c, 80, 56, 1, Math.sin(time * 1.6) * -.037);
			shape(c, 'M-18 0 Q-19 56 6 105 L43 169 Q46 194 60 190 L62 182 Q80 204 87 189 Q94 171 65 151 Q37 72 18 0Z', skin, 4);
			shape(c, 'M-13 13 Q-4 84 48 158 L42 163 Q-17 76 -16 14', shade);
			shape(c, 'M56 174 L63 183 M72 181 L79 192', '', 2, shade);
			shape(c, 'M30 151 L63 134 L70 149 L39 165Z', '#ffca40', 3);
			heart(c, 52, 149, 9);
			c.restore();
		}
		c.restore();
	}
	dress('sleeves');
	hair(true);
	place(c, 0, Math.sin(time * 2) * 2, 1, pose === 'hug' ? -.085 : Math.sin(time * 1.25) * .016);
	for (const dir of [-1, 1]) {
		oval(c, dir * 100, -66, 18, 23, skin, 3);
		oval(c, dir * 109, -40, 8, 10, '#ffe963', 2);
	}
	shape(c, 'M-99 -144 Q-115 -57 -71 -34 Q-23 1 0 2 Q20 1 66 -30 Q112 -56 98 -155 Q7 -246 -99 -144', gloss(c, -165, -80, shade, skin), 4);
	for (const dir of [-1, 1]) {
		const blush = c.createRadialGradient(68 * dir, -53, 2, 68 * dir, -53, 25);
		blush.addColorStop(0, '#ff598d8c');
		blush.addColorStop(1, '#ff749600');
		oval(c, 68 * dir, -53, 26, 14, blush);
		oval(c, 69 * dir, -54, 5, 2.4, '#fff5e4');
		eyes(c, dir, blink || armUp || happy, pose === 'wand', gaze);
	}
	shape(c, 'M-2 -59 L-4 -56 L0 -55', '', 2.2, '#a44c52');
	if (happy || pose === 'wand') {
		shape(c, 'M-18 -41 Q0 -35 18 -41 Q15 -16 0 -16 Q-13 -16 -18 -41', '#982f50', 2.7);
		shape(c, 'M-11 -27 Q1 -36 11 -27 Q2 -9 -11 -27', '#ff8092');
	} else shape(c, 'M-15 -35 Q-1 -22 15 -35', '', 3.2);
	fringe(c, style, time, (hero.motion[5]?.sway ?? 0) + (hero.motion[11]?.sway ?? 0));
	c.restore();
	if (pose === 'wand') {
		place(c, 157, 41, 1, wandAngle(hero.cast));
		const length = 112 + 133 * hero.magic;
		place(c, 0, -length);
		if (hero.magic > 0) {
			const staff = new Path2D();
			staff.moveTo(0, 74);
			staff.lineTo(0, 74 + hero.magic * 296);
			shape(c, staff, '', 23);
			shape(c, staff, '', 16, '#ffce4e');
			shape(c, staff, '', 8, '#f63c82');
			oval(c, 0, 74 + hero.magic * 296, 17, 22, '#ffc443', 4);
			for (const d of [1, -1]) {
				place(c, 0, 0, hero.magic);
				c.scale(d, 1);
				shape(c, 'M26 6 Q76 10 106 -50 Q112 -10 82 5 Q101 9 103 0 Q95 33 47 33 Q65 44 77 40 Q55 64 24 36Z', '#fff9ed', 4);
				shape(c, 'M31 17 Q70 17 92 -16 M35 24 Q62 31 81 20', '', 4, '#e7a3c1');
				c.restore();
			}
			star(c, 0, -64, 33 * hero.magic, '#ffdb51', 2);
		}
		c.scale(1 + hero.magic * .44, 1 + hero.magic * .44);
		wand(c);
		c.restore();
		c.translate(0, -112);
		oval(c, 1, 112, 19, 21, skin, 3.5);
		shape(c, 'M-3 104 Q13 99 18 108 M-3 114 Q12 109 17 118 M-13 116 Q-29 94 3 91 Q14 95 0 101 L-4 112', skin, 2.5);
		c.restore();
	}
	held?.();
	if (armUp) {
		for (const dir of [-1, 1]) {
			place(c, 0, 0);
			c.scale(dir, 1);
			if (pose === 'hug') {
				c.translate(93, 160);
				c.rotate(-1.34 * hero.lift);
				c.translate(-93, -160);
				shape(c, 'M110 155 Q98 129 53 132 Q22 117 12 126 L15 134 Q-2 145 14 156 Q32 165 53 162 Q107 218 110 155', skin, 3.8);
				shape(c, 'M15 134 Q25 138 36 137 M10 145 L30 149', '', 2.2, shade);
			} else {
				shape(c, 'M109 153 L67 5 Q72 -25 55 -24 Q34 -18 37 11 L74 166 Q104 198 109 153', skin, 4);
			}
			c.restore();
		}
	}
};
