import { expect, test } from 'bun:test';
import { grade, launch, step } from '../src/flight';
import { cleared, fit, parse, record, saved } from '../src/profile';

const idle = { x: 0, y: 0, shield: false, target: null };
const catchShots = { ...idle, shield: true };
const kit = fit(parse(null));
const dt = 1 / 60;

test('the field turns incoming fire into a single salvo, but cannot absorb a laser', function () {
	const f = launch(0, kit);
	for (const y of [0, 10, 20]) {
		f.shots.push({ x: f.pilot.x + 40, y: f.pilot.y + y, vx: -150, vy: 0, age: 0, damage: 1, kind: 'plasma' });
	}
	f.beams.push({ x: 900, y: f.pilot.y, vertical: false, delay: dt });
	step(f, catchShots, dt);
	expect(f.armor).toBe(f.maxArmor - 1);
	expect(f.shots).toHaveLength(0);
	step(f, idle, dt);
	step(f, idle, dt);
	expect(f.shots.filter(s => s.kind === 'missile')).toHaveLength(3);
	expect(f.stored).toBe(0);
});

test('a boss retry restores pre-boss rescues and points without promoting a no-rescue run', function () {
	const f = launch(0, kit);
	f.time = f.duration - dt;
	f.events = [];
	f.score = 12000;
	f.rescued = 5;
	step(f, idle, dt);
	f.score += 500;
	const retry = launch(0, kit, false, f.checkpoint);
	expect(retry.score).toBe(12000);
	expect(retry.rescued).toBe(5);
	expect(grade(retry)).toBe('B');
	retry.rescued = 0;
	expect(grade(retry)).toBe('C');
});

test('replays keep the best rank and score and only count unique rescues from completed flights', function () {
	const p = parse(null);
	const f = launch(0, kit);
	f.state = 'clear';
	f.rescued = 3;
	f.score = 12000;
	record(p, f);
	f.rescued = 4;
	f.score = 800;
	record(p, f);
	record(p, f);
	const next = launch(1, kit);
	next.rescued = 7;
	next.state = 'down';
	record(p, next);
	const stored = parse(JSON.parse(JSON.stringify(p)));
	expect(stored.book[0]).toMatchObject({ grade: 'A', score: 12000 });
	expect(cleared(stored)).toBe(1);
	expect(saved(stored)).toBe(3);
	expect(fit(stored).wing).toBe(false);
	next.state = 'clear';
	record(stored, next);
	expect(fit(stored).wing).toBe(true);
});
