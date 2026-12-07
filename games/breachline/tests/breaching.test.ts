import { expect, test } from 'bun:test';
import { burrowPhase } from '../src/burrows';
import { CLOCK, DEFAULT_SETUP, FIELD, WALL } from '../src/field';
import { createGame } from '../src/simulation';
import type { Game } from '../src/simulation';

const idle = { aim: { x: 0, z: -20 }, move: { x: 0, z: 0 }, rocket: false, bomb: false };

const arrangeAttack = function (game: Game) {
	const { session } = game.read();
	for (const mount of session.rig.mounts) mount.ticksUntilShot = 100000;
	for (let tick = 0; tick < 60 * 16 && game.read().enemies.length < 24; tick++) {
		game.step(CLOCK.step, idle);
		for (const [index, { components: { swarm, localTransform } }] of game.read().enemies.entries()) {
			if (swarm.gone) continue;
			swarm.gone = true;
			Object.assign(localTransform, { x: -130 + index * 3, y: -140 });
		}
	}
	const { enemies } = game.read();
	if (enemies.length < 24) throw new Error('Expected at least 24 emerged attackers');
	const attackers = enemies.slice(0, 24);
	for (const [index, { components: { swarm, localTransform } }] of attackers.entries()) {
		const x = 42 + (index % 3 - 1) * 2.5;
		Object.assign(localTransform, { x, y: -4.2 - Math.floor(index / 3) * 2.5 });
		swarm.gone = false;
		swarm.lane = x / FIELD.spawnHalfWidth;
		swarm.targetSection = Math.floor((x + FIELD.halfWidth) / WALL.sectionWidth);
		swarm.retargetAt = 0;
	}
	return attackers;
};

test('a warned burrow starts empty and releases only a steady stream outside the intact floodgate', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const { session } = game.read();
		const [burrow] = session.burrows;
		if (!burrow) throw new Error('Expected a first burrow');
		expect(burrowPhase(burrow, 0)).toBe('warning');
		while (session.elapsed < burrow.opensAt - 0.1) game.step(CLOCK.step, idle);
		expect(game.read().enemies).toHaveLength(0);
		expect(burrowPhase(burrow, session.elapsed)).toBe('warning');
		const firstDepartures = new Map<number, number>();
		while (session.elapsed < burrow.opensAt + 2) {
			game.step(CLOCK.step, idle);
			for (const { id, components: { localTransform } } of game.read().enemies) {
				if (firstDepartures.has(id)) continue;
				expect(burrowPhase(burrow, session.elapsed)).toBe('open');
				expect(Math.hypot(localTransform.x - burrow.point.x, localTransform.y - burrow.point.z)).toBeLessThan(4);
				expect(localTransform.y).toBeLessThan(-FIELD.wallDepth / 2);
				expect([...firstDepartures.values()].at(-1)).not.toBe(session.elapsed);
				firstDepartures.set(id, session.elapsed);
			}
		}
		expect(firstDepartures.size).toBeGreaterThan(3);
		expect(firstDepartures.size).toBeLessThanOrEqual(10);
		expect(session.wall.sections.every(({ integrity, opening }) => integrity === 1 && opening === 0)).toBe(true);
	} finally {
		await game.dispose();
	}
});

test('focused impacts collapse an open burrow, cutting off only its future reinforcements', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const { session } = game.read();
		const [first, second] = session.burrows;
		if (!first || !second) throw new Error('Expected two burrows');
		Object.assign(session.rig, { x: first.point.x, z: first.point.z + 25 });
		const aim = { ...idle, aim: first.point };
		const initialHealth = first.health;
		game.step(CLOCK.step, { ...aim, focus: first.point });
		while (session.elapsed < first.opensAt - 0.1) game.step(CLOCK.step, aim);
		expect(burrowPhase(first, session.elapsed)).toBe('warning');
		expect(first.health).toBe(initialHealth);

		session.rig.z = first.point.z - 60;
		game.step(CLOCK.step, { ...aim, focus: 'clear' });
		while (session.elapsed < first.opensAt + 5) game.step(CLOCK.step, aim);
		expect(game.read().enemies.length).toBeGreaterThan(0);
		session.rig.z = first.point.z - 28;
		game.step(CLOCK.step, { ...aim, focus: first.point });
		while (session.elapsed < first.opensAt + 10 && first.collapsedAt === undefined) game.step(CLOCK.step, aim);
		const collapsedAt = first.collapsedAt;
		if (collapsedAt === undefined) throw new Error('Focused cannons did not collapse the burrow');
		expect(burrowPhase(first, session.elapsed)).toBe('collapsed');
		expect(session.focus).toBeUndefined();
		expect(game.read().enemies.length).toBeGreaterThan(0);

		while (session.elapsed < second.opensAt - CLOCK.step) {
			game.step(CLOCK.step, aim);
			expect(game.read().enemies.every(({ components: { swarm } }) => swarm.emergedAt <= collapsedAt)).toBe(true);
		}
		while (session.elapsed < second.opensAt + 2) game.step(CLOCK.step, aim);
		expect(burrowPhase(second, session.elapsed)).toBe('open');
		expect(game.read().enemies.some(({ components: { swarm } }) => swarm.emergedAt > second.opensAt)).toBe(true);
		expect(burrowPhase(first, first.sealsAt + 1)).toBe('collapsed');
	} finally {
		await game.dispose();
	}
});

