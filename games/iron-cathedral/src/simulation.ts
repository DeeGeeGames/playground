import ECSpresso from 'ecspresso';
import { MathUtils, Vector2, Vector3 } from 'three';
import { breach, core, createSight, rail, railLimit } from './sight';

export const duration = 180;
export const step = 1 / 60;
export const armor = 42;
const stations = 11;
export const focusRadius = 0.041;
export const spreadOffset = 0.094;
export const spreadRadius = 0.072;
export const spreadHeight = 0.043;
const crossing = 0.48;
const sweepStep = 0.021;
const emptyScreen = { initialState: function () { return {}; } };

export interface Rig {
	readonly base: Vector3;
	readonly angle: number;
	readonly target: Vector3;
	hull: number;
	nextShot: number;
	incoming: number;
	struck: number;
	fell: number;
}

export interface Drone {
	readonly rig: Rig;
	readonly origin: Vector3;
	readonly position: Vector3;
	readonly phase: number;
	readonly size: number;
	readonly speed: number;
	progress: number;
}

interface Burst {
	readonly point: Vector3;
	readonly time: number;
	readonly kind: 'player' | 'ally' | 'strike' | 'collapse' | 'core';
}

const createRig = function (angle: number, radius: number, index: number): Rig {
	return {
		base: new Vector3(Math.sin(angle) * radius, 0, Math.cos(angle) * radius),
		angle, hull: armor, target: breach.clone(), nextShot: index * 0.013, incoming: 0, struck: -10, fell: -10,
	};
};

export interface Battle {
	readonly hero: Rig;
	readonly allies: Rig[];
	readonly rigs: Rig[];
	readonly aim: Vector2;
	readonly previous: Vector2;
	sweep: number;
	readonly bursts: Burst[];
	ticks: number;
	time: number;
	angle: number;
	move: number;
	spread: boolean;
	integrity: number;
	kills: number;
	lastKill: number;
	lastHit: number;
	nextSpawn: number;
	outcome: 'won' | 'lost' | null;
}

const createBattle = function (): Battle {
	const hero = createRig(0, rail, 0);
	const allies = Array.from({ length: stations }, (_, i) => createRig(
		Math.PI + (i - 5) * 0.4, 21, i,
	));
	return {
		hero, allies, rigs: [hero, ...allies],
		ticks: 0, time: 0, angle: 0, integrity: 100, kills: 0, lastKill: -1, lastHit: -1,
		spread: false, aim: new Vector2(), previous: new Vector2(), sweep: 0, move: 0, nextSpawn: 0,
		bursts: [], outcome: null,
	};
};

const place = function (drone: Drone, time: number) {
	const { position, progress, rig, origin, phase } = drone;
	// Each stream first fans out to its gun deck. Breached lanes curl back
	// over the wreckage towards the core, leaving one last interception window.
	const p = Math.min(progress, 1);
	const wave = Math.sin(Math.PI * p);
	const sway = 0.34 + wave * 1.45;
	const t = time * 2.1 + phase;
	position.lerpVectors(origin, rig.base, p);
	position.x += rig.base.x * wave * 0.22;
	position.y += 4 * p + 2 * wave;
	if (progress > 1) {
		const dive = (progress - 1) / crossing;
		position.lerp(core, dive * 0.86);
		position.y += (2.1 + 4 * Math.sin(phase) ** 2) * Math.sin(Math.PI * dive);
	}
	position.x += Math.sin(t) * sway;
	position.y += Math.cos(t * 1.37) * sway * 0.7;
	position.z += Math.cos(t) * sway;
};

const spawnDrone = function (rig: Rig, rng: () => number, time: number, progress = 0): Drone {
	const a = rng() * Math.PI * 2;
	const r = Math.sqrt(rng()) * 3.1;
	const edge = (time - progress * 12) * 0.74 + 0.63 * Math.sin(rig.angle);
	const drone = {
		rig, progress, phase: rng() * 24, size: 0.65 + rng() * 0.62, speed: 1 / (10.5 + rng() * 3.5),
		position: new Vector3(),
		origin: new Vector3(
			breach.x + 6.4 * Math.sin(edge) + Math.sin(a) * r,
			breach.y,
			breach.z + 4.8 * Math.cos(edge) + Math.cos(a) * r,
		),
	};
	place(drone, time);
	return drone;
};

