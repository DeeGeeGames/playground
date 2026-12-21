import { expect, test } from 'bun:test';
import { Bench } from '../bench';
import { duration, journey } from '../journey';
import { cost, orders, unpack, type Layout } from '../orders';

const opening = orders[0];
const survives = function(plan: Layout) {
	const trip = journey(opening, plan, false);
	while (trip.time < duration) trip.step();
	return trip.cargo.every(item => !item.broken);
};

test('the first truck stop punishes loose iron but the single-block gold solution survives', () => {
	const bench = new Bench(unpack(opening), false);
	bench.cursor = { x: 3, y: 1 };
	bench.apply();
	bench.cursor = { x: 10, y: 5 };
	bench.apply();
	expect(survives(bench.plan)).toBe(false);

	bench.choose('Cut');
	bench.cursor = { x: 6, y: 5 };
	bench.apply();
	bench.apply();
	expect(cost(bench.plan)).toBeLessThanOrEqual(opening.par);
	expect(survives(bench.plan)).toBe(true);
});

test('the strapping press cannot suspend heavy cargo in midair or let it move after fastening', () => {
	const bench = new Bench(unpack(opening), true);
	bench.choose('Pad');
	bench.cursor = { x: 3, y: 1 };
	expect(bench.apply()).toBe('deny');
	expect(cost(bench.plan)).toBe(0);
	bench.choose('Move');
	bench.apply();
	bench.cursor = { x: 10, y: 5 };
	bench.apply();
	bench.choose('Pad');
	bench.apply();
	bench.choose('Move');
	expect(bench.apply()).toBe('deny');
	expect(bench.rotate()).toBe('deny');
	bench.choose('Strip');
	bench.apply();
	expect(cost(bench.plan)).toBe(0);
	bench.choose('Move');
	expect(bench.apply()).toBe('pick');
});
