import { Group, Mesh, Sprite } from 'three';
import type { Faction, Hull } from './types';
import { Shipwright, disposePlating, type Frame } from './shipwright';

const iron = 0x202e43;
const dark = 0x0d1526;
const steel = 0x66788d;
const white = 0xf7faf9;
const silver = 0xb6c6d1;
const red = 0xf23d24;
const azure = 0x13bfff;
const ice = 0xbfffff;
const gold = 0xfcae45;
const blood = 0xa82121;
const copper = 0xf4843b;
const ember = 0xff5a10;
const amethyst = 0x584589;
const pearl = 0xc6bbfc;
const violet = 0x9a5dff;
const sides = [-1, 1];

const rocket = function (b: Shipwright, x: number, y: number, z: number, w: number, h: number, color: number) {
	b.block(iron, x, y, z - .4, w, h, .8);
	b.block(steel, x, y, z - .17, w * 1.04, h * 1.04, .1);
	b.block(dark, x, y, z - .033, w * .97, h * .95, .08);
	b.block(color, x, y, z, w * .84, h * .74, .05, true);
	b.block(0xfffafa, x, y, z + .026, w * .72, h * .28, .02, true);
	b.light(color, x, y, z + .1, w * 3.4);
};

const battery = function (b: Shipwright, x: number, y: number, z: number) {
	b.block(dark, x, y, z, .53, .18, .62);
	b.loft(silver, [[z - .25, x, y + .12, .16, .07], [z + .13, x, y + .15, .22, .13], [z + .28, x, y + .11, .17, .08]]);
	for (const s of sides) {
		b.block(iron, x + s * .095, y + .13, z - .39, .085, .09, .56);
		b.block(steel, x + s * .095, y + .13, z - .6, .102, .102, .09);
	}
};

// Secondary guns give the main batteries and superstructure a scale reference.
const turret = function (b: Shipwright, x: number, y: number, z: number, color: number, aft = false) {
	b.block(dark, x, y, z, .235, .11, .26);
	b.block(color, x, y + .068, z, .18, .083, .21);
	for (const s of sides) b.block(steel, x + s * .046, y + .078, z + (aft ? .17 : -.17), .033, .033, .24);
};

const antenna = function (b: Shipwright, x: number, y: number, z: number, lamp: number) {
	b.block(steel, x, y, z, .054, .51, .063);
	b.block(iron, x, y + .065, z, .4, .032, .064);
	b.block(lamp, x, y + .28, z, .04, .052, .04, true);
	for (const s of sides) b.block(steel, x + s * .15, y + .118, z, .022, .15, .031);
};

