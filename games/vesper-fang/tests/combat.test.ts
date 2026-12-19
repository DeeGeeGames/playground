import { expect, test } from 'bun:test';
import { createBattle, step } from '../combat';
import type { Action, Options } from '../contract';

const dojo: Options = {
	mode: 'dojo', path: 'hunt', seed: 1, stage: 0, room: 0, art: 'moon',
	hp: 120, maxHp: 120, threat: 0, focus: 0, relics: {},
};

const chase = function(cut: boolean) {
	const b = createBattle(dojo);
	const target = b.enemies[0];
	if (!target) throw new Error('Missing training partner');
	target.x = b.hero.x + 110;
	const advance = function(frames: number, press?: Action, held: Action[] = []) {
		for (let i = 0; i < frames; i++) {
			step(b, { x: 0, y: 0, pressed: new Set(!i && press ? [press] : []), held: new Set(held) }, 1 / 120);
		}
	};
	advance(1, 'heavy');
	for (let i = 0; i < 60 && !b.combo; i++) advance(1);
	expect(b.hitstop).toBeGreaterThan(0);
	// A jump tapped during hitstop must survive until the first cancel frame.
	advance(12, 'jump', ['jump']);
	expect(b.hero.grounded).toBe(false);
	advance(18, cut ? 'light' : undefined, ['jump']);
	advance(60, 'heavy');
	return b;
};

test('Skyfall requires an air cut between a buffered chase and the diving finisher', () => {
	const complete = chase(true);
	const shortcut = chase(false);
	expect(complete.events.some(e => e.label === 'Skyfall')).toBe(true);
	expect(shortcut.events.some(e => e.label === 'Dive')).toBe(true);
	expect(shortcut.events.some(e => e.label === 'Skyfall')).toBe(false);
	expect(complete.focus - shortcut.focus).toBeGreaterThanOrEqual(15);
});

test('a simultaneous kill cannot heal through a fatal hit without Second Dawn', () => {
	const b = createBattle({ ...dojo, mode: 'story', hp: 1, relics: { leech: 3 } });
	const source = b.enemies[0];
	if (!source) throw new Error('Missing opponent');
	b.enemies = [source];
	const shot = { vx: 0, vy: 0, radius: 12, damage: 200 };
	b.shots.push(
		{ ...shot, x: b.hero.x, y: b.hero.y - 50, friendly: false, source },
		{ ...shot, x: source.x, y: source.y - 50, friendly: true, source: null },
	);
	step(b, { x: 0, y: 0, pressed: new Set(), held: new Set() }, 1 / 120);
	expect(b.kills).toBe(1);
	expect(b.result).toBe('dead');
});
