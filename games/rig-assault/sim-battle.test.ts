import { leaveWreck } from './wrecks';
import { expect, test } from 'bun:test';
import { frostline, redMesa } from './battlefields';
import { specs } from './armory';
import { createBattle, sightOrigin } from './sim';
import { center, obstruction, range } from './sim-space';
import { createTerrain, kestrel } from './terrain';
import type { Battle, Kind, Team, Unit } from './types';

type World = Awaited<ReturnType<typeof createBattle>>;

const exercise = async function (run: (world: World) => void, map = kestrel) {
	const world = await createBattle({ map, seed: 42, difficulty: 'Regular', formation: 'Balanced' });
	try {
		run(world);
	} finally {
		await world.dispose();
	}
};
const getUnit = function (battle: Battle, kind: Kind, team: Team = 0) {
	const unit = battle.units.find(u => u.kind === kind && u.team === team);
	if (!unit) throw new Error('Missing ' + kind);
	return unit;
};
const place = function (unit: Unit, x: number, z: number) {
	unit.x = x;
	unit.y = unit.terrain.ground(x, z);
	unit.z = z;
};
const advance = function (world: World, frames: number) {
	for (let i = 0; i < frames; i++) world.step(1 / 60);
};

test('taking the controls suspends the crew but retains its destination and the live battle', async function () {
	await exercise(function (world) {
		const { battle } = world;
		const pilot = getUnit(battle, 'vanguard');
		const support = getUnit(battle, 'tank');
		const start = pilot.z;
		const target = { x: pilot.x, z: start - 100 };
		world.issue([pilot.id], { type: 'move', point: target });
		battle.pilot = pilot.id;
		battle.control.throttle = -1;
		battle.control.yaw = Math.PI / 2;
		const supportStart = support.z;
		advance(world, 30);
		expect(pilot.z).toBeGreaterThan(start);
		expect(pilot.yaw).toBeGreaterThan(0);
		expect(pilot.yaw).toBeLessThan(Math.PI / 3);
		expect(pilot.hull).toBe(0);
		expect(support.z).toBeLessThan(supportStart);
		expect(pilot.order).toEqual({ type: 'move', point: target });
		const coast = pilot.z;
		battle.pilot = null;
		advance(world, 1);
		expect(pilot.z).toBeGreaterThan(coast);
		advance(world, 360);
		expect(pilot.z).toBeLessThan(start - 30);
	});
});

test('neither piloted nor autonomous riflemen can lock infantry, but crews still fire rifles', async function () {
	await exercise(function (world) {
		const { battle } = world;
		const pilot = getUnit(battle, 'soldier');
		const enemy = getUnit(battle, 'soldier', 1);
		for (const u of battle.units) if (u !== pilot && u !== enemy) u.hp = 0;
		place(pilot, 0, 190);
		place(enemy, 0, 110);
		enemy.order = { type: 'hold', point: { x: enemy.x, z: enemy.z } };
		battle.pilot = pilot.id;
		battle.control.pitch = Math.atan2(center(enemy).y - sightOrigin(pilot).y, range(pilot, enemy));
		battle.control.weapon = 1;
		battle.control.sights = true;
		battle.control.fire[1] = true;
		advance(world, 150);
		expect(pilot.lockId).toBeNull();
		expect(enemy.lockId).toBeNull();
		expect(battle.effects.some(e => e.type === 'fire' && e.kind === 'missile')).toBe(false);
		expect(battle.effects.some(e => e.type === 'fire' && e.unit === enemy.id && e.kind === 'rifle')).toBe(true);
	});
});

