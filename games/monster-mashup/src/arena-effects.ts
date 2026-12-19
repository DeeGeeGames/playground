import * as T from 'three';
import { monster, roster } from './roster';
import { paintTexture, tau } from './arena-paint';
import type { Bolt, Figure } from './arena';

const translucent = function (color: string, opacity = 1) {
	return new T.MeshBasicMaterial({color, side: T.DoubleSide, transparent: true, opacity, depthWrite: false, fog: false});
};

const circle = function (color: string, thickness: number, opacity: number) {
	const ring = new T.Mesh(new T.RingGeometry(1 - thickness, 1, 64), translucent(color, opacity));
	ring.rotation.x = -Math.PI / 2;
	return ring;
};

export const fighterEffects = function (scene: T.Scene, index: number, id: number) {
	const team = index === 0 ? '#45eeff' : '#ff6554';
	const signature = monster(id).color;
	const base = new T.Group();
	const body = new T.Group();
	const shadow = new T.Mesh(new T.PlaneGeometry(4.6, 3.86), translucent('#0b0c28'));
	shadow.material.map = paintTexture(128, 128, function (c) {
		const gradient = c.createRadialGradient(64, 64, 0, 64, 64, 64);
		gradient.addColorStop(0, '#ffffffff');
		gradient.addColorStop(0.62, '#ffffffce');
		gradient.addColorStop(1, '#ffffff00');
		c.fillStyle = gradient;
		c.fillRect(0, 0, 128, 128);
	});
	shadow.rotation.x = -Math.PI / 2;
	const locator = circle(team, 0.05, 0.84);
	// The wind-up warns both sides whether the opponent is within reach.
	const danger = circle(signature, 0.02, 0.82);
	const wash = circle(signature, 1, 0.11);
	danger.add(wash);
	wash.rotation.x = 0;
	const marker = new T.Mesh(new T.CircleGeometry(0.32, 3, Math.PI / 2), new T.MeshBasicMaterial({color: team}));
	marker.position.set(0, 0.01, 1.86);
	marker.rotation.x = -Math.PI / 2;
	base.add(shadow, locator, marker, danger);

	const guard = new T.Mesh(new T.SphereGeometry(2.36, 20, 12, 0, Math.PI), translucent('#76e9ff', 0.17));
	const lip = circle('#c5ffff', 0.022, 0.69);
	lip.rotation.x = 0;
	lip.scale.setScalar(2.36);
	guard.add(lip);
	guard.position.set(0, 1.92, 0.14);
	const thruster = circle(signature, 0.09, 0.8);
	const flare = circle(signature, 0.04, 0.8);
	const slash = new T.Mesh(new T.RingGeometry(0.89, 1, 24, 1, 0.54, 2.07), translucent(signature));
	const edge = new T.Mesh(new T.RingGeometry(0.98, 1, 24, 1, 0.54, 2.07), translucent('#fffbed'));
	slash.add(edge);
	body.add(guard, thruster, flare, slash);
	scene.add(base, body);
	return function (figure: Figure, time: number, reduce: boolean) {
		const {x, y, z, yaw, air, phase, attack, ko, power} = figure;
		base.position.set(x, 0.022, z);
		base.visible = ko < 0.99;
		shadow.material.opacity = 0.72 / (1 + y * 0.23);
		shadow.scale.setScalar(1 + y * 0.03);
		locator.scale.setScalar(1.62 + 0.24 * air);
		locator.material.opacity = 0.47 + 0.47 * air;
		body.position.set(x, y, z);
		body.rotation.y = yaw;
		guard.visible = figure.guard;
		thruster.visible = air > 0;
		const pulse = reduce ? 0.35 : (time * 2.5) % 1;
		thruster.position.y = 0.37 - 0.86 * pulse;
		thruster.scale.setScalar(0.45 + pulse);
		thruster.material.opacity = (1 - pulse) * air;
		danger.visible = phase < 0.45 && (attack === 'ultimate' || (attack === 'special' && id === 8));
		danger.scale.setScalar(attack === 'ultimate' ? 11 : 9);
		wash.material.opacity = 0.045 + 0.22 * phase;
		const charging = attack === 'ultimate' || attack === 'special';
		flare.visible = (charging || power === 1) && ko === 0;
		flare.position.y = charging ? 2.21 : 0.35;
		flare.rotation.z = time;
		flare.rotation.x = charging ? Math.PI / 4 : Math.PI / 2;
		flare.scale.setScalar(charging ? 2.59 - Math.min(1, phase * 2) : 1.5 + 0.27 * pulse);
		flare.material.opacity = charging ? 0.9 : 0.63;
		const kick = attack === 'kick' || attack === 'slam';
		slash.visible = (kick || attack === 'jab' || attack === 'hook' || (attack === 'special' && id === 4))
			&& phase >= 0.26 && phase < 0.67;
		if (!slash.visible) return;
		const progress = (phase - 0.26) / 0.41;
		slash.material.opacity = Math.sin(Math.PI * progress) * 0.72;
		edge.material.opacity = slash.material.opacity;
		slash.position.set(0, kick ? 1.3 : 2.2, 0.4);
		slash.rotation.set(Math.PI / 2, 0, (phase - 0.45) * 3);
		if (kick) slash.rotation.y = Math.PI * 0.45;
		if (attack === 'hook' || attack === 'slam') slash.rotation.z *= -1;
		slash.scale.setScalar((kick ? 3.1 : 2.93) * (0.76 + Math.sin(progress * Math.PI) * 0.24));
	};
};

