import ECSpresso from 'ecspresso';
import { Vector2 } from 'three';
import type { SoundCue } from './audio';
import { clamp, craft, createSight, entry, fly, lane, pass, route, type Ground } from './flight';

export const step = 1 / 60;
export const duration = 120;
export const traceLength = 2;
export const delay = 2;
export const strikeInterval = 0.09;
export const recharge = { missile: 4, bomb: 7, barrage: 8 };
type Payload = keyof typeof recharge;
type Weapon = Payload | 'primary' | 'shoulder';
export interface Runner extends Ground {
	readonly seed: number;
	readonly lane: number;
	readonly speed: number;
	readonly rush: boolean;
}

export interface Burst extends Ground {
	kind: Weapon | 'kill' | 'breach';
	time: number;
}

export interface Launch {
	kind: 'missile' | 'bomb';
	origin: Ground;
	point: Ground;
	time: number;
	hit: number;
	side: number;
}

export interface Sweep {
	start: number;
	sampled: number;
	armed: number;
	incoming: boolean;
	points: Ground[];
	next: number;
}

const turret = function (side: number) {
	return { side, last: -1, point: { x: side * 12, z: pass } };
};

const createBattle = function () {
	const state: { sweep: Sweep | null; outcome: 'won' | 'lost' | null } = { sweep: null, outcome: null };
	return {
		ship: craft(), move: new Vector2(), boost: false, aim: new Vector2(), nudge: new Vector2(), target: { x: 0, z: pass + 7 },
		time: 0, tick: 0, kills: 0, lastKill: -1, lastBreach: -1, integrity: 100, danger: entry,
		...state,
		nextSpawn: 0, turrets: [turret(-1), turret(1)],
		ready: { missile: 0, bomb: 0, barrage: 0 },
		missile: false, bomb: false,
		launches: new Array<Launch>(), bursts: new Array<Burst>(),
	};
};
export type Battle = ReturnType<typeof createBattle>;
type Cue = (kind: SoundCue, pan: number) => void;
type Enemy = { id: number; components: { runner: Runner } };

const position = function (runner: Runner) {
	const offset = Math.sin(runner.z * 0.19 + runner.seed) * 1.35;
	runner.x = runner.lane * (lane(runner.z) - 1.5) + offset;
};
const spawn = function (random: () => number, time: number, z: number): Runner {
	const rush = random() < 0.13 + 0.12 * time / duration;
	const side = Math.sin(time * 0.89) < 0 ? -1 : 1;
	const runner = {
		x: 0, z, rush, seed: random() * 100,
		lane: rush ? side * (0.69 + random() * 0.31) : random() * 2 - 1,
		speed: (8.2 + random() * 3.2 + time * 0.02) * (rush ? 1.46 : 1),
	};
	position(runner);
	return runner;
};

