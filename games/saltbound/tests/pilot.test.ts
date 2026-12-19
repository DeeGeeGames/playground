import { expect, test } from 'bun:test';
import { chapter, drill } from '../campaign';
import { decide, logbook, newCareer, pending } from '../career';
import { createSim, idleInput, stepSim } from '../sim';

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
	for (let i = 0; i < 5; i++) stepSim(sim, { ...input, throttle: 1 }, 0.1);
	const speed = sim.throttle;
	const previous = sim.player.z;
	stepSim(sim, { ...input, dx: Math.PI / 2 }, 0.1);
	expect(sim.throttle).toBe(speed);
	expect(sim.player.z).toBeLessThan(previous);
	expect(sim.player.hull).toBe(0);
	expect(sim.player.yaw).toBeCloseTo(Math.PI / 2);
	stepSim(sim, { ...input, align: true, brake: true }, 0.1);
	for (let i = 0; i < 16; i++) stepSim(sim, input, 0.1);
	expect(sim.player.hull).toBeCloseTo(sim.player.yaw);
	expect(sim.player.speed).toBe(0);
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
