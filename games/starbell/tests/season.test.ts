import { expect, test } from 'bun:test';
import { fresh, parseSeason, pendingCharm, record, soundtrack } from '../src/season';

test('invalid progress cannot skip a charm tier or load arbitrary options', function () {
	const save = parseSeason({
		difficulty: 'magic', cast: 1, reduced: null, music: 3, sound: -1,
		finished: true, choices: ['petal', 'wish', 'fairy'], notes: [4, -1, '3'],
		best: { story: [null, { score: '50', medals: 99 }] },
	}, true);
	expect(save.choices).toEqual(['petal']);
	expect(save.finished).toBe(false);
	expect(save.difficulty).toBe('normal');
	expect(save.cast).toBe(false);
	expect(save.reduced).toBe(true);
	expect(save.music).toBe(0.8);
	expect(save.sound).toBe(0.8);
	expect(soundtrack(save)).toHaveLength(2);
	expect(save.best.story[1]).toEqual({ score: 0, medals: 0 });
	expect(parseSeason(null, false)).toEqual(fresh(false));
});

test('a won episode leaves an unclaimed charm accessible after reload and difficulty changes', function () {
	const save = fresh(false);
	expect(pendingCharm(save)).toBe(false);
	record(save, 0, 12345, 3, 1);
	const loaded = parseSeason(JSON.parse(JSON.stringify(save)), false);
	loaded.difficulty = 'story';
	expect(pendingCharm(loaded)).toBe(true);
	loaded.choices.push('ribbon');
	expect(pendingCharm(loaded)).toBe(false);
	expect(loaded.best.story).toEqual([]);
	expect(loaded.best.normal[0]?.score).toBe(12345);
});

test('replays preserve highest scores, stars and soundtrack unlocks independently', function () {
	const save = fresh(true);
	record(save, 0, 15000, 2, 1);
	expect(soundtrack(save)).toHaveLength(3);
	record(save, 0, 14600, 3, 3);
	record(save, 0, 8500, 1, 0);
	expect(save.best.normal[0]).toEqual({ score: 15000, medals: 3 });
	expect(soundtrack(save)).toHaveLength(4);
	save.choices = ['petal', 'nectar', 'comet', 'wish'];
	for (let i = 1; i < 5; i++) record(save, i, 22000, 2, 3);
	const loaded = parseSeason(save, false);
	expect(loaded.finished).toBe(true);
	expect(soundtrack(loaded)).toHaveLength(13);
	expect(pendingCharm(loaded)).toBe(false);
});
