import ECSpresso from 'ecspresso';
import { createAABBCollider, createCircleCollider, defineCollisionLayers } from 'ecspresso/plugins/physics/collision';
import { createPhysics2DPlugin, createRigidBody, physics2DSystems } from 'ecspresso/plugins/physics/physics2D';
import { createSpatialIndexPlugin } from 'ecspresso/plugins/spatial/spatial-index';
import { createLocalTransform } from 'ecspresso/plugins/spatial/transform';
import {
	ARSENAL, BURROW, CLOCK, FIELD, WALL, clamp, createRandom, distanceSquared, inFireRange, mix, mountPitch, rigHeight, smooth,
} from './field';
import type { FieldSetup, FlightActions, Point } from './field';
import { burrowPhase, createBurrows } from './burrows';
import type { Burrow } from './burrows';
import { expireLaserBurns, traceLaserBurns } from './laser-burns';
import type { LaserBurn } from './laser-burns';
import { createWall, wallOpenings } from './wall';
import type { Opening, WallState } from './wall';
import {
	bombCadence, bombRadius, createSalvage, createSalvageRoll, laserPower, laserRadius, machineGunCadence, machineGunPower,
	offerUpgrades, rocketCadence,
	rocketRadius, SALVAGE, salvagePickupRadius, upgradeCost, weaponRange,
} from './salvage';
import type { SalvageCache, UpgradeId } from './salvage';
import { aimFrom, angleDelta, createMount, outwardYaw } from './weapons';
import type { BombMount, Mount, RocketMount } from './weapons';

type Outcome = 'active' | 'saved' | 'lost';

interface SwarmUnit {
	readonly emergedAt: number;
	lane: number;
	speed: number;
	phase: number;
	size: number;
	health: number;
	banked: number;
	gone: boolean;
	targetSection: number;
	retargetAt: number;
	wallContact: number | undefined;
}

interface WallPiece {
	section: number;
	side: number;
}

const layers = defineCollisionLayers({ swarm: ['swarm', 'barrier'], barrier: ['swarm'] });

interface Drop {
	kind: 'rocket' | 'bomb';
	fromX: number;
	fromY: number;
	fromZ: number;
	x: number;
	z: number;
	departure: number;
	impact: number;
	radius: number;
	burrowDamage: number;
}

export type Effect = (CannonEffect | { kind: 'rocket' | 'bomb' | 'leak' }) & {
	fromX: number;
	fromZ: number;
	x: number;
	z: number;
	born: number;
	life: number;
	strength: number;
};

interface CannonEffect {
	kind: 'cannon';
	fromY: number;
	y: number;
	auxiliary: boolean;
}

interface Rig {
	x: number;
	z: number;
	vx: number;
	vz: number;
	yaw: number;
	bank: number;
	mounts: Mount[];
}

interface Session {
	wall: WallState;
	elapsed: number;
	hull: number;
	outcome: Outcome;
	rig: Rig;
	salvage: ReturnType<typeof createSalvage>;
	action: FlightActions;
	focus: Point | undefined;
	pendingFocus: (Point | 'clear')[];
	burrows: readonly Burrow[];
	neutralized: number;
	leaked: number;
	effects: Effect[];
	laserBurns: Map<string, LaserBurn>;
}

const newSession = function (): Session {
	const x = -15;
	const z = 18;
	const yaw = Math.PI;
	const mounts = [createMount('cannon', 0, { x, z, yaw }, CLOCK.step)];
	return {
		wall: createWall(),
		elapsed: 0,
		hull: CLOCK.baseHull,
		outcome: 'active',
		rig: { x, z, vx: 0, vz: 0, yaw, bank: 0, mounts },
		salvage: createSalvage(),
		action: { move: { x: 0, z: 0 } },
		focus: undefined,
		pendingFocus: [],
		burrows: createBurrows(),
		neutralized: 0,
		leaked: 0,
		effects: [],
		laserBurns: new Map(),
	};
};

const buildWorld = function (session: Session) {
	return ECSpresso.create()
		.withPlugin(createSpatialIndexPlugin({ phases: ['fixedUpdate'], cellSize: 3.5, priority: 70 }))
		.withPlugin(createPhysics2DPlugin({ layers, integrationPriority: 80, collisionPriority: 65 }))
		.withComponentTypes<{ swarm: SwarmUnit; drop: Drop; salvageCache: SalvageCache; wallPiece: WallPiece }>()
		.withResource('session', session)
		.withResource('salvageDrops', { roll: createSalvageRoll() })
		.withFixedTimestep(CLOCK.step)
		.build();
};

