import { expect, test } from 'bun:test';
import { dock } from '../src/dock';
import { simulate } from '../src/flight';
import { buildWorld, deed, flagship, offerings, refit, settle, warrant } from '../src/frontier';
import { snapshot, restore } from '../src/save';
import { jump } from '../src/travel';
import { point } from '../src/model';
import { bellfoundry, nightjar, sectorOf, tallOrder } from '../src/sectors';
import { cleared, sign } from '../src/story';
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

test('a claim and the frozen mail unlock new waters without losing a signed bounty, a wounded mark or a collected bond', function () {
	const w = buildWorld(479);
	const mark = w.ships[0];
	if (!mark) throw new Error('Missing bounty');
	mark.hp -= 53;
	w.captain.contract = { type: 'bounty', target: mark.id, goods: mark.name, pay: 380, tons: 0 };
	expect(jump(w, 'Frostline')).toBeTruthy();
	w.captain.visits.push(5);
	w.quiet = 0;
	expect(jump(w, 'Frostline')).toBeTruthy();
	expect(w.story.sector).toBe('Rim');
	w.quiet = 6;
	expect(jump(w, 'Frostline')).toBe('');
	expect(w.ships.some(s => s.id === mark.id)).toBeFalse();
	const bond = w.localSites.find(s => s.kind === 'cache');
	if (!bond) throw new Error('Missing ice bond');
	Object.assign(w.player, point(bond));
	simulate(w, { thrust: 0, yaw: 0, lift: 0, fire: false }, 1 / 60, () => {});
	const ice = resume(w);
	expect(ice.sites[bond.id]?.taken).toBeTrue();
	expect(ice.captain.contract?.target).toBe(mark.id);
	ice.captain.visits.push(8);
	sign(ice, 1);
	expect(jump(ice, 'Cinder Crown')).toBeTruthy();
	ice.captain.visits.push(nightjar);
	expect(jump(ice, 'Cinder Crown')).toBe('');
	const crown = resume(ice);
	expect(jump(crown, 'Rim')).toBe('');
	expect(crown.ships.find(s => s.id === mark.id)?.hp).toBe(mark.hp);
	expect(crown.captain.contract?.target).toBe(mark.id);
});

test('only the pledged expedition clears the water dispute and neither side can skip the lien or flagship', function () {
	for (const choice of [1, 2] as const) {
		const w = buildWorld();
		w.captain.visits.push(5, nightjar);
		sign(w, choice);
		jump(w, 'Cinder Crown');
		w.captain.visits.push(choice === 1 ? tallOrder : bellfoundry);
		expect(cleared(w)).toBeFalse();
		w.captain.visits.push(choice === 1 ? bellfoundry : tallOrder);
		expect(cleared(w)).toBeTrue();
		expect(deed(w)).toBeFalse();
		jump(w, 'Rim');
		w.captain.defeated.push(flagship);
		w.ships = w.ships.filter(s => s.id !== flagship);
		expect(deed(w)).toBeFalse();
		w.story.paid = choice === 1 ? 2500 : 1750;
		const resumed = resume(w);
		expect(deed(resumed)).toBeTrue();
		expect(deed(resume(resumed))).toBeFalse();
	}
});

test('a pre-sector captain keeps the original market pressures, cargo and live traffic after migration', function () {
	const w = buildWorld(55);
	const old = snapshot(w);
	const { sector, ...story } = old.story;
	const life = { ...old.captain.life, pressure: Array.from({ length: 25 }, (_, i) => i % 10) };
	life.cargo[1] = 3;
	life.basis[1] = 75;
	const loaded = restore({
		...old, story, captain: { ...old.captain, life },
		traffic: old.traffic.filter(s => sectorOf(s.id) === sector),
	});
	if (!loaded) throw new Error('Legacy log dropped');
	expect(loaded.captain.life.pressure[9]).toBe(5);
	expect(loaded.captain.life.pressure[14]).toBe(0);
	expect(loaded.captain.life.cargo[1]).toBe(3);
	expect(loaded.ships).toHaveLength(w.ships.length);
	loaded.captain.visits.push(5);
	expect(jump(loaded, 'Frostline')).toBe('');
	expect(resume(loaded).ships.some(s => s.faction === 'raider')).toBeTrue();
});

test('flooding the Rime ice market cannot charge a broke captain for selling or corrupt the save', function () {
	for (const bulk of [true, false]) {
		const w = buildWorld(92301);
		w.captain.visits.push(5);
		jump(w, 'Frostline');
		refit(w, 3, true);
		const life = w.captain.life;
		life.cargo[1] = 35;
		life.basis[1] = 420;
		w.captain.cash = 0;
		const sale = function (all: boolean) {
			const options = dock(w, 'Market', () => {}, () => {}, { good: 1 });
			const action = options[all ? 3 : 2];
			if (!action) throw new Error('Missing sale');
			action.run();
		};
		for (let i = 0; i < 10; i++) sale(false);
		w.captain.cash = 0;
		if (bulk) sale(true);
		else for (let i = 0; i < 25; i++) sale(false);
		const after = resume(w);
		expect(after.captain.life.cargo[1]).toBe(0);
		expect(after.captain.cash).toBeGreaterThanOrEqual(25);
	}
});
