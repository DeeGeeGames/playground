import { expect, test } from 'bun:test';
import { deploy, endTurn, faction, newCampaign, settleBattle, stepCPU } from '../campaign';
import { act, autoBattle, shot } from '../combat';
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

test('a supported Cruiser keeps its opening Guard through a reload and acts on its first turn', function () {
	const { c, home, target } = opening();
	target.roster = ['cruiser', 'frigate'];
	deploy(c, home.id, target.id, home.roster);
	if (!c.war) throw new Error('Missing battle');
	c.war.battle = act(c.war.battle, { type: 'move', id: 0, to: { q: -1, r: 1 } });
	const battle = parseCampaign(JSON.parse(JSON.stringify(c)))?.war?.battle;
	if (!battle) throw new Error('Failed to restore the opening salvo');
	const [frigate, , cruiser] = battle.units;
	if (!frigate || !cruiser) throw new Error('Missing ships');
	expect(shot(battle, frigate, cruiser)).toMatchObject({ base: 4, guard: 2, damage: 2 });
	const hit = act(battle, { type: 'fire', id: frigate.id, target: cruiser.id });
	expect(hit.units[cruiser.id]?.hp).toBe(cruiser.hp - 2);
	const reply = act(hit, { type: 'end' });
	expect(reply.units[cruiser.id]).toMatchObject({ guard: false, done: false });
});

test('losing the last Sol world preserves its capture and log while the rivals finish the war', function () {
	const c = newCampaign(3, 15);
	for (let i = 0; i < 500 && c.planets.some(p => p.owner === 0); i++) {
		if (c.war) {
			c.war.battle = autoBattle(c.war.battle);
			settleBattle(c);
		} else if (c.active === 0) endTurn(c);
		else stepCPU(c);
	}
	const home = c.planets[0];
	if (!home || (home.owner !== 1 && home.owner !== 2)) throw new Error('Expected a lost homeworld');
	const capture = { world: home.id, rival: home.owner };
	expect(c.captures?.at(-1)).toEqual(capture);
	expect(c.log[0]).toBe(`${c.round} · ${faction[home.owner]} took ${home.name}`);
	const stand = { ...capture, round: c.round, log: [...c.log] };
	for (let i = 0; i < 500 && c.winner === null; i++) stepCPU(c);
	expect(c.winner).not.toBeNull();
	expect(c.log).not.toContain(stand.log[0]);
	const resumed = parseCampaign(JSON.parse(JSON.stringify(c)));
	expect(resumed?.lastStand).toEqual(stand);
});
