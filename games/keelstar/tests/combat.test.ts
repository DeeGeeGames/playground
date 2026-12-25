import { expect, test } from 'bun:test';
import { act, createBattle, returnFire, shot } from '../combat';

test('the reply preview accounts for a lethal rear approach and removes a destroyed attacker', function () {
	const b = createBattle('space', ['frigate', 'cruiser'], ['cruiser'], 1);
	const approach = function (q: number, r: number) {
		return act(b, { type: 'move', id: 0, to: { q, r } });
	};
	const exposed = approach(-1, 1);
	expect(returnFire(exposed, 0)).toMatchObject({ count: 1, hit: { damage: 7, flank: true } });
	expect(returnFire(approach(0, 0), 0)).toMatchObject({ hit: { damage: 5, flank: false } });
	const fired = act(exposed, { type: 'fire', id: 0, target: 2 });
	const support = act(fired, { type: 'move', id: 1, to: { q: -1, r: 0 } });
	const backed = act(support, { type: 'fire', id: 1, target: 2 });
	const reply = act(act(backed, { type: 'end' }), { type: 'move', id: 2, to: { q: 0, r: 0 } });
	const hit = act(reply, { type: 'fire', id: 2, target: 0 });
	expect(hit.units[0]?.hp).toBe(0);
	const pivot = act(act(hit, { type: 'end' }), { type: 'rotate', id: 1, step: -1 });
	const kill = act(pivot, { type: 'fire', id: 1, target: 2 });
	expect(kill.winner).toBe(0);
	expect(returnFire(kill, 1)).toBeNull();
});

test('an angled approach brings the broadside to bear and spends the pivot', function () {
	const opening = createBattle('space', ['cruiser'], ['cruiser'], 3);
	const approach = function (r: number) {
		const battle = act(opening, { type: 'move', id: 0, to: { q: -1, r } });
		const [ship, enemy] = battle.units;
		if (!ship || !enemy) throw Error('Missing cruiser');
		const forecast = shot(battle, ship, enemy);
		const pivot = act(battle, { type: 'rotate', id: 0, step: 1 });
		expect(pivot).toEqual(battle);
		const volley = act(battle, { type: 'fire', id: 0, target: 1 });
		expect(volley.units[1]?.hp).toBe(enemy.hp - (forecast?.damage ?? 0));
		return forecast;
	};
	expect(approach(0)).toMatchObject({ broadside: false, damage: 2 });
	expect(approach(1)).toMatchObject({ broadside: true, damage: 5 });
});
