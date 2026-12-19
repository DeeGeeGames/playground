// Model space is 300 units end to end. A broadside originates at the
// corresponding pair of recoiling barrels, not at the center of the ship.
export const barrelXs = [-60, -20, 20, 60] as const;
export const muzzleY = function(side: number, recoil: number) {
	return side * (64 - 6 * recoil);
};

const ink = '#100f1d';
const sides = [-1, 1] as const;
const frontier = {
	light: '#fffbe0', plate: '#ebd9ae', shade: '#a39788', edge: '#544e58',
	metal: '#466172', dark: '#23394a', stripe: '#efa02b', rust: '#a55026',
	glass: '#57f5ec', flame: '#1acaff',
};
const raider = {
	light: '#ffbd6b', plate: '#e63f2e', shade: '#992235', edge: '#4a1b35',
	metal: '#554557', dark: '#271f31', stripe: '#ffca75', rust: '#ce6637',
	glass: '#ffbc55', flame: '#ff4226',
};

const paintShip = function(ctx: CanvasRenderingContext2D, hull: number, enemy: boolean) {
	const p = enemy ? raider : frontier;
	const plate = function(fill: string, d: string, width = 1.2) {
		const path = new Path2D(d);
		ctx.fillStyle = fill;
		ctx.fill(path);
		if (width) {
			ctx.lineWidth = width;
			ctx.strokeStyle = ink;
			ctx.stroke(path);
		}
	};
	const line = function(color: string, width: number, d: string) {
		ctx.lineWidth = width;
		ctx.strokeStyle = color;
		ctx.stroke(new Path2D(d));
	};
	const dot = function(x: number, y: number, radius: number, color: string) {
		ctx.beginPath();
		ctx.arc(x, y, radius, 0, Math.PI * 2);
		ctx.fillStyle = color;
		ctx.fill();
	};
	const bolts = function(y: number, ...xs: number[]) {
		for (const x of xs) {
			dot(x, y, 1, ink);
			dot(x, y - 0.3, 0.55, p.light);
		}
	};
	const pair = function(draw: (lit: boolean) => void) {
		for (const side of sides) {
			ctx.save();
			ctx.scale(1, side);
			draw(side < 0);
			ctx.restore();
		}
	};
	const vent = function(x: number, y: number, count: number) {
		ctx.save();
		ctx.translate(x, y);
		ctx.transform(1, 0, -.25, 1, 0, 0);
		ctx.fillStyle = ink;
		ctx.fillRect(-1, -1, 3 * count + 1, 9);
		for (let i = 0; i < count; i++) {
			ctx.fillStyle = p.metal;
			ctx.fillRect(3 * i, 0, 1.6, 6);
		}
		ctx.restore();
	};

	// A dark flared bell, a cooling jacket and a separate ceramic fairing.
	const nacelle = function(lit: boolean) {
		plate(p.dark, 'M-149 -9L-123 -7H-96V8L-149 10Z', 2.4);
		line(p.metal, 3, 'M-146 -6L-117 -4M-146 5L-117 4');
		line(ink, 2, 'M-141 -8V8M-136 -8V8');
		line(p.glass, 2, 'M-148 -8V8M-133 -6V6');
		plate(p.metal, 'M-130 -11H-111L-107 11H-130Z');
		plate(p.dark, 'M-129 0H-109V11H-129Z', 0);
		line(ink, 1.6, 'M-125 -10V10M-121 -10V10M-117 -10V10');
		plate(lit ? p.plate : p.shade, 'M-115 -11L-108 -15H-88L-71 -9L-65 3L-81 14H-107L-115 10Z', 2);
		plate(lit ? p.shade : p.plate, 'M-114 6H-82L-66 1L-81 13H-107L-114 9Z', 0);
		plate(p.stripe, 'M-109 -13L-101 -14V6L-105 13L-112 11L-108 5Z', 0);
		line(p.rust, 2.5, 'M-105 7L-108 12');
		line(ink, 1, 'M-96 -14V6L-100 13M-113 6H-83L-67 1');
		line(p.light, 1.6, lit ? 'M-113 -10L-107 -13H-89L-80 -10' : 'M-112 7H-83');
		vent(-91, -5, 4);
		bolts(3, -111, -99);
		line(p.glass, 1.3, 'M-93 10H-86');
	};
	const turret = function(lit: boolean) {
		plate(p.dark, 'M-17 28L-14 41L-10 48H10L15 42L17 28Z', 2);
		dot(0, 38, 12, ink);
		dot(0, 38, 10.3, p.metal);
		dot(0, 38, 8.8, p.dark);
		plate(lit ? p.plate : p.shade, 'M-11 36L-6 30H6L11 36V43L8 46H-8L-11 43Z', 1.6);
		plate(p.edge, 'M-10 40V43L-8 45H8L10 43V40Z', 0);
		plate(p.metal, 'M-6 34H6V38H-6Z');
		line(p.light, 1, lit ? 'M-9 36L-5 32H5' : 'M-9 40H9');
		line(ink, 1.6, 'M-8 43H8');
		line(p.stripe, 1.2, 'M-3 42H3');
	};
	const broadside = function(lit: boolean) {
		plate(p.dark, 'M-101 6V34L-83 42H79L110 27V7Z', 2.5);
		plate(p.metal, 'M-89 33L-74 39H75L87 33V19H-89Z');
		for (const x of [-40, 0, 40]) {
			ctx.save();
			ctx.translate(x, 0);
			if (hull >= 2) {
				plate(p.dark, 'M-22 23H22V44L9 49V53H-9V49L-22 44Z', 2.5);
				plate(lit ? p.plate : p.shade, 'M-10 26H10V46L6 51H-6L-10 46Z');
				plate(p.stripe, 'M-9 32H9V38H-9Z', 0);
				line(ink, 1, 'M-9 38H9M-7 46H7M-6 28V46M6 28V46');
				if (hull === 3) line(p.glass, 2, 'M-3 42H3');
				else bolts(42, -3, 3);
			} else {
				plate(lit ? p.plate : p.shade, 'M-8 24H8L10 33L6 40H-6L-10 33Z');
				plate(p.stripe, 'M-8 30H8L9 34H-9Z', 0);
				bolts(37, -4, 4);
			}
			ctx.restore();
		}
		for (const x of barrelXs) {
			ctx.save();
			ctx.translate(x, 0);
			turret(lit);
			ctx.restore();
		}
	};

	const stern = function() {
		plate(p.dark, hull === 1
			? 'M-109 -8L-86 -35H-49V35H-86L-109 8Z'
			: 'M-121 -13L-86 -35H-49V35H-86L-121 13Z', 2.4);
		if (hull >= 2) {
			ctx.save();
			ctx.translate(8, 0);
			nacelle(true);
			ctx.restore();
		} else if (hull === 1) {
			// Taper down to a narrow keel between the two drive pods.
			plate(p.metal, 'M-105 -6L-88 -12L-78 -3L-88 12L-105 6Z');
			line(p.glass, 2, 'M-102 -3V3M-98 -4V4M-94 -5V5');
		} else {
			plate(p.metal, 'M-119 -10H-86V10H-119Z');
			vent(-114, -3, 7);
			line(p.glass, 1.6, 'M-118 -6V6');
		}
		pair(function(lit) {
			if (hull === 3) {
				plate(p.edge, 'M-136 31V65L-94 60L-74 47L-68 16Z', 2.5);
				plate(lit ? p.plate : p.shade, 'M-132 39V61L-96 56L-72 41L-76 31Z');
				plate(p.stripe, 'M-112 41L-110 58L-102 57L-104 40Z', 0);
				vent(-126, 49, 4);
				line(p.light, 1.3, 'M-130 60L-97 55L-85 48');
				line(ink, 1, 'M-98 43L-96 56M-89 40L-87 49');
			} else if (hull !== 0 || enemy) {
				const swept = hull !== 2;
				plate(p.dark, swept
					? 'M-124 35L-143 65L-96 55L-58 13Z'
					: 'M-119 30V49L-109 60H-87L-64 40V29Z', 2.5);
				plate(lit ? p.plate : p.shade, swept
					? 'M-112 39L-137 62L-100 54L-77 34Z'
					: 'M-115 40V49L-106 57H-87L-70 41Z');
				line(p.stripe, 3, swept ? 'M-107 46L-113 56' : 'M-107 47L-99 55');
			}
			ctx.save();
			ctx.translate(0, hull === 0 ? 30 : 33);
			nacelle(lit);
			ctx.restore();
			plate(p.dark, 'M-104 14L-90 9L-54 10L-65 25H-84Z');
			line(p.metal, 3, 'M-96 14L-84 20H-67');
			line(p.stripe, 1.6, 'M-97 13L-85 18H-68');
		});
	};
	const bow = function() {
		pair(function(lit) {
			const face = lit ? p.plate : p.shade;
			if (enemy && hull !== 1) {
				// Barbed ramming lances follow the silhouette of each class.
				plate(p.edge, 'M56 12L84 48L139 32L99 21Z', 2.5);
				plate(face, 'M74 32L88 45L129 34L100 29Z');
				plate(ink, 'M83 28L94 43L103 40L92 30Z', 0);
				line(p.light, 1.4, 'M88 44L127 34');
			}
			switch (hull) {
				case 1:
					plate(p.dark, 'M63 12L86 47L118 39L146 26V15L98 9Z', 2.4);
					plate(face, 'M71 13L86 41L119 34L150 17L109 13Z', 2);
					plate(p.stripe, 'M90 15L95 39L106 36L101 15Z', 0);
					plate(p.edge, 'M105 29L144 19L118 33L99 37Z', 0);
					line(p.light, 1.5, lit ? 'M87 39L118 32L139 22' : 'M97 14L139 18');
					line(ink, 1.4, 'M106 15L111 28L109 35');
					line(p.glass, 2, 'M113 20H129');
					break;
				case 2:
					plate(p.dark, 'M64 0V38L80 52H110L134 41L146 23V0Z', 2.4);
					plate(face, 'M77 17V41L83 48H109L133 37L142 23V7Z');
					plate(p.edge, 'M78 39H104L134 28L132 36L109 47H83Z', 0);
					plate(p.stripe, 'M96 18H108V38L104 47H92V39Z', 0);
					line(p.light, 2, lit ? 'M83 47H106L131 36' : 'M79 39H104L133 28');
					line(ink, 1.5, 'M86 24V39L90 48M117 19V34L114 45');
					bolts(34, 81, 91, 112);
					vent(121, 19, 4);
					break;
				case 3:
					plate(p.edge, 'M62 27L79 56L107 41L146 7L112 1Z', 2.4);
					plate(face, 'M74 28L81 50L108 36L142 7L105 7Z');
					plate(p.stripe, 'M87 21L93 44L103 39L99 14Z', 0);
					line(ink, 1.5, 'M78 34L123 19M103 24L108 36');
					line(p.light, 2, lit ? 'M81 48L106 35L137 11' : 'M80 35L120 21');
					bolts(38, 84, 89);
					break;
				default:
					plate(p.metal, 'M66 10V32L91 38L113 28V6Z', 2);
					plate(face, 'M78 17V32L89 36L106 28V13Z');
					line(p.stripe, 3, 'M83 24V32L89 34');
					line(ink, 1, 'M93 23V34');
					line(p.glass, 2, 'M97 30L103 27');
			}
		});
	};
	const prow = function() {
		ctx.save();
		if (hull === 1) {
			ctx.translate(28, 0);
			ctx.scale(.62, .77);
		} else if (hull === 3) {
			ctx.scale(1, .7);
		}
		plate(p.edge, 'M43 -20L112 -26L141 -13L149 -7V9L135 21L112 27L51 22Z', 2.8);
		plate(p.plate, 'M47 -20L110 -25L138 -13L145 -6V7L131 16L112 21L46 19Z');
		plate(p.shade, 'M75 9L124 10L145 0V7L131 16L112 21L72 19Z', 0);
		plate(p.stripe, 'M110 -24L119 -20L129 7L123 17L112 20L119 9Z', 0);
		line(p.rust, 2, 'M122 -18L131 6L126 16');
		line(p.light, 2, 'M77 -20L109 -23L137 -11L143 -5');
		line(ink, 1.2, 'M72 -22L81 -12V8L74 20M81 8L118 9L136 -3M106 -24L114 -11M110 21L116 9');
		plate(p.dark, 'M130 -14L142 -9L149 -4V6L137 13L131 9L139 1Z');
		line(p.glass, 1.7, 'M136 -10L145 -4V4L139 8');
		line(p.edge, .75, 'M90 -21L92 -17H108M106 8L109 15M92 20L97 15H108M128 -12L130 -9M110 -4L120 -6M121 1H128');
		line(p.light, .9, 'M84 -16L87 -18M115 -11L122 -13M124 2L129 1M82 7H100');
		line(ink, .9, 'M111 -15L112 -14M86 1L83 2M124 -7L127 -8M124 11L127 9M104 5L106 6M97 -22L100 -22');
		bolts(-15, 87, 106);
		bolts(13, 88, 104);
		if (enemy) {
			plate(ink, 'M88 -11L104 -9L110 -2L104 6L89 6L89 2L82 2V-8L88 -8Z');
			plate(p.light, 'M99 -3L103 -8L102 3Z M93 -3L90 -8L91 3Z', 0);
			line(p.plate, 1.3, 'M82 -5H87M82 -2H87');
		} else if (hull === 3) {
			line(p.dark, 3, 'M87 -11L92 -3L87 5M94 -11L99 -3L94 5M101 -11L106 -3L101 5');
		} else if (hull === 2) {
			plate(p.dark, 'M85 -12H108V5H85Z');
			line(p.stripe, 2.2, 'M87 -6H91L92 2M94 -6H98L99 2M101 -6H105L106 2');
			line(p.light, 1.3, 'M87 -10H103');
		} else {
			// Painted, stencil-cut numbers survive rotation and font changes.
			line(p.dark, 2.6, 'M88 -5V-10H95V4H88V-2M99 -10H107L101 4');
		}
		ctx.restore();
	};

	const deck = function() {
		plate(p.dark, 'M-84 -15L-60 -26H45L76 -17V16L57 28H-59L-85 17Z', 2.4);
		pair(function(lit) {
			plate(lit ? p.metal : p.dark, 'M-73 13H61L72 22L51 30H-64L-79 20Z');
			line(ink, 4, 'M-64 23H49L61 20');
			for (let x = -63; x < 55; x += 6) {
				line((x + 63) % 12 ? p.stripe : p.light, 1.2, `M${x} 23h3`);
			}
			for (let x = -54; x < 36; x += 24) {
				ctx.save();
				ctx.translate(x, 0);
				plate(lit ? p.plate : p.edge, 'M-10 24H10L7 30H-7Z');
				ctx.restore();
			}
		});
		// Spine and pressure door. Leave the articulation between hull sections exposed.
		plate(p.shade, 'M-89 -9L-67 -22H-43L-23 -16V13L-48 21H-72L-87 10Z', 1.8);
		plate(p.plate, 'M-87 -9L-66 -21H-43L-24 -15L-35 7L-70 11L-87 7Z', 0);
		plate(p.stripe, 'M-76 -15L-64 -21L-60 9L-64 20L-73 19L-70 11Z', 0);
		line(p.light, 1.8, 'M-85 -9L-66 -20H-47');
		line(ink, 1, 'M-80 -12L-75 10L-78 15M-69 10L-41 7M-59 -21L-54 8L-55 20');
		vent(-54, -13, 6);
		vent(-52, -3, 5);
		bolts(14, -69, -60, -51);
		line(p.edge, 1.3, 'M-83 1H-79M-68 5H-61M-74 -12H-71M-60 -16H-56');
		line(ink, .65, 'M-81 -5L-67 -6L-62 -10M-70 -16L-69 -9M-61 -7L-60 -4M-74 8L-65 6M-70 9L-72 11M-64 10L-62 9');
		line(p.light, .85, 'M-85 -4H-82M-69 4L-65 3M-70 -9H-66M-60 -8H-56M-80 10L-76 9');
		// Upper deck casts a hard shadow on the hangars.
		plate('#100f1dbe', 'M-44 -9L-31 -14H16L40 -1L25 20H-34L-46 11Z', 0);
		plate(p.metal, 'M-38 -12L-28 -19H19L35 -8V9L20 15H-27L-38 9Z', 1.8);
		plate(p.dark, 'M-37 4H30L19 14H-27L-37 9Z', 0);
		if (hull === 1) {
			plate(p.dark, 'M-77 -3L-42 -20H18L37 -3L6 15H-42Z', 2.4);
			plate(p.metal, 'M-65 -3L-42 -15H14L25 -3L13 7H-43Z');
			plate(p.plate, 'M-66 -4L-40 -20H4L23 -10H-36Z');
			plate(p.shade, 'M-65 -2L-36 4H21L2 14H-42Z');
			line(p.light, 1.4, 'M-57 -8L-40 -19H4');
			line(p.stripe, 2.2, 'M-37 -15H0M-37 8H0');
			line(ink, 8, 'M-49 -3H16');
			line(p.flame, 4, 'M-49 -3H16');
			line(p.glass, 1.5, 'M-49 -3H16');
			for (let x = -41; x <= 9; x += 10) {
				line(ink, 2, `M${x} -10l3 7l-3 7`);
			}
		} else if (hull === 2) {
			plate(p.edge, 'M-72 -10L-60 -21H19L27 -9V10L15 20H-60L-72 11Z', 2);
			for (let x = -61; x <= 9; x += 14) {
				ctx.save();
				ctx.translate(x, 0);
				plate(x < -23 ? p.stripe : p.plate, 'M0 -14L3 -19H10L13 -14V11L10 16H3L0 11Z');
				plate(p.edge, 'M1 9H12L9 15H3Z', 0);
				line(p.edge, 2, 'M3 -10V4M7 -10V4M10 -10V4');
				line(p.light, 1.6, 'M2 -13H11');
				bolts(12, 6);
				ctx.restore();
			}
		} else if (hull === 3) {
			// Armoured citadel and two rows of launch cells.
			plate(p.plate, 'M-61 -12L-44 -24H6L29 -11V10L7 20H-44L-61 8Z', 2);
			plate(p.shade, 'M-59 4L-44 9H16L26 1V10L5 19H-43L-59 8Z', 0);
			plate(p.stripe, 'M-49 -19L-40 -23L-28 -10V8L-38 19H-46L-36 6V-10Z', 0);
			line(p.light, 2, 'M-54 -15L-43 -22H6L19 -14');
			line(ink, 1, 'M-42 -24L-29 -10H8L16 -18M-59 4L-42 9H7L18 14');
			plate(p.metal, 'M-41 -11L-34 -17H6L12 -10V5L5 12H-34L-41 6Z');
			for (let x = -32; x <= 4; x += 9) {
				for (const y of [-9, 4]) {
					dot(x, y, 4.3, ink);
					dot(x, y, 2.8, p.shade);
					dot(x, y - 1, 1.8, p.light);
				}
			}
			line(p.glass, 1.5, 'M-36 -2H6');
		} else {
			plate(p.plate, 'M-33 -10L-25 -17H8L24 -9V6L7 10H-25L-33 5Z');
			plate(p.shade, 'M-32 3L8 2L22 -3V6L6 9H-24L-32 5Z', 0);
			line(p.light, 1.5, 'M-31 -10L-24 -15H7');
			line(p.rust, 1.3, 'M-26 -10V4M2 -15V8');
			if (enemy) {
				plate(ink, 'M-3 -1L-27 -12L-15 -3L-27 5ZM7 -2L-9 -13L-5 -4L-11 5Z', 0);
			} else {
				// Enamel compass rose on the pilot's hatch.
				dot(-11, -4, 11, ink);
				dot(-11, -4, 9.8, p.stripe);
				dot(-11, -4, 7.7, p.dark);
				plate(p.light, 'M-11 -12L-9 -6L-1 -4L-9 -2L-11 4L-13 -2L-21 -4L-13 -6Z', 0);
			}
			bolts(-12, -23, 5);
		}
		if (enemy) {
			plate(ink, 'M8 -4L40 -27L63 -18L79 -2L60 14L42 19Z', 2.4);
			plate(p.shade, 'M19 -4L45 -25L63 -17L75 -3L57 12L41 16Z');
			plate(p.plate, 'M18 -4L45 -25L59 -16L70 -5L58 0L40 2Z');
			plate(ink, 'M37 -18L53 -17L70 -4L50 9L34 9L45 -5Z');
			line(p.glass, 2.5, 'M46 -15L60 -7M44 6L59 -1');
			plate(p.edge, 'M12 -5L29 -14L57 -5L30 4Z');
			plate(p.plate, 'M13 -6L29 -13L52 -6Z', 0);
			line(p.light, 1.4, 'M14 -6L29 -13L49 -7M47 -23L57 -18');
			bolts(-5, 23, 28, 33);
			return;
		}
		// An off-center comms boom and ranging mast.
		line(ink, 3.5, 'M48 -18L69 -32L75 -45H100M66 -37H86');
		line(p.light, 1.2, 'M48 -19L68 -33L75 -45H100');
		dot(100, -45, 1.5, p.glass);
		plate(p.edge, 'M21 -13L40 -28H57L73 -13V9L62 20H33L20 12Z', 2.2);
		plate(p.plate, 'M23 -14L40 -27H56L72 -13V6L59 13H34L23 7Z');
		plate(p.shade, 'M24 0L55 3L72 -7V6L59 13H34L24 7Z', 0);
		plate(p.dark, 'M30 -15L43 -23H55L68 -12V-3L56 6H42L34 1L48 -3Z');
		line(p.glass, 3.5, 'M43 -20H54L65 -10V-4L54 3H43');
		line(ink, 1.7, 'M54 -23L51 -16M63 -17L56 -9M62 -7H70M56 -2L60 4M52 -2V6');
		plate(p.stripe, 'M27 -15L39 -21L56 -16L60 -8L53 -2L36 -1L27 -4Z');
		plate(p.plate, 'M28 -13L39 -19L49 -15L52 -7L45 -3H33L28 -6Z', 0);
		line(p.light, 1.3, 'M29 -13L39 -18L48 -15M32 -19L43 -26H55');
		vent(35, -14, 4);
		line(ink, 1.2, 'M34 12L38 7H58M57 14L61 19');
		bolts(9, 42, 54);
	};

	ctx.lineJoin = 'round';
	ctx.lineCap = 'round';
	pair(broadside);
	stern();
	bow();
	prow();
	deck();
};

