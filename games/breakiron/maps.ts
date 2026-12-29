export const mapNames = ['Copper Wash', 'Glassport', 'Ashfall'] as const;

export interface Block {
	x: number;
	z: number;
	w: number;
	d: number;
	h: number;
	hp: number;
	kind: 'rock' | 'tower' | 'fuel' | 'depot';
}

const rock = function (x: number, z: number, w: number, d: number, h: number): Block {
	return { kind: 'rock', x, z, w, d, h, hp: Infinity };
};
const tower = function (x: number, z: number, h = 16): Block {
	return { kind: 'tower', x, z, w: 12, d: 12, h, hp: 110 };
};
const depot = function (x: number, z: number, alongZ = false): Block {
	return { kind: 'depot', x, z, w: alongZ ? 9 : 19, d: alongZ ? 19 : 9, h: 6, hp: 65 };
};
const fuel = function (x: number, z: number): Block {
	return { kind: 'fuel', x, z, w: 6, d: 6, h: 7, hp: 24 };
};

export const makeMap = function (index: number): Block[] {
	switch (index) {
		case 1: // Crane lanes around the central freight yard
			return [
				rock(-47, -77, 22, 12, 14), tower(30, -81), depot(71, -51), depot(-70, -46),
				depot(-22, -49, true), fuel(-14, -57), tower(53, -34, 19), fuel(63, -33),
				tower(-47, -20), depot(19, -17, true), rock(86, -22, 12, 10, 8),
				depot(-19, 12, true), fuel(-13, 25), depot(-54, 14), fuel(37, -9),
				tower(46, 14), rock(-87, 33, 12, 19, 10), depot(21, 50, true),
				depot(71, 46), depot(-68, 57), fuel(15, 63), tower(-31, 73, 19),
				rock(48, 79, 20, 12, 13),
			];
		case 2: // The caldera's broken rim leaves paths through to the center
			return [
				tower(-29, -81), depot(40, -78), fuel(27, -75), rock(72, -49, 16, 13, 9),
				depot(-79, -45, true), fuel(-71, -33), rock(-41, -39, 17, 14, 15),
				rock(24, -35, 15, 18, 8), tower(59, -13, 21), fuel(49, -9),
				tower(-16, -14, 11), depot(-51, 4), rock(18, 8, 13, 21, 11),
				fuel(29, 4), rock(-25, 32, 19, 16, 12), tower(-63, 32, 19),
				rock(47, 37, 16, 16, 10), depot(86, 37, true), depot(-33, 73),
				fuel(-20, 67), tower(25, 65), rock(54, 85, 12, 16, 9),
			];
		default: // Long, open wash crossed by short roads to the mine
			return [
				rock(-45, -72, 24, 16, 15), depot(26, -77), tower(73, -49),
				tower(-74, -39, 19), fuel(-64, -34), depot(-21, -43, true), fuel(26, -33),
				rock(44, -28, 18, 17, 11), depot(17, -9, true), rock(-33, -6, 15, 18, 10),
				depot(-76, 25), fuel(-17, 7), tower(63, 17, 17), fuel(55, 27),
				tower(-23, 34, 14), rock(26, 38, 21, 12, 9), rock(-55, 56, 13, 21, 12),
				depot(76, 49), depot(-27, 76), fuel(42, 70), tower(52, 78),
			];
	}
};
