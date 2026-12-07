import { expect, test } from 'bun:test';
import { ARSENAL, CLOCK, DEFAULT_SETUP, distanceSquared, mountPitch, rigHeight } from '../src/field';
import type { Point } from '../src/field';
import { upgradeCost } from '../src/salvage';
import { createGame } from '../src/simulation';
import type { Game } from '../src/simulation';
import { aimFrom, createMount } from '../src/weapons';

const idle = { move: { x: 0, z: 0 } };

const advanceUntilThreeContacts = function (game: Game) {
	for (let tick = 0; tick < 60 * 9 && game.read().enemies.length < 3; tick++) game.step(CLOCK.step, idle);
	const { enemies } = game.read();
	const [first, second, third] = enemies;
	if (!first || !second || !third) throw new Error('Expected at least three emerged attackers');
	return [first, second, third] as const;
};

const expectRocketAt = function (game: Game, target: Point) {
	const rockets = game.read().drops.map(({ components }) => components.drop).filter(({ kind }) => kind === 'rocket');
	expect(rockets).toHaveLength(1);
	for (const rocket of rockets) {
		expect(Math.hypot(rocket.x - target.x, rocket.z - target.z)).toBeLessThan(1);
	}
};

test('the starter tracks the top wall threat without turning the hull while a side mount attacks its flank', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const [atWall, nearRig, outsideRange] = advanceUntilThreeContacts(game);
		const { session } = game.read();
		Object.assign(session.rig, { x: -5, z: 2 });
		session.rig.mounts.push(createMount('rocket', 1, session.rig, 0));
		Object.assign(atWall.components.localTransform, { x: 9, y: -4 });
		Object.assign(nearRig.components.localTransform, { x: -10, y: -10 });
		Object.assign(outsideRange.components.localTransform, { x: 54, y: -3 });
		const previousYaw = session.rig.yaw;
		const guns = session.rig.mounts.filter(({ kind }) => kind === 'cannon');
		for (const gun of guns) Object.assign(gun, aimFrom(session.rig, { x: 0, z: 0 }));
		const previous = guns.map(({ yaw, range }) => ({ yaw, range }));
		for (const mount of session.rig.mounts) mount.readyAt = 0;
		game.step(CLOCK.step, idle);
		expectRocketAt(game, { x: -10, z: -10 });
		expect(session.rig.yaw).toBe(previousYaw);

		const impacts = session.effects.filter((effect) => effect.kind === 'cannon').filter((effect) => effect.born === session.elapsed);
		expect(impacts).toHaveLength(1);
		for (const [index, mount] of guns.entries()) {
			const shot = impacts[index];
			const start = previous[index];
			if (!shot || !start) throw new Error('Expected a shot from each mount');
			expect(shot.auxiliary).toBe(mount.x !== 0);
			expect(mount.range).toBeGreaterThan(start.range);
			expect(mount.yaw).toBeGreaterThan(start.yaw);
			expect(Math.abs(mount.yaw - start.yaw)).toBeLessThanOrEqual(ARSENAL.cannon.turnSpeed * CLOCK.step + 1e-9);
			const pitch = mountPitch(rigHeight(session.elapsed) + mount.height, mount.range, ARSENAL.cannon.impactHeight);
			const dx = shot.x - shot.fromX;
			const dy = shot.y - shot.fromY;
			const dz = shot.z - shot.fromZ;
			const alongBarrel = (Math.sin(mount.yaw) * dx + Math.cos(mount.yaw) * dz) * Math.cos(pitch) - dy * Math.sin(pitch);
			const angle = Math.acos(alongBarrel / Math.hypot(dx, dy, dz)) * 180 / Math.PI;
			expect(angle).toBeLessThanOrEqual(5 + 1e-9);
		}
	} finally {
		await game.dispose();
	}
});

