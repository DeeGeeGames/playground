import type { Battle, BattleEvent, Hex, Unit } from './combat-types';
import { bearing, heading, tileAt } from './combat-map';
import { position } from './framing';
import { frames } from './model';
import { still, type Stride } from './stack';

interface Pose extends Hex {
	facing: number;
	twist: number;
	step: Stride;
	leap: number;
	tilt: number;
}
interface Beat extends Hex {
	at: number;
	kind: 'step' | 'turn' | 'land' | 'launch';
	water: boolean;
}
interface Motion {
	duration: number;
	beats: Beat[];
	pose(elapsed: number): Pose;
}
const round = Math.round;
const ease = function (t: number) { return t * t * (3 - 2 * t); };
const turn = function (from: number, to: number) { return heading(to - from + 3) - 3; };
const between = function (a: Hex, b: Hex, t: number) {
	return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
};

const rest = function (p: Hex, facing: number, squat = 0): Pose {
	return { ...p, facing, twist: 0, leap: 0, tilt: 0, step: squat ? {...still, squat} : still };
};

const stride = function (p: Hex, q: Hex, yaw: number, free: number, run: boolean, first: boolean, stop: boolean) {
	return function (t: number) {
		const span = first || stop ? .5 : 1;
		const roll = t - .04 * Math.sin(Math.PI * 2 * t);
		const progress = first ? t * t * (2 - t) : stop ? t * (1 + t - t * t) : roll;
		const pose = rest(between(p, q, progress), yaw);
		// Quantize the legs for the sprite cache while the chassis moves smoothly.
		const gait = round(t * 10) / 10;
		const crest = Math.sin(Math.PI * gait);
		const advance = round(progress * 10) * span / 10;
		const planted = (first ? 0 : .5) - advance;
		const trailing = first ? 0 : -.5;
		const swing = trailing + (span + (stop ? 0 : .5) - trailing) * ease(gait) - advance;
		const load = first ? gait : stop ? 1 - gait : 1;
		pose.step = {
			x: (q.x - p.x) / span, y: (q.y - p.y) / span,
			left: free > 0 ? swing : planted, right: free < 0 ? swing : planted,
			lift: free * round(crest ** 1.6 * (run ? 8 : 6)), load,
			squat: round(load * ((run ? 2.5 : 2) * Math.cos((gait - .12) * Math.PI * 2))),
			sway: -free * round(2 * crest), lean: round(load * (run ? 3 : 1)),
		};
		pose.twist = round(free * (swing - planted) * 3) / 24;
		return pose;
	};
};

const motions = new WeakMap<BattleEvent, Motion>();

