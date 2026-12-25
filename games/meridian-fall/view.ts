import {
	DirectionalLight, Group, HemisphereLight, Material, MathUtils, Mesh,
	PerspectiveCamera, Scene, Sprite, Vector3, WebGLRenderer,
} from 'three';
import { animateShip, createShip, disposeShipAssets } from './ships';
import { bearings } from './bearings';
import { combatStats } from './combat-stats';
import { createCosmos } from './cosmos';
import { createEffects } from './effects';
import type { Game } from './state';
import type { Faction, Hull, Vessel } from './types';

// Fade a crossing wingmate along the actual sight line, including when the
// captain is looking broadside. Ships beyond the contact stay solid.
const visibility = function (ship: Vessel, eye: Vector3, subject: Vessel) {
	const ray = subject.position.clone().sub(eye);
	const offset = ship.position.clone().sub(eye);
	const depth = offset.dot(ray) / (ray.lengthSq() || 1);
	if (depth <= 0 || depth >= 1) return 1;
	const clearance = offset.addScaledVector(ray, -depth).length() / ship.length;
	return .09 + .91 * MathUtils.smoothstep(clearance, .24, .7);
};

const display = function (faction: Faction, hull: Hull, clock: boolean) {
	const model = createShip(faction, hull, clock);
	// The templates share surfaces. Isolate just the instances that need to
	// become translucent, keeping the rest of the fleet on shared materials.
	const surfaces: Material[] = [];
	const fade = function (opacity: number) {
		if (!surfaces.length && opacity < 1) {
			for (const part of model.children) {
				if (!(part instanceof Mesh || part instanceof Sprite) || !(part.material instanceof Material)) continue;
				const material = part.material.clone();
				part.material = material;
				surfaces.push(material);
			}
		}
		for (const material of surfaces) {
			material.opacity = opacity;
			if (material.type === 'SpriteMaterial' || material.transparent === (opacity < 1)) continue;
			material.transparent = opacity < 1;
			material.depthWrite = !material.transparent;
			material.needsUpdate = true;
		}
	};
	let lost: number | undefined;
	let roll = 0;
	return {
		model,
		wreck(time: number) {
			lost ??= time;
			const age = time - lost;
			const heavy = hull === 'dreadnought' || hull === 'station';
			const span = heavy ? .92 : .5;
			for (const piece of model.children) if (!(piece instanceof Mesh)) piece.visible = false;
			model.rotation.z = roll + age * age * .36;
			return age < span;
		},
		move(ship: Vessel, time: number, eye: Vector3, sight: number) {
			roll = ship.bank;
			model.position.copy(ship.position);
			model.rotation.set(ship.pitch, ship.yaw - (clock ? 1.35 : 0), ship.bank, 'YXZ');
			model.scale.setScalar(ship.length / 10);
			const clearance = eye.distanceTo(ship.position) / ship.length;
			const opacity = Math.min(sight, MathUtils.smoothstep(clearance, .55, 1.35));
			const cloaked = faction === 'choir' && ship.active > 0;
			fade(cloaked ? .14 * opacity : opacity);
			const top = combatStats(ship.hull, ship.faction).speed;
			animateShip(model, time, top ? Math.min(1.65, Math.abs(ship.speed) / top) : 0);
		},
		dispose() {
			model.removeFromParent();
			for (const surface of surfaces) surface.dispose();
		},
	};
};