test.each([
	{ scenario: 'nearest open breach instead of the solid wall', points: [[10, -7], [-6, -4], [40, 7]], target: { x: 10, z: -7 } },
	{ scenario: 'crossed enemy over an enemy still in the breach', points: [[10, 0], [10, 5], [40, 7]], target: { x: 10, z: 5 } },
	{ scenario: 'crossed enemy nearest the lift over one nearer the wall', points: [[10, 5], [4, 14], [10, 0]], target: { x: 4, z: 14 } },
] as const)('automatic fire selects the $scenario', async function ({ points, target }) {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const contacts = advanceUntilThreeContacts(game);
		const { rig, wall } = game.read().session;
		const breach = wall.sections.find(({ x }) => x === 10);
		if (!breach) throw new Error('Missing wall section for the breach');
		Object.assign(breach, { opening: 4, integrity: 0 });
		wall.revision++;
		Object.assign(rig, { x: 3, z: 3 });
		// Keep the intended target inside the launcher's arc while testing priority.
		rig.facingYaw = aimFrom(rig, target).yaw - Math.PI / 2;
		rig.yaw = rig.facingYaw;
		rig.mounts.push(createMount('rocket', 1, rig, 0));
		for (const [index, [x, z]] of points.entries()) {
			const contact = contacts[index];
			if (!contact) throw new Error('Missing contact');
			Object.assign(contact.components.localTransform, { x, y: z });
		}
		game.step(CLOCK.step, idle);
		expectRocketAt(game, target);
	} finally {
		await game.dispose();
	}
});

test('rear focus survives a short frame and reaches a side mount only once the player turns its arc toward it', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const { session } = game.read();
		session.rig.mounts.push(createMount('rocket', 1, session.rig, 0));
		const point = { x: session.rig.x, z: session.rig.z + 9 };
		const [gun, launcher] = session.rig.mounts;
		if (!gun || !launcher) throw new Error('Expected the starter and side mount');
		const gunRange = gun.range;
		const launcherRange = launcher.range;
		game.step(CLOCK.step / 2, { ...idle, focus: point });
		expect(game.read().drops).toHaveLength(0);
		game.step(CLOCK.step / 2, idle);
		expect(session.focus).toEqual(point);
		expect(game.read().drops).toHaveLength(0);
		expect(session.effects.some((effect) => effect.kind === 'cannon' && effect.born === session.elapsed && !effect.auxiliary)).toBe(true);
		expect(gun.range).toBeLessThan(gunRange);
		expect(launcher.range).toBe(launcherRange);
		game.step(CLOCK.step, { ...idle, focus: { x: 90, z: 18 }, facing: { x: -1, z: 0 } });
		expect(session.focus).toEqual(point);
		for (let tick = 0; tick < 12 && game.read().drops.length === 0; tick++) game.step(CLOCK.step, idle);
		expectRocketAt(game, point);
		// Even after release, the hull settles toward the commanded heading, not the locked target.
		for (let tick = 0; tick < 60; tick++) game.step(CLOCK.step, idle);
		expect(Math.sin(session.rig.yaw)).toBeCloseTo(-1, 6);
		const focusedYaw = session.rig.yaw;
		const rangesBeforeClear = session.rig.mounts.map(({ range }) => range);
		for (const mount of session.rig.mounts) mount.readyAt = 0;
		game.step(CLOCK.step, { ...idle, focus: { x: point.x + 0.4, z: point.z } });
		expect(session.focus).toBeUndefined();
		expect(session.rig.yaw).toBeCloseTo(focusedYaw, 5);
		expect(session.rig.mounts.map(({ range }) => range)).toEqual(rangesBeforeClear);
		expect(session.effects.some(({ kind, born }) => kind === 'cannon' && born === session.elapsed)).toBe(false);
	} finally {
		await game.dispose();
	}
});

test('both side launchers independently cover their flanks when the focus point is inboard', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const contacts = advanceUntilThreeContacts(game);
		const { rig } = game.read().session;
		Object.assign(rig, { x: 0, z: 15 });
		rig.mounts.push(createMount('rocket', 1, rig, 0), createMount('rocket', 2, rig, 0));
		for (const [index, { components: { swarm, localTransform } }] of contacts.entries()) {
			Object.assign(localTransform, { x: (index - 1) * 11, y: index === 1 ? 9 : 5 });
			swarm.speed = 0;
		}
		game.step(CLOCK.step, { ...idle, focus: { x: 0, z: 9 } });
		const rockets = game.read().drops.map(({ components }) => components.drop).filter(({ kind }) => kind === 'rocket');
		expect(rockets).toHaveLength(2);
		for (const x of [-11, 11]) {
			const rocket = rockets.find((drop) => Math.sign(drop.fromX) === Math.sign(x));
			if (!rocket) throw new Error('Expected a rocket from each wing');
			expect(rocket.x).toBeCloseTo(x, 1);
			expect(rocket.z).toBeCloseTo(5, 1);
			expect(rocket.burrowDamage).toBe(0);
		}
	} finally {
		await game.dispose();
	}
});

