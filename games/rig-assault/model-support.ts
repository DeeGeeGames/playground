import { Group } from 'three';
import { dark, glass, iron, orange, rubber, sides, steel, type Paint, type Piece } from './model-foundry';
import { ground } from './terrain';
import type { Unit } from './types';

export const makeArmor = function (fixed: boolean, part: Piece, p: Paint) {
	const root = new Group(), chassis = new Group(), turret = new Group();
	const hull = part('body', function (b) {
		b.dustLine(0, 1.95);
		if (fixed) {
			b.tube(iron, [0, .42, 0], 3.21, 1.08, 'y', 2.72);
			b.tube(p.trim, [0, 1.56, 0], 2.53, 1.53, 'y', 1.75);
			b.tube(dark, [0, 2.35, 0], 1.34, 1.09);
			b.tube(steel, [0, 2.87, 0], 1.56, .48);
			for (const s of sides) for (const t of sides) {
				b.box(p.paint, [s * 1.88, 1.24, t * 1.26], [.79, 1.68, .86], 'armor', [0, 0, .52 * s]);
				b.box(orange, [s * 2.35, .68, t * 1.26], [.66, .18, .9], 'hazard');
			}
			return;
		}
		b.hull(iron, [0, 0, 0], [[.24, 3.61, 6.48], [1.04, 4.17, 7.9], [1.72, 4.08, 6.85, .28]]);
		b.hull(p.paint, [0, 0, 0], [[1.09, 4.52, 8.29], [1.83, 4.21, 6.77, .36]]);
		b.box(steel, [0, 1.84, 2.94], [2.67, .04, 1.44], 'grate');
		b.box(p.trim, [0, 1.46, -3.612], [2.56, .13, 1.31], 'armor', [-.59]);
		b.box(p.band, [0, 1.11, 4.1], [1.14, .52, .14], '04');
		b.box(iron, [0, .7, -3.59], [2.43, .49, .18], 'grate', [.69]);
		b.tube(dark, [0, 1.84, 0], 1.86, .29);
		for (const s of sides) {
			b.box(rubber, [s * 1.94, .68, 0], [1.12, 1.28, 7.59], 'tread');
			b.box(iron, [s * 1.95, .59, -3.79], [1.18, .96, .19], 'tread');
			b.box(iron, [s * 1.95, .59, 3.79], [1.18, .96, .19], 'tread');
			b.box(p.trim, [s * 1.95, 1.48, 3.73], [1.36, .55, .24], 'plate');
			b.box(p.trim, [s * 1.95, 1.48, -3.73], [1.36, .55, .24], 'plate');
			for (let i = -3; i <= 3; i++) {
				b.tube(iron, [s * 2.45, .58, i * 1.02], .495, .28, 'x');
				b.tube(p.trim, [s * 2.59, .58, i * 1.02], .39, .07, 'x');
				b.tube(steel, [s * 2.64, .58, i * 1.02], .16, .06, 'x');
			}
			for (let i = -2; i <= 2; i++) b.box(i === 1 ? p.band : p.paint, [s * 2.33, 1.22, i * 1.49], [.76, .92, 1.43], 'armor');
			b.box(p.light, [s * 1.93, 1.4, -3.86], [.55, .18, .095], 'signal');
			b.box(orange, [s * 1.95, 1.35, 3.86], [.68, .19, .095], 'signal');
		}
	});
	chassis.add(hull);
	const cap = part('cap', function (b) {
		if (fixed) {
			b.hull(p.trim, [0, 0, 0], [[-1.46, 2.61, 2.42], [-.84, 3.85, 2.97], [.92, 2.32, 2.76]]);
			b.box(p.paint, [0, .85, 0], [1.67, .86, 2.17], 'armor');
			b.box(iron, [0, 1.32, 0], [1.18, .48, 1.17], 'plate');
			b.box(p.light, [0, 1.25, -.64], [.91, .19, .11], 'signal');
			b.box(steel, [0, .28, 1.48], [1.04, .91, .12], 'fan');
			return;
		}
		b.hull(p.paint, [0, 0, 0], [[-.68, 3.36, 3.86], [-.16, 4.31, 4.24], [.56, 3.04, 3.49, .26]]);
		b.box(p.trim, [0, 0, 1.97], [3.08, .81, .68], 'grate');
		for (const s of sides) {
			b.box(p.trim, [1.65 * s, .07, -1.08], [.6, .73, 1.84], 'armor', [0, -.42 * s, .4 * s]);
			b.box(p.band, [1.29 * s, .56, .22], [.31, .06, 2.1]);
		}
		b.tube(iron, [.62, .63, .54], .61, .17);
		b.tube(p.trim, [.62, .75, .54], .49, .16);
		b.box(dark, [.79, .76, -.66], [.64, .37, .56], 'plate');
		b.box(p.light, [.79, .77, -.96], [.49, .16, .06], 'signal');
		b.box(p.trim, [-.85, .68, .06], [.51, .42, .74], 'armor');
		b.tube(iron, [-.85, .7, -1.07], .083, 1.89, 'z');
		b.tube(dark, [-1, 1.23, 1.46], .037, 2.58, 'y', .014);
	});
	const cannon = part('gun', function (b) {
		if (fixed) {
			b.box(p.paint, [1.25, 0, -.27], [1.49, 1.41, 3.49], 'armor');
			b.tube(dark, [1.25, 0, -3.26], .36, 3.06, 'z');
			b.tube(steel, [1.25, 0, -3.06], .42, .49, 'z');
			b.tube(rubber, [1.25, 0, -4.79], .27, .06, 'z');
			b.box(p.paint, [-1.5, 0, -.12], [1.57, 1.76, 3.31], 'stripe');
			for (const s of sides) for (const t of sides) {
				b.tube(steel, [-1.5 + s * .36, t * .39, -1.79], .32, .22, 'z');
				b.tube(rubber, [-1.5 + s * .36, t * .39, -1.907], .26, .051, 'z');
				b.tube(orange, [-1.5 + s * .36, t * .39, -1.951], .05, .089, 'z', .106);
			}
			return;
		}
		b.hull(iron, [0, 0, -1.91], [[-.51, 1.27, 1.29], [.44, .96, 1.19]]);
		b.tube(p.trim, [0, 0, -4.79], .199, 5.57, 'z');
		b.tube(iron, [0, 0, -3.51], .304, 1.69, 'z');
		b.tube(steel, [0, 0, -4.38], .34, .16, 'z');
		b.tube(p.band, [0, 0, -6.33], .218, .34, 'z');
		b.tube(iron, [0, 0, -7.2], .288, .79, 'z');
		b.tube(rubber, [0, 0, -7.59], .21, .07, 'z');
	});
	turret.add(cap, cannon);
	turret.position.y = fixed ? 4.4 : 2.6;
	root.add(chassis, turret);
	const tracks = fixed ? [] : sides.map(function (s) {
		const track = part('track', function (b) {
			b.dustLine(0, 1.2);
			for (let i = -10; i <= 10; i++) b.box(iron, [0, .06, i * .351], [1.21, .125, .23]);
		});
		chassis.add(track);
		track.position.x = s * 1.94;
		return { s, track };
	});
	const pose = function (u: Unit, _time: number, dt: number) {
		turret.rotation.y = u.hull - u.yaw;
		cannon.rotation.x = u.pitch;
		cannon.position.z = u.recoil[0] * (fixed ? .21 : .5);
		if (fixed) return;
		const cos = Math.cos(u.hull), sin = Math.sin(u.hull);
		// The tracks take the slope while the stabilized gun stays on the sight line.
		chassis.rotation.x = (ground(u.x + sin * 3, u.z - cos * 3) - ground(u.x - sin * 3, u.z + cos * 3)) / 6;
		chassis.rotation.z = (ground(u.x + cos * 2, u.z + sin * 2) - ground(u.x - cos * 2, u.z - sin * 2)) / 4;
		for (const { track, s } of tracks) track.position.z = (track.position.z + dt * (u.speed - s * 1.94 * u.turnRate)) % .351;
	};
	return { root, pose };
};

