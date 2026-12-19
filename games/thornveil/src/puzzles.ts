// Cells are numbered across each row. A strand can start at either flower.
export type Paths = readonly (readonly number[])[];

export interface Puzzle {
	readonly size: number;
	readonly thorns: readonly number[];
	readonly pairs: readonly (readonly [number, number])[];
	readonly solution: Paths;
}

const onBoard = function (size: number, cell: number): boolean {
	return Number.isInteger(cell) && cell >= 0 && cell < size * size;
};

export const adjacent = function (size: number, a: number, b: number): boolean {
	return onBoard(size, a) && onBoard(size, b)
		&& Math.abs(a % size - b % size) + Math.abs(Math.floor(a / size) - Math.floor(b / size)) === 1;
};

// Also accepts unfinished boards, including [] for each untouched pair.
export const isValid = function (puzzle: Puzzle, paths: Paths): boolean {
	const { size, pairs, thorns } = puzzle;
	if (paths.length !== pairs.length) return false;
	const occupied = new Set(thorns);
	const flowers = new Set(pairs.flat());
	for (const [index, [a, b]] of pairs.entries()) {
		const path = paths[index];
		if (!path) return false;
		if (!path.length) continue;
		if (path[0] !== a && path[0] !== b) return false;
		const target = path[0] === a ? b : a;
		let previous: number | undefined;
		for (const [step, cell] of path.entries()) {
			if (occupied.has(cell)) return false;
			if (previous !== undefined && !adjacent(size, previous, cell)) return false;
			if (step > 0 && flowers.has(cell) && (cell !== target || step !== path.length - 1)) return false;
			occupied.add(cell);
			previous = cell;
		}
	}
	return true;
};

export const isSolved = function (puzzle: Puzzle, paths: Paths): boolean {
	// A valid covering must include every flower, each at the end of its own strand.
	const covered = paths.reduce((sum, path) => sum + path.length, puzzle.thorns.length);
	return covered === puzzle.size * puzzle.size && isValid(puzzle, paths);
};

// Derive flower positions from the hint routes so the two never drift apart.
const board = function (size: number, thorns: readonly number[], solution: Paths): Puzzle {
	const pairs = solution.map(function (path): readonly [number, number] {
		const start = path[0];
		const end = path.at(-1);
		if (start === undefined || end === undefined || start === end) throw new Error('Missing flower pair');
		return [start, end];
	});
	return { size, thorns, pairs, solution };
};