test('a side launcher includes 105 degrees from outward aim but stops the volley just past the arc edge', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const { rig, salvage } = game.read().session;
		rig.yaw = 0;
		rig.facingYaw = rig.yaw;
		const rocket = createMount('rocket', 1, rig, 0);
		if (rocket.kind !== 'rocket') throw new Error('Expected a rocket launcher');
		rig.mounts.push(rocket);
		salvage.ranks.rocketCount = 1;
		const focus = { x: rig.x, z: rig.z + rocket.x / Math.tan(Math.PI / 12) };
		game.step(CLOCK.step, { ...idle, focus });
		expect(game.read().drops.filter(({ components: { drop } }) => drop.kind === 'rocket')).toHaveLength(1);
		const readyAt = rocket.readyAt;
		// Move the ship so the point shifts from 105 to 106 degrees off the mount's outward direction.
		rig.z = focus.z - rocket.x / Math.tan(16 * Math.PI / 180);
		for (let tick = 0; tick < 9; tick++) game.step(CLOCK.step, idle);
		expect(game.read().drops.filter(({ components: { drop } }) => drop.kind === 'rocket')).toHaveLength(1);
		expect(rocket.readyAt).toBe(readyAt);
	} finally {
		await game.dispose();
	}
});

test('shallow cannon shots can leave the field without a ground impact', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const { session } = game.read();
		for (const mount of session.rig.mounts) mount.range = 360;
		game.step(7 * CLOCK.step, {
			...idle, focus: { x: session.rig.x, z: session.rig.z - 18 },
		});
		const misses = session.effects.filter((effect) => effect.kind === 'cannon' && effect.y > ARSENAL.cannon.impactHeight + 0.01);
		expect(misses.length).toBeGreaterThan(0);
		for (const shot of misses) expect(shot.strength).toBe(0);
	} finally {
		await game.dispose();
	}
});

test('laser damage follows the sweeping endpoint, and width admits nearby targets but not enemies along the beam', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const { session } = game.read();
		const { rig, salvage } = session;
		for (const mount of rig.mounts) mount.readyAt = Infinity;
		const [primary, neighbor, intervening] = advanceUntilThreeContacts(game);
		const target = { x: rig.x + 4, z: rig.z + 19 };
		const previous = { x: rig.x + 15, z: rig.z + 10 };
		rig.yaw = aimFrom(rig, target).yaw;
		rig.facingYaw = rig.yaw;
		const laser = createMount('laser', 1, rig, 0);
		rig.mounts.push(laser);
		const mountAim = aimFrom({
			x: rig.x + Math.cos(rig.yaw) * laser.x, z: rig.z - Math.sin(rig.yaw) * laser.x,
		}, previous);
		Object.assign(laser, mountAim);
		for (const [enemy, x, z] of [
			[primary, target.x, target.z],
			[neighbor, target.x - 1.48, target.z],
			[intervening, target.x + 0.2, target.z - 9],
		] as const) {
			Object.assign(enemy.components.localTransform, { x, y: z });
			Object.assign(enemy.components.swarm, { speed: 0, size: 0.76, health: 2 });
			if (enemy.components.circleCollider) enemy.components.circleCollider.radius = 0.65;
		}
		game.step(CLOCK.step, { ...idle, focus: target });
		expect(laser.beam).toBeDefined();
		expect(Math.abs(laser.yaw - mountAim.yaw)).toBeCloseTo(ARSENAL.laser.turnSpeed * CLOCK.step, 6);
		expect(primary.components.swarm.health).toBe(2);
		for (let i = 0; i < 60 && primary.components.swarm.health === 2; i++) game.step(CLOCK.step, idle);
		expect(primary.components.swarm.health).toBeLessThan(2);
		expect(neighbor.components.swarm.health).toBe(2);
		expect(intervening.components.swarm.health).toBe(2);

		salvage.ranks.laserRadius = 1;
		salvage.ranks.laserPower = 1;
		let previousHealth = primary.components.swarm.health;
		for (let i = 0; i < 6 && neighbor.components.swarm.health === 2; i++) {
			previousHealth = primary.components.swarm.health;
			game.step(CLOCK.step, idle);
		}
		expect(neighbor.components.swarm.health).toBeLessThan(2);
		expect(previousHealth - primary.components.swarm.health).toBeCloseTo(ARSENAL.laser.damagePerSecond * 1.35 * CLOCK.step, 7);
		expect(intervening.components.swarm.health).toBe(2);
	} finally {
		await game.dispose();
	}
});

