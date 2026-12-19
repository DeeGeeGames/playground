import { rng, type Contract } from './campaign';

type Block = (x: number, y: number, z: number, w: number, h: number, d: number, color: string, tilt?: number) => void;

// Keep the geological features on the other side of the playable boundary.
// Their shared instance buffer adds detail and parallax without extra passes.
const outerBank = function ({ planet, size, seed }: Contract, box: Block) {
	const random = rng(seed + 77);
	if (!planet || planet === 'brine') return;
	const out = size + 96;
	for (const side of [-1, 1]) {
		for (let i = -5; i <= 5; i++) {
			for (const along of [false, true]) {
				if (along && side < 0 && Math.abs(i) < 2 && planet !== 'umbra') continue;
				const x = along ? i * 85 : side * out;
				const z = along ? side * out : i * 85;
				const h = 46 + random() * 87;
				switch (planet) {
					case 'rime': {
						// Stepped ice shelves with a blue cleft under the snow.
						for (let j = 0; j < 5; j++) {
							const w = 108 - j * 15;
							box(x, h * (j + 0.5) / 5, z, w, h / 5, w, j % 2 ? '#86b4d0' : '#4783a7');
							box(x, h * (j + 1) / 5, z, w + 2, 4, w + 2, '#e6f6ff');
						}
						break;
					}
					case 'verdant': {
						for (let j = 0; j < 5; j++) {
							const tx = x + random() * 84 - 42, tz = z + random() * 84 - 42;
							const high = h * (random() * .48 + .62);
							box(tx, high * 0.5, tz, 7, high, 6, '#354241');
							box(tx, high - 12, tz, 51, 22, 43, '#165940');
							box(tx, high + 1, tz, 38, 12, 33, '#388a43');
							box(tx, high + 8, tz, 19, 8, 20, '#95bb50');
						}
						break;
					}
					case 'umbra': {
						const height = h * (i === 0 ? 1.4 : 0.98);
						for (let j = -1; j <= 1; j++) {
							const a = .27 * j + .08;
							const length = height * (j === 0 ? 1 : .58);
							const width = length / 6;
							const section = function (t: number, w: number, spacing: number, tint: string) {
								const bx = x + 17 * j - length * t * Math.sin(a);
								box(bx, length * t * Math.cos(a), z, w, length * spacing, w, tint, a);
							};
							section(.32, width, .73, '#5d37a2');
							section(.57, width + 1, .23, '#a151ce');
							for (let k = 0; k < 6; k++) section(.705 + k * .056, width * (1 - .16 * k), .06, k < 3 ? '#ce73ff' : '#ffd8ff');
						}
						break;
					}
					case 'cinder': {
						box(x, h * .28, z, 94, h * .56, 94, '#482632');
						for (let j = 0; j < 3; j++) {
							const tx = x - 30 + j * 30;
							const high = h * (.64 + random() * .4);
							box(tx, high / 2, z, 26, high, 90, '#2e2331');
							box(tx, high, z, 27, 2, 91, '#ff7823');
						}
						break;
					}
				}
			}
		}
	}
};

