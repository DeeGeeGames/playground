import type { Sculpt } from './sculpt';

const ink = 0x181332;
const mouth = 0x551334;
const tongue = 0xff5475;
const ivory = 0xfff0cd;
const sides = [-1, 1];

// Hide, deep shade, carapace, crest, underbelly, charged markings.
export type Palette = readonly [number, number, number, number, number, number];

const stock: readonly Palette[] = [
	[0x049ebf, 0x16447a, 0x0bced5, 0xffbd1c, 0xffe6a5, 0xffdd24],
	[0xd72d34, 0x641434, 0xff5340, 0xff9e27, 0xffcf86, 0xffe798],
	[0x8438c3, 0x301558, 0xbe79ff, 0xff308d, 0xf0abff, 0xffbd3a],
	[0x403444, 0x201f37, 0x61516a, 0xfb4a0b, 0xf4811d, 0xffc331],
	[0x12aa76, 0x134660, 0x98e750, 0xf765aa, 0xffefd7, 0xfbea47],
	[0x9ac7e1, 0x3e5385, 0xf2f7ff, 0x558fff, 0xb6f9ff, 0x51eeff],
	[0xf08212, 0x9e183a, 0xffbf1d, 0xf54029, 0xffed88, 0xfffa66],
	[0x6925ae, 0x23123d, 0xaa4be7, 0xff629d, 0xf99cd8, 0xffbd3a],
	[0x794036, 0x402334, 0x488633, 0x9dd937, 0xbab3a9, 0xffc931],
	[0x28326a, 0x111831, 0x4654a1, 0xef9611, 0xffdc62, 0xffdd29],
];

const alternate: readonly Palette[] = [
	[0xfe513c, 0x551537, 0xff8a3f, 0x417dec, 0xffe6c4, 0x6cffff],
	[0x177ac2, 0x203264, 0x33d8f9, 0xfb69fb, 0xfff1bc, 0xffeb4c],
	[0x1cada6, 0x172755, 0x88ffe6, 0x2d61da, 0xcdffef, 0xffc130],
	[0xeeeadd, 0x263861, 0x69a4c2, 0x078ed7, 0x80d8fa, 0x48fff7],
	[0xec4a7a, 0x561557, 0xfaaac9, 0x009493, 0xffe1aa, 0x00ffbc],
	[0xbf554b, 0x4c2441, 0xff9737, 0xf7453d, 0xffd060, 0xfeff65],
	[0x057a95, 0x3e1c6a, 0x1acfff, 0x714eff, 0xf1ffff, 0xa1fff9],
	[0xf3833c, 0x7d244b, 0xffcd49, 0x43b8b9, 0x81ffdf, 0xaaffd3],
	[0x634250, 0x412346, 0xbd2940, 0xff812d, 0xd78b4e, 0xffeb4b],
	[0xeee3ef, 0x403166, 0xc39dda, 0x8b19b8, 0xf68fff, 0x59fff1],
];

const gold: Palette = [0xd47714, 0x55253a, 0xffb926, 0xffdd56, 0xfff0b3, 0xfffed3];

export const palette = function (id: number, skin: number) {
	return (skin === 0 ? stock[id] : skin === 1 ? alternate[id] : gold) ?? gold;
};

const glare = function (head: Sculpt, colors: Palette, x: number, y: number, z: number, tilt: number, size = 1) {
	const [, , plate, , , glow] = colors;
	for (const s of sides) {
		const a = s * tilt;
		const rotation = [0, a, s * .4] as const;
		const front = Math.cos(a) * size;
		const side = Math.sin(a) * size;
		head.oval(ink, [x * s, y, z], [.29 * size, .185 * size, .115 * size], rotation);
		head.oval(glow, [x * s + side * .04, y, z + front * .04], [.235 * size, .14 * size, .113 * size], rotation);
		head.oval(ink, [x * s + side * .141 - front * s * .043, y, z + front * .145 + side * s * .043], [.055 * size, .109 * size, .036 * size], [0, a, s * .22]);
		head.loft(plate, [
			[x * s - front * s * .25, y + .025 * size, z + side * s * .28, .06],
			[x * s, y + .18 * size, z + .025, .14 * size, .12 * size],
			[x * s + front * s * .23, y + .30 * size, z - side * s * .23, .12 * size],
			[x * s + front * s * .42, y + .4 * size, z - side * s * .48, .008],
		], [0, 1, 0], 8);
	}
};

