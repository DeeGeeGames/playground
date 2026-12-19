import { expect, test } from 'bun:test';
import { chapter, drill } from '../campaign';
import { decide, logbook, newCareer, pending } from '../career';
import { angle } from '../field';
import { createSim, idleInput, stepSim } from '../sim';
import type { Input, Sim } from '../types';

const run = function (sim: Sim, seconds: number, controls: Partial<Input> = {}, fps = 60) {
	const input = { ...idleInput(), ...controls };
	for (let i = 0; i < Math.round(seconds * fps); i++) stepSim(sim, input, 1 / fps);
};

test('a stale tab cannot reverse a campaign choice or pay its salvage bonus twice', function () {
	let value: string | null = null;
	const store = function () {
		return {
			getItem: () => value,
			setItem: function (_key: string, next: string) {
				value = next;
			},
		};
	};
	const session = logbook(store);
	session.data.campaign = { ...newCareer(), index: 5, path: [true] };
	session.save();
	const other = logbook(store);
	const restored = logbook(store);
	const current = restored.data.campaign;
	if (!current) throw new Error('Missing saved campaign');
	expect(pending(current)).toBeDefined();
	decide(current, false);
	restored.save();
	other.data.settings.music = 0;
	other.save();
	const latest = logbook(store).data.campaign;
	if (!latest) throw new Error('Missing campaign after choice');
	expect(pending(latest)).toBeUndefined();
	expect(latest.scrap).toBe(5);
	expect(chapter(latest.index, latest.path).title).toBe('Silent running');
});

test('a pilot can keep moving, turn the torso independently, align the legs, and brake', function () {
	const sim = createSim(drill(), newCareer().fit);
	const input = idleInput();
	run(sim, .5, { throttle: 1 });
	const speed = sim.throttle;
	const previous = sim.player.z;
	stepSim(sim, { ...input, dx: Math.PI / 2 }, 0.1);
	expect(sim.throttle).toBe(speed);
	expect(sim.player.z).toBeLessThan(previous);
	expect(sim.player.hull).toBe(0);
	// The arm can lead a turn, but a mouse flick cannot teleport either
	// bearing or erase the remaining travel when the mouse stops moving.
	expect(sim.torsoYaw).toBeGreaterThan(0);
	expect(sim.player.yaw).toBeGreaterThan(sim.torsoYaw);
	expect(sim.player.yaw).toBeLessThan(.05);
	run(sim, .9);
	expect(sim.torsoYaw).toBeGreaterThan(.7);
	expect(sim.player.yaw).toBeLessThan(1.1);
	run(sim, 1);
	expect(sim.torsoYaw).toBeCloseTo(Math.PI / 2);
	expect(sim.player.yaw).toBeCloseTo(Math.PI / 2);
	expect(sim.player.hull).toBe(0);
	stepSim(sim, { ...input, align: true, brake: true }, 0.1);
	expect(sim.player.speed).toBeGreaterThan(0);
	run(sim, 2.5);
	expect(sim.player.hull).toBeCloseTo(sim.player.yaw);
	expect(sim.player.speed).toBe(0);
});

test('a fine adjustment winds up on both axes and settles precisely, including with fixed arms', function () {
	for (const lockArms of [false, true]) {
		const sim = createSim(drill(), newCareer().fit);
		stepSim(sim, { ...idleInput(), dx: .05, dy: .04, lockArms }, .05);
		expect(sim.torsoYaw).toBeGreaterThan(0);
		expect(sim.torsoPitch).toBeGreaterThan(0);
		expect(sim.player.yaw).toBeLessThan(.015);
		expect(sim.player.pitch).toBeLessThan(.015);
		if (lockArms) {
			expect(sim.player.yaw).toBe(sim.torsoYaw);
			expect(sim.player.pitch).toBe(sim.torsoPitch);
		} else {
			expect(sim.player.yaw).toBeGreaterThan(sim.torsoYaw);
			expect(sim.player.pitch).toBeGreaterThan(sim.torsoPitch);
		}
		run(sim, .4, { lockArms });
		expect(sim.player.yaw).toBeCloseTo(.05, 6);
		expect(sim.player.pitch).toBeCloseTo(.04, 6);
		expect(sim.torsoYaw).toBeCloseTo(.05, 6);
		expect(sim.torsoPitch).toBeCloseTo(.04, 6);
	}
});

test('turning back under load brakes the arms, torso and legs before they reverse', function () {
	const sim = createSim(drill(), newCareer().fit);
	stepSim(sim, { ...idleInput(), dx: 1, steer: 1 }, .1);
	run(sim, .4, { steer: 1 });
	const { torsoYaw, player: { yaw, hull } } = sim;
	stepSim(sim, { ...idleInput(), dx: -1.5, steer: -1 }, .05);
	expect(sim.player.yaw).toBeGreaterThan(yaw);
	expect(sim.torsoYaw).toBeGreaterThan(torsoYaw);
	expect(sim.player.hull).toBeGreaterThan(hull);
	run(sim, .8, { steer: -1 });
	expect(sim.player.yaw).toBeLessThan(yaw);
	expect(sim.torsoYaw).toBeLessThan(torsoYaw);
	expect(sim.player.hull).toBeLessThan(hull);
});