// Bake the painted layers once per class. Thrusters, cannon barrels, running
// lights and charge flares remain separate so they can move independently.
const paintings = new Map<number, HTMLCanvasElement>();
const painting = function(hull: number, enemy: boolean) {
	const key = hull * 2 + Number(enemy);
	const cached = paintings.get(key);
	if (cached) return cached;
	const layer = document.createElement('canvas');
	layer.width = 936;
	layer.height = 420;
	const brush = layer.getContext('2d');
	if (!brush) return;
	brush.translate(layer.width / 2, layer.height / 2);
	brush.scale(3, 3);
	paintShip(brush, hull, enemy);
	paintings.set(key, layer);
	return layer;
};

const glow = function(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, r: number) {
	const bloom = ctx.createRadialGradient(x, y, 0, x, y, r);
	bloom.addColorStop(0, '#ffffff');
	bloom.addColorStop(.2, color);
	bloom.addColorStop(1, color + '00');
	ctx.fillStyle = bloom;
	ctx.fillRect(x - r, y - r, r * 2, r * 2);
};

const exhaust = function(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, thrust: number, enemy: boolean) {
	const p = enemy ? raider : frontier;
	const flicker = Math.sin(time * 18 + y) + .5 * Math.sin(time * 39 + y);
	const length = 16 + thrust * 50 + (2 + thrust * 3) * flicker;
	ctx.save();
	ctx.translate(x, y);
	ctx.globalCompositeOperation = 'lighter';
	ctx.scale(length, 8 + thrust * 2);
	for (const color of [p.flame + '99', p.glass, '#ffffeb']) {
		ctx.beginPath();
		ctx.moveTo(0, -1);
		ctx.lineTo(-.35, -.73);
		ctx.lineTo(-.55, -.35);
		ctx.lineTo(-1, 0);
		ctx.lineTo(-.38, .48);
		ctx.lineTo(-.5, .65);
		ctx.lineTo(0, 1);
		ctx.fillStyle = color;
		ctx.fill();
		ctx.scale(.72, .78);
	}
	ctx.restore();
	glow(ctx, p.glass, x, y, 10 + thrust * 7 + flicker);
};