type GameWorld = ReturnType<typeof buildWorld>;

const enemyComponents = function (rng: () => number, elapsed: number, point: Point) {
	const { x, z } = point;
	const size = 0.76 + rng() * 0.46;
	return {
		...createLocalTransform(x, z),
		...createCircleCollider(0.9 * size),
		...createRigidBody('dynamic', { friction: 0.05, gravityScale: 0 }),
		...layers.swarm(),
		swarm: {
			emergedAt: elapsed,
			lane: clamp(x / FIELD.spawnHalfWidth + (rng() - 0.5) * 0.29, -1, 1),
			speed: 12.4 + rng() * 6.3,
			phase: rng() * 2 * Math.PI,
			size,
			health: size >= 1.15 ? 2 : size >= 1.06 ? 1.5 : 1,
			banked: 0,
			gone: false,
			targetSection: Math.floor((x + FIELD.halfWidth) / WALL.sectionWidth),
			retargetAt: elapsed + rng() * 0.4,
			wallContact: undefined,
		},
	};
};

const registerArrival = function (world: GameWorld, setup: FieldSetup, rng: () => number) {
	world.addSystem('warn and stream enemies out of burrows').inPhase('fixedUpdate').setPriority(100)
		.withResources(['session'])
		.addQuery('swarm', { with: ['swarm', 'localTransform'], mutates: [] })
		.runWhenEmpty()
		.setProcess(({ ecs, queries, resources: { session }, dt }) => {
			if (session.outcome !== 'active') return;
			session.elapsed = Math.min(CLOCK.duration, session.elapsed + dt);
			let remaining = FIELD.maxSwarm - queries.swarm.length;
			for (const burrow of session.burrows) {
				if (burrowPhase(burrow, session.elapsed) !== 'open') continue;
				// Hold at most one release in reserve so a blocked mouth cannot build up a burst.
				burrow.credit = Math.min(1, burrow.credit + burrow.rate * setup.pressure.multiplier * dt);
				if (burrow.credit < 1 || remaining <= 0) continue;
				const x = burrow.point.x + (rng() - 0.5) * 5;
				const z = burrow.point.z + (rng() - 0.5) * 2;
				if (queries.swarm.some(({ components: { swarm, localTransform } }) =>
					!swarm.gone && (localTransform.x - x) ** 2 + (localTransform.y - z) ** 2 < 2.3 ** 2)) continue;
				burrow.credit = 0;
				remaining--;
				ecs.commands.spawn(enemyComponents(rng, session.elapsed, { x, z }));
			}
			session.effects = session.effects.filter((effect) => session.elapsed - effect.born < effect.life);
		});
};

