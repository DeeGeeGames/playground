export type Kind = 'dummy' | 'slime' | 'wolf' | 'witch' | 'king';

const ink = '#0d0923';
const gold = '#ffba42';
const glint = '#fff3a3';
const brass = '#b95525';
const ember = '#fd2849';
const frost = '#a9ecff';
const ivory = '#fff8e8';
const { sin, cos, round } = Math;

// Fill horizontal runs so even rotating edges stay on the game's pixel grid.
const brush = function(ctx: CanvasRenderingContext2D, flash: boolean, x = 0, y = 0, angle = 0, sx = 1, sy = 1) {
	const c = cos(angle);
	const s = sin(angle);
	const poly = function(color: string, ...coords: number[]) {
		const corners: [number, number][] = [];
		let top = Infinity;
		let bottom = -Infinity;
		for (let i = 0; i < coords.length; i += 2) {
			const u = (coords[i] ?? 0) * sx;
			const v = (coords[i + 1] ?? 0) * sy;
			const py = round(y + s*u + c*v);
			corners.push([round(x + c*u - s*v), py]);
			top = Math.min(top, py);
			bottom = Math.max(bottom, py);
		}
		const ends: number[] = [];
		ctx.fillStyle = flash && color !== ink ? ivory : color;
		for (let row = top; row < bottom; ++row) {
			let last = corners.at(-1);
			ends.length = 0;
			for (const next of corners) {
				if (last && (last[1] > row) !== (next[1] > row)) {
					ends.push(round(last[0] + (next[0] - last[0]) * (row + .5 - last[1]) / (next[1] - last[1])));
				}
				last = next;
			}
			if (ends.length > 2) ends.sort((a, b) => a - b);
			for (let i = 1; i < ends.length; i += 2) {
				const left = ends[i - 1];
				const right = ends[i];
				if (left !== undefined && right !== undefined && left !== right) ctx.fillRect(left, row, right - left, 1);
			}
		}
	};
	const at = function(dx: number, dy: number, rotation = 0, scaleX = 1, scaleY = 1): Brush {
		return brush(ctx, flash, x + dx, y + dy, rotation, scaleX, scaleY);
	};
	return { at, poly };
};

interface Brush {
	poly(color: string, ...coords: number[]): void;
	at(dx: number, dy: number, rotation?: number, scaleX?: number, scaleY?: number): Brush;
}

interface Pose {
	time: number;
	move: number;
	ready: number;
	snap: number;
	recoil: number;
	bow: number;
	eye: string;
	follow: number;
	strike: number;
	casting: boolean;
	rage: boolean;
}

const slime = function(root: Brush, { time, move, ready, snap, recoil, bow, eye }: Pose) {
	const jump = Math.max(0, sin(time*11)) * move;
	const squash = .08*sin(time*6) + .32*ready - .26*snap - .2*jump + bow*.34;
	const { poly: p } = root.at(5*ready - 14*snap + recoil, -8*jump, 0, 1 + squash*.43 + snap*.5, 1 - squash);
	p(ink, -19,0, -20,-5, -16,-12, -15,-20, -10,-25, -3,-27, 5,-26, 13,-21, 17,-10, 22,-6, 23,-2, 18,0);
	p('#6b1db2', -18,-2, -18,-5, -14,-12, -13,-19, -8,-24, 3,-25, 11,-20, 16,-8, 20,-6, 21,-3, 16,-2);
	p('#bb3ce0', -17,-4, -13,-15, -13,-19, -8,-24, 2,-25, 11,-20, 14,-12, 7,-15, 3,-10, -7,-7);
	p('#f284ff', -13,-16, -12,-21, -6,-25, 2,-25, 7,-22, 0,-23, -7,-21);
	p('#ffecff', -9,-21, -6,-24, -2,-24, -3,-22);
	p('#d36aff', 12,-11, 16,-8, 14,-6, 12,-7);
	p('#af41db', 2,-2, 7,-7, 13,-3, 7,-4);
	p('#f49bff', 16,-7, 20,-6, 21,-4, 18,-5);
	// Small horns tilt with the jelly.
	for (const x of [-11, 5]) {
		const { poly: horn } = root.at(x*(1 + squash*.43 + snap*.5) + 5*ready - 14*snap + recoil, -22*(1-squash)-8*jump, -.25*snap);
		horn(ink, -3,3, -3,-2, 4,-11, 3,-4, 5,0, 3,2);
		horn('#ff9766', -2,1, -2,-2, 2,-8, 2,-3, 4,0, 2,-1);
		horn(glint, -2,-2, 2,-8, 1,-4);
	}
	p(ink, -15,-17, -9,-14, -9,-10, -13,-11);
	p(ink, -7,-14, 4,-19, 2,-12, -5,-10);
	p(eye, -14,-16, -10,-14, -10,-12, -13,-12);
	p(eye, -5,-14, 2,-17, 1,-13, -4,-12);
	const gap = 2 + ready*3 + snap*3;
	p(ink, -15,-10, -10,-8, -4,-8, 5,-11, 2,-6+gap*.4, -7,-6+gap, -14,-6+gap*.5);
	p('#ef3577', -11,-5+gap*.45, -3,-6+gap*.35, -7,-6+gap);
	for (const x of [-13, -9, -4, 0]) {
		const y = x === 0 || x === -13 ? -9 : -8;
		p(ivory, x,y, x+3,y, x+1,y+gap*.55+1);
	}
};