test('laser sweeps leave ground burns that outlive firing and last longer with damage upgrades', async function () {
	for (const rank of [0, 1]) {
		const game = await createGame(DEFAULT_SETUP);
		try {
			const { rig, laserBurns, salvage } = game.read().session;
			const start = { x: rig.x, z: rig.z - 14 };
			const end = { x: rig.x + 12, z: rig.z - 8 };
			const laser = createMount('laser', 0, rig, 0);
			Object.assign(laser, aimFrom(rig, start));
			rig.mounts.push(laser);
			salvage.ranks.laserPower = rank;

			game.step(CLOCK.step, { ...idle, focus: start });
			expect(laserBurns.size).toBe(1);
			game.step(CLOCK.step, { ...idle, focus: end });
			for (let tick = 0; tick < 36; tick++) game.step(CLOCK.step, idle);
			expect(laserBurns.size).toBeGreaterThan(10);
			expect([...laserBurns.values()].some((spot) => distanceSquared(spot, start) < 1)).toBe(true);
			expect([...laserBurns.values()].some((spot) => distanceSquared(spot, end) < 1)).toBe(true);

			game.step(CLOCK.step, { ...idle, focus: 'clear' });
			expect(laser.beam).toBeUndefined();
			expect(laserBurns.size).toBeGreaterThan(10);
			for (let tick = 0; tick < 155; tick++) game.step(CLOCK.step, idle);
			expect(laserBurns.size > 0).toBe(rank === 1);
			for (let tick = 0; tick < 60; tick++) game.step(CLOCK.step, idle);
			expect(laserBurns.size).toBe(0);
		} finally {
			await game.dispose();
		}
	}
});

test('upgraded launchers fire sequential volleys without changing their cooldown', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const { session } = game.read();
		const { rig, salvage } = session;
		const launcher = createMount('rocket', 1, rig, 0);
		rig.mounts.push(launcher);
		const target = { x: rig.x, z: rig.z - 20 };
		const rockets = function () {
			return game.read().drops.map(({ components: { drop } }) => drop).filter(({ kind }) => kind === 'rocket');
		};
		game.step(CLOCK.step, { ...idle, focus: target });
		expectRocketAt(game, target);
		expect(rockets()[0]?.radius).toBe(ARSENAL.rocket.radius);
		const firstReady = launcher.readyAt;
		expect(firstReady - session.elapsed).toBe(ARSENAL.rocket.cooldown);
		while (session.elapsed + CLOCK.step < firstReady - 1e-8) {
			game.step(CLOCK.step, idle);
			expect(launcher.readyAt).toBe(firstReady);
		}
		Object.assign(salvage.ranks, { rocketRate: 1, rocketRadius: 1, rocketCount: 1 });
		game.step(CLOCK.step, idle);
		expect(launcher.readyAt - session.elapsed).toBeCloseTo(3.6, 7);
		const [first] = rockets();
		expect(rockets()).toHaveLength(1);
		if (!first) throw new Error('Missing the first rocket');
		expect(first.departure).toBe(session.elapsed);
		const cooldownEnd = launcher.readyAt;
		const right = { ...idle, move: { x: 1, z: 0 } };
		for (let tick = 1; tick < 9; tick++) {
			game.step(CLOCK.step, right);
			expect(rockets()).toEqual([first]);
		}
		game.step(CLOCK.step, right);
		const volley = rockets();
		expect(volley).toHaveLength(2);
		const second = volley.find(({ departure }) => departure > first.departure);
		if (!second) throw new Error('Missing the follow-up rocket');
		expect(second.departure - first.departure).toBeCloseTo(0.15, 7);
		expect(second.fromX).toBeGreaterThan(first.fromX + 1);
		expect(volley.every(({ radius }) => radius === ARSENAL.rocket.radius + 1.25)).toBe(true);
		expect(launcher.readyAt).toBe(cooldownEnd);
		for (let i = 0; i < 90 && rockets().length; i++) game.step(CLOCK.step, idle);
		const impacts = session.effects.filter(({ kind, strength }) => kind === 'rocket' && strength === ARSENAL.rocket.radius + 1.25);
		expect(impacts).toHaveLength(2);
		expect(new Set(impacts.map(({ born }) => born)).size).toBe(2);
	} finally {
		await game.dispose();
	}
});