// One dynamic batch for the weapon cores, smoke chips, impact rays and all
// ten ultimate silhouettes. No per-hit GPU resources or texture uploads.
const shards = function (scene: T.Scene) {
	const shard = new T.OctahedronGeometry(1);
	const vertices = shard.getAttribute('position');
	const colors = new Float32Array(vertices.count * 4);
	for (let i = 0; i < vertices.count; i++) {
		const tip = Math.abs(vertices.getY(i));
		const light = 1 + vertices.getX(i) * 0.44;
		colors.set([light, light, 1.12, 0.97 - 0.72 * tip], i * 4);
	}
	shard.setAttribute('color', new T.BufferAttribute(colors, 4));
	const mesh = new T.InstancedMesh(shard,
		new T.MeshBasicMaterial({fog: false, vertexColors: true, transparent: true, depthWrite: false}), 900);
	const matrix = new T.Matrix4();
	const rotation = new T.Quaternion();
	const color = new T.Color();
	const scale = new T.Vector3();
	const position = new T.Vector3();
	const normal = new T.Vector3();
	const axis = new T.Vector3(0, 1, 0);
	mesh.frustumCulled = false;
	scene.add(mesh);
	const add = function (x: number, y: number, z: number, tint: string, width: number, length: number, dx = 0, dy = 1, dz = 0) {
		const i = mesh.count;
		if (i >= mesh.instanceMatrix.count) return;
		rotation.setFromUnitVectors(axis, normal.set(dx, dy, dz).normalize());
		matrix.compose(position.set(x, y, z), rotation, scale.set(width, length, width));
		mesh.setMatrixAt(i, matrix);
		mesh.setColorAt(i, color.set(tint));
		mesh.count++;
	};
	const begin = function () { mesh.count = 0; };
	const finish = function () {
		mesh.visible = mesh.count > 0;
		mesh.instanceMatrix.needsUpdate = true;
		if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
	};
	return {begin, add, finish};
};

