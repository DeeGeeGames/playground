import { expect, test } from 'bun:test';
import { ARSENAL, CLOCK, DEFAULT_SETUP, START_AIM } from '../src/field';
import { createGame } from '../src/simulation';

test.each([
	{ scenario: 'a clear breach', occupied: false, focusFire: false, mainZ: -12, sideForward: true },
	{ scenario: 'an occupied breach', occupied: true, focusFire: false, mainZ: 0, sideForward: false },
	{ scenario: 'manual focus', occupied: false, focusFire: true, mainZ: -12, sideForward: false },
])('routes the cannon volley with $scenario', async function ({ occupied, focusFire, mainZ, sideForward }) {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const [approaching, nearRig, atGate] = game.read().enemies;
		if (!approaching || !nearRig || !atGate) throw new Error('Expected opening swarm');
		// The closest enemy to the rig is not the closest one to the breach.
		Object.assign(approaching.components.localTransform, { x: 0, y: -12 });
		Object.assign(nearRig.components.localTransform, { x: -15, y: 17 });
		// When clear, this enemy is further along the wall, but not closer to the opening.
		Object.assign(atGate.components.localTransform, occupied ? { x: 6, y: 1 } : { x: 18, y: -3.5 });
		game.step(CLOCK.step, { aim: START_AIM, move: { x: 0, z: 0 }, focusFire, rocket: false, bomb: false });

		const impacts = game.read().session.effects.filter(({ kind }) => kind === 'cannon');
		const main = impacts.filter(({ auxiliary }) => !auxiliary);
		const sides = impacts.filter(({ auxiliary }) => auxiliary);
		// Allow the simulated movement within one tick plus cannon scatter.
		expect(main).toHaveLength(2);
		for (const { z } of main) expect(Math.abs(z - mainZ)).toBeLessThan(ARSENAL.cannon.spread + 0.5);
		expect(sides).toHaveLength(2);
		for (const { z } of sides) expect(z < -6).toBe(sideForward);
		if (focusFire) for (const { z } of sides) expect(z).toBeGreaterThan(8);
	} finally {
		await game.dispose();
	}
});
