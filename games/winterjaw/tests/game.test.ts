import { expect, test } from 'bun:test';
import { Game, idle, type Input } from '../game';
import { echoes, packs } from '../lore';
import { fresh, level, maxLife, parseJourney, points, upgrade } from '../progress';
import { distance, home, offset } from '../world';

const frame = function(game: Game, input: Partial<Input> = {}, ticks = 1) {
	for (let i = 0; i < ticks; i++) game.step({ ...idle, ...input }, 1 / 60);
};
const hunt = function() {
	const g = new Game(fresh());
	frame(g, { dz: -1, scent: true }, 169);
	frame(g, { bite: true });
	frame(g, {}, 33);
	expect(g.interaction?.action).toBe('Feast & share');
	frame(g, { use: true });
	return g;
};

test('stalk, hunt and share food, then drink from the shallows', function() {
	const g = hunt();
	expect(g.s.hunger).toBeGreaterThan(80);
	expect(g.s.hunts).toBe(1);
	expect(g.s.stores).toBeGreaterThan(30);
	expect(g.interaction?.action).not.toBe('Feast & share');
	frame(g, {}, 63);
	frame(g, { dx: -1 }, 87);
	expect(g.interaction?.action).toBe('Drink');
	frame(g, { use: true });
	expect(g.s.thirst).toBeGreaterThan(99);
	expect(g.s.drinks).toBe(1);
});
test('alpha remains visible during the claiming howl and all unlocked moves are reported', function() {
	const g = hunt();
	frame(g, {}, 70);
	frame(g, { dz: -1, sprint: true }, 130);
	expect(g.site).toBe(0);
	expect(g.travel(-1)).toBeFalse();
	for (let i = 0; i < 600 && !g.celebration; i++) {
		frame(g, { bite: true, dz: -1 });
	}
	expect(g.s.wins).toEqual([0]);
	expect(g.unlocked).toEqual(['Pounce', 'Rally howl']);
	frame(g, {}, 68);
	expect(g.enemies[0]?.move).toBe('dead');
	expect(g.hero.move).toBe('howl');
	frame(g, {}, 72);
	expect(g.events.filter(e => e.type === 'claim')).toHaveLength(1);
	expect(g.enemies).toHaveLength(0);
	expect(g.s.tracked).toBe(1);
	expect(g.travel(0)).toBeTrue();
});
test('guard waves block alpha, persisted kills survive retreat and reload', function() {
	const j = fresh();
	j.x = 112;
	j.z = 9;
	const g = new Game(j);
	frame(g);
	expect(g.enemies.map(a => a.kind)).toEqual(['guard', 'guard']);
	for (let i = 0; i < 450 && !j.guards[2]; i++) frame(g, { bite: true });
	expect(j.guards[2]).toBe(1);
	frame(g, { dz: 1, sprint: true }, 190);
	expect(g.site).toBe(-1);
	const saved = parseJourney(structuredClone(j));
	if (!saved) throw new Error('Could not restore the campaign');
	const next = new Game(saved);
	for (let i = 0; i < 300 && next.site < 0; i++) frame(next, { dz: -1, sprint: true });
	expect(next.enemies.map(a => a.kind)).toEqual(['guard']);
	for (let i = 0; i < 600 && !next.enemies.some(a => a.kind === 'alpha'); i++) frame(next, { bite: true });
	expect(saved.guards[2]).toBe(2);
	expect(next.enemies.some(a => a.kind === 'alpha')).toBeTrue();
});
test('wounded boar damages a stationary hunter, blocks travel, and cannot block recovery', function() {
	const g = new Game(fresh());
	const boar = g.wildlife.find(a => a.kind === 'boar');
	if (!boar) throw new Error('No boar');
	Object.assign(boar, offset(home, Math.PI, 2));
	g.s.health = 8;
	frame(g, { bite: true }, 13);
	expect(g.safe).toBeFalse();
	expect(g.travel(-1)).toBeFalse();
	frame(g, {}, 215);
	expect(g.fallen).toBeTrue();
	g.recover();
	expect(g.s.health).toBe(maxLife(g.s));
	expect(g.s.falls).toBe(1);
	expect(distance(g.hero, home)).toBeLessThan(4);
});
test('pounce cannot rewind fast travel, traits consume a point and increase stats', function() {
	const j = fresh();
	j.wins = [0];
	j.xp = 50;
	expect(level(j)).toBe(2);
	expect(upgrade(j, 'heart')).toBeTrue();
	expect(maxLife(j)).toBe(118);
	expect(points(j)).toBe(0);
	expect(upgrade(j, 'fang')).toBeFalse();
	const g = new Game(j);
	frame(g, { leap: true });
	expect(g.hero.move).toBe('leap');
	expect(g.travel(0)).toBeTrue();
	frame(g, {}, 30);
	expect(distance(g.hero, home)).toBeGreaterThan(40);
	expect(g.travel(5)).toBeFalse();
});
test('held sprint has a recovery window and starvation drains life', function() {
	const g = new Game(fresh());
	g.breath = 0;
	frame(g, { sprint: true, dx: 1 }, 58);
	expect(g.hero.speed).toBeLessThan(7);
	frame(g, { sprint: true, dx: 1 }, 32);
	expect(g.hero.speed).toBeGreaterThan(9);
	g.s.hunger = 0;
	g.s.health = 0.02;
	frame(g);
	expect(g.s.health).toBe(0);
	frame(g, {}, 100);
	expect(g.fallen).toBeTrue();
});
test('memory is permanent, raises life and cannot be collected twice', function() {
	const j = fresh();
	const memory = echoes[0];
	if (!memory) throw new Error('No memories');
	j.x = memory.x;
	j.z = memory.z;
	const g = new Game(j);
	frame(g, { use: true }, 4);
	expect(j.memories).toEqual([0]);
	expect(maxLife(j)).toBe(103);
	expect(g.interaction).toBeUndefined();
});
test('all borders alone cannot end winter, completing the vows enables a repeatable Night watch', function() {
	const j = fresh();
	j.wins = packs.map((_, i) => i);
	j.guards = packs.map(p => p.guards);
	j.xp = 3000;
	const g = new Game(j);
	expect(g.ready).toBeFalse();
	expect(g.beginTrial()).toBeFalse();
	j.hunts = 1;
	Object.assign(g.hero, { x: 6, z: 89 });
	frame(g, { use: true });
	expect(j.salt).toBeTrue();
	expect(g.ready).toBeFalse();
	frame(g, {}, 62);
	Object.assign(g.hero, { x: 4, z: -98 });
	frame(g, { howl: true });
	expect(j.thaw).toBeTrue();
	expect(g.ready).toBeTrue();
	expect(g.travel(-1)).toBeTrue();
	frame(g, { use: true });
	expect(g.s.ended).toBeTrue();
	expect(g.beginTrial()).toBeTrue();
	expect(g.companion).toBeFalse();
	expect(g.travel(-1)).toBeFalse();
	expect(g.enemies[0]?.kind).toBe('alpha');
	frame(g, {}, 950);
	expect(g.trial).toBeFalse();
	expect(j.wins).toHaveLength(9);
	expect(j.falls).toBe(0);
	expect(g.beginTrial()).toBeTrue();
	g.stopTrial();
	expect(parseJourney(JSON.parse(JSON.stringify(j)))).toEqual(j);
});
test('reject damaged or invalid saves before using identity, stats or indices', function() {
	const j = fresh();
	expect(parseJourney(j)).toEqual(j);
	for (const invalid of [
		{ wolf: { ...j.wolf, name: '<div>' } }, { wolf: { ...j.wolf, fur: -1 } }, { wins: [1, 1] },
		{ guards: [0] }, { x: NaN }, { tracked: 12 }, { memories: [11] }, { heart: 2 }, { time: Infinity },
	]) expect(parseJourney({ ...j, ...invalid })).toBeUndefined();
});
