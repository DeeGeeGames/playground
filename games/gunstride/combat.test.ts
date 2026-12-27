import {expect, test} from 'bun:test';
import {choose, deploy, newRun, step} from './combat';
import {stats} from './loadout';
import {score} from './profile';

const forward = {x: 0, z: -1, yaw: 0, focus: false, boost: false};

test('automatic mounts switch to the swarm when the first shot raises the Monarch shield', function () {
	const s = newRun(false, () => .5);
	s.time = 179.999;
	s.wave = 2;
	step(s, forward, 1 / 60);
	const monarch = s.foes.find(e => e.kind === 'monarch');
	if (!monarch) throw new Error('Missing Monarch');
	monarch.z = -10;
	monarch.health = monarch.max * 2 / 3 + 1;
	deploy(s);
	s.rig.guns = [{id: 'vulcan', rank: 1, wait: 0}, {id: 'rocket', rank: 1, wait: 0}];
	step(s, forward, 1 / 60);
	expect(monarch.shielded).toBe(true);
	expect(s.rounds[0]?.target?.kind).toBe('skimmer');
	step(s, forward, 1 / 60);
	expect(s.aim?.kind).toBe('skimmer');
});

test('frame parts limit the draft even when enough salvage for multiple refits arrives at once', function () {
	for (const [frame, mounts] of [['kite', 2], ['lancer', 4], ['bastion', 6]] as const) {
		const s = newRun(false, () => .5);
		s.xp = 500;
		for (let level = 2; level <= 12; level++) {
			s.recovery = 0;
			step(s, forward, 1 / 60);
			const time = s.time;
			step(s, forward, 1 / 60);
			expect(s.time).toBe(time);
			expect(s.level).toBe(level);
			const fresh = s.offers.find(o => o.kind === 'gun' && !s.rig.guns.some(g => g.id === o.id));
			if (s.rig.guns.length === stats(s.rig).mounts) expect(fresh).toBeUndefined();
			const pick = s.offers.find(o => o.id === frame) ?? fresh ?? s.offers[0];
			if (!pick) throw new Error('No available refit');
			choose(s, pick);
			choose(s, pick);
			expect(s.rig.guns.length).toBeLessThanOrEqual(stats(s.rig).mounts);
		}
		expect(s.rig.guns.length).toBe(mounts);
	}
});

test('pushing against the arena wall cannot activate movement upgrades', function () {
	const s = newRun();
	s.rig.frame = 'kite';
	s.rig.parts.nanites = 1;
	s.rig.health = 50;
	s.player.z = -89;
	for (let i = 0; i < 30; i++) step(s, forward, 1 / 60);
	expect(s.moving).toBe(false);
	expect(s.rig.health).toBe(50);
	for (let i = 0; i < 30; i++) step(s, {...forward, z: 1}, 1 / 60);
	expect(s.moving).toBe(true);
	expect(s.rig.health).toBeGreaterThan(50);
});

test('the Monarch locks kill points so stalling cannot outscore a faster victory', function () {
	const s = newRun();
	s.time = 179.999;
	s.wave = 2;
	s.kills = 310;
	const bank = score(s);
	step(s, forward, 1 / 60);
	s.kills += 100;
	s.level++;
	expect(score(s)).toBe(bank);
	s.result = 'won';
	const clear = score(s);
	s.time += 40;
	expect(score(s)).toBeLessThan(clear);
	expect(score(s)).toBeGreaterThan(bank);
});
