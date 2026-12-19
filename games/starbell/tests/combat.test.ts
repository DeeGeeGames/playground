import { expect, test } from 'bun:test';
import {
	bosses, createCombat, createDuel, goal, medals, pairs, power, tick, type Combat, type Input,
} from '../src/combat';

const idle: Input = { dx: 0, dy: 0, cast: false, twirl: false, burst: false };
const still = function (c: Combat, frames: number) {
	for (let i = 0; i < frames; i++) tick(c, idle);
};
const incoming = function (c: Combat, distance = 0) {
	c.bullets.push({
		x: c.hero.x + distance, y: c.hero.y, vx: -90, vy: 0, age: 0,
		kind: 'thorn', friendly: false, r: 7, damage: 1, hits: [],
	});
};

test('overlapping hits cost one heart, dim subsequent casts, and leave ammunition already in flight intact', function () {
	const c = createCombat(0, 'normal');
	incoming(c);
	incoming(c);
	const firing = { ...idle, cast: true };
	tick(c, firing);
	expect(c.hero.hp).toBe(4);
	const before = c.bullets[0]?.damage ?? 0;
	expect(before).toBeGreaterThan(0);
	still(c, 7);
	tick(c, firing);
	expect(c.bullets[0]?.damage).toBe(before);
	expect(c.bullets[1]?.damage).toBeCloseTo(before * 0.88);
	expect(power(c)).toBeCloseTo(0.88);
	c.pickups.push({ x: c.hero.x, y: c.hero.y, vx: 0, vy: 0, age: 0, kind: 'heart' });
	tick(c, idle);
	expect(power(c)).toBe(1);
});

test('three catches turn hostile fire around and repair the wand', function () {
	const c = createCombat(2, 'normal', ['petal', 'ballet']);
	c.hero.hp = 2;
	for (let i = 0; i < 3; i++) incoming(c, 82);
	const twirl = { ...idle, twirl: true };
	tick(c, twirl);
	expect(c.bullets.map(b => b.kind)).toEqual(['mirror', 'mirror', 'mirror']);
	expect(c.bullets.every(b => b.friendly && b.vx > 0)).toBe(true);
	expect(c.hero.hp).toBe(3);
	expect(c.hero.mend).toBe(0);
	expect(c.hero.charge).toBe(33);
	for (let i = 0; i < 40; i++) tick(c, twirl);
	expect(c.hero.dash).toBe(0);
	tick(c, idle);
	tick(c, twirl);
	expect(c.hero.dash).toBeGreaterThan(0);
});

test('burst requires a full meter, clears hazards, and applies the chosen charms', function () {
	const c = createDuel(4, 'normal', ['ribbon', 'nectar', 'comet', 'dawn']);
	still(c, 60);
	const hp = c.boss?.hp ?? 0;
	const burst = { ...idle, burst: true };
	c.hero.hp = 2;
	c.hero.charge = 88;
	tick(c, burst);
	expect(c.bursts).toBe(0);
	c.pickups.push({ x: c.hero.x, y: c.hero.y, vx: 0, vy: 0, age: 0, kind: 'star' });
	tick(c, idle);
	expect(c.events.some(e => e.kind === 'ready')).toBe(true);
	incoming(c, 125);
	tick(c, burst);
	expect(c.hero.charge).toBe(0);
	expect(c.hero.hp).toBe(3);
	expect(c.boss?.hp).toBe(hp - 360);
	expect(c.bullets).toHaveLength(0);
});

test('the two offensive wand paths have distinct rhythms and trajectories', function () {
	const fan = createCombat(3, 'normal', ['petal', 'ballet', 'fairy']);
	const row = createCombat(3, 'normal', ['ribbon', 'nectar', 'comet']);
	for (let i = 0; i < 33; i++) {
		const firing = { ...idle, cast: true };
		tick(fan, firing);
		tick(row, firing);
	}
	const petals = fan.bullets.filter(b => b.kind === 'petal');
	expect(petals.some(b => b.vy > 0)).toBe(true);
	expect(petals.some(b => b.vy < 0)).toBe(true);
	expect(fan.bullets.filter(b => b.kind === 'firefly')).toHaveLength(2);
	expect(row.bullets.filter(b => b.kind === 'ribbon')).toHaveLength(5);
	expect(row.bullets.filter(b => b.kind === 'comet')).toHaveLength(1);
});

