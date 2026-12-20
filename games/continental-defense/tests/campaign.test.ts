import { expect, test } from 'bun:test';
import { begin, issue, resume, undoOrder } from '../src/campaign';
import { advance, fortify, move, start } from '../src/game';

test('resuming reproduces the same invasion and only allows undo on the pending turn', function () {
	const opening = start(undefined, 5);
	const next = advance(fortify(move(opening, 'DE'), 'HU'));
	const restored = resume({
		operation: 'AT', seed: opening.seed,
		orders: [{ type: 'move', id: 'DE' }, { type: 'build', id: 'HU' }, { type: 'hold' }, { type: 'build', id: 'PT' }],
	});
	if (!restored) throw new Error('Lost an in-progress mission');
	expect(restored.game).toEqual(fortify(next, 'PT'));
	const undone = undoOrder(restored);
	expect(undone.game).toEqual(next);
	expect(undoOrder(undone).game).toEqual(next);
	expect(issue(undone, { type: 'hold' }).game).toEqual(advance(next));
});

test('a corrupt order log cannot move twice, liberate an initial infestation or spend nonexistent supplies', function () {
	const { game } = begin();
	const saved = { operation: game.mission.reserve, seed: game.seed };
	const build = { type: 'build', id: 'DE' };
	expect(resume({ ...saved, orders: [{ type: 'move', id: 'DE' }, { type: 'move', id: 'FR' }] })).toBeUndefined();
	expect(resume({ ...saved, orders: [build, { type: 'move', id: 'DE' }, { type: 'counterattack' }] })).toBeUndefined();
	expect(resume({ ...saved, orders: [build, build, build] })).toBeUndefined();
	expect(resume({ ...saved, orders: [{ type: 'build', id: 'not-a-country' }] })).toBeUndefined();
});
