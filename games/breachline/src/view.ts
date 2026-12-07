import * as THREE from 'three';
import { ARSENAL, BURROW, FIELD, WALL, clamp, createRandom, distanceSquared, inFireRange, mix, mountPitch, rigHeight, smooth } from './field';
import type { Point } from './field';
import { burrowPhase } from './burrows';
import type { Burrow } from './burrows';
import { MAX_LASER_BURNS } from './laser-burns';
import type { LaserBurn } from './laser-burns';
import { SALVAGE, weaponRange } from './salvage';
import type { Effect, GameFrame } from './simulation';
import type { Mount } from './weapons';

type Material = THREE.Material;

const flatMaterial = function (color: number, options: THREE.MeshBasicMaterialParameters = {}) {
	return new THREE.MeshBasicMaterial({ color, ...options });
};

const litMaterial = function (color: number) {
	return new THREE.MeshLambertMaterial({ color });
};

const setFlat = function (mesh: THREE.Mesh) {
	mesh.rotation.x = -Math.PI / 2;
};

const MAX_TRACERS = 196;
const ELEVATION = Math.PI * 46 / 180;
const CENTER_Z = (FIELD.far + FIELD.near) / 2;
const water = 0x101e28;
const iron = 0x47636b;
const trim = 0x293d47;
const aqua = 0x8bf5df;

