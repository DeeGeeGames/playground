import type { Bullet, Combat, Enemy, Hero, Point, Strike } from './combat';
import { ease, tau, unit, type Pose } from './paint';

const blend = function (from: number, to: number, amount: number) {
	return from + (to - from) * amount;
};
const approach = function (value: number, target: number, step: number) {
	return value + Math.max(-step, Math.min(step, target - value));
};
export const beat = function (cycles: number) { return (1 - Math.cos(tau * cycles)) / 2; };

interface Steering {
	axis: 'speed' | 'pitch';
	lean: number;
	bank: number;
	cast: number;
	flying: boolean;
}
const level: Steering = { axis: 'speed', lean: 0, bank: 0, cast: 0, flying: false };

const steer = function (last: Steering, h: Hero): Steering {
	const dx = Math.abs(h.vx);
	const dy = Math.abs(h.vy);
	// Keep the dominant axis on diagonals. Pass back through level flight
	// before changing strips, even if the player reverses in a single tick.
	const axis = dy > dx * 1.2 ? 'pitch' : dx > dy * 1.2 ? 'speed' : last.axis;
	const switching = axis !== last.axis && last.lean !== 0;
	const velocity = axis === 'pitch' ? h.vy : h.vx;
	const target = switching || Math.abs(velocity) < 12 || h.dash > 0 ? 0 : velocity / 318;
	const lean = approach(last.lean, Math.max(-1, Math.min(1, target)), 0.13);
	const bank = blend(last.bank, (h.vy + h.vx * 0.26) / 318, 0.19);
	const flying = Math.max(dx, dy) >= 12 || lean !== 0;
	const cast = approach(last.cast, h.cast > 0 && !h.dash ? 1 : 0, 0.125);
	return { axis: switching ? last.axis : axis, lean, bank, cast, flying };
};

export const flightPose = function (steering: Steering, time: number, reduced: boolean): Pose {
	const { axis, lean, cast } = steering;
	if (steering.flying) {
		// Pitch drawing 2 matches the raised wand at rest. Drawings 3–7
		// already lower her arm, so reserve them for a dive.
		const neutral = axis === 'pitch' ? 2 / 7 : 0.5;
		return { strip: axis, phase: neutral + lean * (lean < 0 ? neutral : 1 - neutral) };
	}
	if (cast > 0) return { strip: 'cast', phase: cast * (reduced ? 1 : 1 - 0.15 * beat(time * 3.75)) };
	return { strip: 'glide', phase: reduced ? 0 : beat(time * 0.78) };
};

export const turnFrame = function (dash: number) {
	// Drawing index 9 faces right. Finish the full turn facing right again.
	return (10 + Math.floor(unit(1 - dash / 0.25) * 12)) % 12;
};

interface Gesture { before: number; pose: number; turn: number; bank: number }
const animateEnemy = function (e: Enemy, g: Gesture, locked: boolean) {
	g.before = g.pose;
	const fired = e.turn !== g.turn;
	// A shot clears its tell in one tick. Follow through, then ease back to rest.
	const target = fired || locked || (e.kind === 'knight' && e.turn > 0) ? 1 : e.telegraph;
	g.pose = approach(g.pose, target, target > g.pose ? 0.09 : 0.06);
	g.turn = e.turn;
	g.bank = blend(g.bank, Math.max(-1, Math.min(1, -e.vy / 150)), 0.2);
};

export const enemyPhase = function (e: Enemy, age: number, pose: number, reduced: boolean) {
	const flap = function (rate: number) { return reduced ? 0.4 : beat(age * rate + e.id * 0.17); };
	switch (e.kind) {
		case 'bee': return flap(5);
		case 'bat': return flap(3.5);
		case 'moth': return flap(2.05);
		case 'knight': return blend(flap(1.6) * 0.8, 1, pose);
		case 'ghost': return blend(flap(0.74) * 0.27, 1, pose);
		default: return blend(flap(0.58) * 0.18, 1, pose);
	}
};

// Keep the fixed combat clock and hit tests independent of display refresh.
// Retain the previous tick by object identity so newly spawned actors never
// interpolate from a removed actor's last position.
export const createMotion = function () {
	const previous = new WeakMap<Point, Point>();
	const gestures = new WeakMap<Enemy, Gesture>();
	const lengths = new WeakMap<Strike, number>();
	let last = level;
	let current = level;
	const remember = function (point: Point) {
		const pos = previous.get(point);
		if (pos) {
			pos.x = point.x;
			pos.y = point.y;
		} else previous.set(point, { x: point.x, y: point.y });
	};
	const beforeTick = function (c: Combat) {
		remember(c.hero);
		if (c.fairy) remember(c.fairy);
		c.enemies.forEach(remember);
		c.bullets.forEach(remember);
		c.pickups.forEach(remember);
		for (const s of c.strikes) if (s.live) lengths.set(s, s.progress);
	};
	const afterTick = function (c: Combat) {
		last = current;
		current = steer(last, c.hero);
		// A long strike can extend by more than a character's width in
		// one tick. Show contact by the time the damage appears.
		if (c.events.some(event => event.kind === 'hurt')) {
			for (const s of c.strikes) if (s.live) lengths.set(s, s.progress);
		}
		for (const e of c.enemies) {
			let g = gestures.get(e);
			if (!g) {
				g = { before: 0, pose: 0, turn: 0, bank: 0 };
				gestures.set(e, g);
			}
			animateEnemy(e, g, e.boss && c.strikes.some(s => s.kind !== 'beam'));
		}
	};
	const sample = function (c: Combat, fraction: number) {
		const alpha = c.status === 'playing' ? unit(fraction) : 1;
		const lag = (1 - alpha) / 60;
		const time = Math.max(0, c.time - lag);
		const at = function (point: Point) {
			const from = previous.get(point);
			if (!from) return point;
			return { x: blend(from.x, point.x, alpha), y: blend(from.y, point.y, alpha) };
		};
		const shot = function (b: Bullet, wand: Point | null) {
			// New shots have already travelled one step on their spawn tick.
			const pos = previous.has(b) ? at(b) : { x: b.x - b.vx * lag, y: b.y - b.vy * lag };
			if (!wand || b.age >= 0.05 || !b.friendly || b.kind === 'firefly' || b.kind === 'mirror') return pos;
			const launch = unit((b.age - lag) / (2 / 60));
			return { x: blend(wand.x, pos.x, launch), y: blend(wand.y, pos.y, launch) };
		};
		const gesture = function (e: Enemy) {
			const g = gestures.get(e);
			return { pose: g ? ease(blend(g.before, g.pose, alpha)) : 0, bank: g?.bank ?? 0 };
		};
		const progress = function (s: Strike) {
			return s.live ? blend(lengths.get(s) ?? 0, s.progress, alpha) : s.progress;
		};
		const steering = {
			axis: current.axis, lean: blend(last.lean, current.lean, alpha), flying: current.flying,
			bank: blend(last.bank, current.bank, alpha), cast: blend(last.cast, current.cast, alpha),
		};
		return { time, lag, at, shot, gesture, steering, progress };
	};
	return { beforeTick, afterTick, sample };
};
export type Frame = ReturnType<ReturnType<typeof createMotion>['sample']>;