const dummy = function(root: Brush, { time, ready, snap, recoil, bow, eye, follow }: Pose) {
	const { poly: p } = root;
	p(ink, -13,0, -13,-4, -5,-9, -5,-31, 5,-31, 5,-9, 13,-4, 13,0);
	p('#87403a', -11,-2, -4,-8, -4,-21, 4,-21, 4,-8, 11,-2);
	p('#ec9a50', -11,-2, -4,-8, -4,-18, -2,-18, -2,-6);
	p('#411e30', 0,-2, 2,-9, 9,-2);
	const x = ready*3 - snap*4 + recoil + sin(time*2)*.7;
	const y = bow*4;
	const { poly: body } = root.at(x, y, x*.035);
	body(ink, -18,-25, -18,-33, 21,-33, 21,-25);
	body('#a35836', -16,-27, -16,-31, 19,-31, 19,-27);
	body('#ffce7a', -16,-30, -16,-32, 19,-32, 19,-31);
	body('#d38d3e', 17,-34, 27,-36, 22,-31, 28,-31, 21,-28, 25,-25, 17,-26);
	body(glint, 17,-30, 24,-35, 18,-32);
	body(ink, -10,-36, 11,-36, 12,-28, 8,-16, -8,-16, -12,-28);
	body('#c97b36', -9,-35, 9,-35, 10,-25, 7,-17, -7,-17, -10,-27);
	body('#653130', -9,-34, 7,-34, 10,-28, 7,-20, -7,-20, -10,-26);
	body('#efaf50', -9,-19, -6,-21, 4,-20, 9,-14, 5,-15, 5,-11, 0,-15, -4,-11, -4,-16, -11,-13);
	body('#843a2a', -10,-20, 8,-20, 9,-17, -10,-17);
	// Painted target on the leather chest.
	for (const [r, color] of [[8, ink], [7, ivory], [5, '#e83239'], [3, ivory], [2, '#e83239']] as const) {
		body(color, -3-r,-27, -3-r*.7,-27-r*.7, -3,-27-r, -3+r*.7,-27-r*.7, -3+r,-27, -3+r*.7,-27+r*.7, -3,-27+r, -3-r*.7,-27+r*.7);
	}
	body(ink, -12,-34, -14,-42, -11,-50, -7,-52, 3,-52, 8,-49, 11,-36, 6,-33);
	body('#71738c', -11,-36, -12,-43, -10,-49, -7,-50, 3,-50, 7,-48, 9,-36);
	body('#b8c1cf', -10,-37, -12,-43, -10,-49, 0,-50, -2,-37);
	body(frost, -11,-47, -9,-50, 3,-51, 6,-49, -6,-49);
	body('#333055', 2,-49, 6,-47, 8,-38, 2,-37);
	body(ink, -14,-45, 2,-46, 2,-39, -13,-39);
	body(eye, -11,-44, -9,-43, -9,-41, -11,-41);
	body(eye, -5,-43, -2,-45, -3,-41, -5,-41);
	body(brass, 3,-45, 7,-45, 7,-41, 3,-41);
	body(gold, 3,-45, 6,-45, 6,-43, 3,-43);
	body(gold, 6,-37, 14,-40, 10,-36, 16,-35, 11,-32, 7,-34);
	const { poly: sword } = root.at(x-14+snap*4, y-28 - ready*6, .56 + ready*1.37 - snap*.56 + .28*bow - .44*follow);
	sword(ink, -44,-1, -40,-5, -11,-5, -12,-10, -5,-9, -5,-3, 8,-3, 8,3, -5,3, -5,9, -12,10, -11,5, -40,5, -44,1);
	sword('#a24e35', -43,0, -39,-3, -6,-3, -6,3, -39,3);
	sword('#ffcb71', -42,0, -39,-3, -8,-3, -8,-2, -37,-1);
	sword('#e48e46', -36,1, -20,-1, -11,1, -23,1, -31,2);
	sword(brass, -10,-8, -7,-8, -7,8, -10,8);
	sword(gold, -10,-8, -7,-8, -7,-6, -9,6);
	sword('#dd9155', -4,-4, 3,-4, 5,3, -3,4);
	sword(glint, -4,-4, 3,-4, 4,-2, -4,-2);
};