const distance2 = function (a: Ground, b: Ground) {
	return (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
};

const burst = function (battle: Battle, kind: Burst['kind'], point: Ground) {
	battle.bursts.push({ kind, x: point.x, z: point.z, time: battle.time });
};

interface Hit { kind: Weapon; point: Ground; radius: number }

const arm = function (sweep: Sweep, time: number, point: Ground, cue: Cue) {
	sweep.points.push(point);
	sweep.armed = time;
	cue('armed', 0);
};

const trace = function (battle: Battle, hits: Hit[], cue: Cue) {
	const { target, time, sweep } = battle;
	if (!sweep) return;
	if (sweep.armed === Infinity) {
		if (time - sweep.start >= traceLength) arm(sweep, time, target, cue);
		else {
			const last = sweep.points.at(-1);
			const interval = last && distance2(last, target) > 64 ? 0.05 : strikeInterval;
			if (time - sweep.sampled >= interval) {
				sweep.points.push(target);
				sweep.sampled = time;
			}
		}
		return;
	}
	const first = sweep.armed + delay;
	if (!sweep.incoming && time >= first - 0.5) {
		cue('incoming', 0);
		sweep.incoming = true;
	}
	const point = sweep.points[sweep.next];
	if (!point || time < first + sweep.next * strikeInterval) return;
	hits.push({ kind: 'barrage', point, radius: 10 });
	cue('barrage', point.x / 52);
	if (++sweep.next === sweep.points.length) battle.sweep = null;
};

const launch = function (battle: Battle, kind: 'missile' | 'bomb', enemies: readonly Enemy[]) {
	const { time, ship, target } = battle;
	if (!battle[kind]) return;
	battle[kind] = false;
	if (time < battle.ready[kind]) return;
	battle.ready[kind] = time + recharge[kind];
	const run = kind === 'bomb';
	const angle = Math.atan2(target.x - ship.x, ship.z - target.z);
	for (let i = 0; i < (run ? 10 : 12); i++) {
		const side = i % 2 ? 1 : -1;
		const forward = 6 + i * 7;
		const point = run ? {
			x: ship.x + Math.sin(angle) * forward, z: ship.z - Math.cos(angle) * forward,
		} : {
			x: target.x + ((i % 4) - 1.5) * 8, z: target.z + (Math.floor(i / 4) - 1) * 9,
		};
		if (!run) {
			let nearest = 9 ** 2;
			let lock: Runner | undefined;
			for (const { components: { runner } } of enemies) {
				const d = distance2(point, runner);
				if (d < nearest) {
					nearest = d;
					lock = runner;
				}
			}
			if (lock) {
				point.x = lock.x;
				point.z = Math.min(route, lock.z + lock.speed * (0.56 + i * 0.055));
			}
		}
		const start = time + i * (run ? 0.086 : 0.055);
		battle.launches.push({
			kind, origin: { x: ship.x + side * (run ? 1 : 5), z: ship.z }, point, side,
			time: start, hit: start + (run ? 0.47 : 0.56),
		});
	}
};

const layers = function (battle: Battle, enemies: readonly Enemy[], hits: Hit[], cue: Cue) {
	const { time, ship } = battle;
	for (const turret of battle.turrets) {
		if (time - turret.last < 0.15) continue;
		let leader: Runner | undefined;
		for (const { components: { runner } } of enemies) {
			if ((runner.x - ship.x) * turret.side < 0 || runner.z > ship.z + 5) continue;
			if ((!leader || runner.z > leader.z) && distance2(runner, ship) < 75 ** 2) leader = runner;
		}
		if (!leader) continue;
		turret.last = time;
		turret.point = { x: leader.x, z: leader.z };
		hits.push({ kind: 'shoulder', point: turret.point, radius: 2.9 });
		cue('shoulder', turret.side * 0.68);
	}
	launch(battle, 'missile', enemies);
	launch(battle, 'bomb', enemies);
	battle.launches = battle.launches.filter(function (shot) {
		if (shot.time <= time + 1e-8 && time - shot.time < step - 1e-8) {
			shot.origin.x = ship.x + shot.side * (shot.kind === 'bomb' ? 1 : 5);
			shot.origin.z = ship.z;
			cue(shot.kind, shot.side * 0.55);
		}
		if (time < shot.hit) return true;
		hits.push({ kind: shot.kind, point: shot.point, radius: shot.kind === 'bomb' ? 9 : 6 });
		cue('impact', shot.point.x / 55);
		return false;
	});
	trace(battle, hits, cue);
};

const advance = function (battle: Battle, enemies: readonly Enemy[], previous: Ground, cue: Cue, remove: (id: number) => void) {
	const { target, time, ship } = battle;
	const hits: Hit[] = [];
	layers(battle, enemies, hits, cue);
	for (const hit of hits) burst(battle, hit.kind, hit.point);
	if (battle.tick % 3 === 0) burst(battle, 'primary', target);
	// Sweep the complete segment between successive sights. A fast pass
	// through a crowd must cut a lane even at a low render frame rate.
	const dx = target.x - previous.x;
	const dz = target.z - previous.z;
	const length2 = dx * dx + dz * dz;
	const radius2 = clamp(7.2 - (ship.z - target.z) * 0.032, 3.1, 6.4) ** 2;
	battle.danger = entry;
	for (const { id, components: { runner } } of enemies) {
		runner.z += step * runner.speed;
		position(runner);
		const x = runner.x - previous.x;
		const z = runner.z - previous.z;
		const along = length2 ? clamp((x * dx + z * dz) / length2, 0, 1) : 0;
		let dead = (x - dx * along) ** 2 + (z - dz * along) ** 2 < radius2;
		for (const hit of hits) {
			if (distance2(hit.point, runner) < hit.radius ** 2) {
				dead = true;
				break;
			}
		}
		if (dead) {
			burst(battle, 'kill', runner);
			battle.kills++;
			battle.lastKill = time;
			remove(id);
		} else if (runner.z >= route) {
			if (time !== battle.lastBreach) cue('breach', runner.x / 55);
			battle.lastBreach = time;
			battle.integrity = Math.max(0, battle.integrity - 0.034);
			burst(battle, 'breach', runner);
			remove(id);
		} else battle.danger = Math.max(battle.danger, runner.z);
	}
};

const screen = { initialState: function () { return {}; } };
export const createGame = async function (cue: Cue, random: () => number = Math.random) {
	const battle = createBattle();
	const sight = createSight();
	let aspect = 16 / 9;
	const world = ECSpresso.create()
		.withFixedTimestep(step)
		.withComponentTypes<{ runner: Runner }>()
		.withResource('battle', battle)
		.withScreens(s => s.add('ready', screen).add('playing', screen).add('paused', screen).add('result', screen))
		.build();
	const fill = function (scope: 'ready' | 'playing') {
		Object.assign(battle, createBattle());
		const title = scope === 'ready';
		if (title) Object.assign(battle.ship, { x: -21, z: 16, bank: 0.22, yaw: -0.34 });
		sight.set(battle.ship, aspect, title);
		sight.project(battle.target, battle.aim);
		for (let i = 0; i < (title ? 3150 : 2020); i++) {
			const z = entry + random() * ((title ? 17 : -21) - entry);
			world.spawn({ runner: spawn(random, -z / 10, z) }, { scope });
		}
	};
	world.onScreenEnter('ready', () => fill('ready'));
	world.onScreenEnter('playing', () => fill('playing'));
	world.addSystem('hold the pass').inPhase('fixedUpdate').inScreens(['playing'])
		.addQuery('swarm', { with: ['runner'], mutates: ['runner'] }).runWhenEmpty()
		.withResources(['battle'])
		.setProcess(function ({ queries, ecs, resources: { battle } }) {
			if (battle.outcome) return;
			battle.time = ++battle.tick * step;
			const { ship, time } = battle;
			fly(ship, battle.move, battle.boost, step);
			sight.set(ship, aspect, false);
			// Integrate relative controls on the fixed clock, starting at
			// the visible sight even when the pointer was over a cliff.
			const { nudge, aim } = battle;
			if (nudge.lengthSq()) {
				sight.project(sight.target(aim, ship), aim);
				aim.x = clamp(aim.x + nudge.x * step * 1.68 / Math.max(0.68, aspect), -1, 1);
				aim.y = clamp(aim.y + nudge.y * step * 1.08, -1, 1);
			}
			const previous = battle.target;
			battle.target = sight.target(battle.aim, ship);
			const turn = Math.atan2(ship.x - battle.target.x, ship.z - battle.target.z);
			ship.yaw += (clamp(turn, -1, 1) - ship.yaw) * 0.14;
			battle.bursts = battle.bursts.filter(b => time - b.time < 0.9);
			const rate = 150 + time * 0.76 + 20 * Math.sin(1.3 * time);
			while (battle.nextSpawn <= time) {
				ecs.commands.spawn({ runner: spawn(random, time, entry) });
				battle.nextSpawn += 1 / rate;
			}
			advance(battle, queries.swarm, previous, cue, id => ecs.commands.removeEntity(id));
			if (battle.integrity <= 0) battle.outcome = 'lost';
			else if (time >= duration) battle.outcome = 'won';
			if (battle.outcome) cue(battle.outcome, 0);
		});
	try {
		await world.initialize();
		await world.setScreen('ready', {});
	} catch (error) {
		await world.dispose();
		throw error;
	}
	return {
		battle, world, sight,
		// Capture both edges at input time. A release and a turn to defend
		// the route can happen in the same frame, before the next fixed step.
		beginTrace() {
			const { time, ready, aim, ship } = battle;
			if (world.getCurrentScreen() !== 'playing' || battle.sweep || time < ready.barrage) return;
			const point = sight.target(aim, ship);
			battle.sweep = { start: time, sampled: time, armed: Infinity, points: [point], next: 0, incoming: false };
			ready.barrage = time + recharge.barrage;
			cue('trace', 0);
		},
		endTrace() {
			const { sweep, time, aim, ship } = battle;
			if (sweep?.armed === Infinity) arm(sweep, time, sight.target(aim, ship), cue);
		},
		resize(ratio: number) {
			aspect = ratio;
			sight.set(battle.ship, aspect, world.getCurrentScreen() === 'ready');
			sight.project(battle.target, battle.aim);
		},
		enemies() { return world.getEntitiesWithQuery(['runner']); },
	};
};
export type Game = Awaited<ReturnType<typeof createGame>>;
