import { expect, test } from 'bun:test';
import { ARSENAL, CLOCK, DEFAULT_SETUP, cannonPitch, rigHeight } from '../src/field';
import type { Point } from '../src/field';
import { createGame } from '../src/simulation';
import type { Game } from '../src/simulation';

const idle = { move: { x: 0, z: 0 }, rocket: false, bomb: false };

const advanceUntilThreeContacts = function (game: Game) {
	for (let tick = 0; tick < 60 * 9 && game.read().enemies.length < 3; tick++) game.step(CLOCK.step, idle);
	const { enemies } = game.read();
	const [first, second, third] = enemies;
	if (!first || !second || !third) throw new Error('Expected at least three emerged attackers');
	return [first, second, third] as const;
};

const expectSalvoAt = function (game: Game, target: Point) {
	const rockets = game.read().drops.map(({ components }) => components.drop).filter(({ kind }) => kind === 'rocket');
	expect(rockets).toHaveLength(5);
	const salvoX = rockets.reduce((sum, rocket) => sum + rocket.x, 0) / rockets.length;
	const salvoZ = rockets.reduce((sum, rocket) => sum + rocket.z, 0) / rockets.length;
	expect(Math.hypot(salvoX - target.x, salvoZ - target.z)).toBeLessThan(1);
};

test('automatic fire prioritizes the defended objective over proximity to the rig and ignores enemies outside fire range', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const [atWall, nearRig, outsideRange] = advanceUntilThreeContacts(game);
		const { session } = game.read();
		session.salvage.unlocked.rocket = true;
		Object.assign(atWall.components.localTransform, { x: 9, y: -4 });
		Object.assign(nearRig.components.localTransform, { x: -15, y: 17 });
		Object.assign(outsideRange.components.localTransform, { x: 54, y: -3 });
		const previousYaw = session.rig.yaw;
		const previous = session.rig.mounts.map(({ yaw, range }) => ({ yaw, range }));
		for (const mount of session.rig.mounts) mount.ticksUntilShot = 0;
		game.step(CLOCK.step, { ...idle, rocket: true });
		expectSalvoAt(game, { x: 9, z: -4 });
		// Face the selected wall threat to the right, rather than the contact behind the rig.
		expect(session.rig.yaw).toBeLessThan(previousYaw);

		const impacts = session.effects.filter((effect) => effect.kind === 'cannon').filter((effect) => effect.born === session.elapsed);
		expect(impacts).toHaveLength(4);
		let widestAngle = 0;
		for (const [index, mount] of session.rig.mounts.entries()) {
			const shot = impacts[index];
			const start = previous[index];
			if (!shot || !start) throw new Error('Expected a shot from each mount');
			expect(shot.auxiliary).toBe(mount.layout.auxiliary);
			expect(mount.range).toBeGreaterThan(start.range);
			expect(Math.abs(mount.yaw - start.yaw)).toBeLessThanOrEqual(ARSENAL.cannon.turnSpeed * CLOCK.step + 1e-9);
			const pitch = cannonPitch(rigHeight(session.elapsed) + mount.layout.height, mount.range);
			const dx = shot.x - shot.fromX;
			const dy = shot.y - shot.fromY;
			const dz = shot.z - shot.fromZ;
			const alongBarrel = (Math.sin(mount.yaw) * dx + Math.cos(mount.yaw) * dz) * Math.cos(pitch) - dy * Math.sin(pitch);
			const angle = Math.acos(alongBarrel / Math.hypot(dx, dy, dz)) * 180 / Math.PI;
			expect(angle).toBeLessThanOrEqual(5 + 1e-9);
			widestAngle = Math.max(widestAngle, angle);
		}
		expect(widestAngle).toBeGreaterThan(2.5);
	} finally {
		await game.dispose();
	}
});

test('a contact closer to the evac lift outranks a contact farther from the floodgate', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const [nearLift, nearWall] = advanceUntilThreeContacts(game);
		const { rig, salvage } = game.read().session;
		salvage.unlocked.rocket = true;
		Object.assign(rig, { x: -12, z: 40 });
		Object.assign(nearLift.components.localTransform, { x: 0, y: 68 });
		Object.assign(nearWall.components.localTransform, { x: -12, y: 8 });
		game.step(CLOCK.step, { ...idle, rocket: true });
		expectSalvoAt(game, { x: 0, z: 68 });
	} finally {
		await game.dispose();
	}
});

test('focus commands survive a short frame, direct every weapon to a point, and toggle back to auto on a repeat pick', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const { session } = game.read();
		session.salvage.unlocked.rocket = true;
		const point = { x: session.rig.x, z: session.rig.z + 4 };
		const previousRanges = session.rig.mounts.map(({ range }) => range);
		game.step(CLOCK.step / 2, { ...idle, focus: point, rocket: true });
		expect(game.read().drops).toHaveLength(0);
		game.step(CLOCK.step / 2, idle);
		expect(session.focus).toEqual(point);
		expectSalvoAt(game, point);
		for (const [index, mount] of session.rig.mounts.entries()) {
			const previous = previousRanges[index];
			if (previous === undefined) throw new Error('Expected a previous mount range');
			expect(mount.range).toBeLessThan(previous);
		}
		game.step(CLOCK.step, { ...idle, focus: { x: 90, z: 18 } });
		expect(session.focus).toEqual(point);
		for (let tick = 0; tick < 30; tick++) game.step(CLOCK.step, idle);
		expect(Math.cos(session.rig.yaw)).toBeCloseTo(1, 4);
		const focusedYaw = session.rig.yaw;
		const rangesBeforeClear = session.rig.mounts.map(({ range }) => range);
		for (const mount of session.rig.mounts) mount.ticksUntilShot = 0;
		game.step(CLOCK.step, { ...idle, focus: { x: point.x + 0.4, z: point.z } });
		expect(session.focus).toBeUndefined();
		expect(session.rig.yaw).toBe(focusedYaw);
		expect(session.rig.mounts.map(({ range }) => range)).toEqual(rangesBeforeClear);
		expect(session.effects.some(({ kind, born }) => kind === 'cannon' && born === session.elapsed)).toBe(false);
	} finally {
		await game.dispose();
	}
});

test('shallow cannon shots can leave the field without a ground impact', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const { session } = game.read();
		for (const mount of session.rig.mounts) mount.range = 120;
		game.step(7 * CLOCK.step, {
			...idle, focus: { x: session.rig.x, z: -12 },
		});
		const misses = session.effects.filter((effect) => effect.kind === 'cannon' && effect.y > ARSENAL.cannon.impactHeight + 0.01);
		expect(misses.length).toBeGreaterThan(0);
		for (const shot of misses) expect(shot.strength).toBe(0);
	} finally {
		await game.dispose();
	}
});

test('the barrels cycle one at a time at 15 rounds per second', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const { session } = game.read();
		const focus = { x: session.rig.x, z: -22 };
		const firingTicks: number[] = [];
		const firingSides: boolean[] = [];
		for (let tick = 0; tick < 32; tick++) {
			game.step(CLOCK.step, tick === 0 ? { ...idle, focus } : idle);
			for (const effect of session.effects) {
				if (effect.kind !== 'cannon' || effect.born !== session.elapsed) continue;
				firingTicks.push(tick);
				firingSides.push(effect.auxiliary);
			}
		}
		expect(firingTicks).toEqual([0, 4, 8, 12, 16, 20, 24, 28]);
		expect(firingSides).toEqual([false, false, true, true, false, false, true, true]);
	} finally {
		await game.dispose();
	}
});
