import { expect, test } from 'bun:test';
import { BURROW, CLOCK, DEFAULT_SETUP } from '../src/field';
import { SALVAGE } from '../src/salvage';
import { createGame } from '../src/simulation';

const idle = { move: { x: 0, z: 0 }, rocket: false, bomb: false };

test('leaving a burrow open yields salvage that must be flown to and spent before a weapon can fire', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const { session: { salvage, burrows, rig } } = game.read();
		game.step(CLOCK.step, { ...idle, focus: { x: rig.x, z: rig.z - 10 }, rocket: true, bomb: true });
		expect(game.read().drops).toHaveLength(0);
		expect(rig.passEnd).toBe(0);
		game.step(CLOCK.step, { ...idle, focus: 'clear' });
		for (let tick = 2; tick < 660; tick++) game.step(CLOCK.step, idle);
		expect(game.read().caches.length).toBeGreaterThan(0);
		expect(salvage.balance).toBe(0);
		expect(burrows[0]?.health).toBe(BURROW.health);

		for (let tick = 0; tick < 110; tick++) game.step(CLOCK.step, { ...idle, move: { x: 0, z: -1 } });
		for (let tick = 0; tick < 45; tick++) game.step(CLOCK.step, idle);
		const collected = salvage.balance;
		expect(collected).toBeGreaterThanOrEqual(SALVAGE.firstCost);
		expect(burrows[0]?.health).toBe(BURROW.health);

		const aim = { x: rig.x, z: rig.z + 8 };
		game.step(CLOCK.step, { ...idle, focus: aim, rocket: true });
		expect(salvage.unlocked).toEqual({ rocket: true, bomb: false });
		expect(salvage.balance).toBe(collected - SALVAGE.firstCost);
		expect(game.read().drops).toHaveLength(0);
		game.step(CLOCK.step, { ...idle, rocket: true });
		expect(game.read().drops.filter(({ components }) => components.drop.kind === 'rocket')).toHaveLength(5);

		// Start just short of the second installation to check that the first price can't be used twice.
		salvage.balance = SALVAGE.secondCost - 1;
		game.step(CLOCK.step, { ...idle, bomb: true });
		expect(salvage.unlocked.bomb).toBe(false);
		expect(rig.passEnd).toBe(0);
		salvage.balance = SALVAGE.secondCost;
		game.step(CLOCK.step, { ...idle, bomb: true });
		expect(salvage.unlocked.bomb).toBe(true);
		expect(salvage.balance).toBe(0);
		expect(rig.passEnd).toBe(0);
		game.step(CLOCK.step, { ...idle, bomb: true });
		expect(rig.passEnd).toBeGreaterThan(game.read().session.elapsed);
	} finally {
		await game.dispose();
	}
});