const jaws = function (head: Sculpt, jaw: Sculpt, colors: Palette, croc: boolean) {
	const [hide, shade, plate, crest, belly, glow] = colors;
	const length = croc ? 1.49 : 1.14;
	const width = croc ? .47 : .53;
	head.oval(hide, [0, .065, -.02], [.69, .56, .67], [0, 0, 0], .84);
	head.loft(hide, [
		[0, 0, .2, .58, .37], [0, .005, .52, width, .285],
		[0, .01, length - .27, width, .26], [0, -.005, length - .09, width * .93, .245],
		[0, -.05, length, width * .75, .17],
	], [1, 0, 0], 12, .68);
	head.oval(mouth, [0, -.244, length * .55], [width, .075, length * .47], [0, 0, 0], .79);
	jaw.oval(belly, [0, -.45, length * .44], [width * .98, .185, length * .54], [0, 0, 0], .74);
	jaw.oval(tongue, [0, -.305, length * .6], [width * .85, .07, length * .4]);
	for (const s of sides) {
		head.oval(plate, [.56 * s, -.06, .095], [.155, .345, .36], [.45, 0, .18 * s]);
		head.oval(ink, [.255 * s, .185, length - .1], [.08, .055, .124], [-.54, s * .28, 0]);
		for (let i = 0; i < 5; i++) {
			const x = (i === 4 ? .17 : i === 3 ? .385 : width - .036) * s;
			const z = i > 2 ? length - (i === 4 ? .05 : .135) : .39 + (length - .65) * i / 3;
			head.fang(ivory, [x, -.19, z], [x * .99, i === 2 ? -.515 : -.4, z - .045], .095);
			if (i < 3) jaw.fang(ivory, [x, -.405, z + .09], [x * 1.025, -.2, z + .1], .069);
		}
		for (let i = 0; i < 2; i++) {
			const y = .36 - i * .32;
			head.fang(croc ? plate : shade, [.49 * s, y, -.2], [s * (.85 + .09 * i), y + .22, -.69], .25);
		}
		if (croc) {
			head.loft(crest, [[s * .402, .249, .754, .046], [s * .521, .027, .819, .04], [s * .448, -.053, .699, .038], [s * .44, -.205, .647, .025]]);
			head.loft(glow, [[s * .4, .53, -.02, .035], [s * .63, .32, -.08, .052], [s * .69, .16, .08, .028]]);
			head.fang(crest, [s * .36, .34, -.25], [s * .57, .75, -.66], .19);
		}
	}
	glare(head, colors, .529, .21, .406, .92);
	if (!croc) {
		head.loft(crest, [[0, .421, .013, .189, .324], [0, .764, -.137, .128, .247], [0, .934, -.516, .092, .174], [0, 1.023, -.965, .005]]);
		head.fang(crest, [0, .356, -.424], [0, .635, -1.197], .204);
		head.fang(glow, [0, .564, .178], [0, .846, -.125], .129);
	}
};