const wolf = function(root: Brush, { time, move, ready, snap, recoil, bow, eye }: Pose) {
	const blue = '#4260b4';
	const navy = '#252756';
	const sky = '#77b8ef';
	const stride = sin(time*15) * move;
	const tread = cos(time*15) * move;
	const x = 8*ready - 14*snap + recoil;
	const y = 6*ready + bow*8 - Math.abs(stride)*3 + sin(time*4);
	const { poly: fur } = root.at(x, y);
	const { poly: tail } = root.at(x*.5+15, -19+y, sin(time*6)*.2 + .57*snap - .66*ready);
	tail(ink, -4,2, 1,-9, 13,-11, 22,-21, 21,-14, 29,-19, 25,-7, 17,0, 22,0, 12,3, 6,2, 1,6);
	tail(blue, -2,2, 1,-7, 14,-10, 20,-17, 19,-10, 26,-16, 22,-7, 10,1, 5,0, 1,4);
	tail(sky, 0,-5, 3,-8, 13,-11, 21,-19, 20,-13, 26,-17, 20,-8, 13,-7, 16,-9);
	tail(frost, 12,-10, 21,-19, 17,-12);
	for (const near of [false, true]) {
		const phase = near ? stride : -stride;
		const lift = near ? tread : -tread;
		const offset = near ? 2 : -4;
		const { poly: leg } = root.at(offset+phase*7, -Math.max(0, -lift*6));
		leg(ink, 8,-18+y, 21,-23+y, 24,-10, 22,-5, 23,0, 10,0, 10,-5, 16,-7);
		leg(near ? blue : navy, 10,-18+y, 20,-21+y, 22,-11, 20,-5, 21,-2, 11,-2, 13,-5, 18,-6);
		leg(near ? sky : blue, 11,-2, 12,-5, 18,-7, 13,-4);
		leg(frost, 11,-1, 13,-4, 13,-1);
		const reach = (near ? 29 : 7)*snap;
		const swipe = near ? 9*snap : 2*snap;
		const { poly: paw } = root.at(offset+x*.66-phase*6, -Math.max(0,lift*6)-swipe);
		paw(ink, -20,-22+y+swipe, -6,-20+y+swipe, -11,-8+swipe*.37, -13-reach,-5, -14-reach,0, -27-reach,0, -24-reach,-7, -18,-15+swipe*.37);
		paw(near ? blue : navy, -18,-21+y+swipe, -8,-19+y+swipe, -13,-10+swipe*.37, -15-reach,-5, -15-reach,-2, -25-reach,-2, -23-reach,-6, -16,-13+swipe*.37);
		paw(near ? sky : blue, -21-reach,-5, -15,-12+swipe*.37, -13,-11+swipe*.37, -15-reach,-5, -16-reach,-3);
		for (const toe of [-26,-23,-20]) paw(ivory, toe-reach,0, toe+3-reach,-5, toe+2-reach,-1);
		if (near) break;
		fur(ink, -18,-21, -11,-32, 4,-32, 17,-29, 24-x*.5,-20, 20-x*.5,-12, 7,-15, -8,-11, -11,-8, -11,-12, -16,-12);
		fur(navy, -17,-22, -10,-30, 5,-31, 15,-28, 21-x*.5,-20, 19-x*.5,-14, 8,-17, -8,-13, -15,-14);
		fur(blue, -9,-30, 5,-33, 3,-30, 14,-32, 12,-29, 20,-29, 16,-27, 21,-21, 12,-23, 17,-20, 3,-23, -6,-20);
		fur(sky, -8,-30, 7,-35, 3,-31, 15,-33, 11,-29, 19,-30, 15,-27, 5,-29, -3,-28);
	}
	// Mane and shoulder quills.
	fur(ink, -20,-22, -17,-36, -1,-42, -4,-37, 8,-39, 3,-31, 6,-30, -2,-26, 2,-23, -6,-21, -4,-15, -13,-9, -12,-14, -20,-13);
	fur(blue, -19,-23, -15,-35, -4,-39, -7,-34, 5,-37, 0,-30, 3,-30, -6,-26, -2,-24, -10,-22, -7,-16, -12,-12, -13,-17, -18,-15);
	fur(sky, -15,-33, -3,-40, -7,-34, 5,-37, -1,-32, -8,-30, 0,-29, -10,-25, -7,-23, -13,-22);
	fur(frost, -11,-34, -3,-40, -7,-35, 2,-37, -6,-33);
	fur(sky, -16,-16, -11,-18, -8,-17, -12,-15, -13,-12);
	fur(frost, -10,-18, -8,-17, -10,-16);
	const { poly: head } = root.at(x-20, y-25+bow*5-snap*5, .32*ready - .17*snap - bow*.6);
	head(ink, -12,-7, -12,-19, -2,-13, 12,-21, 7,-9, 11,-6, 7,-3, 12,1, 6,2, 9,6, 1,5, -4,12, -15,11, -12,8, -19,6, -21,0, -14,-2);
	head(blue, -11,-6, -11,-16, -2,-11, 10,-18, 5,-8, 9,-6, 3,-2, 8,0, 2,1, 4,4, -2,3, -8,7, -17,4, -18,1, -12,-1);
	head(sky, -12,-4, -10,-11, -6,-9, 10,-19, 5,-9, 4,-14, -1,-8, -2,-6, -6,-6, -5,-4);
	head('#f55c91', -9,-10, -10,-15, -6,-11);
	head(navy, 0,-8, 7,-15, 4,-8);
	head(frost, -14,0, -11,-4, -6,-3, -7,-1, -12,1, -12,3, -17,3, -16,1);
	head(ink, -21,0, -15,0, -17,4, -20,3);
	head(ink, -10,-3, 0,-7, -4,-1, -9,0);
	head(eye, -9,-3, -2,-5, -5,-2, -8,-1);
	head(frost, -10,-10, -1,-11, 5,-16, 0,-10, -7,-9);
	head(sky, -1,-1, 6,-4, 2,0, 5,1, -2,2);
	head(ivory, -19,0, -17,0, -18,1);
	head(ink, -17,5, -5,2, -3,7, -7,12+snap*3, -17,11+snap*3, -11,8);
	head('#c02757', -13,9+snap*3, -6,5, -7,10+snap*3);
	head(ivory, -15,5, -12,5, -13,9);
	head(ivory, -9,4, -6,3, -8,8);
	head(sky, -15,10+snap*3, -6,9+snap*3, -7,11+snap*3);
};