test('a sustained stick sweep has bounded follow-through even at high sensitivity', function () {
	for (const fps of [20, 60, 120]) {
		const sim = createSim(drill(), newCareer().fit);
		run(sim, 1, { device: 'pad', lookX: 1.8 }, fps);
		const release = sim.torsoYaw;
		expect(release).toBeGreaterThan(.8);
		expect(release).toBeLessThan(.9);
		run(sim, .4, {}, fps);
		expect(sim.torsoYaw).toBeGreaterThan(release);
		expect(sim.torsoYaw - release).toBeLessThan(.22);
		expect(sim.player.yaw).toBeCloseTo(sim.torsoYaw, 6);
		expect(sim.torsoYaw).toBeCloseTo(sim.sightYaw, 6);
	}
});

test('reversing the stick mid-sweep keeps the same momentum across frame rates', function () {
	const reverse = function (fps: number) {
		const sim = createSim(drill(), newCareer().fit);
		run(sim, 1, { device: 'pad', lookX: 1 }, fps);
		run(sim, .5, { device: 'pad', lookX: -1 }, fps);
		return sim;
	};
	const reference = reverse(120);
	for (const fps of [20, 40, 60]) {
		const sim = reverse(fps);
		expect(Math.abs(sim.torsoYaw - reference.torsoYaw)).toBeLessThan(.02);
		expect(Math.abs(sim.player.yaw - reference.player.yaw)).toBeLessThan(.02);
	}
});

test('heavier frames take longer to get moving, turn and bring the guns around', function () {
	let previous = { speed: 6, hull: .4, torso: .6, arm: .7 };
	for (const frame of ['light', 'medium', 'heavy'] as const) {
		const sim = createSim(drill(), { ...newCareer().fit, frame });
		run(sim, .5, { holdThrottle: true, throttle: 1, steer: 1, lookX: 1 });
		const { speed, hull, yaw } = sim.player;
		expect(speed).toBeLessThan(previous.speed);
		expect(hull).toBeLessThan(previous.hull);
		expect(sim.torsoYaw).toBeLessThan(previous.torso);
		expect(yaw).toBeLessThan(previous.arm);
		previous = { speed, hull, torso: sim.torsoYaw, arm: yaw };
		run(sim, .1, { brake: true });
		expect(sim.player.speed).toBeGreaterThan(0);
		run(sim, .5, { brake: true });
		expect(sim.player.speed).toBe(0);
	}
});

test('a clear view from the cockpit does not let the left barrel shoot through cover', function () {
	const site = drill();
	const sim = createSim(
		{
			...site,
			buildings: [{ x: -5, z: 222, w: 6, h: 14, d: 5 }],
			stages: [{ kind: 'clear', label: 'Test', x: 0, z: 100, wave: [{ kind: 'heavy', x: 0, z: 100 }] }],
		},
		{ ...newCareer().fit, guns: ['railgun', 'railgun'] }
	);
	stepSim(sim, idleInput(), 0.04);
	expect(sim.mounts[0].warning).toBe('BLOCKED');
	expect(sim.mounts[1].warning).toBeNull();
	stepSim(sim, { ...idleInput(), primary: true }, 0.04);
	expect(sim.target?.kind).toBe('heavy');
	expect(sim.damage).toBe(0);
	stepSim(sim, { ...idleInput(), secondary: true }, 0.04);
	expect(sim.damage).toBeGreaterThan(0);
});

test('traverse across north discards excess travel at the stop and recenters without steering', function () {
	const site = drill();
	const start = { ...site.start, yaw: Math.PI - .05 };
	const sim = createSim({ ...site, start }, { ...newCareer().fit, frame: 'heavy' });
	const input = idleInput();
	run(sim, 2.5, { lookX: 1 });
	const limit = sim.torsoYaw;
	expect(limit).toBeLessThan(-Math.PI / 2);
	expect(limit).toBeGreaterThan(-Math.PI);
	stepSim(sim, { ...input, dx: 2.4 }, .016);
	expect(sim.player.yaw).toBeCloseTo(limit);
	stepSim(sim, { ...input, dx: -.05 }, .02);
	expect(sim.player.yaw).toBeLessThan(limit);
	stepSim(sim, { ...input, center: true }, .02);
	run(sim, 2.5);
	expect(sim.torsoYaw).toBeCloseTo(start.yaw);
	expect(sim.player.yaw).toBeCloseTo(start.yaw);
	expect(sim.player.hull).toBeCloseTo(start.yaw);
});

test('the arms and torso can leave the twist stop while the legs keep turning', function () {
	const sim = createSim(drill(), newCareer().fit);
	run(sim, 3, { steer: -1 });
	const limit = angle(sim.torsoYaw - sim.player.hull);
	expect(limit).toBeGreaterThan(1.6);
	stepSim(sim, { ...idleInput(), center: true, steer: -1 }, .05);
	run(sim, 1, { steer: -1 });
	const twist = angle(sim.torsoYaw - sim.player.hull);
	expect(twist).toBeLessThan(limit - .1);
	expect(angle(sim.player.yaw - sim.player.hull)).toBeLessThan(twist);
	run(sim, 2.5);
	expect(sim.torsoYaw).toBeCloseTo(sim.player.hull);
	expect(sim.player.yaw).toBeCloseTo(sim.player.hull);
});

test('a single alignment tap follows a simultaneous sight change across frame rates', function () {
	for (const rate of [20, 60, 120]) {
		const sim = createSim(drill(), newCareer().fit);
		const input = idleInput();
		stepSim(sim, { ...input, dx: 1, align: true }, 1 / rate);
		run(sim, 2, {}, rate);
		expect(sim.player.hull).toBeCloseTo(1);
		expect(sim.torsoYaw).toBeCloseTo(1);
	}
});
