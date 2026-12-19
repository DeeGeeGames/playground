import { expect, test } from 'bun:test';
import { execute, found, operatorFit, settleJob, validCompany } from '../company';
import { posting } from '../contracts';
import { createSim } from '../sim';
import { armChoices, fitArm, inventory, negotiate, prices, terms, trade } from '../trade';

test('mounts share inventory and a paired fit cannot be sold out from under the pilot', function () {
	const c = found();
	expect(fitArm(c, 1, 'rotary')).toBe(true);
	expect(c.fit.guns).toEqual(['laser', 'rotary']);
	expect(fitArm(c, 0, 'plasma')).toBe(false);
	expect(trade(c, 'rotary', 'buy')).toBe(true);
	expect(fitArm(c, 0, 'rotary')).toBe(true);
	expect(c.fit.guns).toEqual(['rotary', 'rotary']);
	const paired = structuredClone(c);
	expect(trade(c, 'rotary', 'sell')).toBe(false);
	expect(trade(c, 'plasma', 'buy')).toBe(false);
	expect(c).toEqual(paired);
	expect(fitArm(c, 1, 'shotgun')).toBe(true);
	expect(trade(c, 'rotary', 'sell')).toBe(true);
	expect(validCompany(c)).toBe(true);
	inventory(c).stock.rotary = 0;
	expect(validCompany(c)).toBe(false);
});

test('a pre-exchange company retains twin mounts for its unlocked arsenal on its first transaction', function () {
	const c = found();
	delete c.exchange;
	c.wins = 1;
	c.fit.guns = ['railgun', 'railgun'];
	expect(validCompany(c)).toBe(true);
	expect(trade(c, 'railgun', 'sell')).toBe(false);
	negotiate(c, 'Recovery');
	expect(armChoices(c, 0)).not.toContain('plasma');
	expect(fitArm(c, 0, 'laser')).toBe(true);
	expect(trade(c, 'railgun', 'sell')).toBe(true);
	expect(inventory(c).stock.railgun).toBe(1);
	expect(validCompany(c)).toBe(true);
});

test('negotiated salvage pays once, excludes ruined assemblies and spends each wreck once', function () {
	const c = found();
	const base = posting(c, 'charter').offer;
	negotiate(c, 'Recovery');
	const { site, offer } = posting(c, 'charter');
	expect(offer.shares).toBeGreaterThan(base.shares);
	expect(offer.credits).toBeLessThan(base.credits);
	const sim = createSim(site, operatorFit(c));
	const tank = sim.units.find((u) => u.kind === 'tank');
	const rig = sim.units.find((u) => u.kind === 'light');
	if (!tank || !rig) throw new Error('Missing charter opponents');
	tank.hp = rig.hp = rig.left = rig.right = 0;
	sim.status = 'won';
	const first = settleJob(c, offer, sim);
	expect(first?.salvage).toEqual({ wrecks: 1, standing: 1 });
	expect(trade(c, 'shotgun', 'claim')).toBe(true);
	expect(trade(c, 'shotgun', 'strip')).toBe(false);
	expect(trade(c, 'rotary', 'claim')).toBe(false);
	expect(settleJob(c, offer, sim)).toBeUndefined();
	expect(inventory(c).shares).toBe(offer.shares - prices(c, 'shotgun').shares);
	expect(inventory(c).wrecks.shotgun).toBe(0);
	expect(inventory(c).stock.shotgun).toBe(2);
});

test('employer improvements change local pay, parts and purchase quotes but do not follow a jump', function () {
	const c = found();
	const start = terms(c);
	const price = prices(c, 'plasma').buy;
	for (let n = 0; n < 4; n++) {
		const { site, offer } = posting(c, 'rescue');
		const sim = createSim(site, operatorFit(c));
		sim.status = 'won';
		settleJob(c, offer, sim);
	}
	expect(terms(c).credits).toBe(start.credits + 200);
	expect(terms(c).shares).toBe(start.shares + 2);
	expect(prices(c, 'plasma').buy).toBeLessThan(price);
	expect(execute(c, { kind: 'jump', to: 'rime' })).toBe(true);
	expect(terms(c)).toEqual(start);
	expect(prices(c, 'plasma').buy).toBe(price);
});
