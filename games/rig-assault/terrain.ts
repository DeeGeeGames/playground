// Broad, shallow folds keep cross-valley fire possible. The hills steepen only
// outside the manoeuvre area, where they join the surrounding mountain range.
export const ground = function (x: number, z: number): number {
	const rim = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 540);
	return 2.1 * Math.cos(x * .022) * Math.sin(z * .014)
		+ 1.4 * Math.sin((x + z) * .029) + 2.4 * Math.sin(x * .032)
		+ .48 * Math.cos(.061 * x - z * .053) + .001 * rim * rim;
};

type Site = 'bluff' | 'reservoir' | 'relay' | 'depot' | 'stack';
type Cover = Readonly<{ x: number; z: number; r: number; h: number; site: Site }>;

const site = function (site: Site, x: number, z: number, r: number, h: number): Cover {
	return { site, x, z, r, h };
};

// The strategic map, projectile traces and scenery all refer to these footprints.
// Stagger the shoulders of each pass, leaving a route across either flank.
export const obstacles: readonly Cover[] = [
	site('reservoir', -401, -97, 18, 23),
	site('reservoir', -397, -48, 15, 16),
	site('stack', -257, -102, 14, 27),
	site('depot', -262, -29, 19, 10),
	site('relay', -83, -34, 16, 18),
	site('depot', 76, -19, 20, 13),
	site('depot', -77, 32, 16, 12),
	site('stack', 86, 42, 12, 19),
	site('depot', 254, 83, 19, 13),
	site('depot', 396, 34, 15, 9),
	site('reservoir', 412, 103, 19, 19),
	site('stack', 251, 19, 12, 19),
	...[-1, 1].flatMap(function (d) {
		return [
			site('bluff', d * 481, d * 21, 34, 31),
			site('bluff', d * 409, d * 227, 24, 17),
			site('bluff', d * 221, d * 177, 28, 15),
			site('bluff', d * 174, d * 253, 21, 19),
			site('bluff', d * 164, d * -64, 35, 28),
			site('bluff', d * 86, d * -198, 24, 13),
			site('bluff', d * 252, d * -269, 22, 15),
			site('bluff', d * 432, d * -180, 32, 26),
			site('bluff', d * 172, d * 413, 37, 34),
			site('bluff', d * 487, d * 443, 31, 18),
			site('relay', d * 212, d * 490, 13, 15),
			site('depot', d * 82, d * 477, 17, 11),
			site('reservoir', d * 412, d * 474, 17, 20),
		];
	}),
];
