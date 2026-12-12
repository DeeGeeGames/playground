import ECSpresso from 'ecspresso';

export const GUNS = 50;
export const RECHARGE = 8;
export const RIPPLE = 1.25;
export const SHIELD = 1400;
export const STEP = 1 / 60;
export const FOCUSED = 0.85;

// The storm front is a normalized curtain. Y moves from cloud (0) to shield (1).
export interface Point { x: number; y: number }

export const clamp = function (n: number, min = 0, max = 1) {
	return Math.max(min, Math.min(n, max));
};

export const aimAt = function (x: number, y: number): Point {
	return { x: clamp(x), y: clamp(y) };
};

const randomStream = function (seed: number) {
	return function () {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	};
};

export interface Gun extends Point {
	readonly index: number;
	readonly distance: number;
	readonly delay: number;
	readonly speed: number;
	readonly interval: number;
	nextShot: number;
	salvo: number;
	flash: number;
	heavyFlash: number;
}

interface Shot extends Point {
	readonly gun: number;
	readonly bearing: Point;
	readonly heavy: boolean;
	readonly start: number;
	readonly end: number;
	readonly salvo: number;
	readonly focused: boolean;
}

interface Enemy extends Point {
	readonly speed: number;
	readonly phase: number;
	readonly surge: boolean;
	destroyed: boolean;
	hitBy: number;
	push: number;
}

interface Burst extends Point {
	readonly born: number;
	readonly kind: 'hit' | 'blast' | 'breach';
	readonly kills: number;
}

interface Fragment extends Point {
	readonly born: number;
	readonly angle: number;
}

export interface Cues {
	fire(position: number, heavy: boolean): void;
	impact(x: number, heavy: boolean, kills: number): void;
	breach(): void;
	ready(): void;
}

const createRun = function () {
	const random = randomStream(142);
	const aim = { x: 0.55, y: 0.59 };
	const guns = Array.from({ length: GUNS }, function (_, index): Gun {
		const distance = index / (GUNS - 1);
		return {
			...aim, index, distance,
			delay: Math.round((distance * 0.67 + random() * 0.024) / STEP),
			speed: 1.85 - distance * 0.41 + random() * 0.48,
			interval: 0.255 + random() * 0.125,
			nextShot: random() * 0.28, salvo: 0, flash: -1, heavyFlash: -1,
		};
	});
	return {
		time: 0, shield: SHIELD, kills: 0, aim, guns,
		history: [aim], focus: 0, salvo: 0, firedAt: -RECHARGE,
		incoming: 0, rushAt: 2.5, rushX: 0, lastBreach: -1,
		shots: new Set<Shot>(), bursts: new Set<Burst>(), fragments: new Set<Fragment>(),
		spawns: randomStream(451), scatter: randomStream(668),
	};
};

export type Run = ReturnType<typeof createRun>;

const makeEnemy = function (run: Run, y?: number): Enemy {
	const random = run.spawns;
	const surge = y === undefined && run.time >= run.rushAt && random() < 0.68;
	const lane = surge ? run.rushX : random();
	const x = lane + (random() + random() - 1) * (surge ? 0.085 : 0.025);
	const edge = 0.47 + Math.sin(x * 16 - 0.8) * 0.13 + Math.sin(x * 37) * 0.055;
	return {
		x: clamp(x, 0.005, 0.995), y: y === undefined ? -random() * 0.065 : y * edge,
		speed: (surge ? 0.15 : 0.06) + random() * 0.037,
		phase: random() * Math.PI * 2, surge, destroyed: false, hitBy: 0, push: 0,
	};
};

const fire = function (run: Run, gun: Gun, heavy: boolean, cues?: Cues) {
	const random = run.scatter;
	const spread = heavy ? 0.095 : 0.023;
	const point = aimAt(gun.x + (random() - 0.5) * 2 * spread, gun.y + (random() - 0.5) * 6 * spread);
	run.shots.add({
		...point, gun: gun.index, bearing: { x: gun.x, y: gun.y },
		heavy, salvo: run.salvo, focused: run.focus > FOCUSED,
		start: run.time, end: run.time + (heavy ? 0.42 : 0.19) + (1 - point.y) * 0.14 + random() * 0.07,
	});
	gun.flash = run.time;
	if (heavy) gun.heavyFlash = run.time;
	cues?.fire(gun.distance, heavy);
};

