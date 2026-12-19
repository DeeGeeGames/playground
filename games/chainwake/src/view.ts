import {
	BoxGeometry, CircleGeometry, Color, DirectionalLight, Group, HemisphereLight, IcosahedronGeometry,
	InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, OrthographicCamera,
	PlaneGeometry, Scene, TorusGeometry, WebGLRenderer,
} from 'three';
import { makeBall, makeIsland, makeVessel, type VesselKind } from './models';
import { ocean } from './ocean';
import { paints, type Career } from './career';
import type { Battle, Body, Effect } from './rules';

const { sin, cos, hypot, random, PI, min, max } = Math;
const TAU = PI * 2;
const lengths = { tug: 4.5, skiff: 3, ram: 5, gunner: 4, tower: 4, convoy: 6, mortar: 4.5, dredger: 10, carrier: 11, citadel: 11 };

interface Debris {
	x: number; y: number; z: number; vx: number; vy: number; vz: number;
	size: number; life: number; age: number; kind: 'smoke' | 'spark' | 'foam' | 'fire';
}

const stamp = new Object3D();
const tint = new Color();
const batch = function (scene: Scene, shape: CircleGeometry | BoxGeometry | TorusGeometry | IcosahedronGeometry, opacity = 1, shaded = false) {
	const surface = shaded ? new MeshLambertMaterial() : new MeshBasicMaterial({
		transparent: opacity < 1, opacity, depthWrite: opacity === 1,
	});
	const mesh = new InstancedMesh(shape, surface, 1250);
	mesh.frustumCulled = false;
	scene.add(mesh);
	return {
		reset() { mesh.count = 0; },
		put(color: number, x: number, y: number, z: number, a: number, b: number, c: number, yaw = 0, roll = 0) {
			if (mesh.count >= mesh.instanceMatrix.count) return;
			stamp.position.set(x, y, z);
			stamp.scale.set(a, b, c);
			stamp.rotation.set(roll, -yaw, 0, 'YXZ');
			stamp.updateMatrix();
			mesh.setMatrixAt(mesh.count, stamp.matrix);
			mesh.setColorAt(mesh.count++, tint.setHex(color));
		},
		flush() {
			mesh.instanceMatrix.needsUpdate = true;
			if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
		},
		dispose() { mesh.dispose(); shape.dispose(); surface.dispose(); },
	};
};

