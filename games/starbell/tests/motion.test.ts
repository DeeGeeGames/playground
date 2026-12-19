import { expect, test } from 'bun:test';
import { createCombat, createDuel, tick, type Combat, type Input } from '../src/combat';
import { createMotion, enemyPhase, flightPose, turnFrame } from '../src/motion';

const playback = function (combat: Combat) {
	const motion = createMotion();
	const sample = function (fraction: number) { return motion.sample(combat, fraction); };
	const step = function (input: Partial<Input> = {}) {
		motion.beforeTick(combat);
		tick(combat, { dx: 0, dy: 0, cast: false, burst: false, twirl: false, ...input });
		motion.afterTick(combat);
		return sample(1);
	};
	return { sample, step };
};

test('display frames interpolate travel without changing combat, including on a new shot’s first tick', function () {
	const c = createCombat(0, 'normal', ['fairy']);
	const { step, sample } = playback(c);
	const start = c.hero.x;
	step({ dx: 1, cast: true });
	const bullet = c.bullets[0];
	if (!bullet) throw new Error('Missing cast');
	const saved = structuredClone(c);
	const wand = { x: start + 33, y: c.hero.y - 18 };
	const half = sample(0.5);
	expect(half.at(c.hero).x).toBeCloseTo((start + c.hero.x) / 2);
	expect(sample(0).shot(bullet, wand)).toEqual(wand);
	expect(half.shot(bullet, wand).x).toBeGreaterThan(wand.x);
	expect(half.shot(bullet, null).x).toBeCloseTo(bullet.x - bullet.vx / 120);
	expect(c).toEqual(saved);
	const previous = sample(1).shot(bullet, wand);
	step({ dx: 1 });
	expect(sample(0).shot(bullet, wand)).toEqual(previous);
	expect(sample(1).shot(bullet, wand)).toEqual({ x: bullet.x, y: bullet.y });
});

test('reversing in flight visits every pitch drawing in order, even with cast held', function () {
	const { step } = playback(createCombat(0, 'normal'));
	for (let i = 0; i < 10; i++) step({ dy: -1, cast: true });
	const frames = new Set<number>();
	for (let i = 0; i < 20; i++) {
		const { steering, time } = step({ dy: 1, cast: true });
		const pose = flightPose(steering, time, false);
		expect(pose.strip).toBe('pitch');
		frames.add(Math.round(pose.phase * 7));
	}
	expect([...frames]).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
	for (let i = 0; i < 20; i++) {
		const { steering, time } = step({ dx: -1, cast: true });
		const pose = flightPose(steering, time, false);
		expect(['pitch', 'speed']).toContain(pose.strip);
		if (i === 19) expect(pose).toMatchObject({ strip: 'speed', phase: expect.closeTo(0, 2) });
	}
});

test('one twirl uses all twelve drawings and finishes facing right within the original dodge', function () {
	const c = createCombat(0, 'normal');
	const { step } = playback(c);
	const frames = new Set<number>();
	for (let i = 0; i < 15; i++) {
		step({ twirl: true });
		frames.add(turnFrame(c.hero.dash));
	}
	expect([...frames]).toEqual([10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
	step();
	expect(c.hero.dash).toBe(0);
});

test('the toad winds up and recovers over multiple drawings with decorative motion disabled', function () {
	const c = createDuel(0, 'normal');
	const { step } = playback(c);
	const windup = new Set<number>();
	const recovery = new Set<number>();
	for (let i = 0; i < 165; i++) {
		const frame = step();
		const boss = c.boss;
		if (!boss) throw new Error('Missing boss');
		const phase = enemyPhase(boss, boss.age, frame.gesture(boss).pose, true);
		(boss.turn === 0 ? windup : recovery).add(Math.round(phase * 7));
	}
	expect([...windup]).toEqual([1, 2, 3, 4, 5, 6, 7]);
	expect([...recovery]).toEqual([...windup].reverse());
});

test('the tongue visibly reaches the princess on the damage tick, even at zero display fraction', function () {
	const c = createDuel(4, 'normal');
	const { step, sample } = playback(c);
	for (let i = 0; i < 360; i++) {
		step();
		const strike = c.strikes.find(s => s.live && s.kind === 'tongue');
		if (!strike || !c.events.some(event => event.kind === 'hurt')) continue;
		const fraction = sample(0).progress(strike);
		const x = strike.x + (strike.endX - strike.x) * fraction;
		const y = strike.y + (strike.endY - strike.y) * fraction;
		expect(Math.hypot(c.hero.x - x, c.hero.y - y)).toBeLessThanOrEqual(strike.r + 13);
		return;
	}
	throw new Error('Expected tongue damage');
});
