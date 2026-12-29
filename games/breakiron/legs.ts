import type { Group, MeshPhongMaterial } from 'three';
import { Plating, brass, carbon, edge, iron, joint, sides, steel } from './plating';

const ankleHeight = .46;

// The two forward spades straddle a central pivot. A shorter rear spur
// gives the walker a third contact point when it braces to fire.
const stabilizers = function (reverse: boolean, paint: number, trim: number) {
	const foot = new Plating();
	foot.drum(0, 0, 0, .225, .84, iron, 'x');
	foot.shell('y', steel, [
		[-.32, 0, .02, .59, .57], [-.16, 0, -.03, .84, .77], [.1, 0, 0, .64, .27],
	]);
	for (const toe of sides) {
		const tip = (reverse ? .44 : .39) * toe;
		foot.drum(.427 * toe, 0, 0, .145, .07, edge, 'x');
		foot.drum(.466 * toe, 0, 0, .085, .065, carbon, 'x');
		foot.shell('z', iron, [
			[-1.13, tip, -.404, .19, .112, .22], [-.84, tip, -.352, .39, .216, .26],
			[-.45, toe * .29, -.299, .42, .322], [-.1, toe * .21, -.22, .24, .21],
		]);
		foot.shell('z', paint, [
			[-.94, tip, -.302, .24, .087], [-.63, toe * .356, -.201, .41, .235],
			[-.21, toe * .26, -.071, .31, .251], [.07, toe * .25, -.108, .24, .184],
		]);
		foot.drum(.291 * toe, -.155, -.46, .074, .18, trim);
	}
	foot.shell('z', iron, [
		[.04, 0, -.087, .45, .27], [.41, 0, -.21, .39, .32],
		[.65, 0, -.35, .55, .22, .22], [.87, 0, -.4, .36, .12, .2],
	]);
	foot.drum(0, -.23, .46, .113, .53, steel, 'x');
	return foot;
};

