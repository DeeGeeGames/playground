import { expect, test } from 'bun:test';
import { rocketSpec } from '../arsenal';
import { newCareer } from '../career';
import { trace, visible } from '../field';
import { createSim, idleInput, stepSim, weapons } from '../sim';
import type { FireMode, Gun, Input, Sim } from '../types';

const practice = function (gun: Gun, mode: FireMode = 'split', range = 140) {
	return createSim({
		training: true, size: 500, start: { x: 0, z: 0, yaw: 0 }, buildings: [],
		stages: [{ kind: 'clear', label: 'Test range', x: 0, z: -range, wave: [{ kind: 'boss', x: 0, z: -range }] }],
	}, { ...newCareer().fit, guns: [gun, gun], fireMode: mode });
};

const run = function (sim: Sim, seconds: number, buttons: Partial<Input> = {}, fps = 60) {
	const input = { ...idleInput(), ...buttons };
	for (let i = 0; i < Math.round(seconds * fps); i++) stepSim(sim, input, 1 / fps);
};

test('a shot can reach a wall face, but cover wins a shared hit with a unit', function () {
	const sim = practice('laser');
	const unit = { ...sim.player, x: 69, z: 116, radius: 4, team: 'hostile' as const };
	sim.units = [sim.player, unit];
	const from = { x: -186.6, y: 6, z: 120 };
	const to = { x: 94, y: 6, z: 120 };
	expect(trace(sim, sim.player, from, to).target).toBe(unit);
	sim.mission.buildings = [{ x: 76.5, z: 127.5, w: 23, d: 15, h: 20 }];
	const hit = trace(sim, sim.player, from, to);
	expect(hit.blocked).toBe(true);
	expect(hit.target).toBeNull();
	const start = { x: -190.9, y: 6, z: 127.5 };
	const face = { ...start, x: 65 };
	expect(visible(sim, start, face)).toBe(true);
	expect(trace(sim, sim.player, start, face).blocked).toBe(false);
});

test('a laser tap spends one charge across the sweep, and venting cuts power to an active burn', function () {
	for (const fps of [15, 60, 120]) {
		const sim = practice('laser');
		stepSim(sim, { ...idleInput(), primary: true }, 1 / fps);
		expect(sim.damage).toBeLessThan(weapons.laser.damage);
		run(sim, .6, {}, fps);
		expect(sim.damage).toBeCloseTo(weapons.laser.damage);
		expect(sim.hits).toBe(1);
	}
	const cut = practice('laser');
	run(cut, .15, { primary: true });
	const initial = cut.damage;
	run(cut, .5, { vent: true });
	expect(cut.damage).toBe(initial);
	expect(cut.shutdown).toBe(false);
});

test('chain fire spaces identical rail shots, while a linked volley can stall the rig until restart', function () {
	const chain = practice('railgun', 'chain');
	run(chain, 1, { secondary: true });
	expect(chain.shots).toBe(1);
	run(chain, .3, { secondary: true });
	expect(chain.shots).toBe(2);
	const linked = practice('railgun', 'linked');
	linked.heat = 85;
	run(linked, .1, { primary: true });
	expect(linked.shots).toBe(2);
	expect(linked.shutdown).toBe(true);
	run(linked, 2.9, { primary: true, steer: 1, throttle: 1, vent: true });
	expect(linked.shots).toBe(2);
	expect(linked.player.speed).toBe(0);
	expect(linked.player.hull).toBe(0);
	run(linked, .5, { primary: true, throttle: 1 });
	expect(linked.shutdown).toBe(false);
	expect(linked.shots).toBe(4);
	expect(linked.player.speed).toBeGreaterThan(0);
});

test('rotary rounds need spin-up and flight time, exhausted feeds leave a working salvage laser', function () {
	const sim = practice('rotary');
	sim.mounts[0].ammo = 1;
	sim.mounts[1].ammo = 0;
	run(sim, .2, { primary: true });
	expect(sim.shots).toBe(0);
	run(sim, .2, { primary: true });
	expect(sim.shots).toBe(1);
	expect(sim.damage).toBe(0);
	run(sim, 1, { secondary: true });
	expect(sim.hits).toBe(1);
	expect(sim.shots).toBe(1);
	const first = sim.damage;
	run(sim, 2, { primary: true });
	expect(sim.damage - first).toBeCloseTo(weapons.laser.damage / 2);
	// The last round was airborne when the mount switched weapons.
	expect(sim.gunnery.get('rotary')).toEqual({ shots: 1, hits: 1, damage: first });
	expect(sim.gunnery.get('laser')).toEqual({ shots: 1, hits: 1, damage: weapons.laser.damage / 2 });
});

test('the missile rack rejects close targets and a tapped lock commits one full salvo after slewing away', function () {
	const close = practice('laser', 'split', 30);
	run(close, 2, { missiles: true });
	expect(close.shots).toBe(0);
	expect(close.mounts[2].warning).toBe('MIN RNG');
	const sim = practice('laser');
	run(sim, 1);
	expect(sim.lock).toBe(1);
	stepSim(sim, { ...idleInput(), missiles: true }, .025);
	expect(sim.shots).toBe(1);
	run(sim, 2, { lookX: 1 });
	expect(sim.shots).toBe(3);
	expect(sim.hits).toBe(3);
	expect(sim.mounts[2].ammo).toBe(weapons.missiles.ammo - 1);
	expect(sim.lock).toBe(0);
});

test('unguided rockets fire on the torso bearing without a lock, spread in flight and expire at short range', function () {
	const make = function (range: number) {
		const { mission, loadout } = practice('laser', 'split', range);
		return createSim(mission, { ...loadout, rack: 'rockets' });
	};
	const sim = make(30);
	// Fire mid-turn, once the arm has built up a lead over the pod.
	stepSim(sim, { ...idleInput(), dx: .7 }, .01);
	run(sim, .3);
	stepSim(sim, { ...idleInput(), missiles: true }, .01);
	expect(sim.lock).toBe(0);
	expect(sim.projectiles).toHaveLength(1);
	const first = sim.projectiles[0];
	if (!first) throw new Error('No rocket in flight');
	const lead = sim.player.yaw - sim.torsoYaw;
	expect(lead).toBeGreaterThan(.08);
	expect(Math.abs(Math.atan2(first.vx, -first.vz) - sim.torsoYaw)).toBeLessThan(lead / 2);
	run(sim, .5);
	expect(sim.shots).toBe(6);
	expect(sim.damage).toBeGreaterThan(0);
	expect(sim.mounts[2].ammo).toBe(rocketSpec.ammo - 1);

	const far = make(220);
	run(far, .35, { missiles: true });
	expect(far.mounts[2].warning).toBe('RANGE');
	expect(new Set(far.projectiles.map((p) => p.vx)).size).toBe(6);
	run(far, 1);
	expect(far.projectiles).toHaveLength(0);
	expect(far.damage).toBe(0);
});
