import { weight } from './arsenal';
import { clamp, distance, lerp, wrap, type Ground } from './spatial';

// All dimensions below are in the unscaled chassis frame. Forward is -Z.
// The body can turn independently of the heading of a planted boot.
export interface FootPose extends Ground {
	yaw: number;
	lift: number;
	roll: number;
}
interface Swing {
	from: FootPose;
	start: number;
	effort: number;
	target: Ground;
}
interface Foot extends FootPose {
	home: Ground;
	bank: number;
	swing: Swing | undefined;
}
interface Body extends Ground {
	hip: number;
	y: number;
	size: number;
}

const smooth = function (x: number) {
	const t = clamp(x, 0, 1);
	return t * t * (3 - 2 * t);
};

export const runningGear = function (id: number) {
	const tier = weight(id);
	// Paired chassis share a leg assembly, including its knee direction.
	const reverse = [0, 2, 3, 5, 7, 8, 10, 12].includes(Math.floor(id / 2));
	const width = ([.81, .94, 1.06, 1.2, .68, 1] as const)[tier];
	const crawler = tier === 5;
	const light = tier === 0 || tier === 4 || id === 34;
	const heavy = tier === 3 || id === 35;
	return {
		reverse, width, crawler,
		maxTurn: id === 35 ? 1.85 : crawler ? 3.3 : 4.7,
		// Torso traverse in radians per second, independent of foot placement.
		traverse: ([4.7, 4.1, 3.5, 2.9, 5.4, id === 35 ? 1.85 : 3.3] as const)[tier],
		period: crawler ? .31 : light ? .39 : heavy ? .58 : tier === 1 ? .44 : .5,
		// The six-legged platform needs short steps to keep the middle
		// claws clear of the outside pair, even during opposite swings.
		span: id === 35 ? .57 : crawler ? 1.24 : reverse ? 1.76 : 1.53,
		clearance: id === 35 ? .32 : crawler ? .49 : reverse ? .79 : .62,
		push: reverse ? .43 : .33,
		sway: crawler ? .067 : light ? .109 : heavy ? .18 : .15,
	};
};

export const createGait = function (id: number, origin: Ground = { x: 0, z: 0 }) {
	const gear = runningGear(id);
	const feet: Foot[] = [];
	// A crawler exchanges diagonal pairs or tripods. Each contact stays
	// independent, including the extra travel of the outside feet on turns.
	const rows = !gear.crawler ? [0] : id === 34 ? [-1, 1] : [-1, 0, 1];
	for (const side of [-1, 1]) {
		for (const [index, row] of rows.entries()) {
			const spread = gear.crawler ? row === 0 ? 2.61 : 2.23 : gear.width * (gear.reverse ? .91 : .81);
			const home = { x: side * spread, z: row * 2.04 };
			feet.push({ ...home, home, bank: index % 2 ? -side : side, yaw: 0, roll: 0, lift: 0, swing: undefined });
		}
	}
	return {
		feet, gear, phase: 0, moving: false, airborne: false,
		sway: 0, heave: 0, lean: 0, roll: 0, impact: 0, armSwing: 0,
		x: origin.x, z: origin.z, hip: 0,
	};
};
export type Gait = ReturnType<typeof createGait>;

const localPhase = function (time: number, bank: number) { return (time + (bank > 0 ? 1 : 0)) % 2; };

export const bootYaw = function (pose: FootPose, side: number) { return pose.yaw - side * .116; };

// The spades reach farther inboard than the ankle when a boot turns.
// Make room with the swinging leg only, including its last tick in flight.
const clearBoots = function (left: Foot, right: Foot, width: number, landing: Foot | undefined) {
	const spread = function (foot: Foot, side: number) {
		const yaw = side * bootYaw(foot, side);
		return Math.max(.56, .64 * Math.cos(yaw) + .9 * Math.sin(yaw), .29 - .67 * Math.sin(yaw));
	};
	const gap = width * (spread(left, -1) + spread(right, 1));
	const overlap = gap - (right.x - left.x);
	if (overlap <= 0) return;
	const moveLeft = left.swing !== undefined || landing === left;
	const moveRight = right.swing !== undefined || landing === right;
	const shift = moveLeft && moveRight ? overlap / 2 : overlap;
	if (moveLeft) left.x -= shift;
	if (moveRight) right.x += shift;
};

const release = function (foot: Foot, phase: number, effort: number, span: number, left: number, right: number) {
	const { home, yaw, roll } = foot;
	// A fast suit may travel almost a leg length in two ticks. Release
	// within this tick if the new contact would overextend or cross its mate.
	const x = home.x + clamp(foot.x - home.x, -left, right);
	const z = home.z + clamp(foot.z - home.z, -span, span);
	foot.swing = { from: { x, z, yaw, lift: 0, roll }, start: phase, effort, target: { x, z } };
};