const union = function (b: Shipwright, hull: Hull) {
	const scout = hull === 'frigate';
	const heavy = hull === 'dreadnought';
	const bow = scout ? -5 : heavy ? -4.1 : -3.1;
	const span = scout ? 1.55 : heavy ? 2.74 : 2.04;
	const tip = scout ? -.94 : -5;
	const reach = scout ? .78 : heavy ? 1.59 : 1.08;

	// A deep structural keel and a stepped deck under the command island.
	b.loft(iron, [
		[bow, 0, -.05, .43, .24], [-1.2, 0, -.08, .99, .51], [.6, 0, -.12, 1.55, .62],
		[2.43, 0, -.15, 1.27, .74], [4.3, 0, -.08, .74, .44],
	]);
	b.loft(white, [
		[bow - .02, 0, .13, .42, .18], [-.81, 0, .26, .82, .31], [.87, 0, .32, 1.29, .42],
		[2.4, 0, .3, 1.11, .37], [3.94, 0, .15, .69, .28],
	]);
	b.loft(silver, [[bow, 0, -.18, .44, .1], [1.66, 0, -.66, 1.13, .32], [3.98, 0, -.36, .53, .21]]);
	b.loft(iron, [[-.83, 0, .56, .34, .08], [1.48, 0, .68, .82, .37], [3.52, 0, .49, .54, .14]]);
	b.loft(white, [[.15, 0, .84, .34, .1], [1.5, 0, .97, .62, .26], [2.58, 0, .84, .37, .16]]);
	b.block(iron, 0, 1.23, 1.37, .92, .23, .82);
	b.deck([.46, 1.25, .954], [-.46, 1.25, .954], ice, 12);
	b.deck([-.46, 1.25, 1.786], [.46, 1.25, 1.786], ice, 12);
	b.block(white, 0, 1.38, 1.42, .91, .17, .82);
	b.block(red, 0, 1.472, 1.42, .19, .025, .83);
	b.block(steel, 0, 1.45, 1.92, .18, .86, .185);
	b.block(ice, 0, 1.9, 1.92, .056, .07, .052, true);
	b.block(iron, 0, .45, 3.54, .76, .15, 1.08);
	for (let j = 0; j < 6; j++) b.block(steel, 0, .56, 3.19 + j * .14, .68, .093, .069);
	rocket(b, 0, -.06, scout ? 4.99 : 4.6, 1.22, .75, azure);
	battery(b, 0, .52, -1.47);
	if (scout || heavy) battery(b, 0, .401, -2.95);
	if (!scout) {
		antenna(b, 0, 1.78, 1.92, ice);
		b.block(iron, 0, .837, 2.54, .84, .38, .19);
		b.deck([-.41, .938, 2.64], [.41, .938, 2.64], ice, 11);
		b.deck([-.41, .836, 2.64], [.41, .836, 2.64], gold, 12);
		b.block(silver, 0, 1.04, 2.53, .84, .062, .24);
		turret(b, 0, .75, 2.93, silver, true);
	}

	for (const s of sides) {
		const a = s * reach;
		const x = s * span;
		b.deck([s * .465, 1.25, 1.37 + s * .39], [s * .465, 1.25, 1.37 - s * .39], ice, 10);
		// Lateral beams exposed in the gap between the runners.
		b.loft(steel, [[-.85, .9 * s, -.14, .21, .16], [.23, .56 * x, -.13, .53 * span, .31], [2.78, .65 * x, -.12, .49 * span, .31], [3.58, x, 0, .39, .16]]);
		for (let i = 0; i < 8; i++) b.block(iron, .64 * x, .19, .47 + i * .28, span * .46, .16, .18);

		// Independent fork tips, a recessed luminous belt and overlapping
		// segmented shells along each runner.
		b.loft(iron, [
			[tip, a, 0, .22, .13], [tip + .9, a, 0, .39, .33], [.65, x, .04, .74, .51],
			[3.11, x, .04, .78, .59], [4.66, x, .03, .56, .4],
		]);
		b.loft(silver, [[tip + .18, a, -.16, .24, .07], [.5, x, -.36, .61, .25], [3.33, x, -.44, .66, .34], [4.61, x, -.25, .53, .14]]);
		b.loft(azure, [[tip + .61, a, -.04, .357, .032], [.66, x, -.04, .751, .042], [3.11, x, -.04, .79, .047]], true);
		b.loft(white, [
			[tip - .01, a, .095, .24, .09], [tip + .7, a, .216, .394, .18],
			[.56, x, .35, .756, .29], [1.04, x, .3, .64, .19],
		]);
		b.loft(red, [[tip + .69, a, .222, .4, .182], [tip + 1.07, a + (x - a) * .38 / (.56 - tip - .7), .25, .45, .214]]);
		b.loft(red, [[tip - .02, a, .188, .06, .01], [tip + .7, a, .397, .084, .013], [.57, x, .64, .157, .016]]);
		b.block(ice, a, 0, tip - .015, .35, .068, .04, true);
		b.loft(white, [[1.06, x, .27, .67, .19], [1.42, x, .42, .819, .35], [3.4, x, .375, .78, .32], [4.52, x, .27, .57, .2]]);
		b.loft(red, [[1.42, x, .772, .19, .014], [3.4, x, .695, .179, .013], [4.51, x, .471, .14, .014]]);
		b.block(iron, x, .737, 2.79, .62, .145, 1.21);
		for (let i = 0; i < 7; i++) b.block(steel, x, .825, 2.33 + i * .152, .56, .071, .09);
		for (let i = 0; i < 3; i++) b.block(white, x, .84, 2.61 + i * .152, .29, .052, .08);
		battery(b, x, .695, 1.55);
		b.deck([x + s * .822, .22, 2.28 + s * .79], [x + s * .822, .22, 2.28 - s * .79], ice, 18);
		if (!scout) {
			// The long forward gundeck follows the taper of the runners.
			const nose = a + (x - a) * .5 / 4.75 + s * .435;
			const tail = x + s * .745;
			const port = s === -1;
			for (const y of [.077, -.165]) {
				const fore = [nose, y, -3.6] as const, rear = [tail, y + .02, .65] as const;
				b.deck(port ? fore : rear, port ? rear : fore, y > 0 ? ice : gold, heavy ? 53 : 43, .024);
			}
			b.deck([x + s * .793, -.176, 2.06 + s * .91], [x + s * .793, -.176, 2.06 - s * .91], gold, 21);
			b.deck([s * .545, .884, 1.52 + s * .85], [s * .545, .884, 1.52 - s * .85], ice, 19);
			for (let i = 0; i < 3; i++) {
				turret(b, x - s * (.22 + i * .153), .592 - i * .027, .025 - i * .59, steel);
				b.block(steel, x - s * .364, .74 - i * .006, 2.2 + .13 * i, .071, .057, .065);
			}
			turret(b, x - s * .276, .627, 3.7, silver, true);
			// Stern hangar with illuminated gantry and flanking beacon pylons.
			b.block(dark, x, .505, 4.12, .464, .24, .49);
			b.block(silver, x, .64, 4.105, .525, .045, .53);
			b.deck([x - .219, .55, 4.37], [x + .219, .55, 4.37], gold, 8, .032);
			b.block(ice, x + s * .55, 1.406, 3.87, .04, .04, .049, true);
			if (heavy) antenna(b, x + s * .55, 1.5, 3.87, ice);
		}
		rocket(b, x, .022, 4.99, 1.08, .79, azure);
		b.block(red, x + s * .72, .23, 3.28, .21, .27, .56);
		b.block(s > 0 ? 0x40ff9a : 0xff4422, x + s * .84, .23, 3.31, .064, .14, .117, true);
		// Fleet markings and slender stabilizers.
		b.loft(iron, [[2.82, x + s * .39, .57, .07, .027], [3.86, x + s * .55, .835, .105, .56], [4.35, x + s * .49, .65, .068, .337]]);
		b.block(red, x + s * .55, 1.32, 3.87, .16, .15, .141);
		if (heavy) {
			b.loft(iron, [[-2.45, .64 * x, .1, .19, .08], [-.28, .57 * x, .31, .63, .33], [2.73, .58 * x, .44, .69, .47], [4.25, .51 * x, .19, .48, .31]]);
			b.block(silver, .57 * x, .69, 1.34, 1.02, .52, 3.14);
			for (let i = 0; i < 3; i++) battery(b, .57 * x, 1, .41 + i * .99);
			rocket(b, .51 * x, .16, 4.36, .81, .52, azure);
		}
	}
};

