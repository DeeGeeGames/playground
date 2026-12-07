import ECSpresso from 'ecspresso';
import { createAABBCollider, createCircleCollider, defineCollisionLayers } from 'ecspresso/plugins/physics/collision';
import { createPhysics2DPlugin, createRigidBody, physics2DSystems } from 'ecspresso/plugins/physics/physics2D';
import { createSpatialIndexPlugin } from 'ecspresso/plugins/spatial/spatial-index';
import { createLocalTransform } from 'ecspresso/plugins/spatial/transform';
import {
	ARSENAL, BREACH_TARGET, CANNON_MOUNTS, CLOCK, FIELD, START_AIM, WALL, cannonPitch, clamp, createRandom, mix, rigHeight, smooth,
} from './field';
import type { FieldSetup, FlightActions, Point } from './field';
import { createWall, wallOpenings } from './wall';
import type { WallState } from './wall';

type Outcome = 'active' | 'saved' | 'lost';

interface SwarmUnit {
	lane: number;
	speed: number;
	phase: number;
	size: number;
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
	fromZ: number;
	x: number;
	z: number;
	departure: number;
	impact: number;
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

interface CannonMount {
	readonly layout: (typeof CANNON_MOUNTS)[number];
	yaw: number;
	range: number;
	ticksUntilShot: number;
}

interface Rig {
	x: number;
	z: number;
	vx: number;
	vz: number;
	yaw: number;
	bank: number;
	mounts: readonly CannonMount[];
	rocketReady: number;
	bombReady: number;
	passEnd: number;
	passYaw: number;
	nextDrop: number;
	bombSide: number;
}

interface Session {
	wall: WallState;
	elapsed: number;
	hull: number;
	outcome: Outcome;
	rig: Rig;
	aim: Point;
	action: FlightActions;
	pendingRocket: 'focus' | 'breach' | undefined;
	pendingBomb: boolean;
	spawnCredit: number;
	spawnCount: number;
	neutralized: number;
	leaked: number;
	passHits: number;
	bestPass: number;
	effects: Effect[];
}

const newSession = function (): Session {
	const x = -15;
	const z = 18;
	const yaw = Math.PI;
	const mounts = CANNON_MOUNTS.map(function (layout, index) {
		const dx = BREACH_TARGET.x - x - Math.cos(yaw) * layout.x;
		const dz = BREACH_TARGET.z - z + Math.sin(yaw) * layout.x;
		// Spread the mounts evenly across one firing cycle, with the first mount ready immediately.
		const ticksUntilShot = Math.floor(index * ARSENAL.cannon.cadenceTicks / CANNON_MOUNTS.length);
		return { layout, yaw: aimYaw(dx, dz), range: Math.hypot(dx, dz), ticksUntilShot };
	});
	return {
		wall: createWall(),
		elapsed: 0,
		hull: CLOCK.baseHull,
		outcome: 'active',
		rig: {
			x, z, vx: 0, vz: 0, yaw, bank: 0, mounts,
			rocketReady: 0, bombReady: 0, passEnd: 0, passYaw: Math.PI, nextDrop: 0, bombSide: 1,
		},
		aim: START_AIM,
		action: { move: { x: 0, z: 0 }, aim: START_AIM, focusFire: false, rocket: false, bomb: false },
		pendingRocket: undefined,
		pendingBomb: false,
		spawnCredit: 0,
		spawnCount: 0,
		neutralized: 0,
		leaked: 0,
		passHits: 0,
		bestPass: 0,
		effects: [],
	};
};

const buildWorld = function (session: Session) {
	return ECSpresso.create()
		.withPlugin(createSpatialIndexPlugin({ phases: ['fixedUpdate'], cellSize: 3.5, priority: 70 }))
		.withPlugin(createPhysics2DPlugin({ layers, integrationPriority: 80, collisionPriority: 65 }))
		.withComponentTypes<{ swarm: SwarmUnit; drop: Drop; wallPiece: WallPiece }>()
		.withResource('session', session)
		.withFixedTimestep(CLOCK.step)
		.build();
};

type GameWorld = ReturnType<typeof buildWorld>;

const enemyComponents = function (
	rng: () => number, elapsed: number, opening: boolean, sequence: number,
) {
	// Overlapping streams arrive from across the whole shelf. Bias changes as each pulse arrives.
	const drift = Math.sin(elapsed * 0.145) * 30;
	const stream = opening ? 0 : sequence % 3 === 0 ? drift : sequence % 3 === 1 ? -65 : 65;
	const x = opening
		? (rng() * 2 - 1) * FIELD.spawnHalfWidth
		: clamp(stream + (rng() + rng() - 1) * FIELD.spawnHalfWidth, -FIELD.spawnHalfWidth, FIELD.spawnHalfWidth);
	const z = opening ? FIELD.far + 14 + rng() * 34 : FIELD.far + 4 + rng() * 9;
	const size = 0.76 + rng() * 0.46;
	return {
		...createLocalTransform(x, z),
		...createCircleCollider(0.9 * size),
		...createRigidBody('dynamic', { friction: 0.05, gravityScale: 0 }),
		...layers.swarm(),
		swarm: {
			lane: clamp(x / FIELD.spawnHalfWidth + (rng() - 0.5) * 0.29, -1, 1),
			speed: 12.4 + rng() * 6.3,
			phase: rng() * 2 * Math.PI,
			size,
			banked: 0,
			gone: false,
			targetSection: Math.floor((x + FIELD.halfWidth) / WALL.sectionWidth),
			retargetAt: rng() * 0.4,
			wallContact: undefined,
		},
	};
};

const waveRate = function (elapsed: number): number {
	const stage = elapsed < 46 ? 0 : elapsed < 113 ? 1 : 2;
	const cycle = (elapsed + 3.5) % 11.8;
	const pulse = smooth((cycle - 2) / 1.3) * (1 - smooth((cycle - 7.1) / 2.2));
	return (stage === 0 ? 18 : stage === 1 ? 22 : 28) + pulse * (stage === 2 ? 36 : 27);
};

const registerArrival = function (world: GameWorld, setup: FieldSetup, rng: () => number) {
	world.addSystem('clock and exterior waves').inPhase('fixedUpdate').setPriority(100)
		.withResources(['session'])
		.addQuery('swarm', { with: ['swarm'] })
		.runWhenEmpty()
		.setProcess(({ ecs, queries, resources: { session }, dt }) => {
			if (session.outcome !== 'active') return;
			session.elapsed = Math.min(CLOCK.duration, session.elapsed + dt);
			// Keep the first advance visible. The first reinforcement pulse follows it out of the distance.
			if (session.elapsed > 3) {
				session.spawnCredit += waveRate(session.elapsed) * setup.pressure.multiplier * dt;
				while (session.spawnCredit >= 1) {
					session.spawnCredit -= 1;
					if (queries.swarm.length + 3 >= FIELD.maxSwarm) continue;
					ecs.commands.spawn(enemyComponents(rng, session.elapsed, false, ++session.spawnCount));
				}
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

const takeOut = function (ecs: GameWorld, session: Session, x: number, z: number, radius: number, ids: number[]): number {
	ids.length = 0;
	ecs.getResource('spatialIndex').queryRadiusInto(x, z, radius, ids);
	let removed = 0;
	for (const id of ids) {
		const target = ecs.getEntity(id);
		const unit = target?.components.swarm;
		if (!unit || unit.gone) continue;
		unit.gone = true; // Removal flushes after this fixed phase, so hits cannot count the same unit twice.
		ecs.commands.removeEntity(id);
		removed++;
	}
	session.neutralized += removed;
	return removed;
};

const aimYaw = function (x: number, z: number): number {
	return Math.atan2(x, z);
};

const angleDelta = function (from: number, to: number): number {
	const delta = to - from;
	return Math.atan2(Math.sin(delta), Math.cos(delta));
};

const turnTo = function (from: number, to: number, factor: number): number {
	return from + angleDelta(from, to) * factor;
};

const registerFlight = function (world: GameWorld, rng: () => number) {
	const hits: number[] = [];
	const wallHalfDepth = FIELD.wallDepth / 2;
	const spreadRng = createRandom(0x621d3e1b);
	const minSpreadCos = Math.cos(ARSENAL.cannon.spreadHalfAngle);
	const fireCannon = function (
		ecs: GameWorld, session: Session, mount: CannonMount, pivotX: number, pivotZ: number,
	) {
		const { layout, range, yaw } = mount;
		const pivotY = rigHeight(session.elapsed) + layout.height;
		const pitch = cannonPitch(pivotY, range);
		const sinYaw = Math.sin(yaw);
		const cosYaw = Math.cos(yaw);
		const sinPitch = Math.sin(pitch);
		const cosPitch = Math.cos(pitch);
		const fromX = pivotX + sinYaw * cosPitch * layout.barrel;
		const fromY = pivotY - sinPitch * layout.barrel;
		const fromZ = pivotZ + cosYaw * cosPitch * layout.barrel;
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
		const count = groundTravel <= ARSENAL.cannon.maxTravel ? takeOut(ecs, session, x, z, ARSENAL.cannon.radius, hits) : 0;
		session.effects.push({
			kind: 'cannon', fromX, fromY, fromZ, x, y, z, born: session.elapsed, life: 0.115,
			strength: count, auxiliary: layout.auxiliary,
		});
	};
	world.addSystem('fly the rig and operate weapons').inPhase('fixedUpdate').setPriority(60)
		.withResources(['session'])
		.addQuery('swarm', { with: ['swarm', 'localTransform'], mutates: [] })
		.runWhenEmpty()
		.setProcess(({ ecs, queries, resources: { session }, dt }) => {
			if (session.outcome !== 'active') return;
			const { action, rig, elapsed } = session;
			const wantsBomb = session.pendingBomb;
			const rocketMode = session.pendingRocket;
			const needsFocusTarget = action.focusFire || rocketMode === 'focus';
			session.pendingBomb = false;
			session.pendingRocket = undefined;
			const move = Math.hypot(action.move.x, action.move.z);
			let directedX = action.move.x;
			let directedZ = action.move.z;
			const groundYaw = aimYaw(action.aim.x - rig.x, action.aim.z - rig.z);
			if (wantsBomb && elapsed >= rig.bombReady) {
				const speed = Math.hypot(rig.vx, rig.vz);
				rig.passYaw = move > 0.18 ? aimYaw(directedX, directedZ) : speed > 6 ? aimYaw(rig.vx, rig.vz) : groundYaw;
				rig.bombReady = elapsed + ARSENAL.bomb.cooldown;
				rig.passEnd = elapsed + ARSENAL.bomb.duration;
				rig.nextDrop = elapsed;
				session.passHits = 0;
			}
			const inPass = elapsed < rig.passEnd;
			if (inPass) {
				if (move > 0.18) rig.passYaw = turnTo(rig.passYaw, aimYaw(directedX, directedZ), dt * 4.3);
				directedX = Math.sin(rig.passYaw);
				directedZ = Math.cos(rig.passYaw);
			}
			const speed = inPass ? 28.5 : 25.5;
			const follow = 1 - Math.exp(-dt * (inPass ? 7.8 : 8.8));
			rig.vx = mix(rig.vx, directedX * speed, follow);
			rig.vz = mix(rig.vz, directedZ * speed, follow);
			const nextX = rig.x + rig.vx * dt;
			const nextZ = rig.z + rig.vz * dt;
			rig.x = clamp(nextX, -FIELD.halfWidth + 2.5, FIELD.halfWidth - 2.5);
			rig.z = clamp(nextZ, FIELD.flightFar, FIELD.flightNear);
			if (nextX !== rig.x) rig.vx = 0;
			if (nextZ !== rig.z) rig.vz = 0;
			rig.yaw = turnTo(rig.yaw, inPass ? rig.passYaw : groundYaw, dt * 11.5);
			rig.bank = mix(rig.bank, (rig.vx * Math.cos(rig.yaw) - rig.vz * Math.sin(rig.yaw)) * 0.011, dt * 7);
			session.aim = action.aim;

			const openings = wallOpenings(session.wall);
			const opening = openings.reduce<(typeof openings)[number] | undefined>(function (nearest, candidate) {
				const center = (candidate.left + candidate.right) / 2;
				return !nearest || Math.abs(center - rig.x) < Math.abs((nearest.left + nearest.right) / 2 - rig.x) ? candidate : nearest;
			}, undefined);
			let anchor = BREACH_TARGET;
			if (opening) anchor = { x: (opening.left + opening.right) / 2, z: 0 };
			else {
				let weakness = 0;
				for (const section of session.wall.sections) {
					const score = 1 - section.integrity;
					if (score <= weakness) continue;
					weakness = score;
					anchor = { x: section.x, z: -wallHalfDepth };
				}
			}
			let breachTarget = anchor;
			let breachOccupied = false;
			let nearestToBreach = Infinity;
			let nearestToRig = Infinity;
			let focusTarget: Point | undefined;
			for (const { components: { swarm, localTransform } } of queries.swarm) {
				if (swarm.gone) continue;
				const { x, y: z } = localTransform;
				if (!breachOccupied) {
					const dx = x - anchor.x;
					const dz = z - anchor.z;
					if (opening && x >= opening.left && x <= opening.right && Math.abs(z) <= wallHalfDepth) {
						breachOccupied = true;
						breachTarget = anchor;
						if (!needsFocusTarget) break;
					} else {
						const distanceSquared = dx * dx + dz * dz;
						if (distanceSquared < nearestToBreach) {
							nearestToBreach = distanceSquared;
							breachTarget = { x, z };
						}
					}
				}
				if (needsFocusTarget) {
					const dx = x - rig.x;
					const dz = z - rig.z;
					const distanceSquared = dx * dx + dz * dz;
					if (distanceSquared < nearestToRig) {
						nearestToRig = distanceSquared;
						focusTarget = { x, z };
					}
				}
			}
			const sideTarget = action.focusFire && focusTarget ? focusTarget : breachTarget;
			const lateralX = Math.cos(rig.yaw);
			const lateralZ = -Math.sin(rig.yaw);
			const turn = ARSENAL.cannon.turnSpeed * dt;
			const rangeStep = ARSENAL.cannon.rangeSpeed * dt;
			for (const mount of rig.mounts) {
				const target = mount.layout.auxiliary ? sideTarget : breachTarget;
				const pivotX = rig.x + lateralX * mount.layout.x;
				const pivotZ = rig.z + lateralZ * mount.layout.x;
				const dx = target.x - pivotX;
				const dz = target.z - pivotZ;
				const range = Math.hypot(dx, dz);
				if (range > 0) mount.yaw += clamp(angleDelta(mount.yaw, aimYaw(dx, dz)), -turn, turn);
				// Traverse and ground aim both lag the target, so impacts sweep even when its range jumps.
				mount.range += clamp(range - mount.range, -rangeStep, rangeStep);
				if (mount.ticksUntilShot > 0) {
					mount.ticksUntilShot--;
					continue;
				}
				fireCannon(ecs, session, mount, pivotX, pivotZ);
				mount.ticksUntilShot = ARSENAL.cannon.cadenceTicks - 1;
			}
			if (rocketMode && elapsed >= rig.rocketReady) {
				const rocketTarget = rocketMode === 'focus' && focusTarget ? focusTarget : breachTarget;
				rig.rocketReady = elapsed + ARSENAL.rocket.cooldown;
				const travel = clamp(Math.hypot(rocketTarget.x - rig.x, rocketTarget.z - rig.z) / 145, 0.2, 0.82);
				for (let i = 0; i < 5; i++) {
					const fan = i - 2;
					ecs.commands.spawn({
						drop: {
							kind: 'rocket', fromX: rig.x + fan * 0.62, fromZ: rig.z,
							x: clamp(rocketTarget.x + fan * 2.6 + rng() - 0.5, -FIELD.halfWidth, FIELD.halfWidth),
							z: rocketTarget.z + Math.sin(i * 2.2) * 2.9,
							departure: elapsed + i * 0.052, impact: elapsed + travel + i * 0.073,
						},
					});
				}
			}
			if (inPass && elapsed >= rig.nextDrop) {
				rig.nextDrop += ARSENAL.bomb.interval;
				rig.bombSide *= -1;
				const lateral = rig.bombSide * (2.4 + rng());
				const x = rig.x + Math.cos(rig.passYaw) * lateral;
				const z = rig.z - Math.sin(rig.passYaw) * lateral;
				ecs.commands.spawn({
					drop: {
						kind: 'bomb', fromX: x, fromZ: z,
						x: clamp(x + rig.vx * 0.14, -FIELD.halfWidth, FIELD.halfWidth),
						z: clamp(z + rig.vz * 0.14, FIELD.far, FIELD.near),
						departure: elapsed, impact: elapsed + 0.43 + rng() * 0.06,
					},
				});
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
				const radius = ARSENAL[drop.kind].radius;
				const count = takeOut(ecs, session, drop.x, drop.z, radius, hits);
				if (drop.kind === 'bomb') {
					session.passHits += count;
					session.bestPass = Math.max(session.bestPass, session.passHits);
				}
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

export const createGame = async function (setup: FieldSetup) {
	const session = newSession();
	const world = buildWorld(session);
	const spawnRng = createRandom(0x9058c3a2);
	registerArrival(world, setup, spawnRng);
	registerFlow(world);
	registerWall(world, setup);
	registerFlight(world, createRandom(0x47dd0635));
	registerImpacts(world);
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
	const openingCount = Math.round(CLOCK.openingSwarm * setup.pressure.multiplier);
	for (let index = 0; index < openingCount; index++) world.spawn(enemyComponents(spawnRng, 0, true, index));
	return {
		step: function (dt: number, input: FlightActions) {
			session.action = input;
			// Button presses survive browser frames with no fixed step.
			if (input.rocket) session.pendingRocket ??= input.focusFire ? 'focus' : 'breach';
			session.pendingBomb ||= input.bomb;
			world.update(dt);
		},
		read: function () {
			return {
				session,
				enemies: world.getEntitiesWithQuery(['swarm', 'localTransform']),
				drops: world.getEntitiesWithQuery(['drop']),
			};
		},
		discardPresses: function () {
			session.pendingRocket = undefined;
			session.pendingBomb = false;
		},
		dispose: function () { return world.dispose(); },
	};
};

export type Game = Awaited<ReturnType<typeof createGame>>;
export type GameFrame = ReturnType<Game['read']>;
