import {
	CanvasTexture, DynamicDrawUsage, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry,
	type BufferGeometry, type Material, type MeshPhongMaterial, type Scene, type Vector3,
} from 'three';
import { specs } from './armory';
import { uploadInstances } from './instances';
import { dark, Foundry, iron, livery, muzzle, sides, type Paint, type Piece } from './model-foundry';
import { makeRig, rigFrame } from './model-rigs';
import { makeDistantSoldier, makeSoldier } from './model-soldier';
import { makeArmor, makeHeli } from './model-support';
import { mounts } from './sim-space';
import type { Battle, Kind, Unit } from './types';

type ModelView = { pilot: Unit | undefined; body: 'exterior' | 'hidden' | 'cockpit'; detailScale: number };

// Match the silhouettes, hardpoints and livery at the scale of the tactical map.
// Articulate the walkers' legs and moving weapons even across the valley.
const distant = function (kind: Kind, part: Piece, p: Paint) {
	if (kind === 'soldier') return makeDistantSoldier(part, p);
	const root = new Group();
	const { height: h, radius: r } = specs[kind];
	const walker = rigFrame(kind);
	const upper = part('silhouette', function (b) {
		if (walker) {
			b.hull(p.paint, [0, 0, 0], [[h * .48, r * .72, r * .69], [h * .76, r * 1.4, r * 1.06], [h * .91, r * 1.22, r]]);
			b.box(p.trim, [0, .84 * h, -.51 * r], [.5 * r, .24 * h, .5 * r], 'glass');
			for (const slot of [0, 1] as const) {
				const [x, y, z] = mounts[kind][slot];
				const pod = specs[kind].guns[slot].burst > 1;
				b.box(p.paint, [x, y, 0], [r * .54, h * (pod ? .24 : .16), r * .86], 'stripe');
				if (!pod) b.box(iron, [x, y, -z / 2], [.18 * r, .18 * r, z]);
				b.box(p.band, [x * .8, h * .84, 0], [.41 * r, .12 * h, .58 * r]);
			}
		} else if (kind === 'heli') {
			b.hull(p.paint, [0, 0, -.68], [[.49, 1.74, 5.84], [1.81, 2.46, 7.7], [3.51, 1.6, 4.31]]);
			b.box(p.trim, [0, 2.49, 4.67], [.82, .99, 8.17], 'metal', [-.14]);
			b.box(p.band, [0, 3.51, 8.51], [.39, 2.92, .96], 'stripe', [.41]);
			b.box(p.paint, [0, 2, .27], [7.8, .23, 1.84]);
		} else if (kind === 'tank') {
			b.hull(p.paint, [0, 0, 0], [[1.78, 3.95, 4.19], [3.33, 3.18, 3.61]]);
			b.box(iron, [0, 2.62, -4.11], [.49, .49, 7.01]);
		} else {
			b.tube(iron, [0, 1.48, 0], 3.08, 3.05, 'y', 1.67);
			b.box(p.paint, [0, 4.11, 0], [4.08, 2.64, 3.41], 'stripe');
			b.box(dark, [1.26, 4.4, -2.4], [.69, .69, 4.8]);
		}
	});
	root.add(upper);
	if (kind === 'tank') root.add(part('chassis', function (b) {
		b.box(p.trim, [0, .94, 0], [4.92, 1.79, 7.76], 'armor');
	}));
	const rotor = kind === 'heli' ? part('rotor', function (b) {
		b.box(iron, [0, 4.31, 0], [15.76, .1, .45]);
		b.box(iron, [0, 4.31, 0], [.45, .1, 15.76]);
	}) : undefined;
	if (rotor) root.add(rotor);
	const legs = walker ? sides.map(function (s) {
		const leg = part('leg', function (b) {
			b.box(p.trim, [0, -.23 * h, -.025 * h], [.145 * h, .49 * h, .139 * h]);
			b.box(dark, [0, -.475 * h, -.05 * h], [.156 * h, .077 * h, .206 * h]);
		});
		leg.position.set(s * h * .114, .51 * h, 0);
		root.add(leg);
		return { leg, s };
	}) : [];
	let stride = 0;
	const pose = function (u: Unit, time: number, dt: number) {
		upper.rotation.y = kind === 'heli' ? 0 : u.hull - u.yaw;
		if (rotor) rotor.rotation.y = time * 26;
		stride += dt * (Math.abs(u.speed) / h * 5 + 1.2);
		for (const { leg, s } of legs) leg.rotation.x = s * Math.sin(stride) * Math.min(.55, Math.abs(u.speed) / h);
	};
	const muzzles = mounts[kind].map(function ([x, y, z], slot) {
		if (walker) return muzzle(upper, x, y, specs[kind].guns[slot]?.burst === 1 ? -z : -.43 * r);
		if (slot === 0 && kind !== 'heli') return muzzle(upper, x, y, -z);
		return undefined;
	});
	return { root, pose, muzzles };
};