const registerFlow = function (world: GameWorld) {
	const wall = FIELD.wallDepth / 2;
	const neighbors: number[] = [];
	world.addSystem('seek weak wall sections and queue for openings').inPhase('fixedUpdate').setPriority(90)
		.withResources(['session', 'spatialIndex'])
		.addQuery('swarm', { with: ['swarm', 'localTransform', 'velocity', 'circleCollider'], mutates: ['swarm', 'velocity'] })
		.setProcess(({ ecs, queries, resources: { session, spatialIndex }, dt }) => {
			for (const { id, components: { localTransform: position, swarm, velocity, circleCollider } } of queries.swarm) {
				velocity.x = 0;
				velocity.y = 0;
				swarm.wallContact = undefined;
				if (session.outcome !== 'active' || swarm.gone) continue;
				const x = position.x;
				const z = position.y;
				const interior = z > wall + 1.2;
				if (!interior && session.elapsed >= swarm.retargetAt) {
					let best = -Infinity;
					let target = swarm.targetSection;
					for (const [index, section] of session.wall.sections.entries()) {
						// Damage attracts nearby attackers first; a breach eventually draws the distant horde too.
						const score = (1 - section.integrity) * 65 + (section.opening > 0 ? 65 : 0)
							- Math.abs(section.x - x) * 0.25 + (index === swarm.targetSection ? 2 : 0);
						if (score <= best) continue;
						best = score;
						target = index;
					}
					swarm.targetSection = target;
					swarm.retargetAt = session.elapsed + 0.35 + swarm.size * 0.1;
				}
				const section = session.wall.sections[swarm.targetSection];
				if (!section) continue;
				const far = smooth((-z - wall - 3) / 90);
				const targetX = interior ? swarm.lane * 3 : mix(section.x, swarm.lane * FIELD.spawnHalfWidth, far);
				const dx = targetX - x;
				const dz = interior ? Math.max(1, FIELD.liftZ - z) : 15;
				const distance = Math.hypot(dx, dz);
				const speed = interior ? swarm.speed * 0.82 : mix(5.2, swarm.speed, far);
				velocity.x = interior ? dx / distance * speed : clamp(dx * 2.6, -17, 17);
				velocity.y = interior ? dz / distance * speed : speed;
				// Brake before contact instead of continually driving through the bodies ahead.
				// Physics resolves the remaining contacts, including newly spawned or converging units.
				neighbors.length = 0;
				spatialIndex.queryRadiusInto(x, z, 3.2, neighbors);
				for (const neighborId of neighbors) {
					if (neighborId === id) continue;
					const other = ecs.getEntity(neighborId);
					if (!other?.components.swarm || other.components.swarm.gone) continue;
					const otherPosition = other.components.localTransform;
					const otherRadius = other.components.circleCollider?.radius;
					if (!otherPosition || otherRadius === undefined) continue;
					const nx = otherPosition.x - x;
					const nz = otherPosition.y - z;
					const distance = Math.hypot(nx, nz);
					if (distance < 0.001) continue;
					const allowed = Math.max(0, distance - circleCollider.radius - otherRadius - 0.04) / (2 * dt);
					const toward = (velocity.x * nx + velocity.y * nz) / distance;
					if (toward <= allowed) continue;
					velocity.x -= nx / distance * (toward - allowed);
					velocity.y -= nz / distance * (toward - allowed);
				}
				swarm.banked = Math.atan2(velocity.x, velocity.y);
			}
		});
};

const registerWall = function (world: GameWorld, setup: FieldSetup) {
	const contacts = new Map<number, number>();
	world.addSystem('match solid wall pieces to growing openings').inPhase('fixedUpdate').setPriority(85)
		.withResources(['session'])
		.addQuery('pieces', { with: ['wallPiece', 'aabbCollider', 'localTransform'], mutates: ['aabbCollider', 'localTransform'] })
		.setProcess(({ ecs, queries, resources: { session } }) => {
			for (const { id, components: { wallPiece, aabbCollider, localTransform } } of queries.pieces) {
				const section = session.wall.sections[wallPiece.section];
				if (!section) continue;
				const width = (WALL.sectionWidth - section.opening) / 2;
				if (width <= 0) {
					ecs.commands.removeEntity(id);
					continue;
				}
				aabbCollider.width = width;
				localTransform.x = section.x + wallPiece.side * (section.opening / 2 + width / 2);
			}
		});
	world.addSystem('attack contacted wall sections').inPhase('fixedUpdate').setPriority(62)
		.after(physics2DSystems.collide)
		.withResources(['session'])
		.addQuery('swarm', { with: ['swarm', 'localTransform'], mutates: [] })
		.setEventHandlers({
			physicsCollision: ({ data, ecs }) => {
				const wallA = ecs.getComponent(data.entityA, 'wallPiece');
				const wallB = ecs.getComponent(data.entityB, 'wallPiece');
				const piece = wallA ?? wallB;
				if (!piece) return;
				const id = wallA ? data.entityB : data.entityA;
				const swarm = ecs.getComponent(id, 'swarm');
				if (!swarm || swarm.gone) return;
				swarm.wallContact = piece.section;
				ecs.markChanged(id, 'swarm');
			},
		})
		.setProcess(({ queries, resources: { session }, dt }) => {
			if (session.outcome !== 'active') return;
			contacts.clear();
			for (const { components: { swarm } } of queries.swarm) {
				if (swarm.gone || swarm.wallContact === undefined) continue;
				contacts.set(swarm.wallContact, (contacts.get(swarm.wallContact) ?? 0) + 1);
			}
			for (const [index, count] of contacts) {
				const section = session.wall.sections[index];
				if (!section) continue;
				const damage = count * WALL.damagePerSecond * dt;
				if (section.integrity > 0) {
					section.integrity = Math.max(0, section.integrity - damage / setup.wall.health);
					if (section.integrity === 0) section.opening = WALL.firstOpening;
				} else {
					section.opening = Math.min(WALL.sectionWidth, section.opening + damage * WALL.widenPerDamage);
				}
				session.wall.revision++;
			}
		});
};

