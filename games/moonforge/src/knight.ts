export interface KnightPose {
	time: number;
	cloth: 'none' | 'red' | 'teal';
	armor: 'none' | 'silver' | 'gold';
	move: number;
	swing: number;
	combo: number;
	guard: number;
	parry: number;
	hurt: number;
	dead: number;
}

const steel = {
	0: '#090e27', 1: '#141938', 2: '#28305c', 3: '#464f80', 4: '#777fb3',
	5: '#a8b7e0', 6: '#d4e4ff', 7: '#ffffff', 8: '#78f6ff', 9: '#3386df',
	a: '#52203a', b: '#a04a27', c: '#f18e32', d: '#ffcc5d', e: '#fff8b0',
};
const scarlet = { A: '#450c34', B: '#930e38', C: '#d2183c', D: '#ff3247', E: '#ff8376' };
const teal = { A: '#10234c', B: '#0c5672', C: '#0d9794', D: '#19e6bc', E: '#bdffeb' };

type Palette = Readonly<Record<string, string>>;
const stamp = function(ctx: CanvasRenderingContext2D, colors: Palette, x: number, y: number, rows: readonly string[]) {
	rows.forEach(function(row, v) {
		for (let start = 0; start < row.length;) {
			const token = row.charAt(start);
			let end = start + 1;
			while (row.charAt(end) === token) end++;
			const ink = colors[token];
			if (ink) {
				ctx.fillStyle = ink;
				ctx.fillRect(x + start, y + v, end - start, 1);
			}
			start = end;
		}
	});
};

// The visor, gorget and scarf each move independently of the breastplate.
const helm = [
	'          888888',
	'       888667777788',
	'      89554456777668',
	'     8944444556775558',
	'    8933444445667000078',
	'   89334443345670000008',
	'   82333334567000000008',
	'  8922334ace7000000000',
	'  892234abed05660000078',
	'  8234560bc02445565448',
	'  96700110023455565448',
	' 85000111223444565438',
	'860000011223456666658',
	'80000000134560000000',
	'  0000000000',
];
const core = [
	'     88888888',
	'   892333333388',
	'  89222222222228',
	' 8922211111111128',
	' 9221110000000008',
	'892110000000000008',
	'821110000000000008',
	'821110000000000008',
	'821111000000000008',
	' 8211110000000008',
	' 8221110000000008',
	'  92221111111118',
	'   992222222228',
	'     99999999',
];
const crest = [
	'           DDDDDDEEE7',
	'         DD   CDDDDDE78',
	'        D  DDDCCCDDDDE78',
	'        DDDDDDCCBBCCDDE8',
	'     DDDCCCCCCCCBBABBCD88',
	'    DC   CCCBBBBBBAAABCD8',
	'   D   CCCBDDCCCCBBBAAB8',
	'      CCCDCCBBAAAABBBAA8',
	'     CCCDCBBAABBBBAAAB8',
	'    DCCDCCBAABBAAABB0de7',
	'   DCCDCCBAABBA    0acdd',
	'  ECDDCBBAABB0     0aa',
	' EDCBBBAAABB0',
	'DCBBBAAABBB0',
	'D BBAAABBA0',
	' BBAAABBA0',
	' BBAAABA',
	'  BAA A',
	'  BBA',
	'   BBA',
	'     BB',
];
const mantle = [
	'     BCCDDCCBAAABCCDE',
	'   BCDCBABCCDDAABBBE',
	'  DCCBAABCCaedABCCCDDE',
	' BCBAACCCCBbcBBBAABDE',
	'BAAABBBBAAAaAAABBCCB',
	' AAAA        000AAA',
];
const coat = [
	'  00000000000',
	' 0AABCBBBCCDD0',
	' 0ABCCBCCDDED0',
	' 0ABBBCCDDED0',
	' 0AABCCBCDDC0',
	'  0AABBBCCC0',
	'  0aabbabeda0',
	' 0abbbbaadca0',
	' 0AABCCBADDCA0',
	'0AABCDBBADDCD0',
	'0ABCDCBBAADDCC0',
	' 0bcccbb0abccc0',
	'  000000  0000',
];
const plate = [
	'  00000000000',
	' 01223bde56770',
	' 01223ba457678',
	' 0122344577658',
	' 0123444566548',
	'  01233345548',
	'  0aabbabeda0',
	' 0abbbbaadca0',
	' 0123445045580',
	'01234565034568',
	'92334556033458',
	' 06555670a3458',
	'  000000  0000',
];
const buckler = [
	'     0de0',
	'   0de77ed0',
	' 0deedcccded0',
	'0edcb9889abcde0',
	'9ca98566653abd8',
	'9ba83355643abd8',
	'9ba80ee0243abd8',
	'9ba8ed02303abd8',
	'9ba8ed024e3abd8',
	'9ba80deee03abd8',
	' 9ba30dc03abd8',
	' 9ca432223abc8',
	'  9ba4323abc8',
	'   9ba33abc8',
	'    9baabc8',
	'     9bbc8',
	'      9c8',
	'       0',
];
const blade = [
	'             0a',
	'              0d',
	'              0e0',
	'              0ea0000000000000000000000000000000',
	'   00  0000000acde777777777777777777777777777777777',
	'  0ed0acbcbcbacdeec5666666666666666666666666666677777',
	'  0cb0babababaacdc344445555555555555555555555577778',
	'   00  0000000aba0009999999999999999999999888888',
	'              0da',
	'              0d',
	'             0a',
];

