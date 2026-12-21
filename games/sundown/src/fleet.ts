import {
	AdditiveBlending, Color, Group, Mesh, ShaderMaterial, SphereGeometry, Vector3,
	type PerspectiveCamera, type Scene,
} from 'three';
import { createInk, disposeGeometry } from './cel';
import { distance, type Ship, type World } from './model';
import { attitude, scale, toLocal } from './mounts';
import { ordnance } from './ordnance';
import { createHull, createSilhouette } from './shipwright';

export { muzzle } from './mounts';

const shield = function (enemy: boolean) {
	const intensity = {value: 0};
	const wave = {value: 0};
	const impact = {value: new Vector3()};
	const geometry = new SphereGeometry(1, 36, 24);
	const material = new ShaderMaterial({
		uniforms: { intensity, wave, impact, tint: {value: new Color(enemy ? 0xff5931 : 0x22eaff)} },
		transparent: true, depthWrite: false, blending: AdditiveBlending,
		vertexShader: `
			varying vec3 n,eye,local;
			varying vec2 hull;
			void main() {
				vec4 p = modelViewMatrix * vec4(position,1.);
				eye = -p.xyz;
				local = position;
				n = normalMatrix * normal;
				hull = uv * vec2(32.,14.);
				gl_Position = projectionMatrix * p;
			}`,
		fragmentShader: `
			uniform float intensity, wave;
			uniform vec3 tint, impact;
			varying vec3 n,eye,local;
			varying vec2 hull;
			void main() {
				float rim = 1.-max(0.,dot(normalize(n),normalize(eye)));
				vec2 st = hull;
				st.x += mod(floor(st.y),2.)*.5;
				vec2 uv = abs(fract(st)-.5);
				float tile = smoothstep(.46,.5,max(uv.x,uv.y));
				float ring = 1.-smoothstep(.02,.14,abs(length(local-impact)-2.*wave));
				float alpha = .035 + .13*tile + pow(rim,2.) + .38*ring;
				gl_FragColor = vec4(tint,intensity*alpha);
				#include <colorspace_fragment>
			}`,
	});
	const shell = new Mesh(geometry,material);
	shell.position.y = 4;
	shell.scale.set(174, 62, 93);
	return {
		shell,
		update(w: World, s: Ship) {
			const hit = w.bursts.find(v => v.kind === 'shield' && v.age < .55 && distance(v,s) <= 95*s.size);
			if (hit) impact.value.copy(toLocal(s,hit)).divide(shell.scale).normalize();
			wave.value = hit ? hit.age/.55 : -1;
			intensity.value = Math.max(hit ? 1-wave.value : 0, s.brace > 0 && w.power[1] > 0 ? .67 + .12*Math.sin(w.time*6) : 0);
			shell.visible = intensity.value > 0;
		},
		dispose() { material.dispose(); },
	};
};

export const createFleet = function (scene: Scene) {
	const ink = createInk();
	const effects = ordnance(ink);
	const group = new Group();
	group.add(...effects.meshes);
	scene.add(group);

	const detailed = function (ship: Ship) {
		const model = createHull(ship.hull, ship.faction, ink);
		const field = shield(ship.faction === 'raider');
		model.root.add(field.shell);
		group.add(model.root);
		return { model, field, hull: ship.hull, faction: ship.faction };
	};
	const hulls: ReturnType<typeof detailed>[] = [];
	const silhouettes = new Map<string, Group[]>();
	const distant = function (ship: Ship) {
		const key = ship.faction + ship.hull;
		const pool = silhouettes.get(key) ?? [];
		const spare = pool.find(m => !m.visible);
		if (spare) return spare;
		const mesh = pool[0]?.clone() ?? createSilhouette(ship.hull,ship.faction,ink);
		pool.push(mesh);
		silhouettes.set(key, pool);
		group.add(mesh);
		return mesh;
	};

	const offset = new Vector3();
	const place = function (root: Group, s: Ship) {
		root.visible = true;
		root.position.copy(s);
		root.rotation.copy(attitude(s));
		root.scale.setScalar(scale(s));
	};
	return {
		update(w: World, camera: PerspectiveCamera, visible = true) {
			group.visible = visible;
			if (!visible) return;
			for (const x of hulls) x.model.root.visible = false;
			for (const pool of silhouettes.values()) for (const m of pool) m.visible = false;
			const ships = [w.player, ...w.ships];
			effects.begin(w);
			const forward = camera.getWorldDirection(new Vector3());
			for (const s of ships) {
				if (s.hp <= 0) continue;
				const depth = offset.copy(s).sub(camera.position).dot(forward);
				const range = offset.length()/s.size;
				if (s !== w.player && (depth < -100*s.size || range > 8700 || range < 72)) continue;
				const target = s.target >= 0 ? ships.find(v => v.id === s.target) : undefined;
				if (s.charge > 0) effects.charge(s,w.time,target);
				if (range > 1250 && s !== w.player) {
					place(distant(s),s);
					effects.exhaust(s,w,true);
					continue;
				}
				let item = hulls.find(x => !x.model.root.visible && x.faction === s.faction && x.hull === s.hull);
				if (!item) {
					item = detailed(s);
					hulls.push(item);
				}
				const {model, field} = item;
				place(model.root,s);
				const recoil = effects.kick(s,w.time);
				model.pose(target ? toLocal(s,target) : undefined, recoil.side, recoil.barrels, recoil.rail, w.time);
				field.update(w,s);
				effects.exhaust(s,w,false);
			}
			effects.end();
		},
		dispose() {
			group.removeFromParent();
			for (const x of hulls) {
				disposeGeometry(x.model.root);
				x.field.dispose();
			}
			for (const pool of silhouettes.values()) if (pool[0]) disposeGeometry(pool[0]);
			ink.dispose();
			effects.dispose();
		},
	};
};