export const buildLeg = function (hips: Group, material: MeshPhongMaterial, side: number, reverse: boolean, width: number, paint: number, trim: number) {
	const facing = reverse ? -1 : 1;
	const femur = reverse ? 1.44 : 1.54;
	const tibia = reverse ? 1.76 : 1.46;
	const thigh = joint(hips, side * width * (reverse ? .91 : .81), 0, 0);
	const shin = joint(thigh, 0, -femur, 0);
	const foot = joint(shin, 0, -tibia, 0);
	const upper = new Plating();
	upper.drum(0, 0, 0, .39, .99, iron, 'x');
	upper.drum(.5 * side, 0, 0, .27, .12, steel, 'x');
	upper.drum(.57 * side, 0, 0, .18, .09, carbon, 'x');
	upper.shell('y', iron, [
		[-femur, 0, 0, .57, .32], [-.88, 0, 0, .42, .44],
		[-.46, 0, 0, .66, .69], [-.12, 0, 0, .67, .6],
	]);
	// The forward knee carries the broad plate low. The rear hock
	// shifts the same mass up against the hip, exposing its drive rods.
	const cowl = reverse ? -.94 : -1.27;
	upper.shell('y', paint, [
		[cowl, side * .06, -.26, .48, .28, .65],
		[cowl + .3, side * .11, -.24, .85, .64, .57],
		[-.39, side * .07, -.09, 1.01, .97, .45],
		[-.08, 0, -.04, .69, .75, .61],
	]);
	upper.shell('y', trim, [
		[cowl + .13, side * .055, -.37, .47, .22],
		[cowl + .31, side * .082, -.45, .656, .23],
	]);
	upper.hose([[side * .36, -.13, .15], [side * .49, -.42, .36],
		[side * .5, -.64, .38], [side * .32, -femur + .22, .07]], .064, carbon);
	for (const rail of sides) {
		upper.drum(rail * .32, -.88, .029, .091, 1, edge, 'y');
		upper.drum(rail * .32, -.67, .029, .14, .66, iron, 'y');
		upper.drum(rail * .32, -.99, .029, .147, .095, steel, 'y');
	}
	upper.fit(thigh, material).scale.set(width, 1, width);

	const lower = new Plating();
	lower.drum(0, 0, 0, .36, .89, carbon, 'x');
	lower.drum(side * .442, 0, 0, .304, .14, paint, 'x');
	lower.drum(side * .519, 0, 0, .21, .096, steel, 'x');
	lower.drum(side * .583, 0, 0, .137, .093, iron, 'x');
	lower.drum(side * .637, 0, 0, .061, .04, brass, 'x');
	lower.shell('y', paint, [
		[reverse ? -.69 : -.94, 0, -.29 * facing, .31, .27, .6],
		[-.33, side * .05, -.405 * facing, .76, .51, .44],
		[.01, side * .046, -.34 * facing, .83, .62, .4],
		[.28, 0, -.18 * facing, .58, .37, .57],
	]);
	lower.shell('y', trim, [
		[-.326, side * .05, -.64 * facing, .44, .09],
		[-.205, side * .05, -.651 * facing, .52, .087],
	]);
	lower.shell('y', iron, [
		[-tibia, 0, 0, .44, .26], [-tibia + .29, 0, -.14 * facing, .37, .44],
		[-.62, 0, -.25 * facing, .29, .29], [-.18, 0, -.07 * facing, .46, .46],
	]);
	for (const rail of sides) {
		lower.drum(rail * .234, -.5 * tibia, .056 * facing, .083, tibia, edge, 'y');
		lower.drum(rail * .234, -.45, .056 * facing, .118, .74, iron, 'y');
		lower.drum(rail * .234, -.81, .056 * facing, .129, .115, steel, 'y');
	}
	lower.shell('y', paint, [
		[-tibia, 0, .03, .56, .39], [-tibia + .15, 0, -.04, .83, .66],
		[-tibia + .36, .02 * side, -.08 * facing, .76, .69],
		[-tibia + (reverse ? .66 : .49), 0, -.29 * facing, .35, .22],
	]);
	lower.drum(side * .366, -.83, 0, .126, .39, steel, 'x');
	lower.fit(shin, material).scale.set(width, 1, width);
	stabilizers(reverse, paint, trim).fit(foot, material).scale.set(width, 1, width);
	foot.rotation.y = -side * .116;

	// Telescoping actuator across the inside of the knee. Its top pin
	// moves with the thigh and the sliding end follows the lower link.
	const pin = .83;
	const ram = joint(thigh, side * .443 * width, -femur + pin, 0);
	const shaft = new Plating(), cylinder = new Plating();
	shaft.drum(0, -.5, 0, .07, 1, edge, 'y');
	const rod = shaft.fit(ram, material);
	cylinder.drum(0, -.353, 0, .108, .72, carbon, 'y');
	cylinder.drum(0, -.693, 0, .12, .095, steel, 'y');
	cylinder.drum(0, 0, 0, .122, .31, steel, 'x');
	cylinder.fit(ram, material);
	return function (stride: number, speed: number, airborne: boolean) {
		const swing = side * Math.sin(stride);
		const lift = airborne ? .49 + side * .22 : Math.max(0, swing) * speed * .54;
		const reach = airborne ? .26 + side * .46 : side * Math.cos(stride) * speed * .87;
		const drop = hips.position.y - ankleHeight - lift;
		const length = Math.hypot(drop, reach);
		const elbow = Math.acos(Math.min(1, (length * length - femur * femur - tibia * tibia) / (2 * femur * tibia)));
		const bend = Math.atan2(tibia * Math.sin(elbow), femur + tibia * Math.cos(elbow));
		thigh.rotation.x = Math.atan2(-reach, drop) + facing * bend;
		shin.rotation.x = -facing * elbow;
		foot.rotation.x = -thigh.rotation.x - shin.rotation.x - lift * .36;
		ram.rotation.x = shin.rotation.x * .5;
		rod.scale.y = 2 * pin * Math.cos(elbow * .5);
	};
};