export const makeHeli = function (part: Piece, p: Paint) {
	const root = new Group();
	const fuselage = part('craft', function (b) {
		b.hull(p.trim, [0, 0, -.6], [[.54, 1.29, 5.69], [1.31, 2.31, 7.63], [2.41, 2.03, 6.21, .27], [3.41, 1.57, 3.66, .66]]);
		b.hull(glass, [0, 0, -2.51], [[1.64, 2.05, 3.36], [2.52, 1.94, 2.75, .46], [3.29, 1.37, 1.42, .99]], 'glass');
		b.box(p.paint, [0, 2.48, -3.31], [.11, 2.62, .17], 'metal', [.88]);
		b.box(iron, [0, 2.52, -3.4], [1.43, .085, .14], 'metal', [.89]);
		b.hull(p.paint, [0, 0, -2.64], [[.97, 1.41, 2.8], [1.59, 1.97, 3.34], [1.77, 1.94, 3.12]]);
		b.box(p.trim, [0, 3.21, -1.39], [1.51, .26, 1.52], 'plate', [.13]);
		b.hull(p.trim, [0, 2.47, 5.01], [[-.52, .93, 7.52], [.59, .74, 7.86]], 'armor', [-.116]);
		b.hull(p.paint, [0, 2.9, 8.44], [[-.82, .51, 1.02], [2, .33, .87, 1.06]]);
		b.box(p.band, [0, 3.99, 9.05], [.46, .28, 1.15]);
		b.box(p.trim, [0, 2.9, 7.15], [3.32, .19, 1.36], 'plate');
		b.tube(iron, [0, 3.87, 0], .25, 1.13);
		b.tube(dark, [0, 3.53, 0], .61, .26);
		b.tube(steel, [0, 3.96, 0], .34, .21);
		for (const s of sides) {
			b.box(glass, [s * .98, 2.14, -2.14], [.19, .94, 1.78], 'glass', [.04, 0, s * .12]);
			b.box(iron, [s * 1.057, 2.14, -2.22], [.08, .99, .109], 'metal', [.39, 0, s * .12]);
			b.box(iron, [s * 1.04, 1.65, -.78], [.22, .68, 1.34], 'grate');
			b.box(p.band, [s * .452, 2.67, 4.77], [.082, .68, 1.19], '72');
			b.box(iron, [s * 1.15, 1.38, .51], [.38, .85, .66], 'armor');
			b.tube(p.paint, [s * .97, 2.87, .89], .64, 3.41, 'z');
			b.tube(dark, [s * .97, 2.87, .89], .49, 3.56, 'z');
			b.tube(steel, [s * .97, 2.87, 2.63], .61, .32, 'z');
			b.tube(rubber, [s * .97, 2.87, 2.79], .52, .08, 'z');
			b.box(p.paint, [s * 2.29, 2, .21], [3.32, .26, 1.67], 'plate', [0, -.14 * s, -.13 * s]);
			b.tube(iron, [s * 2.91, 1.64, -.07], .37, 2.8, 'z');
			b.tube(orange, [s * 2.91, 1.64, -1.42], .36, .14, 'z');
			b.tube(iron, [s * 2.91, 1.64, -1.71], .09, .45, 'z', .32);
			b.box(p.band, [s * 3.46, 1.89, .34], [.31, .17, 1.54], 'metal', [0, -.14 * s]);
			b.box(p.light, [s * 3.95, 1.81, .37], [.16, .18, .39], 'signal');
			b.box(iron, [s * .93, .7, .65], [.18, 1.18, .24], 'metal', [0, 0, .45 * s]);
			b.tube(rubber, [s * 1.21, .33, .65], .32, .28, 'x');
		}
		b.tube(iron, [0, .69, -2.36], .113, .8);
		b.tube(rubber, [0, .29, -2.36], .289, .21, 'x');
	});
	const main = part('main', function (b) {
		b.tube(iron, [0, 0, 0], .59, .29);
		for (const s of sides) {
			b.box(dark, [s * 4.08, 0, 0], [7.72, .079, .42], 'metal', [.13]);
			b.box(dark, [0, 0, s * 4.08], [.42, .079, 7.72], 'metal', [0, 0, .13]);
			b.box(orange, [s * 7.88, 0, 0], [.16, .11, .41]);
			b.box(orange, [0, 0, s * 7.88], [.41, .11, .16]);
		}
	});
	main.position.y = 4.35;
	const tail = part('tail', function (b) {
		b.box(iron, [0, 0, 0], [.07, 2.86, .22]);
		b.box(iron, [0, 0, 0], [.07, .22, 2.86]);
		b.tube(steel, [0, 0, 0], .19, .52, 'x');
	});
	tail.position.set(.36, 3.73, 8.8);
	const chin = part('chin', function (b) {
		b.tube(iron, [0, 0, 0], .41, .75);
		b.tube(dark, [0, 0, -1.07], .18, 2.08, 'z');
		b.tube(steel, [0, 0, -1.64], .22, .159, 'z');
	});
	chin.position.set(0, .89, -2.99);
	root.add(fuselage, main, tail, chin);
	const pose = function (u: Unit, time: number) {
		const side = u.vx * Math.cos(u.hull) + u.vz * Math.sin(u.hull);
		const forward = u.vx * Math.sin(u.hull) - u.vz * Math.cos(u.hull);
		root.rotation.z = -.32 * u.turnRate - .006 * side;
		root.rotation.x = -.004 * forward;
		main.rotation.y = time * 26;
		tail.rotation.x = time * 51;
		chin.rotation.set(u.pitch, u.hull - u.yaw, 0, 'YXZ');
	};
	return { root, pose };
};