// Keep the planted patch fixed by undoing the hull displacement and rotation
// each simulation tick. The stored pose stays relative to the small local rig.
const plant = function (foot: Foot, dx: number, dz: number, angle: number) {
	const x = foot.x, z = foot.z;
	foot.x = x * Math.cos(angle) + z * Math.sin(angle) - dx;
	foot.z = z * Math.cos(angle) - x * Math.sin(angle) - dz;
	foot.yaw = wrap(foot.yaw + angle);
};

const swingTo = function (foot: Foot, swing: Swing, x: number, z: number, angle: number,
	direction: number, clearance: number, t: number, dt: number) {
	const from = swing.from;
	// Let a reversing pilot redirect the airborne foot early. Limit
	// last-moment corrections as the tread approaches the ground.
	const adjust = dt * (12 + 26 * (1 - t));
	swing.target.x += clamp(x - swing.target.x, -adjust, adjust);
	swing.target.z += clamp(z - swing.target.z, -adjust, adjust);
	const arc = Math.sin(t * Math.PI);
	const reach = smooth(t);
	foot.x = lerp(from.x, swing.target.x, reach);
	foot.z = lerp(from.z, swing.target.z, reach);
	const yaw = lerp(from.yaw, angle, reach);
	foot.yaw += clamp(yaw - foot.yaw, -dt * 7, dt * 7);
	foot.lift = clearance * swing.effort * arc * arc;
	foot.roll = lerp(from.roll, -.15 * direction * swing.effort, smooth(t * 1.6))
		+ direction * swing.effort * .2 * Math.sin(2 * Math.PI * t);
	return arc;
};

const tuck = function (gait: Gait, altitude: number, dt: number) {
	const amount = smooth(altitude / 1.35);
	const step = Math.min(1, dt * 17);
	for (const foot of gait.feet) {
		foot.swing = undefined;
		foot.x = lerp(foot.x, foot.home.x * (gait.gear.crawler ? 1 - .15 * amount : 1), step);
		foot.z = lerp(foot.z, foot.home.z + amount * (gait.gear.crawler ? 0 : .26 + foot.bank * .46), step);
		foot.lift = lerp(foot.lift, amount * (.54 + .2 * foot.bank), step);
		foot.roll = lerp(foot.roll, amount * .29, step);
		foot.yaw *= 1 - step;
	}
	const decay = Math.exp(-dt * 10);
	gait.sway *= decay;
	gait.heave *= decay;
	gait.armSwing *= decay;
	gait.lean *= decay;
	gait.roll *= decay;
	gait.impact = 0;
	gait.airborne = true;
	gait.moving = false;
};

