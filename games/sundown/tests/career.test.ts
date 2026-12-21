import { expect, test } from 'bun:test';
import { simulate } from '../src/flight';
import { buildWorld, deed, flagship, offerings, settle, warrant } from '../src/frontier';
import { snapshot, restore } from '../src/save';
import { sign } from '../src/story';
import type { World } from '../src/model';

const resume = function (w: World) {
	const data: unknown = JSON.parse(JSON.stringify(snapshot(w)));
	const next = restore(data);
	if (!next) throw new Error('Career cannot be resumed');
	return next;
};

test('a freight loop and early flagship kill cannot skip the water pact, and the deed pays only once across reloads', function () {
	const w = buildWorld();
	w.captain.defeated.push(flagship);
	w.ships = w.ships.filter(s => s.id !== flagship);
	for (let n = 0; n < 5; n++) {
		const job = offerings(w).find(j => j.type === 'freight');
		if (!job) throw new Error('Missing dispatch');
		w.captain.contract = job;
		w.captain.port = job.target;
		settle(w, job.target, 0, '');
	}
	expect(deed(w)).toBeFalse();
	w.captain.visits = [5, 8, 7];
	sign(w, 1);
	w.story.paid = 2500;
	for (const target of [0, 1, 0, 3]) {
		expect(deed(w)).toBeFalse();
		w.captain.contract = { target, type: 'freight', goods: 'mail', pay: 200, tons: 1 };
		settle(w, target, 0, '');
	}
	const cash = w.captain.cash;
	expect(deed(w)).toBeTrue();
	const free = resume(w);
	expect(deed(free)).toBeFalse();
	expect(free.captain.cash).toBe(cash + 1500);
	warrant(free);
	const hunted = resume(free);
	expect(hunted.ships.find(s => s.id === hunted.story.warrant)?.hull).toBe(3);
});

test('saving with a hostile volley in flight preserves the hit, wounds and shield clock', function () {
	const w = buildWorld();
	const target = w.ships[0];
	if (!target) throw new Error('No contact');
	Object.assign(target, { x: 600, y: 0, z: 0, yaw: 0, delay: 0 });
	w.player.shields.fill(0);
	w.braceWait = 16;
	const tick = function (world: World) {
		simulate(world, { thrust: 0, yaw: 0, lift: 0, fire: false }, 1 / 60, () => {});
	};
	for (let i = 0; i < 600 && !w.shots.length; i++) tick(w);
	expect(w.shots.some(shot => shot.hostile)).toBeTrue();
	const copy = resume(w);
	for (let i = 0; i < 200; i++) {
		tick(w);
		tick(copy);
	}
	expect(w.player.hp).toBeLessThan(w.player.max);
	expect(copy.player.hp).toBe(w.player.hp);
	expect(copy.player.systems).toEqual(w.player.systems);
	expect(copy.captain.crew).toEqual(w.captain.crew);
	expect(copy.braceWait).toBe(w.braceWait);
});
