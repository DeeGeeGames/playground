import type { Enemy, Gun, Livery } from './types';
import { ignition, lamp, type Stamp } from './rig-stack';

const seam = 0x101729, iron = 0x26314a, navy = 0x3c4b62, steel = 0x79869a;
const amber = 0xffb92e;
const headlamp = lamp | 0xffe9b0;
export const sides = [-1, 1] as const;

// Ceramic, identification band and recessed plates. The optics stay turquoise
// across all company colors, including the hot orange of the furnace crews.
export const coatings = {
	standard: { shell: 0xede5c9, stripe: 0xfa5919, shade: 0x939da6 },
	brine:    { shell: 0x2278c5, stripe: 0xffc724, shade: 0x194386 },
	cinder:   { shell: 0x4e4852, stripe: 0xff661d, shade: 0x753834 },
	rime:     { shell: 0x93eff6, stripe: 0xac8aed, shade: 0x537dbc },
	verdant:  { shell: 0x27945e, stripe: 0xe6a630, shade: 0x155648 },
	umbra:    { shell: 0x6e3bab, stripe: 0xff449f, shade: 0x3b2168 },
} satisfies Record<Livery, { shell: number; stripe: number; shade: number }>;

// The shoulder badges also read from the side when the wing pilot turns.
const badges = {
	brine:   ['..#..', '.###.', '..#..', '#.#.#', '.###.'],
	cinder:  ['..#..', '..##.', '.###.', '##.##', '.###.'],
	rime:    ['#.#.#', '.###.', '#####', '.###.', '#.#.#'],
	verdant: ['..###', '.##.#', '##.##', '#.##.', '#....'],
	umbra:   ['.###.', '##...', '##..#', '##...', '.###.'],
} satisfies Record<Exclude<Livery, 'standard'>, string[]>;