const round = Math.round;
const sin = Math.sin;
const smooth = function(t: number) {
	const f = Math.max(0, Math.min(1, t));
	return f * f * (3 - 2 * f);
};

const surface = function(width: number, height: number) {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	return canvas.getContext('2d');
};

const clothMotion = function(ctx: CanvasRenderingContext2D, c: typeof scarlet, t: number, speed: number) {
	// Two hems travel out of phase so the underside shows as the cape lifts.
	for (let i = 0; i < 42; i++) {
		const f = i / 42;
		const wave = sin(10 * f - 4 * t);
		const top = round(f * (4 + 4 * wave - 7 * speed));
		const end = round(13 + f * (6 - 12 * speed + 4 * sin(10 * f - 4 * t + 1.8)));
		const seam = round(top + (end - top) * (.48 + .2 * wave));
		const x = -i - 4;
		const band = function(y: number, bottom: number, color: string) {
			ctx.fillStyle = color;
			ctx.fillRect(x, y, 1, bottom - y);
		};
		if (i < 38) {
			band(top, end, '#0b0c28');
			band(top + 1, end - 1, c.A);
			if (i < 33) {
				band(seam, end - 2, wave > .65 ? c.C : c.B);
				if (i > 15) band(end - 3, end - 2, steel.c);
				if (i === 27 || i === 29) band(end - 5, end - 4, steel.c);
				if (i === 28) band(end - 6, end - 3, steel.d);
			}
		}
		if (i < 41) {
			const fold = Math.min(seam, top + round(3 + 2 * f + wave));
			band(top, fold + 1, c.A);
			band(top, fold, wave > -.2 ? c.C : c.B);
			band(top, top + 1, wave > -.2 ? c.D : c.C);
			if (i > 30 && i < 40) band(fold - 1, fold, steel.c);
		}
	}
};

const drawLeg = function(ctx: CanvasRenderingContext2D, colors: Palette, side: number, phase: number, move: number, plated: boolean, kneel: number) {
	const x = round(side * (6 * (1 - Math.abs(move)) + 9 * sin(phase) * move) + kneel * 3);
	const y = -round(Math.max(0, Math.cos(phase) * side) * Math.abs(move) * 5);
	const kneeX = round((x + side * 4) * .5 + 2 + kneel * 3);
	const kneeY = round(-10 + y * .5 + kneel * 7);
	for (let row = -15; row < y; row++) {
		const shift = row < kneeY
			? (side * 4 - kneeX) * (kneeY - row) / (15 + kneeY)
			: (x - kneeX) * (row - kneeY) / (y - kneeY);
		const shin = kneeX + round(shift);
		ctx.fillStyle = steel[0];
		ctx.fillRect(shin - 3, row, 6, 1);
		ctx.fillStyle = plated ? steel[4] : steel[2];
		ctx.fillRect(shin, row, 2, 1);
	}
	stamp(ctx, colors, x - 4, y - 5, plated ? [
		' 0234560', '923444560', '923345678', '834556668', '000000000',
	] : [
		' 0aabbb0', ' 0aabab00', '92111123b0', '9211111223', '0000000000',
	]);
	stamp(ctx, colors, kneeX - 4, kneeY - 3, plated ? [
		'  00000', ' 9345670', '92345678', '92344568', ' 0bc34c0', '   0bc0',
	] : [
		' 00000', '9222320', '9222228', ' 921228', '  0000',
	]);
};

