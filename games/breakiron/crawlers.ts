import type { Group, MeshBasicMaterial, MeshPhongMaterial } from 'three';
import { clamp } from './spatial';
import type { FootPose, Gait } from './gait';
import { hardpoint, type Mounts, weapon } from './mounts';
import { Plating, black, brass, carbon, edge, iron, joint, sides, steel } from './plating';

const buildStrut = function (hips: Group, metal: MeshPhongMaterial, side: number, row: number, paint: number, heavy: boolean, trim: number) {
	const pivot = joint(hips, side, 0, row * 1.15);
	const thigh = joint(pivot, 0, 0, 0);
	const shin = joint(thigh, 0, -1.4, 0);
	const foot = joint(shin, 0, -2.3, 0);
	const upper = new Plating(), lower = new Plating(), claw = new Plating();
	const width = heavy ? 1 : .78;
	upper.drum(0, 0, 0, .34, .82, carbon);
	upper.drum(0, -.71, 0, .255, 1.4, iron, 'y');
	upper.shell('y', paint, [
		[-1.31, .07, 0, .33, .59], [-1.07, .1, 0, .54, .8],
		[-.57, .17, 0, .56, .85], [-.2, .08, 0, .38, .56],
	]);
	upper.shell('y', trim, [[-.74, .15, 0, .56, .85], [-.62, .17, 0, .58, .87]]);
	upper.hose([[.25, -.14, 0], [.61, -.49, 0], [.6, -.98, 0], [.17, -1.32, 0]], .074, carbon);
	upper.fit(thigh, metal).scale.set(width, 1, width);
	lower.drum(0, 0, 0, .36, .94, carbon);
	lower.drum(0, 0, 0, .23, 1.03, steel);
	lower.drum(0, 0, 0, .15, 1.12, carbon);
	for (const side of sides) lower.drum(.17, -1.47, side * .24, .058, 1.24, steel, 'y');
	lower.drum(0, -1.12, 0, .185, 2.28, iron, 'y');
	lower.drum(-.27, -1.44, 0, .085, 1.27, edge, 'y');
	lower.shell('y', paint, [
		[-1.58, .21, 0, .19, .31], [-1.11, .13, 0, .44, .62],
		[-.35, .15, 0, .58, .82], [.08, .2, 0, .48, .67], [.29, .14, 0, .26, .32],
	]);
	lower.hose([[-.27, -.16, 0], [-.44, -.43, 0], [-.33, -.86, 0], [-.27, -1, 0]], .065, carbon);
	lower.drum(-.27, -.96, 0, .128, .46, iron, 'y');
	lower.drum(0, -1.92, 0, .34, .35, steel, 'y');
	lower.fit(shin, metal).scale.set(width, 1, width);
	claw.drum(0, 0, 0, .31, .64, carbon);
	claw.drum(.03, -.12, 0, .45, .36, iron, 'y', .32);
	claw.shell('y', paint, [[-.29, .24, 0, .92, .64], [-.17, .25, 0, .93, .61], [.08, .1, 0, .51, .4]]);
	claw.fit(foot, metal).scale.set(width, 1, width);

	// The hip swivels to the contact. Counterturn the sole so a grounded
	// claw stays oriented with its footprint as the turret base slews.
	const rest = -Math.atan2(row * .89, side * (row === 0 ? 1.61 : 1.23));
	const a = -shin.position.y, b = -foot.position.y;
	return function (pose: FootPose) {
		const dx = pose.x - hips.position.x - pivot.position.x;
		const dz = pose.z - pivot.position.z;
		const drop = hips.position.y - .31 - pose.lift;
		const reach = Math.hypot(dx, dz);
		const length = clamp(Math.hypot(reach, drop), Math.abs(a - b), a + b);
		pivot.rotation.y = -Math.atan2(dz, dx);
		thigh.rotation.z = Math.atan2(reach, drop) + Math.acos(clamp((a * a + length * length - b * b) / (2 * a * length), -1, 1));
		shin.rotation.z = -Math.acos(clamp((length * length - a * a - b * b) / (2 * a * b), -1, 1));
		foot.rotation.set(0, rest + pose.yaw - pivot.rotation.y, -thigh.rotation.z - shin.rotation.z, 'ZXY');
	};
};

