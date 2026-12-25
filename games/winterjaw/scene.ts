import * as T from 'three';
import { prey, wolf, type Creature, type Pose } from './animals';
import { preyType, progress, type Body, type Game } from './game';
import { height, landscape } from './landscape';
import { coat, echoes, packs, type Identity } from './lore';
import { markerMaterial, rockMaterial, surfaceMap, type SurfaceMap } from './materials';
import { motherCalls } from './song';
import { trailSigns } from './signs';
import { skyDome } from './sky';
import type { Settings } from './progress';
import { randomStream, smooth } from './terrain';
import { angle, arch, clamp, distance, fen, heading, home, lookout, neck, offset, rim as valleyRim, source, stones as islands, type Point } from './world';

const decorations = function(texture: SurfaceMap) {
	const root = new T.Group();
	const stone = new T.DodecahedronGeometry(1, 2);
	const positions = stone.getAttribute('position');
	for (let i = 0; i < positions.count; i++) {
		const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
		const radius = 1 + .087 * Math.sin(7 * x + 6 * z + 5 * y) + .05 * Math.cos(13 * z - 4 * x);
		positions.setXYZ(i, x * radius, y * radius, z * radius);
	}
	stone.computeVertexNormals();
	const diamond = new T.OctahedronGeometry(1);
	const ring = new T.TorusGeometry(0.59, 0.039, 4, 4);
	const focus = new T.Vector3();
	const granite = rockMaterial(texture, focus);
	const charcoal = rockMaterial(texture, focus);
	granite.vertexColors = charcoal.vertexColors = false;
	granite.color.setHex(0x847772);
	charcoal.color.setHex(0x40393e);
	const gold = markerMaterial(0xffdf8d, focus);
	const red = markerMaterial(0xff5b38, focus);
	const blue = markerMaterial(0x73ffff, focus);
	const rock = function(parent: T.Group, x: number, y: number, z: number, size: number, scaleY: number, dark = false) {
		const mesh = new T.Mesh(stone, dark ? charcoal : granite);
		mesh.scale.set(size, scaleY, size * 0.92);
		mesh.rotation.y = x * 5 + z;
		mesh.position.set(x, y, z);
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		parent.add(mesh);
	};
	const markers = [...packs, ...echoes].map(function(p, i) {
		const group = new T.Group();
		group.position.set(p.x, height(p.x, p.z), p.z);
		const memory = i >= packs.length;
		const size = memory ? 0.46 : 0.85;
		for (let j = 0; j < 4; j++) rock(group, 0, 0.37 * j * size, 0, size * (1 - j * 0.19), size * 0.36, j % 2 === 0);
		const gem = new T.Mesh(diamond, memory ? blue : red);
		gem.scale.set(0.16, 0.4, 0.16);
		const frame = new T.Mesh(ring, gem.material);
		group.add(gem, frame);
		root.add(group);
		return { group, gem, frame, p, memory };
	});
	const den = new T.Group();
	den.position.set(home.x, height(home.x, home.z + 5), home.z + 5);
	for (const sign of [-1, 1]) {
		for (let i = 0; i < 5; i++) rock(den, sign * (2.15 + i * 0.46), 0.26, 0.32 - i * 0.41, 1.4 - 0.1 * i, 1.7 - i * 0.22);
	}
	rock(den, 0, 1.95, 0.48, 2.5, 0.98);
	rock(den, 0, 0.1, 1.2, 2.15, 1.98, true);
	root.add(den);
	const update = function(game: Game, point: Point, t: number, menu: boolean) {
		focus.set(point.x, height(point.x, point.z) + .8, point.z);
		den.visible = !menu && distance(point, home) < 80;
		markers.forEach(function({ group, frame, gem, p, memory }, i) {
			group.visible = !menu && distance(point, p) < 72 && (!memory || !game.s.memories.includes(i - packs.length));
			if (!group.visible) return;
			frame.position.y = gem.position.y = (memory ? 1.65 : 2.3) + Math.sin(t * 1.64 + i) * 0.1;
			frame.rotation.y = gem.rotation.y = t * 0.72;
			frame.material = gem.material = memory ? blue : game.s.wins.includes(i) ? gold : red;
		});
	};
	return { root, update, dispose: function() {
		for (const resource of [stone, diamond, ring, granite, charcoal, red, blue, gold]) resource.dispose();
	} };
};

