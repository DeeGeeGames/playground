import type { Gun } from './arsenal';
import { Plating, black, bone, brass, carbon, edge, iron, sides, steel } from './plating';

export type Mount = 'fin' | 'shield' | 'rack' | 'gun' | 'dish' | 'drum' | 'plate' | 'stack' | 'rail' | 'jet' | 'mantle';

const bore = function (part: Plating, x: number, y: number, z: number, size: number) {
	part.drum(x, y, z, size, .1, steel);
	part.drum(x, y, z - .054, size * .78, .02, black);
};

// Stagger the launch tubes so the outer casing can taper over their shoulders.
const launcher = function (part: Plating, x: number, y: number, z: number, size: number, rear?: number) {
	part.drum(x, y, z + .1, size * 3.67, .23, carbon);
	for (let i = 0; i < 7; i++) {
		const angle = i * Math.PI / 3;
		const r = i === 6 ? 0 : size * 2.21;
		const u = x + Math.sin(angle) * r, v = y + Math.cos(angle) * r;
		bore(part, u, v, z - .034, size);
		part.drum(u, v, z - .155, size * .18, .16, i % 2 ? bone : brass, 'z', size * .63);
		if (rear !== undefined) {
			part.drum(u, v, rear, size * .94, .14, steel);
			part.drum(u, v, rear + .075, size * .72, .04, black);
		}
	}
};

