import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { type Battle, type Event, Unit } from './battle';
import { createField } from './field';
import { createFire } from './fire';
import { makeMap } from './maps';
import { buildRig } from './models';
import { between, distance, obstruction, type Point } from './spatial';
import { buildTerrain } from './terrain';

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
	const rigs = new Map<Unit, ReturnType<typeof buildRig> & { enemy: boolean; dim: boolean }>();
	const pending: Event[] = [];
	const fire = createFire(scene, rigs);
	const field = createField(scene);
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
	const add = function (e: Event) { pending.push(e); };
	const sightline = new T.Line3(), hullCenter = new T.Vector3(), closest = new T.Vector3();
	const obscuresPilot = function (u: Unit, player: Unit) {
		if (distance(u, player) < 9) return true;
		sightline.start.copy(camera.position);
		sightline.end.copy(player.center);
		hullCenter.copy(u.center);
		sightline.closestPointToPoint(hullCenter, true, closest);
		return closest.distanceTo(hullCenter) < 4.5 * u.size;
	};
	const drawRig = function (u: Unit, b: Battle | undefined, hide: boolean, dt: number) {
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
		rig.mounts.advance(dt);
		for (const e of pending) {
			const shot = e.rounds?.[0];
			if (shot?.source === u) rig.mounts.fire(shot.gun);
		}
		const idle = .012 * Math.sin(clock * 1.6);
		rig.pose(u.gait, u.kick,
			b ? u.hip - u.yaw : .13 + idle * 5, u.pitch + idle, u.hit, dt);
		if (!b || (!u.enemy && u !== b.player)) rig.metal.field.value.setScalar(0);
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
			field.clear();
			fire.clear();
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
			// Look over the inside of the shoulder, even when a wall pushes
			// the camera forward. Crawlers need more room for their rear claws.
			const right = portrait ? 1.25 : 2.75;
			const back = (portrait ? 16 : p.gait.gear.crawler ? 18 : 16.25) * Math.cos(p.pitch);
			// Clear the shoulder when tracking a target below the airborne rig.
			const lift = Math.max(1, (portrait ? 6.1 : 7.6) - Math.sin(p.pitch) * (!portrait && p.pitch < 0 ? 15 : 10));
			const jolt = p.kick * .12 + b.hurt * .29;
			const eye = { x: p.x + (right * cos - back * sin) * s, z: p.z + (right * sin + back * cos) * s,
				y: p.center.y + lift * s + Math.sin(clock * 103) * jolt + p.gait.heave * .27 };
			const hit = obstruction(p.center, eye, b.blocks, .4);
			const pos = between(p.center, eye, Math.max(0, hit.t - .018));
			hide = hit.t < (portrait ? .65 : .55);
			camera.position.set(pos.x, pos.y, pos.z);
			camera.fov = (portrait ? 70 : 60) + (p.jet ? 3 : 0);
			camera.lookAt(p.x + sin * 44, p.center.y + 44 * Math.tan(p.pitch) - (portrait ? 1 : 3), p.z - cos * 44);
		} else {
			const arc = .61 + Math.sin(clock * .23) * (hangar ? .67 : .14);
			hero.hip = Math.PI + arc;
			camera.fov = portrait ? 48 : 39;
			const range = portrait ? (hangar ? 15 : 12) : hangar ? 12.85 : 11.85;
			const offset = portrait ? .25 : range * Math.min(2, camera.aspect) * (hangar ? .129 : .134);
			camera.position.set(-offset, 2.25 + Math.sin(clock * .32) * .19, 60 + range);
			camera.lookAt(-offset, portrait ? (hangar ? 1 : 2.2) : 3.24, 60);
		}
		for (const u of units) drawRig(u, b, u === b?.player && hide, dt);
		camera.updateProjectionMatrix();
		terrain?.update(clock, camera, b?.blocks);
		if (b) {
			field.render(b,dt);
			fire.render(b,dt,pending);
		}
		pending.length = 0;
		renderer.setRenderTarget(frame);
		renderer.render(scene, camera);
		renderer.setRenderTarget(null);
		screen.render(renderer);
	};
	return { project, render, add, dispose() {
		for (const rig of rigs.values()) rig.dispose();
		field.dispose();
		terrain?.dispose();
		fire.dispose();
		frame.dispose();
		filter.dispose();
		screen.dispose();
		renderer.dispose();
	} };
};
export type View = ReturnType<typeof createView>;