const crown = function (b: Shipwright, hull: Hull) {
	const scout = hull === 'frigate';
	const heavy = hull === 'dreadnought';
	const span = scout ? 2.47 : heavy ? 4.68 : 3.76;

	// A ventral spear with a glowing seam and a crested command carapace.
	b.loft(dark, [[-5, 0, -.29, .08, .13], [-3.1, 0, -.22, .56, .46], [-1, 0, 0, .85, .63], [1.6, 0, 0, 1.36, .78], [4.21, 0, -.19, .72, .48]]);
	b.loft(ember, [[-4.8, 0, -.26, .16, .034], [-3.1, 0, -.18, .59, .06], [-1, 0, .08, .9, .09]], true);
	b.loft(blood, [[-4.94, 0, -.2, .09, .04], [-3.1, 0, .1, .64, .2], [-1, 0, .47, 1.01, .41], [1.3, 0, .62, .92, .43], [3.82, 0, .19, .32, .17]]);
	b.loft(copper, [[-4.95, 0, -.14, .031, .015], [-1, 0, .85, .25, .19], [1, 0, 1, .19, .12], [3.8, 0, .32, .04, .06]]);
	b.loft(dark, [[-2, 0, .65, .12, .11], [-.44, 0, .97, .29, .27], [.32, 0, 1.1, .24, .31], [1.39, 0, 1, .11, .19]]);
	b.loft(gold, [[-1.47, 0, .85, .22, .034], [-.44, 0, 1.07, .34, .065], [.32, 0, 1.23, .252, .04]], true);
	b.light(ember, 0, 1.25, -.7, 1.6);
	b.loft(blood, [[-.12, 0, 1.2, .22, .19], [1.45, 0, 1.49, .16, .79], [3.42, 0, 1.92, .027, .21]]);
	rocket(b, 0, -.18, 4.98, 1.35, .84, ember);
	b.loft(dark, [[3.6, 0, .23, .66, .19], [4.23, 0, .297, .49, .132]]);
	b.deck([-.425, .34, 4.236], [.425, .34, 4.236], gold, 12, .036);
	if (!scout) {
		// A fortified signal citadel rises out of the single central crest.
		b.loft(dark, [[.48, 0, 1.29, .14, .13], [1.33, 0, 1.41, .44, .24], [2.12, 0, 1.47, .32, .16]]);
		b.loft(copper, [[.51, 0, 1.39, .156, .033], [1.33, 0, 1.61, .46, .066], [2.14, 0, 1.64, .34, .052]]);
		b.deck([-.31, 1.47, 2.135], [.31, 1.47, 2.135], gold, 9);
		b.block(dark, 0, 2.26, 1.51, .18, .1, .28);
		antenna(b, 0, 2.43, 1.51, gold);
	}
	for (const s of sides) {
		const x = s * span;
		const gunX = x * .626;
		const sweep = scout ? 2.16 : heavy ? -.94 : .45;
		// Each longblade wing has a hot leading edge and a recurved tip.
		const wing: Frame[] = [
			[-2.18, s * .68, .17, .18, .12], [-.6, x * .44, .26, span * .31, .28],
			[1.12, x * .53, .38, span * .45, .47], [2.64, x * .63, .28, span * .33, .28],
			[3.6, x * .84, .12, span * .09, .09],
		];
		b.loft(dark, wing);
		b.loft(blood, wing.map(([z, a, y, w, h]) => [z - .17, a, y + h * .48, w * .98, h * .77]));
		b.loft(copper, wing.map(([z, a, y, w]) => [z - .14, a + w * s * .91, y + .1, .084, .094]));
		b.loft(ember, wing.map(([z, a, y, w]) => [z, a + w * s * .95, y, .114, .048]), true);
		const blade: Frame[] = [
			[sweep - 1.58, .89 * x, -.96, .036, .035], [sweep, x, -.33, .25, .33],
			[2.36, x * .91, .27, .394, .47], [4.5, x * .76, .51, .081, .06],
		];
		b.loft(blood, blade);
		b.loft(copper, blade.map(([z, a, y, w, h]) => [z, a + w * s * .84, y, w * .24, h * .84]));
		b.loft(ember, blade.map(([z, a, y, w, h]) => [z, a, y + h, w * .23, .049]), true);
		// Scalloped cooling vanes behind the wing root.
		for (let i = 0; i < 5; i++) {
			const a = s * (i * .25 + .76);
			b.loft(i === 4 ? copper : blood, [
				[-1.26 + i * .36, .68 * a, .62, .09, .06], [1.68, a, .83 - i * .031, .24, .31],
				[4.68 - i * .28, a * 1.16, .59 + i * .12, .063, .09],
			]);
		}
		rocket(b, s * 1.22, .26, 3.84, .84, .59, ember);
		if (!scout) {
			const port = s < 0;
			const bridge = [s * .247, 1.34, .75] as const;
			const peak = [s * .445, 1.41, 1.33] as const;
			const rear = [s * .325, 1.47, 2.09] as const;
			b.deck(port ? bridge : peak, port ? peak : bridge, gold, 9);
			b.deck(port ? peak : rear, port ? rear : peak, gold, 10);
			for (const y of [-.34, -.148]) {
				const tip = [s * .572, y, -3.1] as const, end = [s * .863, y + .22, -1] as const;
				b.deck(port ? tip : end, port ? end : tip, gold, 25, .026);
			}
			// Bands of windows follow the wing's leading edge down to the root.
			const root = [x * .751, .397, -.77] as const;
			const edge = [x * .978, .61, .95] as const;
			b.deck(port ? root : edge, port ? edge : root, gold, 22);
			const tip = [x + s * .282, -.42, sweep] as const;
			const elbow = [x * .91 + s * .438, .12, 2.36] as const;
			b.deck(port ? tip : elbow, port ? elbow : tip, ember, 17);
			b.loft(iron, [[-.87, gunX * .68, .48, .055, .08], [.85, gunX, .88, .33, .21], [2.42, gunX, .43, .28, .31]]);
			b.loft(copper, [[-.72, gunX * .71, .61, .036, .038], [.87, gunX, 1.091, .09, .048], [2.34, gunX, .756, .11, .038]]);
			for (let i = 0; i < 3; i++) {
				turret(b, gunX * (1 - i * .074), 1.08 - i * .127, .86 - i * .4, blood);
				b.block(gold, gunX + s * .2, .975 - i * .086, 1.26 + i * .34, .047, .042, .166, true);
			}
			b.deck([gunX - .25, .54, 2.426], [gunX + .25, .54, 2.426], gold, 8, .032);
			turret(b, gunX, .773, 2.27, blood, true);
			b.block(copper, x * .355, .916, 3.22, .32, .083, .48);
			turret(b, x * .355, 1.001, 3.23, dark, true);
		}
		if (heavy) {
			b.loft(blood, [[-4.1, x * .51, .83, .04, .05], [-1.38, x * .44, .34, .53, .48], [1.7, x * .49, -.12, .76, .72], [4.15, x * .56, -.34, .5, .28]]);
			b.loft(gold, [[-4.1, x * .51, .91, .055, .031], [-1.38, x * .44, .86, .12, .088], [.74, x * .49, .84, .08, .038]], true);
			rocket(b, s * 2.52, -.32, 4.42, .89, .55, ember);
			for (let i = 0; i < 3; i++) {
				turret(b, x * .47, .908 + i * .053, -1.55 - i * .625, copper);
			}
			antenna(b, gunX, 1.14, 1.53, ember);
		}
	}
};