// A cycle has two landings one period apart. Each foot starts at phase
// zero on contact, transfers the load onto the toe, then swings back by 2.
export const advanceGait = function (gait: Gait, body: Body, dt: number) {
	if (dt <= 0) return;
	const { gear, feet } = gait;
	const cos = Math.cos(body.hip), sin = Math.sin(body.hip);
	const dx = (body.x - gait.x) / body.size, dz = (body.z - gait.z) / body.size;
	const angle = wrap(body.hip - gait.hip);
	gait.x = body.x;
	gait.z = body.z;
	gait.hip = body.hip;
	const reset = gait.airborne || Math.hypot(dx, dz) > 1.5 || Math.abs(angle) > .6;
	if (body.y > 0) {
		tuck(gait, body.y / body.size, dt);
		return;
	}
	if (reset) {
		for (const foot of feet) Object.assign(foot, foot.home, { yaw: 0, lift: 0, roll: 0, swing: undefined });
		if (gait.airborne) gait.impact = 1.6;
		gait.airborne = gait.moving = false;
		return;
	}

	const lateral = dx * cos + dz * sin, travel = dz * cos - dx * sin;
	const turn = angle / dt;
	const speed = Math.hypot(lateral, travel) / dt;
	const rate = speed + Math.abs(turn) * (gear.crawler ? 3 : gear.width);
	const moving = rate > .26;
	const effort = smooth(rate / 9);
	// Period is time between consecutive landings. Shorten support relative
	// to the cycle at running speed so a planted leg never has to stretch.
	const period = clamp(gear.period / (1 + rate * .069), .158, .81 / Math.max(.01, Math.abs(turn)));
	// Turning increases a foot's travel, but only a fast translation can
	// produce a running stride with both feet off the ground.
	const running = speed > 16 * gear.width;
	const reach = 2 * gear.span / Math.max(.01, rate * period);
	const support = running ? Math.min(.93, reach) : Math.max(1, Math.min(1.16, reach));
	if (!gait.moving && moving) {
		// The first support begins under the hip, halfway into a normal plant.
		gait.phase = (lateral < 0 ? 1 : 0) + .39;
	}
	let advance = dt / (moving ? period : .215);
	const previous = gait.phase;
	for (const foot of feet) {
		if (foot.swing) continue;
		plant(foot, lateral, travel, angle);
		if (!moving || running || localPhase(previous, foot.bank) >= .95) continue;
		// A reversal can put the supporting leg at full extension halfway
		// through the opposite step. Bring that landing forward first.
		const inward = Math.sign(foot.home.x) * (foot.home.x - foot.x);
		const strain = Math.max(distance(foot, foot.home) / gear.span, inward / (.4 * Math.abs(foot.home.x)), -inward);
		const urgency = smooth((strain - .42) * 1.8);
		advance = Math.max(advance, Math.min(dt * 12 * urgency, 1 - previous % 1));
	}
	gait.phase = (previous + advance) % 2;
	let contact: Foot | undefined;
	let supportSide = 0, arms = 0, rise = 0, load = 0;
	for (const foot of feet) {
		const lastRoll = foot.roll;
		const before = localPhase(previous, foot.bank);
		const phase = localPhase(gait.phase, foot.bank);
		const landed = phase < before;
		const vx = lateral / dt - turn * foot.home.z;
		const vz = travel / dt + turn * foot.home.x;
		const heading = -vz / Math.max(1, Math.hypot(vx, vz));
		const inside = gear.crawler ? .56 : Math.abs(foot.home.x) * .37;
		const left = foot.home.x > 0 ? inside : .79;
		const right = foot.home.x < 0 ? inside : .79;
		if (!foot.swing) {
			const extension = distance(foot, foot.home);
			const side = foot.x - foot.home.x;
			const limit = extension >= gear.span || Math.abs(foot.yaw) > .58 || side < -left || side > right;
			const late = before >= support || (limit && (running || before + advance >= 1));
			const settle = !moving && before >= 1 && before < 1 + advance && (extension > .035 || Math.abs(foot.yaw) > .03);
			if ((moving && late && before < 1.6) || settle) {
				const stride = moving ? .24 + .76 * effort : clamp(extension * .64, .12, .6);
				release(foot, before, stride, gear.span, running ? left : gear.span, running ? right : gear.span);
			}
		}
		const swing = foot.swing;
		if (swing) {
			const elapsed = phase - swing.start;
			const t = landed ? 1 : elapsed / (elapsed + Math.max(advance, 2 - phase));
			// Lead the moving hip by half the upcoming support interval. Aim
			// each foot separately so the outer boot travels farther in a turn.
			const lead = moving ? Math.min(reach, support) * period * .5 : 0;
			const inward = gear.crawler ? inside : .12 * gear.width;
			const side = Math.sign(foot.home.x);
			const x = foot.home.x + side * clamp(side * vx * lead, -inward, .79);
			const z = foot.home.z + clamp(vz * lead, -gear.span, gear.span);
			const yaw = clamp(-turn * lead, -.32, .32);
			const arc = swingTo(foot, swing, x, z, yaw, heading, gear.clearance, t, dt);
			supportSide -= foot.bank * arc * swing.effort;
			rise += arc * arc * swing.effort;
			load += smooth((t - .61) / .39) * swing.effort;
			if (landed) {
				foot.swing = undefined;
				foot.lift = 0;
				gait.impact = Math.max(gait.impact, swing.effort);
				contact ??= foot;
			}
		} else {
			const progress = phase / support;
			const toe = smooth((progress - .43) / .55);
			foot.roll = foot.roll * (1 - smooth(progress / .22))
				+ gear.push * heading * toe * effort;
		}
		foot.roll = lastRoll + clamp(foot.roll - lastRoll, -8 * dt, 8 * dt);
		arms += foot.bank * (foot.z - foot.home.z);
	}
	const [left, right] = feet;
	if (!gear.crawler && left && right) clearBoots(left, right, gear.width, contact);
	const banks = feet.length / 2;
	const response = 1 - Math.exp(-dt * 22);
	const weight = Math.max(gait.impact, load / banks);
	const shift = clamp(supportSide / banks, -1, 1);
	gait.sway = lerp(gait.sway, gear.sway * shift, response);
	gait.heave = lerp(gait.heave, (gear.crawler ? .065 : .139) * (rise / banks - weight), response);
	gait.roll = lerp(gait.roll, -shift * (gear.crawler ? .035 : .059), response);
	gait.lean = lerp(gait.lean, clamp(travel / dt / 14, -1, 1) * (.093 + weight * .032), response);
	gait.armSwing = lerp(gait.armSwing, clamp(arms / (banks * 2 * gear.span), -1, 1), response);
	gait.impact *= Math.exp(-dt * 14);
	gait.moving = moving || feet.some(foot => foot.swing);
	if (!contact) return;
	return {
		x: body.x + (contact.x * cos - contact.z * sin) * body.size,
		z: body.z + (contact.z * cos + contact.x * sin) * body.size,
	};
};