const starburst = function () {
	return paintTexture(256, 256, function (c) {
		c.translate(128, 128);
		for (let layer = 0; layer < 2; layer++) {
			c.beginPath();
			for (let i = 0; i < 32; i++) {
				const radius = (i % 2 ? 27 : i % 4 ? 76 : 126) * (layer ? 0.7 : 1);
				c.lineTo(radius * Math.cos(tau * i / 32), radius * Math.sin(tau * i / 32));
			}
			c.closePath();
			c.fillStyle = layer ? '#fff7b2' : '#ff9813';
			c.fill();
		}
		c.beginPath();
		c.arc(0, 0, 19, 0, tau);
		c.fillStyle = '#fff';
		c.fill();
	});
};

type Emit = ReturnType<typeof shards>['add'];

// The wave's crest is the gameplay radius. Its profile belongs to its caster,
// even in a mirror match with a different costume on the second fighter.
const nova = function (emit: Emit, id: number, color: string, x: number, y: number, z: number, t: number, r: number) {
	const glow = Math.sin(Math.PI * Math.sqrt(t));
	const count = id === 0 ? 11 : id === 4 ? 18 : 32;
	for (let i = 0; i < count; i++) {
		const angle = tau * i / count + (id === 7 ? -3 : id === 4 ? 1.5 : 0.28) * t;
		const u = Math.sin(angle);
		const v = Math.cos(angle);
		// Shorten the front arc as it approaches the camera, where the
		// foreshortened wave would hide both players.
		const strength = glow * (1 - 0.83 * T.MathUtils.smoothstep(r * v, 0.6, 6));
		const a = x + u * r;
		const b = z + v * r;
		const height = strength * (i % 3 ? 1.6 : 2.5);
		const tint = i % 4 ? color : '#ffffee';
		switch (id) {
			case 0: // Lightning forks
				for (let j = 0; j < 5; j++) {
					emit(a, y + (j + 0.5) * height * 0.6, b, j % 2 ? '#fff7a3' : tint,
						0.09 * strength, 0.39 * height, (j % 2 ? 1 : -1) * 0.54, 1, 0.25);
				}
				break;
			case 1: // Tidal crest and backwash
				emit(a, y + height * 0.43, b, tint, 0.69 * strength, height, u, 1, v);
				emit(a - u * height, y + 0.25, b - v * height, '#fff1dd', 0.33 * strength, height, u, 0.19, v);
				break;
			case 2: // Echoes
				for (let j = 0; j < 3; j++) {
					emit(a - u * j, y + 2 + Math.sin(angle * 4 + j + t * tau), b - v * j, tint, 0.09 * strength, strength, v, 0.14, -u);
				}
				break;
			case 3: // Magma fountains and basalt
				emit(a, y + height * 0.65, b, tint, 0.43 * strength, height * 1.5, u * 0.33, 1, v * 0.33);
				emit(a, y + height * 2.5, b, '#582239', 0.31 * strength, height * 0.17, u, 0.4, v);
				break;
			case 4: // Paired blades
				for (const direction of [-1, 1]) emit(a, y + 1.8, b, tint, 0.19 * strength, height * 1.58, v, direction, -u);
				break;
			case 5: // Ice needles
				emit(a, y + height, b, tint, 0.57 * strength, height * 1.42, u * 0.17, 1, v * 0.17);
				break;
			case 6: // Solar corona
				emit(a - u * height, y + 1.2, b - v * height, tint, 0.38 * strength, height * 1.7, u, 0.13, v);
				break;
			case 7: // Spiral
				emit(a, y + height, b, tint, 0.32 * strength, height, v, 0.41, -u);
				emit(a - 2 * u, y + height * 0.7, b - 2 * v, '#6026aa', 0.39 * strength, height, v, -0.29, -u);
				break;
			case 8: // Sprouting branches
				emit(a, y + height, b, '#7e4228', 0.23 * strength, height, u * 0.25, 1, v * 0.25);
				for (const direction of [-1, 1]) emit(a, y + 2 * height, b, tint, 0.32 * strength, strength, v, direction, -u);
				break;
			default: // Crown
				emit(a, y + height, b, tint, 0.29 * strength, height, u * 0.22, 1, v * 0.22);
				emit(a, y + height * 2, b, '#fffad8', 0.28 * strength, 0.44 * strength);
		}
	}
};