const track = function (run: Run, dt: number, cues?: Cues) {
	// Each mount samples the same gesture at a different point in its history.
	// Reversals travel down the deck even if the pointer has already stopped.
	run.history.unshift(run.aim);
	if (run.history.length > 60) run.history.pop();
	let aligned = 0;
	for (const gun of run.guns) {
		const target = run.history[gun.delay] ?? run.history.at(-1);
		if (!target) continue;
		const dx = target.x - gun.x;
		const dy = target.y - gun.y;
		const fraction = Math.min(1, gun.speed * dt / Math.max(0.001, Math.hypot(dx, dy * 0.35)));
		gun.x += dx * fraction;
		gun.y += dy * fraction;
		if (Math.abs(gun.x - run.aim.x) < 0.035 && Math.abs(gun.y - run.aim.y) < 0.09) aligned++;
	}
	run.focus = aligned / GUNS;
	for (const gun of run.guns) {
		if (gun.nextShot <= run.time) {
			fire(run, gun, false, cues);
			gun.nextShot += gun.interval;
		}
		if (gun.salvo !== run.salvo && run.time >= run.firedAt + gun.distance * RIPPLE) {
			gun.salvo = run.salvo;
			fire(run, gun, true, cues);
		}
	}
};

const applyImpact = function (enemy: Enemy, shot: Shot) {
	const dx = enemy.x - shot.x;
	const dy = enemy.y - shot.y;
	// A settled stream cuts a channel back into the approaching column.
	const depth = shot.heavy ? 0.29 : shot.focused && dy < 0 ? 0.4 : 0.087;
	const width = shot.heavy ? 0.12 : shot.focused ? 0.046 : 0.026;
	if ((dx / width) ** 2 + (dy / depth) ** 2 < 1) return true;
	if (shot.heavy && enemy.hitBy !== shot.salvo && Math.abs(dx) < 0.24 && Math.abs(dy) < 0.55) {
		enemy.hitBy = shot.salvo;
		enemy.push = 2.2;
	}
	return false;
};

