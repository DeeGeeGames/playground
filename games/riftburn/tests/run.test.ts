import { describe, expect, test } from 'bun:test';
import { bossBeam, settle, spawn, tick } from '../src/encounter';
import { damage, player } from '../src/fight';
import {
	advance,
	ceiling,
	cost,
	createRun,
	distance,
	dt,
	duration,
	inRay,
	nearest,
	need,
	neutral,
	output,
	selectSkill,
	stand,
	viewOffset,
	type Input,
	type Run,
} from '../src/model';

const empty = function () {
	const s = createRun(9);
	s.spawn = 100;
	return s;
};
const frames = function (s: Run, n: number, held: Partial<Input> = {}) {
	for (let j = 0; j < n; j++) tick(s, { ...neutral, ...held });
};
describe('movement and power', function () {
	test('aerial inertia, two jumps, flight and directional dash', function () {
		const s = empty();
		frames(s, 1, { jump: true, x: 1 });
		frames(s, 19, { x: 1 });
		const rising = s.p.vy;
		frames(s, 1, { jump: true });
		expect(s.p.vy).toBeLessThan(rising);
		expect(s.p.vx).toBeGreaterThan(200);
		frames(s, 3);
		const before = s.p.vy;
		frames(s, 1, { jump: true });
		expect(s.p.vy).toBeGreaterThan(before);
		frames(s, 1, { fly: true });
		frames(s, 12, { y: 1 });
		expect(s.p.flight).toBe(true);
		expect(s.p.vy).toBeGreaterThan(0);
		const x = s.p.x;
		frames(s, 1, { dash: true, x: -1 });
		frames(s, 8);
		expect(s.p.x).toBeLessThan(x - 150);
		expect(s.p.energy).toBeLessThan(70);
	});
	test('only powered dashes steeper than 45° upward start sustained flight', function () {
		for (const x of [-1, 1]) {
			const steep = empty();
			frames(steep, 1, { dash: true, x: x * 0.99, y: -1 });
			frames(steep, 120);
			expect(steep.p.flight).toBe(true);
			expect(steep.p.y).toBeLessThan(stand);
			frames(steep, 1, { fly: true });
			expect(steep.p.flight).toBe(false);
			const diagonal = empty();
			frames(diagonal, 1, { dash: true, x, y: -1 });
			expect(diagonal.p.flight).toBe(false);
		}
		const dive = empty();
		dive.p.y = 300;
		frames(dive, 1, { dash: true, y: 1 });
		expect(dive.p.flight).toBe(false);
		const depleted = empty();
		depleted.p.energy = 7;
		frames(depleted, 1, { dash: true, y: -1 });
		expect(depleted.p.fall).toBe(true);
		expect(depleted.p.flight).toBe(false);
	});
	test('an upward dash carries flight past a screen height and a power break returns to the bridge', function () {
		const s = empty();
		frames(s, 1, { fly: true, y: -1 });
		frames(s, 54, { y: -1 });
		frames(s, 1, { dash: true, y: -1 });
		frames(s, 46, { y: -1 });
		expect(stand - s.p.y).toBeGreaterThan(720);
		frames(s, 80, { y: -1 });
		expect(s.p.y).toBe(ceiling);
		expect(s.p.y + viewOffset(s).y).toBeGreaterThan(245);
		expect(s.p.y + viewOffset(s).y).toBeLessThan(stand);
		s.p.energy = 0.01;
		frames(s, 120);
		expect(s.p.y).toBe(stand);
		expect(viewOffset(s).y).toBe(0);
		expect(s.p.life).toBe(88);
	});
	test('running dry arcs upward and only takes damage once, at ground impact', function () {
		for (const y of [stand, 300]) {
			const s = empty();
			s.p.energy = 0.1;
			s.p.y = y;
			frames(s, 1, { beam: true });
			expect(s.p.powered).toBe(false);
			expect(s.p.fall).toBe(true);
			frames(s, 10, { fly: true, jump: true, charge: true });
			expect(s.p.y).toBeLessThan(y);
			expect(s.p.life).toBe(100);
			frames(s, 110, { beam: true });
			expect(s.p.y).toBe(stand);
			expect(s.p.life).toBe(88);
			expect(s.p.energy).toBe(0);
			frames(s, 30, { charge: true });
			expect(s.p.powered).toBe(false);
			frames(s, 6, { charge: true });
			expect(s.p.powered).toBe(true);
		}
	});
	test('holding Charge through a full tank and a beam crash reignites without a second press', function () {
		const s = empty();
		const held = { charge: true, beam: true };
		for (let i = 0; i < 6 / dt && s.p.powered; i++) frames(s, 1, held);
		expect(s.p.fall).toBe(true);
		frames(s, 3 / dt, held);
		expect(s.p.life).toBe(88);
		expect(s.p.powered).toBe(true);
		expect(s.p.energy).toBeGreaterThanOrEqual(20);
	});
	test('charge resists both ranks, but the two-level gap governs pulse damage', function () {
		for (const level of [2, 3]) {
			const s = empty();
			s.level = level;
			const f = spawn(s, 'hound', 55);
			for (let n = 0; n < 12; n++) player(s, { ...neutral, charge: true });
			expect(f.x).toBeGreaterThan(55);
			const before = f.hp;
			const x = f.x;
			player(s, neutral);
			expect(f.x).toBeGreaterThan(x + 30);
			if (level === 2) expect(f.hp).toBe(f.max);
			else {
				expect(before).toBeLessThan(f.max);
				expect(f.hp).toBeLessThan(before);
			}
		}
	});
	test('charging delays a hit and reduces its damage while the shot ages normally', function () {
		const s = empty();
		const shot = { x: 120, y: stand, vx: -240, vy: 0, power: 7, enemy: true, target: null, life: 2 };
		s.shots.push(shot);
		frames(s, 30, { charge: true });
		expect(s.p.life).toBe(100);
		expect(shot.x).toBeCloseTo(60);
		expect(shot.life).toBeCloseTo(1.5);
		frames(s, 12, { charge: true });
		expect(s.p.life).toBe(95);
	});
	test('the wider release pulse weakens only hostile shots in reach and leaves them dangerous', function () {
		const s = empty();
		const incoming = { x: 175, y: stand, vx: 0, vy: 0, power: 7, enemy: true, target: null, life: 2 };
		const outside = { ...incoming, x: 210 };
		const friendly = { ...incoming, x: 80, enemy: false, vx: 60 };
		const weak = { ...incoming, x: 90, power: 2 };
		s.shots.push(incoming, outside, friendly, weak);
		frames(s, 30, { charge: true });
		expect(incoming.power).toBe(7);
		frames(s, 1);
		expect(incoming.power).toBeCloseTo(4);
		expect(outside.power).toBe(7);
		expect(friendly.power).toBe(7);
		expect(friendly.x).toBeCloseTo(111);
		expect(weak.power).toBe(1);
	});
	test('burn is voluntary, stronger in desperation and cannot spend the last life', function () {
		const s = empty();
		const normal = output(s);
		frames(s, 1, { burn: true });
		expect(s.p.life).toBe(88);
		expect(output(s)).toBeGreaterThan(normal * 1.9);
		const high = output(s);
		s.p.life = 15;
		expect(output(s)).toBeGreaterThan(high);
		frames(s, 250);
		s.p.life = cost(s);
		frames(s, 1, { burn: true });
		expect(s.p.burn).toBe(0);
		expect(s.p.life).toBe(cost(s));
	});
});