test('the rushing boar commits to the announced lane while the princess can escape', function () {
	const stage = createDuel(2, 'normal');
	for (let i = 0; i < 420 && !stage.strikes.length; i++) tick(stage, idle);
	const warning = stage.strikes[0];
	if (!warning) throw new Error('Missing boar warning');
	expect(warning.kind).toBe('charge');
	expect(warning.live).toBe(false);
	stage.bullets = [];
	stage.hero.safe = 0;
	const escaped = structuredClone(stage);
	const hp = stage.hero.hp;
	for (let i = 0; i < 115; i++) {
		tick(stage, idle);
		tick(escaped, { ...idle, dy: -1 });
	}
	expect(escaped.boss?.y).toBe(warning.y);
	expect(escaped.hero.hp).toBe(hp);
	expect(stage.hero.hp).toBe(hp - 1);
});

test('a last wish grants one reprieve per episode and a defeat stops play', function () {
	const c = createDuel(4, 'normal', ['petal', 'ballet', 'fairy', 'wish']);
	for (let i = 0; i < 2; i++) {
		c.hero.hp = 1;
		c.hero.safe = 0;
		incoming(c);
		tick(c, idle);
		expect(c.hero.hp).toBe(i === 0 ? c.hero.maxHp : 0);
	}
	expect(c.status).toBe('lost');
	const time = c.time;
	still(c, 30);
	expect(c.time).toBe(time);
	expect(c.events).toHaveLength(0);
	expect(medals(c)).toBe(0);
});

test('Sticky Tongue locks the warning path, then the extending tongue can be dodged or countered', function () {
	const stage = createDuel(4, 'normal');
	for (let i = 0; i < 400 && !stage.strikes.length; i++) tick(stage, idle);
	const warning = stage.strikes[0];
	if (!warning) throw new Error('Missing tongue warning');
	expect(warning.kind).toBe('tongue');
	expect(warning.live).toBe(false);
	expect(warning.windup).toBeGreaterThan(0.8);
	// Isolate the line from the preceding fan of seeds.
	stage.bullets = [];
	const hp = stage.hero.hp;
	const stood = structuredClone(stage);
	const dodged = structuredClone(stage);
	for (let i = 0; i < 68; i++) {
		tick(stood, idle);
		tick(dodged, { ...idle, dy: 1 });
	}
	expect(stood.hero.hp).toBe(hp - 1);
	expect(dodged.hero.hp).toBe(hp);
	expect(dodged.strikes[0]?.endY).toBe(warning.endY);
	still(stage, 58);
	expect(stage.hero.hp).toBe(hp);
	expect(warning.live).toBe(true);
	const before = stage.boss?.hp ?? 0;
	tick(stage, { ...idle, twirl: true });
	still(stage, 9);
	expect(stage.hero.hp).toBe(hp);
	expect(stage.reflections).toBe(1);
	expect(stage.strikes).toHaveLength(0);
	expect(stage.boss?.hp).toBeLessThan(before);
});

test('boss run skips only the campaign waves and the stage clock starts at zero', function () {
	for (const [episode, boss] of bosses.entries()) {
		const c = createDuel(episode, 'encore');
		expect(c.time).toBe(0);
		still(c, 100);
		expect(c.boss?.kind).toBe(boss);
		expect(c.enemies).toHaveLength(1);
		expect(c.hero.hp).toBe(c.hero.maxHp);
		expect(c.score).toBe(0);
	}
});

test('medals recognize a clear, its point goal, and low damage even if hearts are restored', function () {
	const c = createCombat(2, 'normal');
	c.status = 'won';
	c.score = goal(c.episode) - 1;
	expect(medals(c)).toBe(1);
	c.score++;
	c.damage = 3;
	expect(medals(c)).toBe(2);
	c.damage = 2;
	expect(medals(c)).toBe(3);
});

