import { describe, expect, test } from 'bun:test';
import { spawn, tick } from '../src/encounter';
import { createRun, distance, dt, neutral, stand, type Input, type Run } from '../src/model';
import { casting } from '../src/motion';

const scene = function () {
	const s = createRun(17);
	s.spawn = s.p.volley = 60;
	return s;
};
const frames = function (s: Run, count: number, input: Partial<Input>) {
	for (let n = 0; n < count; n++) tick(s, { ...neutral, ...input });
};
const aim = function (degrees: number) {
	const a = (degrees * Math.PI) / 180;
	return { beam: true, aim: { x: Math.cos(a), y: Math.sin(a) } };
};
const shotAngle = function (s: Run) {
	const ray = s.rays[0];
	if (!ray) throw new Error('Missing primary ray');
	return (Math.atan2(ray.end.y - ray.y, ray.end.x - ray.x) * 180) / Math.PI;
};

describe('fighter motion', function () {
	test('a partial turn reverses through its intermediate poses and freezes with the simulation', function () {
		const s = scene();
		frames(s, 3, { x: -1 });
		const pose = s.p.turn;
		expect(pose).toBeGreaterThan(0);
		expect(pose).toBeLessThan(1);
		s.freeze = dt;
		frames(s, 1, { x: 1 });
		expect(s.p.turn).toBe(pose);
		frames(s, 1, { x: 1 });
		expect(s.p.turn).toBeGreaterThan(pose);
		expect(s.p.turn).toBeLessThan(1);
		frames(s, 2, { x: 1 });
		expect(s.p.turn).toBe(1);
	});
	test('rear lunges complete the pivot before hit stop, dash trails face the travel direction', function () {
		const s = scene();
		const f = spawn(s, 'brute', -95);
		frames(s, 1, { melee: true });
		expect(Math.abs(s.p.turn)).toBeLessThan(1);
		frames(s, 7, { melee: true });
		expect(s.p.turn).toBe(-1);
		expect(f.hp).toBeLessThan(f.max);
		expect(s.freeze).toBeGreaterThan(0);
		const d = scene();
		frames(d, 1, { x: -1, dash: true });
		frames(d, 8, { x: 1 });
		const ghosts = d.sparks.filter(function (v) {
			return v.kind === 'dash';
		});
		expect(ghosts.length).toBeGreaterThan(0);
		for (const v of ghosts) expect(v.size).toBe(-1);
	});
	test('the horde pivots after a crossing and a committed attack keeps its bearing', function () {
		const s = scene();
		const f = spawn(s, 'ray', 150);
		f.timer = 8;
		s.p.x = 300;
		frames(s, 1, {});
		expect(f.turn).toBeLessThan(0);
		expect(f.turn).toBeGreaterThan(-1);
		frames(s, 8, {});
		expect(f.turn).toBe(1);
		f.tell = 0.8;
		const heading = f.direction;
		s.p.x = 0;
		frames(s, 8, {});
		expect(f.turn).toBe(1);
		expect(f.direction).toEqual(heading);
	});
});