describe('combat', function () {
	test('Comet Rush holds its aim through wind-up, then strikes along the flight path', function () {
		const s = empty();
		s.skills.comet = 1;
		s.p.volley = 5;
		const near = spawn(s, 'ray', -20);
		const far = spawn(s, 'ray', -100);
		const outside = spawn(s, 'ray', 120);
		near.y = stand - 45;
		far.y = outside.y = stand - 210;
		frames(s, 1, { dash: true, x: -0.5, y: -1 });
		frames(s, 4, { x: 1, y: 1 });
		expect(s.p.x).toBe(0);
		expect(s.p.y).toBe(stand);
		expect(near.hp).toBe(near.max);
		frames(s, 11);
		expect(s.p.x).toBeLessThan(-85);
		expect(s.p.flight).toBe(true);
		expect(near.hp).toBeLessThanOrEqual(0);
		expect(far.hp).toBeLessThanOrEqual(0);
		expect(outside.hp).toBe(outside.max);
		expect(s.p.energy).toBe(68);
	});
	test('a dash strikes each foe once with Comet Rush and adds Afterimage damage independently', function () {
		const hit = function (comet: number, flame: number, x = 244) {
			const s = empty();
			s.skills.comet = comet;
			s.skills.flame = flame;
			s.p.volley = 5;
			const brute = spawn(s, 'brute', x);
			frames(s, 1, { dash: true });
			frames(s, 15);
			return brute.max - brute.hp;
		};
		const strike = hit(1, 0);
		const fire = hit(0, 1);
		expect(hit(0, 0)).toBe(0);
		expect(strike).toBeGreaterThan(0);
		expect(hit(1, 0, 80)).toBeCloseTo(strike);
		expect(fire).toBeGreaterThan(0);
		expect(hit(1, 1)).toBeCloseTo(strike + fire);
	});
	test('a beam switches from a closer ground target to a visible flyer as the bridge scrolls away', function () {
		const s = empty();
		s.p.flight = true;
		s.p.y = 310;
		s.p.volley = 5;
		const brute = spawn(s, 'brute', 0);
		const ray = spawn(s, 'ray', 460);
		ray.y = 340;
		brute.stun = ray.stun = 2;
		frames(s, 5, { beam: true });
		expect(s.p.aimId).toBe(brute.id);
		frames(s, 45, { y: -1, beam: true });
		expect(distance(s.p, brute)).toBeLessThan(distance(s.p, ray));
		expect(s.p.aimId).toBe(ray.id);
		expect(ray.hp).toBeLessThan(ray.max);
	});
	test('a guardian can engage and clash with a fighter hovering at the ceiling', function () {
		const s = empty();
		s.p.flight = true;
		s.p.y = ceiling;
		s.time = duration;
		frames(s, 155);
		frames(s, 90, { beam: true });
		expect(s.clash).toBeGreaterThan(0);
	});
	test('a packed bridge cannot stop airborne waves after takeoff', function () {
		const s = createRun(4);
		for (let n = 0; n < 48; n++) spawn(s, 'hound', (n - 24) * 25);
		s.p.flight = true;
		s.p.y = ceiling;
		frames(s, 1);
		expect(s.foes.length).toBeLessThanOrEqual(48);
		const flyer = s.foes.find(function (f) {
			return f.kind === 'ray';
		});
		expect(flyer).toBeDefined();
		expect(s.kills).toBe(0);
	});
	test('a connected swing freezes the world once even on a crowd, a miss does not', function () {
		const s = empty();
		const a = spawn(s, 'brute', 79);
		const b = spawn(s, 'hound', 107);
		s.p.volley = 5;
		frames(s, 8, { melee: true });
		expect(a.hp).toBeLessThan(a.max);
		expect(b.hp).toBeLessThan(b.max);
		expect(s.p.energy).toBe(79);
		expect(s.freeze).toBeCloseTo(0.045);
		const time = s.time;
		frames(s, 3);
		expect(s.time).toBe(time);
		frames(s, 1);
		expect(s.time).toBeGreaterThan(time);
		const miss = empty();
		frames(miss, 8, { melee: true });
		expect(miss.freeze).toBe(0);
	});
	test('reflected shots become friendly and do not drain life', function () {
		const s = empty();
		const f = spawn(s, 'brute', 210);
		s.p.volley = 3;
		s.shots.push({ x: 60, y: stand, vx: -200, vy: 0, power: 10, enemy: true, target: null, life: 2 });
		frames(s, 1, { shield: true });
		expect(s.shots[0]?.enemy).toBe(false);
		frames(s, 20);
		expect(f.hp).toBeLessThan(f.max);
		expect(s.p.life).toBe(100);
	});
	test('beam bounds exclude distant targets and targets behind the caster', function () {
		const line = { x: 1, y: 0 };
		const start = { x: 10, y: 20 };
		expect(inRay(start, line, 40, { x: 35, y: 24 }, 5)).toBe(true);
		expect(inRay(start, line, 40, { x: -3, y: 20 }, 5)).toBe(false);
		expect(inRay(start, line, 40, { x: 56, y: 20 }, 5)).toBe(false);
	});
	test('from the same losing clash, burn reverses the beam', function () {
		const duel = function (burn: boolean) {
			const s = empty();
			s.p.volley = 5;
			s.level = 6;
			s.p.beam = 0.1;
			s.p.cast = 1;
			const boss = spawn(s, 'oni', 365);
			s.boss = boss;
			boss.y = 480;
			boss.tell = 1;
			boss.attack = 2.5;
			boss.direction = { x: -0.984, y: 0.18 };
			frames(s, 27, { beam: true });
			expect(s.clash).toBeGreaterThan(0);
			expect(s.clash).toBeLessThan(0.5);
			frames(s, 1, { beam: true, burn });
			for (let n = 0; n < 130 && !s.cues.includes('break'); n++) frames(s, 1, { beam: true });
			return { life: s.p.life, hp: boss.hp / boss.max };
		};
		const safe = duel(false);
		const risk = duel(true);
		expect(safe.life).toBe(81);
		expect(safe.hp).toBe(1);
		expect(risk.life).toBe(88);
		expect(risk.hp).toBeCloseTo(0.62);
	});
});