const fractures = function (scene: T.Scene) {
	const cracks = paintTexture(256, 256, function (c) {
		c.translate(128, 128);
		c.fillStyle = '#1a142e';
		for (let i = 0; i < 13; i++) {
			c.rotate(i * 0.046 + 0.28);
			const extent = 84 + Math.sin(i * 1.47) * 40;
			c.beginPath();
			c.moveTo(-6, 0);
			c.lineTo(-11, extent * 0.44);
			c.lineTo(-4, extent * 0.63);
			c.lineTo(-10, extent);
			c.lineTo(0, extent * 0.62);
			c.lineTo(-6, extent * 0.45);
			c.lineTo(6, 0);
			c.fill();
			c.fillRect(14, extent * 0.53, 4, 6);
		}
	});
	const patches = Array.from({length: 7}, function () {
		const mesh = new T.Mesh(new T.PlaneGeometry(), translucent('#ffffff'));
		mesh.material.map = cracks;
		mesh.visible = false;
		scene.add(mesh);
		return {mesh, life: 0};
	});
	let cursor = 0;
	return {
		spawn: function (x: number, z: number, size: number) {
			const patch = patches[cursor];
			cursor = (cursor + 1) % patches.length;
			if (!patch) return;
			patch.life = 6;
			patch.mesh.visible = true;
			patch.mesh.position.set(x, 0.009, z);
			patch.mesh.scale.setScalar(Math.max(0, Math.min(size, 2 * (17.8 - Math.hypot(x, z)))));
			patch.mesh.rotation.set(-Math.PI / 2, 0, cursor * 0.73);
		},
		fade: function (dt: number) {
			for (const patch of patches) {
				if (!patch.mesh.visible) continue;
				patch.life -= dt;
				patch.mesh.material.opacity = 0.55 * Math.min(1, patch.life / 4);
				patch.mesh.visible = patch.life > 0;
			}
		},
	};
};

