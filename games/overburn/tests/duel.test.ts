import { expect, test } from 'bun:test';
import { BURN_COST, STEP, WINDUP, createDuel, drain, output, step, type Duel, type Intent } from '../src/duel';
import type { Cue } from '../src/audio';

const idle = { charge: false, push: false, burn: false };
const charge = { ...idle, charge: true };
const push = { ...idle, push: true };
const burn = { ...idle, burn: true };

const run = function (d: Duel, seconds: number, input: Intent) {
	const cues: Cue[] = [];
	for (let i = 0; i < Math.round(seconds / STEP); i++) step(d, input, name => cues.push(name));
	return cues;
};

const ready = function () {
	const d = createDuel();
	run(d, WINDUP + STEP, charge);
	expect(d.phase).toBe('clash');
	return d;
};

test('charging draws more energy than resting, caps at full, and sustains a weaker natural beam', function () {
	const d = createDuel();
	const resting = createDuel();
	run(d, 1, charge);
	run(resting, 1, idle);
	expect(d.hero.energy).toBeGreaterThan(resting.hero.energy);
	const cues = run(d, 2.9, charge);
	expect(cues).toEqual(['fire']);
	expect(d.hero.energy).toBeGreaterThan(98);
	expect(d.hero.energy).toBeLessThan(100);
	expect(output(d.hero)).toBe(1);
	expect(output(d.rival)).toBeGreaterThan(output(d.hero));
	expect(run(d, 1, idle)).toEqual(['clash']);
	expect(d.front).toBeLessThan(0);
	expect(d.hero.life).toBe(100);
	expect(d.hero.surge).toBe(0);
});

test('only a sustained losing effort triggers a surge, which outlasts the reversal', function () {
	const d = ready();
	run(d, 0.75, push);
	expect(d.front).toBeLessThan(0);
	expect(d.hero.surge).toBe(0);
	const quiet = createDuel();
	run(quiet, 1.75, push);
	expect(quiet.hero.excess).toBeGreaterThan(0);
	expect(quiet.hero.surge).toBe(0);
	expect(run(d, 1, push)).toEqual(['surge']);
	expect(d.hero.excess).toBeGreaterThan(quiet.hero.excess * 2);
	expect(d.velocity).toBeGreaterThan(0);
	expect(d.hero.surge).toBeGreaterThan(0);
	expect(d.hero.life).toBeLessThan(100);
	run(d, 1, idle);
	expect(d.hero.surge).toBe(0);
});

test('a pause in effort resets resistance and releasing power eventually stops the drain', function () {
	const d = ready();
	run(d, 0.8, push);
	run(d, 0.1, idle);
	expect(run(d, 0.5, push)).not.toContain('surge');
	run(d, 0.9, idle);
	expect(d.hero.excess).toBe(0);
	const life = d.hero.life;
	run(d, 0.2, idle);
	expect(d.hero.life).toBe(life);
});

test('control governs efficiency, willpower governs the rate, and deeper excess costs disproportionately more', function () {
	const d = createDuel();
	const fast = createDuel({ ...d.hero.stats, willpower: 2 });
	const controlled = createDuel({ ...d.hero.stats, control: 2 });
	for (const duel of [d, fast, controlled]) run(duel, 2, push);
	expect(fast.hero.excess).toBeGreaterThan(d.hero.excess);
	expect(controlled.hero.excess).toBe(d.hero.excess);
	expect(controlled.hero.life).toBeGreaterThan(d.hero.life);
	expect(drain({ ...d.hero, excess: 1 })).toBeGreaterThan(2 * drain({ ...d.hero, excess: 0.5 }));
});

test('a voluntary burn works even before a clash, charges up front and cannot repeat during the burst', function () {
	const d = createDuel();
	const natural = output(d.hero);
	expect(run(d, STEP, burn)).toEqual(['sacrifice']);
	expect(d.hero.life).toBeLessThanOrEqual(100 - BURN_COST);
	expect(output(d.hero)).toBeGreaterThan(natural + 0.5);
	expect(run(d, 0.25, burn)).toEqual([]);
	expect(d.hero.life).toBeGreaterThan(100 - BURN_COST - 1);
	run(d, 3, idle);
	expect(d.hero.excess).toBe(0);
	expect(d.hero.life).toBeLessThan(100 - BURN_COST);
});

test('a last-second sacrifice can turn a clash that a late push alone cannot save', function () {
	const late = ready();
	run(late, 2.6, idle);
	expect(late.front).toBeLessThan(-0.75);
	const saved = structuredClone(late);
	run(late, 1, push);
	expect(late.struck).toBe('hero');
	expect(run(saved, STEP, { ...push, burn: true })).toEqual(['sacrifice']);
	run(saved, 5, push);
	expect(saved.struck).toBe('rival');
	expect(saved.hero.life).toBeGreaterThan(0);
});

test('life can power an empty beam, and the final sacrifice can kill the player', function () {
	const d = ready();
	d.hero.energy = 0;
	d.hero.life = BURN_COST + 1;
	run(d, STEP, burn);
	expect(output(d.hero)).toBeGreaterThan(0);
	expect(run(d, 2, idle)).toEqual(['clash', 'impact', 'loss']);
	expect(d.burnout).toBe(true);
	expect(d.hero.life).toBe(0);
	expect(d.rival.life).toBe(100);
	expect(run(d, 2, push)).toEqual([]);
	const fatal = createDuel();
	fatal.hero.life = BURN_COST;
	expect(run(fatal, STEP, burn)).toEqual(['sacrifice', 'impact']);
	expect(fatal.hero.life).toBe(0);
});

test('natural power alone loses three clashes, while managing excess can survive a rival sacrifice', function () {
	const duel = function (limit: number, delay: number) {
		const d = createDuel();
		const cues: Cue[] = [];
		for (let i = 0; i < 60 / STEP && d.phase !== 'end'; i++) {
			const contest = d.phase === 'clash' && d.elapsed >= delay && output(d.hero) < limit;
			step(d, contest ? push : charge, name => cues.push(name));
		}
		expect(d.phase).toBe('end');
		return { d, cues };
	};
	const safe = duel(1, 0);
	expect(safe.d.exchange).toBe(3);
	expect(safe.d.hero.life).toBe(0);
	expect(safe.d.burnout).toBe(false);
	const controlled = duel(2, 0.35);
	expect(controlled.cues).toContain('sacrifice');
	expect(controlled.cues.at(-1)).toBe('win');
	expect(controlled.d.hero.life).toBeGreaterThan(0);
	expect(controlled.d.rival.life).toBe(0);
	const reckless = duel(Infinity, 1);
	expect(reckless.d.burnout).toBe(true);
	expect(reckless.cues.at(-1)).toBe('loss');
});
