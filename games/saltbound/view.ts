import * as T from 'three';
import { basin, beaconTower } from './basin';
import { type Contract } from './campaign';
import { createRig, rigHeight } from './rigs';
import { createGuns } from './guns';
import { aimPoint, distance } from './field';
import { suspension } from './suspension';
import type { Frame, Gun, Livery, Position, Sim, SimEvent, Unit, Weapon } from './types';

export const sizeView = function (renderer: T.WebGLRenderer) {
	const { clientWidth: w, clientHeight: h } = renderer.domElement;
	const factor = Math.min(1, 880 / w, 510 / h);
	renderer.setSize(Math.max(1, Math.round(w * factor)), Math.max(1, Math.round(h * factor)), false);
};
export const showroom = function (renderer: T.WebGLRenderer, frame: Frame, guns: readonly [Gun, Gun], finish?: Livery) {
	const scene = new T.Scene(),
		camera = new T.PerspectiveCamera(34, 1, 0.1, 150);
	const rig = createRig(frame, true, guns, finish);
	const sun = new T.DirectionalLight(0xffdfb7, 2.8);
	sun.position.set(-2, 4, -3);
	const h = rigHeight[frame];
	const platform = new T.Mesh(new T.CylinderGeometry(h * 0.58, h * 0.61, h * 0.09, 24), new T.MeshStandardMaterial({ color: 0x344351 }));
	platform.position.y = -h * 0.05;
	const ring = new T.Mesh(new T.RingGeometry(h * 0.535, h * 0.55, 48), new T.MeshBasicMaterial({ color: 0xff9543 }));
	ring.rotation.x = -Math.PI / 2;
	scene.add(rig.root, sun, new T.HemisphereLight(0xfffaff, 0xaeb3ca, 1.8), platform, ring);
	camera.position.set(0, h * 0.46, -h * 2.45);
	camera.lookAt(0, h * 0.45, 0);
	const draw = function (time: number) {
		camera.aspect = renderer.domElement.width / renderer.domElement.height;
		camera.fov = Math.max(34, 34 / camera.aspect);
		camera.updateProjectionMatrix();
		rig.root.rotation.y = 0.54 + 0.29 * Math.sin(time * 0.42);
		rig.pose({ time, yaw: 0.12 * Math.sin(time * 0.7), pitch: -0.09 });
		renderer.render(scene, camera);
	};
	return {
		draw,
		dispose() {
			rig.dispose();
			for (const item of [platform, ring]) {
				item.geometry.dispose();
				item.material.dispose();
			}
		},
	};
};

