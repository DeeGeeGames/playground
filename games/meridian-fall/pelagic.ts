import type { Warship } from './campaign';
import type { Shipwright } from './shipwright';
import { antenna, azure, battery, dark, gold, ice, iron, red, sides, silver, steel, turret, white } from './ship-parts';

// The two armored shells overhang a continuous, recessed belt of inhabited decks.
type Section = readonly [z: number, halfBeam: number, top: number, depth: number];
const hull = function (b: Shipwright, sections: readonly Section[]) {
	// Set the belt back from both end caps, too.
	b.loft(iron, sections.map(([z, w], i) => {
		const inset = i === 0 ? .025 : i === sections.length - 1 ? -.025 : 0;
		return [z + inset, 0, 0, w, .31];
	}));
	b.loft(white, sections.map(([z, w, top]) => [z, 0, top / 2 + .07, w + .045, top / 2 - .07]));
	b.loft(silver, sections.map(([z, w, , depth]) => [z + .012, 0, -.07 - depth / 2, w + .02, depth / 2 - .07]));
	for (const [i, [z, w]] of sections.entries()) {
		const next = sections[i + 1];
		if (!next) continue;
		const [end, width] = next;
		const count = Math.ceil(Math.hypot(end - z, width - w) * 12);
		for (const s of sides) {
			for (const y of [.064, -.065]) {
				const bow = [s * (w + .006), y, z] as const;
				const aft = [s * (width + .006), y, end] as const;
				b.deck(s < 0 ? bow : aft, s < 0 ? aft : bow, y > 0 ? ice : gold, count, .036);
			}
		}
	}
};

// An armored sensor housing and cooling vanes project below the keel.
const keel = function (b: Shipwright) {
	b.loft(iron, [[-3.92, 0, -.6, .29, .21], [-2.84, 0, -.8, .53, .47], [.15, 0, -.89, .69, .56], [3.72, 0, -.66, .37, .24]]);
	b.loft(steel, [[-3.34, 0, -.97, .25, .12], [-2.35, 0, -1.19, .447, .25], [-1.15, 0, -1.25, .384, .168]]);
	b.block(azure, 0, -1.431, -2.27, .32, .036, .284, true);
	for (let i = 0; i < 7; i++) b.block(steel, 0, -1.4 + i * .039, .27 + i * .27, .776, .17, .115);
};

// The baffles divide the exhaust into smaller hot cores inside each nozzle.
const drive = function (b: Shipwright, x: number, y: number, z: number, width: number, height: number) {
	const w = width / 2, h = height / 2;
	b.loft(iron, [[z - .93, x, y, w, h], [z - .35, x, y, w * .89, h * .89], [z - .13, x, y, w, h]]);
	b.block(steel, x, y, z - .25, width, height, .09);
	b.block(silver, x, y, z - .115, width * 1.02, height * 1.02, .097);
	b.block(dark, x, y, z - .067, width * .945, height * .944, .105);
	b.block(azure, x, y, z - .02, width * .809, height * .745, .04, true);
	for (const s of sides) {
		b.block(ice, x + s * w * .36, y, z, width * .22, height * .43, .026, true);
		b.block(steel, x, y + s * h * .78, z - .028, width * .34, height * .16, .103);
	}
	b.block(iron, x, y, z, width * .086, height * .91, .109);
	b.light(azure, x, y, z + .1, width * 2.65);
};