export class View {
	private readonly renderer: WebGLRenderer;
	private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 360);
	private readonly scene = new Scene();
	private readonly key = new DirectionalLight(0xffebbf, 2.15);
	private readonly sky = new HemisphereLight(0xe0f8ff, 0x97b6fd, 1.72);
	private readonly water = ocean();
	private readonly plane = new Mesh(new PlaneGeometry(520, 520), this.water.material);
	private readonly pools = new Map<string, { models: Group[]; used: number }>();
	private readonly circles = batch(this.scene, new CircleGeometry(1, 16).rotateX(-PI / 2), .46);
	private readonly foam = batch(this.scene, new CircleGeometry(1, 7).rotateX(-PI / 2), .69);
	private readonly smoke = batch(this.scene, new IcosahedronGeometry(), .74);
	private readonly sparks = batch(this.scene, new BoxGeometry());
	private readonly links = batch(this.scene, new TorusGeometry(.165, .067, 5, 8), 1, true);
	private readonly batches = [this.circles, this.foam, this.smoke, this.sparks, this.links];
	private debris: Debris[] = [];
	private battle: Battle | null = null;
	private time = 0;
	private pulse = 0;
	private zoom = 1;
	private wakeClock = 0;
	private spin = 0;
	private focusX = 0;
	private focusY = 0;
	x = 0;
	y = 0;
	width = 0;
	height = 0;
	unit = 0;
	tilt = 0;
	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false });
		this.plane.rotation.x = -PI / 2;
		this.plane.position.y = -.065;
		this.key.position.set(-6, 10, -5);
		const rim = new DirectionalLight(0xffdda0, .72);
		rim.position.set(1, 2, 6);
		this.scene.add(this.plane, this.sky, this.key, rim);
	}

	private model(key: string, make: () => Group) {
		let pool = this.pools.get(key);
		if (!pool) {
			pool = { models: [], used: 0 };
			this.pools.set(key, pool);
		}
		const i = pool.used++;
		let group = pool.models[i];
		if (!group) {
			group = pool.models[0]?.clone() ?? make();
			if (i) group.traverse(obj => {
				if (obj instanceof Mesh && obj.material instanceof MeshLambertMaterial) obj.material = obj.material.clone();
			});
			this.scene.add(group);
			pool.models.push(group);
		}
		group.visible = true;
		return group;
	}

	private island(x: number, y: number, size: number, seed: number) {
		const rock = this.model('island' + seed, () => makeIsland(seed));
		rock.position.set(x, 0, y);
		rock.scale.setScalar(size);
		rock.rotation.y = seed * .78;
		this.circles.put(0x00172d, x + .2 * size, -.04, y + .17 * size, size, 1, size);
		this.circles.put(0x48babc, x, -.05, y, 1.26 * size, 1, 1.26 * size);
		for (let i = 0; i < 26; ++i) {
			const angle = i * TAU / 26;
			const r = size * (.98 + .05 * sin(this.time * 2 + i * 6.8));
			this.foam.put(0xddffef, x + cos(angle) * r, -.01, y + sin(angle) * r, size * .05, 1, size * .18, angle);
		}
	}

	private boat(kind: VesselKind, body: Pick<Body, 'x' | 'y' | 'angle' | 'flash' | 'vx' | 'vy'>, paint: number, emit: boolean) {
		const { x, y, angle, flash, vx, vy } = body;
		const group = this.model(kind + paint, () => makeVessel(kind, paint));
		const bob = sin(this.time * 2.2 + x * .4 + y * .7);
		const fixed = kind === 'tower';
		group.position.set(x, fixed ? 0 : bob * .055, y);
		group.rotation.set(fixed ? 0 : .035 * bob, -angle, fixed ? 0 : .026 * cos(x + this.time * 2.7), 'YXZ');
		group.traverse(obj => {
			if (obj instanceof Mesh && obj.material instanceof MeshLambertMaterial) {
				obj.material.emissive.setRGB(flash * 1.8, flash * 1.4, flash);
			}
		});
		const r = lengths[kind] * .5;
		this.circles.put(0x000b21, x + r * .18, -.035, y + r * .19, r * 1.11, 1, r * (fixed ? 1 : .56), angle);
		const speed = min(1.6, hypot(vx, vy) / 9);
		const dx = cos(angle), dz = sin(angle);
		if (!fixed) {
			for (const side of [-1, 1]) {
				const a = angle - side * .34;
				this.foam.put(0xc5fffc, x + (.36 * dx - side * .31 * dz) * r, 0, y + (.36 * dz + side * .31 * dx) * r,
					(.46 + speed * .28) * r, 1, (.07 + speed * .055) * r, a);
				if (emit && speed > .08) {
					for (let i = 0; i < 3; i++) {
						const f = random() - .6;
						this.debris.push({ x: x + (dx * f - side * dz * .4) * r, y: 0, z: y + (dz * f + side * dx * .4) * r,
							vx: -dz * side * 1.5 - vx * .18, vy: 0, vz: dx * side * 1.5 - vy * .18,
							size: (.14 + random() * .27) * speed, age: 0, life: .4 + random() * .85, kind: 'foam' });
					}
				}
			}
		}
		if (emit && kind === 'tug') {
			this.debris.push({ x: x - dx * 1.12, z: y - dz * 1.12, y: 2.05, vx: -1.25 - random() * .5, vy: 1.35, vz: -.32 + random() * .42,
				size: .17 + random() * .17, life: .87 + random() * .35, age: 0, kind: 'smoke' });
		}
	}

	event(e: Effect) {
		const boom = e.kind === 'sink' || e.kind === 'special';
		const burst = boom || e.kind === 'hit' || e.kind === 'hurt';
		const water = e.kind === 'splash' || e.kind === 'boost' || e.kind === 'cast';
		if (!water && !burst && e.kind !== 'gun') return;
		if (burst) this.pulse = max(this.pulse, boom ? .43 : .2);
		for (let i = 0; i < (boom ? 62 : burst ? 26 : water ? 15 : 4); ++i) {
			const angle = random() * TAU;
			const power = random() * (boom ? 14 : 9);
			const fire = boom && i % 3 === 0;
			this.debris.push({
				x: e.x, z: e.y, y: .7, vx: cos(angle) * power * (fire ? .32 : 1),
				vz: sin(angle) * power * (fire ? .32 : 1), vy: random() * (boom ? 10 : 6),
				size: fire ? .46 + random() * .7 : .08 + random() * .17, age: 0,
				life: (.24 + random() * .35) * (boom ? 1.6 : 1), kind: fire ? 'fire' : water ? 'foam' : 'spark',
			});
		}
	}

	private particles(dt: number) {
		if (this.debris.length > 1100) this.debris.splice(0, this.debris.length - 1100);
		this.debris = this.debris.filter(p => {
			p.age += dt;
			if (p.age >= p.life) return false;
			p.x += p.vx * dt;
			p.z += p.vz * dt;
			p.y += p.vy * dt;
			const age = p.age / p.life;
			const size = p.size * (1 - age);
			switch (p.kind) {
				case 'foam':
					if (p.y > 0) p.vy -= dt * 18;
					this.foam.put(age < .47 ? 0xeaffff : 0x87d9de, p.x, max(0, p.y), p.z, size * 1.45, 1, size, p.x);
					break;
				case 'smoke':
				case 'fire': {
					const r = p.kind === 'fire' ? size : size * (.4 + 5 * age);
					const color = p.kind === 'smoke' ? 0x414052 : age < .2 ? 0xffef8f : age < .44 ? 0xff7414 : 0x322436;
					this.smoke.put(color, p.x, p.y, p.z, r, r, r, p.x, p.y);
					break;
				}
				case 'spark':
					p.vy -= dt * 15;
					this.sparks.put(age < .46 ? 0xfff9b7 : 0xff8b24, p.x, p.y, p.z, size * 4, size, size, Math.atan2(p.vz, p.vx));
			}
			return true;
		});
	}

	draw(b: Battle | null, p: Pick<Career, 'paint' | 'head'>, dt: number, width: number, height: number, region: number) {
		if (width !== this.width || height !== this.height) {
			this.width = width;
			this.height = height;
			this.renderer.setPixelRatio(min(1.6, window.devicePixelRatio, 2200 / width));
			this.renderer.setSize(width, height, false);
		}
		for (const pool of this.pools.values()) pool.used = 0;
		for (const batch of this.batches) batch.reset();
		this.time += dt;
		this.pulse *= Math.exp(-dt * 9);
		this.wakeClock += dt;
		const emit = this.wakeClock > .04;
		if (emit) this.wakeClock %= .04;
		const paint = paints[p.paint]?.color ?? 0xffb31c;
		const changed = this.battle !== b;
		if (changed) this.debris.length = 0;
		this.battle = b;
		const ball = this.model(p.head, () => makeBall(p.head));
		if (b) {
			const { ship, aim } = b;
			const towing = b.ball.state !== 'ready';
			const leadX = towing ? (b.ball.x - ship.x) * .28 : cos(aim) * 3.3;
			const leadY = towing ? (b.ball.y - ship.y) * .28 : sin(aim) * 3.3;
			const follow = changed ? 1 : 1 - Math.exp(-dt * 5);
			this.focusX += (ship.x + leadX + ship.vx * .22 - this.focusX) * follow;
			this.focusY += (ship.y + leadY + ship.vy * .22 - this.focusY) * follow;
			this.x = this.focusX + this.pulse * sin(this.time * 147);
			this.y = this.focusY + this.pulse * cos(this.time * 119);
			this.tilt = .81;
			const targetZoom = (b.dashing ? .95 : 1) * (b.range > 17 ? .92 : 1);
			this.zoom += (targetZoom - this.zoom) * (changed ? 1 : 1 - Math.exp(-dt * 10));
			this.unit = min(height / 30, width / 42) * this.zoom;
			for (const [i, island] of b.islands.entries()) {
				this.island(island.x, island.y, island.radius, (i + b.mission) % 7);
			}
			for (const foe of b.foes) this.boat(foe.kind, foe, 0, emit);
			if (b.convoy) this.boat('convoy', b.convoy, 0, emit);
			if (ship.hp > 0) this.boat('tug', ship, paint, emit);
			if (emit && ship.hp < .3 * ship.maxHp) {
				this.debris.push({ x: ship.x, y: 1, z: ship.y, vx: -1.7, vy: 2, vz: random() - .5,
					size: .45, life: 1.6, age: 0, kind: 'smoke' });
			}
			const orb = b.ball;
			ball.visible = orb.state !== 'ready';
			const dx = orb.x - ship.x, dy = orb.y - ship.y;
			const n = Math.ceil(hypot(dx, dy) / .45);
			const yaw = Math.atan2(dy, dx);
			ball.position.set(orb.x, .83, orb.y);
			ball.scale.setScalar(orb.radius);
			this.spin += dt * (orb.state === 'ready' ? 1 : 9);
			ball.rotation.set(this.spin, this.time * 1.6, .2);
			if (orb.state !== 'ready') {
				this.circles.put(0x001021, orb.x + .12, -.02, orb.y + .23, orb.radius, 1, orb.radius);
				if (emit) {
					for (const side of [-1, 1]) {
						this.debris.push({ x: orb.x, y: .06, z: orb.y, vx: -side * sin(yaw) * 3, vy: random() * 3.8,
							vz: side * cos(yaw) * 3, size: .45, life: .38, age: 0, kind: 'foam' });
					}
				}
			}
			for (let i = 1; i < n; i++) {
				const f = i / n;
				this.links.put(orb.charge >= 1 ? 0xffb122 : i % 2 ? 0xc9ccd0 : 0x3e3642,
					ship.x + dx * f, .83 - sin(PI * f) * .57, ship.y + dy * f, 1.58, 1, 1, yaw, i % 2 ? 1.55 : .19);
			}
		} else {
			const tall = height > width * 1.52;
			this.unit = tall ? min(width / 6.8, height / 12.6) : min(width / 11.3, height / 5.7);
			this.x = tall ? 0 : -width * .237 / this.unit;
			this.y = (tall ? height * .59 / this.unit : 0) - 1.12;
			this.tilt = .5;
			const angle = 2.78 + .23 * sin(this.time * .32);
			this.boat('tug', { x: 0, y: 0, angle, vx: 0, vy: 0, flash: 0 }, paint, emit);
			ball.position.set(-2.17, .48 + sin(this.time * 2) * .06, 2.74);
			ball.scale.setScalar(.77);
			ball.rotation.set(.47, this.time * .27, -.12);
			const x = 1.27 * cos(angle), y = 1.27 * sin(angle);
			for (let i = 0; i < 6; ++i) {
				const f = i / 6;
				this.links.put(0xaba9a0, x + f * (-2.17 - x), 1.14 - .64 * f, y + f * (2.74 - y), 1.46, 1, 1,
					Math.atan2(2.74 - y, -2.17 - x), i % 2 * 1.57);
			}
			this.island(3.7, -5.55, 2.48, 1);
			this.island(-4.1, -5.28, 1.88, 3);
			this.island(4.75, 3.5, 1.96, 6);
		}
		this.particles(dt);
		this.water.update(this.time, this.x, this.y, region, b?.radius ?? 300);
		this.key.color.setHex(region === 1 ? 0xffbb78 : region === 2 ? 0xd7daff : 0xffedc8);
		this.sky.color.setHex(region === 2 ? 0xa6bdec : 0xe0f8ff);
		this.camera.right = width / (2 * this.unit);
		this.camera.left = -this.camera.right;
		this.camera.top = height / (2 * this.unit);
		this.camera.bottom = -this.camera.top;
		this.camera.position.set(this.x, this.tilt * 140, this.y + Math.sqrt(1 - this.tilt ** 2) * 140);
		this.camera.lookAt(this.x, 0, this.y);
		this.camera.updateProjectionMatrix();
		for (const pool of this.pools.values()) {
			for (let i = pool.used; i < pool.models.length; i++) {
				const model = pool.models[i];
				if (model) model.visible = false;
			}
		}
		for (const batch of this.batches) batch.flush();
		this.renderer.render(this.scene, this.camera);
	}

	dispose() {
		for (const batch of this.batches) batch.dispose();
		for (const pool of this.pools.values()) {
			for (const model of pool.models) model.traverse(obj => {
				if (obj instanceof Mesh && obj.material instanceof MeshLambertMaterial) {
					obj.geometry.dispose();
					obj.material.dispose();
				}
			});
		}
		this.plane.geometry.dispose();
		this.water.material.dispose();
		this.renderer.dispose();
	}
}
