import { expect, test } from 'bun:test';
import { battle, brace, fire, power, salvoWarning, tick } from '../src/combat';
import { allies, complete, location, newRun, ready, travel, validRun, world } from '../src/frontier';

test('a loaded freighter cannot shed capacity or dodge a patrol by detouring or reloading', function () {
	const run = newRun();
	run.gear.push(4);
	run.job = { kind: 'freight', target: 2, tons: 12, pay: 283 };
	expect(validRun({ ...run, gear: [] })).toBe(false);
	expect(travel(run, 2)).toBe(283);
	run.job = { kind: 'freight', target: 1, tons: 12, pay: 283 };
	const balance = run.money;
	travel(run, 3);
	travel(run, 1);
	expect(run.money).toBe(balance);
	const checkpoint: unknown = JSON.parse(JSON.stringify(run));
	if (!validRun(checkpoint)) throw new Error('Intercepted shipment must be resumable');
	expect(checkpoint.ambush).toBe(true);
	checkpoint.ambush = false;
	expect(complete(checkpoint, 'freight')).toBe(283);
	expect(complete(checkpoint, 'freight')).toBe(0);
	expect(checkpoint.money).toBe(balance + 283);
});

test('a timed brace protects an exposed gun deck, while hull damage wounds only the hands on that side', function () {
	const engagement = function (defend: boolean) {
		const b = battle(newRun(), function () {});
		b.player.shields.fill(0);
		b.countdown = .5;
		if (defend) brace(b);
		for (let i = 0; i < 120; i++) tick(b, 1 / 60, 0, 0);
		return b;
	};
	const open = engagement(false);
	expect(open.player.hp).toBeLessThan(open.player.max);
	expect(open.run.crew.find(c => c.station === 3)?.hp).toBeLessThan(100);
	expect(open.run.crew.find(c => c.station === 2)?.hp).toBe(100);
	const guarded = engagement(true);
	expect(guarded.player.hp).toBe(guarded.player.max);
	expect(guarded.run.crew.every(c => c.hp === 100)).toBe(true);
});

test('a distant contract and the last alliance survive a reload without moving legacy ports', function () {
	const run = newRun({ seed: 419351, size: 6 });
	run.hull = 3;
	run.gear = [4];
	run.jobs = 4;
	run.hunted = [0, 12, 46];
	run.surveyed = [1, 8];
	run.job = { kind: 'freight', target: 47, pay: 904, tons: 36 };
	const save: unknown = JSON.parse(JSON.stringify(run));
	if (!validRun(save)) throw new Error('The last sector must be resumable');
	expect(world(save)).toHaveLength(48);
	expect(world(save)).toEqual(world(run));
	expect(validRun({ ...save, universe: { seed: 419351, size: 3 } })).toBe(false);
	expect(travel(save, 47)).toBe(904);
	expect(allies(save)).toBe(2);
	expect(ready(save)).toBe(false);
	save.surveyed.push(47);
	expect(ready(save)).toBe(true);

	const legacy = newRun();
	expect(location(legacy, 5).name).toBe('Calico');
	expect(validRun({ ...legacy, port: 8 })).toBe(false);
});

test('a broadside leaves the hull displaced after the guns settle, even while turning', function () {
	const b = battle(newRun(), function () {});
	b.countdown = 30;
	const start = { x: b.player.x, y: b.player.y };
	const dx = b.enemy.x - start.x, dy = b.enemy.y - start.y;
	const displacement = function () {
		return ((start.x - b.player.x) * dx + (start.y - b.player.y) * dy) / Math.hypot(dx,dy);
	};
	fire(b);
	tick(b, 1 / 60, 0, 0);
	expect(displacement()).toBe(0);
	for (let i = 0; i < 240; i++) tick(b, 1 / 60, 0, 0);
	const first = displacement();
	expect(first).toBeGreaterThan(0);
	for (let i = 0; i < 600; i++) tick(b, 1 / 60, 1, 0);
	expect(displacement()).toBeGreaterThan(first);
	expect(Math.hypot(b.player.drift.x,b.player.drift.y)).toBeLessThan(.1);
});

test('a full-speed approach is unsafe until the pilot changes course and dodges the whole salvo', function () {
	const engage = function (reverse: boolean) {
		const b = battle(newRun(), function () {});
		power(b, 2);
		power(b, 2);
		for (let i = 0; i < 600 && !b.lock; i++) tick(b, 1 / 60, 0, 1);
		const warning = salvoWarning(b);
		if (!warning) throw new Error('Missing hostile fire warning');
		expect(warning.gap).toBeLessThan(0);
		expect(warning.safe).toBe(false);
		for (let i = 0; i < 360 && salvoWarning(b); i++) {
			expect(b.counter).toBe(0);
			tick(b, 1 / 60, 0, reverse ? -1 : 1);
		}
		return b;
	};
	const steady = engage(false);
	expect(steady.player.shields.some(hp => hp < steady.player.cap)).toBe(true);
	expect(steady.counter).toBe(0);
	const evasion = engage(true);
	expect(evasion.player.shields.every(hp => hp === evasion.player.cap)).toBe(true);
	expect(evasion.counter).toBeGreaterThan(0);
});
