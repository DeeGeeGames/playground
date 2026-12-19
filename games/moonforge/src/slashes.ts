// Key all three cuts to the same instant of contact. The sword tip is projected
// separately from the glove so a sweep can pass across the camera's line of sight.
export const contact = .34;
type Point = readonly [x: number, y: number];
const frame = function(at: number, chest: Point, lean: number, foot: Point, hand: Point, tip: Point) {
	return { at, chest, lean, foot, hand, tip };
};
export type StrikeFrame = ReturnType<typeof frame>;

const ready = frame(0, [0, 0], 0, [0, 0], [13, -20], [39, -4]);
const rest = { ...ready, at: 1 };

// Coordinates are relative to the planted feet. Chest and front foot are
// offsets from the walk cycle. Negative y points up.
const sweep = [
	ready,
	frame(.09, [-3, 1], -1, [-2, -2], [10, -25], [16, -49]),
	frame(.18, [-5, 3], -2, [-3, -3], [4, -23], [-32, -34]),
	frame(.22, [-5, 3], -2, [-2, -3], [3, -23], [-36, -33]),
	frame(.27, [-1, 2], 1, [2, -2], [9, -24], [10, -39]),
	frame(.31, [3, 1], 2, [6, 0], [16, -24], [49, -33]),
	frame(contact, [5, 1], 3, [7, 0], [19, -23], [62, -21]),
	frame(.45, [7, 3], 4, [7, 0], [17, -19], [49, -8]),
	frame(.58, [6, 3], 3, [7, 0], [10, -18], [30, -9]),
	frame(.77, [1, 1], 1, [3, -2], [11, -19], [32, -6]),
	rest,
];

const high = frame(1, [0, 0], 0, [0, 0], [16, -27], [44, -48]);
const rising = [
	ready,
	frame(.12, [-4, 4], 1, [-1, -1], [4, -14], [32, -3]),
	frame(.21, [-6, 7], 3, [1, -1], [-4, -12], [19, -3]),
	frame(.26, [-3, 7], 3, [4, 0], [3, -12], [37, -2]),
	frame(.31, [2, 4], 2, [6, 0], [15, -15], [56, -6]),
	frame(contact, [4, 1], 2, [6, 0], [20, -18], [63, -22]),
	frame(.41, [4, -2], 0, [6, 0], [18, -28], [46, -61]),
	frame(.51, [2, -3], -2, [5, 0], [13, -34], [11, -76]),
	frame(.61, [1, -2], -2, [4, 0], [12, -34], [4, -73]),
	frame(.79, [0, 1], 0, [2, -2], [16, -28], [38, -59]),
	high,
];

const cleave = [
	ready,
	{ ...high, at: .07 },
	frame(.13, [-3, -2], -2, [-3, -4], [10, -37], [7, -76]),
	frame(.2, [-5, -2], -3, [-4, -6], [0, -46], [-37, -67]),
	frame(.235, [-5, -2], -3, [-3, -6], [-1, -46], [-41, -61]),
	frame(.27, [-2, -2], 0, [2, -4], [9, -41], [5, -83]),
	frame(.31, [4, 0], 3, [8, 0], [18, -34], [52, -61]),
	frame(contact, [7, 3], 4, [9, 0], [21, -25], [64, -21]),
	frame(.43, [9, 7], 5, [9, 0], [21, -14], [58, -1]),
	frame(.58, [9, 7], 5, [9, 0], [20, -14], [55, -1]),
	frame(.72, [5, 4], 3, [7, 0], [18, -17], [52, -5]),
	frame(.87, [1, 1], 1, [2, -3], [14, -20], [45, -6]),
	rest,
];

// Monotone cubic interpolation keeps a curved blade path between keys and
// stops the tip overshooting the floor at the bottom of a cut.
const slope = function(a: number, b: number) {
	return a * b > 0 ? 2 * a * b / (a + b) : 0;
};

const sample = function(keys: readonly StrikeFrame[], phase: number): StrikeFrame {
	if (phase <= 0) return ready;
	let from = ready;
	let prior = ready;
	for (const [i, to] of keys.entries()) {
		if (phase <= to.at) {
			const next = keys[i + 1] ?? rest;
			const span = to.at - from.at;
			const f = (phase - from.at) / span;
			const mix = function(a: number, b: number, c: number, d: number) {
				const start = slope((b - a) * span / (from.at - prior.at || 1), c - b);
				const end = slope(c - b, (d - c) * span / (next.at - to.at || 1));
				return b + (c - b) * f * f * (3 - 2 * f) + f * (1 - f) * ((1 - f) * start - f * end);
			};
			const point = function(name: 'chest' | 'foot' | 'hand' | 'tip'): Point {
				const a = prior[name], b = from[name], c = to[name], d = next[name];
				return [mix(a[0], b[0], c[0], d[0]), mix(a[1], b[1], c[1], d[1])];
			};
			return frame(phase, point('chest'), mix(prior.lean, from.lean, to.lean, next.lean),
				point('foot'), point('hand'), point('tip'));
		}
		prior = from;
		from = to;
	}
	return ready;
};

// Rest high after the rising slash. A chained finisher continues from
// there, while a pause lets the blade settle back to its idle angle.
export const slash = function(combo: number, phase: number, chain = 0): StrikeFrame {
	const raised = Math.max(0, Math.min(1, (chain - .23) / .17));
	if (phase === 0 && combo === 1 && raised) {
		return { ...sample(cleave, .07 * raised), at: 0 };
	}
	if (combo === 2 && phase > 0 && phase < .07) {
		return { ...sample(cleave, phase + (.07 - phase) * raised), at: phase };
	}
	return sample(combo === 2 ? cleave : combo === 1 ? rising : sweep, phase);
};