export const face = function (id: number, colors: Palette, head: Sculpt, jaw: Sculpt) {
	const [hide, shade, plate, crest, belly, glow] = colors;
	if (id === 0 || id === 3) {
		jaws(head, jaw, colors, id === 3);
		return;
	}
	switch (id) {
		case 1:
			head.oval(hide, [0, -.14, 0], [.77, .42, .61], [0, 0, 0], .76);
			head.fang(plate, [0, .11, .34], [0, .34, .94], .215);
			head.oval(mouth, [0, -.216, .548], [.477, .266, .147]);
			for (let i = -2; i <= 2; i++) head.fang(ivory, [.156 * i, -.054, .634], [.159 * i, -.212, .673], .084);
			looseMandibles(jaw, colors);
			for (const s of sides) {
				head.loft(plate, [[.29 * s, -.08, .14, .21], [.39 * s, .32, .33, .13], [.415 * s, .44, .39, .21]]);
				head.oval(shade, [.411 * s, .443, .403], [.255, .249, .231]);
				head.loft(crest, [[.17 * s, .09, .35, .065], [.31 * s, .69, .23, .042], [.77 * s, 1.01, -.19, .03], [1.27 * s, 1.25, -.65, .003]]);
				head.fang(plate, [.62 * s, 0, .07], [1.08 * s, .31, -.05], .211);
			}
			glare(head, colors, .444, .44, .546, .32, .93);
			break;
		case 2:
			head.oval(hide, [0, 0, 0], [.59, .52, .58]);
			head.oval(plate, [0, -.073, .487], [.33, .232, .31], [-.15, 0, 0], .78);
			jaw.oval(belly, [0, -.32, .315], [.344, .147, .461]);
			jaw.oval(mouth, [0, -.216, .41], [.31, .099, .331]);
			for (const s of sides) {
				head.loft(shade, [[s * .36, .18, -.146, .25], [s * .69, .53, -.21, .294, .17], [s * .86, .91, -.31, .13, .117], [s * .81, 1.19, -.51, .007]]);
				head.fang(crest, [s * .55, .43, -.059], [s * .83, .946, -.189], .174);
				head.fang(ivory, [s * .229, -.159, .661], [s * .25, -.569, .558], .086, [0, 0, .065]);
				head.fang(plate, [s * .424, -.059, .105], [s * .789, -.35, -.221], .149);
				head.oval(shade, [s * .122, .031, .757], [.057, .072, .053]);
			}
			head.fang(belly, [0, .391, -.045], [0, .855, -.53], .18);
			glare(head, colors, .351, .099, .404, .68);
			break;
		case 4:
			head.loft(hide, [[0, -.47, .283, .18, .138], [0, -.25, .201, .36, .251], [0, .155, 0, .806, .484], [0, .34, -.03, .59, .383], [0, .483, -.115, .198, .198]]);
			for (const s of sides) {
				head.oval(shade, [.47 * s, .036, .24], [.326, .388, .247], [0, .47 * s, -.654 * s]);
				head.oval(glow, [.493 * s, .067, .296], [.308, .341, .25], [0, .535 * s, -.79 * s]);
				head.oval(ink, [.505 * s, .064, .527], [.077, .216, .064], [0, .42 * s, -.398 * s]);
				head.oval(ivory, [.581 * s, .207, .479], [.084, .057, .071]);
				head.loft(shade, [[.152 * s, .412, .022, .064], [.235 * s, .75, .031, .051], [.57 * s, 1.002, -.08, .025], [.682 * s, 1.107, -.092, .014]]);
				head.oval(crest, [.69 * s, 1.142, -.091], [.081, .178, .077], [0, 0, -.619 * s]);
				jaw.fang(plate, [.172 * s, -.286, .354], [.065 * s, -.545, .576], .114, [s * .075, 0, .034]);
			}
			head.fang(crest, [0, .32, .294], [0, -.265, .497], .102);
			break;
		case 5:
			head.oval(plate, [0, .1, -.082], [.77, .657, .702]);
			head.oval(hide, [0, -.069, .248], [.686, .602, .732]);
			head.oval(shade, [0, -.167, .791], [.563, .33, .478], [0, 0, 0], .763);
			head.loft(belly, [[0, .019, .933, .286], [0, .444, .957, .195], [0, .808, 1.126, .094], [0, 1.143, 1.439, .006]]);
			head.fang(crest, [0, .412, .419], [0, .906, .523], .19);
			head.fang(plate, [0, .364, -.233], [0, .936, -.586], .289);
			jaw.oval(plate, [0, -.504, .599], [.53, .203, .581]);
			for (const s of sides) {
				head.oval(ink, [s * .292, -.117, 1.178], [.083, .126, .066], [0, .535 * s, .19]);
				head.oval(shade, [s * .702, .38, -.125], [.184, .354, .176], [0, 0, -.893 * s]);
				head.fang(plate, [.296 * s, .379, .061], [.568 * s, .853, -.368], .214);
				for (let i = 0; i < 3; i++) {
					head.fang(plate, [s * .528, .17, .193 - .246 * i], [s * (.764 + i * .073), -.592 + i * .113, -.245 * i], .236);
				}
			}
			glare(head, colors, .55, .185, .533, 1.04, .916);
			break;
		case 6:
			head.oval(plate, [0, 0, 0], [.535, .539, .557]);
			head.loft(belly, [[0, -.052, .295, .357, .244], [0, .02, .588, .279, .218], [0, -.042, .806, .135, .152], [0, -.287, .93, .008]]);
			jaw.fang(crest, [0, -.199, .349], [0, -.225, .759], .184);
			head.loft(crest, [[0, .329, .095, .217], [0, .764, -.16, .142, .328], [0, .78, -.686, .074, .17], [0, 1.017, -1.153, .012]]);
			for (const s of sides) {
				head.fang(hide, [s * .287, .368, .035], [s * .523, .838, -.763], .202);
				head.fang(belly, [s * .191, .415, .182], [s * .206, .829, -.637], .172);
				head.fang(crest, [s * .394, .05, -.042], [s * .617, .407, -.886], .165);
				head.fang(crest, [s * .334, -.143, .137], [s * .765, -.42, -.377], .202);
				head.fang(belly, [s * .255, -.247, .087], [s * .557, -.583, -.1], .166);
			}
			glare(head, colors, .35, .11, .363, .768);
			break;
		case 7:
			head.loft(hide, [[0, -.527, .067, .344, .324], [0, -.197, .071, .66, .631], [0, .346, -.024, .784, .715], [0, .681, -.286, .646, .589], [0, .99, -.747, .355, .416], [0, 1.061, -1.244, .055]]);
			for (const s of sides) {
				head.fang(plate, [s * .495, .314, -.241], [1.14 * s, .9, -.75], .274);
				for (let i = 0; i < 3; i++) {
					const x = s * (.091 + .198 * i);
					jaw.loft(i === 1 ? plate : hide, [[x, -.148, .489, .139], [x * 1.29, -.506, .612, .111], [x * 1.62, -.777 + .054 * i, .764, .092], [x * 2.02, -.896 + .169 * i, .936, .042], [x * 2.15, -.786 + .192 * i, 1.022, .009]]);
					head.oval(glow, [s * (.159 + i * .144), .582 - .067 * i, .434 - .034 * i], [.08, .06, .058]);
				}
			}
			glare(head, colors, .413, .07, .567, .651, 1.109);
			break;
		case 8:
			head.oval(shade, [0, .015, -.023], [.688, .66, .598]);
			head.oval(belly, [0, -.105, .407], [.5, .293, .344], [0, 0, 0], .785);
			head.oval(ink, [0, -.009, .698], [.248, .141, .081]);
			jaw.oval(belly, [0, -.385, .403], [.514, .259, .372], [0, 0, 0], .746);
			jaw.oval(mouth, [0, -.282, .535], [.425, .125, .266]);
			for (const s of sides) {
				jaw.fang(ivory, [.393 * s, -.338, .683], [.448 * s, -.059, .68], .091);
				head.oval(hide, [.623 * s, .081, -.091], [.202, .244, .119]);
				head.loft(hide, [[.354 * s, .39, -.153, .18], [.844 * s, .705, -.116, .133], [1.16 * s, .835, -.085, .084], [1.38 * s, 1.187, -.255, .01]], [0, 1, 0], 7);
				head.fang(hide, [.776 * s, .677, -.105], [.75 * s, 1.319, .035], .127, [.147 * s, 0, 0]);
				head.oval(crest, [.932 * s, 1.06, .064], [.122, .253, .071], [0, 0, -.76 * s]);
				head.oval(plate, [1.383 * s, 1.109, -.153], [.105, .232, .072], [0, 0, -1.19 * s]);
				head.fang(plate, [.14 * s, .434, .061], [.265 * s, .948, -.371], .259);
				head.fang(crest, [.088 * s, .528, .134], [.066 * s, .835, -.104], .097);
				head.fang(plate, [.455 * s, .314, .028], [.728 * s, -.59, .114], .271);
			}
			glare(head, colors, .338, .172, .494, .523);
			break;
		default:
			head.oval(hide, [0, 0, 0], [.614, .625, .583]);
			head.oval(shade, [0, -.061, .327], [.579, .373, .368], [0, 0, 0], .74);
			head.loft(crest, [[0, .051, .42, .164], [0, .494, .656, .187], [0, .871, .933, .116], [0, 1.339, .972, .011]]);
			for (const s of sides) {
				head.loft(belly, [[.389 * s, .14, .121, .176], [.626 * s, .52, .361, .122], [.68 * s, .775, .514, .085], [.557 * s, 1.006, .685, .009]]);
				head.fang(crest, [.514 * s, .118, .124], [.528 * s, -.551, .501], .145);
			}
			glare(head, colors, .296, -.066, .586, .499, .916);
			looseMandibles(jaw, colors);
	}
};