const choir = function (b: Shipwright, hull: Hull) {
	const scout = hull === 'frigate';
	const heavy = hull === 'dreadnought';
	const span = scout ? 1.64 : heavy ? 3.8 : 3.1;

	// A suspended white-hot resonator inside nested, broken arches.
	b.loft([amethyst, violet, 0xc296ff, 0xfff6ff, 0xe6c3ff, violet, amethyst], [
		[-2.31, 0, 0, .08, .08], [-1.66, 0, 0, .34, .34], [-.94, 0, 0, .7, .7],
		[-.17, 0, 0, .92, .92], [.65, 0, 0, .82, .82], [1.4, 0, 0, .57, .57], [2.08, 0, 0, .16, .16],
	], true);
	b.light(violet, 0, 0, 0, 10);
	// Broken luminescent ribs suspend the reactor between the arches.
	b.radial(8, () => {
		b.loft(pearl, [[-1.96, .32, 0, .09, .05], [-1.17, .853, 0, .08, .036], [-.76, .951, 0, .025, .02]]);
		b.loft(amethyst, [[.5, .998, 0, .028, .028], [1.33, .85, 0, .07, .07], [1.93, .34, 0, .156, .088]]);
	}, 'z');
	for (const s of sides) {
		b.light(0xc490ff, s * .96, 0, -.08, 5.5);
		const y = scout ? 1.87 : heavy ? 1.78 : 1.22;
		b.loft(amethyst, [[-5, 0, .72 * s, .036, .061], [-2, 0, y * s, .36, .21], [1.2, 0, y * s * 1.09, .5, .42], [3.67, 0, .74 * s, .32, .27], [4.99, 0, .43 * s, .04, .04]]);
		b.loft(pearl, [[-5, 0, .72 * s, .043, .061], [-2, 0, (y + .21) * s, .145, .099], [1.2, 0, (y * 1.09 + .42) * s, .23, .14], [3.67, 0, 1.01 * s, .08, .05]]);
		const crownY = (y * 1.09 + .515) * s;
		b.loft(dark, [[-.13, 0, crownY - s * .18, .091, .08], [1.12, 0, crownY, .32, .115], [1.67, 0, crownY - s * .04, .25, .15]]);
		b.deck([-.235, crownY - s * .04, 1.676], [.235, crownY - s * .04, 1.676], 0xf0bcff, 9);
		if (!scout) {
			for (const side of sides) {
				const fore = [side * .365, s * y, -2] as const, peak = [side * .505, s * y * 1.09, 1.2] as const;
				const tail = [side * .325, s * .74, 3.67] as const;
				b.deck(side < 0 ? fore : peak, side < 0 ? peak : fore, 0xe6c2ff, 36);
				b.deck(side < 0 ? peak : tail, side < 0 ? tail : peak, 0xf7dbff, 29);
				b.loft(pearl, [[.89, side * .124, crownY, .07, .035], [1.56, side * .186, crownY + s * .27, .074, .11], [2.46, side * .211, crownY + s * .413, .018, .013]]);
			}
		}
		for (let i = 0; i < (heavy ? 2 : 1); i++) {
			const curve = function (offset: number, step: number): Frame {
				const u = (step + offset) / 24;
				const angle = (u - .5) * 2.49;
				const arch = Math.cos(angle);
				const w = (.033 + .57 * arch ** 2) * (i ? .6 : 1);
				const lift = scout ? 1.4 * Math.sin(angle) : (i ? -1.32 : 1.03) * Math.sin(angle * 2);
				return [4.8 * Math.sin(angle), s * (span - i * 1.21) * arch, lift, w, w * 1.14];
			};
			const path = Array.from({ length: 25 }, (_, j) => curve(0, j));
			b.loft(dark, path);
			b.loft(violet, path.map(([z, x, h, w]) => [z, x + s * w, h, w * .11, w * .245]), true);
			b.loft(0xf5a9ff, path.map(([z, x, h, w]) => [z, x - s * w, h, w * .12, w * .32]), true);
			if (!scout) {
				const windows = function (index: number) {
					const [z, x, h, w] = curve(0, index);
					return [x + s * w * 1.015, h + .345 * w, z] as const;
				};
				for (let j = 4; j < 20; j++) {
					const left = windows(j), right = windows(j + 1);
					b.deck(s < 0 ? left : right, s < 0 ? right : left, 0xf7ccff, 5, .024);
				}
			}
			for (let k = 0; k < 24; k += 4) {
				const plates = Array.from({ length: 5 }, (_, j) => curve(j ? -.07 : .07, k + j));
				for (const face of sides) {
					b.loft(k === 8 || k === 12 ? amethyst : pearl, plates.map(([z, x, h, w]) => [z, x, h + face * w * .97, w * .94, w * .54]));
				}
			}
		}
		const x = s * span;
		b.loft(amethyst, [[-1.6, x * .86, -.21, .087, .19], [.64, x * .85, .21, .55, .68], [3.1, x * .47, .35, .5, .43], [4.56, s * .82, .042, .33, .36]]);
		b.loft(violet, [[-.68, x * .86, .35, .024, .05], [.64, x * .85, .91, .12, .09], [3.1, x * .47, .78, .13, .062], [4.56, s * .82, .4, .072, .08]], true);
		if (!scout) {
			for (let j = 0; j < 3; j++) {
				const z = 2.7 + j * .42;
				const t = x * (.533 - j * .07), h = .814 - j * .054;
				b.loft(dark, [[z - .175, t, h, .08, .04], [z, t, h + .083, .14, .09], [z + .22, t, h, .12, .05]]);
				b.block(0xffccff, t, h + .07, z + .14, .068, .056, .186, true);
			}
		}
		rocket(b, s * .83, .07, 4.66, .63, .72, violet);
	}
};

