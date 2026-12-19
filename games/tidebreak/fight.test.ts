import { expect, test } from 'bun:test';
import { duel, neutral, step, strike, type Command, type Duel } from './fight';

const close = function() {
	const d = duel(0, 2);
	d.p.x = 257;
	d.q.x = 383;
	return d;
};

const guard = { ...neutral, guard: true };
const heavy: Command = { ...neutral, move: 'heavy' };
const run = function(d: Duel, ticks: number, left = neutral) {
	for (let i = 0; i < ticks; i++) step(d, left, neutral);
};

test('a guard tap before impact parries, leaving time to counter even with hit freeze', function() {
	const d = close();
	step(d, neutral, heavy);
	run(d, strike(d.q.id, 'heavy').windup - 5);
	step(d, guard, neutral);
	run(d, 4);
	expect(d.p.parries).toBe(1);
	expect(d.p.hp).toBe(d.p.spec.hp);
	expect(d.q.action).toBe('stagger');
	step(d, heavy, neutral);
	run(d, 40);
	expect(d.q.spec.hp - d.q.hp).toBe(1.5 * strike(d.p.id, 'heavy').damage);
});

test('holding guard through an attack cannot automatically parry on recovery', function() {
	const d = close();
	run(d, 60, guard);
	step(d, { ...guard, move: 'jab' }, neutral);
	// The first jab misses. Move the rival in to attack during recovery.
	d.q.x = 490;
	run(d, 17, guard);
	d.q.x = d.p.x + 132;
	step(d, guard, { ...neutral, move: 'jab' });
	run(d, 8, guard);
	expect(d.p.parries).toBe(0);
	expect(d.p.guard).toBeLessThan(100);
	expect(d.p.hp).toBe(d.p.spec.hp);
});

test('a backdash buffered on contact keeps its direction after stick release', function() {
	const d = close();
	step(d, { ...neutral, move: 'jab' }, neutral);
	run(d, strike(d.p.id, 'jab').windup);
	const x = d.p.x;
	expect(d.freeze).toBeGreaterThan(0);
	step(d, { dir: -1, move: 'dash', guard: false }, neutral);
	run(d, 16);
	expect(d.p.x).toBeLessThan(x - 50);
});

test('simultaneous hits clash without giving either player priority', function() {
	const d = close();
	step(d, heavy, heavy);
	run(d, strike(d.p.id, 'heavy').windup);
	for (const fighter of [d.p, d.q]) {
		expect(fighter.hp).toBe(fighter.spec.hp);
		expect(fighter.meter).toBeGreaterThan(0);
		expect(fighter.action).toBe('hurt');
	}
});