const looseMandibles = function (jaw: Sculpt, colors: Palette) {
	for (const s of sides) {
		jaw.loft(colors[4], [[.436 * s, -.242, .432, .153], [.368 * s, -.379, .747, .101], [.111 * s, -.233, .948, .009]]);
	}
};

export const torso = function (id: number, colors: Palette, chest: Sculpt, tail: Sculpt) {
	const [hide, shade, plate, crest, belly, glow] = colors;
	const wide = id === 8 || id === 5 || id === 1;
	const slim = id === 2 || id === 4 || id === 6;
	const width = wide ? 1.09 : slim ? .689 : .893;
	const depth = wide ? .729 : slim ? .458 : .627;
	const neck = id === 0 || id === 3 || id === 5;
	chest.loft(hide, [
		[0, -.326, .012, width * .5, depth * .6], [0, -.13, -.045, width * .78, depth * .88],
		[0, .282, -.09, width * .796, depth], [0, .742, -.067, width * .825, depth * 1.01],
		[0, 1.064, -.03, width, depth * 1.07], [0, 1.27, -.064, width, depth],
		[0, 1.526, .015, width * .727, depth * .737], [0, 1.64, .128, width * .429, depth * .554],
	], [1, 0, 0], 14);
	chest.oval(hide, [0, 1.542, .145], [neck ? .53 : .373, .632, neck ? .551 : .425], [.365, 0, 0]);
	if (neck || id === 2 || id === 6) {
		chest.oval(belly, [0, .674, depth * .516], [width * .709, .941, depth * .561], [.126, 0, 0]);
		for (let i = 0; i < 3; i++) {
			chest.oval(id === 3 ? glow : belly, [0, .229 + i * .30, depth * (.784 + .068 * i)], [width * (.587 + i * .048), .185, depth * .364], [.126, 0, 0], .82);
		}
	} else {
		for (let i = 0; i < 4; i++) {
			chest.oval(id === 8 ? belly : plate, [0, .08 + .296 * i, depth * .629], [width * (.522 + .09 * i), .234, depth * .494], [.17, 0, 0], .727);
		}
	}
	for (const s of sides) {
		if (id === 1 || id === 4 || id === 9) {
			chest.oval(plate, [s * width * .354, 1.154, depth * .621], [width * .63, .367, depth * .576], [0, -.222 * s, .309 * s], .795);
			chest.oval(id === 4 ? crest : hide, [s * width * .378, .989, -depth * .742], [width * .611, .888, depth * .699], [-.195, 0, -.149 * s]);
			chest.fang(crest, [s * width * .33, 1.201, -.697], [s * width * .611, 1.764, -1.083], .149);
			if (s === 1) chest.oval(glow, [0, .963, depth * 1.088], [.114, .164, .104]);
		}
		if (id === 3) {
			chest.loft(crest, [[s * .816, 1.298, -.345, .076], [s * .897, 1.021, -.101, .049], [s * .669, .856, .273, .076], [s * .764, .593, .035, .061], [s * .657, .148, -.142, .035]]);
			chest.loft(glow, [[s * .74, .735, .14, .061], [s * .429, .569, .416, .039], [s * .233, .288, .542, .029]]);
		}
		if (id === 8 || id === 5) {
			for (let i = 0; i < 3; i++) {
				chest.fang(i === 1 ? crest : plate, [.216 * s, 1.201, -.579], [s * (.27 + i * .323), .361 + .253 * i, -.86], .219, [0, 0, -.098]);
			}
		}
		if (id === 1 || id === 7) {
			for (let i = 0; i < 2; i++) {
				chest.loft(id === 1 ? plate : hide, [
					[s * .574, .662 - .331 * i, -.121, .168], [s * (1.219 - .185 * i), .52 - .462 * i, -.596, .176],
					[s * (1.443 - .139 * i), .246 - .448 * i, -.603, .127],
					[s * (1.349 - .192 * i), -.051 - .42 * i, -.326, .086],
					[s * (1.402 - .226 * i), -.212 - .362 * i, .14, .003],
				], [0, 1, 0], 8);
			}
		}
		if (id === 6 || id === 5 || id === 8) {
			for (let i = 0; i < 5; i++) {
				const a = .194 + i * .611;
				const x = Math.sin(a) * width * s;
				const z = Math.cos(a) * depth;
				chest.fang(id === 6 ? crest : plate, [x * .718, 1.336, z * .843], [x, .625 + .116 * i, z * 1.373], .264, [x * .138, 0, z * .118]);
			}
		}
	}
	if (id === 0 || id === 3 || id === 2) {
		const thin = id === 2;
		const w = thin ? .273 : .498;
		tail.loft(hide, [
			[0, .201, 0, w], [0, -.044, -.626, w * .916], [0, -.466, -1.286, w * .728],
			[.14, -.684, -1.986, w * .542], [.452, -.716, -2.489, w * .353],
			[.777, -.545, -2.827, w * .234], [.916, -.218, -3.153, .012],
		]);
		if (thin) {
			tail.fang(crest, [.744, -.585, -2.798], [1.084, .044, -3.402], .184);
		} else {
			for (let i = 0; i < 4; i++) {
				const y = .384 * i + .297;
				const z = -.454 - Math.sin(.798 * i) * .187;
				const a = id === 0 ? .567 + .182 * i : .543 + .078 * i;
				chest.loft(crest, [[0, y, z, .134, .197], [0, y + .156, z - a * .689, .115, .134], [0, y + .514, z - a * 1.331, .007]]);
				chest.fang(glow, [0, y + .072, z - a * .368], [0, y + .436, z - a * 1.18], .087);
				for (const s of sides) {
					chest.fang(id === 0 ? shade : glow, [.343 * s, y, z * .676], [.501 * s, y + .269, z - .344], .117);
				}
			}
			for (let i = 0; i < 5; i++) {
				const z = -.349 - .445 * i;
				const y = .499 - .269 * i;
				tail.fang(crest, [0, y - .109, z], [0, y + .521 - .055 * i, z - .417], .174 - .016 * i);
			}
		}
	} else if (id === 7) {
		for (let i = -2; i <= 2; i++) {
			const x = i * .572;
			const z = -2.716 + .355 * Math.abs(i);
			tail.loft(i % 2 ? plate : hide, [
				[0, .266, .04, .218], [.488 * x, -.157, -.67, .197], [.78 * x, -.237, z * .66, .193],
				[x, -.073, z, .135], [.838 * x, .246, z * 1.08, .083], [.73 * x, .417, z * .969, .011],
			]);
			tail.oval(crest, [x * .838, .246, z * 1.096], [.093, .103, .088]);
		}
	} else if (id === 6 || id === 4) {
		for (let i = -2; i <= 2; i++) {
			const x = i * .433;
			const z = -2.76 + .425 * Math.abs(i);
			tail.loft(Math.abs(i) === 1 ? crest : plate, [[0, .176, .021, .21], [x * .34, -.13, -.755, .271, .14], [x * .779, -.465, z * .707, .211, .103], [x, -.296, z, .007]]);
		}
	}
	return width;
};

