import type { Shipwright } from './shipwright';

export const iron = 0x202e43;
export const dark = 0x0d1526;
export const steel = 0x66788d;
export const white = 0xf7faf9;
export const silver = 0xb6c6d1;
export const red = 0xf23d24;
export const azure = 0x13bfff;
export const ice = 0xbfffff;
export const gold = 0xfcae45;
export const sides = [-1, 1];

export const rocket = function (b: Shipwright, x: number, y: number, z: number, w: number, h: number, color: number) {
	b.block(iron, x, y, z - .4, w, h, .8);
	b.block(steel, x, y, z - .17, w * 1.04, h * 1.04, .1);
	b.block(dark, x, y, z - .033, w * .97, h * .95, .08);
	b.block(color, x, y, z, w * .84, h * .74, .05, true);
	b.block(0xfffafa, x, y, z + .026, w * .72, h * .28, .02, true);
	b.light(color, x, y, z + .1, w * 3.4);
};

export const battery = function (b: Shipwright, x: number, y: number, z: number) {
	b.block(dark, x, y, z, .53, .18, .62);
	b.loft(silver, [[z - .25, x, y + .12, .16, .07], [z + .13, x, y + .15, .22, .13], [z + .28, x, y + .11, .17, .08]]);
	for (const s of sides) {
		b.block(iron, x + s * .095, y + .13, z - .39, .085, .09, .56);
		b.block(steel, x + s * .095, y + .13, z - .6, .102, .102, .09);
	}
};

// Secondary guns give the main batteries and superstructure a scale reference.
export const turret = function (b: Shipwright, x: number, y: number, z: number, color: number, aft = false) {
	b.block(dark, x, y, z, .235, .11, .26);
	b.block(color, x, y + .068, z, .18, .083, .21);
	for (const s of sides) b.block(steel, x + s * .046, y + .078, z + (aft ? .17 : -.17), .033, .033, .24);
};

export const antenna = function (b: Shipwright, x: number, y: number, z: number, lamp: number) {
	b.block(steel, x, y, z, .054, .51, .063);
	b.block(iron, x, y + .065, z, .4, .032, .064);
	b.block(lamp, x, y + .28, z, .04, .052, .04, true);
	for (const s of sides) b.block(steel, x + s * .15, y + .118, z, .022, .15, .031);
};