// The rescue fleet wears salt-white ceramic with port-side orange markings.
// The blockade wears red iron. The command chassis reverses its colors.
export const livery = function (kind: Enemy, player: boolean, finish: Livery = 'standard') {
	const scout = kind === 'light';
	const boss = kind === 'boss';
	const siege = kind === 'heavy' || boss;
	const coat = coatings[finish];
	const shell = player ? coat.shell : boss ? amber : scout ? 0xef6735 : 0xc52e2c;
	const stripe = player ? coat.stripe : boss ? 0x981d28 : amber;
	const shade = player ? coat.shade : boss ? 0x974020 : 0x7f2835;
	const company = player && finish !== 'standard';
	const glass = player ? 0x21496a : 0x491426;
	const glow = lamp | (player ? 0x19eade : 0xff1433);
	const optic = lamp | (player ? 0x9affff : 0xff9b75);
	const hips = siege ? 15 : scout ? 10 : 12;
	const shoulder = siege ? 38 : scout ? 25 : 31;

	const boot = function (p: Stamp) {
		const w = siege ? 21 : scout ? 13 : 17;
		p(0, -5, -4, w, 6, 29, seam, 2);
		p(0, -2, 3, w, 9, 15, iron, 3);
		for (const s of sides) {
			p(s * w / 4, -2, -11, w / 2 - 1, 8, 15, shade, 2, 4);
			p(s * w / 4, -3, -17, w / 2 - 2, 4, 4, shell, 1);
			p(s * (w / 2 - 1), 0, 0, 3, 7, 8, steel, 1);
		}
		p(0, 1, -6, w - 3, 7, 10, shell, 2, 4);
	};
	const shin = function (p: Stamp) {
		const w = siege ? 20 : scout ? 12 : 16;
		p(0, -14, 1, w - 4, 29, 13, iron, 3);
		p(0, -12, 7, w, 19, 11, navy, 3, -4);
		p(0, -11, 11, w - 2, 14, 7, shade, 2);
		for (let i = 0; i < 3; i++) p(0, -14 + i * 4, 15, w - 6, 2, 2, seam);
		for (const s of sides) {
			p(s * (w / 2 - 2), -19, 4, 3, 17, 4, steel, 1, 5);
			p(s * (w / 2 - 2), -12, 7, 5, 10, 7, iron, 1);
			p(s * (w / 2 - 1), -5, -3, 4, 17, 12, shade, 2, 4);
		}
		p(0, -10, -5, w, 19, 11, shell, 3, -4);
		p(0, -13, -10, w - 4, 4, 3, stripe, 1);
		if (company) p(0, -17, -10, w - 4, 1, 3, stripe);
		p(0, -1, 0, w + 3, 11, 11, seam, 3);
		p(0, -1, 0, w + 5, 7, 7, steel, 2);
		p(0, 1, -9, w - 1, 13, 10, shell, 3, 3);
		p(0, 2, -14, w - 6, 5, 2, iron, 1);
		p(0, 3, -15, 5, 2, 1, headlamp);
	};
	const thigh = function (p: Stamp) {
		const w = siege ? 18 : scout ? 12 : 15;
		p(0, -13, 0, w - 5, 30, 13, seam, 2);
		p(0, -13, 0, w, 15, 15, navy, 3);
		p(0, -12, -5, w + 1, 13, 11, shell, 2, 4);
		p(0, -11, -11, w - 4, 5, 2, shade);
		for (const s of sides) {
			p(s * (w / 2 - 1), -19, 1, 3, 14, 4, steel, 1);
			p(s * (w / 2 - 1), -9, 2, 5, 9, 7, iron, 1);
		}
	};
	const waist = function (p: Stamp) {
		p(0, 1, 0, hips * 2 + 13, 13, 18, iron, 4);
		p(0, 3, -1, hips * 2, 11, 22, navy, 3);
		p(0, 0, -11, 13, 15, 7, shade, 2, -4);
		p(0, 2, -15, 9, 7, 4, stripe, 1);
		for (const s of sides) {
			p(s * (hips + 6), -1, 0, 7, 12, 17, shell, 3);
			p(s * (hips + 9), -1, 0, 3, 7, 9, navy, 2);
			p(s * hips, -1, -10, 11, 11, 6, iron, 1);
			p(s * hips, 2, -13, 9, 5, 4, shell, 1);
		}
	};
	const body = function (p: Stamp) {
		// Bearing ring, flexible trunk and armored prow.
		const w = shoulder - 10;
		p(0, 7, 0, 24, 13, 23, seam, 5);
		for (let i = 0; i < 3; i++) p(0, 7 + i * 4, -1, 24 + i * 3, 2, 24, navy, 1);
		p(0, 23, 1, w * 2, 23, 30, iron, 5);
		p(0, 25, -5, w * 2, 20, 29, shade, 4, -7);
		p(0, 24, -15, 18, 23, 14, shell, 4, -10);
		p(0, 23, -21, 11, 13, 4, stripe, 2, -5);
		p(0, 18, -21, 8, 6, 3, seam, 1);
		for (const s of sides) {
			const x = s * (w - 6);
			p(x, 29, -11, 15, 18, 25, shell, 4, -4);
			p(x, 32, -23, 12, 7, 5, iron, 1);
			p(x, 33, -26, 8, 2, 1, headlamp);
			p(x, 25, -23, 11, 3, 2, stripe);
			for (let i = 0; i < 3; i++) p(x, 13 + 3 * i, -16 - i, 9, 2, 9, seam, 1);
			// Radiator spines and exposed stacks.
			p(x, 28, 15, 15, 32, 15, iron, 3);
			p(x, 31, 19, 12, 27, 11, shade, 3);
			for (let i = 0; i < 6; i++) p(x, 21 + 3 * i, 24, 8, 2, 3, seam);
			p(x, 43, 15, 10, 8, 10, steel, 2);
			p(x, 47, 15, 7, 3, 7, seam, 1);
			p(x, 22, 24, 9, 2, 2, glow);
			if (scout || boss) {
				p(x, 40, 12, 6, 30, 10, stripe, 2, 12);
				p(x, 54, 17, 4, 3, 6, headlamp);
			}
		}
		// Cockpit sits lower in a siege chassis. The scout uses a
		// forward-set cab, clear of the shoulder bearings.
		const y = siege ? 37 : 41, z = scout ? -22 : -13;
		p(0, y - 3, z, 22, 19, 21, iron, 5);
		p(0, y, z, 20, 17, 20, shell, 3);
		p(0, y, z - 6, 21, 11, 13, seam, 2, 3);
		p(0, y, z - 8, 19, 8, 11, glass, 2, 3);
		p(0, y + 1, z - 12, 18, 4, 6, glow, 1);
		p(-2, y + 1, z - 15, 9, 2, 2, optic);
		p(0, y + 6, z - 4, 22, 5, 22, shell, 2);
		p(0, y + 7, z - 4, 6, 4, 23, stripe, 1);
		p(0, y - 6, z - 10, 16, 6, 7, shade, 2, -4);
		p(0, y - 6, z - 14, 9, 4, 3, iron, 1);
		p(9, 42, 1, 3, 10, 5, navy, 1);
		p(9, 49, 1, 1, 12, 2, steel);
		p(9, 55, 1, 2, 2, 2, glow);
		if (boss) {
			// Warning arch of the harbor command walker.
			p(0, 53, 6, 44, 5, 8, stripe, 1);
			for (let x = -16; x <= 16; x += 8) p(x, 53, 2, 5, 3, 3, glow);
		}
	};
	const pauldron = function (s: number, p: Stamp) {
		const w = siege ? 29 : scout ? 14 : 20;
		const c = s < 0 ? stripe : shell;
		p(-s * 9, 0, 0, 23, 14, 15, seam, 4);
		p(0, -3, 0, w, 20, 24, navy, 4);
		p(0, 4, -1, w + 3, 16, 31, c, 4);
		p(0, 0, -15, w, 7, 6, iron, 2);
		p(0, 1, -18, w - 6, 2, 2, glow);
		p(0, 7, -16, w - 5, 3, 2, s < 0 ? shell : stripe);
		p(s * w / 2, 0, 1, 5, 19, 21, c, 2);
		p(s * (w / 2 + 2), 1, 0, 2, 12, 15, iron, 1);
		if (company) {
			const x = s * (w / 2 + 3);
			p(x, 1, 0, 2, 13, 14, seam, 1);
			badges[finish].forEach(function (row, j) {
				for (let i = 0; i < row.length; i++) {
					if (row[i] === '#') p(x + s, 5 - j * 2, (i - 2) * 2 * s, 2, 2, 2, stripe);
				}
			});
		} else {
			for (let i = 0; i < 3; i++) p(s * (w / 2 + 3), 4 - i * 3, 0, 2, 2, 10, steel);
		}
		if (siege || (!scout && s > 0)) {
			const columns = siege ? 4 : 3;
			p(0, 16, 3, w, 15, 26, iron, 3);
			p(0, 18, 4, w + 1, 13, 22, c, 2);
			p(0, 18, -8, w, 13, 6, shade, 2);
			for (let i = 0; i < columns; i++) for (const row of sides) {
				const x = (i - (columns - 1) / 2) * 6;
				p(x, 18 + row * 3, -11, 5, 5, 3, seam, 1);
				p(x, 18 + row * 3, -12, 2, 2, 2, ignition | steel);
			}
		}
	};
	return { shell, stripe, shade, glow, hips, shoulder, boot, shin, thigh, waist, body, pauldron };
};

