import { expect, test } from 'bun:test';
import { neighbors } from '../src/europe';
import { advance, counterattack, defense, duration, fortify, move, start, type Game } from '../src/game';

test('a reserve crosses one friendly land border and takes its defense with it', function () {
	const opening = start();
	expect(move(opening, 'FR').reserve).toBe('AT');
	const ready = move(fortify(opening, 'HU'), 'DE');
	expect(move(ready, 'PL').reserve).toBe('DE');
	expect(move(ready, 'FR').reserve).toBe('DE');
	const held = advance(ready);
	expect(held.infested).toEqual(opening.infested);
	expect(held.supplies).toBe(opening.supplies);
	expect(move(held, 'PL').reserve).toBe('DE');
	const west = move(held, 'FR');
	expect(defense(west, 'DE')).toBe(1);
	expect(defense(west, 'FR')).toBe(3);
	expect(defense(west, 'HU')).toBe(2);
});

test('a collapse cannot cascade during the same turn or invalidate the advance warning', function () {
	const before = start();
	const after = advance(before);
	expect(after.infested).toEqual([...before.infested, 'DE', 'HU']);
	expect(after.attacks.some(a => a.from === before.gathering)).toBe(true);
	for (const { from, to } of after.attacks) {
		expect(after.infested).toContain(from);
		expect(after.infested).not.toContain(to);
		expect(neighbors(from)).toContain(to);
	}
	expect(fortify(after, 'DE').supplies).toBe(after.supplies);
});

test('an overrun reserve cannot retreat into another country falling on the same turn', function () {
	const battle: Game = {
		...start(), reserve: 'DE',
		attacks: [{ from: 'PL', to: 'DE', power: 4 }, { from: 'ES', to: 'FR', power: 2 }],
	};
	const result = advance(battle);
	expect(result.infested).toContain('FR');
	expect(result.infested).toContain('DE');
	expect(result.reserve).toBeDefined();
	if (result.reserve) {
		expect(neighbors('DE')).toContain(result.reserve);
		expect(result.infested).not.toContain(result.reserve);
	}
});

test('the final wave still has to hold both objectives and the minimum territory count', function () {
	const final: Game = {
		...start(), turn: duration, infested: ['ES', 'RO', 'PL', 'DK', 'BE', 'NL', 'LU', 'RS'],
		attacks: [{ from: 'ES', to: 'FR', power: 2 }, { from: 'PL', to: 'DE', power: 2 }],
	};
	expect(advance(fortify(final, 'FR')).result).toBe('lost');
	expect(advance(fortify({ ...final, infested: ['ES', 'RO', 'PL'] }, 'DE')).result).toBe('lost');
	const won = advance(fortify(fortify(final, 'FR'), 'DE'));
	expect(won.result).toBe('won');
	expect(advance(won)).toEqual(won);
});

test('a breakthrough follows the advertised route next turn, while a hold cancels its attack slot', function () {
	const wave = advance({
		...start(), turn: 2, gathering: 'RO', levels: { FR: 2 },
		attacks: [{ from: 'ES', to: 'FR', power: 2 }],
	});
	const offensive = wave.attacks.find(attack => attack.followUp);
	if (!offensive?.followUp) throw new Error('Expected an offensive from the open fronts');
	const { to, followUp } = offensive;
	expect(followUp.from).toBe(to);
	expect(neighbors(to)).toContain(followUp.to);
	expect(wave.attacks.some(attack => attack.to === followUp.to)).toBe(false);
	const breached = advance(wave);
	expect(breached.attacks).toHaveLength(2);
	expect(breached.attacks).toContainEqual(followUp);
	expect(new Set(breached.attacks.map(attack => attack.to)).size).toBe(2);
	const stopped = advance({ ...wave, levels: { ...wave.levels, [to]: offensive.power } });
	expect(stopped.attacks).toHaveLength(1);
	expect(stopped.infested).not.toContain(to);
});

test('only a reserve victory by at least one can liberate a fallen country, once and by choice', function () {
	const battle: Game = {
		...start(), infested: [...start().infested, 'HU', 'HR'], levels: { HU: 4 },
		attacks: [{ from: 'HU', to: 'AT', power: 3 }],
	};
	expect(counterattack(battle)).toBeUndefined();
	expect(counterattack({ ...battle, reserve: 'DE', levels: { AT: 4 } })).toBeUndefined();
	expect(counterattack(move(fortify(start(), 'DE'), 'DE'))).toBeUndefined();
	expect(counterattack({ ...battle, reserve: 'FR', attacks: [{ from: 'ES', to: 'FR', power: 2 }] })).toBeUndefined();

	const ready = fortify(battle, 'AT');
	const held = advance(ready);
	expect(held.infested).toContain('HU');
	expect(held.reserve).toBe('AT');
	const pushed = advance(ready, 'counterattack');
	expect(pushed.infested).not.toContain('HU');
	expect(pushed.reserve).toBe('HU');
	expect(defense(pushed, 'HU')).toBe(3);
	expect(defense(pushed, 'AT')).toBe(2);
	expect(pushed.reports[0]?.[0]?.defense).toBe(4);
	expect(pushed.attacks.some(attack => attack.from === 'HU')).toBe(false);
	const second: Game = { ...pushed, attacks: [{ from: 'HR', to: 'HU', power: 2 }] };
	expect(counterattack(second)).toBeUndefined();
	expect(advance(second, 'counterattack').infested).toContain('HR');
});

test('a last-turn liberation can save the territory count but cannot undo an objective loss', function () {
	const final: Game = {
		...start(), turn: duration, infested: ['ES', 'RO', 'PL', 'HU', 'DK', 'BE', 'NL', 'LU'],
		attacks: [{ from: 'HU', to: 'AT', power: 2 }, { from: 'PL', to: 'DE', power: 3 }],
	};
	expect(advance(final).result).toBe('lost');
	expect(advance(final, 'counterattack').result).toBe('won');
	const exposed: Game = { ...final, attacks: [...final.attacks, { from: 'ES', to: 'FR', power: 3 }] };
	expect(advance(fortify(fortify(exposed, 'DE'), 'DE'), 'counterattack').result).toBe('lost');
});
