import { expect, test } from 'bun:test';
import { Game, idle, type Input } from '../game';
import { packs } from '../lore';
import { fresh, maxBreath, parseJourney, type Journey } from '../progress';
import { echoWindow } from '../song';
import { arch, caches, distance, fen, hide, home, rim, source, stones } from '../world';

const run = function(g: Game, input: Partial<Input>, seconds = 1 / 60) {
	for (let i = 0; i < Math.round(seconds * 60); i++) g.step({ ...idle, ...input }, 1 / 60);
};
const reload = function(journey: Journey) {
	const save = parseJourney(structuredClone(journey));
	if (!save) throw new Error('Lost progress after a chapter');
	return new Game(save);
};
const afterHunt = function() {
	return { ...fresh(), hunts: 1, xp: 134, wins: [0], tracked: 1 };
};

test('both cuts block pounce and travel until their own clue, including with earlier vows', function() {
	const s = afterHunt();
	s.salt = true;
	s.thaw = true;
	const g = new Game(s);
	for (const sign of [-1, 1]) {
		Object.assign(g.hero, { x: sign * (rim - 1), z: 0 });
		g.pounce = 0;
		run(g, { dx: sign, leap: true });
		run(g, { dx: sign, sprint: true }, 2);
		expect(Math.abs(g.hero.x)).toBeLessThanOrEqual(rim);
	}
	expect(g.travel(-2)).toBeFalse();
	expect(g.travel(-3)).toBeFalse();
	expect(g.travel(-1)).toBeTrue();
	run(g, { use: true });
	expect(s.trail).toBe('gorge');
	expect(g.travel(-3)).toBeFalse();
	Object.assign(g.hero, { x: -rim + 1, z: 0 });
	run(g, { dx: -1, sprint: true }, 4);
	expect(g.hero.x).toBeLessThan(-rim - 30);
	const next = reload(s);
	expect(next.travel(-2)).toBeTrue();
	expect(next.travel(-3)).toBeFalse();
	Object.assign(next.hero, { ...arch, x: arch.x + 6 });
	run(next, {}, 1);
	expect(distance(next.stag, arch)).toBeGreaterThan(8);
	expect(next.s.trail).toBe('gorge');
	run(next, {}, 3);
	Object.assign(next.hero, { x: next.stag.x + 5, z: next.stag.z });
	run(next, { scent: true }, 2.1);
	expect(next.s.trail).toBe('coast');
	expect(next.story.point).toEqual(hide);
	Object.assign(next.hero, hide);
	run(next, { use: true });
	const restored = reload(next.s);
	expect(restored.travel(-3)).toBeTrue();
	expect(distance(restored.hero, fen)).toBeLessThan(1);
});

test('the echo run expires, restarts cleanly after interruption and can be finished on foot on Dire', function() {
	const s = afterHunt();
	s.mode = 2;
	s.salt = true;
	s.trail = 'fen';
	s.xp = 194;
	const g = new Game(s);
	Object.assign(g.hero, stones[0]);
	run(g, { howl: true });
	expect(g.note).toBe(1);
	expect(reload(s).note).toBe(0);
	run(g, {}, echoWindow(s));
	expect(g.note).toBe(0);
	expect(s.trail).toBe('fen');
	run(g, { howl: true });
	for (let t = 0; t < 60 * echoWindow(s) && g.note; t++) {
		const p = stones[g.note];
		if (!p) throw new Error('No next island');
		const d = distance(p, g.hero);
		run(g, { dx: (p.x - g.hero.x) / d, dz: (p.z - g.hero.z) / d, sprint: true, howl: d < 4 });
	}
	expect(g.s.trail).toBe('summit');
	expect(s.bestRun).toBeGreaterThan(0);
	const next = reload(s);
	expect(next.s.bestRun).toBe(s.bestRun);
	Object.assign(next.hero, { x: 4, z: -98 });
	run(next, { howl: true });
	expect(next.s.thaw).toBeTrue();
	run(next, {}, 1);
	Object.assign(next.hero, source);
	run(next, { use: true });
	const restored = reload(next.s);
	expect(restored.s.trail).toBe('river');
	expect(restored.travel(-1)).toBeTrue();
	restored.s.thirst = 1;
	run(restored, { use: true });
	expect(restored.s.thirst).toBeGreaterThan(99);
});

test('legacy Alphas can pursue the new trail without losing Night watch, and caches cannot pay twice', function() {
	const previous = {
		...fresh(), ...home, wins: packs.map((_, i) => i), salt: true, thaw: true, ended: true, xp: 3000, hunts: 1, best: 7,
		trail: undefined, caches: undefined, following: undefined, bestRun: undefined,
	};
	const save = parseJourney(previous);
	if (!save) throw new Error('Legacy save rejected');
	const g = new Game(save);
	expect(g.interaction?.action).toBe('Listen to Pip');
	run(g, { use: true });
	expect(g.travel(-2)).toBeTrue();
	const first = caches[0];
	if (!first) throw new Error('No caches');
	Object.assign(g.hero, first);
	run(g, { use: true });
	const next = reload(save);
	run(next, { use: true });
	expect(next.s.caches).toEqual([0]);
	expect(maxBreath(next.s)).toBe(105);
	expect(next.s.best).toBe(7);
	expect(next.beginTrial()).toBeTrue();
	expect(parseJourney({ ...save, caches: [0, 0] })).toBeUndefined();
	expect(parseJourney({ ...save, ...fen })).toBeUndefined();
});
