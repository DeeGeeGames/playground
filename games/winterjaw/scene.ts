import * as T from 'three';
import { prey, wolf, type Creature, type Pose } from './animals';
import { preyType, progress, type Body, type Game } from './game';
import { height, landscape } from './landscape';
import { coat, echoes, packs, type Identity } from './lore';
import type { Settings } from './progress';
import { randomStream } from './terrain';
import { angle, clamp, distance, heading, home, lookout, offset, type Point } from './world';

const skyDome = function() {
	const material = new T.ShaderMaterial({
		side: T.BackSide, depthWrite: false,
		uniforms: { dawn: new T.Uniform(1), dusk: new T.Uniform(0) },
		vertexShader: `
			varying vec3 dir;
			void main() {
				dir = position;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
			}`,
		fragmentShader: `
			uniform float dawn;
			uniform float dusk;
			varying vec3 dir;
			void main() {
				vec3 v = normalize(dir);
				float y = smoothstep(.0,.66,v.y);
				vec3 night = mix(vec3(.22,.31,.48),vec3(.018,.046,.15),y);
				vec3 day = mix(vec3(.93,.73,.51),vec3(.082,.32,.51),y);
				vec3 rose = mix(vec3(1.,.46,.21),vec3(.075,.10,.26),smoothstep(.045,.45,v.y));
				vec3 color = mix(mix(day,night,dusk),rose,dawn);
				vec3 sun = normalize(vec3(-.15,.19,-1.));
				float d = length(v-sun);
				color += (vec3(1.,.54,.18)*(1.-dusk) + vec3(.26,.38,.52)*dusk) *
					(.44*exp(-d*5.) + .42*exp(-d*14.));
				color += vec3(1.,.94,.68) * (1.-smoothstep(.0,.002,d-mix(.035,.087,dawn)));
				gl_FragColor = vec4(color,1.);
				#include <colorspace_fragment>
			}`,
	});
	return new T.Mesh(new T.SphereGeometry(380, 32, 20), material);
};

