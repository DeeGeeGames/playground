import type { Biome } from './terrain';

type Palette = {
	haze: number;
	zenith: number;
	sun: number;
	ambient: number;
	bounce: number;
	low: number;
	high: number;
	stone: number;
	cliff: number;
	snowLine: number;
};

// All colours here are sRGB. Ground, skyline and the near shadow light share
// one palette so that the change in scale during boarding doesn't change the weather.
export const palettes: Record<Biome, Palette> = {
	pass: {
		haze: 0xb9d0dd, zenith: 0x407ba0, sun: 0xffe2b1, ambient: 0xc2deff, bounce: 0xc9a98a,
		low: 0x43573e, high: 0x918262, stone: 0x61635e, cliff: 0x677684, snowLine: 305,
	},
	mesa: {
		haze: 0xf4c99c, zenith: 0x3876a0, sun: 0xffdfad, ambient: 0xffe6ce, bounce: 0xe1996b,
		low: 0xb56838, high: 0xe1ac6e, stone: 0x934329, cliff: 0xb96442, snowLine: 1200,
	},
	alpine: {
		haze: 0xcce5f5, zenith: 0x214476, sun: 0xe3efff, ambient: 0xb9dcff, bounce: 0xb5cbdc,
		low: 0x79acbf, high: 0xdae7ed, stone: 0x566c89, cliff: 0x4c6686, snowLine: 115,
	},
	woodland: {
		haze: 0xffdaa0, zenith: 0x6696a2, sun: 0xffd697, ambient: 0xffebcf, bounce: 0xa07d54,
		low: 0x434c27, high: 0x9e873f, stone: 0x74583e, cliff: 0x554a46, snowLine: 980,
	},
	caldera: {
		haze: 0xe69478, zenith: 0x2a2432, sun: 0xffb777, ambient: 0xe4cec9, bounce: 0xcf5940,
		low: 0x302d39, high: 0x716866, stone: 0x342d33, cliff: 0x413844, snowLine: 1250,
	},
};