const drawHead = function(ctx: CanvasRenderingContext2D, pose: KnightPose, colors: Palette) {
	const { time, armor, dead } = pose;
	const plated = armor !== 'none';
	if (plated) {
		for (let i = 0; i < crest.length; i++) {
			const row = crest[i];
			if (!row) continue;
			for (let j = 0; j < row.length; j++) {
				const color = colors[row.charAt(j)];
				if (!color) continue;
				const f = (23 - j) / 23;
				const offset = round(f * (3 * sin(4.5 * time - 6 * f) - 6 * Math.abs(pose.move)));
				ctx.fillStyle = color;
				ctx.fillRect(j - 25, i - 25 + offset, 1, 1);
			}
		}
		stamp(ctx, colors, -11, -15, helm);
		if (armor === 'gold') stamp(ctx, colors, -12, -13, [
			'e', ' edd', ' deeed', '  bddeed', '  eebdeed', '    abccde', '     edbc', '       ba',
		]);
	} else {
		stamp(ctx, colors, -7, -14, core);
	}
	const shut = time % 3.8 > 3.69 || dead > .28;
	const eyes = plated ? 'c  c' : 'd   d';
	const x = plated ? 6 : 3;
	const y = plated ? -10 : -9;
	stamp(ctx, colors, x, y, shut ? [' ', eyes] : [eyes, plated ? 'e  e' : 'e   e', eyes]);
};

let sword: CanvasRenderingContext2D | null = null;
const drawWeapon = function(ctx: CanvasRenderingContext2D, pose: KnightPose, colors: Palette, lift: number, cut: number, extend: number) {
	const { combo, time, guard, parry, swing, dead } = pose;
	const up = combo === 1;
	const heavy = combo === 2;
	const ready = .56 + .04 * sin(time * 2.4) - guard * 1.8 - parry * .3 * (1 - lift) - .56 * smooth(dead / .66);
	const raised = up ? .36 : heavy ? -2.15 : -1.65;
	const through = up ? -1.58 : .42;
	const angle = ready + (raised - ready) * lift + (through - raised) * cut;
	const x = round(13 + extend * 5 - 4 * (lift - cut) - guard * 6);
	const y = round(7 - (up ? 2 : 9) * (lift - cut) - 4 * cut + dead * 4);
	stamp(ctx, colors, 5, 2, [' 0000', '945678', '934458', ' 02348', '  0bc0']);
	ctx.fillStyle = steel[0];
	ctx.fillRect(8, y - 2, Math.max(4, x - 6), 5);
	ctx.fillRect(8, Math.min(y, 6), 5, Math.abs(y - 6));
	ctx.fillStyle = steel[4];
	ctx.fillRect(9, y - 1, Math.max(2, x - 9), 2);
	ctx.save();
	ctx.translate(x, y);
	const trail = smooth((swing - .18) / .12) * (1 - smooth((swing - .45) / .24));
	if (trail > 0) {
		const from = angle + (raised - angle) * trail;
		const band = function(radius: number, width: number, ink: string) {
			ctx.beginPath();
			ctx.arc(0, 0, radius, from, angle, up);
			// Taper the arc back to the blade tip at the beginning of the cut.
			for (let step = 0; step <= 12; step++) {
				const t = step / 12;
				const a = angle + (from - angle) * t;
				const r = radius - width * (1 - t * t);
				ctx.lineTo(r * Math.cos(a), r * sin(a));
			}
			ctx.fillStyle = ink;
			ctx.fill();
		};
		ctx.globalAlpha = trail;
		ctx.save();
		ctx.scale(.71 + .29 * extend, .71 + .29 * extend);
		band(43, 25, heavy ? '#ff883c7a' : '#428aff85');
		band(44, 8, heavy ? '#ffcb54ed' : '#5eefffee');
		band(44, 3, '#fffddb');
		ctx.restore();
		ctx.globalAlpha = 1;
	}
	ctx.rotate(angle);
	ctx.scale(.71 + .29 * extend, 1);
	if (!sword) {
		sword = surface(54, 11);
		if (sword) stamp(sword, steel, 0, 0, blade);
	}
	ctx.imageSmoothingEnabled = false;
	if (sword) ctx.drawImage(sword.canvas, -9, -5);
	ctx.restore();
	stamp(ctx, colors, x - 3, y - 3, [
		' 00000', '9345670', '9234658', '9234358', ' 023230', '  0000',
	]);
};

