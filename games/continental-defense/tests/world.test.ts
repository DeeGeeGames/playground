import { expect, test } from 'bun:test';
import { createSaveSlot } from '../../../shared/save-slot';
import { begin, issue, resume, save } from '../src/campaign';
import { adjacent, advance, destinations, duration, held, maxDefense, start, worldId, worldMission } from '../src/game';
import { continents, locations } from '../src/geography';

test('every continent combination connects the reserve to all sites and puts each region under attack', function () {
	for (let mask = 1; mask < 2 ** continents.length; mask++) {
		const selected = continents.filter((_, i) => mask & (1 << i));
		const mission = worldMission(selected, mask);
		const opening = start(mission);
		const active = new Set(selected.flatMap(locations));
		const reachable = new Set([mission.reserve]);
		for (const from of reachable) {
			for (const to of adjacent(mission, from)) reachable.add(to);
		}
		expect(reachable).toEqual(active);
		expect(mission.countries).toHaveLength(active.size);
		expect(held(opening)).toBe(mission.maximumHeld);
		expect(mission.minimumHeld).toBeLessThan(mission.maximumHeld);
		for (const attack of opening.attacks) expect(destinations(opening)).toContain(attack.to);
		for (const id of mission.protect) {
			expect(active.has(id)).toBe(true);
			expect(opening.infested).not.toContain(id);
		}

		// Hold every attack to observe the entire schedule without an early defeat.
		const levels = Object.fromEntries(mission.countries.map(id => [id, maxDefense]));
		let game = { ...opening, levels };
		for (let turn = 0; turn < duration; turn++) game = advance(game);
		expect(game.result).toBe('won');
		const hits = game.reports.flat();
		expect(hits.every(hit => adjacent(mission, hit.from).includes(hit.to))).toBe(true);
		for (const region of selected) expect(hits.some(hit => locations(region).includes(hit.to))).toBe(true);
	}
});

test('a save restores the same fronts, orders and undo and rejects routes or orders outside the selection', function () {
	const mission = worldMission(['Asia', 'Europe'], 42);
	expect(mission.id).toBe(worldId(['Europe', 'Asia']));
	expect(adjacent(mission, 'TR')).toContain('GR');
	expect(adjacent(worldMission(['Asia'], 42), 'TR')).not.toContain('GR');

	const [first, second] = mission.opening;
	const deployed = issue(begin(start(mission)), { type: 'move', id: first.to });
	const ready = issue(deployed, { type: 'build', id: second.to });
	const campaign = issue(ready, { type: 'hold' });
	const pending = issue(campaign, { type: 'build', id: first.to });
	const store = new Map<string, string>();
	const slot = createSaveSlot('test', () => ({
		getItem(key) { return store.get(key) ?? null; },
		setItem(key, value) { store.set(key, value); },
	}));
	slot.read();
	save(slot, pending, {}, 'muted', false, 100);
	expect(resume(JSON.parse(store.get('test') ?? 'null'))).toEqual(pending);

	const saved = { operation: mission.id, seed: 42, orders: [{ type: 'build', id: 'US' }] };
	expect(resume(saved)).toBeUndefined();
	expect(resume({ ...saved, operation: 'AT' })).toBeUndefined();
	expect(resume({ ...saved, operation: 'Asia+Asia', orders: [] })).toBeUndefined();
});