export const arm = function (id: number, colors: Palette, s: number, upper: Sculpt, lower: Sculpt, thumb: Sculpt) {
	const [hide, shade, plate, crest, belly, glow] = colors;
	const heavy = id === 8 || id === 5;
	const width = heavy ? .467 : id === 4 || id === 6 ? .244 : .349;
	upper.oval(hide, [0, -.298, 0], [width, .604, width]);
	upper.oval(plate, [s * .047, .026, -.079], [width * 1.21, width * 1.17, width * 1.294], [0, 0, 0], .842);
	if (id === 1 || id === 3 || id === 9) {
		upper.fang(crest, [.087 * s, .232, -.091], [.376 * s, .604, -.358], .178);
		upper.oval(glow, [width * 1.129 * s, .047, -.1], [.068, .091, .274], [.318, 0, 0]);
	} else if (heavy || id === 6) {
		for (let i = 0; i < 4; i++) {
			const a = i * 1.04;
			const x = Math.sin(a) * s;
			const z = Math.cos(a);
			upper.fang(i === 1 ? crest : plate, [x * width * .74, .075, z * width * .756], [x * width * 1.504, -.518, z * width * 1.287], width * .421);
		}
	}
	lower.oval(shade, [0, .038, -.013], [width * .828, .29, width * .8]);
	if (id === 1) {
		lower.oval(plate, [0, -.605, 0], [.527, .723, .623], [0, 0, 0], .849);
		for (let i = 0; i < 4; i++) {
			lower.oval(hide, [(i === 0 ? .381 : .5) * s, -.239 - .205 * i, .153 - i * .1], [.082, .087, .087]);
			lower.fang(belly, [0, -1.016 - .159 * i, .265], [0, -1.093 - .159 * i, .014], .086);
		}
		lower.loft(hide, [[0, -.846, .221, .461, .346], [0, -1.235, .402, .334, .247], [0, -1.543, .407, .226, .186], [0, -1.912, .114, .007]]);
		thumb.loft(hide, [[0, .039, -.103, .325], [0, -.404, -.385, .246], [0, -.766, -.406, .16], [0, -1.062, -.176, .013]]);
		for (let i = 0; i < 3; i++) {
			thumb.fang(belly, [0, -.369 - i * .154, -.295], [0, -.463 - .153 * i, .021 - .032 * i], .117);
			lower.fang(crest, [0, -.346 - i * .24, .477], [0, -.253 - .24 * i, .826 - .033 * i], .141);
		}
	} else if (id === 4) {
		lower.loft(plate, [[0, 0, 0, .235, .324], [0, -.576, .073, .212, .324], [0, -1.227, .136, .114, .221], [0, -1.684, .214, .012]]);
		thumb.loft(plate, [[0, .072, .104, .201, .27], [0, -.528, -.245, .132, .194], [0, -.967, -.341, .078, .116], [0, -1.282, -.213, .006]]);
		for (let i = 0; i < 4; i++) {
			lower.fang(glow, [0, -.287 - .25 * i, -.099], [0, -.489 - .25 * i, -.523 + .079 * i], .123);
		}
	} else if (id === 7) {
		lower.loft(plate, [[0, 0, 0, .283], [0, -.414, -.028, .38], [.137 * s, -.864, .037, .323], [.155 * s, -1.186, .298, .237], [.092 * s, -1.245, .69, .15], [0, -.932, .877, .083], [0, -.74, .766, .019]]);
		for (let i = 0; i < 4; i++) {
			lower.oval(crest, [s * (.296 + .052 * i), -.321 - .232 * i, .029 * i], [.102, .117, .159]);
		}
	} else {
		const fist = heavy ? .509 : id === 9 ? .431 : .349;
		lower.loft(hide, [[0, .03, 0, width * .828], [0, -.275, 0, fist * 1.075], [0, -.659, 0, fist * .829], [0, -.857, 0, fist * .59]]);
		lower.oval(id === 9 || id === 5 ? plate : shade, [0, -.841, -.052], [fist, fist, fist], [0, 0, 0], .73);
		for (let i = -1; i <= 1; i++) {
			const x = .546 * fist * i;
			lower.oval(hide, [x, -1.002, .192], [fist * .376, fist * .602, fist * .618], [0, 0, 0], .754);
			if (id !== 8 && id !== 5) {
				lower.fang(id === 9 ? crest : ivory, [x, -1.047, .233], [x, -1.421 + Math.abs(i) * .094, .085], fist * .31, [0, -.037, .069]);
			}
		}
		lower.oval(hide, [-fist * .753 * s, -.774, .111], [fist * .452, fist * .67, fist * .514], [-.348, 0, 0]);
		lower.oval(plate, [fist * .542 * s, -.375, .016], [fist * .54, .437, fist * .889], [.139, 0, s * .087]);
		lower.fang(crest, [fist * .837 * s, -.254, .063], [fist * 1.486 * s, .178, -.137], .14);
		if (id === 0 || id === 3 || id === 9) {
			lower.loft(id === 3 ? glow : crest, [[fist * .94 * s, -.199, -.209, .051], [fist * 1.093 * s, -.308, .041, .063], [fist * .996 * s, -.509, -.073, .047], [fist * .814 * s, -.682, .157, .008]]);
		}
	}
};