export const hardpoint = function (part: Plating, mount: Mount, side: number, paint: number, trim: number) {
	// The exposed trunnion and its fastener stay visible below the shoulder shroud.
	part.drum(.41 * side, -.035, -.02, .345, .28, iron, 'x');
	part.drum(.58 * side, -.035, -.02, .23, .095, steel, 'x');
	part.drum(.64 * side, -.035, -.02, .14, .085, carbon, 'x');
	const out = side * .16;
	switch (mount) {
		case 'mantle':
		case 'plate':
			part.shell('y', paint, [
				[-.22, out, -.02, 1, 1.37], [.03, out, -.07, 1.19, 1.87],
				[.38, .06 * side, .01, 1.09, 1.66], [.69, -.1 * side, .23, .58, .99],
			]);
			part.shell('y', trim, [
				[.31, .084 * side, -.016, 1.138, 1.735], [.43, .041 * side, .045, 1.049, 1.612],
			]);
			part.shell('z', iron, [
				[.64, 0, .18, .88, .68], [.94, .04 * side, .12, .72, .54],
				[1.13, .1 * side, .025, .52, .39],
			]);
			part.drum(.1 * side, .025, 1.15, .17, .09, carbon);
			part.drum(.1 * side, .025, 1.2, .092, .035, steel);
			if (mount === 'mantle') {
				part.hose([[.34 * side, .52, .08], [.43 * side, .72, .3], [.38 * side, .7, .71], [.3 * side, .25, .82]], .05, steel);
				part.drum(-.13 * side, .67, .49, .078, .26, iron, 'y');
				part.drum(-.13 * side, .91, .49, .027, .54, steel, 'y');
				part.plate(.13 * side, .09, -.989, .36, .09, .05, carbon, -.31);
			}
			break;
		case 'rack':
			part.shell('y', iron, [[-.16, 0, 0, .7, 1.28], [.47, out, .08, .48, .79]]);
			part.shell('z', paint, [
				[-.78, out, .65, 1.25, 1.37, .55], [-.51, out, .65, 1.36, 1.46, .56],
				[.48, out, .69, 1.32, 1.34, .6], [1.04, out, .65, 1.12, 1.25, .58],
			]);
			part.drum(out, .65, 1.04, .62, .14, iron);
			launcher(part, out, .65, -.929, .17, 1.14);
			part.shell('z', trim, [[-.48, out, .65, 1.39, 1.49, .56], [-.28, out, .66, 1.38, 1.46, .56]]);
			part.hose([[side * .62, .44, -.29], [side * .84, .22, -.06], [side * .77, .12, .58], [side * .4, .31, .82]], .062, carbon);
			part.plate(out, 1.356, .05, .175, .087, .84, iron, .02);
			break;
		case 'gun':
			part.shell('z', paint, [
				[-1.1, out, .42, .75, .73], [-.58, out, .44, .99, 1.04], [.34, .06 * side, .39, 1.13, 1.11], [.93, 0, .18, .61, .76],
			]);
			part.drum(out, .42, -1.12, .36, .29, carbon);
			part.drum(out, .42, -1.57, .186, .88, steel, 'z', .27);
			part.drum(out, .42, -1.36, .285, .16, trim);
			part.drum(out, .42, -2.04, .27, .43, iron, 'z', .205);
			bore(part, out, .42, -2.26, .24);
			part.drum(0, .17, .99, .31, .18, iron);
			part.hose([[.34 * side, .69, -.37], [.58 * side, .95, -.24], [.55 * side, .94, .35], [.34 * side, .53, .75]], .065, steel);
			for (const y of [.03, .18, .33]) part.plate(0, y, 1.1, .42, .052, .14, steel, -.42);
			break;
		case 'rail':
			part.shell('z', paint, [[-.88, 0, .49, .71, .47], [-.15, 0, .51, .94, .87], [.49, 0, .5, .89, .98], [1.17, 0, .28, .51, .61]]);
			for (const s of sides) {
				const x = s * .28;
				part.shell('z', iron, [[-2.65, x, .5, .145, .26], [-2.38, x, .52, .2, .42], [-.41, x, .52, .22, .53]]);
				part.drum(x, .51, -2.29, .16, .16, trim);
				part.drum(x, .41, 1.1, .14, .29, steel);
			}
			part.drum(0, .5, -1.21, .11, 1.27, steel);
			break;
		case 'fin':
			part.shell('y', paint, [[-.24, 0, -.13, .83, 1.33], [.34, out, .06, .83, 1.41], [.76, side * .42, .44, .33, .88], [1.58, side * .75, 1, .12, .47]]);
			part.shell('y', trim, [[.72, side * .41, .41, .38, .94], [.93, side * .5, .56, .313, .86]]);
			part.drum(out, .19, .73, .2, .32, carbon);
			break;
		case 'shield':
			part.shell('y', paint, [[-1.3, side * .72, .19, .19, .84], [-.56, side * .66, -.11, .42, 1.65], [.23, side * .47, -.08, .8, 1.89], [.83, .05 * side, .16, .89, 1.13]]);
			part.plate(side * .72, .17, -.16, .21, .38, 1.71, trim, -.11, side * .34);
			part.drum(.85 * side, -.33, -.1, .31, .17, steel, 'x');
			part.drum(.94 * side, -.33, -.1, .225, .08, carbon, 'x');
			break;
		case 'drum':
			part.drum(out, .38, .15, .69, 1.52, paint, 'z', .52);
			part.drum(out, .38, -.59, .74, .22, iron);
			part.drum(out, .38, -.74, .642, .11, carbon);
			for (let i = 0; i < 6; i++) {
				const x = out + Math.sin(i * Math.PI / 3) * .397, y = .38 + Math.cos(i * Math.PI / 3) * .397;
				part.drum(x, y, -.95, .151, .4, iron);
				bore(part, x, y, -1.139, .143);
			}
			part.drum(out, .38, .88, .55, .14, trim);
			part.drum(out, .38, 1, .414, .23, iron, 'z', .27);
			part.drum(out, .38, 1.12, .21, .09, black);
			break;
		case 'stack':
			part.shell('z', paint, [[-.92, out, .06, .72, .32], [-.17, 0, .26, 1.15, .94], [.76, 0, .21, 1.15, .94]]);
			for (const s of sides) {
				const y = 1.27 + s * .13;
				part.drum(.288 * s, y / 2, .48, .264, y, steel, 'y');
				part.drum(.288 * s, y, .48, .29, .28, carbon, 'y', .24);
				part.drum(.288 * s, y + .145, .48, .188, .034, black, 'y');
				part.drum(.288 * s, y - .25, .48, .28, .115, trim, 'y');
			}
			break;
		case 'jet':
			part.shell('z', paint, [[-1.01, 0, .23, .76, .38], [-.33, .07 * side, .28, 1.07, .97], [.58, out, .13, 1.13, 1.13], [1.05, out, .13, .92, .92]]);
			part.drum(out, .13, 1.19, .435, .52, iron,'z', .535);
			part.drum(out, .13, 1.49, .535, .14, steel);
			part.drum(out, .13, 1.56, .425, .06, black);
			part.drum(out, .13, 1.59, .193, .09, brass);
			part.shell('y', trim, [[.11, .57 * side, .54, .2, .78], [.75, .75 * side, 1, .1, .33]]);
			break;
		case 'dish':
			part.shell('z', paint, [[-.89, 0, .07, .68, .42], [-.13, 0, .23, .9, .77], [.82, 0, .08, .51, .48]]);
			part.drum(0, .69, .17, .1, .53, carbon, 'y');
			part.drum(0, 1.06, .09, .56, .29, steel, 'z', .24);
			part.drum(0, 1.06, -.061, .425, .06, iron);
			part.drum(0, 1.06, -.17, .09, .32, brass);
			part.drum(0, 1.06, .26, .24, .22, trim);
			break;
	}
};

