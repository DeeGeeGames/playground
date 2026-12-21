import {
	clamp,
	direction,
	distance,
	dt,
	nearest,
	stand,
	targetScore,
	viewOffset,
	windupFrames,
	type Foe,
	type Point,
	type Run,
} from './model';

const { abs, atan2, cos, sin, sign, PI } = Math;
const rad = PI / 180;
const slew = 515 * rad * dt;
const quarterTurn = PI / 2 + 1e-9;
const shortArc = function (angle: number) {
	return atan2(sin(angle), cos(angle));
};
const approach = function (current: number, goal: number, step: number) {
	return abs(goal - current) <= step + Number.EPSILON ? goal : current + sign(goal - current) * step;
};

// Each rush cel carries the two palm offsets from the torso for each row.
const windup = {
	open:   { column: 0, ground: [[-14, -23], [27, -26]], air: [[-14, -23], [27, -26]] },
	pivot:  { column: 1, ground: [[-28, -22], [28, -22]], air: [[-28, -24], [28, -24]] },
	spread: { column: 2, ground: [[-51, -29], [46, -29]], air: [[-45, -31], [42, -31]] },
	peak:   { column: 3, ground: [[-43, -53], [35, -49]], air: [[-43, -53], [35, -49]] },
	sweep:  { column: 4, ground: [[-44, -25], [35, -30]], air: [[-40, -29], [35, -35]] },
	push:   { column: 5, ground: [[-17, -8], [58, -8]], air: [[-25, -15], [44, -16]] },
	rise:   { column: 6, ground: [[0, -4], [26, -5]], air: [[-1, -13], [22, -16]] },
} as const;

export const dashTilt = 0.4;
export const windupCel = function (p: Run['p']) {
	const dash = p.dash;
	if (!dash || dash.frame >= 0) return;
	if (dash.frame === -windupFrames) return p.turn * p.facing < 0 ? windup.pivot : windup.open;
	if (dash.frame === 1 - windupFrames) return windup.spread;
	if (dash.frame === -2) return windup.sweep;
	if (dash.frame === -1) return dash.direction.y <= -dashTilt ? windup.rise : windup.push;
	return windup.peak;
};

export const turnFoe = function (f: Foe, playerX: number) {
	const x = f.tell ? f.direction.x : playerX - f.x;
	const facing = abs(x) > (f.tell ? 0.001 : 4) ? sign(x) : sign(f.turn) || 1;
	f.turn = approach(f.turn, facing, dt * 15);
	const tilt =
		f.tell && f.kind !== 'hound' && f.kind !== 'brute'
			? atan2(f.direction.y, abs(f.direction.x)) * f.turn * Math.min(1, f.tell * 2)
			: 0;
	f.tilt = approach(f.tilt, tilt, slew);
};

export const track = function (axis: Point, target: Point) {
	const angle = atan2(axis.y, axis.x);
	const gap = atan2(target.y, target.x) - angle;
	const step = clamp(shortArc(gap), -slew, slew);
	return { x: cos(angle + step), y: sin(angle + step) };
};

// Small changes in range shouldn't make two nearby enemies trade the lock on every tick.
export const autoTarget = function (s: Run) {
	const p = s.p;
	const first = nearest(s, p);
	const held =
		p.aimId &&
		s.foes.find(function (f) {
			return f.id === p.aimId && f.hp > 0;
		});
	const lift = viewOffset(s).y;
	return held && first && targetScore(p, held, lift) < targetScore(p, first, lift) + 36 ? held : first;
};

// Pitch is relative to the side the fighter faces. Leave a small overlap
// at vertical so a drifting stick doesn't keep reversing her stance.
const targetPitch = function (p: Run['p'], aim: Point | null) {
	if (!p.beam) return p.castAngle;
	if (!aim) return p.beam === dt ? 0 : p.castAngle;
	const pitch = atan2(aim.y, aim.x * p.facing);
	if (aim.x * p.facing >= -0.09) return pitch;

	// Short sweeps can cross through the front view, changing sides while
	// both hands are centered. Wider reversals require a full pivot.
	const gap = shortArc(pitch - p.castAngle);
	if (p.cast === 1 && abs(gap) <= quarterTurn) {
		const unwrapped = p.castAngle + gap;
		const vertical = (sign(unwrapped) * PI) / 2;
		if (abs(p.castAngle) < PI / 2) return vertical;
		p.facing *= -1;
		p.turn = p.facing;
		p.castAngle = 2 * vertical - p.castAngle;
		return 2 * vertical - unwrapped;
	}
	p.facing *= -1;
	return atan2(aim.y, aim.x * p.facing);
};