export const leg = function (id: number, colors: Palette, thigh: Sculpt, shank: Sculpt, ankle: Sculpt) {
	const [hide, shade, plate, crest, belly, glow] = colors;
	const thin = id === 4 || id === 6;
	const w = thin ? .233 : id === 5 || id === 8 || id === 3 ? .44 : .378;
	thigh.oval(hide, [0, -.248, .055], [w * 1.14, .619, w * 1.205]);
	thigh.oval(plate, [0, -.539, w * .422], [w * .78, .322, w * .726]);
	shank.loft(id === 6 ? belly : shade, [[0, .125, 0, w * .682], [0, -.242, -.075, w], [0, -.594, 0, w * .82]]);
	ankle.oval(id === 6 ? crest : hide, [0, 0, .161], [w * 1.053, .261, .547], [-.129, 0, 0], .765);
	if (id === 9 || id === 3 || id === 1 || id === 6) {
		shank.loft(id === 3 ? glow : crest, [[0, -.412, -.037, w * .875], [0, -.343, -.067, w * 1.04], [0, -.264, -.075, w * 1.021]]);
	}
	if (id === 5 || id === 8) {
		for (const s of sides) shank.fang(plate, [w * .613 * s, -.189, -.069], [w * 1.166 * s, -.548, .098], .164);
	}
	for (let i = -1; i <= 1; i++) {
		const x = i * w * .623;
		if (id === 7 || id === 8) ankle.oval(id === 7 ? plate : shade, [x, .02, .544], [w * .357, .184, .234]);
		else ankle.fang(id === 9 ? crest : ivory, [x, -.009, .429], [x * 1.342, -.066, .968 - Math.abs(i) * .138], w * .391, [0, .06, 0]);
	}
};

