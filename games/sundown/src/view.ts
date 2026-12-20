import { PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from 'three';
import { enemy } from './combat';
import { createFleet } from './fleet';
import { createLandscape } from './landscape';
import { bearing, clamp, distance, wrap, type Point, type World } from './model';

export const view = function (renderer: WebGLRenderer, w: World) {
	const scene = new Scene();
	const camera = new PerspectiveCamera(54, 1, 1, 80000);
	const land = createLandscape(scene, w.sites, renderer);
	const fleet = createFleet(scene);
	const v = new Vector3();
	let offset = 0,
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
		draw(dt: number, docked: boolean) {
			const p = w.player,
				target = enemy(w);
			const debris = w.bursts.find(b => b.kind === 'kill' && b.age < 1.55);
			if (!target && w.pinned && !debris) center();
			const focus = w.pinned ? (debris ?? target) : undefined;
			const aspect = renderer.domElement.width / renderer.domElement.height;
			camera.aspect = aspect;
			const dir = docked ? p.yaw + 1.92 : focus ? bearing(p, focus) : p.yaw + offset;
			yaw += wrap(dir - yaw) * (1 - Math.exp(-dt * 6));
			const angle = focus ? Math.atan2(focus.y - p.y, Math.hypot(focus.z - p.z, focus.x - p.x)) : 0;
			tilt += (clamp(docked ? 0.46 : elevation - angle, -1.49, 1.49) - tilt) * (1 - Math.exp(-dt * 5));
			const span = Math.max(1, Math.sqrt(1.05 / aspect));
			zoom += ((docked ? 1.36 : 1) - zoom) * (1 - Math.exp(-dt * 4));
			const dist = 248 * p.size * span * zoom;
			const back = Math.cos(tilt) * dist;
			camera.position.set(p.x - Math.sin(yaw) * back, p.y + dist * Math.sin(tilt), p.z + Math.cos(yaw) * back);
			camera.lookAt(p.x, p.y, p.z);
			const fov = 54 + 6 * w.spool;
			camera.fov = fov;
			const shake = w.shake * 0.0025;
			camera.rotation.order = 'YXZ';
			const squeeze = focus ? clamp(distance(p, focus) / 550, 0.5, 1) : 1;
			const compact = renderer.domElement.clientHeight < 480;
			const rise = aspect < 0.8 ? -0.022 : compact ? 0.064 : 0.133;
			camera.rotateX((docked ? 0 : rise * squeeze) + shake * Math.sin(w.time * 79));
			camera.rotateZ(-p.roll * 0.095 + shake * Math.cos(w.time * 113));
			if (docked)
				camera.setViewOffset(
					1000 * aspect,
					1000,
					-(aspect > 1 ? 205 * aspect : 0),
					aspect > 1 ? 0 : 240,
					1000 * aspect,
					1000,
				);
			else camera.clearViewOffset();
			camera.updateProjectionMatrix();
			camera.updateMatrixWorld();
			land.update(camera, w.time);
			fleet.update(w, camera);
			renderer.render(scene, camera);
		},
		dispose() {
			land.dispose();
			fleet.dispose();
		},
	};
};
export type View = ReturnType<typeof view>;