const decorations = function() {
	const root = new T.Group();
	const stone = new T.DodecahedronGeometry(1);
	const diamond = new T.OctahedronGeometry(1);
	const ring = new T.TorusGeometry(0.59, 0.039, 4, 4);
	const granite = new T.MeshLambertMaterial({ color: 0x605964, flatShading: true });
	const charcoal = new T.MeshLambertMaterial({ color: 0x2a2630, flatShading: true });
	const gold = new T.MeshBasicMaterial({ color: 0xffdf8d });
	const red = new T.MeshBasicMaterial({ color: 0xff5b38 });
	const blue = new T.MeshBasicMaterial({ color: 0x73ffff });
	for (const surface of [granite, charcoal, gold, red, blue]) {
		surface.onBeforeCompile = function(shader) {
			shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
				#include <clipping_planes_fragment>
				float dither = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00583))));
				if (smoothstep(1., 2.65, gl_FragCoord.z / gl_FragCoord.w) <= dither) discard;
			`);
		};
	}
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
	const cloud = new T.Points(geometry, material);
	cloud.frustumCulled = false;
	const update = function(p: Point, time: number, menu: boolean) {
		const snow = p.z < -60;
		const width = menu ? 15 : 42;
		const y = height(p.x, p.z);
		const wrap = function(value: number) { return value - Math.floor(value / width + 0.5) * width; };
		geometry.setDrawRange(0, snow ? size : menu ? 175 : 240);
		material.color.setHex(snow ? 0xf1fcff : 0xffde8e);
		material.size = menu ? 0.018 : snow ? 0.056 : 0.037;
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
		time, speed: a.speed, turn: a.turn, bite: a.move === 'bite' ? t : 0, leap: a.move === 'leap' ? t : 0,
		dodge: a.move === 'dodge' ? t : 0, howl: a.move === 'howl' ? t : 0,
		hit: a.wound > 0 && a.hp > 0 ? 1 - a.wound / 0.35 : 0, death: a.move === 'dead' ? t : 0,
		rest: a.move === 'feed' ? Math.sin(Math.PI * t) : a.windup > 0 ? 0.32 : 0,
		swing: a.sequence === 3 ? 2 : a.sequence % 2 ? -1 : 1,
	};
};
const makeAnimal = function(a: Body, site: number): Creature {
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
	root.position.set(p.x, height(p.x, p.z) + 0.025, p.z);
	const front = offset(p, yaw, 0.6);
	const rear = offset(p, yaw, -0.6);
	root.rotation.set(-Math.atan2(height(front.x, front.z) - height(rear.x, rear.z), 1.2), yaw, 0, 'YXZ');
	creature.pose(pose);
};
export const createScene = function(canvas: HTMLCanvasElement) {
	const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = T.PCFShadowMap;
	const scene = new T.Scene();
	const fog = new T.FogExp2(0xffbe86, 0.0135);
	scene.fog = fog;
	const cam = new T.PerspectiveCamera(51, 1, 0.07, 450);
	const sky = skyDome();
	const terrain = landscape();
	const stones = decorations();
	const motes = specks();
	const light = new T.DirectionalLight(0xffcc85, 2.7);
	const fill = new T.HemisphereLight(0xd3e4ff, 0xffbfa2, 1.66);
	const rim = new T.DirectionalLight(0xffedcb, 1.55);
	light.castShadow = true;
	light.shadow.mapSize.set(1536, 1536);
	light.shadow.normalBias = 0.026;
	light.shadow.bias = -0.00022;
	Object.assign(light.shadow.camera, { left: -20, right: 20, bottom: -20, top: 20, near: 1, far: 90 });
	light.shadow.camera.updateProjectionMatrix();
	rim.position.set(7, 4, 5);
	scene.add(sky, terrain.root, stones.root, motes.cloud, fill, light, light.target, rim);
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
	const sunset = new T.Color(0xffbd8d);
	const day = new T.Color(0xffdeb2);
	const night = new T.Color(0x768eb5);
	const draw = function(game: Game, menu: boolean, editing: boolean, identity: Identity, settings: Settings, time: number, dt: number, ending = false) {
		const { hero, s } = game;
		const p = menu ? lookout : ending ? home : hero;
		const y = height(p.x, p.z);
		const aspect = innerWidth / innerHeight;
		const slim = aspect < 1;
		const size = [innerWidth, innerHeight, menu, ending, settings.quality].join();
		if (size !== last) {
			last = size;
			renderer.setPixelRatio(Math.min(devicePixelRatio, settings.quality ? 1.6 : 1, (settings.quality ? 1920 : 1080) / Math.max(innerWidth, innerHeight)));
			renderer.setSize(innerWidth, innerHeight, false);
			renderer.shadowMap.enabled = settings.quality;
			cam.clearViewOffset();
			cam.aspect = aspect;
			if (ending && !slim) cam.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.211, 0, innerWidth, innerHeight);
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
		const pose = poseOf(hero, menu || ending ? time : s.time);
		if (menu || ending) {
			pose.speed = pose.hit = pose.death = pose.rest = pose.bite = pose.leap = pose.dodge = pose.turn = 0;
			pose.howl = !editing && time % 21 > 18 ? (time % 21 - 18) / 3 : 0;
		}
		placeAnimal(avatar, p, ending ? -2.93 : menu ? -0.83 + camera.spin : hero.yaw, pose);
		for (const [a, model] of cast) {
			if (menu || distance(p, a) > 50 || !game.wildlife.includes(a) && !game.enemies.includes(a) && !game.family.includes(a)) {
				scene.remove(model.root);
				model.dispose();
				cast.delete(a);
			} else model.root.visible = false;
		}
		if (!menu) {
			for (const a of game.trial ? game.enemies : [...game.family, ...game.wildlife, ...game.enemies]) {
				if (ending && !game.family.includes(a)) continue;
				if (distance(a, p) > 42 || (preyType(a.kind) && a.hp <= 0 && a.respawn <= 14)) continue;
				let model = cast.get(a);
				if (!model) {
					model = makeAnimal(a, game.site);
					cast.set(a, model);
					scene.add(model.root);
				}
				model.root.visible = true;
				if (ending) {
					const shift = a.kind === 'elder' ? -2.34 : a.kind === 'pup' ? -1.1 : 1.83;
					const rest = { ...pose, time: time + shift, howl: (time + shift * 0.24) % 12 < 3 ? (time + shift * 0.24) % 12 / 3 : 0 };
					placeAnimal(model, { x: shift, z: home.z + (a.kind === 'pup' ? -0.9 : 1) }, Math.PI + shift * 0.28, rest);
				} else placeAnimal(model, a, a.yaw, poseOf(a, s.time + a.nest.x * 0.1 + a.nest.z * 0.07));
			}
		}
		const dusk = menu || ending ? 0 : game.trial ? 1 : clamp((-Math.cos(s.time * Math.PI / 180) - 0.05) * 1.45, 0, 1);
		if (sky.material.uniforms['dawn']) sky.material.uniforms['dawn'].value = menu ? 1 : 0;
		if (sky.material.uniforms['dusk']) sky.material.uniforms['dusk'].value = dusk;
		fog.color.copy(menu ? sunset : day).lerp(night, dusk);
		fog.density = menu ? 0.016 : game.scent ? 0.028 : 0.0125;
		light.position.set(p.x - 20, y + (menu ? 14 : 32), p.z - 17);
		light.target.position.set(p.x, y, p.z);
		light.intensity = menu ? 3.25 : 2.8 - dusk * 1.8;
		light.color.setHex(menu ? 0xffac58 : dusk > 0.6 ? 0xb6d4ff : 0xffda9e);
		fill.intensity = menu ? 1.62 : 1.84 - dusk * 0.55;
		fill.color.setHex(dusk > 0.6 ? 0x9daadb : 0xc1deff);
		rim.intensity = menu ? 1.25 : 0.52;
		terrain.update(p.x, p.z, time);
		stones.update(game, p, time, menu);
		motes.update(p, time, menu);
		if (ending) {
			cam.fov = 37;
			cam.position.set(home.x + Math.sin(time * 0.16) * 0.78, y + 1.35, home.z - 8);
			cam.lookAt(home.x, y + 1, home.z);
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
			const high = elevation + 3.3 + zoom * 1.65 - 3.45 * closing + camera.pitch * 3.5;
			cam.position.set(at.x, Math.max(height(at.x, at.z) + 0.72, high) + rumble * Math.sin(time * 125), at.z);
			cam.lookAt(aim.x + Math.sin(time * 89) * rumble, elevation + 0.98 - camera.pitch * 0.7, aim.z);
		}
		wasMenu = menu;
		cam.updateProjectionMatrix();
		sky.position.copy(cam.position);
		renderer.render(scene, cam);
	};
	const dispose = function() {
		for (const model of cast.values()) model.dispose();
		avatar?.dispose();
		for (const unit of [terrain, stones, motes, sky.geometry, sky.material, light, renderer]) unit.dispose();
	};
	return { draw, dispose, project, camera };
};
export type Scene = ReturnType<typeof createScene>;