const palette = {
	union: [white, red, azure], crown: [blood, copper, ember], choir: [amethyst, pearl, violet],
} as const;

const transport = function (b: Shipwright, faction: Faction) {
	const [base, trim, light] = palette[faction];
	b.block(iron, 0, 0, 0, 1.56, 1.36, 8.6);
	b.loft(base, [[-5, 0, .12, .92, .68], [-4.24, 0, .18, 1.32, 1.14], [-3.3, 0, .06, 1.29, .89]]);
	b.block(dark, 0, .39, -4.94, 1.67, .37, .21);
	b.block(light, 0, .43, -5, 1.43, .19, .104, true);
	b.block(trim, 0, .74, 0, .61, .19, 6.88);
	for (const s of sides) {
		for (let i = 0; i < 5; i++) {
			const z = i * 1.32 - 2.54;
			b.block(i % 3 ? base : trim, s * 1.24, 0, z, 1.61, 1.78, 1.24);
			for (const k of sides) b.block(iron, s * 1.24, 0, z + k * .47, 1.67, 1.83, .13);
			b.block(steel, s * 1.24, .92, z, .56, .1, .55);
			b.block(light, s * 1.24, .99, z, .28, .055, .1, true);
		}
		b.block(base, s * .99, 0, 3.85, 1.76, 1.89, 1.06);
		rocket(b, s * .99, 0, 4.99, 1.29, 1.26, light);
	}
};

