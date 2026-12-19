import { expect, test } from 'bun:test';
import { createBattle, fire, gather, impacts, isBattle, meleeOptions, move, moves, mp, pass, salvo, sinks, strike, type Battle } from '../combat';
import { endHeat, hit } from '../combat-damage';
import type { Deployment, Objective } from '../model';

const deploy = function (id: string): Deployment {
	return {id, pilot:id, frame:'rook', loadout:['beam','beam'], condition:100, gunnery:2, piloting:4, portrait:0};
};
const duel = function (objective: Objective = 'destroy') {
	const b = createBattle({seed: 73, biome:'desert', objective, allies:[deploy('a')], enemies:[deploy('e')]});
	const [ally,enemy] = b.units;
	if (!ally || !enemy) throw new Error('Missing deployment');
	ally.x = 5;
	enemy.x = 8;
	return {b,ally,enemy};
};
const reload = function (b: Battle) {
	const restored: unknown = JSON.parse(JSON.stringify(b));
	if (!isBattle(restored)) throw new Error('Valid battle rejected on load');
	return restored;
};

test('a lethal volley still receives return fire, including after saving between declarations', function () {
	const {b} = duel();
	for (const u of b.units) {
		for (const p of Object.values(u.parts)) {
			p.armor = 0;
			p.structure = 1;
		}
	}
	pass(b);
	pass(b);
	const first = b.active;
	const second = first === 'a' ? 'e' : 'a';
	fire(b, second, [0]);
	expect(b.units.every(u => !u.dead)).toBeTrue();
	const restored = reload(b);
	fire(restored, first, [0]);
	fire(b, first, [0]);
	expect(restored).toEqual(b);
	expect(b.units.every(u => u.dead && u.kills === 1)).toBeTrue();
	expect(b.events.filter(e => e.kind === 'shot')).toHaveLength(2);
});

test('splitting fire spends each weapon once and applies the secondary modifier', function () {
	const b = createBattle({seed: 73, biome:'desert', objective:'destroy',
		allies:[deploy('a')], enemies:[deploy('e'),deploy('f')]});
	const [a,e,f] = b.units;
	if (!a || !e || !f) throw new Error('Missing deployment');
	a.x = 5;
	e.x = 7;
	f.x = 8;
	f.y = 4;
	for (let n = 0; n < 3; n++) pass(b);
	for (let n = 0; n < 2 && b.active !== a.id; n++) pass(b);
	salvo(b, [{target:e.id,indices:[0]}, {target:f.id,indices:[0,1]}]);
	for (let n = 0; n < 2 && b.phase === 'fire'; n++) pass(b);
	const events = b.events.filter(event => event.source === a.id && event.kind === 'shot');
	expect(events.map(event => event.target)).toEqual([e.id,f.id]);
	expect(events[0]?.text).toContain('/2+');
	expect(events[1]?.text).toContain('/3+');
});

test('rear fire through a severed arm hits the rear torso and leaves frontal armor intact', function () {
	const {b, ally, enemy} = duel();
	const {RA,RT} = ally.parts;
	const {armor, rear} = RT;
	hit(b, ally, enemy, 'RA', RA.armor + RA.structure + 1, true);
	expect(RA.structure).toBe(0);
	expect(ally.mounts[0]?.broken).toBeTrue();
	expect(RT.armor).toBe(armor);
	expect(RT.rear).toBe(rear - 1);
});

test('an impact reserves the charging unit through fire, then resolves in physical even when everyone passes', function () {
	const {b} = duel();
	pass(b);
	const attacker = b.units.find(u => u.id === b.active);
	if (!attacker) throw new Error('No active unit');
	const charge = impacts(b, attacker, 'walk')[0];
	if (!charge) throw new Error('Expected a clear charge lane');
	move(b, charge);
	expect(b.phase).toBe('fire');
	expect(b.queue).not.toContain(attacker.id);
	const restored = reload(b);
	for (let n = 0; n < 4 && restored.round === 1; n++) pass(restored);
	expect(restored.events.some(e => e.kind === 'strike' && e.source === attacker.id)).toBeTrue();
	expect(restored.impacts).toHaveLength(0);
});

test('the beacon must be held for consecutive full round endings', function () {
	const {b,ally} = duel('capture');
	const wait = function () {
		const turn = b.round;
		for (let n = 0; n < 6 && !b.result && turn === b.round; n++) pass(b);
	};
	ally.x = b.beacon.x;
	wait();
	expect(b.progress).toBe(1);
	ally.x--;
	wait();
	expect(b.progress).toBe(0);
	ally.x++;
	wait();
	expect(b.result).toBeNull();
	wait();
	expect(b.result).toBe('win');
});

test('a full shutdown advances through cooling rounds until an actual order is possible', function () {
	const {b} = duel();
	for (const u of b.units) u.heat = 70;
	for (let i = 0; i < 4; i++) pass(b);
	expect(b.round).toBeGreaterThan(2);
	const active = b.units.find(u => u.id === b.active);
	expect(active?.shutdown).toBeFalse();
	expect(isBattle(b)).toBeTrue();
});

