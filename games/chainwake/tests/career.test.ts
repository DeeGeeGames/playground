import { expect, test } from 'bun:test';
import { startBattle, startHaul } from '../src/battle';
import { parseCareer, settle, startRun } from '../src/career';
import { openLog } from '../src/persistence';

test('a stale tab cannot overwrite a newer voyage when saving a volume change', function () {
	let value: string | null = null;
	const store = function () {
		return {
			getItem: () => value,
			setItem: function (_key: string, next: string) { value = next; },
		};
	};
	const first = openLog(store);
	const other = openLog(store);
	first.career.haul = startRun('admiral');
	expect(first.save(first.career)).toBe('saved');
	other.career.music = 1;
	expect(other.save(other.career)).toBe('conflict');
	expect(openLog(store).career.haul).toEqual(first.career.haul);
});

test('a voyage resumes with battle damage and loss retires only its tug', function () {
	const p = parseCareer({ cash: 921, winch: 3 });
	const run = startRun('deckhand');
	p.haul = run;
	const battle = startHaul(run.seed, 0, run, 100);
	battle.ship.hp = 37;
	battle.score = 750;
	battle.result = 'won';
	settle(p, battle, 0);
	const restored = parseCareer(JSON.parse(JSON.stringify(p)));
	const saved = restored.haul;
	if (!saved) throw new Error('Voyage lost on reload');
	const next = startHaul(saved.seed, saved.leg, saved, saved.hp);
	expect(next.ship.hp).toBe(37);
	expect(next.loadout.winch).toBe(0);
	expect(next.mission).toBe(battle.mission + 1);
	next.score = 50;
	next.result = 'lost';
	settle(restored, next, 0);
	expect(restored.haul).toBeNull();
	expect(restored.haulBest).toEqual([800, 0, 0]);
	expect(restored.cash).toBe(921);
	expect(restored.winch).toBe(3);
});

test('a slow replay can earn a hull medal without erasing the time medal or paying the first-clear bonus again', function () {
	const p = parseCareer({});
	const first = startBattle(0, p);
	first.ship.hp = 59;
	first.result = 'won';
	first.time = first.chart.par + 1e-10;
	const paid = settle(p, first, first.chart.par);
	const replay = startBattle(0, p);
	replay.time = first.chart.par + 1 / 120;
	replay.result = 'won';
	const repeat = settle(p, replay, replay.chart.par);
	expect(paid.medals).toBe(3);
	expect(repeat.medals).toBe(5);
	expect(p.log[0]?.medals).toBe(7);
	expect(paid.fee - repeat.fee).toBe(100);
});