const makeContacts = function () {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 64;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Unable to shade ground');
	const fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
	fade.addColorStop(0, '#131517b0');
	fade.addColorStop(.4, '#13151767');
	fade.addColorStop(1, '#13151700');
	ctx.fillStyle = fade;
	ctx.fillRect(0, 0, 64, 64);
	const map = new CanvasTexture(canvas);
	const material = new MeshBasicMaterial({ map, transparent: true, depthWrite: false });
	material.addEventListener('dispose', function () { map.dispose(); });
	const mesh = new InstancedMesh(new PlaneGeometry().rotateX(-Math.PI / 2), material, 128);
	mesh.frustumCulled = false;
	mesh.instanceMatrix.setUsage(DynamicDrawUsage);
	const stamp = new Object3D();
	const place = function (u: Unit) {
		if (mesh.count >= mesh.instanceMatrix.count) return;
		const size = specs[u.kind].radius * 3;
		stamp.scale.set(size, 1, size);
		stamp.position.set(u.x, u.terrain.ground(u.x, u.z) + .15, u.z);
		stamp.rotation.set(
			(u.terrain.ground(u.x, u.z - 2) - u.terrain.ground(u.x, u.z + 2)) / 4, 0,
			(u.terrain.ground(u.x + 2, u.z) - u.terrain.ground(u.x - 2, u.z)) / 4,
		);
		stamp.updateMatrix();
		mesh.setMatrixAt(mesh.count++, stamp.matrix);
	};
	return { mesh, place };
};

