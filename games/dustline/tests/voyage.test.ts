import { expect, test } from 'bun:test';
import { battle, brace, tick } from '../src/combat';
import { complete, newRun, travel, validRun } from '../src/frontier';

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