const addEffect = function (
	session: Session, kind: 'rocket' | 'bomb' | 'leak', fromX: number, fromZ: number,
	x: number, z: number, life: number, strength: number,
) {
	session.effects.push({ kind, fromX, fromZ, x, z, born: session.elapsed, life, strength });
};

const damageSwarm = function (
	ecs: GameWorld, session: Session, x: number, z: number, radius: number, damage: number, ids: number[],
): number {
	ids.length = 0;
	ecs.getResource('spatialIndex').queryRadiusInto(x, z, radius, ids);
	let removed = 0;
	for (const id of ids) {
		const target = ecs.getEntity(id);
		const unit = target?.components.swarm;
		const position = target?.components.localTransform;
		if (!unit || unit.gone || !position) continue;
		if ((position.x - x) ** 2 + (position.y - z) ** 2 > radius ** 2) continue;
		unit.health -= damage;
		ecs.markChanged(id, 'swarm');
		if (unit.health > 1e-9) continue;
		unit.gone = true; // Removal flushes after this fixed phase, so hits cannot count the same unit twice.
		ecs.commands.removeEntity(id);
		if (ecs.getResource('salvageDrops').roll()) {
			ecs.commands.spawn({
				salvageCache: { x: position.x, z: position.y, expiresAt: session.elapsed + SALVAGE.lifetime },
			});
		}
		removed++;
	}
	session.neutralized += removed;
	return removed;
};

const registerSalvage = function (world: GameWorld) {
	world.addSystem('collect nearby salvage and expire field caches').inPhase('fixedUpdate').setPriority(40)
		.withResources(['session'])
		.addQuery('caches', { with: ['salvageCache'], mutates: [] })
		.setProcess(({ ecs, queries, resources: { session } }) => {
			if (session.outcome !== 'active') return;
			const { rig, elapsed, salvage } = session;
			const pickupRadiusSquared = salvagePickupRadius(salvage.ranks) ** 2;
			for (const { id, components: { salvageCache } } of queries.caches) {
				if (elapsed < salvageCache.expiresAt) {
					if (distanceSquared(rig, salvageCache) > pickupRadiusSquared) continue;
					salvage.balance++;
					salvage.collectedAt = elapsed;
				}
				ecs.commands.removeEntity(id);
			}
		});
};

const damageBurrows = function (session: Session, point: Point, radius: number, damage: number) {
	for (const burrow of session.burrows) {
		if (burrowPhase(burrow, session.elapsed) !== 'open'
			|| distanceSquared(point, burrow.point) > (BURROW.radius + radius) ** 2) continue;
		burrow.health = Math.max(0, burrow.health - damage);
		if (burrow.health > 0) continue;
		burrow.collapsedAt = session.elapsed;
		if (session.focus && distanceSquared(session.focus, burrow.point) <= BURROW.radius ** 2) {
			session.focus = undefined;
		}
	}
};

const turnTo = function (from: number, to: number, factor: number): number {
	return from + angleDelta(from, to) * factor;
};

const withinMountArc = function (pivot: Point, target: Point, center: number | undefined): boolean {
	if (center === undefined) return true;
	const dx = target.x - pivot.x;
	const dz = target.z - pivot.z;
	return (dx === 0 && dz === 0) || Math.abs(angleDelta(center, Math.atan2(dx, dz))) <= ARSENAL.sideArcHalfAngle + 1e-9;
};

