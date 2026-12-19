import { expect, test } from 'bun:test';
import { at, begin, empty, readBook, type Journey } from '../src/journey';
import { puzzles } from '../src/puzzles';
import { Weave } from '../src/weave';

test('a damaged journey does not cost other couples their autosaves or endings', function () {
	const saved = { ...begin(1), paths: [[3, 2, 1], [], []] };
	const broken = { ...saved, paths: [[3, 4], [], []] };
	const book = readBook({ journeys: [saved, broken, { ...begin(), stage: 'ending' }], endings: [[1, 2], [9]] });
	expect(book.journeys[0]).toEqual(saved);
	expect(book.journeys[1]).toBeNull();
	expect(book.journeys[2]).toBeNull();
	expect(book.endings[0]).toEqual([1, 2]);
	expect(book.endings[1]).toEqual([]);
});

test('a discovery survives closing the game before the date and requires a finished board', function () {
	const saved: Journey = { ...begin(7, [2]), stage: 'cleared', assisted: true, paths: at(puzzles, 7).solution };
	const unfinished = { ...saved, paths: empty(7) };
	const book = readBook({ journeys: [saved, unfinished] });
	expect(book.journeys[0]).toEqual(saved);
	expect(book.journeys[1]).toBeNull();
	const board = new Weave(saved.level, saved.paths, saved.assisted, { play: () => {} });
	expect(board.solved).toBe(true);
});

test('undoing a reset restores the hint penalty along with the thread', function () {
	const board = new Weave(0, empty(0), false, { play: () => {} });
	board.hint();
	const hinted = board.paths;
	board.reset();
	expect(board.assisted).toBe(false);
	board.undo();
	expect(board.paths).toEqual(hinted);
	expect(board.assisted).toBe(true);
});

test('changing flowers by tap cannot extend the previous path into the new one', function () {
	const board = new Weave(0, empty(0), false, { play: () => {} });
	board.draw(0, true);
	board.draw(12, true);
	for (const cell of [8, 4, 5, 6]) board.draw(cell, false);
	expect(board.paths[0]).toEqual([0]);
	expect(board.connected(1)).toBe(true);
});
