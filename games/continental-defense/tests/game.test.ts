import { expect, test } from 'bun:test';
import { neighbors } from '../src/europe';
import { advance, defense, duration, fortify, move, start, type Game } from '../src/game';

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
