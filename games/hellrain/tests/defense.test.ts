import { expect, test } from 'bun:test';
import { createGame, delay, step } from '../src/simulation';

test('a released sweep stays on the pass while the ship turns to fire on the route', async function () {
	const game = await createGame(() => {});
	const { battle, world, sight } = game;
	try {
		await world.setScreen('playing', {});
		const start = { x: -16, z: -46 };
		const finish = { x: 16, z: -46 };
		const route = { x: 22, z: 17 };
		sight.project(start, battle.aim);
		game.beginTrace();
		for (let i = 1; i <= 35; i++) {
			sight.project({ x: -16 + i * 32 / 36, z: -46 + Math.sin(i / 36 * Math.PI) * 8 }, battle.aim);
			world.update(step);
		}
		// Release and redirect in the same frame. No simulation step may
		// append a point from the new target to the already armed sweep.
		sight.project(finish, battle.aim);
		game.endTrace();
		sight.project(route, battle.aim);
		const points = battle.sweep?.points.map(p => ({ ...p })) ?? [];
		expect(points.length).toBeGreaterThan(4);
		expect(points[0]?.x).toBeCloseTo(start.x);
		expect(points.at(-1)?.x).toBeCloseTo(finish.x);
		expect(Math.max(...points.map(p => p.z))).toBeGreaterThan(-40);

		battle.move.set(1, 0);
		battle.boost = true;
		for (let i = 0; i < 30; i++) world.update(step);
		battle.move.set(0, 0);
		await world.pushScreen('paused', {});
		const paused = battle.time;
		world.update(0.1);
		expect(battle.time).toBe(paused);
		game.resize(4 / 3);
		await world.popScreen();
		for (let i = 30; i < delay / step - 1; i++) world.update(step);
		expect(battle.ship.x).toBeGreaterThan(20);
		expect(battle.bursts.some(b => b.kind === 'barrage')).toBe(false);
		sight.project(route, battle.aim);
		battle.missile = battle.bomb = true;
		const strikes = [];
		for (let i = 0; i < 75; i++) {
			world.update(step);
			for (const burst of battle.bursts) {
				if (burst.kind === 'barrage' && burst.time === battle.time) strikes.push({ x: burst.x, z: burst.z });
			}
		}
		expect(strikes).toEqual(points);
		expect(battle.bursts.some(b => b.kind === 'primary' && b.z > 16)).toBe(true);
		expect(battle.bursts.some(b => b.kind === 'missile')).toBe(true);
		expect(battle.bursts.some(b => b.kind === 'bomb')).toBe(true);
		game.beginTrace();
		expect(battle.sweep).toBeNull();
	} finally {
		await world.dispose();
	}
});

test('delayed fire clears a refilled lane without letting a pending strike survive a restart', async function () {
	const game = await createGame(() => {});
	const { battle, world, sight } = game;
	try {
		await world.setScreen('playing', {});
		for (const enemy of game.enemies()) world.removeEntity(enemy.id);
		battle.nextSpawn = Infinity;
		sight.project({ x: 0, z: -48 }, battle.aim);
		game.beginTrace();
		game.endTrace();
		sight.project({ x: 0, z: 0 }, battle.aim);
		world.update(step);
		const refill = world.spawn({ runner: { x: 0, z: -61, speed: 7, rush: false, seed: 0, lane: 0 } }, { scope: 'playing' });
		for (let i = 1; i < delay / step - 1; i++) world.update(step);
		expect(world.getEntity(refill.id)).toBeDefined();
		world.update(step);
		expect(world.getEntity(refill.id)).toBeUndefined();
		expect(battle.kills).toBe(1);
		await world.pushScreen('paused', {});
		await world.setScreen('playing', {});
		expect(battle.sweep).toBeNull();
		expect(battle.kills).toBe(0);
		expect(battle.integrity).toBe(100);
	} finally {
		await world.dispose();
	}
});