export const puzzles: readonly Puzzle[] = [
	// Foxglove Gate
	board(4, [], [
		[0, 1, 2, 3],
		[6, 5, 4, 8, 12],
		[7, 11, 15, 14],
		[10, 9, 13],
	]),
	board(4, [], [
		[3, 2, 1, 5],
		[0, 4, 8, 9, 10],
		[6, 7, 11, 15, 14, 13, 12],
	]),
	board(4, [], [
		[1, 0, 4, 8, 9],
		[5, 6, 10, 14, 13, 12],
		[2, 3, 7, 11, 15],
	]),
	board(5, [], [
		[2, 1, 0, 5, 10],
		[12, 17, 22, 21, 20],
		[3, 4, 9, 14, 19],
		[15, 16, 11, 6, 7, 8, 13, 18, 23, 24],
	]),

	// The Glassmere
	board(5, [12], [
		[8, 13, 18, 17, 16, 21, 20],
		[5, 0, 1, 2, 3, 4, 9],
		[7, 6, 11, 10, 15],
		[14, 19, 24, 23, 22],
	]),
	board(5, [7, 17], [
		[6, 11, 12, 13, 8],
		[3, 4, 9, 14, 19, 24],
		[16, 21, 22, 23, 18],
		[2, 1, 0, 5, 10, 15, 20],
	]),
	board(5, [], [
		[3, 4, 9, 14, 19, 24, 23, 22, 21, 20],
		[0, 5, 6, 11, 12],
		[1, 2, 7, 8, 13, 18, 17, 16, 15, 10],
	]),
	board(5, [6, 13, 16], [
		[18, 17, 12, 11, 10, 15, 20, 21],
		[19, 24, 23, 22],
		[3, 4, 9, 14],
		[5, 0, 1, 2, 7, 8],
	]),

	// Lantern Hollow
	board(5, [], [
		[3, 2, 1, 0, 5],
		[4, 9, 8, 7, 6, 11, 10, 15, 20],
		[16, 21, 22, 23, 18],
		[17, 12, 13, 14, 19, 24],
	]),
	board(6, [14, 15, 20, 21], [
		[1, 0, 6, 12, 18, 24, 30, 31, 32],
		[23, 29, 35, 34, 33],
		[9, 10, 16, 22, 28, 27],
		[3, 4, 5, 11, 17],
		[2, 8, 7, 13, 19, 25, 26],
	]),
	board(6, [], [
		[2, 8, 9, 10, 16, 22],
		[3, 4, 5, 11, 17, 23, 29, 28, 27, 21],
		[0, 1, 7, 13, 19, 25],
		[6, 12, 18, 24, 30, 31],
		[15, 14, 20, 26, 32, 33, 34, 35],
	]),
	board(6, [9, 26], [
		[1, 0, 6, 12, 18, 24, 30],
		[7, 8, 2, 3, 4, 10, 16, 15, 21, 20],
		[5, 11, 17, 23, 22, 28, 27],
		[14, 13, 19, 25, 31, 32, 33, 34, 35, 29],
	]),

	// The Drowned Chapel
	board(6, [7, 10, 25, 28], [
		[13, 19, 20, 26, 32, 33],
		[12, 18, 24, 30, 31],
		[27, 21, 22, 23, 29, 35, 34],
		[4, 5, 11, 17, 16, 15, 14, 8],
		[6, 0, 1, 2, 3, 9],
	]),
	board(6, [], [
		[0, 1, 7, 13, 19, 20, 21],
		[9, 10, 16, 22, 28, 27, 26, 25],
		[6, 12, 18, 24, 30, 31, 32, 33, 34, 35, 29],
		[15, 14, 8, 2, 3, 4, 5, 11, 17, 23],
	]),
	board(6, [14], [
		[10, 9, 8, 7, 13, 19, 20, 21],
		[1, 0, 6, 12, 18, 24, 30, 31],
		[15, 16, 22, 28, 27],
		[2, 3, 4, 5, 11],
		[17, 23, 29, 35, 34, 33, 32, 26, 25],
	]),
	board(6, [], [
		[18, 24, 30, 31, 32, 26, 20, 21],
		[25, 19, 13, 7, 8, 9, 10, 11, 17, 23, 29, 35, 34],
		[14, 15, 16, 22, 28, 27, 33],
		[5, 4, 3, 2, 1, 0, 6, 12],
	]),

	// Briar Crown
	board(7, [3, 21, 27, 45], [
		[12, 19, 18, 17, 16],
		[2, 1, 0, 7, 14, 15, 22, 29, 36, 37, 38],
		[23, 24, 25, 26, 33, 40],
		[8, 9, 10, 11, 4, 5, 6, 13, 20],
		[30, 31, 32, 39, 46, 47, 48, 41, 34],
		[28, 35, 42, 43, 44],
	]),
	board(7, [16, 18, 30, 32], [
		[23, 22, 29, 36, 37, 44, 45, 46, 47, 48],
		[3, 4, 11, 12, 19, 26, 33],
		[2, 1, 0, 7, 14, 21, 28, 35, 42, 43],
		[5, 6, 13, 20, 27, 34, 41, 40, 39, 38, 31],
		[15, 8, 9, 10, 17, 24, 25],
	]),
	board(7, [], [
		[14, 7, 0, 1, 2, 9, 16, 23, 24],
		[4, 11, 12, 19, 26],
		[8, 15, 22, 21, 28, 35, 42],
		[30, 29, 36, 43, 44, 45, 46, 47, 48, 41],
		[5, 6, 13, 20, 27, 34, 33, 40, 39, 38, 37],
		[3, 10, 17, 18, 25, 32, 31],
	]),
	board(7, [9, 24, 39], [
		[38, 31, 30, 29, 28, 35, 42, 43],
		[0, 7, 14, 21, 22, 23, 16, 17, 18, 25, 32, 33, 40],
		[11, 4, 5, 6, 13, 20],
		[12, 19, 26, 27, 34, 41, 48, 47, 46, 45, 44, 37, 36],
		[10, 3, 2, 1, 8, 15],
	]),

	// The Heartwood
	board(7, [24], [
		[15, 22, 23, 30, 37, 38, 39, 40],
		[10, 11, 12, 19, 26, 25, 32, 31],
		[35, 42, 43, 44, 45, 46, 47, 48, 41],
		[18, 17, 16, 9, 8, 7, 14, 21, 28, 29, 36],
		[0, 1, 2, 3, 4, 5, 6, 13, 20, 27, 34, 33],
	]),
	board(7, [16, 32], [
		[36, 37, 44, 45, 46, 47, 48, 41],
		[29, 28, 35, 42, 43],
		[8, 9, 10, 17, 24, 25, 26, 19, 12],
		[5, 6, 13, 20, 27, 34, 33, 40],
		[21, 22, 23, 30, 31, 38, 39],
		[15, 14, 7, 0, 1, 2, 3, 4, 11, 18],
	]),
	board(7, [], [
		[15, 22, 29, 36, 37, 38, 31],
		[30, 23, 16, 9, 8, 7, 14, 21, 28, 35, 42, 43, 44, 45],
		[0, 1, 2, 3, 10, 17, 24, 25, 32],
		[12, 13, 20, 27, 34, 41, 48, 47],
		[6, 5, 4, 11, 18, 19, 26, 33, 40, 39, 46],
	]),
	board(7, [], [
		[20, 13, 6, 5, 4, 3, 2, 1, 0, 7, 14, 21, 22, 23],
		[16, 17, 18, 25, 32, 39, 38, 37, 36],
		[15, 8, 9, 10, 11, 12, 19, 26, 27, 34, 41, 48],
		[24, 31, 30, 29, 28, 35, 42, 43, 44, 45, 46, 47, 40, 33],
	]),
];
