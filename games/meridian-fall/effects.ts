import {
	AdditiveBlending, CanvasTexture, Color, CylinderGeometry, DoubleSide, Euler, Group, Mesh, MeshBasicMaterial, RingGeometry,
	ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, Vector3,
} from 'three';
import type { Battle, Faction, Vessel } from './types';
import { pelagicEmitter } from './pelagic';

const palette = { union: 0x21beff, crown: 0xff4512, choir: 0xb34dff };
const torpedo = { union: 0xff9028, crown: 0xff283b, choir: 0xff66de };
const up = new Vector3(0, 1, 0);
const halo = function () {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 128;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		const light = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
		for (const [p, a] of [[0, 1], [.08, 1], [.15, .66], [.36, .21], [.6, .06], [1, 0]] as const)
			light.addColorStop(p, 'rgba(255,255,255,' + a + ')');
		ctx.fillStyle = light;
		ctx.fillRect(0, 0, 128, 128);
	}
	return new CanvasTexture(canvas);
};

const shell = function () {
	const opacity = { value: 0 };
	const pulse = { value: 0 };
	const point = { value: new Vector3() };
	const tint = { value: new Color() };
	const material = new ShaderMaterial({
		uniforms: { opacity, pulse, point, tint },
		blending: AdditiveBlending, depthWrite: false, transparent: true,
		vertexShader: `
		varying vec3 local;
		varying float rim;
		void main() {
			local = position;
			vec4 mv = modelViewMatrix * vec4(position, 1.);
			rim = 1. - abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
			gl_Position = projectionMatrix * mv;
		}`,
		fragmentShader: `
		uniform float opacity, pulse;
		uniform vec3 point, tint;
		varying float rim;
		varying vec3 local;
		void main() {
			float d = distance(local, point);
			float wave = exp(-abs(d - pulse * 1.6) * 13.);
			float flash = exp(-d * 3.8);
			float lines = pow(abs(cos(93. * d - 20. * pulse)), 18.);
			float alpha = .045 + .56 * pow(rim, 2.4) + flash * (2.1 + lines) + wave * .55;
			gl_FragColor = vec4(tint + flash * .9, alpha * opacity);
			#include <colorspace_fragment>
		}`,
	});
	return { material, opacity, pulse, point, tint };
};