// Grounded on the far shore beyond the whole playable square. The innermost
// face stays outside the border, including the bows and crane counterweights.
export const farShore = function (site: Contract, box: Block) {
	const iron = '#30394b',
		dark = '#121a31',
		roof = '#515970',
		red = '#be4329',
		white = '#e6d5ac';
	const brass = '#ed9534',
		lamp = '#fff4a0',
		sea = '#63ffde';
	const z = -site.size - 85;
	const sides = [-1, 1];
	const row = function (x: number, y: number, front: number, n: number, spacing: number, tint = lamp) {
		for (let i = 0; i < n; i++) box(x + (i - (n - 1) / 2) * spacing, y, front, spacing * 0.62, 2, 1, tint);
	};
	const mast = function (x: number, y: number, depth: number, h: number) {
		box(x, y + h * 0.5, depth, 2.5, h, 2.5, iron);
		for (let i = 1; i <= 3; i++) box(x, y + h * i * 0.24, depth, 24 - i * 5, 2, 2, roof);
		box(x, y + h, depth, 3.1, 3, 3.1, '#ff3514');
	};
	const ship = function (x: number, clinic = false) {
		// A sloped forepeak, stacked holds and a walkway below the bridge.
		for (let i = 0; i < 7; i++) box(x + i * 2, 2 + i * 4, z, 228 + i * 7, 4, 54, i < 3 ? red : dark);
		box(x + 12, 28, z, 273, 3, 56, clinic ? sea : brass);
		box(x + 16, 31, z, 268, 4, 50, iron);
		row(x + 5, 23, z + 28, 24, 10);
		for (let i = 0; i < 4; i++) {
			box(x - 66, 37 + i * 8, z, 81 - i * 6, 8, 46 - i * 3, white);
			row(x - 66, 38 + i * 8, z + 23.5 - i * 1.5, 10, 5, iron);
		}
		box(x - 64, 70, z, 78, 10, 50, iron);
		row(x - 64, 70, z + 25, 10, 7);
		box(x - 64, 77, z, 83, 4, 52, white);
		mast(x - 58, 79, z, 39);
		box(x - 100, 66, z, 11, 49, 19, red);
		box(x - 100, 91, z, 13, 6, 21, dark);
		for (let i = 0; i < 3; i++) {
			const dx = x - 2 + i * 45;
			box(dx, 41, z, 42, 17, 41, clinic ? white : i === 1 ? red : roof);
			box(dx, 50, z, 43, 2, 42, iron);
			row(dx, 43, z + 21, 6, 6, clinic ? sea : lamp);
		}
		if (clinic) {
			box(x + 29, 63, z, 63, 26, 37, white);
			box(x + 29, 63, z + 19, 26, 7, 2, '#13bf91');
			box(x + 29, 63, z + 19, 7, 23, 2, '#13bf91');
		} else {
			mast(x + 26, 50, z, 37);
			box(x + 47, 66, z, 57, 4, 6, brass, -0.5);
		}
	};
	const gantry = function (x: number) {
		for (const s of sides) {
			box(x + s * 60, 45, z, 12, 90, 24, red);
			box(x + s * 60, 9, z, 26, 18, 32, dark);
			box(x + s * 49, 76, z, 5, 40, 11, brass, s * -0.7);
			box(x + s * 60, 104, z, 4, 23, 9, red);
			box(x + s * 60, 116, z, 5, 3, 6, lamp);
		}
		box(x, 96, z, 182, 14, 19, red);
		box(x, 90, z, 184, 3, 23, brass);
		row(x, 96, z + 10, 12, 14);
		box(x + 20, 86, z, 28, 8, 16, iron);
		for (const s of sides) box(x + 20 + s * 5, 66, z, 1.5, 36, 2, dark);
		box(x + 20, 48, z, 18, 7, 8, brass);
	};
	const belfry = function (x: number) {
		box(x, 42, z, 49, 84, 51, iron);
		box(x, 46, z + 26, 16, 62, 2, dark);
		for (let i = 0; i < 6; i++) row(x, 19 + i * 10, z + 28, 2, 5, i === 4 ? lamp : roof);
		box(x, 82, z, 66, 9, 63, white);
		for (const s of sides) box(x + s * 22, 109, z, 7, 49, 48, iron);
		for (let i = 0; i < 8; i++) box(x, 119 - i * 3, z, 15 + i * i * 0.29, 3.2, 22, brass);
		box(x, 96, z, 33, 4, 36, white);
		box(x, 92, z, 6, 6, 6, dark);
		box(x, 132, z, 67, 6, 62, roof);
		for (let i = 0; i < 10; i++) box(x, 137 + i * 3, z, 59 - i * 5, 3, 59 - i * 5, red);
		box(x, 171, z, 3, 21, 3, dark);
		box(x, 182, z, 5, 4, 5, lamp);
	};
	const relay = function (x: number, h: number) {
		for (const s of sides) box(x + s * 16, h * 0.5, z, 6, h, 9, red, s * 0.14);
		for (let i = 0; i < 8; i++) {
			box(x, (h * (i + 0.5)) / 8, z, 5, 44 - i * 3, 5, iron, i % 2 ? 0.8 : -0.8);
			box(x, (h * (i + 1)) / 8, z, 60 - i * 5, 3, 7, roof);
		}
		box(x, h, z, 46, 9, 17, iron);
		row(x, h, z + 9, 7, 6, sea);
		mast(x, h + 3, z, 45);
		for (const s of sides) {
			box(x + s * 26, h - 15, z, 4, 34, 6, white);
			box(x + s * 26, h + 3, z, 5, 4, 7, red);
		}
	};
	const gate = function () {
		box(0, 29, z, 540, 58, 48, roof);
		for (const s of sides) {
			box(s * 75, 39, z + 22, 146, 78, 24, iron);
			for (let i = 0; i < 8; i++) box(s * 75, 8 + i * 9, z + 35, 142, 3, 5, dark);
			box(s * 75, 40, z + 39, 7, 148, 6, red, -s * 1.06);
			box(s * 143, 57, z + 23, 37, 114, 54, roof);
			box(s * 143, 98, z + 23, 49, 14, 64, iron);
			row(s * 143, 100, z + 56, 6, 7);
			box(s * 143, 115, z + 23, 42, 8, 61, red);
			mast(s * 143, 119, z + 23, 26);
		}
		box(0, 81, z + 28, 284, 6, 30, brass);
		row(0, 77, z + 44, 27, 10);
		// Enamel numeral on the floodgate's central gear housing.
		box(0, 48, z + 41, 37, 54, 7, dark);
		box(0, 65, z + 45, 22, 6, 2, white);
		box(0, 49, z + 45, 22, 6, 2, white);
		box(-8, 57, z + 45, 6, 16, 2, white);
		box(8, 48, z + 45, 6, 35, 2, white);
		box(0, 31, z + 45, 22, 6, 2, white);
	};
	const foundry = function () {
		for (let i = 0; i < 6; i++) {
			const x = (i - 2.5) * 42,
				h = 115 + (i % 3) * 24;
			box(x, h / 2, z, 19, h, 21, iron);
			for (let j = 0; j < 3; j++) box(x, h - j * 16, z, 20, 8, 22, j % 2 ? white : red);
			box(x, h + 5, z, 17, 3, 18, lamp);
			box(x, 30, z, 39, 60, 42, roof);
			for (let j = 0; j < 5; j++) box(x, 8 + j * 9, z + 22, 30, 4, 2, j === 4 ? lamp : brass);
		}
		box(0, 58, z + 22, 256, 8, 8, iron);
	};
	const museum = function () {
		// The harbor archive is marked by a raised bronze anchor.
		box(0, 37, z, 260, 74, 50, iron);
		box(0, 72, z, 280, 10, 64, white);
		box(0, 82, z, 254, 10, 60, red);
		for (const s of sides) {
			for (let i = 0; i < 5; i++) {
				const x = s * (42 + i * 20);
				box(x, 35, z + 28, 9, 66, 12, white);
				box(x, 64, z + 29, 14, 7, 14, brass);
				box(x - s * 10, 29, z + 26, 4, 42, 3, sea);
			}
			box(s * 17, 89, z + 39, 39, 6, 6, brass, s * 0.49);
			box(s * 32, 103, z + 39, 7, 18, 7, brass, -s * 0.5);
		}
		box(0, 111, z + 39, 7, 61, 7, brass);
		box(0, 121, z + 39, 42, 6, 6, brass);
		box(0, 141, z + 39, 13, 13, 8, brass);
		box(0, 141, z + 39, 6, 6, 9, dark);
	};
	const quarter = function () {
		for (let i = -4; i <= 4; i++) {
			const x = 45 * i,
				h = 45 + (((i + 4) * 17) % 36);
			box(x, h / 2, z, 42, h, 48, i % 2 ? iron : roof);
			for (let j = 12; j < h; j += 10) row(x, j, z + 24, 4, 8);
			for (const s of sides) box(x + s * 12, h + 6, z, 29, 4, 54, red, -s * 0.51);
			box(x + 16, h + 9, z, 6, 21, 6, dark);
		}
		belfry(-232);
	};
	outerBank(site, box);
	switch (site.planet) {
		case 'brine':
			if (site.location === 'Breakwater Point' || site.location === 'North Pier') {
				ship(63);
				const final = site.location === 'North Pier';
				// Each band on the old lighthouse marks one active station.
				for (let i = 0; i < 9; i++) {
					const width = 52 - i * 3;
					box(-139, i * 14 + 7, z, width, 14, width, i % 2 ? red : white);
					if (i % 2 === 0) box(-139, i * 14 + 10, z + width / 2, 10, 6, 2, final ? lamp : dark);
				}
				box(-139, 128, z, 50, 5, 50, dark);
				box(-139, 142, z, 31, 24, 31, final ? lamp : iron);
				box(-139, 157, z, 40, 6, 40, red);
				mast(-139, 159, z, 15);
				return;
			}
			break;
		case 'rime':
			// Suspended drill with a toothed, tapering bit.
			gantry(0);
			for (let j = 0; j < 7; j++) {
				box(-16, 83 - j * 10, z + 12, 40 - j * 5, 11, 40 - j * 5, j % 2 ? dark : roof);
				box(-16, 82 - j * 10, z + 12, 42 - j * 5, 4, 42 - j * 5, j % 2 ? sea : white, -0.21);
			}
			mast(53, 101, z, 45);
			return;
		case 'cinder':
			foundry();
			for (const s of sides) {
				box(s * 170, 58, z, 18, 116, 29, dark);
				box(s * 170, 96, z + 18, 120, 12, 12, iron, s * 0.54);
				box(s * 170, 98, z + 25, 120, 4, 3, '#ff9a22', s * 0.54);
				mast(s * 170, 112, z, 29);
			}
			return;
		case 'verdant':
			for (let i = 0; i < 8; i++) {
				const w = 290 - i * 26;
				box(0, i * 12 + 6, z, w, 12, w * .42, '#bac28b');
				box(0, i * 12 + 12, z, w + 2, 4, w * .42 + 2, '#5e8c43');
				box(0, i * 12 + 6, z + w * .21 + 1, 24, 16, 8, '#89dfcf');
			}
			for (const side of sides) {
				box(side * 21, 121, z, 17, 57, 23, white);
				box(side * 21, 121, z + 12, 5, 41, 2, '#247870');
				box(side * 21, 145, z, 24, 8, 30, '#a6b678');
				for (let i = 0; i < 5; i++) {
					const x = side * (40 + i * 24);
					box(x, 72 - i * 11, z, 7, 145 - i * 22, 13, '#265d3e');
					for (let j = 0; j < 3; j++) {
						const y = 143 - i * 22 + j * 4;
						box(x, y, z, 26 - j * 6, 5, 25 - j * 5, j === 2 ? '#efbd58' : '#56893e');
					}
				}
			}
			box(0, 154, z, 77, 11, 33, white);
			box(0, 161, z, 84, 8, 35, '#547e38');
			return;
		case 'umbra':
			for (const s of sides) {
				box(s * 82, 42, z + 36, 24, 90, 29, dark, s * .31);
				box(s * 82, 42, z + 51, 6, 88, 2, '#ffa9ff', s * .31);
				box(s * 70, 87, z + 36, 28, 10, 36, roof);
				box(s * 70, 94, z + 36, 21, 5, 22, '#ffa9ff');
			}
			return;
	}
	switch (site.location) {
		case 'Pilgrim flats':
			ship(20, true);
			break;
		case 'Pilgrim yards':
			gantry(40);
			break;
		case 'Nine fathoms':
			belfry(0);
			break;
		case 'The white channel':
			gate();
			belfry(-212);
			break;
		case 'Lock Nine':
			gate();
			break;
		case 'Kite relay':
			relay(-35, 149);
			break;
		case 'Radio Mercy':
			relay(0, 116);
			relay(-126, 69);
			relay(126, 69);
			break;
		case 'Old quarter':
			quarter();
			break;
		case 'Customs pier':
			ship(-99);
			relay(130, 109);
			break;
		case 'Salt museum':
			museum();
			break;
		case 'Foundry six':
			foundry();
			break;
		case 'Home berth':
			gantry(-173);
			ship(59);
			break;
		default:
			ship(3);
			gantry(205);
	}
};