export const steer = function (p: Run['p'], aim: Point | null) {
	p.forkWait = approach(p.forkWait, 0, dt);
	p.shell = approach(p.shell, p.shield ? 1 : 0, 0.25);
	p.flare = approach(p.flare, p.charge ? 1 : 0, 0.2);
	p.heat = approach(p.heat, p.burn ? 1 : 0, 0.2);
	const pitch = targetPitch(p, aim);
	const previous = p.turn;
	// Ground and air pivots are reversible. A dash or a lunge must complete
	// its shortened pivot before the first afterimage or contact drawing.
	p.turn = approach(p.turn, p.facing, dt * (p.dash || p.swing ? 28 : 15));
	const turning = p.turn !== p.facing;
	const reset = abs(pitch - p.castAngle) > quarterTurn;
	// Fold the extended arms back before the shoulders cross the centre.
	const retract = p.cast >= 0.75 && (previous === -p.facing || (p.beam && reset));
	if (p.beam && !retract) {
		if (p.beam === dt && !p.cast) p.castAngle = pitch;
		else p.castAngle = approach(p.castAngle, pitch, turning || !p.cast ? slew * 2 : slew);
	}
	if (p.fall || p.down || p.swing || p.dash) p.cast = 0;
	else if (retract) p.cast = 0.5;
	else if (turning || (p.beam && reset && p.beam > dt)) p.cast = 0;
	else if (!p.beam || p.cast > 0 || abs(pitch - p.castAngle) <= slew) {
		p.cast = approach(p.cast, p.beam ? 1 : 0, 0.25);
	}
	return { x: p.facing * cos(p.castAngle), y: sin(p.castAngle) };
};

// Each key records pitch, atlas column, and palm relative to torso. Interpolate
// the emission point between drawings so a sweep has no jumps at cel boundaries.
type Key = readonly [angle: number, column: number, x: number, y: number, front?: boolean];
const ground = [
	[-90, 2, 0, -63.5, true],
	[-80, 1, 4.5, -63, true],
	[-70, 0, 8, -63, true],
	[-61, 0, 11.5, -58.5],
	[-48, 1, 25, -56],
	[-36, 2, 34.5, -49],
	[-25, 3, 38.5, -45.5],
	[-12, 4, 45, -32.5],
	[0, 5, 46, -21],
	[23, 6, 39.5, -5.5],
	[45, 7, 34, 3],
	[58, 8, 26, 21.5],
	[73, 0, 12.5, 39, true],
	[81, 1, 4.5, 40, true],
	[90, 2, 0, 41.5, true],
] as const;
const air = [
	[-90, 2, 0, -65, true],
	[-80, 1, 5.5, -63.5, true],
	[-70, 0, 11, -63.5, true],
	[-60, 0, 20.5, -55.5],
	[-42, 1, 31.5, -50],
	[-25, 2, 42, -39.5],
	[-14, 3, 46, -31.5],
	[0, 4, 49.5, -19.5],
	[14, 5, 54, -11],
	[30, 6, 52, 6.5],
	[50, 7, 40.5, 16],
	[62, 8, 28, 26.5],
	[73, 0, 15.5, 34.5, true],
	[81, 1, 7, 35, true],
	[90, 2, 0, 37, true],
] as const;
const keyAt = function (keys: readonly [Key, ...Key[]], pitch: number) {
	let a: Key = keys[0];
	for (const b of keys) {
		if (pitch <= b[0]) {
			const t = a === b ? 0 : (pitch - a[0]) / (b[0] - a[0]);
			return {
				key: t < 0.5 ? a : b,
				x: a[2] + t * (b[2] - a[2]),
				y: a[3] + t * (b[3] - a[3]),
			};
		}
		a = b;
	}
	return { key: a, x: a[2], y: a[3] };
};

export const casting = function (p: Run['p'], angle = p.castAngle) {
	// The trailing toe brushes the deck just before landing. Keep the torso
	// on its flight path and blend the palm offset into its planted position.
	const weight = clamp((stand - p.y) / 14, 0, 1);
	const flying = weight > 0.5;
	const pitch = angle / rad;
	const low = keyAt(ground, pitch);
	const high = keyAt(air, pitch);
	const key = flying ? high.key : low.key;
	return {
		flying,
		column: key[1],
		front: key[4],
		palm: { x: p.x + p.facing * (low.x + (high.x - low.x) * weight), y: p.y + low.y + (high.y - low.y) * weight },
	};
};

// Keep the fork on the short arc across the -π/π seam. Retract it before
// switching to a distant angle instead of sweeping through the entire pack.
export const split = function (p: Run['p'], start: Point, target: Foe) {
	if (p.forkWait) return null;
	const d = direction(start, target);
	const angle = atan2(d.y, d.x);
	const gap = angle - p.forkAngle;
	const delta = shortArc(gap);
	if (!p.forkReach) p.forkAngle = angle;
	else if (abs(delta) > quarterTurn) {
		p.forkReach = 0;
		p.forkWait = 4 * dt;
		return null;
	} else p.forkAngle += clamp(delta, -slew, slew);
	p.forkReach = approach(p.forkReach, distance(start, target), 150);
	return { x: cos(p.forkAngle), y: sin(p.forkAngle) };
};