describe('the run', function () {
	test('level choices stop combat, survive district transitions and reset on replay', function () {
		const s = empty();
		s.xp = need(s);
		frames(s, 1);
		expect(s.state).toBe('choose');
		expect(new Set(s.choices).size).toBe(3);
		const time = s.time;
		frames(s, 60);
		expect(s.time).toBe(time);
		const skill = s.choices[0];
		if (!skill) throw new Error('No choices');
		selectSkill(s, 0);
		const f = spawn(s, 'oni', 300);
		s.boss = f;
		damage(s, f, 9999);
		frames(s, 1);
		expect(s.state).toBe('clear');
		const elapsed = s.elapsed;
		for (let j = 0; j < 46; j++) settle(s, dt);
		expect(s.elapsed).toBe(elapsed);
		advance(s);
		expect(s.stage).toBe(1);
		expect(s.p.energy).toBe(100);
		expect(s.skills[skill]).toBe(1);
		expect(createRun(9).skills[skill]).toBe(0);
	});
	test('a seeded active route can defeat all guardians within the population cap', function () {
		const s = createRun(1);
		let charging = false;
		const guardians = new Set<string>();
		for (let t = 0; t < 60 * 300; t++) {
			if (s.state === 'choose') {
				selectSkill(s, 0);
				continue;
			}
			if (s.state === 'clear') {
				advance(s);
				continue;
			}
			if (s.state !== 'fight') break;
			const { p, boss } = s;
			if (boss) guardians.add(boss.kind);
			const f = nearest(s, p);
			const d = f ? distance(f, p) : Infinity;
			if (p.energy < 23 || !p.powered) charging = true;
			if (p.energy >= 90) charging = false;
			const beam = !charging && (!!boss || (d > 210 && d < 510 && p.energy > 45));
			tick(s, {
				...neutral,
				charge: charging,
				beam,
				melee: !beam && d < 185,
				x: Math.sin(t / 120) * 0.8,
				burn: !!boss && !!boss.tell && bossBeam(boss) && p.life > cost(s) && !p.burn,
			});
			s.cues.length = 0;
			expect(s.foes.length).toBeLessThanOrEqual(49);
		}
		expect([...guardians]).toEqual(['oni', 'seraph', 'eclipse']);
		expect(s.state).toBe('won');
		expect(s.elapsed).toBeGreaterThan(180 - dt);
	});
	test('a passive run can end, and remains frozen after defeat', function () {
		const s = createRun(1);
		for (let i = 0; i < 60 * 100; i++) {
			if (s.state === 'choose') selectSkill(s, 0);
			else tick(s, neutral);
		}
		expect(s.state).toBe('lost');
		const end = s.elapsed;
		frames(s, 10, { burn: true, fly: true });
		expect(s.elapsed).toBe(end);
	});
});

