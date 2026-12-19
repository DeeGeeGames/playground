import { expect, test } from 'bun:test';
import { startBattle, stepBattle } from '../src/battle';
import { spawn } from '../src/fleet';
import type { Battle, Loadout, Orders } from '../src/rules';

const tug: Loadout = { armor: 0, winch: 0, engine: 0, head: 'iron', difficulty: 'skipper' };
const idle: Orders = { move: { x: 0, y: 0 }, aim: { x: 0, y: -1 }, cast: false, boost: false, special: false };
const casting = { ...idle, cast: true };
const advance = function (battle: Battle, ticks: number, orders = idle) {
	for (let i = 0; i < ticks; i++) stepBattle(battle, orders, 1 / 120);
};

const firingLane = function () {
	const battle = startBattle(0, tug);
	battle.foes = [];
	for (const y of [0, -5]) spawn(battle, 'tower', 0, y);
	spawn(battle, 'tower', 6, 0);
	return battle;
};

test('a tap hits twice per target and a charged release adds an immediate strike along the line', function () {
	const tap = firingLane();
	advance(tap, 1, casting);
	advance(tap, 120);
	expect(tap.combo).toBe(4);
	expect(tap.kills).toBe(0);

	const charged = firingLane();
	advance(charged, 240, casting);
	expect(charged.combo).toBe(2);
	advance(charged, 1);
	expect(charged.combo).toBe(4);
	advance(charged, 60);
	expect(charged.kills).toBe(2);
	expect(charged.foes.map(foe => foe.x)).toEqual([6]);
});

test('the chain stops incoming shells and torpedoes, but only the returning ball clears a mine', function () {
	const b = firingLane();
	advance(b, 60, casting);
	for (const kind of ['shell', 'torpedo', 'mine'] as const) {
		b.shots.push({ kind, x: 0, y: 4, vx: 0, vy: kind === 'mine' ? 0 : 10, radius: 0.5 });
	}
	advance(b, 1, casting);
	expect(b.shots.map(shot => shot.kind)).toEqual(['mine']);
	advance(b, 60);
	expect(b.shots).toHaveLength(0);
	expect(b.ship.hp).toBe(b.ship.maxHp);
});

test('a fatal mine on the final escort tick takes precedence over opening extraction', function () {
	const b = startBattle(2, tug);
	if (!b.convoy) throw new Error('Expected an escort contract');
	b.convoy.x = 22.999;
	b.convoy.hp = 1;
	b.shots.push({ kind: 'mine', x: 23, y: 0, vx: 0, vy: 0, radius: 0.6 });
	advance(b, 1);
	expect(b.result).toBe('lost');
	expect(b.exit).toBeNull();
});