test('infantry only lock through the raised launcher and cannot fire the weapon on the pack', async function () {
	await exercise(function (world) {
		const { battle } = world;
		const soldier = getUnit(battle, 'soldier');
		const target = getUnit(battle, 'turret', 1);
		for (const u of battle.units) if (u !== soldier && u !== target) u.hp = 0;
		place(soldier, 0, 190);
		place(target, 0, 80);
		target.cool = [20, 20];
		battle.pilot = soldier.id;
		const input = battle.control;
		input.pitch = Math.atan2(center(target).y - sightOrigin(soldier).y, range(soldier, target));
		const shots = function () { return battle.effects.filter(e => e.type === 'fire' && e.unit === soldier.id); };
		input.sights = true;
		advance(world, 90);
		expect(soldier.lockId).toBeNull();
		input.weapon = 1;
		input.sights = false;
		input.fire = [true, true];
		advance(world, 100);
		expect(soldier.lockId).toBeNull();
		expect(shots()).toHaveLength(0);

		input.sights = true;
		advance(world, 45);
		expect(soldier.lockId).toBe(target.id);
		expect(shots()).toHaveLength(0);
		input.sights = false;
		advance(world, 1);
		expect(soldier.lockId).toBeNull();
		input.sights = true;
		advance(world, 45);
		expect(shots()).toHaveLength(0);
		input.fire = [false, false];
		advance(world, 30);
		expect(soldier.lock).toBe(1);
		// A tap followed by releasing the sights and swapping before the
		// next fixed step must still fire the locked missile exactly once.
		input.triggerPress = { weapon: 1, sights: true };
		input.sights = false;
		input.weapon = 0;
		advance(world, 2);
		expect(shots().map(e => e.kind)).toEqual(['missile']);
		expect(soldier.lockId).toBeNull();
		input.fire[0] = true;
		advance(world, 30);
		expect(shots().at(-1)?.kind).toBe('rifle');
		expect(soldier.cool[1]).toBeGreaterThan(0);
	});
});

test('a beam passes a friendly, hits the nearest enemy, then stops at the depot after the kill', async function () {
	await exercise(function (world) {
		const { battle } = world;
		const [pilot, ally] = battle.units.filter(u => u.team === 0 && u.kind === 'vanguard');
		const [far, near] = battle.units.filter(u => u.team === 1 && u.kind === 'vanguard');
		if (!pilot || !ally || !far || !near) throw new Error('Missing Vanguards');
		for (const u of battle.units) {
			if (![pilot, ally, far, near].includes(u)) u.hp = 0;
			if (u !== pilot) u.cool = [20, 20];
		}
		place(pilot, 70, 190);
		place(ally, 70, 145);
		// Both rigs cross the beam. The nearer one is later in the roster.
		place(near, 71, 90);
		place(far, 75, -80);
		near.hp = 1;
		battle.pilot = pilot.id;
		battle.control.fire[1] = true;
		advance(world, 100);
		const hits = battle.effects.filter(e => e.type === 'impact');
		expect(hits.map(e => e.target)).toEqual([near.id, undefined]);
		expect(near.hp).toBe(0);
		expect(far.hp).toBe(specs.vanguard.hp);
		const wall = hits[1];
		const depot = battle.terrain.covers.find(o => o.site === 'depot' && o.x === 76);
		if (!wall || !depot) throw new Error('Missing depot or second impact');
		// The enamel panel sits 24 cm proud of the front wall.
		expect(wall.z).toBeCloseTo(depot.z + depot.r * .66 + .24);
	});
});

test.each(['turret', 'lancer'] as const)('%s missiles hit a hover but a fast crossing can evade fire', async function (kind) {
	const damage = async function (speed: number) {
		let loss = 0;
		await exercise(function (world) {
			const { battle } = world;
			const shooter = getUnit(battle, kind);
			const heli = getUnit(battle, 'heli', 1);
			for (const u of battle.units) if (u !== shooter && u !== heli) u.hp = 0;
			place(shooter, 0, 190);
			shooter.order = { type: 'hold', point: { x: 0, z: 190 } };
			shooter.cool = kind === 'turret' ? [20, 0] : [0, 20];
			place(heli, 0, 40);
			heli.y = 45;
			heli.vx = speed;
			battle.pilot = heli.id;
			battle.control.yaw = heli.hull = heli.yaw = Math.PI;
			battle.control.steer = -speed / specs.heli.speed;
			advance(world, 345);
			expect(battle.effects.some(e => e.type === 'fire' && e.unit === shooter.id)).toBe(true);
			loss = specs.heli.hp - heli.hp;
		});
		return loss;
	};
	const hovering = await damage(0);
	expect(hovering).toBeGreaterThan(0);
	expect(await damage(specs.heli.speed)).toBeLessThan(hovering);
});

