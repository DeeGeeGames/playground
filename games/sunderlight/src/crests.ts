import { brass, ember, Facets, gilt, gold, ink, light, type Point } from './enamel';

const skin = 0xc86c4a;
const shade = 0x853e3a;
const white = 0xfff8d9;
const silver = 0xb4bdd6;

export const asha = function (head: Facets) {
	head.shell(skin, [
		[-.169, .025, .031, -.062], [-.128, .088, .094, -.034], [-.058, .138, .133, -.011],
		[.065, .146, .147], [.148, .122, .12], [.202, 0, 0],
	], 12);
	head.plume(skin, [0, .019, -.149], [0, -.065, -.166], [0, -.08, -.14], .015, .007);
	head.plume(shade, [-.035, -.105, -.135], [0, -.1, -.141], [.035, -.105, -.135], .004);

	for (const s of [-1, 1]) {
		// Swept brows, lashes, iris, a white point and two war-paint slashes.
		const eye = function (x: number, y: number, layer = 0): Point {
			return [s * x, y, -.151 + x * .31 - layer * .0007];
		};
		const corner = eye(.02, -.021);
		const outer: Point = [s * .115, .019, -.096];
		const lash = eye(.073, .006);
		const lower = eye(.069, -.039);
		head.triangle(white, corner, lash, lower);
		head.triangle(white, lower, lash, outer);
		head.plume(ink, corner, lash, [s * .135, .038, -.085], .012, .007);
		head.triangle(ink, eye(.037, -.012, 1), eye(.07, .004, 1), eye(.066, -.038, 1));
		head.triangle(ink, eye(.037, -.012, 1), eye(.066, -.038, 1), eye(.043, -.03, 1));
		head.triangle(light, eye(.041, -.014, 2), eye(.067, -.001, 2), eye(.064, -.035, 2));
		head.triangle(light, eye(.041, -.014, 2), eye(.064, -.035, 2), eye(.046, -.028, 2));
		head.triangle(ink, eye(.049, -.01, 3), eye(.059, -.015, 3), eye(.057, -.03, 3));
		head.triangle(white, eye(.045, -.015, 4), eye(.052, -.009, 4), eye(.053, -.015, 4));
		head.plume(ink, [s * .013, .006, -.151], [s * .072, .039, -.133],
			[s * .126, .052, -.083], .01, .009);
		head.plume(gold, [s * .046, -.054, -.137], [s * .093, -.057, -.112],
			[s * .137, -.023, -.057], .009);
		head.plume(shade, [s * .064, -.097, -.117], [s * .097, -.071, -.107],
			[s * .121, -.054, -.077], .007);
		head.plume(gold, [s * .148, .032, .001], [s * .147, -.039, -.033],
			[s * .147, -.154, -.029], .022, .019);
		head.plume(light, [s * .148, -.054, -.046], [s * .15, -.083, -.049],
			[s * .147, -.139, -.044], .01);
	}

	// Short layered mane. Back locks sweep out, the forelock crosses the brow.
	head.shell(silver, [[-.129, .072, .051, .086], [-.046, .162, .116, .071],
		[.117, .188, .184, .028], [.201, .15, .157, .034], [.251, 0, 0, .036]], 12);
	for (let i = -6; i <= 6; i++) {
		const a = i * .271;
		const x = Math.sin(a), z = Math.cos(a);
		for (let j = 0; j < 3; j++) {
			const h = j * .096;
			const flare = .24 + .05 * Math.cos(i * 3 + j) + h * .27;
			head.plume(j === 0 ? silver : white,
				[x * .06, .048 + h, z * .07], [x * .157, -.013 + h, z * .171 + .055],
				[x * flare - .08 * h, -.205 + h * 2 + Math.sin(i * 4 + j * 2) * .054,
					z * (flare + .05) + .105], .076, .059, [x, .35, z]);
		}
	}
	for (const s of [-1, 1]) {
		head.plume(white, [0, .23, -.012], [s * .152, .148, -.099], [s * .243, .027, .096], .098, .069);
		head.plume(white, [s * .063, .204, -.081], [s * .141, .109, -.137],
			[s * .164, -.117, -.096], .046, .033);
		head.plume(gilt, [s * .137, .031, -.087], [s * .18, .091, -.059],
			[s * .217, .202, .055], .022, .017);
	}
	for (let i = -2; i <= 2; i++) {
		const x = i * .06;
		head.plume(white, [x * .4, .139, -.086], [x, .21, .001],
			[x * 1.33 - .091, .353 - Math.abs(x) + .052 * Math.sin(5 * i), .245 + .056 * i], .074, .068, [0, 1, 0]);
	}
	head.plume(white, [-.11, .162, .093], [-.049, .183, -.116], [.151, .059, -.133], .103, .063);
	head.plume(white, [.096, .184, -.052], [.017, .134, -.153], [-.098, .004, -.161], .054, .048);
	head.plume(white, [-.016, .216, -.047], [-.103, .14, -.142], [-.134, -.049, -.123], .056, .039);
};