const registerFlight = function (world: GameWorld) {
	const hits: number[] = [];
	const wallHalfDepth = FIELD.wallDepth / 2;
	const lift = { x: 0, z: FIELD.liftZ };
	const spreadRng = createRandom(0x621d3e1b);
	const minSpreadCos = Math.cos(ARSENAL.cannon.spreadHalfAngle);
	const fireCannon = function (
		ecs: GameWorld, session: Session, mount: Mount, pivot: Point, pivotY: number, focused: boolean,
	) {
		const { range, yaw, barrel } = mount;
		const pitch = mountPitch(pivotY, range, ARSENAL.cannon.impactHeight);
		const sinYaw = Math.sin(yaw);
		const cosYaw = Math.cos(yaw);
		const sinPitch = Math.sin(pitch);
		const cosPitch = Math.cos(pitch);
		const fromX = pivot.x + sinYaw * cosPitch * barrel;
		const fromY = pivotY - sinPitch * barrel;
		const fromZ = pivot.z + cosYaw * cosPitch * barrel;
		// Sample uniformly over the solid angle around the barrel's forward axis.
		const forward = mix(1, minSpreadCos, spreadRng());
		const offAxis = Math.sqrt(1 - forward * forward);
		const azimuth = spreadRng() * 2 * Math.PI;
		const right = Math.cos(azimuth) * offAxis;
		const up = Math.sin(azimuth) * offAxis;
		const planar = cosPitch * forward + sinPitch * up;
		const dirX = sinYaw * planar + cosYaw * right;
		const dirY = -sinPitch * forward + cosPitch * up;
		const dirZ = cosYaw * planar - sinYaw * right;
		const groundTravel = dirY < 0 ? (fromY - ARSENAL.cannon.impactHeight) / -dirY : Infinity;
		const travel = Math.min(groundTravel, ARSENAL.cannon.maxTravel);
		const x = fromX + dirX * travel;
		const y = fromY + dirY * travel;
		const z = fromZ + dirZ * travel;
		let count = 0;
		if (groundTravel <= ARSENAL.cannon.maxTravel) {
			const { radius, damage, burrowDamage } = ARSENAL.cannon;
			const power = machineGunPower(session.salvage.ranks);
			count = damageSwarm(ecs, session, x, z, radius, damage * power, hits);
			// Automatic fire can intercept a stream without collapsing the source by accident.
			if (focused) damageBurrows(session, { x, z }, radius, burrowDamage * power);
		}
		session.effects.push({
			kind: 'cannon', fromX, fromY, fromZ, x, y, z, born: session.elapsed, life: 0.115,
			strength: count, auxiliary: mount.x !== 0,
		});
	};
	const operateRocketLauncher = function (
		ecs: GameWorld, session: Session, mount: RocketMount, pivot: Point, pivotY: number, target: Point | undefined,
		focused: boolean,
	) {
		const { elapsed, salvage: { ranks } } = session;
		const aimTarget = mount.volley?.target ?? target;
		if (!aimTarget) return;
		const aim = aimFrom(pivot, aimTarget);
		if (aim.range > 0) mount.yaw = aim.yaw;
		mount.range = aim.range;
		if (!mount.volley) {
			if (elapsed + 1e-9 < mount.readyAt) return;
			mount.readyAt = elapsed + rocketCadence(ranks);
			// Keep the volley aimed at its original target, even if that contact disappears.
			mount.volley = { target: aimTarget, focused, radius: rocketRadius(ranks), count: 1 + ranks.rocketCount, nextRound: 0, nextAt: elapsed };
		}
		const volley = mount.volley;
		if (elapsed + 1e-9 < volley.nextAt) return;

		const { count, nextRound, radius } = volley;
		const travel = clamp(mount.range / 145, 0.2, 0.82);
		const pitch = mountPitch(pivotY, mount.range, 0.35);
		const forward = mount.barrel * Math.cos(pitch);
		const sin = Math.sin(mount.yaw);
		const cos = Math.cos(mount.yaw);
		const fromX = pivot.x + sin * forward;
		const fromY = pivotY - Math.sin(pitch) * mount.barrel;
		const fromZ = pivot.z + cos * forward;
		const fan = count <= 1 ? 0 : (2 * nextRound / (count - 1) - 1) * Math.min((count - 1) * 1.2, radius * 0.8);
		ecs.commands.spawn({
			drop: {
				kind: 'rocket', fromX, fromY, fromZ, radius, burrowDamage: volley.focused ? ARSENAL.rocket.burrowDamage : 0,
				x: clamp(aimTarget.x + fan * cos, -FIELD.halfWidth, FIELD.halfWidth),
				z: clamp(aimTarget.z - fan * sin, FIELD.far, FIELD.near),
				departure: elapsed, impact: elapsed + travel,
			},
		});
		volley.nextRound++;
		volley.nextAt = elapsed + ARSENAL.rocket.volleyInterval;
		if (volley.nextRound < count) return;
		mount.volley = undefined;
		mount.readyAt = Math.max(mount.readyAt, volley.nextAt);
	};
	const operateBombRack = function (ecs: GameWorld, session: Session, mount: BombMount, pivot: Point, pivotY: number) {
		const { elapsed, salvage: { ranks } } = session;
		if (!mount.volley) {
			if (elapsed + 1e-9 < mount.readyAt) return;
			mount.readyAt = elapsed + bombCadence(ranks);
			mount.volley = { radius: bombRadius(ranks), remaining: 1 + ranks.bombCount, nextAt: elapsed };
		}
		const volley = mount.volley;
		if (elapsed + 1e-9 < volley.nextAt) return;

		// Each bomb keeps its own release point, even if the rig moves or turns during the fall.
		const { x, z } = pivot;
		ecs.commands.spawn({
			drop: {
				kind: 'bomb', fromX: x, fromY: pivotY - mount.barrel, fromZ: z, x, z,
				departure: elapsed, impact: elapsed + ARSENAL.bomb.fallTime,
				radius: volley.radius, burrowDamage: ARSENAL.bomb.burrowDamage,
			},
		});
		volley.remaining--;
		volley.nextAt = elapsed + ARSENAL.bomb.volleyInterval;
		if (volley.remaining > 0) return;
		mount.volley = undefined;
		mount.readyAt = Math.max(mount.readyAt, volley.nextAt);
	};
	world.addSystem('fly the rig and operate weapons').inPhase('fixedUpdate').setPriority(60)
		.withResources(['session'])
		.addQuery('swarm', { with: ['swarm', 'localTransform'], mutates: [] })
		.runWhenEmpty()
		.setProcess(({ ecs, queries, resources: { session }, dt }) => {
			if (session.outcome !== 'active') return;
			const { action, rig, elapsed } = session;
			expireLaserBurns(session.laserBurns, elapsed);
			const range = weaponRange(session.salvage.ranks);
			for (const selection of session.pendingFocus) {
				if (selection === 'clear' || (session.focus && distanceSquared(selection, session.focus) <= ARSENAL.focusPickRadius ** 2)) {
					session.focus = undefined;
				} else if (Math.abs(selection.x) <= FIELD.halfWidth && selection.z >= FIELD.far && selection.z <= FIELD.near
					&& inFireRange(rig, selection, range)) {
					session.focus = selection;
				}
			}
			session.pendingFocus.length = 0;
			const speed = 25.5;
			const follow = 1 - Math.exp(-dt * 8.8);
			rig.vx = mix(rig.vx, action.move.x * speed, follow);
			rig.vz = mix(rig.vz, action.move.z * speed, follow);
			const nextX = rig.x + rig.vx * dt;
			const nextZ = rig.z + rig.vz * dt;
			rig.x = clamp(nextX, -FIELD.halfWidth + 2.5, FIELD.halfWidth - 2.5);
			rig.z = clamp(nextZ, FIELD.flightFar, FIELD.flightNear);
			if (nextX !== rig.x) rig.vx = 0;
			if (nextZ !== rig.z) rig.vz = 0;
			const focus = session.focus && inFireRange(rig, session.focus, range) ? session.focus : undefined;
			let rankedTargets: Point[] | undefined;
			const autoTargets = function (): readonly Point[] {
				if (rankedTargets) return rankedTargets;
				const candidates: { point: Point; pastWall: boolean; distance: number }[] = [];
				let openings: readonly Opening[] | undefined;
				for (const { components: { swarm, localTransform } } of queries.swarm) {
					if (swarm.gone) continue;
					const { x, y: z } = localTransform;
					const point = { x, z };
					if (!inFireRange(rig, point, range)) continue;
					const pastWall = z > wallHalfDepth;
					let distance: number;
					if (pastWall) {
						distance = distanceSquared(point, lift);
					} else {
						openings ??= wallOpenings(session.wall);
						// With no breach yet, fall back to the closest point on the wall.
						let lateral = openings.length > 0 ? Infinity : 0;
						for (const { left, right } of openings) lateral = Math.min(lateral, Math.max(0, left - x, x - right));
						distance = lateral ** 2 + Math.max(0, -wallHalfDepth - z) ** 2;
					}
					candidates.push({ point, pastWall, distance });
				}
				candidates.sort((a, b) => Number(b.pastWall) - Number(a.pastWall) || a.distance - b.distance);
				rankedTargets = candidates.map(({ point }) => point);
				return rankedTargets;
			};
			// The starter gun still steers the rig. Side mounts use the resulting heading for their arcs.
			const mainTarget = focus ?? autoTargets()[0];
			if (mainTarget) {
				const aim = aimFrom(rig, mainTarget);
				if (aim.range > 0) rig.yaw = turnTo(rig.yaw, aim.yaw, dt * 11.5);
			}
			const lateralX = Math.cos(rig.yaw);
			const lateralZ = -Math.sin(rig.yaw);
			rig.bank = mix(rig.bank, (rig.vx * lateralX + rig.vz * lateralZ) * 0.011, dt * 7);
			for (const mount of rig.mounts) {
				const previousBeam = mount.beam;
				mount.beam = undefined;
				const pivot = { x: rig.x + lateralX * mount.x, z: rig.z + lateralZ * mount.x };
				const pivotY = rigHeight(elapsed) + mount.height;
				if (mount.kind === 'bomb') {
					operateBombRack(ecs, session, mount, pivot, pivotY);
					continue;
				}
				const center = mount.x === 0 ? undefined : outwardYaw(rig.yaw, mount.x);
				const halfArc = ARSENAL.sideArcHalfAngle;
				const relativeYaw = center === undefined ? 0 : clamp(angleDelta(center, mount.yaw), -halfArc, halfArc);
				if (center !== undefined) mount.yaw = center + relativeYaw;
				const focused = focus !== undefined && withinMountArc(pivot, focus, center);
				const target = focused ? focus : center === undefined ? mainTarget
					: autoTargets().find((point) => withinMountArc(pivot, point, center));
				if (mount.kind === 'rocket') {
					// Keep a committed volley unless the target crosses out of this mount's arc.
					if (mount.volley && !withinMountArc(pivot, mount.volley.target, center)) {
						mount.readyAt = Math.max(mount.readyAt, mount.volley.nextAt);
						mount.volley = undefined;
					}
					operateRocketLauncher(ecs, session, mount, pivot, pivotY, target, focused);
					continue;
				}
				if (!target) continue;
				const aim = aimFrom(pivot, target);
				const { turnSpeed, rangeSpeed } = ARSENAL[mount.kind];
				const turn = turnSpeed * dt;
				const rangeStep = rangeSpeed * dt;
				if (aim.range > 0) {
					// Traverse the allowed arc rather than taking a shortcut across the hull.
					const delta = center === undefined ? angleDelta(mount.yaw, aim.yaw) : angleDelta(center, aim.yaw) - relativeYaw;
					mount.yaw += clamp(delta, -turn, turn);
				}
				// Traverse and ground aim both lag the target, so impacts sweep even when its range jumps.
				mount.range += clamp(aim.range - mount.range, -rangeStep, rangeStep);
				if (mount.kind === 'laser') {
					const radius = laserRadius(session.salvage.ranks);
					const power = laserPower(session.salvage.ranks);
					const x = pivot.x + Math.sin(mount.yaw) * mount.range;
					const z = pivot.z + Math.cos(mount.yaw) * mount.range;
					mount.beam = { x, z, radius };
					traceLaserBurns(session.laserBurns, previousBeam, mount.beam, elapsed, power);
					damageSwarm(ecs, session, x, z, radius, ARSENAL.laser.damagePerSecond * power * dt, hits);
					if (focused) damageBurrows(session, mount.beam, radius, ARSENAL.laser.burrowDamagePerSecond * power * dt);
				} else if (elapsed + 1e-9 >= mount.readyAt) {
					fireCannon(ecs, session, mount, pivot, pivotY, focused);
					const cadence = machineGunCadence(session.salvage.ranks);
					// Keep fractional ticks without allowing missed shots to bank while idle.
					mount.readyAt = (elapsed - mount.readyAt >= CLOCK.step - 1e-9 ? elapsed : mount.readyAt) + cadence;
				}
			}
		});
};