describe('beam transitions', function () {
	test('the visible sweep leaves the palm and cannot damage its destination before reaching it', function () {
		for (const air of [false, true]) {
			const s = scene();
			s.p.flight = air;
			s.p.y = air ? 428 : stand;
			const f = spawn(s, 'ray', 144);
			f.y = s.p.y - 268;
			f.stun = 1;
			frames(s, 6, aim(0));
			for (let n = 0; n < 7; n++) {
				const old = shotAngle(s);
				frames(s, 1, aim(-60));
				const angle = shotAngle(s);
				expect(angle).toBeLessThan(old);
				expect(old - angle).toBeLessThan(10);
				if (angle > -42) expect(f.hp).toBe(f.max);
				const { palm, flying } = casting(s.p);
				expect(flying).toBe(air);
				expect(s.rays[0]).toMatchObject(palm);
			}
			expect(shotAngle(s)).toBeCloseTo(-60);
			expect(f.hp).toBeLessThan(f.max);
		}
	});
	test('opposite aim stops damage, turns through front, and fires only when facing the new target', function () {
		const s = scene();
		const left = spawn(s, 'ray', -320);
		left.y = stand - 19;
		left.stun = 2;
		frames(s, 8, aim(0));
		const positions = new Set<number>();
		for (let n = 0; n < 9; n++) {
			frames(s, 1, aim(180));
			if (n === 0) expect(s.trails).toHaveLength(1);
			positions.add(s.p.turn);
			expect(s.rays).toHaveLength(0);
			expect(left.hp).toBe(left.max);
		}
		expect(positions.size).toBeGreaterThanOrEqual(7);
		expect(s.trails).toHaveLength(0);
		frames(s, 3, aim(180));
		expect(s.p.turn).toBe(-1);
		expect(left.hp).toBeLessThan(left.max);
		const hp = left.hp;
		frames(s, 1, {});
		expect(s.rays).toHaveLength(0);
		expect(s.trails).toHaveLength(1);
		expect(left.hp).toBe(hp);
	});
	test('vertical jitter does not flip the fighter, a steep reversal does not sweep the crowd', function () {
		const s = scene();
		s.p.flight = true;
		s.p.y = 350;
		frames(s, 8, aim(-90));
		for (const a of [-93, -89, -94, -87]) {
			frames(s, 1, aim(a));
			expect(s.p.turn).toBe(1);
			expect(shotAngle(s)).toBeCloseTo(a);
		}
		const f = spawn(s, 'ray', 210);
		f.y = s.p.y - 19;
		frames(s, 1, aim(90));
		expect(s.rays).toHaveLength(0);
		frames(s, 20, aim(90));
		expect(f.hp).toBe(f.max);
		expect(shotAngle(s)).toBeCloseTo(90);
	});
	test('auto aim holds its angle on target loss and the fork cannot jump across the fighter', function () {
		const s = scene();
		s.skills.prism = 1;
		const a = spawn(s, 'ray', 110);
		const b = spawn(s, 'ray', 320);
		const c = spawn(s, 'ray', -450);
		a.y = stand - 125;
		b.y = c.y = stand - 19;
		a.stun = b.stun = c.stun = 2;
		frames(s, 7, { beam: true });
		expect(b.hp).toBeLessThan(b.max);
		b.hp = 0;
		frames(s, 3, { beam: true });
		expect(c.hp).toBe(c.max);
		expect(s.rays).toHaveLength(1);
		frames(s, 6, { beam: true });
		expect(c.hp).toBeLessThan(c.max);
		const old = shotAngle(s);
		s.foes = [];
		frames(s, 5, { beam: true });
		expect(shotAngle(s)).toBeCloseTo(old);
	});
});

describe('combat transition regressions', function () {
	test('shooting and moving together without a lock starts a turn toward travel', function () {
		const s = scene();
		frames(s, 14, { x: -1, beam: true });
		expect(s.p.x).toBeLessThan(0);
		expect(Math.abs(shotAngle(s))).toBeCloseTo(180);
	});
	test('a guardian clash ends at the emitters without turning its beam back into the boss', function () {
		const s = scene();
		s.p.flight = true;
		s.p.y = 300;
		s.p.burn = 4;
		s.p.cast = 1;
		s.p.beam = 0.3;
		s.level = 6;
		const boss = spawn(s, 'oni', 360);
		s.boss = boss;
		boss.y = s.p.y - 19;
		boss.tell = 1;
		boss.attack = 2.5;
		boss.direction = { x: -1, y: 0 };
		for (let n = 0; n < 110 && !s.freeze; n++) {
			frames(s, 1, { beam: true });
			const [foe, hero] = s.rays;
			if (!hero || !foe) throw new Error('Expected a clash');
			expect(distance(foe.end, hero.end)).toBeLessThan(1);
			expect(foe.end.x).toBeLessThanOrEqual(foe.x);
			expect(hero.end.x).toBeGreaterThanOrEqual(hero.x);
		}
		expect(s.clash).toBeGreaterThanOrEqual(1);
	});
	test('manual Split Ray branches away from the actual hit, even when auto aim would pick another foe', function () {
		const s = scene();
		s.p.flight = true;
		s.p.y = 275;
		s.skills.prism = 1;
		const a = spawn(s, 'ray', -210);
		const b = spawn(s, 'ray', 350);
		a.stun = b.stun = 2;
		a.y = 300;
		b.y = s.p.y - 19;
		frames(s, 9, aim(0));
		expect(a.hp).toBeLessThan(a.max);
		expect(b.hp).toBeLessThan(b.max);
		expect(s.rays[1]?.end.x).toBeCloseTo(a.x);
	});
	test('Burn ramps the active beam, preserves existing bolt color and never causes a charging pose', function () {
		const s = scene();
		s.p.volley = 0;
		spawn(s, 'brute', 630);
		frames(s, 8, aim(0));
		const bolt = s.shots[0];
		const old = s.rays[0]?.width ?? 0;
		frames(s, 1, { ...aim(0), burn: true });
		expect(bolt?.heat).toBe(false);
		expect(s.p.heat).toBeGreaterThan(0);
		expect(s.p.heat).toBeLessThan(1);
		const hot = s.rays[0];
		if (!hot?.visualWidth) throw new Error('Missing warm-up');
		expect(hot.visualWidth).toBeGreaterThan(old);
		expect(hot.visualWidth).toBeLessThan(hot.width);
		frames(s, 5, {});
		s.p.burn = dt;
		frames(s, 1, {});
		expect(s.p.flare).toBe(0);
		expect(s.p.heat).toBeGreaterThan(0);
		frames(s, 6, {});
		expect(s.p.heat).toBe(0);
	});
	test('the emitter follows the hand continuously through a low landing', function () {
		const s = scene();
		s.p.castAngle = -Math.PI / 4;
		s.p.y = stand - 40;
		let last = casting(s.p).palm;
		while (s.p.y < stand) {
			s.p.y++;
			const { palm } = casting(s.p);
			expect(Math.hypot(palm.x - last.x, palm.y - last.y)).toBeLessThan(2);
			last = palm;
		}
	});
	test('a held beam crosses through a centered pose overhead and underfoot', function () {
		for (const sign of [-1, 1]) {
			for (const height of [0, 200]) {
				const s = scene();
				s.p.y -= height;
				s.p.flight = height > 0;
				frames(s, 6, aim(sign * 55));
				let centered = false;
				for (let i = 0; i < 12; i++) {
					const last = shotAngle(s);
					frames(s, 1, aim(sign * 125));
					expect(Math.abs(shotAngle(s) - last)).toBeLessThan(10);
					const pose = casting(s.p);
					if (pose.front && pose.column === 2) {
						centered = true;
						expect(Math.abs(pose.palm.x - s.p.x)).toBeLessThan(3);
					}
				}
				expect(centered).toBe(true);
				expect(shotAngle(s)).toBeCloseTo(sign * 125);
			}
		}
	});
});