// A broad flag bridge with an armored roof, two galleries and a signal mast.
const bridge = function (b: Shipwright, z: number, height: number, width: number) {
	b.loft(iron, [
		[z - 1.43, 0, .84, .36, .17], [z - .5, 0, height * .62, width * .89, height * .31],
		[z + .45, 0, height * .6, width, height * .34], [z + 1.01, 0, .87, width * .72, .29],
	]);
	b.loft(white, [[z - .97, 0, 1.02, .38, .15], [z - .36, 0, height - .27, width * .92, .18], [z + .54, 0, height - .28, width * .86, .19]]);
	b.block(silver, 0, height - .18, z, width * 2.07, .112, .93);
	b.loft(dark, [[z - .435, 0, height, width, .14], [z + .435, 0, height, width, .14]], false, false);
	b.block(white, 0, height + .17, z, width * 2.14, .127, .96);
	b.block(red, 0, height + .24, z, width * .53, .024, .97);
	for (const s of sides) {
		for (const y of [height + .052, height - .064]) {
			b.deck([-s * width * .78, y, z + s * .44], [s * width * .78, y, z + s * .44], ice, 15, .037);
			b.deck([s * (width + .005), y, z + s * .38], [s * (width + .005), y, z - s * .38], ice, 9, .037);
		}
		b.block(steel, s * width * .71, height + .28, z + .23, .112, .2, .24);
		b.block(s < 0 ? 0xff4422 : 0x40ff9a, s * width * .71, height + .392, z + .29, .055, .045, .07, true);
	}
	b.block(iron, 0, height + .22, z + .31, .32, .47, .34);
	b.block(steel, 0, height + .433, z + .31, .517, .066, .234);
	antenna(b, 0, height + .62, z + .31, ice);
};

// Share the muzzle position in model space with the beam effect. Osprey
// carries its emitters higher to clear the torpedo casings.
const emitterHeight = { corvette: .71, frigate: .71, destroyer: 1.28, cruiser: .85, dreadnought: .95 };
export const pelagicEmitter = function (ship: Warship, side: number) {
	const span = ship === 'destroyer' ? 1.62 : 1.5;
	return [side * span, emitterHeight[ship], -2.26] as const;
};

const projectors = function (b: Shipwright, ship: Warship) {
	for (const s of sides) {
		const [x, y, z] = pelagicEmitter(ship, s);
		b.loft(iron, [[z + .02, x, y - .07, .14, .145], [z + .33, x, y - .18, .21, .32], [z + .84, x, y - .26, .17, .23]]);
		b.block(azure, x, y, z + .013, .218, .095, .026, true);
		b.block(silver, x, y + .1, z + .34, .29, .094, .4);
	}
};

const vents = function (b: Shipwright, x: number, y: number, z: number, width: number) {
	b.block(dark, x, y, z, width, .11, .94);
	for (let i = -3; i <= 3; i++) b.block(steel, x, y + .07, z + i * .128, width * .91, .075, .073);
};

// Recessed stern doors with a striped approach deck above the drives.
const hangar = function (b: Shipwright, x: number, y: number, z: number) {
	b.block(iron, x, y, z - .26, .94, .41, .52);
	b.block(steel, x, y - .216, z - .17, .88, .24, .492);
	b.block(dark, x, y, z, .76, .273, .037);
	b.block(white, x, y + .2, z - .23, .98, .095, .61);
	b.block(red, x, y + .25, z - .156, .158, .019, .456);
	b.block(azure, x, y + .11, z + .023, .68, .027, .023, true);
	b.block(steel, x, y - .135, z + .16, .8, .065, .45);
	for (const s of sides) {
		b.block(gold, x + s * .33, y - .094, z + .19, .031, .023, .38, true);
		b.block(ice, x + s * .317, y + .018, z + .025, .028, .103, .025, true);
	}
};

