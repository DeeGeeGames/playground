import { expect, test } from 'bun:test';
import { createFight, distance, idle, limit, step, type Action, type Command, type Fight } from '../src/fight';
import { roster } from '../src/roster';
import { rival } from '../src/rival';

const close = function(id = 0) {
	const f = createFight({ id, skin: 0 }, { id: 1, skin: 0 });
	f.pair[0].x = -1.9;
	f.pair[1].x = 1.9;
	return f;
};
const wait = function(f: Fight, frames: number, defense = idle) {
	for (let i = 0; i < frames; ++i) step(f, idle, defense);
};
const press = function(f: Fight, action: Action, defense = idle) {
	step(f, { ...idle, action }, defense);
};
const guard = { ...idle, guard: true };

test('jab, lift kick and slam link through hit-stop and spike the launched target', function() {
	const f = close();
	const [a, b] = f.pair;
	press(f, 'jab');
	wait(f, 7);
	expect(f.stop).toBeGreaterThan(0);
	press(f, 'kick');
	wait(f, 18);
	expect(b.y).toBeGreaterThan(0);
	press(f, 'slam');
	wait(f, 44);
	expect(a.stats.maxCombo).toBe(3);
	expect(a.stats.launches).toBe(1);
	expect(a.charge).toBeGreaterThan(50);
	expect(b.y).toBe(0);
	expect(distance(a, b)).toBeGreaterThan(5);
});

test('a miss gives no power and an unaffordable move cannot cut recovery short', function() {
	const f = close();
	press(f, 'jab');
	wait(f, 9);
	press(f, 'ultimate');
	wait(f, 6);
	expect(f.pair[0].attack).toBe('jab');
	expect(f.pair[0].charge).toBe(15);
	f.pair[0].x = -16;
	wait(f, 40);
	press(f, 'hook');
	wait(f, 50);
	expect(f.pair[0].charge).toBe(15);
});

test('holding charge increases strike damage, a signature spends it, and full charge unleashes a blast', function() {
	const hit = function(charge: number, key: Action) {
		const f = close();
		const [a, b] = f.pair;
		a.charge = charge;
		press(f, key);
		wait(f, 55);
		return { damage: b.max - b.hp, charge: a.charge };
	};
	expect(hit(50, 'hook').damage).toBeGreaterThan(hit(0, 'hook').damage);
	expect(hit(25, 'special').charge).toBe(0);
	expect(hit(99, 'ultimate').damage).toBe(0);
	expect(hit(100, 'ultimate').damage).toBeGreaterThan(40);
	expect(hit(100, 'ultimate').charge).toBe(0);
});

test('timed guard parries melee, throws ignore it and a heavy stomp breaks an early guard', function() {
	const f = close();
	press(f, 'jab', guard);
	wait(f, 7, guard);
	expect(f.pair[1].stats.parries).toBe(1);
	expect(f.pair[1].hp).toBe(f.pair[1].max);
	expect(f.pair[0].stun).toBeGreaterThan(0);
	const g = close();
	press(g, 'grab', guard);
	wait(g, 20, guard);
	expect(g.pair[0].stats.throws).toBe(1);
	const h = close();
	press(h, 'slam', guard);
	wait(h, 25, guard);
	expect(h.pair[1].stamina).toBe(0);
	expect(h.pair[1].stun).toBeGreaterThan(20);
});

test('a sidestep evades a committed swing at the cost of stamina', function() {
	const f = close();
	press(f, 'hook');
	wait(f, 7);
	step(f, idle, { ...idle, action: 'dash', z: 1 });
	wait(f, 12);
	expect(f.pair[1].hp).toBe(f.pair[1].max);
	expect(f.pair[1].stamina).toBeLessThan(100);
});

test('all ten fighters can fly, evade a low attack, dive, and land their own signature', function() {
	for (const [id] of roster.entries()) {
		const f = close(id);
		const [a, b] = f.pair;
		press(f, 'flight');
		wait(f, 32);
		expect(a.y).toBeGreaterThan(4);
		step(f, idle, { ...idle, action: 'jab' });
		wait(f, 20);
		expect(a.hp).toBe(a.max);
		press(f, 'slam');
		wait(f, 40);
		expect(a.y).toBe(0);
		expect(a.stats.dives).toBe(1);
		expect(b.hp).toBeLessThan(b.max);
		const g = close(id);
		g.pair[0].charge = 25;
		press(g, 'special');
		wait(g, 65);
		expect(g.pair[0].stats.specials).toBeGreaterThan(0);
	}
});

