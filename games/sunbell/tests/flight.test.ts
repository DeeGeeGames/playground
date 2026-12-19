import { expect, test } from 'bun:test';
import { createFlight, guide, launch, MAX_ANGLE, ring, stars, step, type Flight } from '../src/flight';
import { campaign, type Board } from '../src/routes';

// Search legal shots on copies of the live simulation. This keeps the medal
// targets achievable without pinning the tests to exact replay coordinates.
const bestShot = function(initial: Flight) {
	let best = initial;
	let bestValue = -Infinity;
	for (let i = -10; i <= 10; i++) {
		for (const delay of [0.15, 0.4, 0.8, 1.2]) {
			const next = structuredClone(initial);
			launch(next, MAX_ANGLE * i / 10);
			step(next, delay);
			ring(next);
			step(next, 20);
			const reserve = next.phase === 'won' ? 0 : next.shots * 400;
			const value = next.score + reserve - next.remaining * 320;
			if (value > bestValue) {
				best = next;
				bestValue = value;
			}
		}
	}
	best.events.length = 0;
	return best;
};

for (let i = 0; i < 48; i++) {
	const board = campaign(i);
	test(`${board.name} can be completed with three stars`, () => {
		let game = createFlight(board);
		for (let turns = 0; game.phase === 'aim' && turns < 15; turns++) game = bestShot(game);
		expect(game.phase).toBe('won');
		expect(stars(game)).toBe(3);
	});
}

test('one Ring travels through the whole split and relay network on the last shot', () => {
	const board: Board = {
		...campaign(0),
		shots: 1,
		pegs: [
			{ id: 0, kind: 'split', x: 360, y: 202, r: 20 },
			{ id: 1, kind: 'relay', x: 300, y: 230, r: 20 },
			{ id: 2, kind: 'relay', x: 600, y: 400, r: 20 },
			{ id: 3, kind: 'bell', x: 650, y: 440, r: 23 },
		],
	};
	const game = createFlight(board, { width: 3 });
	step(game, 1.5);
	launch(game, 0);
	step(game, 0.25);
	expect(game.balls).toHaveLength(3);
	expect(ring(game)).toBe(true);
	expect(ring(game)).toBe(false);
	expect(game.remaining).toBe(0);
	expect(game.combo).toBe(4);
	step(game, 10);
	expect(game.balls).toHaveLength(0);
	expect(game.phase).toBe('won');
	expect(game.shots).toBe(1);
	expect(game.events.filter(e => e.type === 'catch')).toHaveLength(1);
});

test('aim previews and display frame rate cannot change a shot’s outcome', () => {
	const board = campaign(47);
	const reference = createFlight(board);
	launch(reference, 0);
	step(reference, 0.75);
	ring(reference);
	step(reference, 12);

	for (const fps of [24, 60, 144]) {
		const game = createFlight(board);
		for (const angle of [-1, 0, 1]) guide(game, angle);
		launch(game, 0);
		for (let i = 0; i < 0.75 * fps; i++) step(game, 1 / fps);
		ring(game);
		for (let i = 0; i < 12 * fps; i++) step(game, 1 / fps);
		expect(game.events).toEqual(reference.events);
		expect(game.score).toBe(reference.score);
		expect(game.catcher).toEqual(reference.catcher);
	}
});