test('losing a side torso removes its magazines and the detached arm before a reactor cookoff', function () {
	const b = createBattle({seed: 1, biome:'desert', objective:'destroy',
		allies:[{...deploy('a'), loadout:['beam', 'breach', 'beam', 'needle']}], enemies:[deploy('e')]});
	const [ally, enemy] = b.units;
	if (!ally || !enemy) throw new Error('Missing deployment');
	b.seed = 0;
	const torso = ally.parts.LT;
	hit(b, ally, enemy, 'LT', torso.armor + torso.structure);
	ally.heat = 50;
	endHeat(b, ally);
	expect(ally.dead).toBeFalse();
	expect(ally.mounts.every(m => m.ammo === 0)).toBeTrue();
});

test('both fists retain their separate damage and odds across a saved physical declaration', function () {
	const {b, enemy} = duel();
	enemy.x = 6;
	for (let n = 0; n < 4; n++) pass(b);
	const attacker = b.units.find(u => u.id === b.active);
	const defender = b.units.find(u => u.id !== b.active);
	if (!attacker || !defender) throw new Error('Missing attacker');
	attacker.parts.RA.crits.push('Arm');
	strike(b,defender.id,'punch');
	const restored = reload(b);
	expect(restored.orders.map(o => [o.arm, o.melee?.damage, o.melee?.needed])).toEqual([['LA',5,4],['RA',2,6]]);
	restored.seed = 0;
	pass(restored);
	expect(restored.events.filter(e => e.kind === 'strike').map(e => e.damage)).toEqual([5,2]);
});

test('a failed leg actuator affects both kicks, a foot changes only accuracy and a hip prevents them', function () {
	const {b, ally, enemy} = duel();
	enemy.x = 6;
	const kick = function () { return meleeOptions(b,ally,enemy).find(m => m.kind === 'kick'); };
	ally.parts.LL.crits.push('Leg');
	expect(kick()).toMatchObject({damage:5, needed:4});
	ally.parts.RL.crits.push('Leg', 'Foot');
	expect(kick()).toMatchObject({damage:2, needed:7});
	expect(mp(ally,'walk')).toBe(2);
	ally.parts.LL.crits.push('Hip');
	expect(kick()).toBeUndefined();
});

test('a failed ford stops the unit at the crossing and submerges leg equipment', function () {
	const {b} = duel();
	const u = b.units.find(t => t.id === b.active);
	if (!u) throw new Error('Missing mover');
	const dx = u.facing === 0 ? 1 : -1;
	const water = b.tiles.find(t => t.x === u.x + dx && t.y === u.y);
	if (!water) throw new Error('Missing crossing');
	water.terrain = 'water';
	water.height = -1;
	const to = moves(b,u,'walk').find(m => m.x === u.x + 2 * dx && m.y === u.y && m.facing === u.facing);
	if (!to) throw new Error('Expected a walk through the crossing');
	u.piloting = 12;
	b.seed = 0;
	move(b,to);
	expect(u.prone).toBeTrue();
	expect(u.x).toBe(water.x);
	u.prone = false;
	expect(mp(u,'jump',b)).toBe(3);
	expect(sinks(b,u)).toBe(15);
	u.parts.LL.crits.push('Sink');
	expect(sinks(b,u)).toBe(13);
});

test('a cookoff targets the strongest round first, even when another bin contains more total explosive power', function () {
	const b = createBattle({seed:1, biome:'desert', objective:'destroy',
		allies:[{...deploy('a'), frame:'anvil', loadout:['maul','breach']}], enemies:[deploy('e')]});
	const [ally] = b.units;
	const [maul, swarm] = ally?.mounts ?? [];
	if (!ally || !maul || !swarm) throw new Error('Missing magazines');
	maul.ammo = 1;
	ally.heat = 50;
	b.seed = 0;
	endHeat(b,ally);
	expect(ally.shutdown).toBeTrue();
	expect(ally.dead).toBeFalse();
	expect(maul.ammo).toBe(0);
	expect(swarm.ammo).toBe(15);
	expect(ally.injuries).toBe(2);
});

test('collecting a club spends the whole attack turn and a successful tree strike consumes it', function () {
	const {b, ally, enemy} = duel();
	enemy.x = ally.x + 1;
	const ground = b.tiles.find(t => t.x === ally.x && t.y === ally.y);
	if (!ground) throw new Error('Missing tile');
	ground.terrain = 'woods';
	ally.piloting = 2;
	pass(b);
	pass(b);
	if (b.active !== ally.id) pass(b);
	gather(b);
	expect(ally.club).toBe('tree');
	expect(b.queue).not.toContain(ally.id);
	for (let i = 0; i < 10 && !(b.round === 2 && b.phase === 'physical' && b.active === ally.id); i++) pass(b);
	const ready = reload(b);
	strike(ready, enemy.id, 'club');
	if (ready.phase === 'physical') pass(ready);
	expect(ready.events.some(e => e.kind === 'strike' && e.damage === 10)).toBeTrue();
	expect(ready.units.find(t => t.id === ally.id)?.club).toBeNull();
});