type Paint = ReturnType<typeof livery>;
export const armament = function (p: Stamp, gun: Gun, { shell, stripe, glow }: Paint) {
	p(0, 10, 3, 12, 19, 14, iron, 3, 6);
	p(0, 8, 3, 17, 9, 9, steel, 2);
	p(0, 8, 3, 19, 6, 6, seam, 2);
	p(0, 0, -6, 16, 15, 31, navy, 4);
	p(0, 1, -10, 18, 15, 17, shell, 3);
	p(0, 1, -15, 18, 15, 4, stripe, 2);
	p(0, 0, -22, 14, 13, 10, seam, 3);
	for (const s of sides) {
		p(s * 8, 2, -8, 3, 5, 8, iron, 1);
		p(s * 9, 3, -8, 2, 2, 5, glow);
	}
	if (gun === 'rotary') {
		for (const x of sides) for (const y of sides) {
			p(x * 3, y * 3, -33, 5, 5, 23, steel, 1);
			p(x * 3, y * 3, -44, 3, 3, 2, ignition | seam);
		}
		p(0, 0, -39, 14, 14, 5, iron, 2);
	} else if (gun === 'railgun') {
		p(0, 0, -36, 7, 7, 32, steel, 2);
		p(0, 0, -48, 9, 10, 10, iron, 2);
		p(0, 0, -53, 5, 5, 2, ignition | seam);
		for (let i = 0; i < 4; i++) p(0, 0, -27 - i * 4, 10, 10, 2, navy, 2);
	} else {
		const energy = gun !== 'shotgun';
		p(0, 0, -30, 15, 14, 14, steel, 3);
		p(0, 0, -35, 16, 15, 6, iron, 3);
		p(0, 0, -38, 10, 10, 2, ignition | (energy ? 0x325899 : seam), 2);
		if (energy) {
			p(0, 0, -39, 5, 5, 2, glow, 1);
			for (const s of sides) p(s * 7, 0, -32, 4, 8, gun === 'laser' ? 25 : 14, stripe, 1);
		} else {
			p(0, 0, -39, 12, 2, 2, steel);
		}
	}
};