test.each([[0, false], [1, true]] as const)('gun power rank %i determines whether one hit stops a tougher contact', async function (rank, gone) {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const { session } = game.read();
		const { rig, salvage } = session;
		const [gun] = rig.mounts;
		if (!gun) throw new Error('Missing the starter gun');
		gun.readyAt = Infinity;
		const [contact, other, farther] = advanceUntilThreeContacts(game);
		const target = { x: rig.x, z: rig.z + 9 };
		Object.assign(contact.components.localTransform, { x: target.x, y: target.z });
		Object.assign(contact.components.swarm, { speed: 0, health: 1.5 });
		other.components.swarm.gone = true;
		farther.components.swarm.gone = true;
		Object.assign(gun, aimFrom(rig, target), { readyAt: 0 });
		salvage.ranks.cannonPower = rank;
		game.step(CLOCK.step, { ...idle, focus: target });
		expect(contact.components.swarm.gone).toBe(gone);
		expect(contact.components.swarm.health).toBe(gone ? 0 : 0.5);
	} finally {
		await game.dispose();
	}
});

test.each([
	[0, [0, 16, 32, 48]],
	[1, [0, 13, 26, 39, 52]],
] as const)('fire-rate rank %i changes the starting gun cadence', async function (rank, expectedTicks) {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const { session } = game.read();
		const focus = { x: session.rig.x, z: session.rig.z - 18 };
		const firingTicks: number[] = [];
		session.salvage.ranks.cannonRate = rank;
		for (let tick = 0; tick < 60; tick++) {
			game.step(CLOCK.step, tick === 0 ? { ...idle, focus } : idle);
			for (const effect of session.effects) {
				if (effect.kind !== 'cannon' || effect.born !== session.elapsed) continue;
				firingTicks.push(tick);
			}
		}
		expect(firingTicks).toEqual([...expectedTicks]);
	} finally {
		await game.dispose();
	}
});

test('drafted weapon range stacks and extends both automatic targeting and manual focus', async function () {
	const game = await createGame(DEFAULT_SETUP, () => 0.82);
	try {
		const [contact, other, farther] = advanceUntilThreeContacts(game);
		const { session } = game.read();
		const { rig, salvage } = session;
		const target = { x: rig.x, z: rig.z + 24 };
		rig.yaw = -Math.PI / 2;
		rig.facingYaw = rig.yaw;
		Object.assign(contact.components.localTransform, { x: target.x, y: target.z });
		contact.components.swarm.speed = 0;
		other.components.swarm.gone = true;
		farther.components.swarm.gone = true;
		rig.mounts.push(createMount('rocket', 1, rig, 0));

		game.step(CLOCK.step, { ...idle, focus: target });
		expect(session.focus).toBeUndefined();
		expect(game.read().drops).toHaveLength(0);
		salvage.balance += upgradeCost(salvage.level);
		game.step(CLOCK.step, idle);
		expect(game.chooseUpgrade('weaponRange')).toBe(true);
		game.step(CLOCK.step, idle);
		expectRocketAt(game, target);

		const fartherFocus = { x: rig.x, z: rig.z + 29 };
		game.step(CLOCK.step, { ...idle, focus: fartherFocus });
		expect(session.focus).toBeUndefined();
		salvage.balance += upgradeCost(salvage.level);
		game.step(CLOCK.step, idle);
		expect(game.chooseUpgrade('weaponRange')).toBe(true);
		game.step(CLOCK.step, { ...idle, focus: fartherFocus });
		expect(session.focus).toEqual(fartherFocus);
	} finally {
		await game.dispose();
	}
});
