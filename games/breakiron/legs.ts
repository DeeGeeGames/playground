import { Euler, MathUtils, Quaternion, Vector3, type Group, type MeshPhongMaterial } from 'three';
import { bootYaw, type FootPose } from './gait';
import { Plating, brass, carbon, edge, iron, joint, sides, steel } from './plating';

const ankleHeight = .46;
const toeEdge = -1.13, heelEdge = .87;
const hingeZ = -.45, hingeY = -.255;
const lateral = new Vector3(1, 0, 0), up = new Vector3(0, 1, 0);

// The two forward spades straddle a central pivot. A shorter rear spur
// gives the walker a third contact point when it braces to fire.
const stabilizers = function (reverse: boolean, paint: number, trim: number) {
	const foot = new Plating(), spades = new Plating();
	foot.drum(0, 0, 0, .225, .84, iron, 'x');
	foot.shell('y', steel, [
		[-.32, 0, .02, .59, .57], [-.16, 0, -.03, .84, .77], [.1, 0, 0, .64, .27],
	]);
	for (const toe of sides) {
		const tip = (reverse ? .44 : .39) * toe;
		foot.drum(.427 * toe, 0, 0, .145, .07, edge, 'x');
		foot.drum(.466 * toe, 0, 0, .085, .065, carbon, 'x');
		spades.shell('z', iron, [
			[toeEdge, tip, -.404, .19, .112, .22], [-.84, tip, -.352, .39, .216, .26],
			[hingeZ, toe * .29, -.299, .42, .322],
		]);
		foot.shell('z', iron, [
			[hingeZ, toe * .29, -.299, .42, .322], [-.1, toe * .21, -.22, .24, .21],
		]);
		spades.shell('z', paint, [
			[-.94, tip, -.302, .24, .087], [-.63, toe * .356, -.201, .41, .235],
			[hingeZ, toe * .315, -.145, .367, .242],
		]);
		foot.shell('z', paint, [
			[hingeZ, toe * .315, -.145, .367, .242],
			[-.21, toe * .26, -.071, .31, .251], [.07, toe * .25, -.108, .24, .184],
		]);
		foot.drum(.29 * toe, hingeY, hingeZ, .123, .446, steel, 'x');
		foot.drum(.516 * toe, hingeY, hingeZ, .073, .038, trim, 'x');
	}
	foot.shell('z', iron, [
		[.04, 0, -.087, .45, .27], [.41, 0, -.21, .39, .32],
		[.65, 0, -.35, .55, .22, .22], [heelEdge, 0, -.4, .36, .12, .2],
	]);
	foot.drum(0, -.23, .46, .113, .53, steel, 'x');
	return { foot, spades };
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
	const shoe = stabilizers(reverse, paint, trim);
	shoe.foot.fit(foot, material).scale.set(width, 1, width);
	const hinge = joint(foot, 0, hingeY, hingeZ * width);
	const forefoot = shoe.spades.fit(hinge, material);
	forefoot.scale.set(width, 1, width);
	forefoot.position.copy(hinge.position).negate();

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
	const ankle = new Vector3();
	const shoeAngles = new Euler(0, 0, 0, 'YXZ'), orientation = new Quaternion();
	const bones = femur * femur + tibia * tibia, span = 2 * femur * tibia;
	// Keep a small bend in both knees as the hips pass between the two feet.
	const reachSquared = bones + span * Math.cos(.28);
	const prepare = function (pose: FootPose) {
		const yaw = bootYaw(pose, side);
		orientation.setFromEuler(shoeAngles.set(-pose.roll, yaw, 0));
		// The heel rolls up around the hinge while the spades bear the load.
		// Uncurl them once the foot has clearance to swing forward.
		hinge.rotation.x = Math.max(0, pose.roll) * (1 - MathUtils.smoothstep(pose.lift, 0, .3));
		const edgeZ = (pose.roll > 0 ? toeEdge : heelEdge) * width;
		ankle.set(0, -ankleHeight, edgeZ);
		if (pose.roll > 0) ankle.sub(hinge.position).applyQuaternion(hinge.quaternion).add(hinge.position);
		ankle.applyAxisAngle(lateral, -pose.roll);
		// Move the ankle by the inverse displacement of the supporting edge,
		// then express it relative to this hip in the chassis frame.
		ankle.set(0, -ankle.y, edgeZ - ankle.z).applyAxisAngle(up, yaw);
		ankle.x += pose.x - hips.position.x - thigh.position.x;
		ankle.y += pose.lift;
		ankle.z += pose.z - hips.position.z;
		return ankle.y + Math.sqrt(Math.max(0, reachSquared - ankle.x ** 2 - ankle.z ** 2));
	};
	const solve = function () {
		const drop = hips.position.y - ankle.y;
		const vertical = Math.hypot(drop, ankle.x);
		const elbow = Math.acos(MathUtils.clamp((vertical ** 2 + ankle.z ** 2 - bones) / span, -1, 1));
		const bend = Math.atan2(tibia * Math.sin(elbow), femur + tibia * Math.cos(elbow));
		// Tilt the entire knee plane toward the planted ankle for lateral steps.
		thigh.rotation.set(Math.atan2(-ankle.z, vertical) + facing * bend, 0, Math.atan2(ankle.x, drop), 'ZXY');
		shin.rotation.x = -facing * elbow;
		foot.quaternion.multiplyQuaternions(thigh.quaternion, shin.quaternion).invert().multiply(orientation);
		ram.rotation.x = shin.rotation.x * .5;
		rod.scale.y = 2 * pin * Math.cos(elbow * .5);
	};
	return { prepare, solve };
};
