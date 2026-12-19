import type { Battle, Chart, Coord, Enemy, Passage, Waters } from './rules';
import { bearing, distance, effect } from './towing';

const route: readonly Passage[] = [
	{
		name: 'Pilot Light', mode: 'clear', stages: 8, objective: 'Clear eight patrols',
		brief: 'Scouts are testing our route. Expect pincers and lines of skiffs. Cut across them on the return.',
	},
	{
		name: 'Lantern Ferry', mode: 'convoy', duration: 66, stages: 5, objective: 'Guard the ferry',
		hazard: 'torpedoes', interval: 17,
		brief: 'A ferry full of lamp oil needs a shield. Cut the long orange torpedoes from the outer channel.',
	},
	{
		name: 'Sunken Bells', mode: 'cargo', stages: 6, objective: 'Retrieve six bells',
		trapped: true,
		brief: 'Our divers marked six lost bells. Each recovery draws a shore gun. Hook the cases from a distance.',
	},
	{
		name: 'Gull Battery', mode: 'fort', stages: 7, objective: 'Raze the battery',
		mines: 6,
		brief: 'The guns sit outside a ring of mines. Break the ring, then meet the relief fleet in open water.',
	},
	{
		name: 'Tide Clock', mode: 'hold', duration: 74, stages: 8, objective: 'Hold for 74 seconds',
		accelerate: true,
		brief: 'Buy the pack boats time to cross the bar. Patrols arrive faster and faster as the tide turns.',
	},
	{
		name: 'Split Rock', mode: 'boss', stages: 6, objective: 'Sink Breaker',
		mines: 4, flagship: 'Breaker',
		brief: 'A dredger sealed the pass with mines. Bait her charge into the cliffs and hit her as she turns.',
	},
	{
		name: 'Brass Express', mode: 'convoy', duration: 72, stages: 6, objective: 'Escort the brass ship',
		mines: 3,
		brief: 'A brass shipment is running straight through a minefield. Go ahead of the ship and clear the lane.',
	},
	{
		name: 'Hot Cargo', mode: 'cargo', stages: 7, objective: 'Recover seven fuses',
		mines: 6, trapped: true,
		brief: 'Haul the fuses out of the mine belt. The shore guns now fire across each recovery site.',
	},
	{
		name: 'Headwind', mode: 'hold', duration: 80, stages: 8, objective: 'Hold for 80 seconds',
		hazard: 'torpedoes', interval: 10,
		brief: 'The shoals hide torpedo boats. Watch for their long, slow spreads while you keep the garrison busy.',
	},
	{
		name: 'Slag Run', mode: 'clear', stages: 9, objective: 'Break nine patrols',
		hazard: 'barrage', interval: 11,
		brief: 'The foundry guns are ranging in on your tug. Leave each red circle before the shells land.',
	},
	{
		name: 'Chain of Fire', mode: 'fort', stages: 8, objective: 'Sink the gun line',
		hazard: 'crossfire', interval: 14,
		brief: 'The battery signals two hidden torpedo boats. Stay behind cover when the salvos cross.',
	},
	{
		name: 'Queen of Rust', mode: 'boss', stages: 6, objective: 'Sink Ember Wing',
		hazard: 'barrage', interval: 14, flagship: 'Ember Wing',
		brief: 'Ember Wing is directing the coastal artillery. Keep moving through her torpedoes and circling skiffs.',
	},
	{
		name: 'Sounding Line', mode: 'cargo', stages: 7, objective: 'Salvage seven probes',
		trapped: true, hazard: 'torpedoes', interval: 13,
		brief: 'Torpedoes sweep the survey line. Snag the probes, then clear the artillery marks at each wreck.',
	},
	{
		name: 'Night Shift', mode: 'clear', stages: 10, objective: 'Break ten patrols',
		hazard: 'crossfire', interval: 12, mines: 8,
		brief: 'Make a path for the night fleet. Use the gaps between the mines to sidestep crossing salvos.',
	},
	{
		name: 'Last Ferry', mode: 'convoy', duration: 78, stages: 7, objective: 'Protect the last ferry',
		mines: 3, hazard: 'torpedoes', interval: 14,
		brief: 'The last workers are leaving the locks. Clear the mines and stop incoming torpedoes with the chain.',
	},
	{
		name: 'The Black Squall', mode: 'hold', duration: 90, stages: 10, objective: 'Last 90 seconds',
		hazard: 'squall', interval: 11, accelerate: true,
		brief: 'The fleet is closing in. Survive the accelerating waves as shore guns and torpedo boats take turns.',
	},
	{
		name: 'Cast Iron', mode: 'fort', stages: 9, objective: 'Break the sea wall',
		mines: 8, hazard: 'barrage', interval: 12,
		brief: 'Breach the outer guns. Watch the mine belt and dodge the rows of shells falling across the harbor.',
	},
	{
		name: 'King Tide', mode: 'boss', stages: 7, objective: 'Sink Sovereign',
		hazard: 'squall', interval: 12, flagship: 'Sovereign',
		brief: 'One fortress stands between you and home. Slip the guns and torpedoes and put Sovereign under.',
	},
];

type Spawn = readonly [Enemy, number, number];
const polar = function (angle: number, radius: number): Coord {
	return [Math.cos(angle) * radius, Math.sin(angle) * radius];
};
const circle = Math.PI * 2;