export const createGame = async function (cues?: Cues) {
	const screen = { initialState: function () { return {}; } };
	const world = ECSpresso.create()
		.withComponentTypes<{ enemy: Enemy }>()
		.withResource('run', createRun())
		.withScreens(function (screens) {
			return screens.add('ready', screen).add('playing', screen).add('paused', screen).add('over', screen);
		})
		.disableChangeTracking()
		.withFixedTimestep(STEP)
		.build();
	const systems = world.systemScope({ phase: 'fixedUpdate', inScreens: ['ready', 'playing'] });

	systems.addSystem('Stream the storm front').setPriority(3)
		.withResources(['run', '$screen'])
		.setProcess(({ ecs, dt, resources: { run, $screen } }) => {
			if (run.shield <= 0) return;
			const before = run.time;
			run.time += dt;
			if ($screen.isCurrent('ready')) {
				run.aim = { x: 0.69 + Math.cos(run.time * 0.96) * 0.25, y: 0.47 + Math.sin(run.time * 1.3) * 0.13 };
			}
			if (before < run.rushAt && run.time >= run.rushAt) run.rushX = 0.085 + run.spawns() * 0.83;
			if (run.time >= run.rushAt + 1) run.rushAt += Math.max(2.2, 5.2 - run.time / 30);
			const pressure = $screen.isCurrent('ready') ? 0 : Math.min(100, run.time);
			run.incoming += dt * (124 + pressure * 1.35 + (run.time >= run.rushAt ? 300 : 0));
			while (run.incoming >= 1) {
				ecs.commands.spawn({ enemy: makeEnemy(run) });
				run.incoming--;
			}
			if (before < run.firedAt + RECHARGE && run.time >= run.firedAt + RECHARGE) cues?.ready();
			track(run, dt, $screen.isCurrent('playing') ? cues : undefined);
		});

	systems.addSystem('Advance swarms and resolve arriving fire').setPriority(2)
		.withResources(['run', '$screen'])
		.addQuery('swarm', { with: ['enemy'], mutates: ['enemy'] })
		.runWhenEmpty()
		.setProcess(({ ecs, dt, queries, resources: { run, $screen } }) => {
			if (run.shield <= 0) return;
			const active = $screen.isCurrent('playing');
			const acceleration = active ? 1 + Math.min(2.7, run.time / 72) : 1;
			for (const { components: { enemy } } of queries.swarm) {
				const drift = Math.sin(enemy.y * 14 + enemy.x * 21 + run.time * 1.1) * 0.036;
				const dart = Math.cos(enemy.phase + run.time * 4) * 0.021;
				enemy.x = clamp(enemy.x + dt * (drift + dart), 0.002, 0.998);
				enemy.y = Math.max(-0.065, enemy.y + dt * (enemy.speed * acceleration - enemy.push));
				enemy.push *= Math.exp(-dt * 8);
			}

			for (const burst of run.bursts) {
				if (run.time > burst.born + 0.72) run.bursts.delete(burst);
			}
			for (const piece of run.fragments) {
				if (run.time > piece.born + 0.58) run.fragments.delete(piece);
			}
			for (const shot of run.shots) {
				if (run.time < shot.end) continue;
				run.shots.delete(shot);
				let kills = 0;
				for (const { components: { enemy } } of queries.swarm) {
					if (enemy.destroyed || !applyImpact(enemy, shot)) continue;
					// Removal is deferred. Mark casualties before processing overlapping hits.
					enemy.destroyed = true;
					// Leave a trace at the point of contact, including hits behind the reticle.
					if (run.fragments.size < 320) {
						run.fragments.add({ x: enemy.x, y: enemy.y, angle: enemy.phase, born: run.time });
					}
					kills++;
					if (!shot.focused && !shot.heavy && kills >= 5) break;
				}
				run.kills += kills;
				if (kills || shot.heavy) {
					run.bursts.add({ x: shot.x, y: shot.y, born: run.time, kind: shot.heavy ? 'blast' : 'hit', kills });
					if (active) cues?.impact(shot.x, shot.heavy, kills);
				}
			}
			for (const { id, components: { enemy } } of queries.swarm) {
				if (!enemy.destroyed && enemy.y >= 1 && active) {
					run.shield = Math.max(0, run.shield - 1);
					run.lastBreach = run.time;
					run.bursts.add({ x: enemy.x, y: 1, born: run.time, kind: 'breach', kills: 0 });
					cues?.breach();
				}
				if (enemy.y >= 1 || enemy.destroyed) ecs.commands.removeEntity(id);
			}
		});

	const start = async function (mode: 'ready' | 'playing' = 'playing') {
		await world.setScreen(mode, {});
		const run = createRun();
		world.setResource('run', run);
		for (let i = 0; i < 1150; i++) world.spawn({ enemy: makeEnemy(run, run.spawns()) }, { scope: mode });
	};
	try {
		await world.initialize();
		await start('ready');
	} catch (error) {
		await world.dispose();
		throw error;
	}
	return {
		start,
		screen: function () { return world.getCurrentScreen(); },
		pause: function () { return world.pushScreen('paused', {}); },
		resume: function () { return world.popScreen(); },
		end: function () { return world.pushScreen('over', {}); },
		read: function () {
			return { run: world.getResource('run'), enemies: world.getEntitiesWithQuery(['enemy']) };
		},
		step: function (dt: number, aim: Point) {
			const run = world.getResource('run');
			run.aim = aim;
			world.update(dt);
		},
		broadside: function () {
			const run = world.getResource('run');
			if (world.getCurrentScreen() !== 'playing' || run.time < run.firedAt + RECHARGE || run.shield <= 0) return;
			run.firedAt = run.time;
			run.salvo++;
		},
		dispose: function () { return world.dispose(); },
	};
};

export type Game = Awaited<ReturnType<typeof createGame>>;
export type Frame = ReturnType<Game['read']>;
