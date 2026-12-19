import { expect, test } from 'bun:test';
import { advanceProjectiles, launch } from '../arsenal';
import { logbook, newCareer } from '../career';
import { execute, found, offers, operatorFit, settleJob } from '../company';
import { posting } from '../contracts';
import { createSim } from '../sim';

test('only a successful, unpaid charter funds a station and unlocks local distress calls', function () {
	const c = found();
	const { offer, site } = posting(c, 'charter');
	const sim = createSim(site, operatorFit(c));
	const start = structuredClone(c);
	expect(execute(c, { kind: 'commission', frame: 'heavy' })).toBe(false);
	expect(execute(c, { kind: 'branch', station: 'freight' })).toBe(false);
	sim.status = 'lost';
	expect(settleJob(c, offer, sim)).toBeUndefined();
	expect(c).toEqual(start);
	sim.status = 'won';
	settleJob(c, offer, sim);
	expect(c.credits).toBe(start.credits + 2600);
	expect(offers(c)).not.toContain('charter');
	expect(offers(c)).not.toContain('mayday');
	expect(execute(c, { kind: 'branch', station: 'freight' })).toBe(true);
	expect(offers(c)).toContain('mayday');
	const built = structuredClone(c);
	expect(settleJob(c, offer, sim)).toBeUndefined();
	expect(execute(c, { kind: 'branch', station: 'freight' })).toBe(false);
	expect(c).toEqual(built);
	expect(execute(c, { kind: 'jump', to: 'cinder' })).toBe(true);
	expect(offers(c)).not.toContain('mayday');
	const rescue = posting(c, 'rescue');
	const outpost = createSim(rescue.site, operatorFit(c));
	outpost.status = 'won';
	outpost.player.hp = outpost.player.maxHp / 2;
	settleJob(c, rescue.offer, outpost);
	expect(execute(c, { kind: 'jump', to: 'brine' })).toBe(true);
	// Outbound ticket, rescue without bonus, remote freight income and a free return.
	expect(c.credits).toBe(built.credits - 300 + 1250 + 250);
});

test('a legacy log keeps its story when a new company earns colors and a stale tab tries to spend its credits', function () {
	let stored: string | null = null;
	const store = function () {
		return {
			getItem: () => stored,
			setItem(_key: string, text: string) {
				stored = text;
			},
		};
	};
	const old = logbook(store);
	const story = { ...newCareer(), index: 4, path: [false], kills: 24 };
	old.data.campaign = story;
	old.save();
	const session = logbook(store);
	const c = found();
	session.data.company = c;
	c.branches.brine = 'salvage';
	c.wins = 1;
	session.save();
	const other = logbook(store);
	const { offer, site } = posting(c, 'mayday');
	const sim = createSim(site, operatorFit(c));
	sim.status = 'won';
	settleJob(c, offer, sim);
	c.fit.livery = 'brine';
	session.save();
	if (!other.data.company) throw new Error('Missing company');
	execute(other.data.company, { kind: 'kit' });
	other.save();
	const restored = logbook(store);
	expect(restored.data.campaign).toEqual(story);
	expect(restored.data.company).toEqual(c);
	expect(restored.data.company?.rescues.brine).toBe(1);
});

test('an emergency charge repairs a critical core once and cannot revive a destroyed rig', function () {
	const c = found();
	expect(execute(c, { kind: 'kit' })).toBe(true);
	expect(execute(c, { kind: 'kit' })).toBe(false);
	const site = posting(c, 'charter').site;
	const fire = function (sim: ReturnType<typeof createSim>, fraction: number) {
		const source = sim.units.find((u) => u.team === 'hostile');
		if (!source) throw new Error('Missing hostile');
		const { x, z, maxHp } = sim.player;
		launch(sim, source, { x, y: 8, z: z - 13 }, { x, y: 8, z }, 'railgun', 100, maxHp * fraction, null);
		advanceProjectiles(sim, 0.15);
	};
	const sim = createSim(site, operatorFit(c));
	fire(sim, 0.7);
	expect(sim.player.hp).toBeCloseTo(sim.player.maxHp * 0.55);
	fire(sim, 0.25);
	expect(sim.player.hp).toBeCloseTo(sim.player.maxHp * 0.3);
	expect(sim.events.filter((e) => e.kind === 'repair')).toHaveLength(1);
	const direct = createSim(site, operatorFit(c));
	fire(direct, 1);
	expect(direct.player.hp).toBe(0);
	expect(direct.kitReady).toBe(true);
});