// Chart generation is isolated from combat timing. Replaying a route from its
// seed reproduces the same island gaps, recovery sites, patrols and fire lanes.
export const makeHaulChart = function (seed: number, leg: number): Chart {
	const spec = route[leg];
	if (!spec) throw new RangeError('Unknown Long Haul leg');
	let state = (seed ^ Math.imul(leg + 1, 0x9e3779b9)) >>> 0;
	const roll = function () {
		state = (Math.imul(1664525, state) + 1013904223) >>> 0;
		return state / 4294967296;
	};
	const region = Math.floor(leg / 6);
	const angle = roll() * circle;
	const side = roll() < 0.5 ? 1 : -1;
	const escort = spec.mode === 'convoy';
	const islandCount = escort ? 6 : 4 + Math.floor(roll() * 3);
	const islands = Array.from({ length: islandCount }, function (_, i): [number, number, number] {
		const [x, y] = escort ? [(i % 3 - 1) * 16 + roll() * 6 - 3, (i < 3 ? -1 : 1) * (10.5 + roll() * 4.5)]
			: polar(angle + i / islandCount * circle + roll() * 0.2, 15 + roll() * 2);
		return [x, y, 2.75 + roll() * 1.2];
	});
	const mines = Array.from({ length: spec.mines ?? 0 }, function (_, i): Coord {
		if (escort) return [-9 + i * 14 + roll() * 2, 0];
		// Leave the tug's southern starting position open.
		return polar(Math.PI / 2 + (i + 1) * circle / ((spec.mines ?? 0) + 1) + (roll() - 0.5) * 0.25, 9);
	});
	const pickups = Array.from({ length: spec.mode === 'cargo' ? spec.stages : 0 }, function (_, i) {
		return polar(angle + i * side * 2.4, 24);
	});
	const towers = 4 + region;
	const waves = Array.from({ length: spec.stages }, function (_, wave): Spawn[] {
		if (spec.mode === 'fort' && wave === 0) {
			return Array.from({ length: towers }, function (_, i): Spawn {
				return ['tower', ...polar(angle + i * circle / towers, 23)];
			});
		}
		if (spec.mode === 'boss' && wave === spec.stages - 1) {
			const boss = region === 0 ? 'dredger' : region === 1 ? 'carrier' : 'citadel';
			return [[boss, 0, -8], ['skiff', -9, 0], ['skiff', 9, 0]];
		}
		const front = roll() * circle;
		if (escort) {
			const x = -20 + wave / spec.stages * 40;
			const y = (wave % 2 ? side : -side) * (15 + roll() * 4);
			const ambush: Spawn[] = [['skiff', x + 4, y], [wave % 2 ? 'ram' : 'gunner', x, -y]];
			if (wave % 2 || region > 0) ambush.push(['gunner', x + 7, -y * 0.5]);
			return ambush;
		}
		if (spec.mode === 'fort' && wave <= towers - 1) {
			return [['gunner', ...polar(front, 23)], [wave % 2 ? 'ram' : 'skiff', ...polar(front + Math.PI, 23)]];
		}
		// Arc formations can be swept with a single charged return. A split
		// formation trades that opportunity for a clear path between the wings.
		const split = roll() < 0.55;
		const count = spec.mode === 'hold' ? 3 : 4 + Number(roll() < 0.4);
		const lead: Enemy = wave === 0 ? 'gunner' : roll() < 0.4 ? 'mortar' : 'ram';
		return Array.from({ length: count }, function (_, i): Spawn {
			const flank = split && i >= 2 ? Math.PI : 0;
			const kind = i === 0 ? lead : i === 1 || roll() < 0.48 ? 'gunner' : 'skiff';
			return [kind, ...polar(front + flank + side * i * 0.42, 22 + roll() * 3)];
		});
	});
	return {
		name: spec.name, brief: spec.brief, objective: spec.objective, par: 0, mode: spec.mode,
		waters: { ...spec, region, angle }, islands, waves, mines, pickups,
		exit: escort ? [26, 0] : polar(angle + Math.PI, 25),
	};
};

const shoreBattery = function (b: Battle, angle: number) {
	const [ox, oy] = polar(angle, 29);
	if (distance(b.ship, { x: ox, y: oy }) < 15) angle += Math.PI;
	for (let i = -1; i <= 1; i++) {
		const [x, y] = polar(angle + i * 0.25, 29);
		const aim = bearing({ x, y }, b.ship);
		b.shots.push({ kind: 'torpedo', x, y, vx: Math.cos(aim) * 8, vy: Math.sin(aim) * 8, radius: 0.47 });
		if (i === 0) effect(b, 'gun', { x, y });
	}
};

export const shoreFire = function (b: Battle, waters: Waters) {
	if (!waters.interval || b.time < b.nextHazard || b.exit) return;
	const turn = Math.round(b.nextHazard / waters.interval);
	const angle = waters.angle + turn * 2.4;
	b.nextHazard += waters.interval;
	if (waters.hazard === 'barrage' || (waters.hazard === 'squall' && turn % 2)) {
		for (let i = -1; i <= 1; i++) {
			const [x, y] = polar(angle, i * 5);
			b.warnings.push({ x: b.ship.x + x, y: b.ship.y + y, radius: 3.1, progress: 0 });
		}
		effect(b, 'alarm', b.ship);
	} else {
		shoreBattery(b, angle);
		if (waters.hazard === 'crossfire') shoreBattery(b, angle + Math.PI / 2);
	}
};
