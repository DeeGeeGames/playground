import { expect, test } from 'bun:test';
import { createGame, step } from '../src/simulation';

test('the opening volley hits the breach in portrait and keeps its aim on rotation', async function () {
	let seed = 141;
	const game = await createGame(function () {
		seed = seed * 16807 % 2147483647;
		return seed / 2147483647;
	});
	const { world, battle } = game;
	try {
		game.resize(390 / 844);
		await world.setScreen('playing', {});
		for (let i = 0; i < 60; i++) world.update(step);
		expect(battle.kills).toBeGreaterThan(0);
		const aimed = battle.hero.target.clone();
		game.resize(844 / 390);
		world.update(step);
		expect(battle.hero.target.distanceTo(aimed)).toBeLessThan(0.001);
	} finally {
		await world.dispose();
	}
});

test('a collapsing rig stops shooting and the next attacker can cross its deck to the reactor', async function () {
	const { world, battle, drones } = await createGame();
	try {
		await world.setScreen('playing', {});
		// Isolate one lane with a shot lined up as the lethal impact arrives.
		const [follower, attacker] = drones().filter(e => e.components.drone.rig === battle.allies[0]);
		if (!follower || !attacker) throw new Error('Missing attack pair');
		const rig = attacker.components.drone.rig;
		battle.nextSpawn = Infinity;
		battle.aim.set(-1, 1);
		rig.hull = 1;
		rig.nextShot = 0;
		follower.components.drone.progress = 0.99;
		attacker.components.drone.progress = 1;
		world.update(step);
		expect(rig.hull).toBe(0);
		expect(world.getEntity(follower.id)).toBeDefined();
		expect(battle.integrity).toBe(100);

		await world.pushScreen('paused', {});
		const before = follower.components.drone.progress;
		world.update(0.1);
		expect(follower.components.drone.progress).toBe(before);
		await world.popScreen();
		for (let i = 0; i < 8 * 60 && battle.integrity === 100; i++) world.update(step);
		expect(battle.integrity).toBeLessThan(100);
		expect(world.getEntity(follower.id)).toBeUndefined();

		await world.pushScreen('paused', {});
		await world.setScreen('playing', {});
		expect(battle.integrity).toBe(100);
		expect(battle.rigs.every(r => r.hull > 0)).toBe(true);
		expect(drones().every(e => battle.allies.includes(e.components.drone.rig))).toBe(true);
	} finally {
		await world.dispose();
	}
});