export const createEffects = function (root: Group) {
	const map = halo();
	const sphere = new SphereGeometry(1, 40, 24);
	const shaft = new CylinderGeometry(1, 1, 1, 7);
	const ring = new RingGeometry(.96, 1, 64);
	const blend = { transparent: true, blending: AdditiveBlending, depthWrite: false };
	const glow = function () {
		const sprite = new Sprite(new SpriteMaterial({ ...blend, map }));
		root.add(sprite);
		return sprite;
	};
	const line = function () {
		const bolt = new Mesh(shaft, new MeshBasicMaterial(blend));
		root.add(bolt);
		return bolt;
	};
	const bubble = function () {
		const uniforms = shell();
		const mesh = new Mesh(sphere, uniforms.material);
		root.add(mesh);
		return { ...uniforms, mesh };
	};
	const blast = function () {
		const mesh = new Mesh(ring, new MeshBasicMaterial({ ...blend, color: 0xffad57, side: DoubleSide }));
		root.add(mesh);
		return mesh;
	};
	const lights: Sprite[] = [];
	const lines: ReturnType<typeof line>[] = [];
	const shields: ReturnType<typeof bubble>[] = [];
	const rings: ReturnType<typeof blast>[] = [];
	let lightIndex = 0, lineIndex = 0, shieldIndex = 0, ringIndex = 0;
	const shine = function (point: Vector3, color: number, size: number, alpha: number, aspect = 1) {
		const sprite = lights[lightIndex++] ?? glow();
		if (lightIndex > lights.length) lights.push(sprite);
		sprite.position.copy(point);
		sprite.material.color.setHex(color);
		sprite.material.opacity = alpha;
		sprite.scale.set(size, size * aspect, 1);
		sprite.visible = true;
	};
	const ray = function (a: Vector3, b: Vector3, color: number, width: number, alpha: number) {
		const bolt = lines[lineIndex++] ?? line();
		if (lineIndex > lines.length) lines.push(bolt);
		bolt.visible = true;
		bolt.position.copy(a).lerp(b, .5);
		bolt.scale.set(width, a.distanceTo(b), width);
		bolt.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
		bolt.material.color.setHex(color);
		bolt.material.opacity = alpha;
	};
	const shield = function (ship: Vessel, hit: Vector3, age: number, active: boolean) {
		const item = shields[shieldIndex++] ?? bubble();
		if (shieldIndex > shields.length) shields.push(item);
		const mesh = item.mesh;
		mesh.visible = true;
		mesh.position.copy(ship.position);
		mesh.rotation.set(ship.pitch, ship.yaw, ship.bank, 'YXZ');
		if (ship.hull === 'station') mesh.scale.setScalar(.6);
		else mesh.scale.set(.55, .31, .64);
		mesh.scale.multiplyScalar(ship.length);
		item.point.value.copy(mesh.worldToLocal(hit.clone())).normalize();
		item.pulse.value = age;
		item.opacity.value = active ? .42 : 1 - age;
		item.tint.value.setHex(ship.faction === 'choir' ? 0xa37aff : 0x27baff);
	};

	type Animation = { born: number; duration: number; draw(progress: number): void };
	let effects: Animation[] = [];
	let shake = 0;
	const explode = function (center: Vector3, size: number, progress: number) {
		const scale = size * (1 - Math.exp(-progress * 12));
		const intensity = (1 - progress) ** 2;
		shine(center, 0xff5512, scale * 3, intensity);
		shine(center, 0xffedbd, scale * 1.5, intensity * 1.6);
		shine(center, 0xffdfab, size * 6, intensity, .04);
		const mesh = rings[ringIndex++] ?? blast();
		if (ringIndex > rings.length) rings.push(mesh);
		mesh.visible = true;
		mesh.position.copy(center);
		mesh.rotation.x = 1.35;
		mesh.scale.setScalar(size * (progress * 2.4 + .2));
		mesh.material.opacity = intensity * .58;
		for (let i = 0; i < 18; i++) {
			const dir = new Vector3(Math.sin(i * 2.4), Math.sin(i * 7) * .7, Math.cos(i * 2.4));
			const pos = center.clone().addScaledVector(dir, size * progress * (1.4 + .7 * Math.cos(i)));
			ray(pos, pos.clone().addScaledVector(dir, .07 * size), 0xffb352, .055, 1 - progress);
		}
	};
	const emit = function (battle: Battle) {
		for (const e of battle.events) {
			const target = battle.ships.find(ship => ship.id === e.target);
			if (!target) continue;
			const born = battle.time;
			if (e.kind === 'destroy') {
				const center = target.position.clone();
				const large = target.hull === 'dreadnought' || target.hull === 'station';
				const span = large ? .9 : .48;
				const axis = new Vector3(0, 0, 1).applyEuler(new Euler(target.pitch, target.yaw, target.bank, 'YXZ'));
				// Secondary explosions travel down the keel before the reactor lets go.
				for (const end of [-1, 1]) {
					const spot = center.clone().addScaledVector(axis, end * .34 * target.length);
					effects.push({ born: born + (end + 1) * span * .21, duration: .79, draw(p) {
						shine(spot, 0xff510b, target.length * 1.3, 1 - p);
						shine(spot, 0xffefce, target.length * .62, 1 - p);
					} });
				}
				effects.push({ born: born + span * .62, duration: large ? 2.3 : 1.68, draw(p) { explode(center, target.length, p); } });
				shake = Math.max(shake, target.id === battle.player ? .37 : .08);
			}
			if (e.kind === 'beam') {
				const source = battle.ships.find(ship => ship.id === e.source);
				if (!source) continue;
				const color = palette[source.faction];
				const side = Math.sin(born * 40) > 0 ? 1 : -1;
				const offset = source.faction === 'union' && source.hull !== 'station' && source.hull !== 'transport'
					? new Vector3(...pelagicEmitter(source.hull, side)).multiplyScalar(source.length / 10)
					: new Vector3(side * .15, .072, -.22).multiplyScalar(source.length);
				effects.push({ born, duration: .32, draw(progress) {
					const rotation = new Euler(source.pitch, source.yaw, source.bank, 'YXZ');
					const start = offset.clone().applyEuler(rotation).add(source.position);
					const end = target.position.clone().addScaledVector(start.clone().sub(target.position).normalize(), target.length * .28);
					const fade = 1 - progress ** 2;
					ray(start, end, color, .23, .24 * fade);
					ray(start, end, color, .11, .9 * fade);
					ray(start, end, 0xfffbee, .047, fade);
					shine(start, color, 2.8, fade);
					if (source.hull === 'dreadnought' || source.hull === 'station') {
						const port = new Vector3(-offset.x, offset.y, offset.z).applyEuler(rotation).add(source.position);
						ray(port, end, color, .2, .56 * fade);
						ray(port, end, 0xfffbee, .053, fade);
						shine(port, color, 3.4, fade);
					}
				} });
			}
			if (e.kind === 'hit') {
				const offset = e.point.clone().sub(target.position);
				if (target.id === battle.player) shake = Math.max(shake, e.heavy ? .23 : .06);
				effects.push({ born, duration: e.heavy ? .78 : .53, draw(p) {
					const point = target.position.clone().add(offset);
					if (e.shield) shield(target, point, e.breach ? Math.min(1, p * 2.6) : p, false);
					if (e.breach) {
						// The failing arc sheds a short fan of hot fragments in the impact plane.
						const normal = offset.clone().normalize();
						const tangent = normal.clone().cross(Math.abs(normal.y) < .9 ? up : new Vector3(1, 0, 0)).normalize();
						for (let i = 0; i < 9; i++) {
							const reach = target.length * (.22 + i % 4 * .05) * (1 - (1 - p) ** 3);
							const spark = point.clone().addScaledVector(tangent.applyAxisAngle(normal, 2 * Math.PI / 9), reach);
							shine(spark, 0xffb63e, 1.7, (1 - p) ** 2);
						}
					}
					shine(point, e.breach ? 0xffb63e : e.shield ? 0x49cfff : 0xff7b14, e.heavy ? 9 : 4.5, 1 - p);
					shine(point, 0xfffaf1, e.heavy ? 4 : 2, 1 - p);
				} });
			}
		}
	};
	const missile = function (point: Vector3, velocity: Vector3, faction: Faction) {
		const color = torpedo[faction];
		shine(point, color, 5, 1);
		shine(point, 0xfffbde, 1.7, 1);
		shine(point, color, 7, .72, .09);
		ray(point, point.clone().addScaledVector(velocity, -.12), color, .11, .6);
	};
	const update = function (battle: Battle, time: number, dt: number) {
		lightIndex = lineIndex = shieldIndex = ringIndex = 0;
		effects = effects.filter(effect => time - effect.born < effect.duration);
		for (const effect of effects) if (time >= effect.born) effect.draw((time - effect.born) / effect.duration);
		for (const shot of battle.torpedoes) {
			const source = battle.ships.find(ship => ship.id === shot.source);
			if (source) missile(shot.position, shot.velocity, source.faction);
		}
		for (const ship of battle.ships) {
			if (ship.hp <= 0) continue;
			if (ship.active > 0) {
				if (ship.faction === 'union') shield(ship, ship.position, 0, true);
				else shine(ship.position, palette[ship.faction], ship.length * 2.5, .6);
			}
			if (ship.hp < ship.maxHp * .45 && !(ship.active && ship.faction === 'choir')) {
				const rotation = new Euler(ship.pitch, ship.yaw, ship.bank, 'YXZ');
				const point = new Vector3(.04, .135, .29).multiplyScalar(ship.length).applyEuler(rotation).add(ship.position);
				shine(point, 0xff5110, ship.length * (.52 + Math.sin(time * 25) * .11), .96);
				// Hot vent debris clears the deck and streams aft under thrust.
				for (let i = 0; i < 9; i++) {
					const age = (time * 1.35 + i * .61) % 1;
					const spread = new Vector3(Math.sin(i * 11) * .19, .16 + .08 * Math.cos(i * 4), .12 + ship.speed * .024);
					const spark = point.clone().addScaledVector(spread.applyEuler(rotation), age * ship.length);
					shine(spark, 0xff701a, ship.length * .18, 1 - age);
					shine(spark, 0xffefb0, ship.length * .06, 1 - age);
				}
			}
		}
		for (let i = lightIndex; i < lights.length; i++) { const v = lights[i]; if (v) v.visible = false; }
		for (let i = lineIndex; i < lines.length; i++) { const v = lines[i]; if (v) v.visible = false; }
		for (let i = shieldIndex; i < shields.length; i++) { const v = shields[i]; if (v) v.mesh.visible = false; }
		for (let i = ringIndex; i < rings.length; i++) { const v = rings[i]; if (v) v.visible = false; }
		shake *= Math.exp(-8 * dt);
		return shake;
	};
	return {
		emit, update,
		clear() { effects = []; shake = 0; },
		dispose() {
			map.dispose();
			for (const item of [...lights, ...lines, ...shields, ...rings]) item.material.dispose();
			for (const mesh of [shaft, sphere, ring]) mesh.dispose();
		},
	};
};