const registerImpacts = function (world: GameWorld) {
	const hits: number[] = [];
	world.addSystem('resolve delayed impacts').inPhase('fixedUpdate').setPriority(50)
		.withResources(['session'])
		.addQuery('drops', { with: ['drop'] })
		.setProcess(({ ecs, queries, resources: { session } }) => {
			if (session.outcome !== 'active') return;
			for (const { id, components: { drop } } of queries.drops) {
				if (session.elapsed < drop.impact) continue;
				const { radius, burrowDamage } = drop;
				damageSwarm(ecs, session, drop.x, drop.z, radius, ARSENAL[drop.kind].damage, hits);
				if (burrowDamage > 0) damageBurrows(session, drop, radius, burrowDamage);
				addEffect(session, drop.kind, drop.fromX, drop.fromZ, drop.x, drop.z, 0.98, radius);
				ecs.commands.removeEntity(id);
			}
		});
};

const registerLift = function (world: GameWorld) {
	world.addSystem('account for leaks and launch the lift').inPhase('fixedUpdate').setPriority(30)
		.withResources(['session'])
		.addQuery('swarm', { with: ['swarm', 'localTransform'], mutates: ['swarm'] })
		.runWhenEmpty()
		.setProcess(({ ecs, queries, resources: { session } }) => {
			if (session.outcome !== 'active') return;
			for (const { id, components: { swarm, localTransform } } of queries.swarm) {
				if (swarm.gone || Math.hypot(localTransform.x, localTransform.y - FIELD.liftZ) > 7) continue;
				swarm.gone = true;
				session.leaked++;
				session.hull = Math.max(0, CLOCK.baseHull - session.leaked * CLOCK.damagePerLeak);
				addEffect(session, 'leak', 0, 0, localTransform.x, localTransform.y, 0.34, 2.2);
				ecs.commands.removeEntity(id);
			}
			if (session.hull <= 0) session.outcome = 'lost';
			else if (session.elapsed >= CLOCK.duration) session.outcome = 'saved';
		});
};

