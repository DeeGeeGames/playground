import { expect, test } from 'bun:test';
import { canBoard, fire, gunnery, incoming } from '../src/combat';
import { buildWorld, raider } from '../src/frontier';
import { cycleAim } from '../src/systems';

const silent = function () {};
const duel = function (range: number) {
	const w = buildWorld();
	const mark = raider(2);
	w.ships = [mark];
	w.player.target = mark.id;
	Object.assign(mark, { x: range, y: 0, z: 0, yaw: 0, target: w.player.id, delay: 0 });
	const tick = function (until: () => boolean) {
		for (let i = 0; i < 600 && !until(); i++) gunnery(w, 1 / 60, silent);
		expect(until()).toBe(true);
	};
	return { w, mark, tick };
};

test('retasking the battery cannot redirect a launched precision salvo or erase a boarding opportunity', function () {
	const { w, mark, tick } = duel(455);
	mark.shields.fill(0);
	mark.delay = 20;
	w.captain.tiers[0] = 2;
	cycleAim(w);
	fire(w, silent);
	tick(() => w.player.volley > 0);
	expect(w.shots.length).toBeGreaterThan(0);
	cycleAim(w);
	tick(() => !w.shots.length);
	expect(mark.systems.hp[0]).toBe(0);
	expect(mark.systems.hp[1]).toBe(100);
	expect(mark.hp).toBeGreaterThan(mark.max * 0.38);
	expect(canBoard(w, mark)).toBe(true);
});

test('crossing behind cover after an enemy broadside removes the brace warning and stops live shells', function () {
	const { w, mark, tick } = duel(900);
	tick(() => mark.volley > 0);
	expect(incoming(w)).toContain('Salvo');
	w.rocks.push({ x: 210, y: 0, z: 0, radius: 90 });
	expect(incoming(w)).toBe('');
	tick(() => !w.shots.length);
	expect(w.player.shields.every((hp) => hp === w.player.cap)).toBe(true);
	expect(w.player.hp).toBe(w.player.max);
});

test('loaded flak can counter a boarding pod even when the launcher is out of gun range', function () {
	const { w, mark, tick } = duel(1200);
	mark.volley = 3;
	w.player.weapon = 3;
	w.captain.fitted = [0, 3];
	w.captain.tiers[3] = 1;
	tick(() => incoming(w).includes('Fire flak'));
	fire(w, silent);
	expect(w.shots.some((s) => s.type === 'pod')).toBe(false);
	expect(w.player.reload[3]).toBeGreaterThan(0);
	expect(w.braceWait).toBe(0);
	expect(mark.hp).toBe(mark.max);
});
