import { expect, test } from 'bun:test';
import { createGame, GUNS, RECHARGE, STEP, type Game, type Point } from '../src/simulation';

const advance = function (game: Game, seconds: number, aim: Point) {
	for (let i = 0; i < Math.round(seconds / STEP); i++) game.step(STEP, aim);
};

test('a short reversal travels down the deck even after the player has stopped moving', async function () {
	const game = await createGame();
	try {
		await game.start();
		const { guns, aim } = game.read().run;
		const near = guns.at(0);
		const far = guns.at(-1);
		if (!near || !far) throw new Error('Missing battery');
		advance(game, 0.25, { x: 0.96, y: 0.28 });
		expect(near.x).toBeGreaterThan(0.85);
		expect(far.x).toBe(aim.x);
		advance(game, 0.65, aim);
		expect(near.x).toBeCloseTo(aim.x);
		expect(far.x).toBeGreaterThan(0.8);
		advance(game, 0.55, aim);
		for (const gun of guns) {
			expect(gun.x).toBeCloseTo(aim.x);
			expect(gun.y).toBeCloseTo(aim.y);
		}
	} finally {
		await game.dispose();
	}
});

test('a broadside lands in stages over sustained fire, freezes on pause and recharges once', async function () {
	const reports: number[] = [];
	let normal = 0;
	let impacts = 0;
	let charges = 0;
	const game = await createGame({
		fire(position, heavy) {
			if (heavy) reports.push(position);
			else normal++;
		},
		impact(_x, heavy) { if (heavy) impacts++; },
		breach() {},
		ready() { charges++; },
	});
	try {
		await game.start();
		const { aim } = game.read().run;
		game.broadside();
		advance(game, 0.2, aim);
		expect(reports.length).toBeGreaterThan(0);
		expect(impacts).toBe(0);
		advance(game, 0.6, aim);
		expect(impacts).toBeGreaterThan(0);
		expect(reports.length).toBeLessThan(GUNS);
		expect(normal).toBeGreaterThan(GUNS);
		expect(game.read().enemies.some(({ components }) => components.enemy.push > 0)).toBe(true);
		const beforePause = reports.length;
		await game.pause();
		advance(game, RECHARGE, aim);
		expect(reports.length).toBe(beforePause);
		expect(charges).toBe(0);
		await game.resume();
		game.broadside();
		advance(game, 1.4, aim);
		expect(reports).toHaveLength(GUNS);
		expect(reports).toEqual([...reports].sort((a, b) => a - b));
		expect(impacts).toBe(GUNS);
		advance(game, RECHARGE - 2, aim);
		expect(charges).toBe(1);
		game.broadside();
		advance(game, 0.1, aim);
		expect(reports.length).toBeGreaterThan(GUNS);
	} finally {
		await game.dispose();
	}
});

test('holding opens a deep channel, then shifting the battery lets the swarm refill it', async function () {
	const game = await createGame();
	try {
		await game.start();
		const { aim } = game.read().run;
		const inChannel = function () {
			return game.read().enemies.filter(({ components: { enemy } }) =>
				Math.abs(enemy.x - aim.x) < 0.05 && enemy.y > aim.y - 0.35).length;
		};
		const initial = inChannel();
		expect(initial).toBeGreaterThan(0);
		advance(game, 1.5, aim);
		expect(inChannel()).toBeLessThan(initial / 4);
		advance(game, 4, { x: 0.08, y: 0.62 });
		expect(inChannel()).toBeGreaterThan(initial / 2);
	} finally {
		await game.dispose();
	}
});
