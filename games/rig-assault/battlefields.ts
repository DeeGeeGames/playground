import { front, kestrel, p, road, site, type Battlefield } from './terrain';

const rise = function (t: number) {
	const s = Math.max(0, Math.min(1, t));
	return s * s * (3 - 2 * s);
};
const mound = function (x: number, z: number) {
	return Math.exp(-x * x - z * z);
};
const bluff = function (x: number, z: number, radius: number, height: number) {
	return site('bluff', x, z, radius, height);
};

// The wash crosses the front twice. Elevated shelves on either side give
// support crews a view down into B, while the buttes screen the flanks.
export const redMesa: Battlefield = {
	name: 'Red Mesa', biome: 'mesa', boundary: 1000,
	description: 'Sandstone desert · Overlook the dry wash from the south rim.',
	fronts: [
		front(p(-665, -520), p(-545, 135), p(-460, 690)),
		front(p(110, -610), p(35, -20), p(0, 565)),
		front(p(515, -725), p(585, -180), p(720, 465)),
	],
	roads: [
		road(15, p(-790, -1104), p(-665, -520), p(-545, 135), p(-460, 690), p(-610, 1104)),
		road(17, p(290, -1104), p(110, -610), p(35, -20), p(0, 565), p(-150, 1104)),
		road(13, p(515, -1104), p(515, -725), p(585, -180), p(720, 465), p(985, 1104)),
		road(18, p(-1104, 20), p(-545, 135), p(-230, 90), p(35, -20), p(585, -180), p(1104, -160)),
		road(10, p(-460, 690), p(0, 565), p(340, 645), p(720, 465)),
		road(10, p(-665, -520), p(110, -610), p(515, -725)),
	],
	elevation(x, z) {
		const wash = z + 143 * Math.sin(x * .0038) + 28 * Math.cos(x * .009);
		const bank = Math.abs(wash) + 26 * Math.sin(x * .012 + z * .005);
		return -23 + 37 * rise((bank - 62) / 206) + 46 * rise((bank - 290) / 275)
			+ 42 * mound((x + 321) / 172, (z + 168) / 228) + 51 * mound((x - 290) / 172, (z - 205) / 250)
			+ 8 * Math.sin(x * .01 + z * .004) + 3.2 * Math.cos(z * .022 - x * .016);
	},
	obstacles: [
		site('reservoir', -649, 167, 23, 24), site('reservoir', -625, 219, 18, 17),
		site('stack', -466, 77, 18, 36), site('depot', -452, 173, 22, 14),
		site('relay', -50, -54, 17, 21), site('depot', 127, 24, 23, 12),
		site('stack', 482, -211, 15, 26), site('depot', 665, -246, 24, 14), site('depot', 691, -119, 19, 13),
		bluff(-862, 189, 60, 57), bluff(-774, -163, 48, 82), bluff(-828, 602, 66, 67),
		bluff(-364, -208, 69, 85), bluff(-274, -163, 23, 50), bluff(-290, -324, 42, 49),
		bluff(-350, 258, 46, 51), bluff(-238, 346, 63, 83), bluff(-143, 362, 24, 58),
		bluff(187, 133, 36, 49), bluff(291, 189, 58, 87), bluff(338, 265, 28, 51),
		bluff(479, 388, 49, 58), bluff(321, -326, 56, 68), bluff(237, -366, 29, 57),
		bluff(820, -512, 74, 69), bluff(852, 47, 59, 76), bluff(771, 101, 23, 51),
		bluff(-715, 778, 51, 56), bluff(-201, 833, 62, 81), bluff(538, 810, 54, 88),
		bluff(-478, -762, 73, 79), bluff(919, 709, 33, 41), bluff(-80, -822, 52, 62),
		site('depot', -540, -443, 20, 12), site('reservoir', 389, -742, 25, 18),
		site('relay', -610, 618, 20, 17), site('stack', 597, 452, 19, 36),
	],
	vents: [],
};

