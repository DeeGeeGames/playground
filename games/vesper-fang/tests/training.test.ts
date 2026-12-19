import { expect, test } from 'bun:test';
import { createBattle } from '../combat';
import { newRun } from '../journey';
import { trials } from '../trials';
import { parseProfile } from '../save';
import { equip, train } from '../training';

test('a legacy checkpoint keeps its loot and starts on the basic katana, ignoring an unearned rank', () => {
	const run = newRun('story', 'gale', 1, parseProfile(null).perks);
	run.relics = { ghost: 2 };
	const old = parseProfile(JSON.stringify({ ash: 71, checkpoint: run }));
	expect(old.ash).toBe(71);
	expect(old.checkpoint).toMatchObject({ relics: run.relics, art: 'gale', weapon: 'katana', rank: 0 });

	const damaged = parseProfile(JSON.stringify({
		checkpoint: { ...run, rank: 6, weapon: 'glaive' }, points: { katana: -3, glaive: '160' },
		pinned: { katana: 'xyy' }, landed: { twins: ['airY'] },
	}));
	expect(damaged.checkpoint).toMatchObject({ weapon: 'katana', rank: 0 });
	expect(damaged.pinned).toEqual({});
	expect(damaged.landed.twins).toEqual([]);
});

test('mastery persists through defeat, opens a weapon and keeps each moveset independent across a reload', () => {
	const data = parseProfile(null);
	const r = newRun('story', 'moon', 0, data.perks);
	const battle = createBattle(r);
	battle.result = 'clear';
	train(data, r, battle, new Set());
	expect(r.rank).toBe(1);
	equip(data, r, 'twins');
	expect(r.weapon).toBe('katana');
	battle.kills = 12;
	train(data, r, battle, new Set(['xy', 'xxy']));
	battle.result = 'dead';
	battle.kills = 3;
	train(data, r, battle, new Set(['xy']));
	const next = newRun('story', 'moon', 0, data.perks);
	equip(data, next, 'twins');
	expect(next.weapon).toBe('twins');
	expect(next.rank).toBe(0);
	data.pinned.katana = 'sweepY';
	data.checkpoint = next;
	const restored = parseProfile(JSON.stringify(data));
	expect(restored.checkpoint).toMatchObject({ weapon: 'twins', rank: 0 });
	expect(restored.pinned.katana).toBe('sweepY');
	equip(restored, next, 'katana');
	expect(next.rank).toBe(2);
});

test('daily hunts and trials isolate the basic moveset, and sparring never farms mastery', () => {
	const data = parseProfile(null);
	data.points.katana = 160;
	data.points.twins = 35;
	const daily = newRun('daily', 'moon', 0, data.perks);
	equip(data, daily, 'twins');
	expect(daily).toMatchObject({ weapon: 'katana', rank: 0 });
	const trial = newRun('story', 'moon', 0, data.perks);
	if (!trials[0]) throw new Error('Missing trial');
	trial.trial = trials[0];
	equip(data, trial, 'twins');
	expect(trial).toMatchObject({ weapon: 'katana', rank: 0 });
	const sparring = newRun('dojo', 'moon', 0, data.perks);
	equip(data, sparring, 'twins');
	expect(sparring.rank).toBe(3);
	const battle = createBattle(sparring);
	battle.kills = 99;
	train(data, sparring, battle, new Set(['xy']));
	expect(data.points.twins).toBe(35);
});
