import { Quaternion, Vector3, type Bone, type Group } from 'three';
import { height, smooth } from './terrain';
import { angle, clamp } from './world';

const { PI, sin, cos, min, max, hypot, atan2, acos } = Math;
const up = new Vector3(0, 1, 0);
const across = new Vector3(1, 0, 0);

const initialStep = function(root: Group) {
	return {
		root, position: new Vector3(), rotation: new Quaternion(), yaw: 0,
		dt: 0, travel: 0, reset: true, stride: 0, duty: 0, phase: 0, run: 0, moving: 0,
	};
};
type Step = ReturnType<typeof initialStep>;

// The simulation may stop against a tree, slide along the shore or turn before
// the body catches up. Drive the stride from the resulting path in body lengths.
export const gait = function(root: Group, hare: boolean, legs: readonly ReturnType<typeof foot>[]) {
	const step = initialStep(root);
	let last: number | undefined;
	return function(time: number, airborne: boolean) {
		const dt = last === undefined ? 0 : time - last;
		const delta = angle(root.rotation.y - step.yaw);
		const turn = Math.abs(delta);
		const distance = step.position.distanceTo(root.position) / root.scale.z;
		const path = distance + turn * .43;
		const travel = path > .08 * dt ? path : 0;
		step.reset = last === undefined || dt < 0 || dt > .16 || turn > 1.25 || distance > 24 * dt + .04 || airborne;
		const speed = step.reset || dt <= 0 ? 0 : travel / dt;
		// Shorten steps for a pivot so a planted paw needn't cross the body.
		const pivot = speed ? min(4, turn / dt) * (1 - distance / travel) : 0;
		step.stride = clamp(speed / (1.23 + speed * .21 + .55 * pivot), .34, 3.65);
		step.duty = min(.56, .6 / step.stride);
		const running = hare ? 1 : smooth(3.2, 5.85, dt > 0 ? distance / dt : 0);
		// A low frame rate can skip a whole stance at a sprint. Sample the
		// path between frames, but only solve the skeleton at the final pose.
		const count = step.reset ? 1 : max(1, Math.ceil(dt * 60 - .00001), Math.ceil(travel / .4));
		step.dt = dt / count;
		step.travel = travel / count;
		if (step.reset) step.phase = step.moving = step.run = 0;
		for (let remaining = count; remaining > 0; remaining--) {
			if (!step.reset && dt > 0) {
				if (step.moving === 0) step.phase = .5 + step.duty * .45;
				step.phase = (step.phase + step.travel / step.stride) % 1;
				step.run = step.moving === 0 ? running : step.run + (running - step.run) * min(1, step.dt * 9);
				step.moving += (min(1, speed * 1.7) - step.moving) * min(1, step.dt * 19);
				if (step.moving < .01) step.phase = step.moving = 0;
			}
			step.position.lerp(root.position, 1 / remaining);
			step.rotation.slerp(root.quaternion, 1 / remaining);
			step.yaw += delta / count;
			for (const leg of legs) leg.place(step);
		}
		step.yaw = root.rotation.y;
		last = time;
		return step;
	};
};

