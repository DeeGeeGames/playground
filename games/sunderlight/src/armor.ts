import { brass, ember, Facets, gilt, gold, ink, light, type Point } from './enamel';

const pearl = 0xfff7df;
const shadow = 0xa3afcb;
const fabric = 0x21294a;
const piping = 0x444f70;
const lacquer = function (stage: number) {
	switch (stage) {
		case 0: return 0x583449;
		case 1: return 0x283458;
		case 2: return 0x532333;
		case 3: return 0x402762;
		default: return 0x261c37;
	}
};

export const palette = function (stage: number) {
	const hero = stage < 0;
	return {
		hero, stage,
		plate: hero ? pearl : lacquer(stage),
		dark: hero ? shadow : ink,
		trim: hero ? piping : brass,
		soul: hero ? light : ember,
		suit: hero ? fabric : 0x151028,
		cloth: hero ? 0xe32c16 : 0x820e29,
	};
};
type Palette = ReturnType<typeof palette>;

export const armor = function (body: Facets, { hero, plate, suit, dark, trim, soul, cloth, stage }: Palette) {
	// Fitted underlayer, abdominal lames, and a deep V breastplate.
	body.shell(suit, [[-.123, .13, .086], [-.038, .211, .16],
		[.214, .16, .116], [.454, .264, .168], [.629, .292, .133],
		[.758, .104, .099], [.848, .082, .083]]);
	for (let i = 0; i < 3; i++) {
		const y = .132 + i * .085;
		const w = .17 + i * .02;
		body.shell(trim, [[y, w, w * .76, 0, .052], [y + .031, w + .009, w * .78, 0, .052]]);
		body.shell(ink, [[y + .022, w + .009, w * .79, 0, .052], [y + .098, w + .017, w * .8, 0, .052]]);
	}
	body.shell(gold, [[.243, .199, .169, 0, .16], [.34, .257, .192, 0, .122]]);
	body.shell(dark, [[.273, .223, .177, 0, .138], [.417, .279, .207, -.013, .06]]);
	body.shell(plate, [[.313, .241, .193, -.009, .129], [.492, .292, .223, -.019],
		[.607, .292, .19, -.012], [.71, .203, .133]]);
	for (const s of [-1, 1]) {
		for (const d of [-1, 1]) {
			const depth = d === -1 ? -.246 : .217;
			body.plume(gold, [s * .004, .373, depth * .93], [s * .126, .521, depth * .922],
				[s * .279, .626, d * .095], .033, .016);
			body.plume(dark, [s * .062, .392, depth * .73], [s * .177, .491, depth * .832],
				[s * .308, .591, d * .055], .025, .018);
		}
		body.plume(gold, [s * .088, .124, -.141], [s * .193, .072, -.072],
			[s * .233, -.156, .071], .049, .026, [s, 0, 0]);

		// Draped scale skirts and storm-feather mantles on the guardians.
		if (!hero) {
			for (let i = 0; i < 3; i++) {
				const k = i * .077;
				const hem = stage === 3 || stage === 4 ? -.661 - k * 2.08 : -.391 - k * 1.9;
				body.plume(i === 1 ? gold : plate, [s * .154, .133, .022],
					[s * .208, -.036, k], [s * (.291 + k), hem, .217 + k],
					.096, .057, [s, 0, .4]);
				if (stage === 3 || stage === 4) {
					body.plume(plate, [0, .168, .119], [s * (.113 + k), -.382, .294 + k],
						[s * (.352 + k), hem, .437 + k], .175, .061);
				}
			}
		}
	}

	// Matching solar seals make the link between Asha and the guardians
	// visible from either end of a clash.
	for (const d of [-1, 1]) {
		const z = d < 0 ? -.244 : .215;
		const point = function (dy: number, offset: number): Point {
			return [0, .497 + dy, z + d * offset];
		};
		body.arc(gold, point(0, 0), .107, .019);
		body.arc(ink, point(0, .001), .088, .087);
		body.arc(soul, point(0, .002), .075, .009);
		body.plume(gilt, point(-.176, -.024), point(0, .008), point(.153, -.009), .061, .023);
		body.plume(soul, point(-.103, .015), point(0, .034), point(.117, .011), .032, .02);
	}

	body.shell(ink, [[-.04, .21, .164, 0, .042], [.12, .183, .146]]);
	body.shell(brass, [[-.031, .214, .169, 0, .047], [.004, .218, .177, 0, .047]]);
	body.shell(gold, [[.047, .21, .166, 0, .026], [.093, .199, .166, 0, .021]]);
	body.plume(gilt, [0, -.073, -.167], [0, .039, -.189], [0, .142, -.137], .077);

	body.shell(cloth, [[.587, .113, .179], [.703, .255, .225, 0, -.033],
		[.805, .17, .162, .011, -.025], [.825, .107, .11]]);
	for (const s of [-1, 1]) {
		body.plume(cloth, [s * .172, .756, -.07], [s * .061, .712, -.186],
			[-s * .163, .648, -.161], .052, .039);
	}
	body.plume(cloth, [-.113, .779, .117], [-.033, .723, .217], [.107, .644, .116], .084);
};

