import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { weapons } from './arsenal';
import { type Battle, type Event, Unit } from './battle';
import { createExhaust } from './exhaust';
import { makeMap } from './maps';
import { buildRig } from './models';
import { between, distance, obstruction, type Point } from './spatial';
import { buildTerrain } from './terrain';

interface Particle extends Point {
	vx: number; vy: number; vz: number;
	life: number; max: number;
	size: number; color: number;
	debris: boolean;
}
interface Beam { start: Point; end: Point; life: number; color: number }

const batch = function (scene: T.Scene, shape: T.BufferGeometry, opacity = 1) {
	const material = new T.MeshBasicMaterial({ transparent: opacity < 1, opacity, depthWrite: opacity === 1, side: T.DoubleSide });
	const mesh = new T.InstancedMesh(shape, material, 640);
	mesh.frustumCulled = false;
	const dummy = new T.Object3D(), ink = new T.Color();
	scene.add(mesh);
	let count = 0;
	const draw = function (p: Point, color: number, w: number, h: number, d: number, direction?: Point, roll = 0) {
		if (count >= 640) return;
		dummy.position.set(p.x, p.y, p.z);
		dummy.scale.set(w, h, d);
		dummy.rotation.set(0, 0, roll);
		if (direction) dummy.lookAt(direction.x, direction.y, direction.z);
		dummy.updateMatrix();
		mesh.setMatrixAt(count, dummy.matrix);
		mesh.setColorAt(count++, ink.setHex(color));
	};
	return { draw, flush() {
		mesh.count = count;
		mesh.instanceMatrix.needsUpdate = true;
		if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
		count = 0;
	}, dispose() { mesh.dispose(); shape.dispose(); material.dispose(); } };
};

