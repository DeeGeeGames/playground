import { expect, test } from 'bun:test';
import { ARSENAL, BURROW, CLOCK, DEFAULT_SETUP } from '../src/field';
import type { Point } from '../src/field';
import { SALVAGE, upgradeCost } from '../src/salvage';
import type { UpgradeId } from '../src/salvage';
import { createGame } from '../src/simulation';

const idle = { move: { x: 0, z: 0 } };

test('salvage in the field earns a paused draft, and redeploy starts with only the original gun', async function () {
	const game = await createGame(DEFAULT_SETUP, () => 0);
	try {
		const { session } = game.read();
		const { rig, salvage, burrows } = session;
		expect(rig.mounts.map(({ kind, x }) => [kind, x])).toEqual([['cannon', 0]]);
		game.step(CLOCK.step, idle);
		expect(game.read().drops).toHaveLength(0);
		rig.z = -12;
		for (let tick = 0; tick < 660; tick++) game.step(CLOCK.step, idle);
		expect(game.read().caches.length).toBeGreaterThan(0);
		expect(salvage.balance).toBe(0);
		expect(burrows[0]?.health).toBe(BURROW.health);

		for (let tick = 0; tick < 60 * 26 && !salvage.offers.length; tick++) {
			let nearest: Point | undefined;
			let best = Infinity;
			for (const { components: { salvageCache } } of game.read().caches) {
				const distance = Math.hypot(salvageCache.x - rig.x, salvageCache.z - rig.z);
				if (distance >= best) continue;
				nearest = salvageCache;
				best = distance;
			}
			const dx = (nearest?.x ?? -16) - rig.x;
			const dz = (nearest?.z ?? -8) - rig.z;
			const length = Math.max(1, Math.hypot(dx, dz));
			game.step(CLOCK.step, { ...idle, move: { x: dx / length, z: dz / length } });
		}

		expect(salvage.balance).toBeGreaterThanOrEqual(SALVAGE.firstCost);
		expect(salvage.offers.map(({ id }) => id)).toEqual(['add-cannon', 'add-rocket', 'add-laser']);
		const { elapsed } = session;
		const position = { x: rig.x, z: rig.z };
		const balance = salvage.balance;
		expect(game.chooseUpgrade('rocketCount')).toBe(false);
		game.step(0.1, { move: { x: 1, z: 0 } });
		expect(session.elapsed).toBe(elapsed);
		expect({ x: rig.x, z: rig.z }).toEqual(position);
		expect(game.chooseUpgrade('add-rocket')).toBe(true);
		expect(game.chooseUpgrade('add-rocket')).toBe(false);
		expect(salvage.balance).toBe(balance - SALVAGE.firstCost);
		expect(rig.mounts.map(({ kind }) => kind)).toEqual(['cannon', 'rocket']);
		game.step(CLOCK.step, idle);
		expect(session.elapsed).toBeGreaterThan(elapsed);

		const fresh = await createGame(DEFAULT_SETUP);
		try {
			expect(fresh.read().session.rig.mounts.map(({ kind }) => kind)).toEqual(['cannon']);
			expect(fresh.read().session.salvage.balance).toBe(0);
			expect(fresh.read().session.salvage.level).toBe(0);
		} finally {
			await fresh.dispose();
		}
	} finally {
		await game.dispose();
	}
});

test('the draft keeps offering mixed mounts past the original rack and balances the growing wings', async function () {
	const game = await createGame(DEFAULT_SETUP, () => 0);
	try {
		const { rig, salvage } = game.read().session;
		const picks: readonly UpgradeId[] = ['add-laser', 'add-rocket', 'add-cannon', 'add-rocket', 'add-laser',
			'add-cannon', 'add-cannon', 'add-laser', 'add-rocket', 'add-rocket', 'add-cannon', 'add-laser'];
		for (const id of picks) {
			// Seed each threshold to exercise a long build without depending on combat balance.
			salvage.balance += upgradeCost(salvage.level);
			game.step(CLOCK.step, idle);
			expect(game.chooseUpgrade(id)).toBe(true);
		}
		expect(rig.mounts.slice(1).map(({ kind }) => `add-${kind}`)).toEqual([...picks]);
		for (let index = 1; index < rig.mounts.length; index++) {
			const mount = rig.mounts[index];
			if (!mount) throw new Error('Expected a side mount');
			expect(Math.sign(mount.x)).toBe(index % 2 === 1 ? 1 : -1);
			const inner = rig.mounts[index - 2];
			if (inner) expect(Math.abs(mount.x)).toBeGreaterThan(Math.abs(inner.x));
		}
		expect(salvage.level).toBe(picks.length);
	} finally {
		await game.dispose();
	}
});