export const mask = function (head: Facets, stage: number, plate: number) {
	head.shell(ink, [[-.216, 0, 0], [-.125, .126, .144, -.025],
		[.045, .17, .169], [.146, .146, .154], [.226, .009, .011]]);
	head.shell(plate, [[-.163, .099, .126, -.028], [-.047, .17, .163, -.028, .071],
		[-.064, .148, .148, -.026]]);
	head.shell(plate, [[.014, .171, .2, 0, .096], [.134, .168, .182],
		[.218, .089, .073, .039], [.247, 0, 0]]);
	head.plume(gold, [0, .232, .02], [0, .091, -.194], [0, -.207, -.17], .039, .03);
	head.plume(ember, [0, .154, -.184], [0, .096, -.228], [0, .059, -.212], .017);
	for (const s of [-1, 1]) {
		head.plume(gold, [0, .004, -.202], [s * .146, .083, -.143],
			[s * .217, .212, .046], .021, .021);
		head.plume(ember, [0, -.024, -.196], [s * .106, .018, -.165],
			[s * .156, .063, -.107], .016, .012);
		head.plume(plate, [s * .136, .159, .011], [s * .171, -.045, .033],
			[s * .183, -.233, .165], .093, .058, [s, 0, 0]);
		if (stage === 0) {
			// A ram's horn spirals from temple to cheek.
			const horn = function (t: number): Point {
				const r = .189 - t * .114;
				return [s * (.245 - Math.cos(t * 5.6) * r), .02 + Math.sin(t * 5.6) * r, .032 - t * .21];
			};
			for (let i = 0; i < 14; i++) {
				head.plume(i % 3 ? gold : brass, horn((i - 1) / 14), horn(i / 14),
					horn((i + 2) / 14), .099 - i * .0065, .074 - i * .0047);
			}
		} else if (stage === 1) {
			for (let i = 0; i < 4; i++) {
				head.plume(i % 2 ? plate : gilt, [s * .125, -.07, 0],
					[s * .204, .11 - i * .036, .051], [s * (.305 + i * .02), .49 - i * .124, .267],
					.048, .029);
			}
		} else if (stage === 2) {
			head.plume(plate, [s * .079, .05, -.066], [s * .164, .224, .023],
				[s * .214, .538, .122], .104, .062);
			head.plume(gold, [s * .087, .118, -.117], [s * .16, .213, -.05],
				[s * .214, .532, .116], .044, .022);
			head.plume(ink, [s * .11, .012, -.044], [s * .091, -.095, -.196], [0, -.124, -.352], .086);
			head.plume(gilt, [s * .132, -.03, -.128], [s * .106, -.107, -.227], [0, -.131, -.353], .014);
			head.plume(gold, [s * .029, -.116, -.321], [s * .025, -.17, -.336], [0, -.219, -.328], .013);
		} else if (stage === 3) {
			head.plume(gold, [0, .065, -.127], [s * .157, .201, .023], [s * .148, .431, .174], .046);
		} else {
			head.plume(gilt, [s * .132, .028, -.128], [s * .154, .189, -.083], [s * .092, .422, .056], .051);
			head.plume(gold, [0, .076, -.17], [s * .032, .238, -.13], [0, .509, -.038], .041);
		}
	}
	if (stage === 2) {
		// The brass whistle Sether carries in the third court.
		head.plume(brass, [0, -.162, -.318], [0, -.224, -.34], [0, -.302, -.331], .023);
		head.arc(gilt, [0, -.267, -.35], .033, .013);
	}
};

export const crown = function (halo: Facets, stage: number) {
	const center: Point = [0, 0, .396];
	if (stage === 3) {
		halo.arc(gilt, center, .63, .018, 2.29, 7.14);
		halo.arc(ember, center, .657, .009, 2.57, 6.85);
		halo.arc(gold, center, .599, .053, 2.76, 6.66);
	} else {
		halo.arc(brass, center, .765, .049);
		halo.arc(gilt, center, .764, .016);
		halo.arc(ember, center, .684, .008);
		halo.arc(gilt, center, .892, .006);
		for (let i = 0; i < 36; i++) {
			const angle = i * Math.PI / 18;
			const ray = function (r: number): Point {
				return [Math.sin(angle) * r, Math.cos(angle) * r, .396];
			};
			halo.plume(i % 3 ? gold : gilt, ray(.639), ray(.819), ray(i % 3 ? .964 : 1.26), i % 3 ? .023 : .056);
		}
	}
};