const drawShield = function(ctx: CanvasRenderingContext2D, pose: KnightPose, colors: Palette, extend: number, bob: number) {
	const { guard, parry, dead } = pose;
	const block = Math.max(guard, parry);
	const x = round(-9 + block * 24 + parry * 3 - 4 * extend);
	const y = round(11 - 6 * block - 2 * parry + bob - 5 * dead);
	if (x > 0) {
		stamp(ctx, colors, -4, 4, [
			' 00000000', ' 233445670', '1223344568', '1122333448', ' 112223338', '  0000000',
		]);
		stamp(ctx, colors, 3, round(y * .5 + 1), [
			'    00000000', '  0bde4455670', ' 0bc345666788', '0ab3344456448', ' 022233344330', '   000000000',
		]);
	}
	stamp(ctx, colors, -10 + round(4 * block), 2, [
		'  000000', ' 94567760', '9234455678', '8233444568', '0bcdcccb00',
	]);
	if (parry > 0) {
		ctx.save();
		ctx.globalAlpha = parry;
		ctx.translate(11, y);
		ctx.strokeStyle = '#fff8ba';
		ctx.lineWidth = 3;
		ctx.beginPath();
		ctx.arc(0, 0, 18 + 6 * (1 - parry), -1.42, 1.42);
		ctx.stroke();
		ctx.restore();
	}
	stamp(ctx, colors, x - 7, y - 9, buckler);
};

const render = function(ctx: CanvasRenderingContext2D, pose: KnightPose) {
	const { time, cloth, armor, move, swing, guard, hurt, dead } = pose;
	const plated = armor !== 'none';
	const speed = Math.abs(move);
	const dye = cloth === 'teal' ? teal : scarlet;
	const colors = armor === 'gold'
		? { ...steel, ...dye, 3: '#644044', 4: '#c46b34', 5: '#ffaf45', 6: '#ffe989' }
		: { ...steel, ...dye };
	const pace = time * (armor === 'gold' ? 14 : 11.5);
	const recovery = 1 - smooth((swing - .52) / .48);
	const lift = smooth(swing / .19) * recovery;
	const cut = (pose.combo === 1 ? smooth((swing - .24) / .31) : smooth((swing - .17) / .25)) * recovery;
	const extend = smooth((swing - .19) / .14) * (1 - smooth((swing - .52) / .35));
	const kneel = smooth(dead / .72);
	const bob = (1 - speed) * .78 * sin(2.4 * time) - speed * 2 * Math.abs(Math.cos(pace));
	const dx = round(move * 2 + 4 * extend - lift - 3 * hurt + 2 * dead);
	const dy = round(-27 + bob + 3 * guard + 11 * kneel + 2 * extend);
	ctx.save();
	ctx.translate(dx, dy);
	if (cloth !== 'none') clothMotion(ctx, dye, time, Math.max(speed, extend, kneel * .75));
	ctx.restore();
	drawLeg(ctx, colors, 1, pace, move, plated, kneel);
	drawLeg(ctx, colors, -1, pace, move, plated, kneel);
	ctx.translate(dx, dy);
	ctx.fillStyle = steel[1];
	ctx.fillRect(-3, -4, 8, 8);
	ctx.fillStyle = steel[2];
	ctx.fillRect(-4, -1, 10, 2);
	if (plated) drawWeapon(ctx, pose, colors, lift, cut, extend);
	else stamp(ctx, colors, 5, 3, ['00000', '222328', '122328', '012238', ' 01238', '  01238', '  01228', '   000']);
	stamp(ctx, cloth === 'none' ? { ...colors, A: steel[1], B: steel[2], C: steel[3], D: steel[4], E: steel[5] } : colors, -6, 2, plated ? plate : coat);
	ctx.save();
	ctx.translate(round(move + dead * 3 - hurt), round(.6 * sin(time * 2.4 - 1) + dead * 4 + guard));
	drawHead(ctx, pose, colors);
	ctx.restore();
	if (cloth !== 'none') stamp(ctx, colors, -10, -2, mantle);
	if (plated) drawShield(ctx, pose, colors, extend, round(bob));
	else stamp(ctx, colors, -9, 3 + round(bob), [' 0000', '923330', '922220', '922220', '02220', '92330', '823220', ' 92320', ' 0000']);
};

// Keep rotations, glows and the damage flash on the same pixel grid at wardrobe scale.
let buffer: CanvasRenderingContext2D | null = null;
export const drawKnight = function(ctx: CanvasRenderingContext2D, pose: KnightPose) {
	buffer ??= surface(160, 112);
	if (!buffer) return;
	buffer.clearRect(0, 0, 160, 112);
	buffer.save();
	buffer.translate(80, 86);
	render(buffer, pose);
	buffer.restore();
	if (pose.hurt > 0) {
		buffer.globalCompositeOperation = 'source-atop';
		buffer.globalAlpha = pose.hurt;
		buffer.fillStyle = pose.hurt > .7 ? '#fff9dc' : '#ff4757';
		buffer.fillRect(0, 0, 160, 112);
		buffer.globalCompositeOperation = 'source-over';
		buffer.globalAlpha = 1;
	}
	ctx.save();
	ctx.imageSmoothingEnabled = false;
	ctx.drawImage(buffer.canvas, -80, -86);
	ctx.restore();
};
