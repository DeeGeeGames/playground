import { expect, test } from 'bun:test';
import { options, parse, storyRival, unlocked } from '../src/career';
import { createFight, idle, step } from '../src/fight';
import { roster, rules } from '../src/roster';
import { bout, checkpoint, finish, opponent, regulation, resume, session, startRun } from '../src/session';

test('damaged or incompatible saves cannot select invalid fighters, duplicate upgrades or skip chapters', function() {
	expect(parse(null).hero).toBe(0);
	expect(parse({ run: { hero: 12, index: 0 } }).run).toBeNull();
	expect(parse({ run: { hero: 1, index: 2, picks: [1, 1] } }).run).toBeNull();
	expect(parse({ run: { hero: 1, index: 2, picks: [2, -1] } }).run).toBeNull();
	expect(parse({ run: { hero: 0, index: 8, picks: [], choosing: true } }).run).toBeNull();
	const p = parse({ music: 17, effects: '8', wins: [4, false], hero: -1, level: {}, reduced: true, hints: false });
	expect([p.music, p.effects, p.hero, p.level, p.wins[0], p.wins[1]]).toEqual([6, 9, 0, 1, 4, 0]);
	expect(p.reduced).toBeTrue();
	expect(p.hints).toBeFalse();
});

test('every hero meets all nine other keepers once', function() {
	for (const [id] of roster.entries()) {
		const rivals = Array.from({ length: 9 }, (_, i) => storyRival(id, i));
		expect(rivals).not.toContain(id);
		expect(new Set(rivals).size).toBe(9);
	}
});

test('a pending mutation and the following relay survive separate round trips, then the ending unlocks', function() {
	let s = session(parse({ hero: 3, level: 2 }));
	startRun(s);
	for (let index = 0; index < 9; index++) {
		const { fight, boss } = bout(s);
		expect(boss).toBe(index === 8);
		expect(fight.pair[0].genes).toHaveLength(index);
		fight.winner = 0;
		finish(s, fight);
		if (index === 8) break;
		const run = s.profile.run;
		if (!run) throw new Error('Missing upgrade checkpoint');
		expect(run.choosing).toBeTrue();
		const profile = parse(JSON.parse(JSON.stringify(s.profile)));
		if (!profile.run) throw new Error('Lost pending choice');
		s = session(profile);
		resume(s, profile.run);
		const choices = options(profile.run);
		expect(choices).toEqual(options(run));
		expect(choices).toHaveLength(3);
		for (const id of choices) expect(s.picks).not.toContain(id);
		const chosen = choices[0];
		if (chosen === undefined) throw new Error('Missing choice');
		s.picks.push(chosen);
		s.index++;
		checkpoint(s, false);
		const saved = parse(JSON.parse(JSON.stringify(s.profile)));
		if (!saved.run) throw new Error('Lost next relay');
		s = session(saved);
		resume(s, saved.run);
		expect(s.index).toBe(index + 1);
		expect(saved.run.choosing).toBeFalse();
	}
	expect(s.profile.run).toBeNull();
	expect(s.profile.clears[3]).toBe(3);
	expect(unlocked(s.profile, 3)).toBe(2);
});

test('survival restores one quarter, records the streak by difficulty and cannot change campaign health', function() {
	const s = session(parse({ hero: 4 }));
	startRun(s);
	s.mode = 'endless';
	startRun(s);
	const { fight } = bout(s);
	fight.winner = 0;
	fight.pair[0].hp *= .1;
	finish(s, fight);
	expect(s.profile.best).toEqual([0, 1, 0]);
	expect(s.health).toBeCloseTo(.35);
	const run = s.profile.run;
	if (!run) throw new Error('Missing story save');
	resume(s, run);
	const hero = bout(s).fight.pair[0];
	expect(hero.hp).toBe(hero.max);
});

test('daily seeds repeat three different opponents, arenas and rules, keeping only a faster clear', function() {
	const s = session(parse({}), 'daily');
	const run = function(seconds: number) {
		startRun(s);
		const course = [];
		for (let i = 0; i < 3; i++) {
			s.index = i;
			opponent(s);
			course.push({ id: s.enemy, stage: s.stage, rule: regulation(s).name });
			const { fight } = bout(s);
			fight.frame = seconds * 60;
			fight.winner = 0;
			finish(s, fight);
			expect(s.complete).toBe(i === 2);
		}
		return course;
	};
	const first = run(20);
	expect(run(30)).toEqual(first);
	expect(s.profile.time).toBe(3600);
	run(10);
	expect(s.profile.time).toBe(1800);
	expect(new Set(first.map(entry => entry.id)).size).toBe(3);
	expect(new Set(first.map(entry => entry.stage)).size).toBe(3);
	expect(new Set(first.map(entry => entry.rule)).size).toBe(3);
});

test('alternate battle rules affect both players and do not leak into other matches', function() {
	const build = { id: 0, skin: 0 };
	for (const rule of rules) {
		const f = createFight(build, build, false, rule.name);
		const [a, b] = f.pair;
		expect(a.max).toBe(rule.name === 'Blitz' ? 114 : 228);
		expect(a.max).toBe(b.max);
		expect(b.charge).toBe(rule.name === 'Meltdown' ? 100 : 0);
		a.x = -1.9;
		b.x = 1.9;
		a.hp = 100;
		step(f, { ...idle, action: 'jab' }, { ...idle, action: 'flight' });
		for (let n = 0; n < 40; ++n) step(f, idle, idle);
		expect(a.hp > 100).toBe(rule.name === 'Leech');
		expect(b.stamina === 100).toBe(rule.name === 'Jetstream');
		if (rule.name === 'Dynamo') expect(a.charge).toBe(29);
	}
});

test('solo wins unlock colors, local wins do not farm them and mirror players stay distinct', function() {
	const s = session(parse({ wins: [2] }), 'local');
	s.enemy = 0;
	const { fight } = bout(s);
	expect(fight.pair[0].skin).not.toBe(fight.pair[1].skin);
	fight.winner = 0;
	finish(s, fight);
	expect(unlocked(s.profile, 0)).toBe(0);
	s.mode = 'versus';
	finish(s, fight);
	expect(unlocked(s.profile, 0)).toBe(1);
});