const station = function (b: Shipwright, faction: Faction) {
	const [base, trim, light] = palette[faction];
	const count = faction === 'crown' ? 6 : faction === 'union' ? 8 : 12;
	const radius = faction === 'crown' ? 3.17 : 3.94;
	b.block(iron, 0, 0, 0, 1.58, 5.3, 1.58);
	b.block(base, 0, 0, 0, 2.72, 2.56, 2.72);
	b.block(trim, 0, 0, 0, 2.88, .58, 2.88);
	for (const s of sides) {
		b.block(light, 0, s * 1.48, 0, 1.82, .12, 1.82, true);
		b.block(base, 0, s * 2.07, 0, 1.98, .96, 1.98);
		b.block(steel, 0, s * 2.8, 0, .59, .89, .59);
		b.block(light, 0, s * 3.29, 0, .31, .19, .31, true);
		b.light(light, 0, s * 3.29, 0, 2.13);
	}
	b.radial(count, () => {
		const length = 2 * radius * Math.tan(Math.PI / count);
		b.block(steel, 2.4, 0, 0, 2.7, .47, .56);
		b.block(trim, 2.58, .27, 0, 2.3, .09, .26);
		b.block(iron, radius, 0, 0, 1.24, .79, length);
		b.block(light, radius + .61, 0, 0, .053, .15, length * .8, true);
		for (const s of sides) {
			b.block(base, radius, .52 * s, 0, 1.41, .57, length * .77);
			b.block(trim, radius, .82 * s, 0, 1.29, .087, length * .29);
			if (faction === 'crown') {
				b.loft(copper, [[-.58, radius, 1.3 * s, .48, .66], [0, radius + .89, 1.7 * s, .78, 1.3], [.58, radius, 1.3 * s, .48, .66]]);
			} else if (faction === 'choir') {
				b.block(pearl, radius, s * 1.62, 0, .54, .34, length * .9);
				b.block(light, radius, s * 1.87, 0, .31, .12, length * .59, true);
			}
		}
		if (faction === 'union') battery(b, radius, .91, 0);
	});
};