test('a forward observer enables indirect missile fire over solid cover', async function () {
	await exercise(function (world) {
		const { battle } = world;
		const lancer = getUnit(battle, 'lancer');
		const observer = getUnit(battle, 'turret');
		const target = getUnit(battle, 'turret', 1);
		for (const u of battle.units) if (u !== lancer && u !== target) u.hp = 0;
		place(lancer, 76, 160);
		place(target, 76, -110);
		battle.pilot = lancer.id;
		battle.control.pitch = Math.atan2(center(target).y - sightOrigin(lancer).y, range(lancer, target));
		battle.control.fire[0] = true;
		advance(world, 100);
		expect(lancer.lockId).toBeNull();
		expect(battle.shots.length).toBe(0);
		place(observer, 126, -90);
		observer.hp = specs.turret.hp;
		observer.cool = [20, 20];
		advance(world, 90);
		expect(lancer.lockId).toBe(target.id);
		expect(battle.shots.some(s => s.owner === lancer.id && s.kind === 'lrm')).toBe(true);
		advance(world, 180);
		expect(target.hp).toBeLessThan(specs.turret.hp);
	});
});

test('an occupied sector can be contested, neutralized and retaken without swapping scores', async function () {
	await exercise(function (world) {
		const { battle } = world;
		const site = battle.sectors[1];
		if (!site) throw new Error('Missing relay');
		const blue = getUnit(battle, 'vanguard');
		const red = getUnit(battle, 'vanguard', 1);
		for (const u of battle.units) if (u !== blue) u.hp = 0;
		battle.pilot = blue.id;
		blue.z = site.z - 12;
		blue.x = site.x;
		advance(world, 540);
		expect(site.owner).toBe(0);
		const earned = battle.scores[0];
		expect(earned).toBeGreaterThan(0);
		red.hp = specs.vanguard.hp;
		red.z = site.z + 12;
		red.x = site.x;
		advance(world, 30);
		expect(site.contested).toBe(true);
		expect(site.owner).toBe(0);
		blue.z += 200;
		advance(world, 510);
		expect(site.owner).toBeNull();
		const retained = battle.scores[0];
		advance(world, 540);
		expect(site.owner).toBe(1);
		expect(battle.scores[1]).toBeGreaterThan(0);
		expect(battle.scores[0]).toBe(retained);
	});
});

test('a full task force obeys focus fire instead of splitting between two visible Rigs', async function () {
	await exercise(function (world) {
		const { battle } = world;
		const allies = battle.units.filter(u => u.team === 0 && u.kind !== 'turret');
		const [marked, other] = battle.units.filter(u => u.team === 1 && u.kind === 'bastion');
		if (!marked || !other) throw new Error('Missing hostile Rigs');
		for (const u of battle.units) if (!allies.includes(u) && u !== marked && u !== other) u.hp = 0;
		place(marked, -35, 100);
		place(other, 35, 100);
		for (const [i, u] of allies.entries()) {
			place(u, (i % 6 - 2.5) * 12, 230 + Math.floor(i / 6) * 12);
			if (u.kind === 'heli') u.y += 47;
		}
		world.issue(allies.map(u => u.id), { type: 'attack', target: marked.id });
		advance(world, 110);
		expect(marked.hp).toBeLessThan(specs.bastion.hp);
		expect(marked.hp).toBeGreaterThan(0);
		expect(other.hp).toBe(specs.bastion.hp);
	});
});

test('a gunship above the elevation stop cannot distract a turret, and a mobile crew can back off to engage it', async function () {
	await exercise(function (world) {
		const { battle } = world;
		const guard = getUnit(battle, 'turret');
		const tank = getUnit(battle, 'tank');
		const heli = getUnit(battle, 'heli', 1);
		const groundTarget = getUnit(battle, 'turret', 1);
		for (const u of battle.units) if (![guard, tank, heli, groundTarget].includes(u)) u.hp = 0;
		place(guard, 0, 190);
		place(tank, 12, 190);
		place(heli, 0, 172);
		heli.y += 120;
		battle.pilot = heli.id;
		place(groundTarget, 0, 80);
		groundTarget.cool = [20, 20];
		tank.hp = 0;
		advance(world, 120);
		expect(battle.effects.some(e => e.type === 'impact' && e.unit === guard.id && e.target === groundTarget.id)).toBe(true);
		tank.hp = specs.tank.hp;
		world.issue([tank.id], { type: 'attack', target: heli.id });
		advance(world, 1080);
		expect(range(tank, heli)).toBeGreaterThan(90);
		expect(heli.hp).toBeLessThan(specs.heli.hp);
	});
});