export const weapon = function (part: Plating, gun: Gun, paint: number, trim: number) {
	// Recoil cradle, breech counterweight and two exposed return cylinders.
	part.shell('z', paint, [
		[-1.06, 0, -.105, .65, .67], [-.58, 0, -.04, .91, .88],
		[.17, 0, .03, .93, .86], [.533, 0, .04, .61, .68],
	]);
	part.shell('z', iron, [[-.83, 0, -.34, .55, .23], [-.17, 0, -.38, .74, .32], [.43, 0, -.22, .4, .37]]);
	for (const s of sides) {
		part.drum(.347 * s, -.28, -.88, .077, .934, edge);
		part.drum(.347 * s, -.28, -.42, .104, .48, carbon);
		part.drum(.347 * s, -.28, -.69, .101, .087, brass);
	}
	part.drum(0, -.1, -1.066, .36, .24, carbon);
	switch (gun) {
		case 'rotary':
			for (let i = 0; i < 5; i++) {
				const x = Math.cos(i * Math.PI * .4) * .22, y = -.1 + Math.sin(i * Math.PI * .4) * .22;
				part.drum(x, y, -1.88, .095, 1.52, steel);
				bore(part, x, y, -2.615, .083);
			}
			part.drum(0, -.1, -2.31, .36, .17, iron);
			part.drum(0, -.1, -1.34, .39, .22, trim);
			break;
		case 'hunter': case 'sworn': case 'wire':
			part.drum(0, -.09, -1.37, .46, .59, paint, 'z', .373);
			launcher(part, 0, -.09, -1.794, .12);
			break;
		case 'cannon': case 'rail': {
			const radius = gun === 'rail' ? .117 : .195;
			const length = gun === 'rail' ? 2.35 : 1.75;
			part.drum(0, -.1, -1.2 - length / 2, radius, length, steel, 'z', radius + .04);
			part.drum(0, -.1, -1.47, .256, .65, iron, 'z', .314);
			part.drum(0, -.1, -1.71, .268, .14, trim);
			part.drum(0, .129, -1.39, .083, .94, steel);
			part.drum(0, .129, -1.84, .112, .137, iron);
			const end = -1.2 - length;
			part.shell('z', iron, [[end - .16, 0, -.1, .52, .54], [end + .03, 0, -.1, .59, .58], [end + .48, 0, -.1, .386, .412]]);
			bore(part, 0, -.1, end - .16, radius + .055);
			for (const z of [.01, .11, .21]) part.plate(0, .162, end + z, .24, .075, .055, black);
			break;
		}
		case 'mortar': case 'breach':
			part.drum(0, -.08, -1.49, .46, .83, iron, 'z', .38);
			part.drum(0, -.08, -1.79, .48, .15, trim);
			bore(part, 0, -.08, -1.936, .43);
			break;
		case 'mine': case 'bomb':
			part.shell('z', iron, [[-1.85, 0, -.23, .66, .4], [-1.57, 0, -.21, .81, .71], [-1, 0, -.12, .76, .7]]);
			for (const s of sides) part.drum(.187 * s, -.397, -1.33, .203, .78, trim, 'y');
			break;
		case 'torch': case 'flux': case 'slag':
			part.drum(0, -.09, -1.5, .22, .91, steel);
			part.drum(0, -.09, -1.92, .37, .41, trim, 'z', .265);
			bore(part, 0, -.09, -2.116, .32);
			part.hose([[.26, -.25, -.7], [.36, -.52, -.9], [.26, -.52, -1.7], [0, -.21, -1.91]], .067, brass);
			break;
		case 'gravity': case 'pulse': case 'beam': case 'plasma': case 'ion':
			for (const s of sides) {
				part.shell('z', iron, [
					[-2.31, .245 * s, -.13, .105, .18], [-2.09, .295 * s, -.1, .16, .47],
					[-1.62, .32 * s, -.06, .205, .66], [-1.09, .24 * s, -.07, .17, .55],
				]);
				part.shell('z', trim, [[-1.89, .308 * s, -.07, .21, .605], [-1.74, .32 * s, -.06, .232, .665]]);
				if (gun === 'gravity') bore(part, s * .238, -.128, -2.313, .129);
			}
			part.drum(0, -.1, -1.51, .16, .79, steel);
			for (const z of [-1.38, -1.59, -1.8]) part.drum(0, -.1, z, .217, .09, carbon);
			part.drum(0, -.1, -1.92, .137, .08, black);
			part.drum(0, -.1, -1.97, .086, .03, 0x93cccc);
			break;
	}
};