export const foot = function(shoulder: Bone, knee: Bone, ankle: Bone, paw: Bone, front: boolean, pad: number) {
	const { x, z } = shoulder.position;
	const upper = -knee.position.y, lower = -ankle.position.y, heel = -paw.position.y;
	const side = Math.sign(x);
	const rest = new Vector3(), previous = new Vector3(), anchor = new Vector3(), sole = new Vector3();
	const direction = new Vector3(), target = new Vector3(), normal = new Vector3();
	const rotation = new Quaternion(), inverse = new Quaternion();
	let heading = 0, bearing = 0, lifted = false, lift = 0, launch = 0;
	let settling = 1, startLift = 0;

	const place = function({ root, position, rotation, yaw, dt, reset, travel, stride, duty, phase, run, moving }: Step) {
		const c = cos(yaw), s = sin(yaw);
		const stagger = .069 * (front ? side : -side) * (1 - moving);
		rest.set(x, 0, z + (front ? .09 : -.01)).multiply(root.scale).applyQuaternion(rotation).add(position);
		direction.subVectors(rest, previous);
		previous.copy(rest);
		rest.x += stagger * root.scale.z * s;
		rest.z += stagger * root.scale.z * c;
		if (reset) {
			sole.copy(rest);
			anchor.copy(sole);
			bearing = heading = yaw;
			settling = 1;
			lift = 0;
			lifted = false;
		} else if (dt <= 0) {
			return;
		} else if (!travel) {
			// Keep the supporting feet in place. A trailing foot or one already
			// off the ground takes one short settling step when motion stops.
			const gap = hypot(rest.x - sole.x, rest.z - sole.z) / root.scale.z;
			if (settling === 1 && gap > .21) settling = 0;
			if (settling === 0) {
				anchor.copy(sole);
				heading = bearing;
				startLift = lift;
				if (!lifted && gap < .15) settling = 1;
			}
			if (settling < 1) {
				settling = min(1, settling + dt * 7);
				const t = smooth(0, 1, settling);
				sole.lerpVectors(anchor, rest, t);
				bearing = heading + angle(yaw - heading) * t;
				lift = startLift * (1 - t) + .046 * sin(PI * settling);
			}
			lifted = settling < 1;
		} else {
			// Diagonal pairs for trotting, staggered pairs for galloping. Cap
			// stance distance so faster strides spend more time in suspension.
			const cycle = (phase + (side > 0 ? .5 - .37 * run : 0) + (front ? 0 : .5)) % 1;
			const swing = max(0, (cycle - duty) / (1 - duty));
			if (!lifted || settling > 0) {
				anchor.copy(sole);
				heading = bearing;
				// An acceleration can begin partway through a swing.
				launch = max(0, swing - travel / stride / (1 - duty));
			}
			const flight = max(0, (swing - launch) / (1 - launch));
			const stepping = swing > 0 || lifted;
			if (stepping) {
				// Predict the next footprint from this shoulder's own path.
				// Ease from a fixed take-off point to a fixed landing on a
				// straight run, retargeting in flight if the animal turns.
				const t = swing > 0 ? smooth(0, 1, flight) : 1;
				const ahead = (swing > 0 ? 1 : 0) + duty * .5 - cycle;
				direction.setY(0).clampLength(0, travel * root.scale.z);
				target.copy(rest).addScaledVector(direction, stride * ahead / travel);
				sole.lerpVectors(anchor, target, t);
				bearing = heading + angle(yaw - heading) * t;
			}
			lifted = swing > 0;
			lift = sin(PI * flight) * (.11 + .143 * run) * min(1, moving * 2);
			// A sharp pivot can carry a shoulder past the planted paw in a
			// single frame. Pick it up early and keep it on its own side.
			const dx = sole.x - rest.x, dz = sole.z - rest.z;
			const lateral = (dx * c - dz * s) / root.scale.x;
			const forward = (dx * s + dz * c) / root.scale.z;
			const out = clamp(lateral * side, -.102, .14) + (front ? 0 : lift * .41);
			const along = clamp(forward, -.46, .46);
			if (!stepping && (Math.abs(lateral) > .24 || along !== forward)) {
				lifted = true;
				lift = .052;
			}
			if (stepping || lifted) {
				sole.x = rest.x + out * root.scale.x * side * c + along * root.scale.z * s;
				sole.z = rest.z - out * root.scale.x * side * s + along * root.scale.z * c;
			}
			settling = 0;
		}
	};

	const solve = function(root: Group, spine: Bone, tuck: number, fall: number) {
		sole.y = height(sole.x, sole.z) + lift * root.scale.y;
		const fold = min(1, tuck * 4 + fall * 3);
		if (fold > 0) {
			target.set(x, -(upper + lower) + .18 * tuck, z + (front ? .24 : -.18) * tuck)
				.applyQuaternion(spine.quaternion).add(spine.position)
				.multiply(root.scale).applyQuaternion(root.quaternion).add(root.position);
			sole.lerp(target, fold);
			sole.y = max(sole.y, height(sole.x, sole.z));
		}
		const radius = .074 * root.scale.z;
		const dx = height(sole.x - radius, sole.z) - height(sole.x + radius, sole.z);
		const dz = height(sole.x, sole.z - radius) - height(sole.x, sole.z + radius);
		normal.set(dx, 2 * radius, dz).normalize();
		rotation.setFromUnitVectors(up, normal).multiply(inverse.setFromAxisAngle(up, bearing));
		rotation.multiply(inverse.setFromAxisAngle(across, lift * 2.6));

		// Invert the animated spine as well as the root, including scale. A
		// breathing, leaning or twisting torso must not drag the planted foot.
		inverse.copy(root.quaternion).invert();
		target.subVectors(sole, root.position).applyQuaternion(inverse).divide(root.scale);
		rotation.premultiply(inverse);
		inverse.copy(spine.quaternion).invert();
		target.sub(spine.position).applyQuaternion(inverse);
		rotation.premultiply(inverse);
		if (fold > 0) rotation.slerp(inverse.setFromAxisAngle(across, .47 * tuck), fold);

		// Solve in a plane tilted toward the contact. Let the scapula move
		// inside the chest to absorb a slope or a long stride at full reach.
		target.sub(direction.set(0, -pad, .032).applyQuaternion(rotation));
		const flex = (front ? -.09 : -.4) - (target.z - z) * .75 + lift * (front ? 2.5 : 1.55);
		shoulder.position.z = z + clamp((target.z - z) * (front ? .45 : .25), -.17, .17);
		const forward = target.z - shoulder.position.z + sin(flex) * heel;
		const lateral = target.x - x;
		const reach = Math.sqrt(max(0, (.997 * (upper + lower)) ** 2 - forward ** 2)) + cos(flex) * heel;
		shoulder.position.y = clamp(target.y + Math.sqrt(max(0, reach ** 2 - lateral ** 2)), -.17, 0);
		const vertical = shoulder.position.y - target.y;
		const tilt = atan2(lateral, vertical);
		const down = hypot(lateral, vertical) - cos(flex) * heel;
		const dist = max(.01, hypot(forward, down));
		const aim = atan2(-forward, down);
		const bend = function(a: number, b: number) {
			return acos(clamp((dist * dist + a * a - b * b) / (2 * dist * a), -1, 1));
		};
		const elbow = aim + (front ? 1 : -1) * bend(upper, lower);
		const wrist = aim + (front ? -1 : 1) * bend(lower, upper);
		shoulder.rotation.set(elbow, 0, tilt, 'ZXY');
		knee.rotation.x = wrist - elbow;
		ankle.rotation.x = flex - wrist;
		inverse.copy(shoulder.quaternion).multiply(knee.quaternion).multiply(ankle.quaternion).invert();
		paw.quaternion.copy(inverse).multiply(rotation);
	};
	return { sole, place, solve };
};