const spell = function(root: Brush, time: number, size: number, x: number, y: number) {
	const { poly: orb } = root.at(x, y, time*3, size, size);
	orb('#f64487', -1,0, 0,-1.2, 1,0, 0,1.2);
	orb('#fff6d8', -.6,0, 0,-.8, .6,0, 0,.8);
	if (size > 3) {
		for (const sign of [-1, 1]) {
			const { poly: spark } = root.at(x+sign*(size+4)*cos(time*6), y+sign*(size+4)*sin(time*6));
			spark('#ff729f', 0,-2, 2,0, 0,2, -2,0);
		}
	}
};

const witch = function(root: Brush, { time, ready, snap, recoil, bow, eye, strike }: Pose) {
	const wave = sin(time*5);
	const { poly: p } = root.at(recoil+ready*4-snap*5, wave*3+bow*8);
	const dark = '#14335e';
	const jade = '#147979';
	const teal = '#23d5be';
	const mint = '#b9fff2';
	p(ink, -10,-36, 9,-35, 20,-18, 11,-23, 12,-16, 21,-11, 12,-11, 18,-5-wave*2, 5,-9, 0,-5, -12,-4, -6,-12, -18,-9, -13,-20, -18,-17);
	p(dark, -9,-34, 8,-34, 16,-22, 9,-26, 10,-16, 17,-12, 8,-14, 15,-7-wave*2, 5,-11, -7,-6, -3,-15, -15,-11, -10,-22, -14,-21);
	p(jade, -6,-31, 7,-30, 8,-21, 17,-12, 7,-15, 11,-9, 4,-12, -7,-6, 1,-14, -2,-11);
	p(teal, 3,-30, 7,-29, 8,-22, 16,-13, 8,-16, 10,-12, 5,-16);
	p(teal, -10,-28, -7,-29, -11,-17, -9,-18, -15,-11, -12,-20);
	p(gold, -8,-32, -2,-28, 5,-32, -2,-25);
	p(brass, -5,-27, -2,-30, 1,-27, -2,-22);
	p(glint, -4,-27, -2,-29, 0,-27, -2,-24);
	p(ink, -20,-31, -16,-36, -14,-45, -6,-54, 5,-58, 19,-56, 22,-49, 18,-51, 14,-48, 11,-37, 17,-32, 5,-30, -4,-31, -12,-30);
	p(jade, -17,-33, -14,-37, -12,-45, -5,-52, 5,-56, 18,-55, 20,-52, 17,-53, 12,-48, 9,-37, 14,-33, 5,-32, -4,-34, -12,-32);
	p(dark, -10,-45, 1,-51, 12,-52, 7,-45, 7,-39, 10,-34, 2,-36, -3,-34);
	p(teal, -16,-33, -12,-44, -5,-53, 5,-57, 18,-55, 9,-55, 2,-51, -6,-49, -11,-41, -11,-36);
	p(mint, -12,-45, -5,-53, 5,-57, 0,-53, -5,-51);
	p(gold, -14,-34, -10,-44, -3,-49, 3,-45, 8,-34, 1,-35, -9,-34);
	p(ink, -13,-33, -9,-43, -3,-47, 2,-44, 7,-33, 1,-31, -8,-32);
	p(eye, -10,-41, -7,-39, -7,-36, -9,-37);
	p(eye, -4,-39, 1,-42, 0,-38, -3,-36);
	p(teal, 8,-44, 13,-51, 10,-42, 15,-40, 10,-38);
	p(mint, 12,-50, 16,-54, 20,-52, 16,-52);
	p(teal, 4,-37, 8,-34, 14,-33, 8,-32);
	p(mint, 9,-24, 12,-22, 15,-16, 12,-18);
	p(mint, -11,-15, -14,-12, -10,-17);
	p(gold, 1,-25, 6,-26, 3,-24);
	// A pair of floating cuffs close around the spell, then throw it.
	for (const side of [-1, 1]) {
		const { poly: arm } = root.at(-15+ready*8-snap*6+side*4, -25+side*(5 + wave*2 + ready*3));
		arm(ink, -6,-3, -1,-3, 0,-5, 7,-4, 11,2, 0,4, -3,3);
		arm(jade, 0,-3, 5,-3, 8,1, 1,3);
		arm(gold, -1,-3, 1,-3, 2,3, 0,3);
		arm(mint, -5,-2, -2,-2, -1,2, -3,1);
	}
	if (strike < .18) spell(root, time, 2 + 4*(ready+snap), -22+ready*8+snap*6, -25+wave);
};

