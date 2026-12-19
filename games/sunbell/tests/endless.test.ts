import { expect, test } from 'bun:test';
import { createFlight, launch, ring, step } from '../src/flight';
import { parseJournal, restoreStop, saveStop, type Run } from '../src/journal';
import { endless } from '../src/routes';

test('saving during a split preserves the spent Ring, active balls and final score without re-awarding hits', () => {
	const run: Run = { seed: 0x80000000, depth: 0, bank: 0, choosing: false, perks: {} };
	const board = endless(run.seed, run.depth);
	const flight = createFlight(board);
	const angle = .149;
	step(flight, .15);
	saveStop(run, flight, angle, true);
	launch(flight, angle);
	step(flight, .8);
	ring(flight);
	saveStop(run, flight, angle);
	step(flight, .35);
	saveStop(run, flight, angle);
	expect(flight.balls.length).toBeGreaterThan(1);

	const loaded = parseJournal(JSON.parse(JSON.stringify({ run }))).run;
	if (!loaded) throw new Error('Lost the endless run on reload');
	const resumed = createFlight(endless(loaded.seed, loaded.depth), loaded.perks);
	expect(restoreStop(loaded, resumed)).toBe(angle);
	expect(resumed.phase).toBe('flying');
	expect(resumed.events).toHaveLength(0);
	expect(resumed.balls).toEqual(flight.balls);
	expect(ring(resumed)).toBe(false);
	flight.events.length = 0;
	step(flight, 20);
	step(resumed, 20);
	expect(resumed.events).toEqual(flight.events);
	expect(resumed.score).toBe(flight.score);
	expect(resumed.shots).toBe(flight.shots);
});