describe('crossing a bearing or beam', function () {
	test('quarter turns and sweeps across the ±180° boundary stay live and use the shortest arc', function () {
		for (const [from, to] of [
			[-95, 180],
			[95, -180],
			[-170, -80],
			[80, 170],
			[125, 35],
		] as const) {
			const s = scene();
			frames(s, 17, aim(from));
			for (let n = 0; n < 15; n++) {
				const last = shotAngle(s);
				frames(s, 1, aim(to));
				const delta = Math.abs(shotAngle(s) - last);
				expect(Math.min(delta, 360 - delta)).toBeLessThan(9);
			}
			expect(Math.abs(shotAngle(s))).toBeCloseTo(Math.abs(to));
		}
	});
	test('entering a close clash from an angle cannot turn either ray away from its intended direction', function () {
		for (const x of [80, 180, 365]) {
			const s = scene();
			s.p.flight = true;
			s.p.y = 300;
			s.p.inv = 2;
			frames(s, 8, aim(-60));
			const boss = spawn(s, 'oni', x);
			s.boss = boss;
			boss.y = s.p.y - 19;
			boss.tell = 1;
			boss.attack = 2.5;
			boss.direction = { x: -1, y: 0 };
			for (let n = 0; n < 10; n++) {
				frames(s, 1, aim(0));
				const [enemy, hero] = s.rays;
				if (!enemy || !hero) throw new Error('Missing beam during sweep');
				expect(Math.atan2(hero.end.y - hero.y, hero.end.x - hero.x)).toBeCloseTo(s.p.castAngle);
				expect(enemy.end.x).toBeLessThan(enemy.x);
				expect(enemy.end.y).toBeCloseTo(enemy.y);
				if (s.clash) expect(distance(hero.end, enemy.end)).toBeLessThanOrEqual(68);
			}
			expect(s.clash > 0).toBe(x > 115);
		}
	});
});

test('a glancing guardian beam stops at the shield rim without bending or enlarging the unshielded hurtbox', function () {
	for (const offset of [50, 54, 70, 82, 86]) {
		const s = scene();
		s.p.flight = true;
		s.p.y = 340;
		const boss = spawn(s, 'oni', 360);
		s.boss = boss;
		boss.y = s.p.y - offset;
		boss.tell = 1;
		boss.attack = 2.5;
		boss.direction = { x: -1, y: 0 };
		frames(s, 1, { shield: true });
		const ray = s.rays[0];
		if (!ray) throw new Error('Expected a guardian beam');
		expect(ray.end.y).toBeCloseTo(boss.y);
		if (offset <= 83) expect(distance(s.p, ray.end)).toBeCloseTo(83);
		else expect(ray.end.x).toBeLessThan(s.p.x);
		expect(s.p.life).toBe(100);
		frames(s, 1, {});
		expect(s.p.life).toBe(offset <= 53 ? 86 : 100);
	}
});