export const createView = function (canvas: HTMLCanvasElement) {
	const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false });
	const scene = new Scene();
	const camera = new PerspectiveCamera(47, 1, .1, 10000);
	const cosmos = createCosmos(scene, renderer);
	const group = new Group();
	const effects = createEffects(group);
	const sectors = bearings();
	group.add(sectors.model);
	const key = new DirectionalLight(0xffe5c6, 2.9);
	key.position.set(-5, 7, 4);
	const rim = new DirectionalLight(0x86cfff, 3.4);
	rim.position.set(2, 3, -6);
	const fill = new HemisphereLight(0xbddaff, 0x3a4c81, 1.18);
	const models = new Map<Vessel, ReturnType<typeof display>>();
	const showcase = new Group();
	scene.add(key, rim, fill, group, showcase);
	let sector = 0, last = '', time = 0, width = 0, height = 0;
	let lastPlayer: Vessel | undefined;
	let bearing = 0, elevation = 0;
	const setSector = function (index: number) {
		if (sector === index) return;
		sector = index;
		cosmos.setSector(index);
	};
	const resize = function () {
		width = canvas.clientWidth;
		height = canvas.clientHeight;
		renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75, Math.sqrt(2200000 / (width * height))));
		renderer.setSize(width, height, false);
		camera.aspect = width / height;
		camera.updateProjectionMatrix();
	};
	const menu = function (game: Game) {
		const home = game.page === 'home';
		const archive = game.page === 'hangar';
		const flight = game.page === 'skirmish' ? game.skirmish : null;
		const flag = game.page === 'briefing' || game.page === 'squadron' ? game.mission?.fleet : null;
		const faction = flag?.faction ?? flight?.faction ?? game.faction;
		const slot = game.page === 'squadron' ? game.draft[game.row] : undefined;
		const hull = slot ?? flag?.hulls[0] ?? flight?.ship ?? (archive ? game.hull : 'cruiser');
		setSector(0);
		const id = faction + hull;
		if (last !== id) {
			last = id;
			showcase.clear();
			showcase.add(createShip(faction, hull), createShip(faction, 'frigate'), createShip(faction, 'frigate'));
		}
		const portrait = camera.aspect < .89;
		const narrow = Math.min(1, camera.aspect / 1.66);
		camera.position.set(0, 0, 0);
		camera.rotation.set(0, 0, 0);
		for (const [i, ship] of showcase.children.entries()) {
			if (!(ship instanceof Group)) continue;
			ship.visible = i === 0 || (home && !portrait);
			const drift = Math.sin(time * .21 + i * 1.35);
			const offset = i === 0 ? 0 : i === 1 ? -1 : 1;
			const scale = portrait ? Math.min(.62, camera.aspect * .94) : narrow * (home ? .945 : .8);
			const x = portrait ? 0 : (home ? .438 : .48) * 6.96 * camera.aspect + offset * 3.9 * narrow;
			const y = portrait ? (home ? 1.52 : 4.62) : i === 0 ? .12 : i === 1 ? 2.83 : -3.25;
			ship.scale.setScalar(scale * (i === 0 ? 1 : .32));
			ship.position.set(x + drift * .16, y + drift * .15, -16 - Math.abs(offset) * 2.5);
			ship.rotation.set(.38 + .04 * drift, archive ? time * .23 + 1.94 : 1.93 + drift * .14, .14 + .028 * drift, 'ZXY');
			animateShip(ship, time, .72);
		}
	};
	const chase = function (game: Game, player: Vessel, shake: number, dt: number) {
		const orbit = game.orbit;
		const target = game.target;
		const tactical = game.camera === 'Tactical';
		const track = game.camera === 'Track' && target;
		const axis = track ? target.position.clone().sub(player.position).normalize() : undefined;
		const yaw = (axis ? Math.atan2(-axis.x, -axis.z) : player.yaw) + orbit.yaw;
		const pitch = (axis ? Math.asin(axis.y) : player.pitch) + orbit.pitch;
		const scale = player.hull === 'corvette' || player.hull === 'frigate' ? 2.54 : player.faction === 'choir' ? 2.43 : 2.18;
		const distance = player.length * scale * (camera.aspect < .9 ? 1.48 : 1);
		const desiredPitch = MathUtils.clamp(pitch - .37, -1.52, 1.52);
		if (lastPlayer !== player) {
			bearing = yaw;
			elevation = desiredPitch;
		} else {
			// Follow the arc around the ship rather than cutting through the hull
			// when the tracking camera changes sides.
			const lag = player.hull === 'dreadnought' ? 3.6 : player.hull === 'cruiser' ? 4.8 : 6;
			const angle = Math.atan2(Math.sin(yaw - bearing), Math.cos(yaw - bearing));
			bearing += angle * (1 - Math.exp(-dt * lag));
			elevation = MathUtils.damp(elevation, desiredPitch, lag, dt);
		}
		const offset = tactical ? new Vector3(0, 228, 93) : new Vector3(0, 0, distance).applyAxisAngle(new Vector3(1, 0, 0), elevation);
		offset.applyAxisAngle(new Vector3(0, 1, 0), bearing);
		camera.position.copy(player.position).add(offset);
		lastPlayer = player;
		camera.lookAt(player.position);
		camera.rotateX(tactical ? .142 : camera.aspect < .9 ? .05 : .121);
		camera.rotateZ(player.bank * .11);
		if (shake > .002) {
			camera.position.x += Math.sin(time * 87) * shake;
			camera.position.y += Math.sin(time * 116) * shake;
		}
	};

	const render = function (game: Game, dt: number) {
		const sortie = game.sortie;
		const player = game.player;
		if (canvas.clientWidth < 1 || canvas.clientHeight < 1) return;
		if (width !== canvas.clientWidth || height !== canvas.clientHeight) resize();
		const b = sortie?.battle;
		for (const [s, item] of models) {
			if (b?.ships.includes(s) && (s.hp > 0 || item.wreck(b.time))) continue;
			item.dispose();
			models.delete(s);
		}
		showcase.visible = !b;
		group.visible = !!b;
		if (b && player) {
			setSector(game.sector + 1);
			time = b.time;
			const elapsed = game.page === 'battle' ? dt : 0;
			const shake = effects.update(b, time, elapsed);
			chase(game, player, shake, elapsed);
			const target = game.target;
			for (const ship of b.ships) {
				if (ship.hp <= 0) continue;
				let item = models.get(ship);
				if (!item) {
					item = display(ship.faction, ship.hull, ship === sortie?.mark && ship.hull === 'station' && ship.faction === 'union');
					models.set(ship, item);
					scene.add(item.model);
				}
				const sight = ship.side === 'enemy' || ship === player ? 1 : Math.min(
					visibility(ship, camera.position, player),
					target ? visibility(ship, camera.position, target) : 1,
				);
				item.move(ship, time, camera.position, sight);
			}
			sectors.model.visible = game.camera === 'Tactical';
			sectors.model.position.copy(player.position);
			sectors.model.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
		} else {
			lastPlayer = undefined;
			time += dt;
			menu(game);
		}
		cosmos.update(camera, time);
		renderer.render(scene, camera);
	};
	const project = function (s: Vessel, touch: boolean) {
		const local = s.position.clone().applyMatrix4(camera.matrixWorldInverse);
		const pos = s.position.clone().project(camera);
		const dir = local.z >= 0 ? -1 : 1;
		const x = pos.x * dir, y = -pos.y * dir;
		const visible = local.z < 0 && Math.abs(x) <= .95 && Math.abs(y) <= .87;
		// Reserve the top for radio traffic, the left for the roster and the
		// bottom for instruments. On short touch screens use the gap between thumbs.
		const narrow = width < 541;
		const side = touch ? .88 : x < 0 ? Math.min(.7, 1 - 260 / width) : .88;
		const horizontal = Math.max(.36, side);
		const shortTouch = touch && height <= 500;
		const vertical = y < 0 ? (narrow || height <= 500 ? .39 : .52)
			: shortTouch ? .52 : touch ? Math.max(.05, .88 - 400 / height) : Math.max(.17, .9 - 262 / height);
		const scale = visible ? 1 : 1 / Math.max(.001, Math.abs(x) / horizontal, Math.abs(y) / vertical);
		const left = (1 + x * scale) * 50;
		const top = (1 + y * scale) * 50;
		// At phone height the side instruments can extend above the horizon.
		// Only downward bearings in the central gap can use the lower edge.
		const besideControls = shortTouch && !visible && Math.min(left, 100 - left) * width / 100 < 195;
		const aboveInstruments = (height - 190) / height * 100;
		const safeTop = besideControls ? Math.min(top, Math.max(31, aboveInstruments)) : top;
		const size = MathUtils.clamp(height * s.length * 1.35 / Math.max(1, -local.z), 35, width * .33);
		return { x: left, y: safeTop, angle: Math.atan2(y * height, x * width), visible, size };
	};
	return {
		render, project, effects,
		dispose() {
			for (const item of models.values()) item.dispose();
			disposeShipAssets();
			effects.dispose();
			sectors.dispose();
			cosmos.dispose();
			renderer.dispose();
		},
	};
};

export type View = ReturnType<typeof createView>;
