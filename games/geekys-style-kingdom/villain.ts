import { shape } from './ink';

type Pose = 'taunt' | 'charge' | 'hurt' | 'defeat';

const strawberry = {
	shell: '#fa426a', shade: '#b31b58', light: '#ff9caa', icing: '#fff0ce',
	drip: '#ffa78e', accent: '#52e4cc', trim: '#188c94', eyes: '#ffe74f',
};
const mint = {
	shell: '#43dcbc', shade: '#197983', light: '#aeffdd', icing: '#864137',
	drip: '#4c2030', accent: '#ffba41', trim: '#d14e3b', eyes: '#fff053',
};
const raspberry = {
	shell: '#a35af3', shade: '#6531ad', light: '#e3acf9', icing: '#ff70aa',
	drip: '#c52470', accent: '#7edfff', trim: '#4163c7', eyes: '#87ffee',
};

const ink = '#341331';
const metal = '#524264';
const silver = '#afa2c7';
const gold = '#ffb535';
const white = '#fffef2';

export const drawVillain = function(ctx: CanvasRenderingContext2D, time: number, pose: Pose, variant: number): void {
	const p = variant === 1 ? mint : variant === 2 ? raspberry : strawberry;
	const charging = pose === 'charge';
	const defeated = pose === 'defeat';
	const hurt = pose === 'hurt';
	const sway = Math.sin(time * 3.3);
	const pulse = Math.sin(time * 19);
	const path = function(data: string, color: string, weight = 0, edge = ink) {
		shape(ctx, data, color, weight, edge);
	};
	const oval = function(x: number, y: number, rx: number, ry: number, color: string, weight = 0, tilt = 0) {
		ctx.beginPath();
		ctx.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2);
		ctx.fillStyle = color;
		ctx.fill();
		if (weight) {
			ctx.strokeStyle = ink;
			ctx.lineWidth = weight;
			ctx.stroke();
		}
	};
	const glint = function(x: number, y: number, radius: number, color: string) {
		ctx.save();
		ctx.translate(x, y);
		ctx.scale(radius, radius);
		path('M0 -1 Q.1 -.12 .8 0 Q.1 .12 0 1 Q-.1 .12 -.8 0 Q-.1 -.12 0 -1', color);
		ctx.restore();
	};
	const joint = function(x: number, y: number) {
		oval(x, y, 24, 24, metal, 4);
		oval(x - 2, y - 2, 16, 16, silver, 3);
		oval(x - 3, y - 1, 9, 9, ink);
		oval(x - 4, y - 2, 5, 5, p.accent);
	};

	ctx.save();
	ctx.lineJoin = 'round';
	ctx.lineCap = 'round';

	// Suspension and twin soda-fountain engines.
	for (const side of [-1, 1]) {
		ctx.save();
		ctx.translate(6 + side * 45, 103 + side * sway * 3);
		ctx.rotate(side * -.19);
		ctx.scale(1, defeated ? .4 + .12 * pulse : 1 + Math.sin(31 * time + side) * .08);
		path('M-18 11 Q-36 35 0 76 Q30 33 17 11', p.accent, 3);
		path('M-14 12 Q-15 35 -9 41 L-8 32 L1 61 L10 35 L13 41 Q19 22 14 11', white);
		path('M-21 -13 L21 -13 L28 11 Q0 23 -28 11 Z', metal, 4);
		path('M-18 -11 L-11 -11 L-16 12 L-25 9Z', silver);
		path('M-27 2 Q0 13 27 2', '', 3);
		ctx.restore();
	}

	// Far arm. During wind-up the candy inside the muzzle is fixed at (-145, 0).
	ctx.save();
	ctx.translate(-145, charging ? 0 : defeated ? 49 : 10 + 8 * sway);
	ctx.rotate(defeated ? -.58 : hurt ? .22 : charging ? 0 : -.13 + .08 * sway);
	path('M45 -14 L87 6 L96 45 L25 13 Z', silver, 5);
	oval(51, -7, 34, 37, p.shade, 5);
	path('M0 -35 Q37 -39 52 -25 Q63 0 52 25 Q30 37 0 35', p.shell, 4);
	path('M0 12 L54 8 L51 24 Q27 36 0 32', p.shade);
	path('M10 -27 L36 -26 M14 -19 L30 -18', '', 4, p.light);
	oval(4, 0, 24, 37, gold, 4);
	oval(-1, 0, 21, 36, p.icing, 3);
	oval(-2, 0, 16, 29, ink);
	ctx.scale(charging ? 1.22 + .11 * pulse : .84, charging ? 1.15 : .84);
	oval(0, 0, 14, 22, charging ? white : p.accent, 2);
	path('M0 0 Q12 1 12 10 L6 19 Q8 8 0 0 M0 0 Q-7 6 -4 20 Q-13 13 -13 6 Q-9 8 0 0 M0 0 Q-13 -1 -11 -11 L-5 -19 Q-8 -10 0 0 M0 0 Q9 -6 5 -20 Q14 -11 12 -4 Q8 -5 0 0', p.shell);
	if (charging) {
		const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
		glow.addColorStop(0, white);
		glow.addColorStop(1, '#ffed6b00');
		ctx.fillStyle = glow;
		ctx.fillRect(-26, -26, 52, 52);
		glint(0, 0, 23 + 4 * pulse, white);
	}
	ctx.restore();

	// Segmented waist and enamel heart-shaped power core.
	oval(1, 48, 86, 74, p.shade, 5);
	path('M-74 11 Q-104 82 -41 105 Q8 119 48 88 Q77 69 68 4 Z', p.shell, 4);
	path('M-76 64 Q-53 87 8 75 L9 91 Q-50 108 -70 82 Z', p.icing, 3);
	path('M-40 4 L5 6 L-4 72 L-34 72 Z', gold, 3);
	path('M-44 59 C-78 35 -60 15 -42 29 C-18 6 2 34 -44 59Z', p.accent, 4);
	oval(-51, 33, 5, 3, white, 0, -.5);
	oval(-6, 40, 5, 7, ink);
	oval(9, 39, 5, 7, ink);
	oval(24, 37, 5, 7, ink);
	oval(-18, 2, 77, 24, p.trim, 4);
	oval(-21, -4, 76, 23, p.accent, 3);
	path('M-78 5 Q-45 18 -13 10', '', 5, white);

	// Near shoulder, elbow and telescoping pistons.
	ctx.save();
	ctx.translate(86, 22);
	ctx.rotate(defeated ? .3 : -.04 + .1 * sway);
	oval(0, 0, 43, 45, p.shade, 5);
	oval(-3, -7, 37, 34, p.shell, 3);
	oval(13, -17, 11, 6, p.light, 0, .68);
	path('M17 5 L43 -6 L69 38 L36 53 Z', metal, 4);
	path('M23 11 L46 -1 L51 7 L28 19 Z M32 26 L56 15 L61 23 L37 35 Z', silver, 3);
	joint(53, 40);
	ctx.restore();

	// Bubble helmet, earpiece and frosting.
	ctx.save();
	ctx.translate(-6 + (hurt ? 7 : 0), -61 + (defeated ? 20 : charging ? 5 : 2 * sway));
	ctx.rotate(defeated ? -.2 : hurt ? .18 : charging ? -.07 : .05 * sway);
	oval(-3, 0, 97, 76, p.shade, 5);
	path('M-98 4 Q-99 -67 -18 -73 Q66 -80 83 -27 Q88 35 24 57 Q-77 81 -98 4Z', p.shell);
	path('M-90 -15 Q-74 -67 -18 -65 Q-44 -45 -44 -29 Q-75 -28 -90 -15Z', p.light);
	oval(77, 7, 28, 39, gold, 4, .21);
	oval(85, 9, 23, 34, p.icing, 3, .21);
	oval(87, 11, 16, 27, p.trim, 3, .21);
	oval(89, 9, 10, 19, p.accent, 2, .21);
	oval(89, 1, 5, 9, white, 0, .21);
	path('M-91 -32 Q-79 -68 -32 -73 Q39 -93 79 -37 Q88 -21 76 -19 Q66 -16 65 -27 C55 -40 59 -6 43 -11 C30 -13 48 -42 25 -39 Q-1 -34 -28 -43 C-60 -54 -51 -33 -65 -36 Q-78 -42 -81 -30 Q-89 -20 -91 -32Z', p.drip, 4);
	path('M-87 -32 Q-71 -69 -23 -72 Q40 -87 79 -33 Q82 -24 74 -28 Q59 -43 54 -27 Q48 -11 44 -26 Q46 -46 21 -44 Q2 -39 -22 -48 Q-45 -55 -58 -46 Q-67 -38 -71 -44 Q-82 -44 -87 -32Z', p.icing);
	path('M-56 -56 Q-26 -74 7 -66', '', 5, white);
	for (const [x, y, angle] of [[-67, -50, .6], [-28, -56, -.8], [20, -59, .9], [57, -41, -.4]] as const) {
		oval(x, y, 6, 2.5, x > 0 ? p.accent : gold, 1.5, angle);
	}

	ctx.save();
	ctx.translate(-4, -71);
	ctx.rotate(.09 * Math.sin(6 * time));
	if (p === mint) {
		path('M-21 0 L-27 -40 L24 -49 L31 -5 Z', '#5d2333', 4);
		path('M-16 -1 L-22 -37 L22 -44 L26 -6 Z', '#aa563c', 2);
		path('M-2 -4 L-7 -40 M12 -6 L7 -42 M-19 -18 L24 -25', '', 3);
		path('M-19 -25 L-20 -35 L-14 -36 M-2 -31 L-3 -38 L3 -39 M14 -33 L13 -40 L17 -41', '', 3, '#ffd58d');
	} else if (p === raspberry) {
		path('M0 -20 Q-5 -47 -37 -42 Q-34 -21 0 -15 Q23 -8 34 -40 Q10 -45 0 -20Z', '#81ee8d', 3);
		for (const [x, y] of [[0, -24], [-14, -17], [14, -17], [-7, -6], [8, -5]] as const) {
			oval(x, y, 11, 11, '#ed2264', 3);
			oval(x - 3, y - 3, 4, 3, '#ffd2ce');
		}
	} else {
		path('M-1 -13 Q-2 -45 27 -48', '', 5);
		path('M8 -35 Q-21 -53 -33 -33 Q-14 -21 8 -35Z', '#8bea6b', 3);
		oval(0, -11, 19, 18, '#bc0841', 4);
		oval(-3, -14, 15, 13, '#ff3b47');
		oval(-8, -18, 7, 4, white, 0, -.65);
	}
	ctx.restore();

	// The far eye is narrower to keep the gaze aimed toward the heroine.
	path('M-92 -16 Q-91 -31 -71 -29 Q-27 -23 14 -31 C61 -40 49 20 22 24 Q-12 26 -41 22 Q-92 31 -92 -16Z', ink, 3);
	path('M-70 -25 L-57 -24 L-77 18 L-85 10 Z M-51 -23 L-45 -23 L-65 19 L-71 20 Z M19 -28 L33 -25 L10 21 L-4 21 Z', metal);
	for (const side of [-1, 1]) {
		ctx.save();
		ctx.translate(side < 0 ? -66 : -12, -2);
		ctx.scale(side < 0 ? -.75 : 1, 1);
		if (defeated) {
			ctx.rotate(time * 7);
			path('M0 0 Q2 -6 5 0 C9 8 -7 11 -10 1 C-14 -14 13 -20 15 -2 Q16 12 2 17', '', 4, p.eyes);
		} else if (hurt) {
			path('M-8 -16 L13 13 M-10 13 L15 -16', '', 7, p.eyes);
		} else if (p === raspberry && side === 1 && !charging) {
			path('M-18 6 Q-5 -6 16 -9 M-18 6 Q-7 3 12 10', '', 5, p.eyes);
		} else {
			ctx.scale(1, charging ? .76 + pulse * .1 : 1);
			if (p === mint && side === 1 && !charging) ctx.rotate(.27 + sway * .1);
			path('M-20 -1 Q-2 0 19 -18 C25 11 -5 28 -20 -1Z', p.eyes);
			oval(-4, 6, 4, 6, ink);
			path('M-20 -4 Q1 -7 21 -22', '', 4, p.eyes);
			oval(10, -2, 4, 3, white);
		}
		ctx.restore();
	}
	if (defeated || hurt) {
		oval(-35, 41, defeated ? 11 : 16, 13, ink);
		oval(-35, 47, defeated ? 7 : 11, 5, '#ff7186');
	} else if (p === mint) {
		path('M-70 31 Q-39 40 8 26 Q-2 42 -35 44 Q-58 44 -70 31Z', ink, 3);
		path('M-17 33 L-10 48 L-5 30Z', white, 2);
	} else if (p === raspberry) {
		path('M-68 31 Q-38 38 -1 28 Q-16 60 -32 59 Q-54 59 -68 31Z', ink, 2);
		path('M-49 50 Q-34 39 -15 45 Q-30 64 -49 50Z', '#ff789a');
		path('M-57 34 L-49 45 L-43 35Z M-27 34 L-18 43 L-13 32Z', white);
	} else {
		path('M-73 30 Q-29 46 14 28 Q-4 53 -35 55 Q-59 54 -73 30Z', white, 4);
		path('M-62 42 Q-29 51 5 38 M-53 37 L-48 50 M-32 39 L-31 54 M-12 37 L-15 49', '', 2.5);
	}
	oval(33, 30, 8, 4, p.light, 0, -.42);
	glint(67, -6, 10, white);
	ctx.restore();

	// The cone is coupled to the elbow. Swing the point down after a hit.
	ctx.save();
	ctx.translate(100 + 6 * sway, defeated || hurt ? 67 : 74 + 5 * sway);
	ctx.rotate(defeated ? -.27 : hurt ? .12 : charging ? .77 : .52 + .09 * sway);
	path('M-37 -12 Q-29 -53 13 -49 Q49 -42 40 8 Z', p.shade, 5);
	path('M-29 -12 Q-17 -54 23 -37 L17 -5Z', p.shell);
	oval(-6, -32, 15, 5, p.light, 0, -.23);
	path('M-41 -13 L-36 23 Q0 38 40 20 L43 -15 Q7 -1 -41 -13Z', p.accent, 4);
	path('M21 -8 L40 -12 L37 18 L15 23Z', p.trim);
	path('M-24 -6 L-5 -4 L-8 23 L-23 21Z', white);
	oval(1, 23, 39, 15, gold, 4);
	path('M-33 23 L-3 115 Q0 122 3 115 L34 23Z', '#dc7536', 4);
	path('M-31 25 L0 114 Q19 58 15 25Z', '#ffbf56');
	path('M-18 67 L23 49 M-12 86 L16 70 M-5 103 L9 90 M-23 47 L18 68 M-17 67 L12 86 M-10 87 L5 100', '', 3, '#99402e');
	path('M-38 29 C-46 12 -20 -9 -3 4 Q26 -6 34 16 Q52 27 32 43 Q17 47 14 38 Q-3 57 -17 39 Q-36 51 -38 29Z', p.icing, 4);
	path('M-35 28 Q-22 42 -15 26 Q2 44 14 25 Q33 38 37 24 Q39 47 14 36 Q-3 53 -17 36 Q-34 47 -35 28Z', p.drip);
	oval(-14, 14, 13, 5, white, 0, -.44);
	oval(9, 16, 5, 2, p.shell, 0, .6);
	oval(-25, 26, 5, 2, p.accent, 0, .4);
	ctx.restore();

	if (defeated) {
		for (let i = 0; i < 3; i++) {
			const phase = time * 4 + i * Math.PI * 2 / 3;
			glint(Math.sin(phase) * 120, -111 + Math.cos(phase) * 29, 15 + 5 * Math.cos(phase), '#ffec73');
		}
	}
	ctx.restore();
};