const paint = {
	union: { armor: white, trim: red, glow: azure },
	crown: { armor: copper, trim: blood, glow: ember },
	choir: { armor: pearl, trim: amethyst, glow: violet },
};

// A narrow lance with the drives carried outboard on swept wings.
const corvette = function (b: Shipwright, faction: Faction) {
	const { armor, trim, glow } = paint[faction];
	const swept = faction === 'crown';
	const span = swept ? 2.55 : 3.25;
	const stern = swept ? 2.1 : 4.95;
	b.loft(iron, [[-5, 0, 0, .16, .14], [-1, 0, 0, .91, .52], [2, 0, 0, 1, .67], [4.35, 0, 0, .51, .36]]);
	b.loft(armor, [[-4.9, 0, .12, .18, .09], [-.5, 0, .36, .94, .32], [2, 0, .42, 1.04, .4], [4, 0, .27, .56, .2]]);
	b.loft(trim, [[-4.8, 0, .2, .08, .04], [-.4, 0, .68, .21, .05], [2, 0, .82, .14, .05]]);
	b.block(dark, 0, .84, .87, 1.17, .41, 1.44);
	b.deck([.57, .93, .14], [-.57, .93, .14], ice, 12, .075);
	b.block(armor, 0, 1.1, .9, 1.24, .15, 1.41);
	antenna(b, 0, 1.39, 1.44, glow);
	rocket(b, 0, 0, 4.99, .98, .65, glow);
	for (const s of sides) {
		const x = s * span;
		const lift = faction === 'choir' ? 1.35 : -.32;
		b.loft(armor, [[-2, s * .54, 0, .22, .1], [stern - 2.5, x * .6, lift * .5, span * .49, .25], [stern - 1, x, lift, .42, .17]]);
		b.loft(trim, [[stern - 4.6, x, lift, .19, .18], [stern - 1.4, x, lift, .56, .52], [stern - .35, x, lift, .45, .4]]);
		b.loft(armor, [[stern - 4, x, lift + .18, .2, .12], [stern - 1.5, x, lift + .36, .57, .23], [stern - .6, x, lift + .32, .46, .14]]);
		rocket(b, x, lift, stern, .9, .79, glow);
		b.loft(trim, [[-3.72, s * .43, .08, .27, .13], [-2.22, s * .48, .12, .39, .19], [-1.45, s * .46, .12, .27, .12]]);
		b.deck([s * .59, .9, .87 + s * .62], [s * .59, .9, .87 - s * .62], ice, 9, .055);
		b.block(iron, s * .64, .08, -2.95, .25, .35, 2.44);
		b.block(glow, s * .64, .08, -4.18, .18, .22, .05, true);
		turret(b, s * .68, .846, 1.77, steel, true);
	}
};

