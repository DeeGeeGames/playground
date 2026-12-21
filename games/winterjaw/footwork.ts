import { Quaternion, Vector3, type Bone, type Group } from 'three';
import { height, smooth } from './terrain';
import { angle, clamp } from './world';

const { PI, sin, cos, min, max, hypot, atan2, acos } = Math;
const up = new Vector3(0, 1, 0);
const across = new Vector3(1, 0, 0);

export type Species = 'wolf' | 'deer' | 'boar' | 'hare';

const initialStep = function(root: Group, wolf: boolean) {
	return {
		root, wolf, position: new Vector3(), rotation: new Quaternion(), yaw: 0,
		dt: 0, travel: 0, reset: true, stride: 0, duty: 0, phase: 0, run: 0, moving: 0,
		walk: 0, carriage: 0, turn: 0, support: 0,
	};
};
export type Step = ReturnType<typeof initialStep>;

// The simulation may stop against a tree, slide along the shore or turn before
// the body catches up. Drive the stride from the resulting path in body lengths.
export const gait = function(root: Group, kind: Species, legs: readonly ReturnType<typeof foot>[]) {
	const wolf = kind === 'wolf';
	const step = initialStep(root, wolf);
	let last: number | undefined;
	return function(time: number, airborne: boolean, lean: number) {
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
		const pace = dt > 0 ? distance / dt : 0;
		// A wolf walks on a light stick, trots at ordinary travel speed and
		// breaks into a gallop on a sprint. Turning alone can't trigger a run.
		const walk = wolf ? 1 - smooth(1.65, 2.9, pace) : 0;
		const running = kind === 'hare' ? 1 : wolf ? smooth(6.6, 9.3, pace) : smooth(3.2, 5.85, pace);
		step.stride = clamp(speed / (1.23 - walk * .27 + speed * .21 + .55 * pivot), .34, 3.65);
		step.duty = wolf ? min(.62, .66 / step.stride) : min(.56, .6 / step.stride);
		// A low frame rate can skip a whole stance at a sprint. Sample the
		// path between frames, but only solve the skeleton at the final pose.
		const count = step.reset ? 1 : max(1, Math.ceil(dt * 60 - .00001), Math.ceil(travel / .4));
		step.dt = dt / count;
		step.travel = travel / count;
		if (step.reset) step.phase = step.moving = step.run = step.walk = step.carriage = step.turn = 0;
		// Keep the lower diagonal under the wolf until the other two paws
		// have landed. Choose once per stop, even if all four are in flight.
		if (step.reset || travel) step.support = 0;
		else if (wolf && !step.support && dt > 0) {
			const balance = legs.reduce((sum, leg) => sum + leg.diagonalLift(), 0);
			step.support = balance > 0 ? -1 : 1;
		}
		for (let remaining = count; remaining > 0; remaining--) {
			if (!step.reset && dt > 0) {
				const starting = step.moving === 0;
				// Blend changes of footfall order over distance so an easing
				// stick can't send a leg backwards through its swing.
				const advance = step.travel / step.stride;
				const blend = starting && (travel || !wolf) ? 1 : min(1, wolf ? 1.8 * advance : step.dt * 9);
				step.walk += (walk - step.walk) * blend;
				step.run += (running - step.run) * blend;
				if (starting) step.phase = .5 + step.duty * .45;
				step.phase = (step.phase + advance) % 1;
				step.moving += (min(1, speed * 1.7) - step.moving) * min(1, step.dt * (wolf ? 14 : 19));
				step.carriage += (step.moving - step.carriage) * min(1, step.dt * 10);
				step.turn += (lean - step.turn) * min(1, step.dt * 16);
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

export const foot = function(spine: Bone, shoulder: Bone, knee: Bone, ankle: Bone, paw: Bone, front: boolean, pad: number) {
	const { x, z } = shoulder.position;
	const upper = -knee.position.y, lower = -ankle.position.y, heel = -paw.position.y;
	const side = Math.sign(x);
	const diagonal = front ? side : -side;
	const rest = new Vector3(), previous = new Vector3(), anchor = new Vector3(), sole = new Vector3();
	const direction = new Vector3(), target = new Vector3(), normal = new Vector3();
	const rotation = new Quaternion(), inverse = new Quaternion();
	let heading = 0, bearing = 0, lifted = false, lift = 0, launch = 0;
	let settling = 1, startLift = 0, curl = 0, startCurl = 0;
	let lastCycle = 0, lastAlong = 0, lastOut = 0;

	const takeOff = function() {
		anchor.copy(sole);
		heading = bearing;
		startLift = lift;
		startCurl = curl;
	};

	const settle = function({ root, wolf, support, dt, yaw }: Step) {
		const gap = hypot(rest.x - sole.x, rest.z - sole.z) / root.scale.z;
		if (settling === 1 && gap > .21) settling = 0;
		if (settling === 0) {
			takeOff();
			if (!lifted && gap < (wolf ? .21 : .15)) settling = 1;
		}
		if (settling === 1) return;
		const brace = diagonal === support;
		settling = min(1, settling + dt * (brace ? 3.5 : 7));
		const progress = brace ? max(0, 2 * settling - 1) : settling;
		const t = smooth(0, 1, progress);
		sole.lerpVectors(anchor, rest, t);
		bearing = heading + angle(yaw - heading) * t;
		const air = sin(PI * progress);
		const lower = brace ? 1 - smooth(0, .33, settling) : 1 - t;
		const clearance = brace ? .052 : max(0, .058 - startLift);
		lift = startLift * lower + (wolf ? clearance * air * air : .046 * air);
		curl = startCurl * lower;
		lifted = settling < 1;
	};

	const wolfPaw = function({ walk, run, moving, dt }: Step, flight: number) {
		// Fold the wrist early, reach out, then lay the pad flat. The
		// squared arc has zero vertical speed at both ends of the step.
		const arc = flight + (front ? .38 : .14) * flight * (1 - flight);
		const peak = (.153 - .048 * walk + .092 * run) * min(1, moving * 2);
		// A brief release can interrupt the leg in mid-air. Pick up from
		// that height and shorten the arc if little swing time remains.
		const rise = max(0, peak * smooth(0, .35, 1 - launch) - .7 * startLift) * sin(PI * arc) ** 2;
		const carry = lifted ? 1 - smooth(0, 1, flight) : 0;
		const limit = dt * (2.5 + 2 * run);
		lift = clamp(rise + startLift * carry, lift - limit, lift + limit);
		curl = rise * (front ? 5.6 : 4.3) * cos(PI * flight) + startCurl * carry;
	};

	const place = function(step: Step) {
		const { root, wolf, position, rotation, yaw, dt, reset, travel, stride, duty, phase, walk, run, moving } = step;
		const c = cos(yaw), s = sin(yaw);
		const extension = wolf ? (front ? .09 : -.09) * (1 - walk) : 0;
		const stagger = wolf && !travel ? 1 : 1 - moving;
		const offset = .069 * diagonal * stagger + extension * (1 - stagger);
		rest.set(x, 0, z + (front ? .09 : -.01)).multiply(root.scale).applyQuaternion(rotation).add(position);
		direction.subVectors(rest, previous);
		previous.copy(rest);
		rest.x += offset * root.scale.z * s;
		rest.z += offset * root.scale.z * c;
		if (reset) {
			sole.copy(rest);
			anchor.copy(sole);
			bearing = heading = yaw;
			settling = 1;
			lastAlong = offset;
			lastOut = 0;
			lift = curl = 0;
			lifted = false;
		} else if (dt <= 0) {
			return;
		} else if (!travel) {
			settle(step);
			lastAlong = ((sole.x - rest.x) * s + (sole.z - rest.z) * c) / root.scale.z + offset;
			lastOut = ((sole.x - rest.x) * c - (sole.z - rest.z) * s) * side / root.scale.x;
		} else {
			// Each hind paw lands a quarter cycle before the forepaw on its
			// side at a walk. At a trot it lands with the opposite forepaw.
			const cycle = (phase + (side > 0 ? .5 - .37 * run : 0) + (front ? 0 : .5 - .25 * walk)) % 1;
			const continuing = lifted && !settling;
			const landing = continuing && cycle < lastCycle;
			const dx = sole.x - rest.x, dz = sole.z - rest.z;
			const drift = Math.abs(dx * c - dz * s) / root.scale.x;
			const stretched = hypot(dx, dz) > .36 * root.scale.z || drift > .09 && cycle > .4 * duty;
			const early = wolf && cycle < duty && (stretched || drift > .14);
			const swing = wolf ? !landing && (continuing || early || cycle > duty) : cycle > duty;
			const progress = wolf ? cycle : max(0, (cycle - duty) / (1 - duty));
			if (!continuing) {
				takeOff();
				// A first step or a sharp turn can lift a paw early. Keep the
				// take-off phase fixed even if the stride changes in flight.
				launch = wolf ? max(early ? 0 : duty, cycle - travel / stride) : max(0, progress - travel / stride / (1 - duty));
			}
			lastCycle = cycle;
			const flight = swing ? max(0, (progress - launch) / (1 - launch)) : 0;
			const stepping = swing || (wolf ? continuing : lifted);
			if (stepping) {
				// At speed the paw must come up and forward sooner to clear
				// the other foot. Retain zero ground speed at either endpoint.
				const eased = smooth(0, 1, flight);
				const quick = wolf ? max(0, stride - 1.5) * 4 : 0;
				const t = swing ? flight + (eased - flight) / (1 + quick * flight * (1 - flight)) : 1;
				// Predict the next footprint from this shoulder's own path.
				const ahead = (swing ? 1 : 0) + duty * .5 - cycle;
				direction.setY(0).clampLength(0, travel * root.scale.z);
				target.copy(rest).addScaledVector(direction, stride * ahead / travel);
				sole.lerpVectors(anchor, target, t);
				bearing = heading + angle(yaw - heading) * t;
			}
			lifted = swing;
			if (wolf) wolfPaw(step, flight);
			else lift = sin(PI * flight) * (.11 + .143 * run) * min(1, moving * 2);
			// A sharp pivot can carry a shoulder past the planted paw in a
			// single frame. Pick it up early and keep it on its own side.
			const lateral = ((sole.x - rest.x) * c - (sole.z - rest.z) * s) / root.scale.x;
			const forward = ((sole.x - rest.x) * s + (sole.z - rest.z) * c) / root.scale.z;
			let out = clamp(lateral * side, wolf ? -.068 : -.102, .14) + (front ? 0 : lift * (wolf ? .14 : .41));
			let along = clamp(forward, -.46, .46);
			if (wolf && stepping) {
				// Inputs can reverse in one frame. Limit the reach of a
				// retargeted paw in the animal's frame, never during stance.
				const limit = min(dt * 11, dt * 3 + travel * .95);
				along = clamp(along, lastAlong - offset - limit, lastAlong - offset + limit);
				out = clamp(out, lastOut - limit, lastOut + limit);
			}
			lastAlong = along + offset;
			lastOut = out;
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

	const solve = function({ root, wolf }: Step, tuck: number, fall: number) {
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
		rotation.multiply(inverse.setFromAxisAngle(across, wolf ? curl : lift * 2.6));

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
		const foldAnkle = wolf ? (front ? lift * 4.1 + curl * .55 : -lift * 1.2) : lift * (front ? 2.5 : 1.55);
		const flex = (front ? -.09 : -.4) - (target.z - z) * .75 + foldAnkle;
		shoulder.position.z = z + clamp((target.z - z) * (front ? .45 : .25), -.17, .17);
		const forward = target.z - shoulder.position.z + sin(flex) * heel;
		const lateral = target.x - x;
		const reach = Math.sqrt(max(0, (.997 * (upper + lower)) ** 2 - forward ** 2)) + cos(flex) * heel;
		const slack = target.y + Math.sqrt(max(0, reach ** 2 - lateral ** 2));
		// Ease into full extension instead of locking the elbow straight.
		shoulder.position.y = clamp(wolf ? (slack - hypot(slack, .038)) * .5 : slack, -.17, 0);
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
	return { sole, place, solve, diagonalLift: () => diagonal * lift };
};
