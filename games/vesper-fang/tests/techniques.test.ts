import { expect, test } from 'bun:test';
import { createBattle, step } from '../combat';
import { weapons, type Action, type Weapon } from '../contract';
import { routes, technique, type Route } from '../techniques';

// Drive the advertised commands through real input, including follow-ups
// tapped during hitstop. Only the starting distance and facing are staged.
const practice = function(weapon: Weapon, route: Route, corner = false, rank = 6) {
	const b = createBattle({
		mode: 'dojo', path: 'hunt', seed: 1, stage: 0, room: 0, art: 'moon', weapon, rank,
		hp: 120, maxHp: 120, threat: 0, focus: 100, relics: {},
	});
	const foe = b.enemies[0];
	if (!foe) throw new Error('Missing training partner');
	const face = route === 'outward' ? -1 : 1;
	const gap = route === 'dashY' ? 224 : route === 'inward' ? 194 : route === 'outward' ? 55 : 110;
	b.hero.x = corner ? 960 : 640;
	b.hero.face = face;
	foe.x = b.hero.x + face * gap;
	foe.face = -face;
	const held = new Set<Action>();
	const tick = function(action?: Action, x = 0, y = 0) {
		step(b, { x, y, pressed: new Set(action ? [action] : []), held }, 1 / 120);
	};
	const until = function(done: () => boolean) {
		for (let i = 0; i < 180 && !done(); i++) tick();
	};
	const attack = function(button: Action, x = 0, y = 0) {
		const count = b.combo;
		tick(button, x, y);
		until(() => b.combo > count);
	};
	const cut = function() { attack('light'); };
	const heavy = function() { attack('heavy'); };
	const sweep = function() { attack('light', 0, 1); };
	const drive = function() { attack('heavy', face); };
	const lift = function() { attack('heavy', 0, -1); };
	const jump = function() {
		held.add('jump');
		tick('jump');
		until(() => !b.hero.grounded);
	};
	const parry = function() {
		until(() => foe.move === 'windup' && foe.progress > .85);
		tick('parry');
		until(() => b.parries > 0);
	};
	const roll = function() {
		const side = route === 'inward' ? face : -face;
		tick(undefined, 0, 1);
		tick(undefined, side, 1);
		tick(undefined, side);
		attack(route === 'inward' ? 'light' : 'heavy', side);
	};
	const inputs: Record<Route, (() => void)[]> = {
		xy: [cut, heavy], xxy: [cut, cut, heavy], xxxy: [cut, cut, cut, heavy],
		xyy: [cut, heavy, heavy], xxyy: [cut, cut, heavy, heavy],
		sweepX: [sweep, cut], sweepY: [sweep, heavy], driveX: [drive, cut], driveY: [drive, heavy],
		dashY: [() => tick('dash'), heavy], airY: [lift, jump, cut, cut, lift],
		counter: [parry, heavy], inward: [roll], outward: [roll],
	};
	for (const press of inputs[route]) press();
	until(() => b.hero.move === 'idle');
	return b;
};

for (const weapon of weapons) {
	for (const route of routes) {
		const name = technique(weapon, route)?.name;
		test(weapon + ' can land ' + (name ?? route) + ' and earn exactly one mastery credit', () => {
			const b = practice(weapon, route);
			const confirmed = b.events.filter(e => e.route === route);
			expect(confirmed).toHaveLength(1);
			expect(confirmed[0]?.label).toBe(name);
			expect(confirmed[0]?.value).toBeGreaterThan(0);
		});
	}
}

test('a corner Flash Draw rebounds the foe only once', () => {
	const b = practice('katana', 'dashY', true);
	expect(b.events.filter(e => e.label === 'Wall bounce')).toHaveLength(1);
	expect(b.enemies[0]?.vx).toBeLessThan(0);
});

test('before rank one, a heavy after two cuts still launches without a learned finisher', () => {
	const b = practice('katana', 'xxy', false, 0);
	expect(b.events.some(e => e.label === 'Lift')).toBe(true);
	expect(b.events.some(e => e.route)).toBe(false);
});
