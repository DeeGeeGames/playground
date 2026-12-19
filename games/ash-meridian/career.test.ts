import { expect, test } from 'bun:test';
import { validCareer } from './career-save';
import { activeConfig, advance, finishContract, offer, owner, secured, startCareer, stockLimit, wages } from './career-sim';
import type { BattleResult } from './model';

const win: BattleResult = { won: true, retreat: false, rounds: 3, units: [] };

test('an invasion breaks a garrison before changing ownership, and each contract is paid only once', function () {
	const c = startCareer();
	c.forts[c.location] = 1;
	c.active = 1;
	const first = offer(c, c.active);
	const breach = finishContract(c, win);
	expect(breach.forts[c.location]).toBe(0);
	expect(owner(breach)).toBe(owner(c));
	expect(breach.funds).toBe(c.funds + first.prize);
	expect(finishContract(breach, win)).toEqual(breach);
	breach.report = null;
	breach.active = 1;
	const second = offer(breach, breach.active);
	const victory = finishContract(breach, win);
	expect(owner(victory)).toBe(second.client);
	expect(victory.sites).toEqual([c.location]);
	expect(victory.wins).toBe(2);
	expect(victory.taken).toBe(1);
});

test('casualties use deployed IDs across a reload with reserves and a full salvage bay', function () {
	const original = startCareer();
	const [reserve, survivor, lost] = original.fleet;
	if (!reserve || !survivor || !lost || lost.pilot === null) throw new Error('No starting wing');
	reserve.active = false;
	original.active = 0;
	original.salvage = true;
	original.stock = Array.from({ length: stockLimit }, () => 'beam');
	const restored: unknown = JSON.parse(JSON.stringify(original));
	if (!validCareer(restored)) throw new Error('Cannot resume company');
	const config = activeConfig(restored);
	const [hurt, fatal] = config?.allies ?? [];
	if (!hurt || !fatal) throw new Error('Missing drop');
	const c = finishContract(restored, { ...win, units: [
		{ id: fatal.id, injuries: 6, kills: 1, condition: 0 },
		{ id: hurt.id, injuries: 1, kills: 0, condition: 43 },
	] });
	expect(validCareer(c)).toBe(true);
	expect(c.fleet[0]).toEqual(reserve);
	expect(c.fleet[1]?.condition).toBe(43);
	expect(c.pilots.find(p => p.id === survivor.pilot)?.ready).toBeGreaterThan(c.day);
	expect(c.fleet[2]?.pilot).toBeNull();
	expect(c.lost).toEqual([lost.pilot]);
	expect(c.funds).toBeGreaterThan(restored.funds + offer(restored, 0).prize);
	expect(c.stock).toHaveLength(stockLimit);
	expect(validCareer({ ...c, fleet: [reserve, reserve] })).toBe(false);
	expect(validCareer({ ...c, fleet: [{ ...reserve, loadout: ['maul', 'maul', 'maul'] }] })).toBe(false);
});

test('a closing contract crosses payroll and the charter deadline without charging for extra days', function () {
	const c = startCareer();
	c.wins = c.sorties = 7;
	c.sites = [0, 1, 2];
	c.day = 180;
	c.active = 0;
	const prize = offer(c, c.active).prize;
	const settled = finishContract(c, win);
	expect(settled.day).toBe(181);
	expect(settled.status).toBe('scored');
	expect(secured(settled)).toBe(true);
	expect(settled.funds).toBe(c.funds + prize - wages(c));
	settled.status = 'extended';
	advance(settled, 1);
	expect(settled.funds).toBe(c.funds + prize - wages(c));
	expect(validCareer(settled)).toBe(true);
});

test('a retreat can lose territory without earning a capture, reputation or unearned training', function () {
	const c = startCareer();
	c.active = 0;
	const defense = offer(c, c.active);
	const abandoned = finishContract(c, {
		won: false, retreat: true, rounds: 1,
		units: defense.config.allies.map(unit => ({ id: unit.id, injuries: 0, kills: 0, condition: 100 })),
	});
	expect(owner(abandoned)).toBe(defense.rival);
	expect(abandoned.rep[defense.rival]).toBe(0);
	expect(abandoned.rep[defense.client]).toBeLessThan(0);
	expect(abandoned.taken).toBe(0);
	expect(abandoned.pilots.every(p => p.xp === 0)).toBe(true);
});


test('an incident due after a contract survives its report and cannot coexist with an active battle', function () {
	const c = startCareer();
	c.day = c.nextDispatch - 1;
	c.active = 0;
	const restored: unknown = JSON.parse(JSON.stringify(finishContract(c, win)));
	if (!validCareer(restored)) throw new Error('Lost pending incident');
	expect(restored.report?.won).toBe(true);
	expect(restored.dispatch).toBe('action');
	restored.report = null;
	expect(validCareer(restored)).toBe(true);
	expect(validCareer({ ...restored, active: 0 })).toBe(false);
	expect(validCareer({ ...restored, dispatch: 'unknown' })).toBe(false);
	expect(validCareer({ ...restored, stories: { ...restored.stories, action: -1 } })).toBe(false);
});