export const chassis = function (p: Stamp, tank: boolean, { shell, stripe, shade }: Paint) {
	if (!tank) {
		p(0, 5, 0, 58, 10, 58, iron, 4);
		p(0, 11, 0, 46, 8, 46, stripe, 4);
		p(0, 16, 0, 39, 9, 39, navy, 4);
		p(0, 21, 0, 32, 6, 32, seam, 3);
		return;
	}
	p(0, 10, 0, 39, 16, 65, shade, 5, 9);
	p(0, 15, 0, 44, 9, 59, shell, 3, 9);
	for (const s of sides) {
		p(s * 22, 8, 0, 13, 16, 72, seam, 5);
		p(s * 22, 14, 1, 15, 9, 68, shell, 3);
		p(s * 22, 15, -13, 15, 9, 7, stripe, 2);
		p(s * 21, 14, -33, 8, 4, 4, headlamp, 1);
		for (let z = -24; z <= 24; z += 12) p(s * 28, 6, z, 3, 10, 10, navy, 2);
	}
};
export const battery = function (p: Stamp, { shell, glow, stripe }: Paint) {
	p(0, 3, 0, 35, 13, 35, shell, 5);
	p(0, 8, 4, 22, 9, 20, navy, 3);
	p(0, 9, -7, 14, 6, 10, seam, 2);
	p(0, 10, -12, 9, 4, 2, glow);
	p(0, 3, -13, 35, 5, 5, stripe, 2);
};
export const barrel = function (p: Stamp) {
	p(0, 0, -19, 7, 7, 38, iron, 2);
	p(0, 0, -15, 9, 10, 14, steel, 2);
	p(0, 0, -35, 9, 10, 9, navy, 2);
	p(0, 0, -40, 5, 6, 2, ignition | seam);
};
export const airframe = function (p: Stamp, { shell, glow, stripe }: Paint) {
	p(0, 15, 0, 22, 21, 43, shell, 6);
	p(0, 16, -16, 22, 12, 18, seam, 4);
	p(0, 17, -22, 18, 5, 8, glow, 2);
	p(0, 18, 22, 9, 8, 38, iron, 2);
	p(0, 24, 38, 4, 18, 11, stripe, 1, 9);
	p(0, 18, 2, 78, 8, 18, navy, 3);
	for (const s of sides) {
		p(32 * s, 19, 2, 15, 16, 25, stripe, 4);
		p(32 * s, 25, 2, 8, 13, 9, iron, 2);
		p(32 * s, 18, -10, 8, 5, 3, headlamp);
	}
};
export const rotor = function (p: Stamp) {
	p(0, 0, 0, 54, 2, 4, iron);
	p(0, 0, 0, 4, 2, 54, navy);
	for (const s of sides) {
		p(s * 25, 0, 0, 4, 2, 4, amber);
		p(0, 0, s * 25, 4, 2, 4, amber);
	}
};