export const createModels = function (scene: Scene, paint: Material, charred: MeshPhongMaterial) {
	const scorched = charred.clone();
	scorched.onBeforeCompile = charred.onBeforeCompile;
	scorched.color.setHex(0x493930);
	const contacts = makeContacts();
	contacts.mesh.count = 0;
	scene.add(contacts.mesh);
	const geometry = new Map<string, BufferGeometry>();
	const build = function (unit: Unit, far: boolean) {
		const { kind, team } = unit;
		const coat = livery(team === 1);
		const pieces: Mesh[] = [];
		const part: Piece = function (name, make, minSegments) {
			const key = kind + '-' + team + '-' + name;
			let geo = geometry.get(key);
			if (!geo) {
				const batch = new Foundry(minSegments);
				make(batch);
				geo = batch.geometry();
				geometry.set(key, geo);
			}
			const mesh = new Mesh(geo, paint);
			mesh.castShadow = mesh.receiveShadow = !far;
			pieces.push(mesh);
			return mesh;
		};
		const rig = !far && rigFrame(kind) ? makeRig(kind, part, coat) : undefined;
		const detailed = far ? undefined : rig ?? (kind === 'heli' ? makeHeli(part, coat)
			: kind === 'soldier' ? makeSoldier(part, coat)
			: makeArmor(kind === 'turret', part, coat));
		const asset = detailed ?? distant(kind, part, coat);
		const frame = new Group();
		frame.add(asset.root);
		scene.add(frame);
		let collapse: ((age: number) => void) | undefined;
		const fall = function (u: Unit, age: number) {
			collapse ??= rig?.beginCollapse(u);
			collapse?.(age);
		};
		return { ...asset, rig, pieces, fall, frame, far, kind, team, seat: detailed?.seat, seated: false, death: Infinity, wreck: false, seen: 0 };
	};
	const pool = new Map<number, ReturnType<typeof build>>();
	let last = 0, generation = 0;
	const update = function ({ units, terrain, time }: Battle, eye: Vector3, { pilot, body, detailScale }: ModelView) {
		const tactical = !pilot;
		const dt = Math.max(0, time - last);
		generation++;
		contacts.mesh.count = 0;
		const place = function (u: Unit, integrity = 1) {
			let actor = pool.get(u.id);
			const distance = (eye.x - u.x) ** 2 + (eye.y - u.y) ** 2 + (eye.z - u.z) ** 2;
			// Preserve silhouette detail at the same apparent size through zoom optics.
			const threshold = (u.kind === 'soldier' ? 67 : 178) * detailScale * (actor?.far ? .92 : 1);
			// Keep the same joints throughout the fall and when zooming into a wreck.
			const far = distance > threshold ** 2 && !(u.hp <= 0 && rigFrame(u.kind));
			if (!actor || actor.far !== far || actor.kind !== u.kind || actor.team !== u.team || last > time) {
				actor?.frame.removeFromParent();
				const dead = last <= time ? actor?.death : undefined;
				actor = build(u, far);
				actor.death = dead ?? Infinity;
				pool.set(u.id, actor);
			}
			actor.seen = generation;
			const { frame } = actor;
			const seat = pilot === u && body === 'cockpit' && u.hp > 0 ? actor.seat : undefined;
			frame.visible = pilot !== u || body === 'exterior' || !!seat;
			if (actor.seated !== !!seat) {
				actor.seated = !!seat;
				if (!seat) frame.scale.setScalar(1);
				for (const piece of actor.pieces) {
					piece.visible = !seat || seat.parts.includes(piece);
					piece.castShadow = !seat;
				}
			}
			frame.position.set(u.x, u.y, u.z);
			frame.rotation.set(0, -u.hull, 0, 'YXZ');
			if (u.hp > 0) actor.pose(u, time, dt, pilot === u, !!seat);
			else {
				if (!Number.isFinite(actor.death)) actor.death = u.lastHit;
				// The tactical map caches static shadows between camera changes.
				if (actor.rig) for (const piece of actor.pieces) piece.castShadow = !tactical;
				const age = time - actor.death;
				if (actor.rig) actor.fall(u, age);
				if (!actor.wreck && (!actor.rig || age >= .84)) {
					if (!actor.rig) actor.pose(u, time, 0, false);
					actor.wreck = true;
				}
				const finish = integrity <= .5 ? scorched : charred;
				if (actor.wreck && actor.pieces[0]?.material !== finish) {
					for (const piece of actor.pieces) piece.material = finish;
				}
				const drop = Math.min(1, (time - actor.death) / (u.kind === 'soldier' ? .4 : 1.18)) ** 2;
				if (u.kind === 'soldier') {
					frame.rotation.x = drop * 1.59;
					frame.position.y += drop * specs[u.kind].height * .095;
				} else if (!actor.rig) {
					frame.rotation.z = drop * (u.kind === 'heli' ? 1.34 : -.19);
					frame.position.y -= drop * .54;
				}
			}
			if (seat) seat.place(frame, eye, u.kind === 'soldier' ? [actor.muzzles[u.equipped]] : actor.muzzles, u.terrain);
			else if (frame.visible) contacts.place(u);
		};
		// The same vehicle can still occupy a dead roster slot until reinforcement.
		for (const u of units) {
			if (u.hp > 0 || u.kind === 'soldier' || u.kind === 'turret'
				|| u.kind === 'heli' && u.y > terrain.ground(u.x, u.z)) place(u);
		}
		for (const wreck of terrain.wrecks) {
			if (wreck.collapsedAt === null) place(wreck.unit, wreck.integrity);
		}
		uploadInstances(contacts.mesh.instanceMatrix, contacts.mesh.count);
		for (const [id, actor] of pool) {
			if (actor.seen === generation) continue;
			actor.frame.removeFromParent();
			pool.delete(id);
		}
		last = time;
	};
	const dispose = function () {
		for (const actor of pool.values()) actor.frame.removeFromParent();
		pool.clear();
		for (const mesh of geometry.values()) mesh.dispose();
		geometry.clear();
		paint.dispose();
		charred.dispose();
		scorched.dispose();
		contacts.mesh.removeFromParent();
		contacts.mesh.geometry.dispose();
		contacts.mesh.material.dispose();
		contacts.mesh.dispose();
	};
	const setVisible = function(id: number, visible: boolean) {
		const actor = pool.get(id);
		if (!actor) return false;
		const previous = actor.frame.visible;
		actor.frame.visible = visible;
		return previous;
	};
	const muzzle = function (id: number, slot: 0 | 1) {
		return pool.get(id)?.muzzles[slot];
	};
	const torso = function (id: number) { return pool.get(id)?.rig?.torso; };
	return { update, dispose, muzzle, torso, setVisible };
};