const specks = function() {
	const rng = randomStream(692);
	const size = 800;
	const positions = new T.BufferAttribute(new Float32Array(size * 3), 3);
	const seed = Array.from({ length: size }, () => [rng(), rng(), rng()] as const);
	const geometry = new T.BufferGeometry();
	geometry.setAttribute('position', positions);
	const material = new T.PointsMaterial({ color: 0xffdf98, size: 0.044, transparent: true, opacity: 0.72, depthWrite: false });
	material.onBeforeCompile = function(shader) {
		shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
			#include <color_fragment>
			diffuseColor.a *= 1. - smoothstep(.08, .5, distance(gl_PointCoord, vec2(.5)));
		`);
	};
	const cloud = new T.Points(geometry, material);
	cloud.frustumCulled = false;
	const update = function(p: Point, time: number, menu: boolean) {
		const snow = p.z < -60 && Math.abs(p.x) < valleyRim;
		const marsh = p.x > neck;
		const width = menu ? 15 : 42;
		const y = height(p.x, p.z);
		const wrap = function(value: number) { return value - Math.floor(value / width + 0.5) * width; };
		geometry.setDrawRange(0, snow || marsh ? size : menu ? 175 : 240);
		material.color.setHex(marsh ? 0x78ffff : snow ? 0xf1fcff : 0xffde8e);
		material.size = marsh ? .108 : menu ? 0.018 : snow ? 0.056 : 0.037;
		for (let j = 0; j < geometry.drawRange.count; j++) {
			const v = seed[j];
			if (!v) continue;
			const [a, b, c] = v;
			positions.setXYZ(j, p.x + wrap(a * width - p.x + Math.sin(time * 0.52 + j) + time * 0.47),
				y - 2 + ((b * 10 + time * (snow ? -1.32 : 0.33)) % 10 + 10) % 10,
				p.z + wrap(c * width - p.z + 0.51 * Math.cos(j * 5 + time)));
		}
		positions.needsUpdate = true;
	};
	return { cloud, update, dispose: function() { geometry.dispose(); material.dispose(); } };
};

const poseOf = function(a: Body, time: number): Pose {
	const t = progress(a);
	return {
		time, turn: a.turn, bite: a.move === 'bite' ? t : 0, leap: a.move === 'leap' ? t : 0,
		dodge: a.move === 'dodge' ? t : 0, howl: a.move === 'howl' ? t : 0,
		hit: a.wound > 0 && a.hp > 0 ? 1 - a.wound / 0.35 : 0, death: a.move === 'dead' ? t : 0,
		rest: a.move === 'feed' ? Math.sin(Math.PI * t) : a.windup > 0 ? 0.32 : 0,
		swing: a.sequence === 3 ? 2 : a.sequence % 2 ? -1 : 1,
	};
};
const makeAnimal = function(a: Body, site: number): Creature {
	if (a.kind === 'stag') {
		const stag = prey(a.kind);
		stag.root.scale.setScalar(1.37);
		return stag;
	}
	if (preyType(a.kind)) return prey(a.kind);
	const boss = a.kind === 'alpha';
	const friend = a.kind === 'pup' || a.kind === 'elder' || a.kind === 'sister';
	const hue = a.kind === 'elder' ? '#ccc3b4' : a.kind === 'sister' ? '#ad653d' : '#93766a';
	const animal = wolf({
		fur: friend ? hue : packs[site]?.color ?? '#734236', chest: boss || friend ? '#ffe3b5' : '#493535',
		pattern: boss ? 2 : 1, eyes: friend ? '#74e6f3' : '#ff4c1a', scar: boss ? 2 : 0, fluff: boss ? 3 : 1,
	});
	animal.root.scale.setScalar(boss ? 1.35 : a.kind === 'pup' ? 0.52 : 0.89);
	return animal;
};
const placeAnimal = function(creature: Creature, p: Point, yaw: number, pose: Pose) {
	const root = creature.root;
	root.position.set(p.x, height(p.x, p.z), p.z);
	const front = offset(p, yaw, 0.6);
	const rear = offset(p, yaw, -0.6);
	root.rotation.set(-Math.atan2(height(front.x, front.z) - height(rear.x, rear.z), 1.2), yaw, 0, 'YXZ');
	creature.pose(pose);
};
export type Vision = 'mother' | 'pack' | 'share' | 'gorge' | 'fen' | 'stag' | 'answer' | 'river';
export const createScene = function(canvas: HTMLCanvasElement) {
	// A multisampled canvas can drop entire terrain draws on desktop WebGL.
	// Supersample high detail within the existing resolution budget instead.
	const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = T.PCFShadowMap;
	const scene = new T.Scene();
	const fog = new T.FogExp2(0xffbe86, 0.0135);
	scene.fog = fog;
	const cam = new T.PerspectiveCamera(51, 1, 0.07, 450);
	const sky = skyDome();
	const granite = surfaceMap('gneiss');
	const terrain = landscape(granite);
	const stones = decorations(granite);
	const signs = trailSigns(granite);
	const mother = wolf({ fur: '#b34226', chest: '#ffdbad', eyes: '#70efeb', scar: 1, fluff: 3, pattern: 2 });
	const glow = new T.PointLight(0x42efff, 0, 16, 1.6);
	scene.add(signs.root, mother.root, glow);
	const motes = specks();
	const light = new T.DirectionalLight(0xffcc85, 2.7);
	const fill = new T.HemisphereLight(0xd3e4ff, 0xe6aa85, 1.66);
	const rim = new T.DirectionalLight(0xffedcb, 1.55);
	light.castShadow = true;
	light.shadow.mapSize.set(1536, 1536);
	light.shadow.normalBias = 0.019;
	light.shadow.radius = 1.65;
	light.shadow.bias = -0.00022;
	Object.assign(light.shadow.camera, { left: -20, right: 20, bottom: -20, top: 20, near: 1, far: 90 });
	light.shadow.camera.updateProjectionMatrix();
	rim.position.set(7, 4, 5);
	scene.add(sky.mesh, terrain.root, stones.root, motes.cloud, fill, light, light.target, rim);
	const cast = new Map<Body, Creature>();
	let avatar: Creature | undefined;
	let skin = '';
	let last = '';
	let wasMenu = true;
	let elevation = 0;
	let zoom = 0;
	const camera = { yaw: Math.PI, pitch: 0, shake: 0, spin: 0 };
	const screen = new T.Vector3();
	const project = function(p: Point, dy = 0) {
		screen.set(p.x, height(p.x, p.z) + dy, p.z).project(cam);
		return { x: (1 + screen.x) * innerWidth / 2, y: (1 - screen.y) * innerHeight / 2, visible: screen.z > -1 && screen.z < 1 };
	};
	const hitPoint = function(body: Body) {
		const animal = body.kind === 'hero' ? avatar : cast.get(body);
		if (!animal?.root.visible) return;
		screen.setFromMatrixPosition(animal.spine.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
		const size = innerHeight * animal.root.scale.y / (-2 * screen.z * Math.tan(cam.fov * Math.PI / 360));
		screen.applyMatrix4(cam.projectionMatrix);
		if (screen.z < -1 || screen.z > 1) return;
		return { x: (1 + screen.x) * innerWidth / 2, y: (1 - screen.y) * innerHeight / 2, size };
	};
	const sunset = new T.Color(0xfabe89);
	const day = new T.Color(0xf1d1a9);
	const night = new T.Color(0x768eb5);
	const cinder = new T.Color(0xff9461);
	const moon = new T.Color(0x4250a0);
	let previous: Vision | undefined;
	let shot = 0;
	const draw = function(game: Game, menu: boolean, editing: boolean, identity: Identity, settings: Settings, time: number, dt: number, ending = false, vision?: Vision) {
		const { hero, s } = game;
		if (vision !== previous) shot = 0;
		previous = vision;
		shot += dt;
		const sharing = vision === 'share';
		const family = ending || vision === 'pack' || sharing;
		const memory = vision === 'mother';
		const p = menu ? lookout : family ? home : memory ? { x: arch.x + 12, z: 1 } :
			vision === 'gorge' || vision === 'stag' ? game.stag : vision === 'fen' ? fen :
			vision === 'answer' ? islands[2] : vision === 'river' ? source : hero;
		const y = height(p.x, p.z);
		const aspect = innerWidth / innerHeight;
		const slim = aspect <= 1;
		const size = [innerWidth, innerHeight, devicePixelRatio, menu, ending, vision, settings.quality].join();
		if (size !== last) {
			last = size;
			const ratio = settings.quality ? clamp(devicePixelRatio, 1.25, 1.6) : Math.min(1, devicePixelRatio);
			renderer.setPixelRatio(Math.min(ratio, (settings.quality ? 1920 : 1080) / Math.max(innerWidth, innerHeight)));
			renderer.setSize(innerWidth, innerHeight, false);
			renderer.shadowMap.enabled = settings.quality;
			cam.clearViewOffset();
			cam.aspect = aspect;
			if (vision) cam.setViewOffset(innerWidth, innerHeight, slim ? 0 : -innerWidth * .222, slim ? innerHeight * .28 : 0, innerWidth, innerHeight);
			else if (ending && !slim) cam.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.211, 0, innerWidth, innerHeight);
			if (menu) cam.setViewOffset(innerWidth, innerHeight, slim ? 0 : -innerWidth * 0.212, slim ? innerHeight * 0.25 : 0, innerWidth, innerHeight);
		}
		const signature = JSON.stringify(coat(identity));
		if (signature !== skin || !avatar) {
			if (avatar) {
				scene.remove(avatar.root);
				avatar.dispose();
			}
			skin = signature;
			avatar = wolf(coat(identity));
			scene.add(avatar.root);
		}
		const pose = poseOf(hero, menu || ending || vision ? time : s.time);
		if (menu || ending || vision) {
			pose.hit = pose.death = pose.rest = pose.bite = pose.leap = pose.dodge = pose.turn = 0;
			pose.howl = !editing && time % 21 > 18 ? (time % 21 - 18) / 3 : 0;
		}
		mother.root.visible = memory;
		avatar.root.visible = !vision || family || vision === 'answer' || vision === 'river';
		if (memory) {
			const start = shot < motherCalls[1] ? motherCalls[0] : motherCalls[1];
			pose.howl = clamp((shot - start) / 1.48, 0, 1);
			placeAnimal(mother, p, .75, pose);
		} else if (avatar.root.visible) {
			if (vision) pose.howl = vision === 'answer' || vision === 'river' ? clamp(shot / 2.65, 0, 1) : 0;
			if (sharing) {
				pose.rest = .7 * Math.sin(Math.PI * clamp(shot / 3, 0, 1));
				placeAnimal(avatar, { x: .8, z: home.z }, -1.98, pose);
			} else placeAnimal(avatar, p, family ? -2.93 : menu ? -0.83 + camera.spin : vision === 'river' ? -2.32 : vision ? .87 : hero.yaw, pose);
		}
		for (const [a, model] of cast) {
			if (menu || distance(p, a) > 50 || a !== game.stag && !game.wildlife.includes(a) && !game.enemies.includes(a) && !game.family.includes(a)) {
				scene.remove(model.root);
				model.dispose();
				cast.delete(a);
			} else model.root.visible = false;
		}
		if (!menu) {
			for (const a of game.trial ? game.enemies : [game.stag, ...game.family, ...game.wildlife, ...game.enemies]) {
				if (sharing && a.kind !== 'pup') continue;
				if (family && !game.family.includes(a) || !family && vision && (memory || a !== game.stag)) continue;
				if (distance(a, p) > 42 || (preyType(a.kind) && a.hp <= 0 && a.respawn <= 14)) continue;
				let model = cast.get(a);
				if (!model) {
					model = makeAnimal(a, game.site);
					cast.set(a, model);
					scene.add(model.root);
				}
				model.root.visible = true;
				if (sharing) {
					const rest = .85 * Math.sin(Math.PI * clamp(shot / 1.8, 0, 1));
					placeAnimal(model, { x: -1.12, z: home.z - .52 }, 1.62, { ...pose, rest });
				} else if (family) {
					const shift = a.kind === 'elder' ? -2.34 : a.kind === 'pup' ? -1.1 : 1.83;
					const rest = { ...pose, time: time + shift, howl: vision ? 0 : (time + shift * 0.24) % 12 < 3 ? (time + shift * 0.24) % 12 / 3 : 0 };
					placeAnimal(model, { x: shift, z: home.z + (a.kind === 'pup' ? -0.9 : 1) }, Math.PI + shift * 0.28, rest);
				} else {
					const pose = poseOf(a, (vision ? time : s.time) + a.nest.x * 0.1 + a.nest.z * 0.07);
					if (a === game.stag && vision === 'stag') pose.rest = .73 * Math.sin(Math.PI * clamp(shot / 4, 0, 1));
					placeAnimal(model, a, a === game.stag && vision ? .85 : a.yaw, pose);
				}
			}
		}
		const marsh = smooth(valleyRim, neck + 14, p.x);
		const rust = smooth(valleyRim, neck + 14, -p.x);
		const clock = clamp((-Math.cos(s.time * Math.PI / 180) - 0.05) * 1.45, 0, 1);
		const dusk = menu || family ? 0 : game.trial ? 1 : Math.max(marsh, vision ? 0 : clock * (1 - .67 * rust));
		fog.color.copy(menu ? sunset : day).lerp(night, dusk).lerp(cinder, rust).lerp(moon, marsh);
		fog.density = menu ? 0.0127 : game.scent && !vision ? 0.028 : 0.0102 + marsh * .004;
		light.position.set(p.x - 6, y + (menu ? 12 : 18), p.z - 32);
		light.target.position.set(p.x, y, p.z);
		light.intensity = menu ? 5.3 : 4.65 - dusk * 3.5;
		light.color.setHex(menu ? 0xffb35e : dusk > 0.6 ? 0xb6d4ff : 0xffd391);
		fill.intensity = menu ? 1.59 : 1.48 - dusk * 0.32;
		fill.color.setHex(dusk > 0.6 ? 0x9daadb : 0x9fbfff);
		rim.intensity = menu ? 1.06 : 0.63 - dusk * 0.34;
		glow.intensity = 17 * marsh;
		glow.position.set(p.x + 2, y + 2.2, p.z - 1);
		terrain.update(p.x, p.z, time, settings.quality, memory ? mother.paws : p === game.stag ? cast.get(game.stag)?.paws ?? [] : avatar.paws, dusk);
		signs.update(game, p, time, Boolean(vision));
		stones.update(game, p, time, menu || Boolean(vision && !family));
		motes.update(p, time, menu);
		if (vision === 'river') {
			cam.fov = slim ? 52 : 40;
			cam.position.set(p.x * .45, y + 1.36, p.z - 6 + .53 * Math.sin(.34 * shot));
			cam.lookAt(p.x, y + 1, p.z);
		} else if (vision && !family) {
			const drift = 1 - Math.exp(-shot * .23);
			const wide = vision === 'gorge' || vision === 'fen';
			const stag = vision === 'stag';
			cam.fov = wide ? 56 : 39;
			const scale = slim ? wide ? 1.14 : 1.58 : 1;
			const d = scale * (wide ? 21 - drift * 5 : stag ? 8.1 - drift : 5.3 - .83 * drift);
			const sign = vision === 'fen' ? -1 : 1;
			cam.position.set(p.x + d * sign, y + (wide ? 5.2 - drift * 2.3 : stag ? 1.42 : 1.02), p.z + (drift - .39) * d * .37);
			cam.lookAt(p.x - (wide ? sign * 9 : 0), y + (wide ? slim ? 3 : 5 : stag ? 1.6 : 1.1), p.z);
		} else if (sharing) {
			cam.fov = 38;
			const d = Math.max(4.5, (slim ? 6.8 : 12.4) / aspect);
			cam.position.set(-.28, y + 1.08, home.z - d - .4 * Math.exp(-shot * .75));
			cam.lookAt(.03, y + .79, home.z);
		} else if (family) {
			cam.fov = 37;
			// Keep Rowan and Fern inside the pan on either side of the text breakpoint.
			const distance = Math.max(8, (slim ? 8.4 : 15.4) / aspect);
			cam.position.set(home.x + Math.sin(time * 0.16) * 0.78, y + 1.35, home.z - distance);
			cam.lookAt(home.x - (slim ? .24 : .1), y + 1, home.z);
		} else if (menu) {
			const d = Math.max(3.9, 5.9 / aspect) * (1 + 0.015 * Math.cos(time * 0.31));
			cam.fov = 34;
			cam.position.set(p.x + 0.17 * Math.sin(time * 0.23), y + 1.03, p.z + d);
			cam.lookAt(p.x, y + 0.98, p.z);
		} else {
			if (game.celebration > 0 && settings.shake) camera.yaw += dt * 0.84;
			if (game.locked && distance(game.locked, p) > 0.7) camera.yaw += angle(heading(p, game.locked) - camera.yaw) * Math.min(1, dt * 5.3);
			zoom += ((game.site >= 0 ? 1 : 0) - zoom) * Math.min(1, dt * 4);
			cam.fov = (slim ? 64 : 52) + zoom * 4;
			const closing = game.celebration > 0 ? Math.sin(Math.PI * (1 - game.celebration / 2.1) / 2) : 0;
			const at = offset(p, camera.yaw, 2.9 * closing - 5.1 - zoom * 1.6 - (slim ? 1 : 0));
			const aim = offset(p, camera.yaw, 1.5 - closing);
			elevation = wasMenu || Math.abs(elevation - y) > 2 ? y : elevation + (y - elevation) * Math.min(1, dt * 14);
			const rumble = settings.shake ? camera.shake : 0;
			camera.shake = Math.max(0, camera.shake - dt * 0.95);
			const pitch = camera.pitch - (rust + marsh) * .27;
			const high = elevation + 3.3 + zoom * 1.65 - 3.45 * closing + pitch * 3.5;
			cam.position.set(at.x, Math.max(height(at.x, at.z) + 0.72, high) + rumble * Math.sin(time * 125), at.z);
			cam.lookAt(aim.x + Math.sin(time * 89) * rumble, elevation + 0.98 - pitch * 0.7, aim.z);
		}
		wasMenu = menu;
		cam.updateProjectionMatrix();
		sky.update(menu || memory, dusk, fog.color, cam.position, time, marsh);
		renderer.render(scene, cam);
	};
	const dispose = function() {
		for (const model of cast.values()) model.dispose();
		avatar?.dispose();
		for (const unit of [terrain, stones, signs, mother, motes, sky, granite, light, renderer]) unit.dispose();
	};
	return { draw, dispose, project, hitPoint, camera };
};
export type Scene = ReturnType<typeof createScene>;