test('Solara earns aerial credit and bonus damage from takeoff before firing, even if she lands before impact', function() {
	const shoot = function(fromAir: boolean) {
		const f = createFight({ id: 6, skin: 0 }, { id: 5, skin: 0 });
		const [hero, rival] = f.pair;
		hero.x = -13;
		rival.x = 13;
		hero.charge = 25;
		if (fromAir) press(f, 'flight');
		wait(f, 24);
		press(f, 'special');
		wait(f, 47);
		expect(hero.stats.hits).toBe(0);
		press(f, 'flight');
		wait(f, 40);
		expect(hero.stats.hits).toBe(1);
		expect(hero.stats.aerial).toBe(fromAir ? 1 : 0);
		return rival.max - rival.hp;
	};
	expect(shoot(true)).toBeGreaterThan(shoot(false));
});

test('altitude, stamina and ring limits hold, and winged Vesper outlasts Rexvolt', function() {
	const f = createFight({ id: 2, skin: 0 }, { id: 0, skin: 0 });
	step(f, { ...idle, action: 'flight' }, { ...idle, action: 'flight' });
	for (let n = 0; n < 390; n++) step(f, { ...idle, z: 1 }, { ...idle, z: -1 });
	expect(f.pair[0].y).toBeGreaterThan(4);
	expect(f.pair[1].y).toBe(0);
	for (const a of f.pair) expect(Math.hypot(a.x, a.z)).toBeLessThan(17.01);
	wait(f, 450);
	expect(f.pair[0].y).toBe(0);
	expect(f.pair[0].stamina).toBe(100);
});

test('timer compares health proportion, practice restores health, and results freeze', function() {
	const f = close();
	f.frame = limit - 1;
	f.pair[1].hp -= 5;
	step(f, idle, idle);
	expect(f.winner).toBe(0);
	press(f, 'ultimate');
	expect(f.frame).toBe(limit);
	const g = close();
	g.practice = true;
	g.frame = limit;
	g.pair[1].hp = 1;
	press(g, 'jab');
	wait(g, 20);
	expect(g.pair[1].hp).toBe(g.pair[1].max);
	expect(g.winner).toBeUndefined();
});

test('veteran keepers punish the stationary repeated-slam exploit', function() {
	let wins = 0;
	for (let seed = 0; seed < 30; ++seed) {
		const f = createFight({ id: 0, skin: 0 }, { id: seed % 10, skin: 0 });
		const cpu = rival(1, 2, seed * 13356);
		for (let i = 0; f.winner === undefined && i < limit * 2; i++) {
			const input: Command = i % 10 === 0 ? { ...idle, action: 'slam' } : idle;
			step(f, input, cpu(f));
		}
		expect(f.winner).toBeDefined();
		if (f.winner === 0) wins++;
	}
	expect(wins).toBeLessThan(10);
});

test('all 100 seeded matchups finish in bounds and exercise each attack family', function() {
	const events = new Set<string>();
	for (const [a] of roster.entries()) for (const [b] of roster.entries()) {
		const f = createFight({ id: a, skin: 0 }, { id: b, skin: 0 });
		const left = rival(0, 1.5, a * 711 + b);
		const right = rival(1, 1.5, b * 332 + a);
		for (let n = 0; f.winner === undefined && n < 2 * limit; n++) {
			step(f, left(f), right(f));
			for (const e of f.events) events.add(e.kind);
		}
		expect(f.winner).toBeDefined();
		for (const m of f.pair) {
			expect(Math.hypot(m.x, m.z)).toBeLessThan(17.01);
			expect(m.hp).toBeGreaterThanOrEqual(0);
			expect(m.charge).toBeLessThanOrEqual(100);
		}
	}
	for (const action of ['jab', 'kick', 'slam', 'hook', 'grab', 'flight', 'special', 'ultimate', 'dash', 'parry']) {
		expect(events.has(action)).toBe(true);
	}
});

test('either player can defend on the exact impact tick, regardless of frame parity', function() {
	for (const delay of [0, 1]) for (const side of [0, 1]) for (const block of [true, false]) {
		const f = close();
		wait(f, delay);
		const player = side === 0 ? f.pair[0] : f.pair[1];
		const input = function(attacker: Command, defender: Command) {
			if (side === 0) step(f, defender, attacker);
			else step(f, attacker, defender);
		};
		input({ ...idle, action: 'jab' }, idle);
		wait(f, 6);
		input(idle, block ? guard : { ...idle, action: 'dash', z: 1 });
		expect(player.hp).toBe(player.max);
		expect(player.stats.parries).toBe(Number(block));
		expect(player.stats.dodges).toBe(Number(!block));
	}
});