const burst = function (battle: Battle, point: Vector3, kind: Burst['kind']) {
	battle.bursts.push({ point: point.clone(), time: battle.time, kind });
};

const impact = function (battle: Battle, drone: Drone) {
	const { rig, position } = drone;
	if (rig.hull > 0) {
		rig.hull--;
		rig.struck = battle.time;
		if (rig.hull === 0) {
			rig.fell = battle.time;
			burst(battle, position, 'collapse');
		} else burst(battle, position, 'strike');
	} else {
		battle.lastHit = battle.time;
		battle.integrity = Math.max(0, battle.integrity - 0.012);
		burst(battle, position, 'core');
	}
};

type Contact = { id: number; components: { drone: Drone } };

const defend = function (battle: Battle, sight: ReturnType<typeof createSight>, contacts: readonly Contact[], remove: (id: number) => void) {
	const { time, spread, aim } = battle;
	const { camera } = sight;
	const scale = Math.tan(MathUtils.degToRad(camera.fov / 2));
	const leaders = new Map<Rig, Contact>();
	const projected = new Vector3();
	let hit: Contact | undefined;
	let through: Contact | undefined;
	let closest = 1;
	// Covering fresh ground brings more targets into the streams. Resolve
	// extra hits by arc swept, carrying short frame gaps across fixed steps.
	const dxAim = (aim.x - battle.previous.x) * camera.aspect;
	const travel = Math.hypot(dxAim, aim.y - battle.previous.y) * scale;
	battle.previous.copy(aim);
	battle.sweep = Math.min(0.13, battle.sweep + travel);
	const sweeping = battle.sweep >= sweepStep;
	if (sweeping) battle.sweep -= sweepStep;
	const volley = battle.ticks % 2 === 1 || sweeping;
	const side = battle.ticks % 4 < 2 ? -1 : 1;
	for (const rig of battle.allies) rig.incoming = 0;
	for (const contact of contacts) {
		const drone = contact.components.drone;
		const { rig, position } = drone;
		drone.progress += step * drone.speed;
		place(drone, time);
		if (drone.progress >= (rig.hull ? 1 : 1 + crossing)) {
			impact(battle, drone);
			remove(contact.id);
			continue;
		}
		if (drone.progress > 0.77 && rig.hull) rig.incoming++;
		if (drone.progress > 0.4 && rig.hull && rig.nextShot <= time) {
			const leader = leaders.get(rig);
			if (!leader || leader.components.drone.progress < drone.progress) leaders.set(rig, contact);
		}
		if (!volley) continue;
		projected.copy(position).project(camera);
		const dx = (projected.x - aim.x) * scale * camera.aspect;
		const dy = (projected.y - aim.y) * scale;
		const distance = spread
			? ((dx - side * spreadOffset) / spreadRadius) ** 2 + (dy / spreadHeight) ** 2
			: (dx * dx + dy * dy) / focusRadius ** 2;
		if (distance >= 1) continue;
		// At the gun deck the stream can punch through a second attacker.
		// Intervening late trades the safety of firing into the bottleneck for
		// a chance to cut down a packed column before it strikes.
		if (distance < closest) {
			if (sweeping && hit && hit.components.drone.progress >= 0.63) through = hit;
			closest = distance;
			hit = contact;
		} else if (sweeping && drone.progress >= 0.63) through = contact;
	}
	for (const victim of [hit, through]) {
		if (!victim) continue;
		const { rig, position } = victim.components.drone;
		if (leaders.get(rig) === victim) leaders.delete(rig);
		battle.lastKill = time;
		battle.kills++;
		burst(battle, position, 'player');
		remove(victim.id);
	}
	for (const [rig, leader] of leaders) {
		if (!rig.hull) continue;
		rig.nextShot = time + 0.12;
		rig.target.copy(leader.components.drone.position);
		burst(battle, rig.target, 'ally');
		remove(leader.id);
	}
};

