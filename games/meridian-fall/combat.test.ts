import { expect, test } from 'bun:test';
import { chapters, launch } from './campaign';
import { incoming, stepCombat } from './combat';

test('Guard draws fresh locks only when the wing gets closer and cannot divert a salvo already in flight', function () {
	const mission = chapters.find(m => m.goal === 'escort');
	if (!mission) throw new Error('Missing convoy mission');
	const { battle, asset } = launch(mission, 1);
	const [leader, wing] = battle.ships;
	const enemy = battle.ships.find(s => s.side === 'enemy');
	if (!asset || !leader || !wing || !enemy) throw new Error('Missing convoy ships');
	battle.ships = [leader, wing, asset, enemy];
	asset.position.set(0, 0, 0);
	leader.position.set(0, 0, 50);
	wing.position.set(0, 0, 25);
	enemy.position.set(0, 0, -115);
	const helm = { turn: 0, pitch: 0, throttle: 0, fire: false, torpedo: false, boost: false, ability: false };
	stepCombat(battle, helm, 1 / 60);
	expect(enemy.target).toBe(asset.id);
	expect(incoming(battle, asset)?.arc).toBe('fore');

	battle.order = 'guard';
	stepCombat(battle, helm, 1 / 60);
	expect(enemy.target).toBe(asset.id);
	wing.position.set(0, 0, -25);
	stepCombat(battle, helm, 1 / 60);
	expect(enemy.target).toBe(wing.id);
	expect(incoming(battle, asset)?.count).toBe(1);
	for (let i = 0; i < 210; i++) stepCombat(battle, helm, 1 / 60);
	expect(asset.shields.fore).toBeLessThan(asset.maxShield);
});