// Cruiser and dreadnought carry long enclosed flight decks alongside the
// engine rooms. The open galleries between the ribs face outboard.
const flightDeck = function (b: Shipwright, x: number, start: number) {
	const s = Math.sign(x);
	b.loft(iron, [[start, x, 0, .46, .53], [start + .5, x, 0, .708, .77], [3.66, x, 0, .708, .77], [4.48, x, 0, .51, .51]]);
	b.loft(silver, [[start - .032, x, -.34, .47, .24], [start + .58, x, -.58, .74, .35], [3.55, x, -.58, .74, .35], [4.34, x, -.36, .51, .19]]);
	b.loft(white, [[start - .06, x, .43, .465, .17], [start + .54, x, .645, .78, .35], [3.46, x, .645, .78, .35], [4.28, x, .47, .56, .15]]);
	b.block(dark, x, .018, start - .004, .82, .492, .081);
	b.deck([x + .35, .126, start - .051], [x - .35, .126, start - .051], ice, 9, .034);
	for (const side of sides) b.block(steel, x + side * .205, -.041, start - .038, .24, .146, .076);
	b.block(red, x, 1, (start + 4) / 2, .31, .035, 2.92 - start);
	b.block(red, x, .646, start + 1.53, 1.589, .722, .41);
	b.block(azure, x + s * .72, 0, (start + 4.18) / 2, .048, .065, 3.08 - start, true);
	for (const y of [-.179, .172]) {
		const near = [x + s * .715, y, start + .56] as const;
		const far = [x + s * .715, y, 3.6] as const;
		b.deck(s < 0 ? near : far, s < 0 ? far : near, y > 0 ? ice : gold, 48, .04);
	}
	for (let i = 0; i < 6; i++) {
		const z = start + .68 + i * (2.8 - start) / 5;
		b.block(steel, x + s * .685, 0, z, .19, 1.11, .116);
		b.block(i === 0 ? red : silver, x + s * .742, .28, z, .152, .52, .195);
	}
	battery(b, x, 1.043, start + .94);
	vents(b, x, 1.02, 2.67, .78);
	turret(b, x, 1.04, 3.319, steel, true);
	hangar(b, x, .735, 4.25);
	drive(b, x, .087, 4.82, 1.01, .753);
};

