import { trainHome } from './story';
import { PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from 'three';
import { freshSystems } from './systems';
import { enemy } from './combat';
import { createFleet } from './fleet';
import { createLandscape } from './landscape';
import { bearing, clamp, distance, wrap, type Point, type World } from './model';

export const view = function (renderer: WebGLRenderer, w: World) {
	const scene = new Scene();
	// The title uses the owner's hull but never displays a frozen battle or changes its clocks.
	const portrait = function (time: number): World {
		const player = {
			...w.player,
			x: 0,
			y: 0,
			z: 0,
			yaw: 0,
			roll: 0,
			pitch: 0,
			charge: 0,
			brace: 0,
			target: -1,
			speed: 22,
			hp: w.player.max,
			systems: freshSystems(),
		};
		return { ...w, time, player, ships: [], shots: [], bursts: [], shake: 0, pinned: false, spool: 0 };
	};
	const camera = new PerspectiveCamera(54, 1, 1, 80000);
	const land = createLandscape(scene, w.localSites, renderer, w.rocks, w.story.sector);
	const fleet = createFleet(scene);
	const v = new Vector3();
	let reel = 0,
		offset = 0,
		elevation = 0.32,
		yaw = w.player.yaw,
		tilt = elevation,
		zoom = 1;
	const center = function () {
		offset = 0;
		elevation = 0.32;
		w.pinned = false;
	};
	return {
		center,
		tracking() {
			return w.pinned;
		},
		track() {
			w.pinned = true;
			elevation = 0.32;
		},
		orbit(x: number, y: number) {
			if (w.pinned) {
				offset = wrap(yaw - w.player.yaw);
				w.pinned = false;
			}
			offset = wrap(offset + x);
			elevation = clamp(elevation + y, -0.32, 1.32);
		},
		project(p: Point) {
			v.copy(p).project(camera);
			return { x: (1 + v.x) * 0.5, y: (1 - v.y) * 0.5, visible: v.z < 1 && v.z > 0 };
		},
		heading() {
			return yaw;
		},
		draw(dt: number, docked: boolean, cinematic = false, wire = false) {
			if (cinematic || wire) reel += dt;
			if (wire) {
				const aspect = renderer.domElement.width / renderer.domElement.height;
				const wide = aspect > 1;
				const gap = wide ? Math.max(398, 954 / aspect) : 360 / aspect;
				camera.aspect = aspect;
				camera.fov = 46;
				camera.position.set(0, gap * (.24 + .12*Math.sin(reel*.23)), gap);
				camera.lookAt(-60, 0, 0);
				camera.setViewOffset(aspect*1000,1000,wide ? 252*aspect : 0,wide ? 239 : 353,aspect*1000,1000);
				camera.updateProjectionMatrix();
				camera.updateMatrixWorld();
				land.update(camera,reel,true,false);
				fleet.update(w,camera,false);
				renderer.render(scene,camera);
				return;
			}
			const frame = cinematic ? portrait(reel) : w;
			const p = frame.player,
				target = enemy(frame);
			const debris = frame.bursts.find(b => b.kind === 'kill' && b.age < 1.55);
			if (!target && frame.pinned && !debris) center();
			const focus = frame.pinned ? (debris ?? target) : undefined;
			const aspect = renderer.domElement.width / renderer.domElement.height;
			camera.aspect = aspect;
			const dir = cinematic
				? p.yaw + 1.03 + 0.41 * Math.sin(reel * 0.085)
				: docked
					? p.yaw + 1.92
					: focus
						? bearing(p, focus)
						: p.yaw + offset;
			if (cinematic) yaw = dir;
			yaw += wrap(dir - yaw) * (1 - Math.exp(-dt * 6));
			const angle = focus ? Math.atan2(focus.y - p.y, Math.hypot(focus.z - p.z, focus.x - p.x)) : 0;
			tilt +=
				(clamp(cinematic ? 0.13 + Math.cos(reel * 0.135) * 0.09 : docked ? 0.46 : elevation - angle, -1.49, 1.49) - tilt) *
				(1 - Math.exp(-dt * 5));
			const span = Math.max(1, Math.sqrt(1.05 / aspect));
			zoom += ((docked ? 1.36 : 1) - zoom) * (1 - Math.exp(-dt * 4));
			const dist = cinematic
				? (aspect > 1 ? Math.max(168, 283 / aspect) : 235 / aspect) * p.size
				: 248 * (docked && aspect > 1.25 ? 1.08 + (p.size - 1) * 0.2 : p.size) * span * zoom;
			const back = Math.cos(tilt) * dist;
			camera.position.set(p.x - Math.sin(yaw) * back, p.y + dist * Math.sin(tilt), p.z + Math.cos(yaw) * back);
			camera.lookAt(p.x, p.y, p.z);
			const fov = 54 + 6 * frame.spool;
			camera.fov = fov;
			const shake = frame.shake * 0.0025;
			camera.rotation.order = 'YXZ';
			const squeeze = focus ? clamp(distance(p, focus) / 550, 0.5, 1) : 1;
			const compact = renderer.domElement.clientHeight < 480;
			const rise = aspect < 0.8 ? -0.022 : compact ? 0.064 : 0.133;
			camera.rotateX((docked ? 0 : rise * squeeze) + shake * Math.sin(frame.time * 79));
			camera.rotateZ(-p.roll * 0.095 + shake * Math.cos(frame.time * 113));
			if (docked)
				camera.setViewOffset(
					1000 * aspect,
					1000,
					-(aspect > 1 ? (cinematic ? 174 : 205) * aspect : 0),
					aspect > 1 ? 0 : cinematic ? 225 : 240,
					1000 * aspect,
					1000,
				);
			else camera.clearViewOffset();
			camera.updateProjectionMatrix();
			camera.updateMatrixWorld();
			const route = trainHome(w) && w.story.choice === 1 ? 'Rim' : 'Cinder Crown';
			land.update(camera, frame.time, false, !cinematic && w.story.sector === route);
			fleet.update(frame, camera);
			renderer.render(scene, camera);
		},
		dispose() {
			land.dispose();
			fleet.dispose();
		},
	};
};
export type View = ReturnType<typeof view>;
