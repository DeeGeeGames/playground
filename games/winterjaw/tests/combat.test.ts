import { expect, test } from 'bun:test';
import { warning } from '../combat';
import { Game, idle } from '../game';
import { packs } from '../lore';
import { fresh, maxBreath } from '../progress';
import { offset } from '../world';

const duel = function(site: number, mode = 1, range = 18) {
	const pack = packs[site];
	if (!pack) throw new Error('Missing opponent');
	const s = fresh(undefined, mode);
	Object.assign(s, offset(pack, 0, range));
	s.guards[site] = pack.guards;
	s.xp = 300;
	return new Game(s);
};

test('a sidestep on gold evades each opener, including the travel time of a rush or slam', function() {
	for (const site of [0, 1, 2, 3, 6]) {
		for (const mode of [0, 1, 2]) {
			const g = duel(site, mode);
			let moved = false;
			for (let i = 0; i < 360 && !g.s.dodges; i++) {
				const foe = g.enemies[0];
				const dodge = !moved && foe && warning(foe, g.hero)?.urgent;
				g.step(dodge ? { ...idle, dodge, dx: 1 } : idle, 1 / 60);
				if (dodge) moved = true;
			}
			expect(g.s.health).toBe(100);
			expect(g.s.dodges).toBe(1);
			expect(g.breath).toBe(maxBreath(g.s) - 5);
			expect(g.counter).toBeGreaterThan(0);
		}
	}
});

test('running clear before dodging earns no riposte', function() {
	const g = duel(0);
	for (let i = 0; i < 300 && !g.enemies[0]?.windup; i++) g.step(idle, 1 / 60);
	expect(g.enemies[0]?.windup).toBeGreaterThan(0);
	for (let i = 0; i < 30; i++) g.step({ ...idle, dz: 1 }, 1 / 60);
	g.step({ ...idle, dodge: true }, 1 / 60);
	for (let i = 0; i < 15; i++) g.step(idle, 1 / 60);
	expect(g.s.health).toBe(100);
	expect(g.s.dodges).toBe(0);
	expect(g.counter).toBe(0);
});

test('an alpha spawning across its cairn can reach a stationary wolf', function() {
	const g = duel(8, 1, 5.8);
	for (let i = 0; i < 240; i++) g.step(idle, 1 / 60);
	expect(g.s.health).toBeLessThan(100);
});