// Kestrel and Albatross share a double keel. The Kestrel's rounded forecastle
// narrows to a waist, while the Albatross carries two full-length gun decks.
const lineShip = function (b: Shipwright, heavy: boolean) {
	const beam = heavy ? 2.24 : 1.92;
	const bay = heavy ? 2.49 : 2.04;
	const nose = heavy ? 1.39 : .75;
	hull(b, [
		[-5, nose, .47, .51], [-4.68, heavy ? 1.95 : 1.37, .7, .8],
		[-4.03, beam, .81, .87], [-2.54, beam, .81, .94], [-1.82, beam - .24, .83, .97],
		[-1.09, heavy ? 1.96 : 1.12, .82, 1.02], [.02, heavy ? 2.23 : 1.4, .86, 1.07],
		[1.51, bay, .98, 1.11], [3.59, bay - .24, .91, .94], [4.47, 1.21, .59, .424],
	]);
	b.deck([nose * .95, .06, -5.006], [-nose * .95, .06, -5.006], ice, heavy ? 31 : 18, .042);
	b.block(steel, 0, -.4, -4.93, nose * 1.32, .46, .24);
	b.block(iron, 0, -.395, -5.063, nose * 1.06, .28, .076);
	b.block(azure, 0, -.396, -5.105, nose * .81, .068, .039, true);
	// Split red chevron over the bow armor and a raised central gun deck.
	b.loft(iron, [[-4.34, 0, .74, .31, .08], [-3.16, 0, .844, .53, .14], [-.43, 0, .944, .69, .26], [.94, 0, 1.04, .93, .39]]);
	b.loft(white, [[-3.05, 0, .98, .36, .06], [-1.61, 0, 1.05, .5, .12], [-.55, 0, 1.09, .62, .151], [.56, 0, 1.27, .74, .25]]);
	battery(b, 0, .968, -3.53);
	battery(b, 0, 1.172, -2.28);
	battery(b, 0, 1.258, -1.23);
	bridge(b, .85, heavy ? 1.98 : 1.77, heavy ? .89 : .707);
	if (heavy) {
		// The flag gallery spans the two raised gun decks.
		b.block(iron, 0, 1.561, 1.034, 2.26, .316, 1.49);
		b.block(white, 0, 1.734, 1.034, 2.33, .105, 1.55);
		b.deck([-1.04, 1.58, 1.784], [1.04, 1.58, 1.784], ice, 27, .045);
	}
	b.block(steel, 0, 1.07, 2.16, 1.27, .52, 1.68);
	b.block(white, 0, 1.34, 2.04, 1.36, .115, 1.5);
	b.deck([-.55, 1.13, 3.006], [.55, 1.13, 3.006], gold, 14, .041);
	vents(b, 0, 1.43, 2.17, .85);
	hangar(b, 0, 1, 3.9);
	for (const s of sides) {
		b.loft(red, [
			[-5.01, s * nose * .46, .472, .112, .015], [-4.68, s * .74, .703, .14, .015],
			[-4.03, s * (beam * .59), .813, .154, .015], [-2.54, s * (beam * .59), .813, .154, .015],
			[-1.82, s * (beam - .24) * .59, .833, .114, .015], [-1.32, s * .74, .834, .044, .015],
		]);
		b.block(red, s * (beam - .102), .474, -3.472, .333, .378, .523);
		b.block(iron, s * (beam + .06), .458, -3.472, .038, .16, .282);
		b.block(ice, s * (beam + .081), .459, -3.472, .019, .039, .16, true);
		b.loft(iron, [[-4.73, s * .54, -.56, .25, .19], [-3.18, s * .83, -.8, .39, .46], [1.89, s * .66, -.88, .46, .38], [4.35, s * .59, -.36, .49, .17]]);
		for (const z of [-3.72, -3.22, -2.72]) turret(b, s * .75, .852, z, steel);
		b.loft(steel, [[-.73, s * 1.21, .22, .36, .24], [.45, s * 1.45, .11, .77, .55], [3.73, s * 1.53, .19, .66, .52]]);
		flightDeck(b, s * bay, heavy ? -2.02 : -.39);
		drive(b, s * .618, heavy ? .179 : .076, 4.96, 1.12, heavy ? .762 : 1.012);
		turret(b, s * .88, .977, 3.12, silver, true);
		if (heavy) {
			b.loft(iron, [[-2.05, s * 1.15, .65, .26, .22], [-.61, s * 1.26, .9, .53, .44], [2.92, s * 1.27, .88, .56, .46], [4.27, s * 1.26, .65, .44, .25]]);
			b.block(white, s * 1.27, 1.31, 1.22, 1.06, .21, 3.76);
			for (const z of [-.32, .73, 1.78]) battery(b, s * 1.45, 1.46, z);
			antenna(b, s * 1.27, 1.66, 2.8, ice);
			drive(b, s * 1.35, .63, 4.57, .72, .51);
		}
	}
};