export const wing = function (feathers: Facets, s: number, { plate, dark, soul }: Palette) {
	for (let i = 0; i < 7; i++) {
		const feather: Point = [s * (.89 + .13 * Math.sin(i)), 1.08 - i * .244, .569 + i * .059];
		feathers.plume(i % 2 ? plate : dark, [0, 0, 0],
			[s * .362, .424 - i * .115, .31], feather, .119);
		feathers.plume(i % 2 ? soul : gold, [s * .055, .151, .051],
			[s * .384, .457 - i * .122, .193], feather, .025);
	}
};

export const gauntlet = function (arm: Facets, wrist: Facets, s: number, { plate, suit, trim, dark, soul, stage }: Palette) {
	arm.shell(suit, [[-.437, .015, .011], [-.378, .07, .078], [-.18, .094, .103],
		[-.11, .096, .116], [.073, .079, .091], [.099, .003, .005]]);
	arm.shell(trim, [[-.243, .098, .109], [-.211, .101, .115]]);
	arm.shell(gold, [[-.185, .103, .119], [-.151, .131, .139]]);
	arm.shell(dark, [[-.162, .128, .134], [-.116, .156, .156], [.065, .138, .141]]);
	arm.shell(gilt, [[-.119, .157, .158], [-.096, .169, .166]], 8);
	arm.shell(plate, [[-.099, .169, .166], [.039, .166, .146],
		[.117, .091, .096], [.14, .001, .002]], 8);
	arm.plume(gold, [s * .151, -.117, 0], [s * .173, -.011, 0], [s * .061, .12, 0],
		.066, .026, [s, 0, 0]);
	arm.plume(soul, [s * .177, -.073, 0], [s * .197, -.011, 0], [s * .127, .072, 0],
		.027, .015, [s, 0, 0]);
	if (stage >= 0) {
		for (let i = 0; i < 3; i++) {
			const back = i * .093;
			const h = stage === 0 || stage === 4 ? .33 : .19;
			arm.plume(i === 1 ? gold : plate, [0, -.167, .012],
				[s * .135, .012, back - .104], [s * .299, h, back * 1.5 - .067], .082, .057);
		}
		if (stage === 0) {
			arm.shell(gold, [[-.202, .167, .168], [-.174, .194, .191]]);
			arm.shell(plate, [[-.177, .195, .192], [.012, .201, .194], [.16, .018, .031]]);
			arm.plume(gilt, [s * .165, -.191, -.091], [s * .216, -.038, -.093],
				[s * .093, .122, -.081], .072, .04, [s, 0, 0]);
			arm.plume(soul, [s * .196, -.137, -.092], [s * .256, -.041, -.092],
				[s * .147, .078, -.077], .035, .014, [s, 0, 0]);
		}
	}

	wrist.shell(suit, [[.063, .038, .039], [-.049, .087, .091],
		[-.333, .06, .061], [-.384, .058, .066]]);
	wrist.shell(gold, [[.033, .083, .093], [-.026, .113, .123]]);
	wrist.shell(plate, [[-.021, .114, .121], [-.101, .107, .105],
		[-.247, .075, .082], [-.301, .071, .072]]);
	wrist.plume(ink, [s * .067, -.306, .023], [s * .109, -.089, .035],
		[s * .12, .127, .149], .069, .047, [s, 0, 0]);
	wrist.plume(soul, [s * .099, -.199, .031], [s * .159, -.087, .046],
		[s * .124, .098, .13], .027, .016, [s, 0, 0]);
	wrist.shell(gold, [[-.239, .079, .084], [-.254, .081, .086]]);
	wrist.shell(ink, [[-.253, .081, .086], [-.294, .081, .086]]);
	wrist.shell(soul, [[-.269, .083, .088], [-.284, .083, .088]]);
	wrist.shell(gilt, [[-.291, .084, .086], [-.321, .071, .076]]);
};

