import { expect, test } from 'bun:test';
import { Battle, defaults, inRange } from './battle';
import { step } from './combat';
import type { Controls } from './input';

const advance = function (b: Battle, frames: number, input: Partial<Controls>) {
	const controls = {
		moveX: 0, moveY: 0, aimX: 0, aimY: 0, boost: false, board: false, fire: false, focus: false,
		cycle: 0, system: false, turn: false, ...input,
	};
	for (let n = 0; n < frames; n++) step(b, controls, 1 / 60);
};

test('cycling through the same cockpit cannot restore invulnerability or discharge a stored shot', function () {
	const b = new Battle({ ...defaults, frame: 31 }, 11);
	const mech = b.player;
	advance(b, 66, { fire: true });
	expect(mech.charge).toBe(1);
	advance(b, 33, { board: true, fire: true });
	const pilot = b.player;
	expect(pilot.suit).toBe(true);
	pilot.hp = 27;
	advance(b, 6, {});
	advance(b, 34, { board: true });
	advance(b, 2, {});
	expect(b.player).toBe(mech);
	expect(mech.invulnerable).toBeLessThanOrEqual(0);
	expect(mech.heat).toBe(0);
	expect(b.shots.some(shot => shot.source === mech)).toBe(false);
	advance(b, 34, { board: true });
	expect(b.player.suit).toBe(true);
	expect(b.player.hp).toBe(27);
	expect(b.player.invulnerable).toBeLessThanOrEqual(0);
});

test('the first indicated missile lock guides a salvo, then jamming breaks both lock and flight guidance', function () {
	const b = new Battle({ ...defaults, mode: 1, frame: 17, rival: 3 }, 11);
	const rival = b.enemies[0];
	if (!rival) throw Error('Duel needs a rival');
	for (let i = 0; i < 600 && !inRange(b); i++) advance(b, 1, { focus: true });
	expect(inRange(b)).toBe(true);
	advance(b, 1, { focus: true, fire: true });
	const salvo = b.shots.filter(shot => shot.source === b.player);
	expect(salvo.length).toBeGreaterThan(0);
	expect(salvo.every(shot => shot.target === rival)).toBe(true);
	rival.active = 3;
	advance(b, 1, { focus: true });
	expect(inRange(b)).toBe(false);
	expect(salvo.every(shot => !shot.target)).toBe(true);
});