export const frostline: Battlefield = {
	name: 'Frostline', biome: 'alpine', boundary: 1100,
	description: 'Glacial highlands · Climb to the relay above two ice fields.',
	fronts: [
		front(p(-535, -790), p(-670, -195), p(-840, 495)),
		front(p(-135, -640), p(-80, 65), p(115, 770)),
		front(p(855, -525), p(605, 225), p(450, 865)),
	],
	roads: [
		road(14, p(-780, -1204), p(-535, -790), p(-670, -195), p(-840, 495), p(-865, 1204)),
		road(16, p(-125, -1204), p(-135, -640), p(-80, 65), p(115, 770), p(255, 1204)),
		road(12, p(1120, -1204), p(855, -525), p(605, 225), p(450, 865), p(270, 1204)),
		road(18, p(-1204, -510), p(-670, -195), p(-345, -150), p(-80, 65), p(280, 47), p(605, 225), p(1204, 610)),
		road(10, p(-840, 495), p(-433, 715), p(115, 770), p(450, 865)),
		road(10, p(-535, -790), p(-135, -640), p(415, -772), p(855, -525)),
	],
	elevation(x, z) {
		const ridge = x - z * .25 + 84 * Math.cos(z * .006);
		const valley = Math.abs(ridge) + 39 * Math.sin(z * .009);
		return 94 - 79 * rise((valley - 61) / 380) + 54 * rise((valley - 635) / 351)
			- 39 * mound((x + 176) / 339, (z + 352) / 167) - 36 * mound((x - 54) / 411, (z - 445) / 187)
			+ 12 * Math.cos(z * .009 - x * .003) + 5 * Math.sin((x + z) * .014);
	},
	obstacles: [
		site('stack', -754, -166, 14, 29), site('reservoir', -574, -250, 21, 16),
		site('reservoir', -534, -213, 16, 22), site('relay', -180, 61, 19, 23), site('depot', 22, 120, 22, 11),
		site('depot', 516, 256, 18, 10), site('depot', 700, 187, 23, 14), site('stack', 725, 231, 14, 33),
		bluff(-933, -612, 65, 61), bluff(-748, -472, 26, 37), bluff(-1013, -42, 49, 59),
		bluff(-531, 37, 45, 39), bluff(-432, 127, 68, 50), bluff(-392, 228, 32, 47),
		bluff(-343, -435, 55, 64), bluff(-389, -362, 27, 31), bluff(-960, 851, 66, 59),
		bluff(-233, 487, 43, 24), bluff(-345, 899, 77, 66), bluff(253, 466, 46, 53),
		bluff(305, 381, 42, 47), bluff(239, -217, 66, 77), bluff(322, -254, 20, 56),
		bluff(499, -321, 48, 39), bluff(456, -217, 27, 42), bluff(873, -72, 46, 63),
		bluff(795, 493, 65, 61), bluff(726, 549, 23, 34), bluff(769, 913, 58, 69),
		bluff(-347, -926, 54, 40), bluff(168, -844, 58, 68), bluff(614, -816, 52, 49),
		site('depot', -817, -758, 23, 16), site('relay', 350, -575, 14, 19),
		site('stack', -655, 516, 19, 33), site('reservoir', 758, 671, 20, 24),
	],
	vents: [],
};

const emberwood: Battlefield = {
	name: 'Emberwood', biome: 'woodland', boundary: 1200,
	description: 'Autumn forest · Follow the winding valley or cross the wooded ridges.',
	fronts: [
		front(p(-920, -380), p(-685, 275), p(-506, 940)),
		front(p(225, -895), p(95, -160), p(-75, 560)),
		front(p(615, -655), p(740, 125), p(943, 740)),
	],
	roads: [
		road(13, p(-790, -1304), p(-920, -380), p(-685, 275), p(-506, 940), p(-643, 1304)),
		road(12, p(429, -1304), p(225, -895), p(95, -160), p(-75, 560), p(-42, 1304)),
		road(12, p(505, -1304), p(615, -655), p(740, 125), p(943, 740), p(857, 1304)),
		road(17, p(-1304, 639), p(-685, 275), p(-434, 33), p(-185, -10), p(95, -160), p(368, -28), p(740, 125), p(1304, 96)),
		road(9, p(-920, -380), p(-414, -613), p(225, -895), p(615, -655)),
		road(9, p(-506, 940), p(-75, 560), p(393, 729), p(943, 740)),
		road(9, p(-434, 33), p(-587, -302), p(-414, -613)),
	],
	elevation(x, z) {
		const glen = z + 140 * Math.cos((x - 120) * .0047) + x * .06;
		return 21 * Math.sin(.006 * x - z * .002) + 15 * Math.cos(.009 * z + .004 * x)
			+ 36 * Math.sin(x * .008 + z * .004) * Math.cos(z * .006) - 33 * mound(0, glen / 156)
			+ 42 * mound((x + 148) / 276, (z - 519) / 251) + 5 * Math.sin(x * .016 + z * .013);
	},
	obstacles: [
		site('reservoir', -778, 236, 21, 16), site('stack', -809, 267, 14, 34),
		site('depot', -577, 295, 17, 10), site('relay', 187, -198, 22, 18), site('stack', 16, -212, 14, 26),
		site('depot', 656, 178, 19, 12), site('depot', 641, 221, 15, 9), site('reservoir', 827, 66, 23, 17),
		bluff(-1051, 61, 52, 23), bluff(-941, 290, 27, 17), bluff(-966, 755, 49, 36),
		bluff(-652, -91, 45, 26), bluff(-686, -156, 21, 15), bluff(-607, -683, 32, 22),
		bluff(-411, -345, 53, 37), bluff(-416, 303, 58, 41), bluff(-361, 372, 28, 24),
		bluff(-154, 185, 50, 27), bluff(-220, -178, 33, 22), bluff(-172, -467, 45, 24),
		bluff(233, 255, 36, 26), bluff(302, 213, 40, 34), bluff(382, -367, 67, 36),
		bluff(468, -340, 22, 17), bluff(499, 442, 34, 27), bluff(575, 465, 26, 25),
		bluff(920, -301, 41, 33), bluff(972, -362, 26, 26), bluff(1095, 305, 52, 29),
		bluff(-736, -888, 65, 51), bluff(8, -891, 41, 33), bluff(973, -786, 50, 29),
		bluff(271, 978, 51, 42), bluff(740, 888, 58, 26), bluff(-241, 995, 53, 36),
		site('depot', -939, -742, 20, 11), site('relay', 776, -555, 17, 17),
		site('reservoir', -800, 792, 23, 20), site('stack', 466, 857, 18, 33),
	],
	vents: [],
};