describe('simultaneous events', function () {
	test('a killing shot cannot skip fatal impact damage', function () {
		const s = empty();
		s.stage = 2;
		s.boss = spawn(s, 'eclipse', 275);
		s.p.life = 11;
		s.p.energy = 0.04;
		s.shots.push({ ...s.boss, life: 1, power: 5000, target: null, enemy: false });
		frames(s, 1, { beam: true });
		expect(s.p.fall).toBe(true);
		expect(s.boss.hp).toBeLessThanOrEqual(0);
		expect(s.state).toBe('fight');
		frames(s, 70);
		expect(s.state).toBe('lost');
		expect(s.p.y).toBe(stand);
	});
	test('a power break at the flight ceiling retains its upward kick', function () {
		const s = empty();
		s.p.flight = true;
		s.p.y = ceiling;
		s.p.energy = 0.04;
		frames(s, 10);
		expect(s.p.y).toBeLessThan(ceiling - 35);
	});
	test('jumping into a combo preserves launch and missed swings allow travel', function () {
		const s = empty();
		spawn(s, 'hound', 80);
		frames(s, 1, { jump: true, melee: true });
		expect(s.p.vy).toBeLessThan(-600);
		const clear = empty();
		frames(clear, 120, { melee: true, x: 1 });
		expect(clear.p.x).toBeGreaterThan(650);
	});
	test('manual aim fires vertically above the shoulder and excludes foes behind', function () {
		const s = empty();
		s.p.y = 450;
		s.p.volley = 5;
		const ray = spawn(s, 'ray', 0);
		ray.y = 220;
		const other = spawn(s, 'archer', 40);
		other.y = 465;
		frames(s, 7, { beam: true, aim: { x: 0, y: -1 } });
		expect(ray.hp).toBeLessThan(ray.max);
		expect(other.hp).toBe(other.max);
	});
	test('a lethal hit cannot be undone by Blood Moon and aerial defeat settles', function () {
		const s = empty();
		s.kills = 9;
		s.skills.leech = 1;
		s.p.life = 0;
		s.p.y = ceiling;
		damage(s, spawn(s, 'ray', 0), 100);
		frames(s, 1);
		expect(s.state).toBe('lost');
		for (let i = 0; i < 45; i++) settle(s, dt);
		expect(s.p.y).toBe(stand);
		expect(s.p.life).toBe(0);
	});
});