// The camera, sound and renderer sample this same route in simulation time.
// Orders have already resolved, so use the event path rather than the unit's
// current hex (which can even include a later displacement).
export const movement = function (b: Battle, event: BattleEvent, before?: Unit): Motion {
	const saved = motions.get(event);
	if (saved) return saved;
	const u = b.units.find(unit => unit.id === event.source) ?? before;
	const start = event.path[0] ?? before ?? u ?? b.beacon;
	const end = event.path.at(-1) ?? start;
	const a = position(b, start), d = position(b, end);
	const final = event.facing ?? u?.facing ?? 0;
	const initial = before?.facing ?? final;
	const tons = u ? frames[u.frame].tons : 50;
	const pace = 137 + (tons - 30) * 1.35;
	const run = event.mode === 'run';
	const beats: Beat[] = [];
	const phases: {start: number; length: number; draw(t: number): Pose}[] = [];
	let duration = 0;
	const phase = function (length: number, draw: (t: number) => Pose) {
		phases.push({start: duration, length, draw});
		duration += length;
	};
	const contact = function (kind: Beat['kind'], at: Hex, tile: Hex) {
		beats.push({...at, kind, at: duration, water: tileAt(b, tile)?.terrain === 'water'});
	};
	const pivot = function (p: Hex, tile: Hex, from: number, to: number) {
		const angle = turn(from, to);
		if (!angle) return;
		contact('turn', p, tile);
		phase(75 + Math.abs(angle) * pace * .72, t => {
			const sway = Math.sin(t * Math.PI) * Math.sign(angle);
			const pose = rest(p, from + round(ease(t) * angle * 8) / 8, round(Math.abs(sway) * 3));
			pose.twist = round(sway * 3) / 12;
			pose.step = {...pose.step, lift: round(sway * 4), sway: -round(sway * 2)};
			return pose;
		});
	};

	const resting = rest(d, final);
	if (u?.prone && event.path.length === 1) resting.tilt = 1;
	if (event.pushed) {
		// A shove slides the victim along the attack vector without turning.
		// A drop can catch a prone target. Only animate a new fall on its event.
		resting.tilt = Number(before?.prone ?? false);
		phase(245, t => {
			const p = rest(between(a, d, 1 - (1 - t) ** 2), final, round(t * 5));
			p.tilt = resting.tilt;
			p.step = {...p.step, lean: round(-Math.sin(Math.PI * t) * 5)};
			return p;
		});
		contact('land', d, end);
		phase(230, t => ({...rest(d, final, round(5 * (1 - ease(t)))), tilt: resting.tilt}));
	} else if (event.mode === 'hold') {
		phase(360, () => resting);
	} else if (event.mode === 'jump') {
		const hops = event.path.length - 1;
		phase(175, t => rest(a, initial, round(Math.sin(t * Math.PI * .75) * 6)));
		contact('launch', a, start);
		phase(385 + hops * 84, t => {
			const arc = t * (1 - t) * 4;
			const facing = initial + round(turn(initial, final) * ease(t) * 8) / 8;
			const p = rest(between(a, d, t), facing, round(4 * (1 - arc)));
			p.leap = (45 + hops * 9) * arc;
			p.step = {...p.step, x: round(12 * arc), left: .5, right: -.5, lean: round(3 * arc), lift: round(6 * arc)};
			return p;
		});
		contact('land', d, end);
		phase(310, t => rest(d, final, round(10 * Math.sin(Math.PI * (t + .085) * 1.55) * (1 - t) ** 2)));
	} else {
		if (before?.prone) phase(300, t => ({...rest(a, initial, round(4 * Math.sin(t * Math.PI))), tilt: 1 - ease(t)}));
		let facing = initial;
		let side = 1;
		// Keep a continuous cadence along each straight. Short first and
		// last steps transfer weight into the gait and plant both boots.
		for (let i = 0; i < event.path.length - 1;) {
			const tile = event.path[i] ?? start;
			const direction = bearing(tile, event.path[i + 1] ?? end);
			const yaw = event.path[i + 1]?.entryFacing ?? direction;
			let last = i + 1;
			while (last + 1 < event.path.length
				&& bearing(event.path[last] ?? end, event.path[last + 1] ?? end) === direction
				&& (event.path[last + 1]?.entryFacing ?? direction) === yaw) last++;
			pivot(position(b, tile), tile, facing, yaw);
			facing = yaw;
			const perTile = 3;
			const count = (last - i) * perTile;
			const onRoute = function (n: number) {
				const k = i + n / perTile;
				return between(position(b, event.path[Math.floor(k)] ?? end), position(b, event.path[Math.ceil(k)] ?? end), k % 1);
			};
			for (let j = 0; j <= count; j++) {
				const first = j === 0, stop = j === count;
				const p = onRoute(first ? j : j - .5), q = onRoute(stop ? j : j + .5);
				const footstep = stride(p, q, yaw, side, run, first, stop);
				phase(pace * (run ? .7 : 1) * (first || stop ? .82 : 1), footstep);
				const foot = onRoute(Math.min(j + 1, count));
				contact('step', {
					x: foot.x + side * Math.sin(yaw * Math.PI / 3) * 9,
					y: foot.y - side * Math.cos(yaw * Math.PI / 3) * 5,
				}, event.path[i + round(Math.min(j + 1, count) / perTile)] ?? end);
				side *= -1;
			}
			i = last;
		}
		pivot(d, end, facing, final);
		if (u?.prone && event.path.length === 1 && !before?.prone) {
			phase(330, t => ({ ...rest(d, final), tilt: ease(t) }));
			contact('land', d, end);
		}
		phase(pace, t => resting.tilt ? resting : rest(d, final, round(4 * Math.sin(t * Math.PI * 1.5) * (1 - t))));
	}

	const pose = function (elapsed: number) {
		const segment = phases.find(s => elapsed < s.start + s.length);
		return segment ? segment.draw(Math.max(0, (elapsed - segment.start) / segment.length)) : resting;
	};
	const result = {duration, beats, pose};
	motions.set(event, result);
	return result;
};