test('the high spine blocks fire between the ice fields while the same line clears the desert wash', function () {
	const ridge = createTerrain(frostline);
	const wash = createTerrain(redMesa);
	const sight = { x: -450, y: 70, z: 0 };
	const hit = obstruction(ridge, sight, 800, 0, 0);
	expect(hit).toBeGreaterThan(0);
	expect(hit).toBeLessThan(1);
	expect(obstruction(wash, sight, 800, 0, 0)).toBe(Infinity);
	expect(obstruction(ridge, { ...sight, y: 120 }, 800, 0, 0)).toBe(Infinity);
});

test('a gunship ordered across Red Mesa can reach the refinery past the tall buttes', async function () {
	await exercise(function (world) {
		const heli = getUnit(world.battle, 'heli');
		const refinery = world.battle.sectors[0];
		if (!refinery) throw new Error('Missing refinery');
		world.issue([heli.id], { type: 'capture', sector: 0 });
		for (let i = 0; i < 60 * 35 && range(heli, refinery) > 65; i++) world.step(1 / 60);
		expect(range(heli, refinery)).toBeLessThanOrEqual(65);
	}, redMesa);
});

test('a cross-map order beyond the old perimeter takes the rig around the blocking mesa', async function () {
	await exercise(function (world) {
		const rig = getUnit(world.battle, 'vanguard');
		for (const unit of world.battle.units) unit.cool = [150, 150];
		const goal = { x: -984, z: -984 };
		world.issue([rig.id], { type: 'move', point: goal });
		advance(world, 120 * 60);
		expect(range(rig, goal)).toBeLessThan(10);
	}, redMesa);
});

test('Breakthrough locks later lines, keeps captured ground and advances replacement waves', async function () {
	const world = await createBattle({ mode: 'Breakthrough', seed: 42, difficulty: 'Regular', formation: 'Balanced' });
	try {
		const b = world.battle;
		const [a, next] = b.sectors;
		if (!a || !next) throw new Error('Missing lines');
		const scout = getUnit(b, 'hound');
		const tank = getUnit(b, 'tank');
		const lost = getUnit(b, 'vanguard');
		lost.hp = 0;
		place(scout, next.x, next.z);
		place(tank, a.x, a.z);
		a.progress = .999;
		a.owner = null;
		const deadline = b.deadline;
		advance(world, 1);
		expect(next.progress).toBe(-1);
		expect(b.stage).toBe(1);
		expect(b.deadline).toBe(deadline + 90);
		place(tank, next.x + 15, next.z);
		place(getUnit(b, 'tank', 1), a.x, a.z);
		b.time = 36;
		advance(world, 1);
		expect(a.progress).toBe(1);
		expect(next.progress).toBeGreaterThan(-1);
		expect(range(getUnit(b, 'vanguard'), a)).toBeLessThan(100);
		b.time = b.deadline;
		advance(world, 1);
		expect(b.winner).toBe(1);
	} finally {
		await world.dispose();
	}
});

test('Last Battalion repairs only in safe stations and forces surrender despite surviving turrets', async function () {
	const world = await createBattle({ mode: 'Last Battalion', seed: 42, difficulty: 'Regular', formation: 'Balanced' });
	try {
		const b = world.battle;
		const station = b.sectors[0];
		if (!station) throw new Error('Missing station');
		station.owner = 0;
		station.progress = 1;
		const tank = getUnit(b, 'tank');
		place(tank, station.x, station.z);
		tank.hp = 500;
		const lost = getUnit(b, 'hound');
		lost.hp = 0;
		advance(world, 1);
		expect(tank.hp).toBeGreaterThan(500);
		const repaired = tank.hp;
		place(getUnit(b, 'soldier', 1), station.x + 25, station.z);
		b.time = 54;
		advance(world, 1);
		expect(tank.hp).toBe(repaired);
		expect(getUnit(b, 'hound').hp).toBe(0);
		for (const u of b.units) if (u.team === 1 && u.kind !== 'turret') u.hp = 0;
		advance(world, 1);
		expect(b.winner).toBe(0);
	} finally {
		await world.dispose();
	}
});

