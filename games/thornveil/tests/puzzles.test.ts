import { expect, test } from 'bun:test';
import { isSolved, isValid, puzzles, type Puzzle } from '../src/puzzles';

test('every grove has four solvable boards and each hint route can be drawn from either flower', () => {
	expect(puzzles).toHaveLength(6 * 4);
	for (const puzzle of puzzles) {
		const { size, thorns, solution } = puzzle;
		const cells = [...thorns, ...solution.flat()].sort((a, b) => a - b);
		expect(cells).toEqual(Array.from({ length: size * size }, (_, index) => index));

		for (const paths of [solution, solution.map(path => [...path].reverse())]) {
			const drawn = paths.map((): number[] => []);
			for (const [index, path] of paths.entries()) {
				const strand: number[] = [];
				drawn[index] = strand;
				for (const cell of path) {
					strand.push(cell);
					expect(isValid(puzzle, drawn)).toBe(true);
				}
			}
			expect(isSolved(puzzle, drawn)).toBe(true);
		}
	}
});

const meadow: Puzzle = {
	size: 4,
	thorns: [],
	pairs: [[0, 3], [12, 15], [8, 11]],
	solution: [[0, 4, 5, 1, 2, 6, 7, 3], [12, 13, 14, 15], [8, 9, 10, 11]],
};

test('connecting every pair falls short until the board is covered, including by a non-hint solution', () => {
	const top = [0, 1, 2, 3];
	const bottom = [12, 13, 14, 15];
	const direct = [top, bottom, [8, 9, 10, 11]];
	expect(isValid(meadow, direct)).toBe(true);
	expect(isSolved(meadow, direct)).toBe(false);
	expect(isSolved(meadow, [top, bottom, [8, 4, 5, 9, 10, 6, 7, 11]])).toBe(true);
});

test('unfinished strands cannot wrap rows, jump, cross, consume a flower or enter thorns', () => {
	expect(isValid(meadow, [[3, 4], [], []])).toBe(false);
	expect(isValid(meadow, [[0, 5], [], []])).toBe(false);
	expect(isValid(meadow, [[0, 1, 5], [12, 13, 9, 5], []])).toBe(false);
	expect(isValid(meadow, [[0, 4, 8], [], []])).toBe(false);
	expect(isValid(meadow, [[0, 1, 2, 3, 7], [], []])).toBe(false);
	expect(isValid({ ...meadow, thorns: [4] }, [[0, 4], [], []])).toBe(false);
});
