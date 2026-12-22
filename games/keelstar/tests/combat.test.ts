import { expect, test } from 'bun:test';
import { act, createBattle, shot } from '../combat';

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