const cinder: Battlefield = {
	name: 'Cinder Rift', biome: 'caldera', boundary: 1300,
	description: 'Volcanic basin · Cross the crater rim to reach the buried relay.',
	fronts: [
		front(p(-645, -1035), p(-780, -210), p(-965, 552)),
		front(p(-330, -525), p(-115, 210), p(111, 946)),
		front(p(998, -773), p(755, -78), p(552, 632)),
	],
	roads: [
		road(16, p(-544, -1404), p(-645, -1035), p(-780, -210), p(-965, 552), p(-820, 1404)),
		road(13, p(-442, -1404), p(-330, -525), p(-115, 210), p(111, 946), p(352, 1404)),
		road(16, p(1039, -1404), p(998, -773), p(755, -78), p(552, 632), p(419, 1404)),
		road(19, p(-1404, -142), p(-780, -210), p(-505, 39), p(-115, 210), p(270, 188), p(755, -78), p(1404, -189)),
		road(11, p(-965, 552), p(-579, 758), p(111, 946), p(552, 632), p(985, 421), p(1083, 22), p(998, -773)),
		road(11, p(-645, -1035), p(-330, -525), p(417, -728), p(998, -773)),
	],
	elevation(x, z) {
		const radial = Math.hypot(x + 85, (z - 140) * 1.13) + 31 * Math.sin(x * .008 - z * .012);
		const rim = mound((radial - 520) / 188, 0);
		return 68 * rim - 52 * mound(radial / 335, 0) + 47 * rise((radial - 735) / 445)
			+ 14 * Math.sin(x * .009 + z * .003) + 8 * Math.sin(z * .015) * Math.cos(x * .018)
			+ 56 * mound((x - 139) / 223, (z - 920) / 218);
	},
	obstacles: [
		site('reservoir', -875, -261, 25, 23), site('stack', -845, -299, 15, 34),
		site('stack', -684, -248, 23, 39), site('stack', -634, -277, 20, 35),
		site('relay', -206, 253, 19, 25), site('reservoir', -52, 119, 25, 24),
		site('depot', 659, -113, 20, 11), site('depot', 825, -16, 18, 15), site('depot', 878, -26, 22, 16),
		bluff(-1080, -83, 50, 42), bluff(-962, -663, 63, 56), bluff(-569, -423, 58, 48),
		bluff(-430, -172, 64, 78), bluff(-333, -104, 39, 57), bluff(-591, 285, 76, 75),
		bluff(-487, 310, 26, 58), bluff(-451, 539, 47, 39), bluff(-278, 464, 67, 57),
		bluff(37, 436, 45, 51), bluff(135, 381, 36, 42), bluff(285, 506, 59, 71),
		bluff(341, -34, 76, 73), bluff(451, 25, 38, 49), bluff(119, -223, 67, 72),
		bluff(134, -339, 44, 39), bluff(-38, -353, 35, 54), bluff(633, -534, 54, 58),
		bluff(886, 191, 73, 77), bluff(838, 298, 32, 43), bluff(915, 794, 49, 57),
		bluff(-1049, 968, 80, 73), bluff(-295, 1092, 66, 55), bluff(661, 1091, 69, 69),
		bluff(309, -958, 54, 67), bluff(-112, -927, 57, 57), bluff(-1099, 378, 55, 49),
		site('stack', -816, 657, 16, 39), site('stack', -773, 712, 17, 29),
		site('stack', 564, -866, 25, 41), site('relay', 781, 777, 19, 22),
	],
	vents: [p(-627, 151), p(-321, 539), p(256, 389), p(402, -105), p(47, -289), p(-435, -257)],
};

export const battlefields = [redMesa, frostline, emberwood, cinder, kestrel] as const;