export const createView = function (canvas: HTMLCanvasElement) {
	// Driver multisampling intermittently dropped entire moving parts in Chromium.
	// Filter the completed scene instead and keep the HTML sights pixel sharp.
	const renderer = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
	const frame = new T.WebGLRenderTarget(1, 1, { colorSpace: T.SRGBColorSpace });
	const resolution = new T.Vector2();
	const filter = new T.ShaderMaterial({
		uniforms: { tDiffuse: { value: frame.texture }, resolution: { value: resolution } },
		vertexShader: FXAAShader.vertexShader,
		fragmentShader: FXAAShader.fragmentShader.replace('gl_FragColor = ApplyFXAA( tDiffuse, resolution.xy, vUv );', `
			vec2 screen = vUv - .5;
			gl_FragColor = ApplyFXAA(tDiffuse, resolution.xy, vUv);
			gl_FragColor.rgb *= 1. - .52 * dot(screen, screen);
			#include <colorspace_fragment>
		`),
	});
	const screen = new FullScreenQuad(filter);
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = T.PCFShadowMap;
	const scene = new T.Scene();
	const camera = new T.PerspectiveCamera(54, 1, .15, 1000);
	const exhaust = createExhaust(scene, camera);
	const rigs = new Map<Unit, ReturnType<typeof buildRig> & { enemy: boolean; dim: boolean }>();
	const dust: Particle[] = [];
	const lines: Beam[] = [];
	const cube = batch(scene, new T.BoxGeometry());
	const flash = batch(scene, new T.IcosahedronGeometry(1), .76);
	const halo = batch(scene, new T.SphereGeometry(1, 12, 8), .18);
	const ground = batch(scene, new T.CircleGeometry(1, 26).rotateX(-Math.PI / 2), .32);
	const ring = batch(scene, new T.RingGeometry(.91, 1, 48).rotateX(-Math.PI / 2), .9);
	const layers = [cube, flash, halo, ground, ring];
	let terrain: ReturnType<typeof buildTerrain> | undefined;
	let mapId = -1;
	let active: Battle | undefined;
	let hero = new Unit(14, 0, 60);
	let width = 0, height = 0, clock = 0;
	const projection = new T.Vector3();
	const project = function (p: Point) {
		projection.set(p.x, p.y, p.z).project(camera);
		return { x: 50 + projection.x * 50, y: 50 - projection.y * 50, behind: projection.z > 1 || projection.z < -1 };
	};
	const add = function (e: Event) {
		exhaust.cue(e);
		if (e.end) lines.push({ start: e.at, end: e.end, life: .145, color: e.color });
		const large = e.kind === 'boom';
		if (e.kind === 'step') return;
		const count = large ? 22 : e.kind === 'launch' ? 3 : e.kind === 'hit' || e.kind === 'spark' ? 7 : 0;
		for (let i = 0; i < count && dust.length < 380; i++) {
			const speed = (large ? 6 + e.size * 3 : 12);
			const debris = large && i % 4 === 0;
			const life = (.55 + .45 * Math.random()) * (large ? (debris ? 1.18 : .62) : .2);
			dust.push({ x: e.at.x, y: e.at.y + .16, z: e.at.z, life, max: life, debris,
				vx: (Math.random() - .5) * speed, vy: Math.random() * speed, vz: (Math.random() - .5) * speed,
				size: e.size * (debris ? .15 : large ? .24 : .16),
				color: debris ? 0x342e29 : i % 3 === 0 ? 0xfff6b8 : e.color });
		}
	};
	const streak = function (from: Point, to: Point, color: number, r: number) {
		const length = Math.hypot(distance(from, to), from.y - to.y);
		const mid = between(from, to, .5);
		cube.draw(mid, color, r, r, length, to);
		halo.draw(mid, color, r * 2.5, r * 2.5, length * .63, to);
	};
	const effects = function (b: Battle, dt: number) {
		for (let n = dust.length - 1; n >= 0; n--) {
			const s = dust[n];
			if (!s) continue;
			s.life -= dt;
			if (s.life <= 0) { dust.splice(n, 1); continue; }
			s.vy -= (s.debris ? 35 : 9) * dt;
			s.x += s.vx * dt; s.z += s.vz * dt; s.y += s.vy * dt;
			const r = s.size * s.life / s.max;
			if (s.debris) cube.draw(s, s.color, r, r * 1.7, r, undefined, s.life * 8);
			else streak(s, { x: s.x - s.vx * .05, y: s.y - s.vy * .06, z: s.z - s.vz * .05 }, s.color, r * .62);
		}
		for (const line of lines) { line.life -= dt; streak(line.start, line.end, line.color, Math.max(.02, line.life * 2)); }
		while (lines[0] && lines[0].life <= 0) lines.shift();
		for (const s of b.shots) {
			const w = weapons[s.gun], v = s.velocity;
			const r = w.damage > 30 ? .42 : .22;
			const tint = s.hostile ? 0xff4432 : w.color;
			const trail = w.family === 'Ordnance' ? .085 : .038;
			streak(s, { x: s.x - v.x * trail, y: s.y - v.y * trail, z: s.z - v.z * trail }, tint, r * .72);
			flash.draw(s, 0xfff5dd, r, r, r);
			halo.draw(s, tint, r * 2.5, r * 2.5, r * 2.5);
		}
		for (const z of b.zones) {
			const p = { x: z.x, y: .12, z: z.z };
			if (z.type === 'repair') {
				ring.draw(p, 0x39ffbc, 2.6, 1, 2.6);
				p.y += 1.55 + Math.sin(clock * 4) * .35;
				flash.draw(p, 0x18ffb5, .92, 1.1, .92);
				halo.draw(p, 0x21ffac, .65, 6, .65);
			} else {
				const r = z.type === 'slag' ? 8 : 2;
				ground.draw(p, 0xff4818, r, 1, r);
				ring.draw(p, 0xff7735, r, 1, r);
				flash.draw(p, 0xffb32e, r * .76, .32 + Math.sin(clock * 7) * .13, r * .76);
			}
		}
		if (b.setup.mode === 2) {
			ring.draw({ x: 0, y: .16, z: 0 }, 0x48efff, 18, 1, 18);
			ground.draw({ x: 0, y: .12, z: 0 }, 0x009ceb, 18, 1, 18);
			halo.draw({ x: 0, y: 4, z: 0 }, 0x21fbff, .7, 15, .7);
		}
	};
	const sightline = new T.Line3(), hullCenter = new T.Vector3(), closest = new T.Vector3();
	const obscuresPilot = function (u: Unit, player: Unit) {
		if (distance(u, player) < 9) return true;
		sightline.start.copy(camera.position);
		sightline.end.copy(player.center);
		hullCenter.copy(u.center);
		sightline.closestPointToPoint(hullCenter, true, closest);
		return closest.distanceTo(hullCenter) < 4.5 * u.size;
	};
	const drawRig = function (u: Unit, b: Battle | undefined, hide: boolean) {
		let rig = rigs.get(u);
		if (!rig) { rig = { ...buildRig(u.id, u.enemy), enemy: u.enemy, dim: false }; rigs.set(u, rig); scene.add(rig.root); }
		const s = b ? u.size : 1;
		rig.root.visible = !hide;
		// Clear the sightline when a suit drops past the shell it just vacated.
		const dim = !!b && !u.enemy && u !== b.player && obscuresPilot(u, b.player);
		if (dim !== rig.dim) {
			rig.dim = dim;
			rig.root.traverse(function (part) {
				if (!(part instanceof T.Mesh) || !(part.material instanceof T.Material)) return;
				part.material.transparent = dim;
				part.material.opacity = dim ? .045 : 1;
				part.material.depthWrite = !dim;
				part.material.needsUpdate = true;
			});
		}
		rig.root.position.set(u.x, u.y, u.z);
		rig.root.scale.setScalar(s);
		rig.root.rotation.y = -u.hip;
		const idle = .012 * Math.sin(clock * 1.6);
		rig.pose(u.stride, Math.min(1, Math.hypot(u.vx, u.vz) / u.data.speed), u.y > .06, u.kick,
			b ? u.hip - u.yaw : .13 + idle * 5, u.pitch + idle, u.jet, u.hit);
		const base = { x: u.x, y: .09, z: u.z };
		if (u.y < 1) ground.draw(base, 0x241e19, s * 2.1, 1, s * 1.32);
		if (!b || hide || dim) return;
		if (u.active > 0 || u.invulnerable > 0) {
			const r = 3.9 * s;
			halo.draw(u.center, u.effect === 'Veil' ? 0xab7aff : 0x37ddff, r, r, r);
			ring.draw(base, 0x6afaff, r, 1, r);
		}
		if (u.charge) {
			const r = s * u.charge;
			const nose = { x: u.x + 2 * s * Math.sin(u.yaw), y: u.center.y + s, z: u.z - 2 * s * Math.cos(u.yaw) };
			flash.draw(nose, weapons[u.gun].color, r, r, r);
		}
	};
	const render = function (dt: number, b: Battle | undefined, id: number, map: number, hangar: boolean, paused: boolean) {
		const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
		if (width !== w || height !== h) {
			width = w; height = h;
			renderer.setPixelRatio(Math.min(1.6, window.devicePixelRatio, 1850 / w));
			renderer.setSize(w, h, false);
			renderer.getDrawingBufferSize(resolution);
			frame.setSize(resolution.x, resolution.y);
			resolution.set(1 / frame.width, 1 / frame.height);
			camera.aspect = w / h;
		}
		if (paused) dt = 0;
		clock += dt;
		if (map !== mapId) {
			terrain?.dispose();
			mapId = map;
			terrain = buildTerrain(scene, map, makeMap(map));
		}
		if (b !== active) {
			active = b;
			dust.length = lines.length = 0;
			exhaust.clear();
		}
		if (hero.id !== id) hero = new Unit(id, 0, 60);
		const units = b ? [b.player, ...b.enemies, ...b.vacant].filter(u => u.hp > 0) : [hero];
		for (const [u, rig] of rigs) if (!units.includes(u) || rig.enemy !== u.enemy) {
			rig.root.removeFromParent(); rig.dispose(); rigs.delete(u);
		}
		let hide = false;
		const portrait = w / h < .9;
		if (b) {
			const p = b.player, s = Math.max(.65, p.size);
			const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
			const right = portrait ? 1.25 : 3.5;
			const back = (portrait ? 16 : 13.5) * Math.cos(p.pitch);
			const lift = Math.max(1, 6.1 - Math.sin(p.pitch) * 10);
			const jolt = p.kick * .12 + b.hurt * .29;
			const eye = { x: p.x + (right * cos - back * sin) * s, z: p.z + (right * sin + back * cos) * s,
				y: p.center.y + lift * s + Math.sin(clock * 103) * jolt + Math.sin(p.stride * 2) * .048 };
			const hit = obstruction(p.center, eye, b.blocks, .4);
			const pos = between(p.center, eye, Math.max(0, hit.t - .018));
			hide = hit.t < .65;
			camera.position.set(pos.x, pos.y, pos.z);
			camera.fov = (portrait ? 70 : 54) + (p.jet ? 3 : 0);
			camera.lookAt(p.x + sin * 44, p.center.y + 44 * Math.tan(p.pitch) - 1, p.z - cos * 44);
			effects(b, dt);
			exhaust.render(dt, b.shots, units);
		} else {
			const arc = .61 + Math.sin(clock * .23) * (hangar ? .67 : .14);
			hero.hip = Math.PI + arc;
			camera.fov = portrait ? 48 : 39;
			const range = portrait ? (hangar ? 15 : 12) : hangar ? 12.85 : 11.85;
			const offset = portrait ? .25 : range * Math.min(2, camera.aspect) * (hangar ? .129 : .134);
			camera.position.set(-offset, 2.25 + Math.sin(clock * .32) * .19, 60 + range);
			camera.lookAt(-offset, portrait ? (hangar ? 1 : 2.2) : 3.24, 60);
		}
		for (const u of units) drawRig(u, b, u === b?.player && hide);
		camera.updateProjectionMatrix();
		terrain?.update(clock, camera, b?.blocks);
		for (const layer of layers) layer.flush();
		renderer.setRenderTarget(frame);
		renderer.render(scene, camera);
		renderer.setRenderTarget(null);
		screen.render(renderer);
	};
	return { project, render, add, dispose() {
		for (const rig of rigs.values()) rig.dispose();
		for (const layer of layers) layer.dispose();
		terrain?.dispose();
		exhaust.dispose();
		frame.dispose();
		filter.dispose();
		screen.dispose();
		renderer.dispose();
	} };
};
export type View = ReturnType<typeof createView>;
