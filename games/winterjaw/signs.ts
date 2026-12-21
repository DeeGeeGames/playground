import * as T from 'three';
import type { Game } from './game';
import { rockMaterial, sightline, type SurfaceMap } from './materials';
import { crossings, reached } from './song';
import { height, randomStream } from './terrain';
import { waterMaterial } from './water';
import { caches, distance, fenLevel, pillars as flanks, rim, source, stones, type Point } from './world';

// Stone jambs remain when a passage opens. Blue veins come alive one by one
// along the fen route, with a gold ring on the stone that needs an answer.
export const trailSigns = function(texture: SurfaceMap) {
	const root = new T.Group();
	const rand = randomStream(413);
	const block = new T.DodecahedronGeometry(1, 1);
	const focus = new T.Vector3();
	const granite = rockMaterial(texture, focus);
	granite.vertexColors = false;
	granite.color.setHex(0x625355);
	const dark = rockMaterial(texture, focus);
	dark.vertexColors = false;
	dark.color.setHex(0x313958);
	const ring = new T.TorusGeometry(1, .042, 6, 48);
	const gold = new T.MeshBasicMaterial({ color: 0xffda74 });
	const blue = new T.MeshBasicMaterial({ color: 0x44feff });
	// Cull the illuminated bands with the same sightline as the stone below.
	blue.onBeforeCompile = function(shader) {
		shader.uniforms['focus'] = new T.Uniform(focus);
		shader.vertexShader = 'varying vec3 world;\n' + shader.vertexShader.replace('#include <begin_vertex>',
			'#include <begin_vertex>\nworld = (modelMatrix * vec4(position, 1.)).xyz;');
		shader.fragmentShader = 'uniform vec3 focus; varying vec3 world;\n' +
			shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + sightline);
	};
	const gem = new T.OctahedronGeometry(1);
	const rock = function(group: T.Group, x: number, y: number, z: number, radius: number, tall: number, material = granite) {
		const b = new T.Mesh(block, material);
		b.position.set(x, y, z);
		b.rotation.set((rand() - .5) * .22, rand() * 6, (rand() - .5) * .24);
		b.scale.set(radius, tall, radius * .93);
		b.castShadow = b.receiveShadow = true;
		group.add(b);
		return b;
	};
	const anchor = function(p: Point) {
		const group = new T.Group();
		group.position.set(p.x, height(p.x, p.z), p.z);
		root.add(group);
		return group;
	};
	const gates = crossings.map(function(c) {
		const group = anchor({ x: Math.sign(c.point.x) * (rim + 7), z: 0 });
		const slide = new T.Group();
		group.add(slide);
		for (const side of [-1, 1]) {
			rock(group, 0, 2, side * 14, 6.5, 16);
			rock(group, 0, 13, side * 6, 7.5, 5.5, dark);
		}
		for (let i = -3; i <= 3; i++) {
			rock(slide, -Math.sign(c.point.x) * 3, 0, i * 3, 4.6, 4 + rand() * 4);
			rock(slide, 0, 5, i * 3, 3.7, 5 + rand() * 4, dark);
		}
		return { group, slide, c };
	});
	const pillars = stones.map(function(p) {
		const group = anchor(p);
		for (const flank of flanks.filter(f => distance(p, f) < 6)) {
			const x = flank.x - p.x, z = flank.z - p.z;
			const y = height(flank.x, flank.z) - group.position.y;
			rock(group, x, y + .95, z, .85, x > 0 ? 3.64 : 3, dark);
			for (let j = 0; j < 4; j++) {
				const band = new T.Mesh(ring, blue);
				band.position.set(x, y + 1 + j * .61, z);
				band.rotation.x = Math.PI / 2 + .15 * Math.sign(x);
				band.scale.setScalar(.89 - .02 * j);
				group.add(band);
			}
		}
		const halo = new T.Mesh(ring, gold);
		halo.position.y = 5.3;
		const heart = new T.Mesh(gem, gold);
		heart.scale.set(.22, .68, .22);
		group.add(heart, halo);
		const border = new T.RingGeometry(4.86, 5, 72);
		border.rotateX(-Math.PI / 2);
		const pos = border.getAttribute('position');
		for (let i = 0; i < pos.count; i++) pos.setY(i, height(p.x + pos.getX(i), p.z + pos.getZ(i)) - group.position.y + .071);
		const shore = new T.Mesh(border, gold);
		group.add(shore);
		return { group, halo, heart, shore };
	});
	const dens = caches.map(function(p) {
		const group = anchor(p);
		for (let i = 0; i < 7; i++) {
			const t = i * Math.PI * 2 / 7;
			rock(group, .62 * Math.cos(t), .06, .62 * Math.sin(t), .34, .34 + .3 * rand());
		}
		const sign = new T.Mesh(gem, gold);
		sign.scale.set(.2, .44, .2);
		group.add(sign);
		return { group, sign };
	});
	const ripples = [0, 1, 2].map(function() {
		const wave = new T.Mesh(ring, new T.MeshBasicMaterial({ color: 0x89efff, transparent: true, depthWrite: false }));
		wave.rotation.x = Math.PI / 2;
		root.add(wave);
		return wave;
	});
	const clock = new T.Uniform(0);
	const pool = new T.CircleGeometry(4, 64);
	pool.rotateX(-Math.PI / 2);
	const floor = pool.getAttribute('position');
	const colors = [];
	for (let i = 0; i < floor.count; i++) {
		const x = source.x + floor.getX(i), z = source.z + floor.getZ(i);
		floor.setXYZ(i, x, height(x, z) + (i ? .016 : .13), z);
		colors.push(.035, i ? .47 : .25, .55);
	}
	pool.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
	const spring = new T.Mesh(pool, waterMaterial(clock, new T.Uniform(0)));
	const tracks = anchor(source);
	const sign = new T.Mesh(gem, gold);
	sign.scale.set(.23, .58, .23);
	tracks.add(sign);
	for (let i = 0; i < 3; i++) {
		const x = (i - 1) * .22;
		rock(tracks, x, .01, 0, .07, .12, dark).scale.z = .72;
	}
	root.add(spring);
	const update = function(game: Game, point: Point, t: number, vision: boolean) {
		focus.set(point.x, height(point.x, point.z) + .8, point.z);
		clock.value = t;
		spring.visible = game.s.trail === 'river';
		tracks.visible = game.s.thaw && game.s.trail === 'summit';
		sign.position.y = 1.5 + .16 * Math.sin(t * 2);
		sign.rotation.y = t;
		for (const { c, group, slide } of gates) {
			group.visible = distance(point, group.position) < 135;
			slide.visible = !reached(game.s, c.key);
		}
		pillars.forEach(function({ group, halo, heart, shore }, i) {
			group.visible = distance(point, group.position) < 130;
			halo.visible = shore.visible = i === game.note;
			heart.material = i === game.note ? gold : blue;
			heart.position.y = halo.position.y = 5.3 + .28 * Math.sin(t * 2);
			heart.rotation.y = t;
			halo.rotation.y = Math.atan2(point.x - group.position.x, point.z - group.position.z);
			halo.scale.setScalar(1.1 + .16 * Math.sin(t * 3));
		});
		dens.forEach(function({ group, sign }, i) {
			group.visible = !game.s.caches.includes(i) && distance(point, group.position) < 68;
			sign.position.y = 1.3 + .13 * Math.sin(t * 2);
			sign.rotation.y = t;
		});
		ripples.forEach(function(wave, i) {
			wave.visible = !vision && game.flooded;
			if (!wave.visible) return;
			const phase = (game.s.time * .89 + i / 3) % 1;
			const radius = .55 + phase * (game.skim ? 3.6 : 1.7);
			wave.position.set(point.x, fenLevel + .024, point.z);
			wave.scale.set(radius, radius, .35);
			wave.material.opacity = (game.skim ? .95 : .53) * (1 - phase);
		});
	};
	return { root, update, dispose: function() {
		for (const item of [pool, spring.material, ...pillars.map(p => p.shore.geometry), block, granite, dark, ring, gold, blue, gem, ...ripples.map(r => r.material)]) item.dispose();
	} };
};