test('an intact wall takes damage before a small breach forms, queues traffic, and widens under attack', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const attackers = arrangeAttack(game);
		const { session } = game.read();
		expect(session.wall.sections.every(({ integrity, opening }) => integrity === 1 && opening === 0)).toBe(true);
		for (let tick = 0; tick < 120; tick++) game.step(CLOCK.step, idle);
		expect(session.wall.sections.some(({ integrity }) => integrity < 1)).toBe(true);
		expect(session.wall.sections.every(({ opening }) => opening === 0)).toBe(true);

		let firstBreachAt: number | undefined;
		let firstSection: (typeof session.wall.sections)[number] | undefined;
		let escapedIntactWall = false;
		let crossedInFirstSecond = 0;
		const crossed = new Set<number>();
		for (let tick = 0; tick < 60 * 28; tick++) {
			game.step(CLOCK.step, idle);
			const breached = session.wall.sections.find(({ opening }) => opening > 0);
			if (!breached) {
				// Crowd pressure must not push an attacker through an intact wall.
				escapedIntactWall ||= attackers.some(({ components }) => components.localTransform.y >= 0);
			} else if (firstBreachAt === undefined) {
				firstBreachAt = session.elapsed;
				firstSection = breached;
				expect(breached.opening).toBe(WALL.firstOpening);
			}
			for (const { id, components } of attackers) {
				if (components.localTransform.y > FIELD.wallDepth / 2 + 1.2) crossed.add(id);
			}
			if (firstBreachAt !== undefined && session.elapsed - firstBreachAt <= 1) crossedInFirstSecond = crossed.size;
			if (firstBreachAt !== undefined && session.elapsed - firstBreachAt >= 4) break;
		}
		expect(firstBreachAt).toBeDefined();
		expect(escapedIntactWall).toBe(false);
		expect(crossedInFirstSecond).toBeLessThan(4);
		expect(firstSection?.opening).toBeGreaterThan(WALL.firstOpening);
		expect(crossed.size).toBeGreaterThan(0);
		expect(crossed.size).toBeLessThan(attackers.length);
		expect(attackers.some(({ components }) => components.localTransform.y < -FIELD.wallDepth / 2)).toBe(true);
	} finally {
		await game.dispose();
	}
});

test('attackers converge on a damaged section and remain separate while squeezing through it', async function () {
	const game = await createGame(DEFAULT_SETUP);
	try {
		const attackers = arrangeAttack(game);
		const { session } = game.read();
		const weakIndex = session.wall.sections.findIndex(({ x }) => x === 42);
		const section = session.wall.sections[weakIndex];
		if (!section) throw new Error('Expected a section away from the old central gap');
		section.integrity = 0.05;
		for (let tick = 0; tick < 60; tick++) game.step(CLOCK.step, idle);
		expect(attackers.filter(({ components }) => components.swarm.targetSection === weakIndex).length).toBeGreaterThan(18);
		for (let tick = 0; tick < 120; tick++) game.step(CLOCK.step, idle);
		expect(section.opening).toBeGreaterThanOrEqual(WALL.firstOpening);
		let occupants = 0;
		for (const [index, a] of attackers.entries()) {
			const pa = a.components.localTransform;
			const radiusA = a.components.circleCollider?.radius;
			if (radiusA === undefined) throw new Error('Expected a physical attacker');
			if (Math.abs(pa.y) < FIELD.wallDepth / 2) {
				occupants++;
				expect(Math.abs(pa.x - section.x) + radiusA).toBeLessThanOrEqual(section.opening / 2 + 0.15);
			}
			for (const b of attackers.slice(index + 1)) {
				const pb = b.components.localTransform;
				const radiusB = b.components.circleCollider?.radius;
				if (radiusB === undefined) throw new Error('Expected a physical attacker');
				const diameter = radiusA + radiusB;
				// Allow the small contact penetration of the arcade solver, but reject stacked bodies.
				expect(Math.hypot(pa.x - pb.x, pa.y - pb.y)).toBeGreaterThan(diameter * 0.75);
			}
		}
		expect(occupants).toBeGreaterThan(0);
		expect(occupants).toBeLessThan(5);
	} finally {
		await game.dispose();
	}
});
