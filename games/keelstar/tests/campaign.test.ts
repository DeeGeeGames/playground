import { expect, test } from 'bun:test';
import { deploy, newCampaign, settleBattle } from '../campaign';
import { autoBattle } from '../combat';
import { parseCampaign } from '../save';

const opening = function () {
	const c = newCampaign(25);
	const home = c.planets[0];
	const id = home?.links[0];
	const target = id === undefined ? undefined : c.planets[id];
	if (!home || !target) throw new Error('No invasion route from home');
	return { c, home, target };
};

test('a restored fleet must clear orbit and the surface before claiming the last world', function () {
	const { c, home, target } = opening();
	for (const p of c.planets) if (p !== target) p.owner = 0;
	expect(deploy(c, home.id, target.id, home.roster)).toBe(true);
	if (c.war?.battle.theater !== 'space') throw new Error('Bypassed orbital defense');
	c.war.battle = autoBattle(c.war.battle);
	const resumed = parseCampaign(JSON.parse(JSON.stringify(c)));
	if (!resumed) throw new Error('Could not resume after combat');
	settleBattle(resumed);
	expect(resumed.planets[target.id]?.owner).toBe(-1);
	expect(resumed.winner).toBeNull();
	if (resumed.war?.battle.theater !== 'ground') throw new Error('Bypassed mech defense');
	expect(parseCampaign({ ...resumed, war: { ...resumed.war, cargo: [] } })).toBeNull();
	resumed.war.battle = autoBattle(resumed.war.battle);
	settleBattle(resumed);
	expect(resumed.winner).toBe(0);
});

test('losing orbit returns the landing force without letting it move again', function () {
	const { c, home, target } = opening();
	target.roster = ['cruiser', 'cruiser', 'scout'];
	expect(deploy(c, home.id, target.id, ['frigate', 'titan'])).toBe(true);
	if (!c.war) throw new Error('Missing battle');
	c.war.battle = autoBattle(c.war.battle);
	settleBattle(c);
	expect(c.war).toBeNull();
	expect(target.owner).toBe(-1);
	expect(target.roster).toContain('scout');
	expect([...home.roster].sort()).toEqual(['cruiser', 'scout', 'titan']);
	expect(deploy(c, home.id, target.id, home.roster)).toBe(false);
});