// Osprey. Four doors in the armored bow and two banks of reload hatches
// distinguish the torpedo ship even when viewed from astern.
const destroyer = function (b: Shipwright) {
	hull(b, [
		[-4.4, .79, .41, .64], [-2.68, 1.32, .55, .96], [-.38, 1.79, .75, 1.22],
		[1.44, 1.95, .85, 1.18], [3.44, 1.83, .87, 1.12], [4.53, 1.39, .66, .77],
	]);
	b.block(dark, 0, .61, -2.58, .92, .422, 3.26);
	for (let i = 0; i < 8; i++) b.block(steel, 0, .83, -3.78 + .36 * i, .95, .085, .11);
	bridge(b, 1.48, 1.71, .69);
	battery(b, 0, .913, -.47);
	hangar(b, 0, .927, 4.02);
	for (const s of sides) {
		const x = s * 1.047;
		b.loft(iron, [[-5, x, .032, .56, .79], [-4.44, x, .047, .72, .984], [-1.11, x, .05, .79, 1.06], [1.04, x, .1, .68, .94]]);
		for (const y of [-.31, .36]) {
			b.block(steel, x, y, -5, .76, .62, .064);
			b.block(dark, x, y, -5.04, .63, .51, .04);
			b.block(azure, x, y, -5.063, .414, .203, .028, true);
		}
		b.loft(white, [[-4.98, x, .61, .572, .281], [-4.34, x, .78, .774, .437], [-1.2, x, .78, .817, .437], [.86, x, .56, .686, .371]]);
		b.block(red, x, .79, -3.96, 1.593, .903, .386);
		const magazine = s * .939;
		b.block(iron, magazine, 1.205, -2.36, .826, .105, 2.17);
		for (let i = 0; i < 4; i++) {
			for (const row of sides) b.block(silver, magazine + row * .19, 1.277, -3.12 + i * .508, .32, .058, .4);
		}
		b.loft(silver, [[-5.013, x, -.529, .574, .29], [-4.4, x, -.71, .756, .382], [-1.26, x, -.75, .83, .395], [.8, x, -.7, .66, .28]]);
		b.block(iron, s * 1.813, -.012, -2.57, .102, .638, 2.826);
		for (const y of [.131, -.155]) b.deck([s * 1.87, y, -2.53 + s * 1.28], [s * 1.87, y, -2.53 - s * 1.28], y > 0 ? gold : ice, 29, .048);
		for (let i = 0; i < 4; i++) b.block(steel, s * 1.835, .01, -3.54 + i * .675, .154, 1.048, .113);
		b.loft(white, [[.61, s * 1.46, .694, .49, .218], [.89, s * 1.46, .731, .545, .3], [3.19, s * 1.46, .731, .545, .3], [4.36, s * 1.54, .411, .445, .25]]);
		battery(b, s * 1.46, 1.08, 1.18);
		vents(b, s * 1.46, 1.07, 2.56, .67);
		drive(b, s * 1.54, .068, 4.79, .855, 1.101);
		drive(b, s * .568, .06, 5, .961, 1.145);
	}
};

// Swift. A long, raised forecastle, a single file of turrets and compact
// drive housings set low beside the quarterdeck.
const frigate = function (b: Shipwright) {
	hull(b, [
		[-5, .43, .52, .36], [-4.61, .71, .73, .65], [-3.37, 1.011, .83, .88],
		[-1.63, 1.17, .83, .974], [.31, 1.14, .831, 1.01], [1.74, 1.36, .85, .93],
		[3.29, 1.22, .75, .76], [4.54, .753, .44, .51],
	]);
	b.loft(red, [[-5.01, 0, .52, .144, .011], [-4.61, 0, .732, .21, .012], [-3.37, 0, .831, .232, .013], [-.4, 0, .834, .294, .013]]);
	b.block(iron, 0, -.22, -4.904, .591, .344, .26);
	b.block(azure, 0, -.219, -5.04, .41, .071, .029, true);
	battery(b, 0, .905, -3.19);
	battery(b, 0, .905, -1.92);
	b.loft(steel, [[-1.69, 0, .79, .39, .08], [-.63, 0, .856, .72, .211], [2.66, 0, .806, .593, .184]]);
	battery(b, 0, 1.098, -.646);
	bridge(b, .959, 1.56, .563);
	hangar(b, 0, .78, 4.16);
	b.block(iron, 0, .759, 2.572, .85, .257, .925);
	b.deck([-.368, .81, 3.04], [.368, .81, 3.04], ice, 8, .04);
	b.block(silver, 0, .913, 2.572, .913, .085, .98);
	for (const s of sides) {
		b.loft(silver, [[-2.44, s * 1.11, .18, .351, .33], [-1.42, s * 1.24, .21, .512, .365], [-.67, s * 1.056, .064, .39, .34]]);
		b.loft(iron, [[.19, s * 1.07, -.12, .41, .44], [1.13, s * 1.31, -.15, .744, .811], [3.72, s * 1.31, -.15, .712, .7], [4.51, s * 1.03, -.21, .61, .551]]);
		b.loft(white, [[.337, s * 1.12, .36, .384, .145], [1.11, s * 1.31, .56, .77, .35], [3.24, s * 1.31, .56, .742, .35], [4.41, s * 1.03, .266, .589, .181]]);
		b.block(red, s * 1.31, .56, 1.456, 1.555, .721, .47);
		vents(b, s * 1.31, .94, 2.692, .75);
		turret(b, s * 1.31, .96, 1.946, steel, true);
		b.loft(silver, [[.31, s * 1.137, -.416, .41, .171], [1.16, s * 1.31, -.631, .772, .367], [3.47, s * 1.31, -.607, .754, .331], [4.49, s * 1.03, -.48, .613, .233]]);
		for (const y of [.053, -.145]) {
			const front = [s * 2.061, y, 1.29] as const, rear = [s * 2.037, y, 3.411] as const;
			b.deck(s < 0 ? front : rear, s < 0 ? rear : front, y > 0 ? ice : gold, 23, .043);
		}
		drive(b, s * .994, -.248, 4.99, 1.239, .98);
	}
};