export const buildCrawler = function (id: number, root: Group, metal: MeshPhongMaterial, lit: MeshBasicMaterial, paint: number, lamp: number, trim: number, mounts: Mounts) {
	const siege = id === 35;
	const hips = joint(root, 0, 2.5, 0), hull = joint(hips, 0, 1.46, 0);
	const base = new Plating(), turret = new Plating(), glass = new Plating();
	const legs: ReturnType<typeof buildStrut>[] = [];
	const optic = new Plating();
	// A shallow armored keel carries the slew bearing above the hip drivetrains.
	base.shell('z', carbon, [
		[-2, 0, .08, 1.1, .4], [-1.25, 0, -.02, 2.36, .92],
		[1.18, 0, -.02, 2.38, .95], [1.95, 0, .1, 1.6, .57],
	]);
	base.shell('z', paint, [
		[-2.07, 0, .18, 1.23, .42, .28], [-1.29, 0, .27, 2.56, .88],
		[.39, 0, .33, 2.55, .86], [1.65, 0, .33, 2.27, .64], [1.95, 0, .2, 1.24, .44],
	]);
	base.serial(0, .18, -2.08, id + 1, .27);
	base.drum(0, .7, 0, 1.25, .39, iron, 'y', 1.05);
	base.drum(0, .91, 0, 1.12, .16, steel, 'y');
	base.drum(0, 1, 0, 1.13, .1, carbon, 'y');
	base.drum(0, 1.11, 0, 1.12, .16, iron, 'y', 1.35);
	for (const side of sides) {
		for (const row of siege ? [-1, 0, 1] : [-1, 1]) {
			legs.push(buildStrut(hips, metal, side, row, paint, siege, trim));
			base.drum(1.08 * side, .06, row * 1.15, .41, .41, iron, 'x');
		}
		const x = .76 * side;
		base.shell('z', iron, [[1.07, x, .14, .89, .96], [1.7, x, .17, .95, .83], [2.02, x, .13, .77, .71]]);
		base.drum(x, .13, 2.04, .33, .25, steel, 'z', .28);
		base.drum(x, .13, 2.17, .24, .03, black);
		glass.drum(x, .13, 2.19, .12, .02, lamp);
		base.drum(x, -.22, 1.64, .25, .29, carbon, 'y', .35);
		base.drum(x, -.42, 1.64, .28, .16, steel, 'y', .22);
		base.drum(x, -.502, 1.64, .209, .018, black, 'y');
		mounts.nozzle(hips, x, -.526, 1.64);
		base.hose([[x, .51, 1.45], [x, .74, 1.62], [x, .65, 1.9], [x, .39, 1.95]], .046, carbon);

		const socket = joint(hull, side * (siege ? 1.86 : 1.25), siege ? .67 : .09, siege ? .26 : 0);
		if (siege) {
			// Angle launch cells above the gun line on reinforced outriggers.
			socket.rotation.x = .14;
			const pod = new Plating();
			hardpoint(pod, 'rack', side, paint, trim, mounts, socket, 'hunter');
			pod.fit(socket, metal);
			turret.shell('z', iron, [
				[-1.06, 1.42 * side, .02, .56, .49], [-.38, 1.61 * side, .07, 1.52, .82],
				[.82, 1.59 * side, .15, 1.59, .92], [1.56, 1.41 * side, .17, .84, .62],
			]);
			turret.drum(1.84 * side, .54, .27, .51, .49, steel, 'y', .41);
			turret.hose([[1.4 * side, .09, 1.42], [1.81 * side, .08, 1.62], [2.11 * side, .32, 1.48], [2.08 * side, .81, 1.09]], .1, carbon);
		} else {
			weapon(socket, metal, mounts, side > 0 ? 'pulse' : 'sworn', paint, trim);
			turret.drum(1.05 * side, .26, .17, .39, .87, steel, 'x');
			// Swept receiver vanes and a telescoping radio whip.
			turret.shell('y', paint, [
				[.29, .7 * side, .44, .42, 1.17], [.75, .91 * side, .68, .3, .93],
				[1.19, 1.11 * side, 1.24, .16, .48], [1.35, 1.14 * side, 1.5, .11, .22],
			]);
			turret.drum(.59 * side, .95, 1.04, .11, .7, iron, 'y', .053);
			turret.hose([[.59 * side, 1.19, 1.04], [.69 * side, side > 0 ? 2.11 : 1.69, 1.32]], .023, carbon);
		}
	}
	if (siege) {
		turret.shell('z', iron, [
			[-1.64, 0, .06, 2.02, .76], [-.86, 0, .16, 3.18, 1.48], [.58, 0, .2, 3.38, 1.57], [1.47, 0, .26, 2.37, 1.18],
		]);
		turret.shell('z', paint, [
			[-1.76, 0, .6, 1.71, .35, .31], [-.61, 0, .82, 2.74, .95], [.53, 0, .78, 2.89, 1.19], [1.57, 0, .61, 1.91, .72],
		]);
		turret.drum(0, 1.36, .36, .61, .16, iron, 'y', .55);
		turret.drum(0, 1.47, .36, .48, .09, paint, 'y');
		turret.hose([[-.17, 1.48, .32], [-.17, 1.61, .32], [.17, 1.61, .32], [.17, 1.48, .32]], .035, steel);
		turret.plate(0, .62, -1.76, 1.05, .17, .13, black);
		optic.plate(.28, .62, -1.834, .29, .064, .028, lamp);
		for (const side of sides) {
			const x = .61 * side;
			turret.drum(x, .01, -1.44, .48, .89, steel, 'z', .56);
			const slide = joint(hull, 0, 0, 0), barrel = new Plating();
			const gun = side > 0 ? 'slag' : 'rail';
			mounts.port(gun, slide, x, .01, -3.824);
			mounts.slide(gun, slide, side > 0 ? .19 : .31);
			barrel.drum(x, .01, -2.32, .25, 1.63, iron, 'z', .34);
			barrel.drum(x, .01, -2.15, .332, .09, trim);
			barrel.drum(x, .01, -1.96, .35, .14, carbon);
			barrel.shell('z', paint, [
				[-3.71, x, .01, .55, .59], [-3.46, x, .01, .73, .79], [-3.11, x, .01, .72, .81], [-2.84, x, .01, .49, .51],
			]);
			barrel.drum(x, .01, -3.73, .29, .12, steel);
			barrel.drum(x, .01, -3.794, .211, .03, black);
			for (const z of [-3.43, -3.24]) barrel.drum(x, .01, z, .089, .754, carbon, 'x');
			barrel.hose([[x, .34, -1.14], [x, .57, -1.56], [x, .47, -2.49], [x, .23, -2.93]], .069, carbon);
			if (gun === 'rail') {
				for (const z of [-2.34, -2.53, -2.72]) barrel.drum(x, .01, z, .344, .072, brass);
			}
			barrel.fit(slide, metal);
		}
	} else {
		base.drum(0, -.419, 1.14, .393, .326, iron, 'y');
		base.drum(0, -.576, 1.14, .34, .06, carbon, 'y');
		mounts.port('mine', hips, 0, -.624, 1.14);
		turret.shell('z', paint, [
			[-1.92, 0, .09, .99, .73], [-1.23, 0, .22, 1.59, 1.18], [-.16, 0, .22, 2.24, 1.72], [1.18, 0, .13, 1.62, 1.23],
		]);
		turret.shell('z', iron, [[-2.04, 0, .1, .94, .56], [-1.83, 0, .12, 1.21, .75], [-1.38, 0, .25, 1.48, .78]]);
		turret.drum(-.14, .13, -2.07, .24, .21, steel);
		turret.drum(-.14, .13, -2.18, .2, .05, black);
		optic.drum(-.14, .13, -2.21, .107, .024, lamp);
		for (const y of [.03, .22]) turret.drum(.24, y, -2.06, .074, .11, brass);
		turret.shell('z', carbon, [[-1.52, 0, .67, .61, .21], [-.58, 0, .91, 1.11, .45], [.24, 0, .94, .93, .34]]);
		turret.plate(0, 1.13, -.15, .16, .09, .66, trim, -.05);
	}
	// Shrouded heat exchanger, louvres, access rails and paired exhausts.
	turret.shell('z', paint, [[.46, 0, .29, 1.94, 1.51], [1.24, 0, .27, 1.99, 1.42], [1.95, 0, .13, 1.43, 1.07]]);
	turret.plate(0, .14, 1.964, 1.09, .76, .083, black);
	for (let i = 0; i < 5; i++) turret.plate(0, -.13 + i * .134, 2.016, .97, .066, .14, steel, -.38);
	for (const side of sides) {
		const x = 1.01 * side;
		turret.hose([[x * .78, .58, 1.19], [x, .7, 1.59], [x, .99, 1.79], [x, 1.13, 1.79]], .123, iron);
		turret.drum(x, 1.14, 1.79, .156, .19, steel, 'y');
		turret.drum(x, 1.245, 1.79, .116, .03, black, 'y');
		turret.hose([[x * .65, .86, .84], [x * .65, 1.13, .84], [x * .65, 1.13, 1.19], [x * .65, .88, 1.36]], .036, steel);
	}
	base.serial(0, .19, 1.957, id + 1, .28);
	base.fit(hips, metal);
	turret.fit(hull, metal);
	// Attach the running lights to the base and the sight to the pivoting turret.
	glass.fit(hips, lit);
	optic.fit(hull, lit);
	return function (gait: Gait, recoil: number, twist: number, pitch: number, hit: number) {
		hips.position.set(gait.sway, 2.5 + gait.heave - .11 * recoil, 0);
		for (const [index, leg] of legs.entries()) {
			const foot = gait.feet[index];
			if (foot) leg(foot);
		}
		hull.rotation.set(pitch + .06 * recoil + .042 * hit, twist, gait.roll, 'YXZ');
		hull.position.z = recoil * .27;
	};
};
