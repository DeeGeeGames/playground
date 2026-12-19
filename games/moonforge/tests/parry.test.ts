import { expect, test } from 'bun:test';
import { Battle, road, type Outfit } from '../src/combat';

const dt = 1 / 120;
const outfit: Outfit = { armor: 'silver', cloth: 'teal' };

test('a tap at the first gold cue earns the training riposte, holding early only blocks', function() {
	const yard = new Battle('training', outfit, false);
	let pressed = false;
	for (let i = 0; i < 12 / dt && !yard.clear; i++) {
		const gold = yard.enemies.some(e => yard.gold(e));
		const tap = yard.lesson === 3 && gold && !pressed;
		yard.step(dt, { move: 1, attack: yard.lesson === 1, guard: yard.lesson === 2 || tap });
		if (tap) pressed = true;
	}
	expect(pressed).toBe(true);
	expect(yard.parries).toBe(1);
	expect(yard.clear).toBeGreaterThan(0);
});

test('timing the shield can win the road, blind repeated taps cannot', function() {
	const travel = function(react: boolean) {
		let hp = 7;
		for (const stage of road) {
			const battle = new Battle(stage, outfit, false, hp);
			let cue = -100;
			for (let i = 0; i < 90 / dt && !battle.dead && !battle.clear; i++) {
				if (battle.effects.some(fx => fx.cue === 'warn')) cue = i;
				battle.effects.length = 0;
				const since = react ? (i - cue) * dt - .15 : i * dt % .5;
				battle.step(dt, { attack: false, move: 0, guard: since >= 0 && since < .1 });
			}
			if (battle.dead) return false;
			expect(battle.clear).toBeGreaterThan(0);
			hp = Math.min(battle.maximum, battle.hp + 3);
		}
		return true;
	};
	expect(travel(false)).toBe(false);
	expect(travel(true)).toBe(true);
});