// Twin armored launch tubes flank a recessed bridge and a tall engine block.
const destroyer = function (b: Shipwright, faction: Faction) {
	const { armor, trim, glow } = paint[faction];
	const spread = faction === 'choir' ? 2.55 : 1.24;
	b.loft(iron, [[-1.94, 0, -.15, .54, .34], [.54, 0, 0, 1.84, .81], [3.4, 0, 0, 1.48, .94], [4.64, 0, 0, 1.15, .68]]);
	b.loft(armor, [[-.97, 0, .37, .45, .22], [1.64, 0, .8, 1.21, .54], [3.8, 0, .68, .82, .39]]);
	b.block(dark, 0, 1.39, 1.88, 1.56, .42, 1.32);
	b.deck([.75, 1.46, 1.21], [-.75, 1.46, 1.21], ice, 16, .082);
	b.block(armor, 0, 1.65, 1.88, 1.65, .18, 1.39);
	antenna(b, 0, 1.97, 2.33, glow);
	battery(b, 0, .91, .04);
	for (const s of sides) {
		const x = s * spread;
		const aft = faction === 'crown' ? 2.79 : 1.76;
		b.loft(steel, [[-5, x, 0, .51, .49], [-2, x, 0, .72, .68], [1, s * 1.52, 0, .85, .78], [3.9, s * aft, 0, .59, .52]]);
		b.block(dark, x, 0, -5, .8, .77, .07);
		b.block(glow, x, 0, -5.04, .47, .42, .03, true);
		b.loft(armor, [[-4.84, x, .4, .53, .2], [-1, x, .57, .76, .34], [1.3, s * 1.56, .59, .89, .4], [3.73, s * aft, .37, .61, .22]]);
		for (let i = 0; i < 4; i++) b.block(trim, x, .68 + i * .056, -4 + i * .64, .94, .1, .32);
		b.deck([s * .79, 1.46, 1.88 + s * .55], [s * .79, 1.46, 1.88 - s * .55], ice, 10, .06);
		battery(b, s * 1.53, .99, .92);
		b.loft(trim, [[1.69, s * 1.59, .36, .32, .28], [3.49, s * aft, .81, .21, faction === 'crown' ? 1.62 : .58], [4.25, s * aft, .57, .12, .27]]);
		rocket(b, s * aft, 0, 4.65, 1.09, .96, glow);
		rocket(b, s * .58, 0, 5, 1.04, 1.24, glow);
	}
};

const models = new Map<string, Group>();

export const createShip = function (faction: Faction, hull: Hull): Group {
	const key = faction + '-' + hull;
	let template = models.get(key);
	if (!template) {
		const builder = new Shipwright();
		if (hull === 'station') station(builder, faction);
		else if (hull === 'transport') transport(builder, faction);
		else if (hull === 'corvette') corvette(builder, faction);
		else if (hull === 'destroyer') destroyer(builder, faction);
		else ({ union, crown, choir })[faction](builder, hull);
		template = builder.build();
		template.name = key;
		models.set(key, template);
	}
	return template.clone();
};

export const animateShip = function (model: Group, time: number, throttle: number) {
	const burn = .76 + .61 * Math.abs(throttle) + .042 * Math.sin(time * 17);
	for (const child of model.children) {
		if (child instanceof Sprite) {
			child.scale.x = child.scale.y = child.scale.z * burn;
		}
	}
};

export const disposeShipAssets = function () {
	for (const model of models.values()) {
		for (const child of model.children) {
			if (child instanceof Mesh) child.geometry.dispose();
		}
	}
	models.clear();
	disposePlating();
};
