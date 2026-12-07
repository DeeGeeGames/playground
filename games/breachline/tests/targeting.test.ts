import { expect, test } from 'bun:test';
import { ARSENAL, CLOCK, DEFAULT_SETUP, WALL, cannonPitch, rigHeight } from '../src/field';
import { createGame } from '../src/simulation';
import type { Game } from '../src/simulation';

const openCentralBreach = function (game: Game) {
	for (const section of game.read().session.wall.sections) {
		if (Math.abs(section.x) >= WALL.sectionWidth) continue;
		section.integrity = 0;
		section.opening = WALL.sectionWidth;
	}
};

test.each([
	{ scenario: 'a clear breach', occupied: false, focusFire: false, mainRange: 1, sideRange: 1 },
	{ scenario: 'an occupied breach', occupied: true, focusFire: false, mainRange: 0, sideRange: 0 },
	{ scenario: 'manual focus', occupied: false, focusFire: true, mainRange: 1, sideRange: -1 },
])('sweeps the cannons and launches rockets at the side guns’ target with $scenario', async function ({ occupied, focusFire, mainRange, sideRange }) {
	const game = await createGame(DEFAULT_SETUP);
	try {
		openCentralBreach(game);
		const { enemies, session } = game.read();
		const { rig } = session;
		const [approaching, nearRig, atGate] = enemies;
		if (!approaching || !nearRig || !atGate) throw new Error('Expected opening swarm');
		// The closest enemy to the rig is not the closest one to the breach.
		Object.assign(approaching.components.localTransform, { x: 0, y: -12 });
		Object.assign(nearRig.components.localTransform, { x: -15, y: 17 });
		// When clear, this enemy is nearer to the rig than the approach target, but further from the opening.
		Object.assign(atGate.components.localTransform, occupied ? { x: 0, y: 1 } : { x: -14, y: -3.5 });
		const previous = rig.mounts.map(({ yaw, range }) => ({ yaw, range }));
		// Compare every barrel against the same target layout before shots or movement change it.
		for (const mount of rig.mounts) mount.ticksUntilShot = 0;
		game.step(CLOCK.step, { aim: { x: rig.x, z: -22 }, move: { x: 0, z: 0 }, focusFire, rocket: true, bomb: false });
		const rockets = game.read().drops.map(({ components }) => components.drop).filter(({ kind }) => kind === 'rocket');
		expect(rockets).toHaveLength(5);
		const target = focusFire ? { x: -15, z: 17 } : { x: 0, z: occupied ? 0 : -12 };
		const salvoX = rockets.reduce((sum, rocket) => sum + rocket.x, 0) / rockets.length;
		const salvoZ = rockets.reduce((sum, rocket) => sum + rocket.z, 0) / rockets.length;
		expect(Math.hypot(salvoX - target.x, salvoZ - target.z)).toBeLessThan(1);

		const impacts = session.effects.filter((effect) => effect.kind === 'cannon');
		expect(impacts).toHaveLength(4);
		let widestAngle = 0;
		for (const [index, mount] of rig.mounts.entries()) {
			const shot = impacts[index];
			const start = previous[index];
			if (!shot || !start) throw new Error('Expected a shot from each mount');
			expect(shot.auxiliary).toBe(mount.layout.auxiliary);
			const rangeDirection = shot.auxiliary ? sideRange : mainRange;
			expect(Math.sign(mount.range - start.range)).toBe(rangeDirection);
			expect(Math.abs(mount.yaw - start.yaw)).toBeLessThanOrEqual(ARSENAL.cannon.turnSpeed * CLOCK.step + 1e-9);
			// Reconstruct the center of aim from the muzzle without using the scattered impact.
			const pitch = cannonPitch(rigHeight(session.elapsed) + mount.layout.height, mount.range);
			const toGround = (shot.fromY - ARSENAL.cannon.impactHeight) / Math.tan(pitch);
			const aimX = shot.fromX + Math.sin(mount.yaw) * toGround;
			const aimZ = shot.fromZ + Math.cos(mount.yaw) * toGround;
			expect(Math.hypot(aimX, aimZ)).toBeLessThan(1.2);
			const dx = shot.x - shot.fromX;
			const dy = shot.y - shot.fromY;
			const dz = shot.z - shot.fromZ;
			const alongBarrel = (Math.sin(mount.yaw) * dx + Math.cos(mount.yaw) * dz) * Math.cos(pitch) - dy * Math.sin(pitch);
			const angle = Math.acos(alongBarrel / Math.hypot(dx, dy, dz)) * 180 / Math.PI;
			expect(angle).toBeLessThanOrEqual(5 + 1e-9);
			widestAngle = Math.max(widestAngle, angle);
		}
		// A 5° arc off center is not a 5° cone measured edge to edge.
		expect(widestAngle).toBeGreaterThan(2.5);
		expect(approaching.components.swarm.gone).toBe(false);
		expect(nearRig.components.swarm.gone).toBe(false);
		expect(atGate.components.swarm.gone).toBe(occupied);
	} finally {
		await game.dispose();
	}
});

test('releasing focus before the next simulation tick preserves the rocket press target', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		openCentralBreach(game);
		const { enemies, session } = game.read();
		const [atGate, nearRig] = enemies;
		if (!atGate || !nearRig) throw new Error('Expected opening swarm');
		Object.assign(atGate.components.localTransform, { x: 0, y: 1 });
		Object.assign(nearRig.components.localTransform, { x: -15, y: 17 });
		const action = { aim: { x: -15, z: -22 }, move: { x: 0, z: 0 }, focusFire: true, rocket: true, bomb: false };
		game.step(CLOCK.step / 2, action);
		expect(game.read().drops).toHaveLength(0);
		game.step(CLOCK.step / 2, { ...action, focusFire: false, rocket: false });
		const rockets = game.read().drops.map(({ components }) => components.drop).filter(({ kind }) => kind === 'rocket');
		expect(rockets).toHaveLength(5);
		for (const rocket of rockets) expect(Math.abs(rocket.z - 17)).toBeLessThan(4);
		// The side guns honor the release even though the buffered rockets still target the enemy.
		for (const { layout, range } of session.rig.mounts) {
			if (layout.auxiliary) expect(range).toBeCloseTo(Math.hypot(15 + layout.x, 18), 6);
		}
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
			aim: { x: session.rig.x, z: -22 }, move: { x: 0, z: 0 }, focusFire: false, rocket: false, bomb: false,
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
		const aim = { x: session.rig.x, z: -22 };
		const firingTicks: number[] = [];
		const firingSides: boolean[] = [];
		for (let tick = 0; tick < 32; tick++) {
			game.step(CLOCK.step, { aim, move: { x: 0, z: 0 }, focusFire: false, rocket: false, bomb: false });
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