// Ten decisions per second. No privileged damage, cooldowns, or offscreen
// controls. This checks reachability and the learning curve, not human feel.
const follow = function (c: Combat): Input {
	const h = c.hero;
	const nearest = c.enemies.filter(e => e.x > h.x + 20).sort((a, b) => a.x - b.x)[0];
	const flower = c.bloom;
	const dy = flower && Math.hypot(flower.x - h.x, flower.y - h.y) < 97
		? (flower.y < 270 ? 1 : -1) * 105 : (nearest?.y ?? 270) - h.y;
	const danger = c.bullets.some(b => !b.friendly && Math.hypot(h.x - b.x, h.y - b.y) < 72)
		|| c.strikes.some(s => s.live && s.kind !== 'charge' && s.progress > 0.37);
	return {
		dx: 0, dy: danger || Math.abs(dy) < 8 ? 0 : Math.sign(dy),
		cast: true, twirl: danger && h.cooldown === 0, burst: h.charge >= 100,
	};
};

for (const route of [0, 1] as const) {
	test('all five Classic episodes can be won via wand route ' + (route + 1), function () {
		for (const [episode, boss] of bosses.entries()) {
			const c = createCombat(episode, 'normal', pairs.slice(0, episode).map(pair => pair[route].id));
			while (c.time < 180 && c.status === 'playing') {
				const input = follow(c);
				for (let i = 0; i < 6; i++) tick(c, input);
			}
			expect(c.boss?.kind).toBe(boss);
			expect(c.status).toBe('won');
			expect(c.score).toBeGreaterThanOrEqual(goal(episode));
			expect(c.reflections).toBeGreaterThan(0);
			expect(c.bursts).toBeGreaterThan(0);
		}
	});
}

test('holding cast alone does not clear the Classic premiere', function () {
	const c = createCombat(0, 'normal');
	while (c.time < 180 && c.status === 'playing') tick(c, { ...idle, cast: true });
	expect(c.status).toBe('lost');
});

test('the forest warns before rooting at the old position and rewards moving away', function () {
	const c = createCombat(0, 'normal');
	c.frame = 22 * 60 - 1;
	c.time = c.frame / 60;
	c.spawnIndex = 1000;
	tick(c, idle);
	expect(c.bloom?.x).toBe(c.hero.x);
	expect(c.events.some(e => e.kind === 'warning')).toBe(true);
	still(c, 65);
	const moved = structuredClone(c);
	for (let i = 0; i < 30; i++) tick(moved, { ...idle, dy: 1 });
	still(c, 30);
	expect(moved.hero.hp).toBe(5);
	expect(c.hero.hp).toBe(4);
	still(c, 155);
	expect(c.bloom).toBeNull();
});

test('stationary casts with repeated Twirl and Burst lose on Classic', function () {
	for (const episode of [0, 2, 4]) {
		const c = createCombat(episode, 'normal', pairs.slice(0, episode).map(set => set[0].id));
		while (c.time < 180 && c.status === 'playing') {
			const tap = c.frame % 18 === 0;
			tick(c, { ...idle, cast: true, twirl: tap, burst: tap });
		}
		expect(c.status).toBe('lost');
	}
});

test('the three blue notes are optional detours that reward the player once each', function () {
	const c = createCombat(0, 'story');
	c.spawnIndex = 1000;
	for (let i = 0; i < 70 * 60; i++) {
		const target = c.pickups.find(item => item.kind === 'note');
		const dy = target ? Math.sign(target.y - c.hero.y) : 0;
		tick(c, { ...idle, dy });
	}
	expect(c.notes).toBe(3);
	expect(c.hero.charge).toBe(60);
	expect(c.score).toBe(1500);
	expect(c.bloom).toBeNull();
});

test('a winning blow cancels active hazards before the victory hold', function () {
	const c = createDuel(0, 'normal');
	still(c, 65);
	if (!c.boss) throw new Error('The Baron did not arrive');
	c.boss.hp = 1;
	c.hero.charge = 100;
	c.bloom = { x: 80, y: 300, age: 1, delay: 2, radius: 53 };
	incoming(c);
	tick(c, { ...idle, burst: true });
	expect(c.status).toBe('won');
	expect(c.bloom).toBeNull();
	expect(c.enemies).toEqual([]);
	expect(c.bullets).toEqual([]);
	expect(c.hero.hp).toBe(5);
});