export const createGame = async function (setup: FieldSetup, upgradeRandom = Math.random) {
	const session = newSession();
	const world = buildWorld(session);
	const spawnRng = createRandom(0x9058c3a2);
	registerArrival(world, setup, spawnRng);
	registerFlow(world);
	registerWall(world, setup);
	registerFlight(world);
	registerImpacts(world);
	registerSalvage(world);
	registerLift(world);
	await world.initialize();
	for (const [index, section] of session.wall.sections.entries()) {
		for (const side of [-1, 1]) world.spawn({
			...createLocalTransform(section.x + side * WALL.sectionWidth / 4, 0),
			...createAABBCollider(WALL.sectionWidth / 2, FIELD.wallDepth),
			...createRigidBody('static'), ...layers.barrier(), wallPiece: { section: index, side },
		});
	}
	for (const side of [-1, 1]) world.spawn({
		...createLocalTransform(side * (FIELD.halfWidth + 1), (FIELD.far + FIELD.near) / 2),
		...createAABBCollider(2, FIELD.near - FIELD.far + 20), ...createRigidBody('static'), ...layers.barrier(),
	});
	return {
		step: function (dt: number, input: FlightActions) {
			if (session.outcome !== 'active' || session.salvage.offers.length > 0) return;
			session.action = input;
			// Focus orders survive browser frames with no fixed step.
			if (input.focus !== undefined) session.pendingFocus.push(input.focus);
			world.update(dt);
			if (session.outcome === 'active') offerUpgrades(session.salvage, session.rig.mounts, upgradeRandom);
		},
		chooseUpgrade: function (id: UpgradeId) {
			const { salvage, rig, elapsed } = session;
			if (session.outcome !== 'active') return false;
			const choice = salvage.offers.find((offer) => offer.id === id);
			if (!choice) return false;
			salvage.balance -= upgradeCost(salvage.level);
			salvage.level++;
			salvage.offers = [];
			if (choice.kind === 'mount') {
				const readyAt = elapsed + (choice.family === 'cannon' ? machineGunCadence(salvage.ranks) / 2 : 0);
				rig.mounts.push(createMount(choice.family, rig.mounts.length, rig, readyAt));
			} else {
				salvage.ranks[choice.id]++;
			}
			offerUpgrades(salvage, rig.mounts, upgradeRandom);
			return true;
		},
		read: function () {
			return {
				session,
				enemies: world.getEntitiesWithQuery(['swarm', 'localTransform']),
				drops: world.getEntitiesWithQuery(['drop']),
				caches: world.getEntitiesWithQuery(['salvageCache']),
			};
		},
		discardPresses: function () {
			session.pendingFocus.length = 0;
		},
		dispose: function () { return world.dispose(); },
	};
};

export type Game = Awaited<ReturnType<typeof createGame>>;
export type GameFrame = ReturnType<Game['read']>;