export const createView = function (canvas: HTMLCanvasElement) {
	const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
	const scene = new THREE.Scene();
	const camera = new THREE.OrthographicCamera(-50, 50, 60, -60, 0.1, 420);
	const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
	const aimPlane = ground.clone();
	const pointer = new THREE.Vector2();
	const ray = new THREE.Raycaster();
	const projected = new THREE.Vector3();
	const centered = new THREE.Vector3();
	const model = new THREE.Object3D();
	const instanceColor = new THREE.Color();
	const box = new THREE.BoxGeometry(1, 1, 1);
	const gunMetal = litMaterial(iron);
	const deep = litMaterial(trim);
	const steel = litMaterial(0x94abb0);
	const orange = flatMaterial(0xf0b86a);
	const teal = flatMaterial(aqua);
	const platformPaint = flatMaterial(0x43575c);
	const paintWorn = flatMaterial(0x637574);
	const brightPaint = flatMaterial(0x79938f);

	scene.background = new THREE.Color(water);
	camera.position.set(0, Math.sin(ELEVATION) * 157, CENTER_Z + Math.cos(ELEVATION) * 157);
	camera.lookAt(0, 0, CENTER_Z);
	camera.updateMatrixWorld();
	scene.add(new THREE.HemisphereLight(0xe0f0fa, 0x474043, 1.46));
	const key = new THREE.DirectionalLight(0xffe2c2, 1.85);
	key.position.set(-48, 90, 27);
	scene.add(key);

	const block = function (
		parent: THREE.Object3D, material: Material, x: number, y: number, z: number,
		width: number, height: number, depth: number,
	) {
		const object = new THREE.Mesh(box, material);
		object.position.set(x, y, z);
		object.scale.set(width, height, depth);
		parent.add(object);
		return object;
	};

	const mark = function (
		parent: THREE.Object3D, material: Material, x: number, z: number, width: number, depth: number,
		bearing = 0, y = 0.048,
	) {
		const marker = block(parent, material, x, y, z, width, 0.023, depth);
		marker.rotation.y = bearing;
		return marker;
	};
	const batchScenery = function (layer: THREE.Group) {
		const boxes = new Map<Material, THREE.Matrix4[]>();
		for (const child of [...layer.children]) {
			if (!(child instanceof THREE.Mesh) || child.geometry !== box || Array.isArray(child.material)) continue;
			const material: Material = child.material;
			const transforms = boxes.get(material) ?? [];
			child.updateMatrix();
			transforms.push(child.matrix);
			boxes.set(material, transforms);
			layer.remove(child);
		}
		for (const [material, transforms] of boxes) {
			const batch = new THREE.InstancedMesh(box, material, transforms.length);
			transforms.forEach((matrix, index) => batch.setMatrixAt(index, matrix));
			batch.instanceMatrix.needsUpdate = true;
			layer.add(batch);
		}
	};

	const disk = function (parent: THREE.Object3D, material: Material, radius: number, y: number, segments = 30) {
		const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, segments), material);
		setFlat(mesh);
		mesh.position.y = y;
		parent.add(mesh);
		return mesh;
	};

	const ring = function (
		parent: THREE.Object3D, material: Material, inner: number, outer: number, y: number, segments = 32,
	) {
		const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, outer, segments), material);
		setFlat(mesh);
		mesh.position.y = y;
		parent.add(mesh);
		return mesh;
	};

	const burrowInterior = flatMaterial(0x12191a);
	const burrowEdge = flatMaterial(0x77604c);
	const fracture = flatMaterial(0x38291f);
	const rubbleStone = litMaterial(0x826a53);
	const rubbleSoil = flatMaterial(0x685140);
	const burrowHealth = flatMaterial(0xffa16c);
	const healthWidth = 7;
	const burrowModels = new Map<number, ReturnType<typeof makeBurrow>>();
	function makeBurrow(burrow: Burrow) {
		const group = new THREE.Group();
		group.position.set(burrow.point.x, 0, burrow.point.z);
		scene.add(group);
		const opening = new THREE.Group();
		const signs = new THREE.Group();
		const rubble = new THREE.Group();
		group.add(opening, signs, rubble);

		disk(opening, burrowInterior, BURROW.radius, 0.084, 11).scale.y = 0.78;
		ring(opening, burrowEdge, 4.25, 4.84, 0.087, 11).scale.y = 0.8;
		disk(signs, fracture, 2.7, 0.085, 9).scale.y = 0.21;
		const ping = ring(signs, flatMaterial(0xffcc77, { transparent: true, depthWrite: false }), 6.1, 6.46, 0.14, 48);
		const random = createRandom(1237 + burrow.id);
		for (let index = 0; index < 11; index++) {
			const angle = index * Math.PI * 2 / 11;
			const x = Math.sin(angle);
			const z = Math.cos(angle);
			mark(signs, fracture, x * 3.4, z * 2.9, 0.24, 1.6 + random() * 2.8, angle + 0.38, 0.1);
			const rock = block(opening, burrowEdge, x * 4.8, 0.18, z * 3.78, 0.7 + random() * 1.3, 0.37, 0.8);
			rock.rotation.y = angle;
		}
		disk(rubble, rubbleSoil, 4.7, 0.093, 11).scale.y = 0.83;
		for (let index = 0; index < 13; index++) {
			const angle = index * 2.4;
			const offset = Math.sqrt(index / 13) * 4;
			const rock = block(rubble, rubbleStone, Math.sin(angle) * offset, 0.29, Math.cos(angle) * offset * 0.78,
				1.1 + random(), 0.45 + random() * 0.65, 0.9 + random());
			rock.rotation.set(random() * 0.6 - 0.3, angle, random() * 0.6 - 0.3);
		}
		const dust = ring(group, flatMaterial(0xc6a27c, { transparent: true, depthWrite: false }), 2.3, 4.4, 0.25, 12);
		const health = new THREE.Group();
		group.add(health);
		mark(health, burrowInterior, 0, -5.2, healthWidth + 0.4, 1.05, 0, 0.13);
		const fill = mark(health, burrowHealth, 0, -5.2, healthWidth, 0.68, 0, 0.16);
		return { group, opening, signs, ping, rubble, dust, health, fill };
	}

	const drawBurrows = function (burrows: readonly Burrow[], elapsed: number) {
		for (const burrow of burrows) {
			const phase = burrowPhase(burrow, elapsed);
			let model = burrowModels.get(burrow.id);
			if (!model && phase) {
				model = makeBurrow(burrow);
				burrowModels.set(burrow.id, model);
			}
			if (!model) continue;
			model.group.visible = phase !== undefined;
			model.signs.visible = phase === 'warning';
			model.opening.visible = phase === 'open';
			model.rubble.visible = phase === 'collapsed';
			model.dust.visible = false;
			model.health.visible = phase === 'open' && burrow.health < BURROW.health;
			if (phase === 'warning') {
				const pulse = ((elapsed - burrow.opensAt) % 1 + 1) % 1;
				model.ping.scale.setScalar(0.95 + pulse * 0.45);
				model.ping.material.opacity = 0.94 - pulse * 0.55;
			} else if (phase === 'open') {
				model.opening.scale.setScalar(0.45 + smooth((elapsed - burrow.opensAt) / 0.45) * 0.55);
				model.fill.scale.x = healthWidth * burrow.health / BURROW.health;
				model.fill.position.x = (model.fill.scale.x - healthWidth) / 2;
			} else if (burrow.collapsedAt !== undefined) {
				const age = elapsed - burrow.collapsedAt;
				model.rubble.scale.y = mix(1.7, 1, smooth(age / 0.3));
				model.dust.visible = age < 0.65;
				if (model.dust.visible) {
					model.dust.scale.setScalar(1 + age * 1.9);
					model.dust.material.opacity = 0.53 * (1 - age / 0.65);
				}
			}
		}
	};

	const span = FIELD.near - FIELD.far;
	const terrain = new THREE.Group();
	scene.add(terrain);
	const seabed = flatMaterial(0x152b36);
	block(terrain, seabed, 0, -1.05, -25, 700, 1, 650);
	const random = createRandom(0x72d183a1);
	const ripples = [flatMaterial(0x1b3641), flatMaterial(0x182f39), flatMaterial(0x213d47)];
	for (let i = 0; i < 62; i++) {
		const side = i % 2 === 0 ? 1 : -1;
		const color = ripples[i % ripples.length] ?? seabed;
		mark(terrain, color, side * (FIELD.halfWidth + 3 + random() * 65), FIELD.far + random() * span, 2 + random() * 10, 0.1 + random() * 0.19, 0, -0.526);
	}

	const outerFloor = flatMaterial(0x263a40);
	const innerFloor = flatMaterial(0x35494d);
	const base = flatMaterial(0x43535a);
	const darker = flatMaterial(0x22333a);
	block(terrain, base, 0, -0.25, CENTER_Z, FIELD.halfWidth * 2 + 2.1, 0.51, span + 2.2);
	block(terrain, outerFloor, 0, 0.001, FIELD.far / 2, FIELD.halfWidth * 2, 0.014, -FIELD.far);
	block(terrain, innerFloor, 0, 0.001, FIELD.near / 2, FIELD.halfWidth * 2, 0.014, FIELD.near);
	for (let i = FIELD.far + 6; i < FIELD.near; i += 10) mark(terrain, i < 0 ? darker : platformPaint, 0, i, FIELD.halfWidth * 2 - 1.3, 0.105);
	for (let i = -FIELD.halfWidth + 4; i < FIELD.halfWidth; i += 10) mark(terrain, darker, i, CENTER_Z, 0.11, span, 0, 0.041);
	for (const side of [-1, 1]) {
		mark(terrain, paintWorn, side * (FIELD.halfWidth - 0.7), CENTER_Z, 0.25, span);
		for (let i = FIELD.far + 5; i < FIELD.near; i += 7.4) {
			mark(terrain, paintWorn, side * (FIELD.halfWidth - 2.4), i, 1.9, 0.19);
		}
		for (let i = 0; i < 11; i++) {
			const flow = i / 10;
			mark(terrain, platformPaint, side * mix(110, 38, flow), -135 + flow * 109, 0.31, 3.1, -side * 0.35);
		}
		// Catwalk hardware remains outside the simulated opening.
		for (let i = 0; i < 4; i++) {
			const z = 10 + i * 9.7;
			block(terrain, deep, side * (FIELD.halfWidth - 1), 0.35, z, 1.5, 0.7, 4.1);
			block(terrain, gunMetal, side * (FIELD.halfWidth - 1.1), 0.86, z, 1.05, 0.35, 3.4);
		}
	}
	for (let i = -FIELD.halfWidth + 5; i < FIELD.halfWidth; i += 4.7) mark(terrain, paintWorn, i, FIELD.far + 2.6, 2.35, 0.19);
	batchScenery(terrain);
	const lift = new THREE.Group();
	lift.position.z = FIELD.liftZ;
	scene.add(lift);
	disk(lift, flatMaterial(0x263d41), 10.1, 0.059);
	ring(lift, flatMaterial(0x6b9990), 8.92, 9.22, 0.071, 40);
	ring(lift, platformPaint, 6.18, 6.34, 0.074, 30);
	for (const side of [-1, 1]) {
		for (const end of [-1, 1]) {
			mark(lift, brightPaint, 5.32 * side, 6.48 * end, 1.7, 0.16, 0, 0.075);
			mark(lift, brightPaint, 6.24 * side, 5.54 * end, 0.16, 1.7, 0, 0.075);
		}
	}
	const transport = new THREE.Group();
	lift.add(transport);
	block(transport, deep, 0, 0.55, 0.3, 6.7, 1.1, 6.7);
	block(transport, steel, 0, 1.55, 0.3, 6.05, 1.5, 5.75);
	block(transport, gunMetal, 0, 2.42, 0.3, 5.52, 0.3, 5.3);
	block(transport, deep, 0, 2.25, -3, 3.43, 1.41, 1.4);
	for (const side of [-1, 1]) {
		block(transport, gunMetal, side * 3.8, 1.0, 0.35, 1.65, 1.65, 5.65);
		block(transport, teal, side * 3.98, 1.24, 3.24, 1.02, 0.38, 0.18);
		block(transport, teal, side * 3.05, 2.07, -1.81, 0.065, 0.25, 1.25);
	}
	const gate = new THREE.Group();
	scene.add(gate);
	const wallCapacity = FIELD.halfWidth * 2 / WALL.sectionWidth * 2;
	const wallBlocks = new THREE.InstancedMesh(box, litMaterial(0xffffff), wallCapacity * 3);
	const cracks = new THREE.InstancedMesh(box, flatMaterial(0x30241f), wallCapacity * 3);
	const rubble = new THREE.InstancedMesh(box, gunMetal, wallCapacity * 2);
	for (const mesh of [wallBlocks, cracks, rubble]) {
		mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
		mesh.frustumCulled = false;
		gate.add(mesh);
	}
	let lastWall: GameFrame['session']['wall'] | undefined;
	let lastRevision = -1;
	const drawWall = function (wall: GameFrame['session']['wall']) {
		if (wall === lastWall && wall.revision === lastRevision) return;
		lastWall = wall;
		lastRevision = wall.revision;
		let blocks = 0;
		let splits = 0;
		let debris = 0;
		for (const section of wall.sections) {
			const damage = 1 - section.integrity;
			const width = (WALL.sectionWidth - section.opening) / 2;
			for (const side of [-1, 1]) {
				const x = section.x + side * (section.opening / 2 + width / 2);
				if (width > 0.001) {
					const height = 4.2 - damage * 0.6;
					stamp(wallBlocks, blocks++, x, 0.5, 0, width, 1, FIELD.wallDepth + 0.1, 0, 1, trim);
					stamp(wallBlocks, blocks++, x, 1 + (height - 1.4) / 2, 0, width, height - 1.4, FIELD.wallDepth - 0.3, 0, 1,
						damage > 0.15 ? 0x88674f : iron);
					stamp(wallBlocks, blocks++, x, height - 0.2, 0, width, 0.4, FIELD.wallDepth + 0.15, 0, 1,
						damage > 0.45 ? 0xe0a061 : 0x55737a);
					if (damage > 0.08) {
						for (const face of [-1, 1]) {
							model.position.set(x, 2.1, face * (FIELD.wallDepth / 2 + 0.065));
							model.rotation.set(0, 0, side * (0.3 + damage * 0.35));
							model.scale.set(0.08 + damage * 0.13, damage * 3.2, 0.1);
							model.updateMatrix();
							cracks.setMatrixAt(splits++, model.matrix);
						}
					}
				}
				if (section.opening > 0) {
					stamp(rubble, debris++, section.x + side * section.opening * 0.36, 0.18, side * 3.5,
						0.7, 0.35, 1.3, section.x + side, 1, iron);
				}
			}
		}
		flush(wallBlocks, blocks);
		flush(cracks, splits);
		flush(rubble, debris);
	};
	const shadow = disk(scene, flatMaterial(0x111e24, { opacity: 0.63, transparent: true, depthWrite: false }), 4.8, 0.081);
	shadow.scale.y = 0.73;
	const rig = new THREE.Group();
	const fuselage = new THREE.Group();
	rig.add(fuselage);
	scene.add(rig);
	block(fuselage, deep, 0, -0.18, -0.15, 3.4, 1.17, 4.4);
	block(fuselage, steel, 0, 0.52, 0.25, 2.9, 1.03, 4.3);
	block(fuselage, gunMetal, 0, 1.16, 0.88, 1.78, 0.53, 2.55);
	block(fuselage, teal, 0, 1.461, 1.33, 1.22, 0.11, 0.8);
	const nose = new THREE.Mesh(new THREE.ConeGeometry(1.57, 2.8, 4), steel);
	nose.rotation.x = Math.PI / 2;
	nose.position.set(0, 0.29, 2.41);
	fuselage.add(nose);
	const engines: THREE.Mesh[] = [];
	for (const side of [-1, 1]) {
		const wing = block(fuselage, gunMetal, side * 2.41, 0.04, -0.62, 3.3, 0.38, 2.6);
		wing.rotation.y = side * -0.21;
		block(fuselage, deep, side * 3.23, 0.06, -0.12, 1.38, 1.08, 4.2);
		block(fuselage, steel, side * 3.23, 0.73, -0.12, 1.19, 0.32, 3.15);
		block(fuselage, orange, side * 3.29, 0.912, 0.58, 0.35, 0.05, 1.46);
		block(fuselage, gunMetal, side * 3.35, -0.12, 2.26, 0.45, 0.48, 1.18);
		block(fuselage, teal, side * 3.23, -0.16, -2.25, 0.9, 0.48, 0.08);
		const engine = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.5, 5), flatMaterial(0x53dccc, {
			transparent: true, opacity: 0.54, depthWrite: false, blending: THREE.AdditiveBlending,
		}));
		engine.rotation.x = -Math.PI / 2;
		engine.position.set(side * 3.23, -0.16, -3.03);
		fuselage.add(engine);
		engines.push(engine);
	}
	const laserCore = flatMaterial(0xcaf5ff);
	const laserGlow = flatMaterial(0x6c91ff, { transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending });
	const laserHalo = flatMaterial(0x92b4ff, { transparent: true, opacity: 0.76, depthWrite: false });
	const mounted = new Map<Mount, ReturnType<typeof makeMount>>();
	const muzzle = new THREE.Vector3();
	const impact = new THREE.Vector3();
	function makeMount(mount: Mount) {
		const root = new THREE.Group();
		const turret = new THREE.Group();
		const barrel = new THREE.Group();
		const auxiliary = mount.x !== 0;
		root.position.set(mount.x, mount.height, 0);
		root.add(turret);
		turret.add(barrel);
		rig.add(root);
		if (auxiliary) block(root, gunMetal, -Math.sign(mount.x) * 0.42, -0.5, 0, 1.84, 0.62, 1.25);
		block(turret, steel, 0, -0.16, 0, auxiliary ? 1.22 : 0.8, 0.42, 0.93);
		if (mount.kind === 'bomb') {
			barrel.rotation.x = Math.PI / 2;
			block(barrel, deep, 0, 0, mount.barrel / 2, 1.1, 1.05, mount.barrel);
			block(barrel, orange, 0, 0, mount.barrel * 0.76, 1.17, 1.12, 0.18);
		} else if (mount.kind === 'rocket') {
			block(barrel, deep, 0, 0.11, mount.barrel / 2, 1.04, 0.67, mount.barrel);
			block(barrel, orange, 0, 0.46, mount.barrel / 2, 0.76, 0.1, mount.barrel * 0.85);
			for (const side of [-1, 1]) block(barrel, steel, side * 0.27, 0.11, mount.barrel - 0.08, 0.39, 0.42, 0.2);
		} else if (mount.kind === 'laser') {
			block(barrel, deep, 0, 0.1, mount.barrel / 2, 0.84, 0.47, mount.barrel);
			block(barrel, laserCore, 0, 0.1, mount.barrel, 0.43, 0.3, 0.13);
		} else {
			block(barrel, gunMetal, 0, 0, mount.barrel / 2, 0.48, 0.34, mount.barrel);
			block(barrel, auxiliary ? teal : orange, 0, 0.16, mount.barrel - 0.24, 0.52, 0.13, 0.34);
		}
		let rayView: { shaft: THREE.Group; core: THREE.Mesh; glow: THREE.Mesh; halo: THREE.Mesh } | undefined;
		if (mount.kind === 'laser') {
			const shaft = new THREE.Group();
			const core = block(shaft, laserCore, 0, 0, 0, 1, 1, 1);
			const glow = block(shaft, laserGlow, 0, 0, 0, 1, 1, 1);
			const halo = new THREE.Mesh(blastGeometry, laserHalo);
			scene.add(shaft, halo);
			rayView = { shaft, core, glow, halo };
		}
		return { root, turret, barrel, rayView };
	}

	const drawMounts = function (mounts: readonly Mount[], yaw: number) {
		for (const [mount, view] of mounted) {
			if (mounts.includes(mount)) continue;
			view.root.removeFromParent();
			view.rayView?.shaft.removeFromParent();
			view.rayView?.halo.removeFromParent();
			mounted.delete(mount);
		}
		for (const mount of mounts) {
			const view = mounted.get(mount) ?? makeMount(mount);
			mounted.set(mount, view);
			if (mount.kind === 'bomb') continue;
			const aimHeight = mount.kind === 'rocket' ? 0.35 : ARSENAL[mount.kind].impactHeight;
			view.turret.rotation.y = mount.yaw - yaw;
			view.barrel.rotation.x = mountPitch(rig.position.y + mount.height, mount.range, aimHeight);
			if (!view.rayView) continue;
			const { shaft, core, glow, halo } = view.rayView;
			const beam = mount.beam;
			shaft.visible = halo.visible = beam !== undefined;
			if (!beam) continue;
			muzzle.set(0, 0, mount.barrel);
			view.barrel.localToWorld(muzzle);
			impact.set(beam.x, aimHeight, beam.z);
			const length = muzzle.distanceTo(impact);
			shaft.position.copy(muzzle).lerp(impact, 0.5);
			shaft.lookAt(impact);
			const width = 0.16 + beam.radius * 0.09;
			core.scale.set(width, width, length);
			glow.scale.set(width * 2.7, width * 2.7, length);
			halo.position.set(beam.x, 0.18, beam.z);
			halo.scale.set(beam.radius, 1, beam.radius);
		}
	};

	const aimOutline = flatMaterial(0x122f33, { depthTest: false, depthWrite: false });
	const rangeRing = new THREE.Group();
	ring(rangeRing, flatMaterial(0x8de4d9, { transparent: true, opacity: 0.43, depthWrite: false }),
		ARSENAL.fireRange - 0.17, ARSENAL.fireRange + 0.17, 0.13, 96);
	scene.add(rangeRing);
	const focusMarker = new THREE.Group();
	const focusPaint = flatMaterial(0xffc177, { depthTest: false, depthWrite: false });
	ring(focusMarker, aimOutline, 2.4, 3.3, 0.15, 4).renderOrder = 7;
	ring(focusMarker, focusPaint, 2.61, 3.09, 0.16, 4).renderOrder = 8;
	disk(focusMarker, focusPaint, 0.24, 0.16, 14).renderOrder = 8;
	scene.add(focusMarker);
	const focusCursor = new THREE.Group();
	ring(focusCursor, aimOutline, 2.25, 3.16, 0.15, 4).renderOrder = 7;
	ring(focusCursor, flatMaterial(0xfce3b9, { depthTest: false, depthWrite: false }), 2.48, 2.95, 0.16, 4).renderOrder = 8;
	scene.add(focusCursor);
	const waypoint = new THREE.Group();
	ring(waypoint, teal, 0.87, 1.09, 0.1, 16);
	ring(waypoint, teal, 1.49, 1.65, 0.1, 16);
	scene.add(waypoint);

	const instanced = function (geometry: THREE.BufferGeometry, material: Material, capacity: number) {
		const mesh = new THREE.InstancedMesh(geometry, material, capacity);
		mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
		mesh.frustumCulled = false;
		mesh.count = 0;
		scene.add(mesh);
		return mesh;
	};

	const bodies = instanced(box, litMaterial(0xffffff), FIELD.maxSwarm);
	const heads = instanced(box, flatMaterial(0xffffff), FIELD.maxSwarm);
	const projectile = instanced(box, flatMaterial(0xffffff), 88);
	// An instant swarm wipe plus new arrivals before those caches expire can exceed maxSwarm.
	const cacheCapacity = FIELD.maxSwarm * 2;
	const cacheMarkers = instanced(new THREE.OctahedronGeometry(1), flatMaterial(0xffffff), cacheCapacity);
	const cacheRingGeometry = new THREE.RingGeometry(0.84, 1, 24);
	cacheRingGeometry.rotateX(-Math.PI / 2);
	const cacheRings = instanced(cacheRingGeometry, flatMaterial(0xffffff, {
		transparent: true, opacity: 0.55, depthWrite: false,
	}), cacheCapacity);
	const blastGeometry = new THREE.RingGeometry(0.87, 1, 32);
	blastGeometry.rotateX(-Math.PI / 2);
	const blastRings = instanced(blastGeometry, flatMaterial(0xffffff, {
		transparent: true, opacity: 0.81, depthWrite: false, blending: THREE.AdditiveBlending,
	}), 160);
	const fire = instanced(new THREE.IcosahedronGeometry(1, 0), flatMaterial(0xffffff, {
		transparent: true, depthWrite: false, opacity: 0.82, blending: THREE.AdditiveBlending,
	}), 240);
	const scorchGeometry = new THREE.CircleGeometry(1, 9);
	scorchGeometry.rotateX(-Math.PI / 2);
	const scorch = instanced(scorchGeometry, flatMaterial(0xffffff), MAX_LASER_BURNS);
	const embers = instanced(new THREE.IcosahedronGeometry(1, 0), flatMaterial(0xffffff, {
		transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
	}), MAX_LASER_BURNS);
	const smoke = instanced(new THREE.IcosahedronGeometry(1, 0), flatMaterial(0x7f7967, {
		transparent: true, depthWrite: false, opacity: 0.20,
	}), 96);
	const tracerGeometry = new THREE.BufferGeometry();
	const tracerPosition = new Float32Array(MAX_TRACERS * 2 * 3);
	const tracerColor = new Float32Array(tracerPosition.length);
	const tracePos = new THREE.BufferAttribute(tracerPosition, 3).setUsage(THREE.DynamicDrawUsage);
	const traceColor = new THREE.BufferAttribute(tracerColor, 3).setUsage(THREE.DynamicDrawUsage);
	tracerGeometry.setAttribute('position', tracePos);
	tracerGeometry.setAttribute('color', traceColor);
	tracerGeometry.setDrawRange(0, 0);
	const streaks = new THREE.LineSegments(tracerGeometry, new THREE.LineBasicMaterial({
		vertexColors: true, transparent: true, opacity: 0.97, depthWrite: false, blending: THREE.AdditiveBlending,
	}));
	streaks.frustumCulled = false;
	scene.add(streaks);

	let viewWidth = 0;
	let viewHeight = 0;
	let elevation = ELEVATION;
	const resize = function () {
		const width = canvas.clientWidth;
		const height = canvas.clientHeight;
		if (!width || !height || (viewWidth === width && viewHeight === height)) return;
		viewWidth = width;
		viewHeight = height;
		const ratio = Math.min(window.devicePixelRatio || 1, 1.55, Math.sqrt(1650000 / (width * height)));
		renderer.setPixelRatio(ratio);
		renderer.setSize(width, height, false);
		const aspect = width / height;
		elevation = mix(ELEVATION, Math.PI * 0.35, clamp((0.92 - aspect) / 0.37, 0, 1));
		camera.position.set(0, Math.sin(elevation) * 157, CENTER_Z + Math.cos(elevation) * 157);
		camera.lookAt(0, 0, CENTER_Z);
		camera.updateMatrixWorld();
		const vertical = Math.max(82, 100 / aspect);
		camera.top = vertical / 2;
		camera.bottom = -camera.top;
		camera.right = camera.top * aspect;
		camera.left = -camera.right;
		camera.updateProjectionMatrix();
	};

	const stamp = function (
		mesh: THREE.InstancedMesh, index: number, x: number, y: number, z: number,
		sx: number, sy: number, sz: number, yaw: number, brightness: number, color: number,
	) {
		model.position.set(x, y, z);
		model.rotation.set(0, yaw, 0);
		model.scale.set(sx, sy, sz);
		model.updateMatrix();
		mesh.setMatrixAt(index, model.matrix);
		mesh.setColorAt(index, instanceColor.setHex(color).multiplyScalar(brightness));
	};

	const flush = function (mesh: THREE.InstancedMesh, count: number) {
		mesh.count = count;
		if (count === 0) return;
		mesh.instanceMatrix.needsUpdate = true;
		if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
	};

	const drawCaches = function (frame: GameFrame) {
		const { elapsed } = frame.session;
		let count = 0;
		for (const { components: { salvageCache: { x, z, expiresAt } } } of frame.caches) {
			if (count === cacheCapacity) break;
			const pulse = Math.sin(elapsed * 5 + x);
			const brightness = expiresAt - elapsed < 4 ? 0.6 + pulse * 0.25 : 1;
			stamp(cacheMarkers, count, x, 2.9 + pulse * 0.4, z, 1.1, 1.9, 1.1, elapsed * 2, brightness, SALVAGE.color);
			stamp(cacheRings, count, x, 0.25, z, 2.75, 1, 2.75, 0, brightness, SALVAGE.color);
			count++;
		}
		flush(cacheMarkers, count);
		flush(cacheRings, count);
	};

	const drawEnemies = function (frame: GameFrame) {
		let count = 0;
		for (const { components: { swarm, localTransform } } of frame.enemies) {
			if (swarm.gone || count >= FIELD.maxSwarm) continue;
			const x = localTransform.x;
			const z = localTransform.y;
			const yaw = swarm.banked;
			const scale = swarm.size;
			const height = (0.7 + Math.sin(frame.session.elapsed * (10 + scale) + swarm.phase) * 0.18)
				* smooth((frame.session.elapsed - swarm.emergedAt) / 0.24);
			const color = swarm.phase < 2.1 ? 0xc85c40 : swarm.phase < 4.9 ? 0xa14639 : 0xe68c55;
			stamp(bodies, count, x, height * 0.53, z, 1.23 * scale, height, 1.94 * scale, yaw, 1, color);
			stamp(heads, count, x + Math.sin(yaw) * 0.61, height * 0.85, z + Math.cos(yaw) * 0.61,
				0.53 * scale, 0.3 * height, 0.54 * scale, yaw, 1, 0xffad6e);
			count++;
		}
		flush(bodies, count);
		flush(heads, count);
	};

	const drawDrops = function (frame: GameFrame) {
		let count = 0;
		for (const { components: { drop } } of frame.drops) {
			const age = frame.session.elapsed - drop.departure;
			if (age < 0 || count >= 88) continue;
			const fraction = clamp(age / (drop.impact - drop.departure), 0, 1);
			const isBomb = drop.kind === 'bomb';
			const altitude = isBomb
				? drop.fromY * (1 - fraction ** 1.75)
				: drop.fromY * (1 - fraction) + Math.sin(Math.PI * fraction) * 7;
			stamp(projectile, count++, mix(drop.fromX, drop.x, fraction), Math.max(0.35, altitude),
				mix(drop.fromZ, drop.z, fraction), isBomb ? 0.64 : 0.37, isBomb ? 1.27 : 0.36,
				isBomb ? 0.64 : 3.45, Math.atan2(drop.x - drop.fromX, drop.z - drop.fromZ),
				1, isBomb ? 0xffc480 : 0xe8fff7);
		}
		flush(projectile, count);
	};

	const drawLaserBurns = function (burns: Iterable<LaserBurn>, elapsed: number) {
		let count = 0;
		for (const { x, z, radius, life, expiresAt } of burns) {
			const remaining = expiresAt - elapsed;
			const fade = smooth(remaining / 0.55);
			const heat = Math.sqrt(clamp(remaining / life, 0, 1));
			const phase = x * 13.7 + z * 21.3;
			const flicker = 0.84 + Math.sin(elapsed * 18 + phase) * 0.16;
			const size = radius * fade;
			stamp(scorch, count, x, 0.117, z, size, 1, size * 0.86, phase, 1, 0x352019);
			stamp(embers, count++, x, 0.14 + 0.24 * heat * fade, z,
				size * 0.65, size * heat * flicker * 0.55, size * 0.52, phase, heat * fade * flicker, 0xff802c);
		}
		flush(scorch, count);
		flush(embers, count);
	};

	const drawEffects = function (effects: readonly Effect[], elapsed: number) {
		let traces = 0;
		let blasts = 0;
		let fireCount = 0;
		let smokeCount = 0;
		for (const effect of effects) {
			const age = elapsed - effect.born;
			const fraction = clamp(age / effect.life, 0, 1);
			if (effect.kind === 'cannon') {
				if (traces < MAX_TRACERS) {
					const stop = Math.min(1, 0.52 + fraction * 1.35);
					const start = Math.max(0, stop - 0.5 + fraction * 0.39);
					const brightness = 1 - fraction * 0.66;
					const at = traces++ * 6;
					tracerPosition.set([
						mix(effect.fromX, effect.x, start), mix(effect.fromY, effect.y, start), mix(effect.fromZ, effect.z, start),
						mix(effect.fromX, effect.x, stop), mix(effect.fromY, effect.y, stop), mix(effect.fromZ, effect.z, stop),
					], at);
					tracerColor.set(effect.auxiliary
						? [brightness * 0.17, brightness * 0.65, brightness * 0.58, brightness * 0.45, brightness, brightness * 0.86]
						: [brightness, brightness * 0.42, 0.045, brightness, brightness * 0.84, 0.24], at);
				}
				if (fraction > 0.23 && effect.strength > 0 && fireCount < 240) {
					stamp(fire, fireCount++, effect.x, 0.9, effect.z, 0.87, 0.74, 0.87, 0, 1 - fraction * 0.7, 0xff9e59);
				}
				continue;
			}
			if (blasts < 160) {
				const size = effect.strength * (0.38 + Math.min(1.18, fraction * 1.87));
				stamp(blastRings, blasts++, effect.x, 0.103, effect.z, size, 1, size, 0,
					(1 - fraction) ** 2, effect.kind === 'leak' ? 0xff4d40 : 0xffac55);
			}
			if (effect.kind === 'leak') continue;
			const power = effect.kind === 'bomb' ? 1.26 : 0.86;
			if (fraction < 0.46 && fireCount < 238) {
				const rise = age * 9;
				stamp(fire, fireCount++, effect.x, 1.2 + rise, effect.z, power * 2.1, 1.4 + rise * 0.86,
					power * 2.1, age * 3, 1 - fraction * 1.9, 0xff8739);
				stamp(fire, fireCount++, effect.x + 0.27, 1.5 + rise * 0.64, effect.z, power * 1.33, 1.87,
					power * 1.33, -age * 3, 1 - fraction * 2, 0xffe6ac);
			}
			if (fraction > 0.14 && smokeCount < 96) {
				const width = power * (1.34 + fraction * 2.33);
				stamp(smoke, smokeCount++, effect.x + age * 0.9, 1.6 + age * 5, effect.z - age * 1.71,
					width, width * 1.28, width, effect.x * 0.07, 0.85 - fraction * 0.2, 0xdcc7a8);
			}
		}
		flush(blastRings, blasts);
		flush(fire, fireCount);
		flush(smoke, smokeCount);
		tracerGeometry.setDrawRange(0, traces * 2);
		tracePos.needsUpdate = traces > 0;
		traceColor.needsUpdate = traces > 0;
	};

	return {
		resize,
		pointAt: function (clientX: number, clientY: number, height = 0): Point | undefined {
			const rect = canvas.getBoundingClientRect();
			if (!rect.width || !rect.height) return undefined;
			pointer.set((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2);
			ray.setFromCamera(pointer, camera);
			aimPlane.constant = -height;
			const point = ray.ray.intersectPlane(aimPlane, centered);
			return point ? { x: point.x, z: point.z } : undefined;
		},
		footprint: function () {
			const corner = function (x: number, y: number): Point {
				pointer.set(x, y);
				ray.setFromCamera(pointer, camera);
				const point = ray.ray.intersectPlane(ground, centered);
				return point ? { x: point.x, z: point.z } : { x: 0, z: 0 };
			};
			return { far: corner(-1, 1), near: corner(1, -1) };
		},
		project: function (x: number, y: number, z: number) {
			projected.set(x, y, z).project(camera);
			return { left: (projected.x + 1) * viewWidth / 2, top: (1 - projected.y) * viewHeight / 2 };
		},
		draw: function (
			frame: GameFrame, moveTo: Point | undefined, cursor: Point | undefined, play: boolean, liftTime: number,
		) {
			drawWall(frame.session.wall);
			drawBurrows(frame.session.burrows, frame.session.elapsed);
			const { elapsed, rig: state, outcome, focus, salvage } = frame.session;
			const range = weaponRange(salvage.ranks);
			const focusZ = state.z - 18;
			camera.position.set(state.x, Math.sin(elevation) * 157, focusZ + Math.cos(elevation) * 157);
			camera.lookAt(state.x, 0, focusZ);
			camera.updateMatrixWorld();
			rig.position.set(state.x, rigHeight(elapsed), state.z);
			rig.rotation.y = state.yaw;
			drawMounts(state.mounts, state.yaw);
			fuselage.rotation.set(0.035 + state.vz * 0.0038, 0, state.bank);
			shadow.position.x = state.x + 0.9;
			shadow.position.z = state.z - 1.4;
			for (const engine of engines) engine.scale.y = 0.88 + Math.sin(elapsed * 19) * 0.22;
			focusCursor.visible = play && cursor !== undefined && (!focus || distanceSquared(focus, cursor) > ARSENAL.focusPickRadius ** 2);
			if (cursor) focusCursor.position.set(cursor.x, 0, cursor.z);
			rangeRing.visible = play;
			rangeRing.position.set(state.x, 0, state.z);
			const ringScale = range / ARSENAL.fireRange;
			rangeRing.scale.set(ringScale, 1, ringScale);
			focusMarker.visible = play && !!focus;
			if (focus) {
				focusMarker.position.set(focus.x, 0, focus.z);
				focusPaint.color.setHex(inFireRange(state, focus, range) ? 0xffc177 : 0x9caaaf);
			}
			waypoint.visible = play && !!moveTo;
			if (moveTo) waypoint.position.set(moveTo.x, 0, moveTo.z);
			transport.position.y = outcome === 'saved' ? Math.min(29, liftTime * liftTime * 2.8) : 0;
			transport.position.z = outcome === 'saved' ? Math.min(16, liftTime * liftTime * 2.1) : 0;
			drawEnemies(frame);
			drawCaches(frame);
			drawDrops(frame);
			drawLaserBurns(frame.session.laserBurns.values(), elapsed);
			drawEffects(frame.session.effects, elapsed);
			renderer.render(scene, camera);
		},
		dispose: function () {
			const geometries = new Set<THREE.BufferGeometry>();
			const materials = new Set<Material>([laserCore, laserGlow, laserHalo]);
			scene.traverse((object) => {
				if (!(object instanceof THREE.Mesh || object instanceof THREE.LineSegments)) return;
				geometries.add(object.geometry);
				for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
				if (object instanceof THREE.InstancedMesh) object.dispose();
			});
			for (const geometry of geometries) geometry.dispose();
			for (const material of materials) material.dispose();
			renderer.dispose();
		},
	};
};