export const makeEffects = function (scene: T.Scene) {
	const particles = shards(scene);
	const groundDamage = fractures(scene);
	const flash = starburst();
	const effects = Array.from({length: 18}, function () {
		const ring = circle('#ffffff', 0.065, 1);
		const star = new T.Sprite(new T.SpriteMaterial({map: flash, depthTest: false, depthWrite: false, fog: false}));
		star.renderOrder = 5;
		ring.visible = star.visible = false;
		scene.add(ring, star);
		return {ring, star, kind: '', color: '', id: 0, age: 0, duration: 0, size: 0, x: 0, y: 0, z: 0};
	});
	let next = 0;
	let shake = 0;
	let last = -1;

	const effect = function (kind: string, x: number, y: number, z: number, color: string) {
		if (['jab', 'hook', 'slam', 'kick', 'grab'].includes(kind)) return;
		const fx = effects[next];
		next = (next + 1) % effects.length;
		if (!fx) return;
		const ground = ['land', 'dash', 'flight', 'charge', 'blast'].includes(kind);
		const impact = ['hit', 'heavy', 'ko', 'break', 'parry'].includes(kind);
		const size = kind === 'blast' ? 11 : kind === 'ko' ? 5.7 : kind === 'heavy' ? 3.7 : kind === 'hit' ? 2.2 : 3;
		const duration = kind === 'blast' ? 0.78 : kind === 'ko' ? 0.68 : kind === 'charge' ? 0.6 : ground ? 0.36 : 0.31;
		const tint = kind === 'parry' || kind === 'guard' ? '#80ffff' : impact ? '#ffba3a' : color;
		Object.assign(fx, {kind, color: tint, id: roster.findIndex(m => m.color === color), age: 0, duration, size, x, y, z});
		fx.ring.position.set(x, y + 0.09, z);
		fx.ring.rotation.x = ground ? -Math.PI / 2 : 0;
		fx.ring.material.color.set(tint);
		fx.ring.visible = true;
		fx.star.visible = impact;
		fx.star.position.set(x, y, z);
		fx.star.material.rotation = (x + y + z) * 1.71;
		fx.star.material.color.set(kind === 'parry' ? '#63eaff' : '#ffffff');
		if ((kind === 'heavy' && y < 2.4) || kind === 'land' || kind === 'ko' || (kind === 'blast' && y < 1)) {
			groundDamage.spawn(x, z, size * 1.5);
		}
		if (impact || kind === 'blast') shake = Math.max(shake, Math.min(0.2, size * 0.027));
	};

	const update = function (time: number, shots: readonly Bolt[], reduceMotion: boolean) {
		const dt = last === -1 ? 0 : Math.min(0.1, Math.max(0, time - last));
		last = time;
		groundDamage.fade(dt);
		particles.begin();
		for (const {x, y, z, color, size} of shots) {
			const id = roster.findIndex(m => m.color === color);
			const s = Math.max(0.4, size);
			particles.add(x, y, z, '#fffdea', s * 0.88, s);
			for (let i = 0; i < 9; i++) {
				const a = tau * i / 9 + time * (id === 7 ? -9 : 7);
				const dx = Math.sin(a);
				const dy = Math.cos(a);
				const radius = s * (id === 0 && i % 2 ? 1.27 : 0.83);
				particles.add(x + radius * dx, y + radius * dy, z + Math.cos(2 * a) * s * 0.35,
					color, s * 0.33, s * (id === 6 ? 1.37 : 0.74), id === 0 ? dx : dy, id === 0 ? dy : -dx, 0.27);
			}
		}
		for (const fx of effects) {
			if (fx.age >= fx.duration) continue;
			fx.age += dt;
			if (fx.age >= fx.duration) {
				fx.ring.visible = fx.star.visible = false;
				continue;
			}
			const {x, y, z, size, color, kind, id, ring, star} = fx;
			const t = fx.age / fx.duration;
			const radius = size * (1 - Math.pow(1 - t, kind === 'blast' ? 4 : 2));
			ring.scale.setScalar(0.22 + radius * 0.98);
			ring.material.opacity = (1 - t) * 0.87;
			star.scale.setScalar(size * (0.56 + Math.sqrt(t) * 1.2));
			star.material.opacity = Math.max(0, 1 - t * 1.87) * (reduceMotion ? 0.48 : 0.91);
			if (kind === 'blast') {
				nova(particles.add, id, color, x, y, z, t, radius);
				continue;
			}
			const rising = kind === 'flight' || kind === 'charge' || kind === 'ultimate';
			const chips = kind === 'land' || kind === 'dash' || kind === 'heavy' || kind === 'ko';
			const count = reduceMotion ? 8 : chips || rising ? 23 : 14;
			for (let i = 0; i < count; i++) {
				const a = i * 2.4 + 0.8 * x;
				const speed = 0.63 + (i % 4) * 0.15;
				const dx = Math.sin(a);
				const dz = Math.cos(a);
				const r = rising ? 2.1 - t * 1.1 : speed * radius;
				const elevation = rising ? t * size * speed : Math.sin(t * Math.PI) * speed * (1 + i % 3);
				const width = (chips ? 0.21 : 0.085) * (1 - t);
				const tint = chips && i % 3 === 0 ? '#423449' : i % 2 === 0 ? '#ffffe6' : color;
				particles.add(x + r * dx, y + elevation, z + r * dz, tint, width, width * (chips ? 1.59 : 7),
					rising ? 0.19 : dx, Math.cos(t * Math.PI), rising ? 0.15 : dz);
			}
		}
		particles.finish();
		shake *= Math.exp(-dt * 9);
		return reduceMotion ? 0 : shake;
	};
	return {effect, update};
};
