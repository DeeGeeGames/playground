import * as T from 'three';
import { createMech } from './mech';
import { createTerrain } from './terrain';
import { createMachines } from './machines';
import { createEffects } from './effects';
import { distance, facing, height, offset, type Run } from './combat';
import { obstacles, type Frame, type Weapon } from './types';

export const models: Record<Frame, Weapon[]> = {
	pup: ['vulcan'], lancer: ['vulcan', 'rocket', 'salvo', 'rail'],
	bastion: ['vulcan', 'scatter', 'salvo', 'rocket', 'nova', 'rail'], kite: ['vulcan', 'arc'],
};
export interface Camera {yaw: number, pitch: number}
export const createView = function (canvas: HTMLCanvasElement) {
	const renderer = new T.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'});
	const camera = new T.PerspectiveCamera(56, 1, .1, 500);
	const scene = new T.Scene();
	const terrain = createTerrain(scene);
	const mech = createMech();
	const bots = createMachines(scene);
	const fx = createEffects(scene, camera);
	const root = mech.root;
	scene.add(root);
	let age = 0, last: Run | undefined, lift = 0;
	const resize = function () {
		const {clientWidth: w, clientHeight: h} = canvas;
		camera.aspect = w / Math.max(1, h);
		renderer.setPixelRatio(Math.min(1.6, devicePixelRatio, 1920 / Math.max(1, w)));
		renderer.setSize(w, h, false);
	};
	resize();
	const observer = new ResizeObserver(resize);
	observer.observe(canvas);
	const render = function (s: Run, dt: number, cam: Camera, preview: Frame | null, outro: number) {
		const {player, rig, velocity, aim} = s;
		if (s !== last) {
			last = s;
			fx.reset();
			lift = 0;
			root.rotation.y = 0;
		}
		const narrow = camera.aspect <= 1;
		age += dt;
		terrain.update(dt, age);
		root.visible = s.result !== 'lost' || outro < .18;
		if (preview) {
			mech.configure(preview, preview === 'pup' ? 0 : 3, models[preview]);
			const heavy = preview === 'bastion';
			const range = (heavy ? 8 : preview === 'pup' ? 5.6 : 7.1) * (narrow ? Math.max(1.89, 1.4 / camera.aspect) : Math.max(1, 1.48 / camera.aspect));
			root.position.set(narrow ? .1 * range * camera.aspect : .149 * range * camera.aspect, .03, 0);
			root.rotation.y = Math.PI - .65 + .09 * Math.sin(age * .47);
			mech.update(dt, 0, false, .26, -.095, 0);
			camera.fov = 47;
			camera.position.set(0, 1.14, range);
			camera.lookAt(0, narrow ? 1.75 - range * .099 : (preview === 'pup' ? 1.48 : 2.07), 0);
		} else {
			mech.configure(rig.frame, rig.stage, rig.guns.map(g => g.id));
			root.position.set(player.x, .03, player.z);
			const speed = s.speed;
			const target = aim ? -facing(player, aim) : -cam.yaw;
			const direction = speed > .3 ? Math.atan2(-velocity.x, -velocity.z) : target;
			const turn = direction - root.rotation.y;
			root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 15));
			const pitch = aim ? Math.atan2(height(aim) - (rig.stage ? 2.4 : 1.7), distance(player, aim)) : 0;
			mech.update(dt, speed, s.boost > 0, target - root.rotation.y, pitch, Math.max(0, s.hurt * 2));
			const range = (rig.stage === 0 ? 9 : rig.frame === 'bastion' ? 13 : 11) * (narrow ? 1.27 : 1);
			const eye = offset(player, cam.yaw, -range);
			const nearRock = obstacles.some(r => distance(eye, r) < r.r + 4 || distance(offset(player, cam.yaw, -range * .5), r) < r.r + 2);
			lift = T.MathUtils.damp(lift, nearRock ? 4.9 : 0, 7, dt);
			const shake = Math.max(0, s.hurt) * .52;
			const rise = range * Math.tan(cam.pitch + .16) + lift;
			camera.position.set(eye.x + shake * Math.sin(age * 90), rise + 1.6 + shake * Math.cos(age * 82), eye.z);
			const lead = offset(player, cam.yaw, range * .28);
			camera.lookAt(lead.x, 2.15, lead.z);
			camera.fov = T.MathUtils.damp(camera.fov, (narrow ? 71 : 61) + (s.boost > 0 ? 9 : 0), 10, dt);
		}
		camera.updateProjectionMatrix();
		bots.update(s);
		fx.update(s, dt, mech, !!preview);
		renderer.render(scene, camera);
	};
	const dispose = function () {
		observer.disconnect();
		terrain.dispose();
		mech.dispose();
		bots.dispose();
		fx.dispose();
		renderer.dispose();
	};
	return {render, camera, dispose};
};