export const drawShip = function(
	ctx: CanvasRenderingContext2D, hull: number, enemy: boolean, time: number,
	thrust: number, charge: number, recoil: number, side: number,
): void {
	ctx.save();
	const p = enemy ? raider : frontier;
	const layer = painting(hull, enemy);
	if (layer) {
		ctx.imageSmoothingQuality = 'medium';
		ctx.drawImage(layer, -156, -70, 312, 140);
	} else paintShip(ctx, hull, enemy);

	if (hull >= 2) exhaust(ctx, -140, 0, time, thrust, enemy);
	for (const bank of sides) {
		ctx.save();
		ctx.scale(1, bank);
		exhaust(ctx, -148, hull === 0 ? 30 : 33, time + bank, thrust, enemy);
		const loaded = bank === side ? charge : 0;
		const tip = muzzleY(1, bank === side ? recoil : 0);
		for (const x of barrelXs) {
			for (const barrel of sides) {
				const left = x + barrel * 4;
				ctx.fillStyle = ink;
				ctx.fillRect(left - 3, 44, 6, tip - 44);
				ctx.fillStyle = p.metal;
				ctx.fillRect(left - 1.5, 46, 3, tip - 48);
				ctx.fillStyle = p.plate;
				ctx.fillRect(left - 1.7, 46, 1.4, tip - 49);
				ctx.fillStyle = ink;
				ctx.fillRect(left - 3.5, tip - 6, 7, 6);
				ctx.fillStyle = loaded > 0 ? p.glass : p.metal;
				ctx.fillRect(left - 2.2, tip - 5, 4.4, 2.8);
			}
			if (loaded > 0) {
				glow(ctx, p.glass, x, 36, 3 + 7 * loaded);
				glow(ctx, p.flame, x, tip, 3 + loaded * (13 + Math.sin(time * 26 + x)));
			}
		}
		ctx.restore();
	}
	if (side === 0 && (charge > 0 || recoil > 0)) {
		// Parallel accelerator rails light from breech to muzzle, then slide back.
		const nose = 150 - recoil * 8;
		for (const rail of sides) {
			const y = rail * 4;
			ctx.fillStyle = ink;
			ctx.fillRect(nose - 40, y - 3, 40, 6);
			ctx.fillStyle = p.metal;
			ctx.fillRect(nose - 39, y - 2, 38, 4);
			ctx.fillStyle = p.glass;
			ctx.fillRect(nose - 39, y - 1, charge * 38, 2);
		}
		glow(ctx, p.flame, nose - 37 * (1 - charge), 0, 6 + 12 * charge);
	}
	const pulse = Math.max(0, Math.cos(time * 3)) ** 12;
	if (pulse > .01 && !enemy) glow(ctx, p.glass, 100, -45, pulse * 8);
	ctx.restore();
};