test('a drafted bomb rack releases vertical volleys from its moving mount, independent of focus', async function () {
	let draw = 0.5;
	const game = await createGame(DEFAULT_SETUP, () => draw);
	try {
		const { session } = game.read();
		const { rig, salvage } = session;
		const draft = function (id: UpgradeId, roll: number) {
			draw = roll;
			salvage.balance += upgradeCost(salvage.level);
			game.step(CLOCK.step, idle);
			expect(game.chooseUpgrade(id)).toBe(true);
		};
		const bombs = function () {
			return game.read().drops.map(({ components: { drop } }) => drop).filter(({ kind }) => kind === 'bomb');
		};
		draft('add-bomb', 0.5);
		const rack = rig.mounts.find(({ kind }) => kind === 'bomb');
		if (!rack) throw new Error('Expected a bomb rack');
		const start = { x: rig.x, z: rig.z };
		game.step(CLOCK.step, idle);
		const [stock] = bombs();
		if (!stock) throw new Error('Expected an automatic drop without a target');
		expect({ x: rig.x, z: rig.z }).toEqual(start);
		expect(stock.radius).toBe(ARSENAL.bomb.radius);
		expect(rack.readyAt - stock.departure).toBeCloseTo(ARSENAL.bomb.cooldown);

		draft('bombRate', 0.58);
		draft('bombRadius', 0.69);
		draft('bombCount', 0.76);
		const flight = { move: { x: 1, z: 0 } };
		const focus = { x: rig.x, z: rig.z - 16 };
		game.step(CLOCK.step, { ...flight, focus });
		const nextVolley = rack.readyAt;
		const ticksUntilVolley = Math.round((nextVolley - session.elapsed) / CLOCK.step);
		for (let tick = 1; tick < ticksUntilVolley; tick++) game.step(CLOCK.step, idle);
		expect(bombs()).toHaveLength(0);
		game.step(CLOCK.step, flight);
		const [first] = bombs();
		if (!first) throw new Error('Expected an upgraded volley');
		expect(session.focus).toEqual(focus);
		expect(rack.readyAt - first.departure).toBeCloseTo(ARSENAL.bomb.cooldown / 1.25);
		const expectVertical = function (drop: typeof first) {
			expect(drop.x).toBeCloseTo(rig.x + Math.cos(rig.yaw) * rack.x, 8);
			expect(drop.z).toBeCloseTo(rig.z - Math.sin(rig.yaw) * rack.x, 8);
			expect(drop.fromX).toBe(drop.x);
			expect(drop.fromZ).toBe(drop.z);
			expect(drop.radius).toBe(ARSENAL.bomb.radius + 1.25);
		};
		expectVertical(first);
		const gap = Math.round(ARSENAL.bomb.volleyInterval / CLOCK.step);
		for (let tick = 1; tick < gap; tick++) {
			game.step(CLOCK.step, flight);
			expect(bombs()).toEqual([first]);
		}
		game.step(CLOCK.step, flight);
		expect(bombs()).toHaveLength(2);
		const [, second] = bombs();
		if (!second) throw new Error('Expected the extra bomb');
		expectVertical(second);
		expect(second.x).not.toBeCloseTo(first.x);
		for (let tick = 0; tick <= Math.ceil(ARSENAL.bomb.fallTime / CLOCK.step); tick++) game.step(CLOCK.step, idle);
		expect(bombs()).toHaveLength(0);
		const blasts = session.effects.filter(({ kind }) => kind === 'bomb');
		expect(blasts.map(({ x, z }) => ({ x, z }))).toEqual([{ x: first.x, z: first.z }, { x: second.x, z: second.z }]);

		draft('add-bomb', 0.31);
		expect(rig.mounts.filter(({ kind }) => kind === 'bomb')).toHaveLength(2);
		game.step(CLOCK.step, idle);
		expect(bombs().map(({ radius }) => radius)).toEqual([ARSENAL.bomb.radius + 1.25]);
	} finally {
		await game.dispose();
	}
});

test('pickup radius drafts let the starter rig collect salvage beyond its original reach', async function () {
	const game = await createGame(DEFAULT_SETUP, () => 0.999);
	try {
		const { rig, salvage } = game.read().session;
		rig.z = -12;
		for (let tick = 0; tick < 660 && game.read().caches.length === 0; tick++) game.step(CLOCK.step, idle);
		const cache = game.read().caches[0];
		if (!cache) throw new Error('Expected a salvage drop');
		const distance = SALVAGE.pickupRadius + SALVAGE.pickupRadiusBonus / 2;
		rig.x = cache.components.salvageCache.x + distance;
		rig.z = cache.components.salvageCache.z;
		salvage.balance = upgradeCost(salvage.level);
		game.step(CLOCK.step, idle);
		expect(game.read().caches.some(({ id }) => id === cache.id)).toBe(true);
		expect(game.chooseUpgrade('pickupRadius')).toBe(true);
		game.step(CLOCK.step, idle);
		expect(game.read().caches.some(({ id }) => id === cache.id)).toBe(false);
		expect(salvage.balance).toBe(1);
	} finally {
		await game.dispose();
	}
});