const king = function(root: Brush, { time, move, ready, snap, recoil, bow, eye, follow, strike, casting, rage }: Pose) {
	const purple = rage ? '#832653' : '#493475';
	const shadow = '#251940';
	const amethyst = rage ? '#ff5c4e' : '#8465be';
	const lilac = rage ? glint : '#d1b6ff';
	const wine = '#770e43';
	const flame = rage ? '#ff9940' : '#ff528a';
	const step = sin(time*9)*move;
	const x = ready*6 - snap*7 + recoil;
	const y = sin(time*3)*1.2 - ready*4 + snap*4 + bow*10 - Math.abs(step)*3;
	const wave = sin(time*6)*4;
	const { poly: plate } = root.at(x, y);
	// Three folds carry the stride into the train of the cloak.
	const cape = plate;
	cape(ink, -13,-56, 21,-56, 38,-30, 57,-27+wave, 46,-22, 55,-14, 33,-17, 40,-6, 15,-9, -25,-2, -17,-27);
	cape(wine, -10,-54, 20,-54, 36,-29, 53,-26+wave, 42,-22, 51,-16, 29,-19, 37,-8, 7,-12, -22,-5, -14,-29);
	cape('#cc1645', 18,-52, 37,-30, 54,-26+wave, 43,-23, 34,-26, 29,-32, 36,-20, 25,-27, 23,-40);
	cape(flame, 20,-54, 37,-30, 54,-26+wave, 41,-27+wave, 31,-33);
	cape('#420b37', 10,-39, 28,-31, 26,-22, 32,-11, 18,-18, -19,-6, 1,-20);
	for (const side of [-1,1]) {
		const { poly: boot } = root.at(13*side+step*6*side, -Math.max(0, -cos(time*9)*side)*move*6);
		boot(ink, -10,-25, 10,-26, 9,-14, 7,-9, 11,0, -16,0, -16,-6, -9,-10, -12,-15);
		boot(purple, -8,-24, 8,-24, 6,-9, 9,-2, -14,-2, -14,-5, -7,-9, -10,-15);
		boot(amethyst, -12,-5, -7,-9, 4,-9, -3,-6);
		boot(shadow, 1,-20, 8,-23, 6,-10, 1,-9, 2,-5, -5,-3, -1,-9);
		boot(brass, -10,-20, 6,-16, 8,-20, 7,-14, 1,-12, -8,-16);
		boot(gold, -10,-20, 0,-17, -6,-16);
		boot(lilac, -14,-5, -7,-9, -4,-9, -10,-5);
	}
	plate(ink, -20,-53, 22,-53, 18,-32, 25,-20, 10,-16, 0,-10, -16,-16, -24,-17, -18,-31);
	plate(purple, -18,-51, 19,-51, 15,-31, 22,-21, 8,-18, 0,-13, -14,-18, -22,-19, -15,-32);
	plate(shadow, -12,-45, 11,-45, 6,-25, 14,-20, 2,-24, -4,-15, -9,-24, -19,-20, -11,-29);
	plate(amethyst, -16,-45, -7,-39, 7,-40, -7,-36, -15,-39);
	plate(amethyst, 15,-33, 22,-21, 12,-23, 18,-23);
	plate(amethyst, 8,-43, 16,-46, 11,-39, 3,-38);
	plate(lilac, 9,-44, 16,-46, 11,-43);
	plate(brass, -20,-24, -13,-20, -18,-20);
	plate(brass, 12,-21, 21,-24, 20,-21);
	plate(gold, 12,-21, 19,-23, 15,-21);
	plate(brass, -17,-32, -4,-28, 16,-33, 17,-30, -4,-24, -18,-29);
	plate(gold, -17,-32, -4,-28, 16,-33, 11,-30, -4,-27);
	plate(gold, -10,-30, -4,-35, 2,-30, -4,-21);
	plate(wine, -8,-30, -4,-33, 0,-30, -4,-24);
	plate(flame, -7,-30, -4,-33, -4,-29, -6,-27);
	plate(gold, -12,-26, -4,-16, 6,-26, -4,-12);
	for (const sign of [-1,1]) {
		const { poly: pauldron } = root.at(x+19*sign, y-50+sign*ready*3, sign*.2, sign);
		pauldron(ink, -11,-4, 0,-13, 2,-19, 7,-12, 19,-20, 16,-9, 21,-11, 17,-2, 19,5, 11,11, -3,10);
		pauldron(purple, -8,-4, 0,-11, 6,-9, 16,-16, 11,-5, 17,-8, 14,-2, 17,4, 10,9, -1,8);
		pauldron(amethyst, 0,-8, 17,-17, 9,-4, 1,-1, 5,-5);
		pauldron(lilac, 3,-9, 17,-17, 10,-11);
		pauldron(brass, 0,6, 11,6, 16,1, 17,6, 11,10, 0,9);
		pauldron(gold, 6,6, 12,6, 16,1, 16,4, 12,8);
		pauldron(shadow, 1,0, 8,-1, 14,-4, 10,4);
		pauldron(lilac, 13,-5, 17,-8, 15,-4);
		pauldron(glint, 12,6, 16,1, 15,4);
	}
	// The oversized weapon rotates about the gauntlet, reaching 85px on impact.
	const angle = casting ? .6 + .54*ready + .2*snap : .6 + .83*ready - .6*snap - .5*follow;
	const hand = root.at(x-23-10*ready, y-31-9*ready, angle + bow*.6);
	const blade = hand.poly;
	if (!casting && strike > .08 && strike < .29) {
		const length = Math.min(1, (strike-.08)/.1, (.29-strike)/.11);
		const trail = root.at(x-23-10*ready, y-31-9*ready, angle, 1, length).poly;
		trail(flame, -55,0, -54,-14, -47,-29, -39,-37, -46,-25, -50,-14, -51,-4);
		trail(lilac, -54,0, -53,-14, -48,-25, -51,-13, -52,-6);
	}
	blade(ink, -55,0, -45,-9, -30,-9, -32,-6, -16,-9, -19,-16, -5,-9, -6,-3, 14,-4, 17,0, 14,4, -6,3, -5,9, -19,16, -16,9, -44,9);
	blade(amethyst, -53,0, -44,-7, -32,-8, -35,-5, -13,-8, -13,7, -44,7);
	blade(shadow, -51,0, -42,-5, -14,-5, -14,1);
	blade(purple, -51,0, -12,0, -15,5, -43,5);
	blade(lilac, -53,0, -45,-8, -32,-8, -35,-7, -44,-6);
	blade(ready > .5 ? glint : flame, -51,0, -39,-2, -37,0, -29,-3, -31,-1, -15,-3, -19,0, -37,2, -40,0);
	blade(brass, -16,-13, -7,-8, -9,0, -7,8, -16,13, -12,1);
	blade(gold, -16,-13, -8,-9, -10,-7, -15,-11, -11,-3);
	blade(gold, -16,13, -11,1, -10,8);
	blade(gold, -18,0, -12,-5, -6,0, -12,5);
	blade(ember, -16,0, -12,-4, -8,0, -12,3);
	blade(brass, -9,-2, 13,-2, 15,0, 13,2, -9,2);
	blade(glint, 9,0, 13,-3, 13,1);
	blade(lilac, -44,7, -31,5, -36,7);
	blade(glint, -15,-1, -11,-4, -11,-2);
	blade(ivory, -50,0, -44,-6, -45,-3);
	for (const sign of [-1,1]) {
		const { poly: fist } = sign < 0 ? hand : root.at(x+22-5*ready, y-29-5*snap, -.2);
		fist(ink, -8,-3, -5,-9, 6,-9, 10,-3, 8,6, 1,10, -6,7);
		fist(purple, -6,-3, -4,-7, 5,-7, 8,-2, 6,5, 1,8, -5,5);
		fist(amethyst, -6,-2, -4,-7, 5,-7, 7,-4, -2,-5);
		fist(shadow, -4,-2, -2,3, 6,0, 5,4, 0,7, -4,4);
		fist(lilac, -5,-3, -4,-7, 4,-7, -2,-6);
		fist(amethyst, -1,-2, 6,-3, 5,-1, 3,0);
		fist(amethyst, -1,1, 6,0, 4,2, 2,3);
		fist(brass, -4,4, 5,4, 2,6);
	}
	if (casting && strike < .18 && ready > 0) spell(root, time, 2 + 8*(ready+snap), -20, -26);
	const { poly: helm } = root.at(x-4+5*ready, y-59+bow*6, .13*ready-.12*snap-bow*.35);
	for (const side of [-1,1]) {
		const { poly: horn } = root.at(x-4+5*ready+side*12, y-61+bow*6, side*.15, side);
		horn(ink, -7,-2, 6,-7, 11,-14, 11,-25, 16,-18, 18,-8, 13,2, 2,7);
		horn(brass, -4,-2, 8,-6, 12,-13, 12,-21, 16,-14, 16,-8, 11,1, 2,5);
		horn(gold, 1,-3, 9,-7, 12,-13, 12,-21, 15,-11, 10,-3, 5,0);
		horn(glint, 8,-7, 12,-13, 12,-21, 14,-13, 12,-9);
		horn(wine, 6,-5, 11,-1, 7,-2);
	}
	helm(ink, -17,-9, -9,-17, 9,-17, 16,-10, 15,3, 18,12, 7,11, -3,16, -17,9);
	helm(purple, -15,-9, 11,-14, 14,-10, 13,4, 15,10, 7,8, -3,13, -15,8);
	helm(amethyst, -15,-10, -6,-8, 11,-12, 5,-6, 0,-4, -7,4, -13,-1);
	helm(ink, -16,-5, -7,-1, 8,-6, 6,5, -5,13, -14,6);
	helm(ember, -16,-4, -9,0, -11,3, -15,2);
	helm(ember, -6,0, 6,-5, 1,2, -5,3);
	helm(eye, -15,-3, -11,0, -13,1, -15,0);
	helm(eye, -5,0, 3,-3, 0,0, -4,2);
	helm(brass, -16,-9, -20,-23, -10,-17, -6,-30, 1,-18, 12,-25, 11,-10, -6,-4);
	helm(gold, -16,-11, -19,-23, -10,-14, -6,-28, 1,-14, 12,-25, 10,-13, -6,-7);
	helm(glint, -10,-13, -6,-29, -4,-25, -7,-16);
	helm(wine, -11,-13, -6,-20, -1,-13, -6,-6);
	helm(flame, -10,-13, -6,-18, -4,-13, -7,-10);
	helm(ivory, -8,-13, -6,-18, -6,-14);
	helm(gold, -13,5, -6,12, 5,4, -5,15);
	helm(glint, -16,-9, -8,-7, -13,-7);
	helm(glint, 0,-14, 12,-25, 6,-17);
	helm(amethyst, 12,-8, 14,-6, 13,5, 10,4);
	helm(lilac, 12,-8, 14,-6, 13,-1);
	helm(shadow, 8,-4, 10,3, 14,9, 6,5);
	helm(glint, -3,9, 5,4, 0,9);
};