// Wren. A shallow keel and low, side-by-side drives keep the overhead
// escort clear of the sightline from a cruiser's chase camera.
const corvette = function (b: Shipwright) {
	hull(b, [
		[-5, .82, .45, .38], [-4.42, 1.16, .66, .52], [-2.78, 1.28, .692, .55],
		[-1.91, 1.56, .71, .552], [.76, 1.41, .713, .51], [2.19, 1.071, .884, .48],
		[3.88, 1.08, .834, .427], [4.52, 1, .628, .34],
	]);
	b.block(dark, 0, .02, -4.873, 1.22, .61, .326);
	b.block(azure, 0, .02, -5.05, .973, .228, .042, true);
	b.block(ice, 0, .02, -5.076, .774, .076, .031, true);
	b.loft(steel, [[-4.817, 0, .328, .416, .31], [-3.97, 0, .53, .64, .319], [-.77, 0, .73, .47, .125]]);
	vents(b, 0, .873, -3.28, .714);
	battery(b, 0, .928, -1.921);
	bridge(b, .47, 1.428, .568);
	vents(b, 0, .88, 3.216, .82);
	b.block(iron, 0, -.496, -.992, .745, .194, 3.72);
	b.block(azure, 0, -.592, -1.05, .107, .029, 2.175, true);
	for (const s of sides) {
		b.loft(red, [[-4.65, s * .567, .495, .159, .148], [-3.72, s * .854, .621, .226, .159], [-2.09, s * 1.078, .674, .207, .14]]);
		b.loft(iron, [[-2.397, s * 1.367, .086, .353, .43], [-1.68, s * 1.468, .046, .476, .623], [.28, s * 1.461, .06, .453, .561], [1.07, s * 1.021, -.12, .32, .346]]);
		b.loft(white, [[-1.43, s * 1.44, .538, .452, .149], [-.92, s * 1.464, .454, .506, .286], [.263, s * 1.46, .37, .5, .28], [.97, s * 1.076, .204, .366, .168]]);
		b.block(azure, s * 1.93, .031, -.736, .041, .062, 1.96, true);
		for (const z of [-1.27, -.82, -.37, .08]) b.block(steel, s * 1.886, -.038, z, .135, .734, .109);
		turret(b, s * .657, .84, 1.685, steel, true);
		b.loft(red, [[2.15, s * .596, .883, .082, .023], [3.88, s * .596, .833, .082, .023], [4.52, s * .596, .628, .082, .023]]);
		drive(b, s * .545, .159, 4.99, .967, .873);
	}
};

export const pelagic = function (b: Shipwright, ship: Warship) {
	projectors(b, ship);
	if (ship !== 'corvette') keel(b);
	switch (ship) {
		case 'corvette': return corvette(b);
		case 'frigate': return frigate(b);
		case 'destroyer': return destroyer(b);
		case 'cruiser': return lineShip(b, false);
		case 'dreadnought': return lineShip(b, true);
	}
};