const bolts: Record<Weapon, number> = {
	laser: 0x45fffc,
	shotgun: 0xffc547,
	rotary: 0xffac3b,
	railgun: 0x9dbeff,
	missiles: 0xff862d,
	plasma: 0x99ff45,
};
const up = new T.Vector3(0, 1, 0);
interface Fragment {
	p: T.Vector3;
	v: T.Vector3;
	life: number;
	span: number;
	size: number;
	fire: boolean;
	tint: number;
}
interface Beam {
	a: T.Vector3;
	b: T.Vector3;
	life: number;
	color: number;
	width: number;
}
const effects = function (scene: T.Scene) {
	const batch = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 960);
	batch.frustumCulled = false;
	scene.add(batch);
	const parts: Fragment[] = [];
	const beams: Beam[] = [];
	const emit = function (at: Position, n: number, scale: number, fire: boolean, tint: number) {
		for (let i = 0; i < n && parts.length < 780; i++) {
			const span = (0.32 + Math.random() * 0.74) * (fire ? 0.68 : 1.85);
			const v = new T.Vector3(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).multiplyScalar(scale * (fire ? 26 : 5));
			parts.push({ p: new T.Vector3().copy(at), v, life: span, span, fire, tint, size: scale * (0.16 + Math.random() * (fire ? 0.6 : 1.9)) });
		}
	};
	const dummy = new T.Object3D(),
		color = new T.Color(),
		delta = new T.Vector3();
	const put = function (tint: number) {
		if (batch.count >= batch.instanceMatrix.count) return;
		dummy.updateMatrix();
		batch.setMatrixAt(batch.count, dummy.matrix);
		batch.setColorAt(batch.count++, color.set(tint));
	};
	const streak = function (a: Position, b: Position, tint: number, width: number) {
		delta.subVectors(b, a);
		dummy.position.copy(a).addScaledVector(delta, 0.5);
		dummy.scale.set(width, delta.length(), width);
		dummy.quaternion.setFromUnitVectors(up, delta.normalize());
		put(tint);
	};
	const draw = function (sim: Sim, dt: number) {
		batch.count = 0;
		for (const { beam, reserve } of sim.mounts) {
			if (!beam) continue;
			const { from, to } = beam;
			const width = (reserve ? .095 : .16) * (1 + .1 * Math.sin(sim.time * 52));
			streak(from, to, bolts.laser, width);
			dummy.position.copy(to);
			dummy.scale.setScalar(width * 4);
			put(0xf2ffff);
		}
		for (const p of sim.projectiles) {
			const rocket = p.weapon === 'missiles' && !p.target;
			if (p.weapon === 'missiles' && Math.random() < dt * 42) emit(p, 1, rocket ? .31 : .45, false, 0x9e9592);
			const tint = p.source.team === 'hostile' ? 0xff4824 : bolts[p.weapon];
			const range = delta.subVectors(p, sim.eye).length();
			if (range < 2) continue;
			const tracer = p.weapon === 'rotary' && p.source === sim.player;
			const width = Math.min(tracer ? .2 : rocket ? .43 : p.weapon === 'plasma' ? 1.15 : .65, range * .039 / (1 + sim.zoom));
			const tail = Math.min(tracer ? .022 : rocket ? .033 : .055, p.travel / Math.hypot(p.vx, p.vy, p.vz));
			streak(p, { x: p.x - p.vx * tail, y: p.y - p.vy * tail, z: p.z - p.vz * tail }, tint, width);
			dummy.position.copy(p);
			dummy.scale.setScalar(width * 1.13);
			put(0xfff4af);
		}
		for (let i = beams.length - 1; i >= 0; i--) {
			const b = beams[i];
			if (!b || b.life <= 0) {
				beams.splice(i, 1);
				continue;
			}
			streak(b.a, b.b, b.color, b.width * (0.25 + 6 * b.life));
			b.life -= dt;
		}
		for (let i = parts.length - 1; i >= 0; i--) {
			const f = parts[i];
			if (!f || (f.life -= dt) < 0) {
				parts.splice(i, 1);
				continue;
			}
			const t = f.life / f.span;
			f.v.y -= dt * (f.fire ? 21 : -2);
			f.p.addScaledVector(f.v, dt);
			if (f.p.y < 0) f.v.y = Math.abs(f.v.y) * 0.31;
			dummy.position.copy(f.p);
			dummy.rotation.set(f.life * 2, i, f.life * 3);
			dummy.scale.setScalar(f.size * (f.fire ? t : Math.sin(t * Math.PI)));
			put(f.fire ? (t > 0.82 ? 0xffffd9 : t > 0.43 ? f.tint : 0xfa4816) : f.tint);
		}
		batch.instanceMatrix.needsUpdate = true;
		if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
	};
	return {
		draw,
		emit,
		beams,
		dispose() {
			batch.geometry.dispose();
			batch.material.dispose();
			batch.dispose();
		},
	};
};
const unitView = function (scene: T.Scene, u: Unit, finish?: Livery) {
	const rig = u.kind === 'tower' ? null : createRig(u.kind, u.team === 'ally', undefined, finish);
	const tower = rig ? null : beaconTower(u.team === 'friendly');
	const object = rig?.root ?? tower;
	if (!object) throw new Error('Missing unit');
	const shadow = new T.Mesh(new T.CircleGeometry(1, 12), new T.MeshBasicMaterial({ color: 0x131728, transparent: true, opacity: 0.56 }));
	shadow.rotation.x = -Math.PI / 2;
	shadow.scale.set(u.radius * 1.6, u.radius * 1.1, 1);
	scene.add(object, shadow);
	let stride = 0;
	const draw = function (time: number, dt: number) {
		stride += u.speed * dt;
		object.position.set(u.x, u.hp <= 0 ? Math.max(0, u.y - u.dead * u.dead * 30) : u.y, u.z);
		object.rotation.y = -u.hull;
		shadow.position.set(u.x + u.radius * 0.35, 0.04, u.z);
		if (tower) tower.scale.y = Math.max(0.08, 1 - u.dead);
		rig?.pose({
			time,
			stride,
			speed: u.speed,
			yaw: u.hull - u.yaw,
			pitch: u.pitch,
			recoil: u.recoil,
			hit: u.flash,
			charge: u.charge,
			dead: u.dead * 1.42,
			leftLost: u.left <= 0,
			rightLost: u.right <= 0,
			legsLost: u.legs <= 0,
		});
	};
	return {
		draw,
		dispose() {
			rig?.dispose();
			if (tower) {
				tower.dispose();
				tower.material.dispose();
				tower.geometry.dispose();
			}
			shadow.geometry.dispose();
			shadow.material.dispose();
		},
	};
};

