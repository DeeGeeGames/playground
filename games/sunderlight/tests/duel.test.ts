import { expect, test } from 'bun:test';
import { duel, step, type Duel } from '../src/duel';
import { intent, STEP, type Intent } from '../src/flight';
import { parse } from '../src/save';

const advance = function (d: Duel, seconds: number, input: Partial<Intent> = {}) {
	const cues: string[] = [];
	const action = { ...intent(), ...input };
	for (let i = 0; i < Math.round(seconds / STEP); i++) {
		step(d, action, cue => cues.push(cue));
		if (!d.life || !d.hp) break;
	}
	return cues;
};

test('canceling a lateral assault cannot grant lasting dodge immunity', function () {
	const d = duel(0, 'story', [], 1);
	advance(d, STEP, { assault: true });
	advance(d, 0.26, { x: 1 });
	expect(d.hero.lateral).toBeGreaterThan(0);
	advance(d, STEP, { assault: true });
	expect(advance(d, 8)).toContain('hurt');
	expect(d.life).toBeLessThan(100);
});

test('a sacrifice requires a live beam and never spends life during a quick boost', function () {
	const d = duel(0, 'story', [], 1);
	advance(d, STEP, { quick: true, beam: true, burn: true });
	expect(d.life).toBe(100);
	advance(d, 0.3);
	expect(advance(d, STEP, { beam: true, burn: true })).toContain('sacrifice');
	expect(d.life).toBeLessThanOrEqual(88);
});

test('a chained guardian survives strikes until a successful beam reversal', function () {
	const d = duel(0, 'story', [], 1);
	d.hp = 2;
	d.foe.set(0, 0, 12);
	advance(d, STEP, { strike: true });
	expect(d.hp).toBeGreaterThan(0);
	advance(d, 2.6, { beam: true });
	expect(d.phase).toBe('clash');
	expect(advance(d, 1.6, { focus: true })).toContain('surge');
	advance(d, 0.45, { focus: true });
	advance(d, 3);
	expect(d.clashes).toBe(1);
	expect(d.life).toBeGreaterThan(0);
	expect(d.hp).toBe(0);
});

test('overburn can kill the player even when no attacks are incoming', function () {
	const d = duel(1, 'story', [], 1);
	d.life = 5;
	d.clock = 8;
	advance(d, 6, { focus: true, beam: true });
	expect(d.life).toBe(0);
});

test('a previous ending does not erase the final choice on a second journey', function () {
	const next = parse(JSON.stringify({
		started: true, cleared: false, reward: true, path: ['fist', 'spring', 'echo', 'heart'],
		unlocked: 5, endings: [true, false],
	}));
	expect(next.stage).toBe(4);
	expect(next.cleared).toBe(false);
	expect(next.reward).toBe(true);
	expect(next.endings).toEqual([true, false]);
});
