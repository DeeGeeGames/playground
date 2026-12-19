import type { Minion } from './combat';

// The score is in seconds. Place the landmarks first, then count the flights
// around them. A negative spacing makes a formation climb from the floor.
interface Entry {
	frame: number;
	kind: Minion;
	y: number;
}

const flight = function (start: number, kind: Minion, y: number, count = 1, spacing = 0, beat = 0.46) {
	return Array.from({ length: count }, function (_, i): Entry {
		return { frame: Math.round((start + beat * i) * 60), kind, y: y + spacing * i };
	});
};
const arch = function (at: number, y: number) {
	return [...flight(at, 'bat', y), ...flight(at + 0.56, 'bat', y - 70, 2, 140, 0),
		...flight(at + 1.12, 'bat', y - 140, 2, 280, 0)];
};
const crossing = function (at: number) {
	return [...flight(at, 'bat', 110, 4, 74, 0.62), ...flight(at + 1.5, 'bat', 430, 4, -74, 0.62)];
};
const guard = function (at: number, y: number) {
	return [...flight(at, 'knight', y), ...flight(at + 0.82, 'bee', y - 103, 2, 206, 0)];
};
const garden = function (at: number) {
	return [...flight(at, 'flower', 116, 2, 320, 0.95), ...flight(at + 1.2, 'bat', 270, 5)];
};
const haunting = function (at: number) {
	return [...flight(at, 'ghost', 148, 3, 124, 0.83), ...flight(at + 2.1, 'bee', 300)];
};
const gate = function (at: number, y: number) {
	return [...flight(at, 'knight', y, 2, 103, 0.07), ...flight(at + 0.9, 'flower', y > 200 ? 126 : 418)];
};

const episode = function (seconds: number, ...groups: Entry[][]) {
	const enemies = groups.flat().sort(function (a, b) { return a.frame - b.frame; });
	return { frames: seconds * 60, enemies };
};

const premiere = episode(76,
	flight(0.3, 'bat', 270, 4), flight(4.2, 'bat', 355, 4, -68),
	flight(8, 'bee', 186), flight(10.5, 'bee', 380), arch(14, 276),
	flight(19, 'bee', 135, 3, 137, 0.91), flight(23, 'bat', 380, 4, -58),
	crossing(27), flight(33, 'flower', 277), flight(35, 'bat', 134, 3),
	flight(38, 'flower', 140, 2, 245, 1.3), flight(41, 'bee', 264),
	arch(45, 266), flight(47, 'bee', 223), garden(51),
	flight(57, 'bee', 380, 4, -89, 0.78), crossing(61), garden(67),
);

// Alternating high and low shots introduce the ghosts' sweeping movement.
const lanterns = episode(82,
	flight(0, 'ghost', 260), arch(3, 274), haunting(7),
	flight(13, 'bee', 373, 3, -98), flight(15, 'ghost', 106, 2, 311),
	garden(20), flight(23, 'ghost', 253), crossing(26),
	flight(30, 'flower', 160), flight(31.5, 'ghost', 429, 3, -70),
	arch(36, 290), flight(37.8, 'flower', 270), flight(41, 'bee', 402, 4, -90),
	haunting(46), flight(48, 'flower', 127), crossing(52),
	flight(55, 'bee', 111, 2, 297, 1.1), garden(59), flight(62, 'ghost', 273),
	flight(65, 'ghost', 123, 4, 88), arch(68, 244), haunting(73),
);

// The boar's vanguard marks the lanes of the forthcoming rush.
const ramparts = episode(88,
	flight(0, 'knight', 270), flight(3, 'knight', 380, 2, -200, 1.2),
	guard(8, 228), garden(13), flight(15.6, 'knight', 270),
	gate(19, 110), gate(24, 318), crossing(29),
	flight(33, 'knight', 130, 3, 146, 0.73), haunting(39),
	flight(42, 'flower', 264), arch(45, 260), guard(48, 332),
	flight(52, 'bee', 152, 3, 118, 0.9), flight(54, 'knight', 253),
	gate(59, 140), flight(61, 'bat', 318, 5), gate(65, 294),
	flight(69, 'ghost', 141, 3, 127), guard(73, 228), garden(78), flight(80, 'knight', 267),
);

const spires = episode(94,
	garden(0), haunting(4), flight(8, 'flower', 407, 3, -137, 1.1),
	flight(11, 'knight', 243), arch(14, 274), gate(17, 296),
	flight(19, 'bee', 198, 3, 102, 0.92), crossing(23), flight(25, 'flower', 280),
	flight(28, 'ghost', 134, 2, 266), guard(32, 248), gate(36, 106),
	haunting(41), flight(43, 'knight', 364), garden(46),
	flight(48.4, 'ghost', 340, 3, -75), flight(53, 'flower', 277), crossing(54),
	flight(57, 'bee', 130, 3, 138), garden(62), guard(66, 330),
	flight(69, 'ghost', 140, 2, 220), gate(72, 282), gate(76, 127),
	haunting(81), flight(84, 'flower', 380, 2, -201, 1.05), flight(86, 'bat', 238, 3),
);

const finale = episode(100,
	arch(0, 286), flight(1.3, 'bee', 250), haunting(4), guard(8, 226),
	gate(12, 310), flight(13.4, 'bat', 214, 5), garden(17),
	flight(20, 'knight', 122, 3, 144, 0.65), crossing(25), flight(27, 'flower', 242),
	haunting(30), flight(32, 'knight', 180), garden(35), guard(38, 294),
	flight(42, 'flower', 395, 3, -118, 1.13), flight(44, 'bat', 150, 4, 67),
	gate(48, 137), gate(52, 292), arch(55, 255), haunting(58),
	garden(62), flight(64, 'ghost', 394, 3, -122, 0.9),
	flight(69, 'knight', 213, 2, 102, 0.21), crossing(71), flight(73, 'flower', 296),
	guard(76, 182), guard(79, 330), gate(83, 128), garden(87),
	flight(90, 'knight', 220, 2, 113, 0.2), arch(92, 275),
);

const scenes = [premiere, lanterns, ramparts, spires, finale];
export const scene = function (index: number) { return scenes[index] ?? premiere; };