const cast = { slime, dummy, witch, wolf, king };
const height = { slime: 34, dummy: 52, witch: 60, wolf: 45, king: 88 };

export const drawMonster = function(ctx: CanvasRenderingContext2D, kind: Kind, time: number, move: number, wind: number, strike: number, hurt: number, stun: number, dead: number, casting = false, rage = false) {
	const swing = Math.min(1, strike / .18);
	const recovery = Math.max(0, (strike - .24)/.76);
	const ready = strike > 0 ? 1-swing*swing : wind;
	const snap = swing*swing*(1-recovery)**2;
	const follow = sin(Math.PI*Math.min(1, Math.max(0, (strike-.18)/.5)));
	const bow = Math.max(Math.min(1, stun*4), dead);
	const recoil = Math.sin(hurt*2.7)*5 + 3*bow;
	const eye = ready > .5 || rage ? ivory : '#ffdf51';
	ctx.save();
	if (dead) {
		ctx.beginPath();
		ctx.rect(-100,-115,200,115);
		ctx.clip();
		ctx.globalAlpha *= 1-dead*dead;
	}
	ctx.translate(0, round(dead*dead*height[kind]*.4));
	const root = brush(ctx, hurt > .68 && dead < .12);
	cast[kind](root, { time, move, ready, snap, recoil, bow, eye, follow, strike, casting, rage });
	if (stun > 0 && !dead) {
		for (let i = 0; i < 3; i++) {
			const phase = time*6 + i*Math.PI*2/3;
			const { poly: star } = root.at(13*cos(phase), -height[kind]*.89+3*sin(phase), time*2);
			star(glint, 0,-4, 1,-1, 4,0, 1,1, 0,4, -1,1, -4,0, -1,-1);
		}
	}
	ctx.restore();
};
