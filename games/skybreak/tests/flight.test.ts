import { expect, test } from 'bun:test';
import { createFlight, stepFlight, type Flight } from '../src/flight';
import type { FlightInput } from '../src/input';

const advance = function (flight: Flight, frames: number, input: Partial<FlightInput> = {}) {
	const controls = { moveX: 0, moveY: 0, ascend: false, dash: false, quick: false, skate: false, ...input };
	for (let i = 0; i < frames; i++) {
		stepFlight(flight, controls, 0, 0.25, 1 / 120);
		controls.quick = controls.dash = controls.skate = false;
	}
};

test('a free hop works on empty, while sustained lift requires generator recovery', function () {
	const flight = createFlight();
	flight.energy = 18;
	advance(flight, 32, { quick: true });
	expect(flight.energy).toBe(0);
	advance(flight, 40, { ascend: true });
	expect(flight.grounded).toBe(false);
	expect(flight.powered).toBe(false);
	expect(flight.energy).toBe(0);
	advance(flight, 180, { ascend: true });
	expect(flight.energy).toBeGreaterThan(0);
	expect(flight.powered).toBe(true);
});

test('jump cancels into a coast while pulling back arrests assault speed', function () {
	const coast = createFlight();
	const brake = createFlight();
	for (const flight of [coast, brake]) advance(flight, 100, { dash: true });
	const reserve = coast.energy;
	advance(coast, 1, { ascend: true });
	advance(coast, 23);
	advance(brake, 24, { moveY: -1 });
	expect(coast.boosting).toBe(false);
	expect(coast.energy).toBe(reserve);
	expect(-coast.velocity.z).toBeGreaterThan(80);
	expect(brake.boosting).toBe(false);
	expect(brake.velocity.length()).toBeLessThan(30);
});

test('a lateral dodge preserves aim and a rejected Quick Boost cannot cancel Assault', function () {
	const flight = createFlight();
	advance(flight, 80, { dash: true });
	advance(flight, 12, { moveX: 1 });
	expect(flight.position.x).toBeGreaterThan(4);
	expect(flight.heading).toBeCloseTo(0);
	advance(flight, 1, { quick: true });
	expect(flight.boosting).toBe(true);
	advance(flight, 60);
	advance(flight, 1, { quick: true, moveX: -1 });
	expect(flight.boosting).toBe(false);
	expect(flight.velocity.x).toBeLessThan(-90);
});