test('a shot can skim the Red Mesa stack but still hits its wider footing and narrow body', function () {
	const terrain = createTerrain(redMesa);
	const base = terrain.ground(-466, 77);
	const shoot = function (offset: number, height: number) {
		return obstruction(terrain, { x: -466 - offset, y: base + height, z: 57 }, 0, 0, 40);
	};
	expect(shoot(17, 2)).toBe(Infinity);
	expect(shoot(17, 1.4)).toBeLessThan(.5);
	expect(shoot(14, 2)).toBeCloseTo(19.35 / 40, 4);
});

test('a rifleman can get around a tank wreck to a close move order on its far side', async function () {
	await exercise(function (world) {
		const { battle } = world;
		const soldier = getUnit(battle, 'soldier');
		const tank = getUnit(battle, 'tank');
		for (const u of battle.units) u.hp = 0;
		soldier.hp = specs.soldier.hp;
		place(tank, 0, 100);
		leaveWreck(tank);
		place(soldier, 0, 110);
		const point = { x: 0, z: 94.5 };
		world.issue([soldier.id], { type: 'move', point });
		let closest = Infinity;
		for (let i = 0; i < 600; i++) {
			advance(world, 1);
			closest = Math.min(closest, range(tank, soldier));
		}
		expect(closest).toBeGreaterThan(3);
		expect(range(soldier, point)).toBeLessThan(1);
	});
});

test('a heavy rig can start against a wreck and crush it, leaving only temporary debris', async function () {
	await exercise(function (world) {
		const { battle } = world;
		const heavy = getUnit(battle, 'bastion');
		const tank = getUnit(battle, 'tank');
		for (const u of battle.units) if (u !== heavy) u.hp = 0;
		place(tank, 0, 100);
		leaveWreck(tank);
		place(heavy, 0, 109.12);
		battle.pilot = heavy.id;
		advance(world, 2);
		expect(battle.terrain.wrecks[0]?.collapsedAt).toBeNull();
		battle.control.throttle = 1;
		advance(world, 60);
		expect(heavy.z).toBeLessThan(109);
		expect(battle.effects.filter(e => e.type === 'collapse' && e.unit === heavy.id)).toHaveLength(1);
		expect(battle.terrain.wrecks[0]?.integrity).toBe(0);
		advance(world, 600);
		expect(battle.terrain.wrecks.some(w => w.unit === tank)).toBe(false);
	});
});

test('the final cannon hit still screens a soldier behind the wreck while exposed troops take splash', async function () {
	await exercise(function (world) {
		const { battle } = world;
		const gun = getUnit(battle, 'tank');
		const hull = getUnit(battle, 'tank', 1);
		const [hidden, exposed] = battle.units.filter(u => u.kind === 'soldier' && u.team === 1);
		if (!hidden || !exposed) throw new Error('Missing riflemen');
		for (const u of battle.units) if (![hidden, exposed, gun].includes(u)) u.hp = 0;
		place(hull, 0, 100);
		hull.hull = 0;
		leaveWreck(hull);
		place(gun, 0, 125);
		place(hidden, 0, 94.9);
		place(exposed, 4, 106);
		for (const u of [hidden, exposed]) {
			u.order = { type: 'hold', point: { x: u.x, z: u.z } };
			u.cool = [10, 10];
		}
		battle.pilot = gun.id;
		gun.pitch = battle.control.pitch = Math.atan2(hull.y + 1.1 - sightOrigin(gun).y, 25);
		battle.control.fire[0] = true;
		advance(world, 15);
		const wreck = battle.terrain.wrecks[0];
		expect(wreck?.integrity).toBeGreaterThan(.4);
		expect(wreck?.integrity).toBeLessThan(.5);
		expect(exposed.hp).toBeLessThan(specs.soldier.hp);
		advance(world, 200);
		expect(wreck?.integrity).toBe(0);
		expect(hidden.hp).toBe(specs.soldier.hp);
		advance(world, 200);
		expect(hidden.hp).toBe(0);
	});
});