export const createGame = async function (rng: () => number = Math.random) {
	const sight = createSight();
	const battle = createBattle();
	const world = ECSpresso.create()
		.withFixedTimestep(step)
		.withComponentTypes<{ drone: Drone }>()
		.withResource('battle', battle)
		.withScreens(screens => screens.add('ready', emptyScreen).add('playing', emptyScreen)
			.add('paused', emptyScreen).add('result', emptyScreen))
		.build();
	let aspect = 16 / 9;
	const projectAim = function (point: Vector3) {
		const projected = point.clone().project(sight.camera);
		battle.aim.set(MathUtils.clamp(projected.x, -1, 1), MathUtils.clamp(projected.y, -1, 1));
		battle.previous.copy(battle.aim);
	};
	const fill = function (scope: 'ready' | 'playing') {
		Object.assign(battle, createBattle());
		sight.set(battle.angle, aspect, scope === 'ready');
		if (scope === 'playing') {
			battle.hero.target.y -= 6;
			projectAim(battle.hero.target);
		}
		for (const rig of battle.allies) {
			for (let i = 0; i < 68; i++) {
				const drone = spawnDrone(rig, rng, 0, rng() * (scope === 'ready' ? 0.86 : 0.72));
				if (i === 0) rig.target.copy(drone.position);
				world.spawn({ drone }, { scope });
			}
		}
	};
	world.onScreenEnter('ready', () => fill('ready'));
	world.onScreenEnter('playing', () => fill('playing'));
	world.addSystem('advance the breach').inPhase('fixedUpdate').inScreens(['playing'])
		.addQuery('swarm', { with: ['drone'], mutates: ['drone'] }).runWhenEmpty()
		.withResources(['battle'])
		.setProcess(function ({ ecs, queries, resources: { battle } }) {
			if (battle.outcome) return;
			battle.time = ++battle.ticks * step;
			const { time, hero, allies } = battle;
			battle.angle = MathUtils.clamp(battle.angle + battle.move * step * 0.37, -railLimit, railLimit);
			hero.base.set(Math.sin(battle.angle) * rail, 0, Math.cos(battle.angle) * rail);
			sight.set(battle.angle, aspect, false);
			sight.atAim(battle.aim, hero.target, 40);
			while (battle.bursts[0] && time - battle.bursts[0].time > 0.85) battle.bursts.shift();

			// Rotate the weight of the attack. A surge can be broken by the
			// player, and there is no timer that simply disables a defender.
			const wave = Math.floor(time / 8);
			const rate = 90 + 68 * time / duration + Math.sin(time * 0.62) * 5;
			while (battle.nextSpawn <= time) {
				const sector = rng() < 0.195 ? (wave * 7 + 1) % stations : Math.floor(rng() * stations);
				const rig = allies[sector];
				if (rig) ecs.commands.spawn({ drone: spawnDrone(rig, rng, time) });
				battle.nextSpawn += 1 / rate;
			}
			defend(battle, sight, queries.swarm, id => ecs.commands.removeEntity(id));
			if (battle.integrity <= 0) battle.outcome = 'lost';
			else if (time >= duration) battle.outcome = 'won';
		});
	try {
		await world.initialize();
		await world.setScreen('ready', {});
	} catch (error) {
		await world.dispose();
		throw error;
	}
	return {
		battle, sight, world,
		resize(ratio: number) {
			aspect = ratio;
			const title = world.getCurrentScreen() === 'ready';
			sight.set(battle.angle, aspect, title);
			if (!title) projectAim(battle.hero.target);
		},
		drones() { return world.getEntitiesWithQuery(['drone']); },
	};
};

export type Game = Awaited<ReturnType<typeof createGame>>;