export const sortieView = function (renderer: T.WebGLRenderer, site: Contract, sim: Sim) {
	const world = basin(site);
	const { scene } = world;
	const ride = suspension(sim);
	const camera = Object.assign(new T.PerspectiveCamera(58, 1, 0.2, 1200), { seat: ride.seat });
	const guns = createGuns(sim.loadout.guns, ride.seat, sim.loadout.livery);
	const models = new Map<Unit, ReturnType<typeof unitView>>();
	const fx = effects(scene);
	const zone = new T.Mesh(new T.RingGeometry(0.96, 1, 72), new T.MeshBasicMaterial({ color: 0xffc337, side: T.DoubleSide }));
	zone.rotation.x = -Math.PI / 2;
	const beam = new T.Mesh(
		new T.CylinderGeometry(1, 1, 70, 12, 1, true),
		new T.MeshBasicMaterial({ color: 0xffbb45, transparent: true, opacity: 0.45, depthWrite: false })
	);
	scene.add(zone, beam);
	let left = 0,
		right = 0;
	const effect = function (e: SimEvent) {
		ride.effect(e);
		if (e.kind === 'fire') {
			const { weapon, from } = e;
			if (e.source === sim.player) {
				if (!e.mount) left = 1;
				else if (e.mount === 1) right = 1;
				if (e.pellets) {
					const a = new T.Vector3().copy(from);
					const rail = weapon === 'railgun';
					for (const to of e.pellets) fx.beams.push({
						a, b: new T.Vector3().copy(to), color: bolts[weapon], life: rail ? .19 : .08, width: rail ? .21 : .075,
					});
				}
			} else fx.emit(from, 9, 0.88, true, 0xffa128);
		}
		if (e.kind === 'kill') {
			const p = aimPoint(e.unit);
			fx.emit(p, 74, 2.7, true, 0xffb128);
			fx.emit(p, 19, 3.5, false, 0x453943);
		}
		if (e.kind === 'impact' && distance(sim.player, e.at) > 4) fx.emit(e.at, 8, e.weapon === 'plasma' ? 1.65 : 0.77, true, bolts[e.weapon]);
	};
	const draw = function (dt: number, drop: number, finish: number) {
		const { player, eye, stage, time } = sim;
		world.clock.value = time;
		for (const u of sim.units) {
			if (u === player) continue;
			let view = models.get(u);
			if (!view) {
				view = unitView(scene, u, u.team === 'ally' ? sim.loadout.livery : undefined);
				models.set(u, view);
			}
			view.draw(time, dt);
			if (u.hp === 0 && u.dead < 9 && Math.random() < dt * 6) fx.emit({ ...u, y: 2 }, 1, 1.3, false, 0x3e3844);
		}
		zone.visible = beam.visible = stage.kind !== 'clear' && stage.kind !== 'destroy' && stage.kind !== 'defend';
		zone.position.set(stage.x, 0.08, stage.z);
		zone.scale.setScalar(stage.radius ?? 30);
		beam.position.set(stage.x, 35, stage.z);
		beam.material.opacity = 0.3 + 0.18 * Math.sin(time * 4);
		fx.draw(sim, dt);
		camera.aspect = renderer.domElement.width / renderer.domElement.height;
		camera.fov = Math.max(56, Math.min(82, 70 / camera.aspect)) - sim.zoom * 32;
		camera.updateProjectionMatrix();
		camera.position.copy(eye);
		camera.position.y += drop * drop * 57;
		if (sim.status === 'won') camera.position.y += finish * finish * 43;
		const collapse = sim.status === 'lost' ? Math.min(1, finish * finish * 2) : 0;
		camera.position.y *= 1 - collapse * 0.6;
		ride.update(dt, drop);
		// The optics ride with the torso. The HUD projects the independent arm ray.
		camera.rotation.set(
			sim.torsoPitch - drop * 0.3 - collapse * 0.24 - (sim.status === 'won' ? finish * 0.42 : 0),
			-sim.torsoYaw,
			-ride.seat.roll * 0.56 + collapse * 0.3,
			'YXZ'
		);
		camera.updateMatrixWorld();
		renderer.render(scene, camera);
		guns.draw(renderer, sim, left, right);
		left = Math.max(0, left - dt * 6);
		right = Math.max(0, right - dt * 6);
	};
	return {
		camera,
		draw,
		effect,
		dispose() {
			zone.geometry.dispose();
			zone.material.dispose();
			beam.geometry.dispose();
			beam.material.dispose();
			for (const v of models.values()) v.dispose();
			world.dispose();
			fx.dispose();
			guns.dispose();
		},
	};
};