export const glove = function (hand: Facets, s: number, { trim, plate, soul }: Palette, open: boolean) {
	hand.shell(ink, [[.019, .059, .067], [-.088, .071, .087],
		[-.131, .042, .069], [-.146, 0, 0]], 8);
	hand.plume(plate, [s * .043, -.151, 0], [s * .07, -.066, 0], [s * .041, .019, 0],
		.056, .018, [s, 0, 0]);
	for (let i = 0; i < 4; i++) {
		const z = -.056 + .035 * i;
		const end: Point = open ? [s * .012, -.255 + Math.abs(i - 1) * .019, z * 1.67] : [-s * .052, -.148, z];
		hand.plume(trim, [s * .051, -.085, z], [s * .027, -.153, z], end, .018, .027, [s, -.51, 0]);
		if (open) {
			const bend: Point = [s * .023, end[1] + .021, z * 1.5];
			hand.plume(trim, [s * .031, -.129, z], bend, end, .014, .016, [s, 0, 0]);
		}
	}
	if (open) {
		hand.plume(trim, [s * .014, -.011, -.035], [-s * .016, -.083, -.09], [-s * .045, -.122, -.158], .03);
		hand.plume(soul, [-s * .051, -.032, 0], [-s * .078, -.083, 0], [-s * .045, -.128, 0], .044, .019, [s, 0, 0]);
	} else {
		hand.plume(trim, [s * .014, -.011, -.035], [-s * .048, -.084, -.074],
			[-s * .069, -.144, -.014], .039, .033);
	}
};

export const greaves = function (leg: Facets, shin: Facets, foot: Facets, s: number, { plate, dark, trim, suit, soul }: Palette) {
	leg.shell(suit, [[.088, .067, .079], [-.072, .123, .136], [-.241, .109, .125],
		[-.469, .081, .091], [-.559, .066, .083], [-.604, 0, 0]]);
	leg.shell(trim, [[-.171, .12, .139], [-.207, .119, .133]]);
	leg.shell(ink, [[-.217, .116, .129], [-.259, .111, .126]]);
	leg.plume(plate, [s * .094, -.063, -.041], [s * .121, -.155, -.055],
		[s * .079, -.357, -.044], .081, .035, [s, 0, 0]);
	leg.plume(gold, [s * .125, -.114, -.059], [s * .143, -.197, -.047],
		[s * .087, -.367, -.043], .032, .019, [s, 0, 0]);

	shin.shell(ink, [[.063, .064, .067], [-.131, .093, .112, .031],
		[-.303, .081, .089, .033], [-.534, .059, .064]]);
	shin.shell(gold, [[-.074, .098, .114], [-.104, .11, .124]]);
	shin.shell(dark, [[-.099, .109, .123], [-.21, .104, .119, .021],
		[-.423, .071, .079], [-.489, .073, .074]]);
	shin.plume(plate, [0, .153, -.073], [0, -.091, -.113], [0, -.467, -.077], .096, .043);
	shin.plume(gold, [0, .111, -.092], [0, -.061, -.159], [0, -.402, -.097], .039, .023);
	shin.plume(soul, [0, .031, -.143], [0, -.06, -.18], [0, -.175, -.145], .019);
	shin.plume(ink, [0, -.478, .057], [0, -.22, .133], [0, .025, .194], .083, .049);
	shin.plume(soul, [0, -.399, .094], [0, -.213, .178], [0, -.034, .189], .028, .017);
	shin.shell(gilt, [[-.419, .079, .088], [-.448, .079, .086]]);
	foot.shell(ink, [[.067, .068, .073], [-.026, .083, .119, -.043],
		[-.075, .089, .181, -.092], [-.115, .089, .181, -.092], [-.12, 0, 0]], 8);
	foot.shell(gold, [[-.074, .09, .183, -.092], [-.089, .091, .187, -.092]], 8);
	foot.plume(plate, [0, .054, -.021], [0, -.023, -.133], [0, -.077, -.281], .084, .041, [0, 1, 0]);
	foot.plume(soul, [0, -.056, .082], [0, -.087, .099], [0, -.114, .081], .044);
};