export const makeSoldier = function (part: Piece, p: Paint) {
	const root = new Group();
	const body = part('body', function (b) {
		b.hull(p.trim, [0, 0, 0], [[-.52, .31, .29], [-.06, .49, .36], [.12, .33, .31]]);
		b.box(p.paint, [0, -.095, -.159], [.36, .38, .112], 'plate');
		b.box(iron, [0, -.126, .223], [.4, .58, .24], 'armor');
		b.box(p.trim, [0, -.4, 0], [.45, .13, .38], 'stripe');
		b.box(p.band, [0, -.096, .346], [.22, .079, .023], 'roundel');
		b.tube(dark, [0, .177, -.04], .157, .24);
		b.hull(p.paint, [0, .26, -.04], [[-.042, .34, .35], [.108, .316, .341], [.164, .21, .22]]);
		b.box(glass, [0, .236, -.204], [.278, .087, .078], 'glass');
		b.box(iron, [0, .145, -.16], [.186, .112, .123], 'grate');
		b.box(p.trim, [0, .328, -.189], [.314, .071, .18], 'plate');
		b.box(iron, [.219, -.076, -.41], [.13, .153, .68], 'plate');
		b.tube(rubber, [.219, -.067, -.925], .041, .46, 'z');
		b.box(dark, [.219, -.207, -.366], [.085, .226, .164], 'grate', [-.15]);
		b.tube(dark, [.219, .051, -.35], .053, .196, 'z');
		b.tube(p.trim, [-.26, .038, -.027], .098, 1.55, 'z');
		b.tube(orange, [-.26, .038, .653], .107, .08, 'z');
		for (const s of sides) {
			b.hull(p.paint, [.26 * s, -.05, -.01], [[-.15, .17, .21], [.09, .21, .21], [.156, .14, .16]]);
			b.box(dark, [s * .292, -.24, -.061], [.156, .31, .154], 'armor', [.3]);
			b.box(p.trim, [s * .24, -.235, -.25], [.14, .14, .39], 'metal', [.5, s * .34]);
			b.box(rubber, [s * .224, -.151, -.434], [.122, .128, .125]);
		}
	});
	root.add(body);
	const legs = sides.map(function (s) {
		const thigh = part('thigh' + s, function (b) {
			b.wearOffset = s * .119;
			b.hull(iron, [0, 0, 0], [[-.49, .169, .186], [-.06, .219, .26], [.031, .162, .21]]);
			b.box(p.trim, [0, -.46, -.069], [.17, .165, .133], 'plate');
		});
		const shin = part('shin' + s, function (b) {
			b.wearOffset = s * .119;
			b.dustLine(-.56, -.01);
			b.hull(p.trim, [0, 0, 0], [[-.482, .124, .14], [-.15, .175, .205], [.02, .16, .17]]);
			b.box(rubber, [0, -.448, -.058], [.165, .156, .312]);
		});
		shin.position.y = -.463;
		thigh.add(shin);
		root.add(thigh);
		return { thigh, shin, s };
	});
	let stride = 0;
	const pose = function (u: Unit, _time: number, dt: number) {
		const speed = Math.hypot(u.vx, u.vz);
		const run = Math.min(1, speed / 4);
		stride += dt * (speed + 2 * run) * 1.95;
		const rise = .066 * run * Math.cos(2 * stride);
		body.position.y = 1.51 + rise - .04 * u.recoil[0];
		body.rotation.set(u.pitch * .68 - run * .115, u.hull - u.yaw, 0, 'YXZ');
		for (const { thigh, shin, s } of legs) {
			thigh.position.set(s * .119, .949 + rise, 0);
			thigh.rotation.x = .16 + run * (.24 + .71 * s * Math.sin(stride));
			shin.rotation.x = -.33 - run * (.41 + .64 * s * Math.cos(stride));
		}
	};
	return { root, pose };
};