export const wing = function (id: number, colors: Palette, s: number, wing: Sculpt) {
	const [hide, shade, plate, crest, belly, glow] = colors;
	if (id === 2) {
		const wrist = [s * 1.14, 1.57, -.204] as const;
		const elbow = [s * .714, .618, -.145] as const;
		const ribs = [
			[0, -.413, -.037], [s * .933, -.911, -.489], [s * 1.948, -.426, -.814],
			[s * 3.081, .557, -.984], [s * 2.508, 1.324, -.731], [s * 1.92, 1.627, -.49],
		] as const;
		wing.loft(shade, [[0, 0, 0, .182], [...elbow, .145], [...wrist, .166], [...ribs[5], .104], [...ribs[4], .072], [...ribs[3], .012]]);
		wing.fang(belly, [s * 1.14, 1.524, -.194], [s * 1.28, 1.99, .003], .117);
		wing.membrane(crest, wrist, elbow, ribs[0], 0);
		for (const [i, tip] of ribs.entries()) {
			const next = ribs[i + 1];
			if (next) wing.membrane(crest, wrist, tip, next, i < 3 ? .187 : 0);
			if (i > 0 && i <= 3) wing.fang(shade, wrist, tip, .085);
		}
	} else if (id === 6) {
		wing.loft(hide, [[0, 0, 0, .153], [s * 1.008, .614, -.117, .533, .14], [s * 1.793, 1.09, -.395, .444, .094], [s * 2.773, 1.472, -.688, .017]], [0, 1, 0]);
		for (let i = 0; i < 8; i++) {
			const t = i / 7;
			const x = .836 + 1.892 * t;
			const y = -.758 + 2.493 * t;
			wing.loft(i % 2 ? crest : hide, [
				[x * .335 * s, y * .205 + .13, -.088, .092, .08],
				[x * .686 * s, y * .551 + .254, -.329, .311, .097],
				[x * .974 * s, y * .861 + .069, -.562, .219, .098],
				[(x + .317) * s, y, -.85, .015],
			], [0, 1, 0]);
			wing.fang(i % 2 ? belly : plate, [x * .36 * s, y * .329 + .182, .015], [x * .857 * s, y * .753, -.351], .197);
		}
	} else if (id === 9) {
		for (let i = 0; i < 2; i++) {
			const a = i ? 1.684 : .145;
			const x = i ? 2.146 : 1.968;
			wing.loft(i ? hide : belly, [
				[0, 0, 0, .118], [x * .533 * s, a * .433, -.41, .411, .149],
				[x * .824 * s, a * .711, -.773, .477, .166], [x * s, a, -1.174, .247, .143],
				[(x + .16) * s, a + .17, -1.377, .007],
			], [0, 1, 0], 10);
			wing.fang(i ? crest : hide, [.308 * s, .162, .011], [x * s, a + .11, -.979], .118);
			wing.oval(i ? glow : crest, [x * .813 * s, a * .708, -.629], [.238, .249, .049], [-.19, .409 * s, .821 * s]);
		}
	}
};
