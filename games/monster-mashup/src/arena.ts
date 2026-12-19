import * as T from 'three';
import { createMonster, type MonsterPose } from './monsters';
import { makeScenery } from './arena-scenery';
import { makeEffects, fighterEffects } from './arena-effects';

export interface Figure extends Omit<MonsterPose, 'time'> {
	id: number;
	skin: number;
	x: number;
	y: number;
	z: number;
	yaw: number;
}

export interface Bolt {
	x: number;
	y: number;
	z: number;
	color: string;
	size: number;
}

type Pair = readonly [Figure, Figure];

const view = function (canvas: HTMLCanvasElement, renderer: T.WebGLRenderer) {
	const camera = new T.PerspectiveCamera(42, 1, 0.18, 340);
	const target = new T.Vector3();
	const tangent = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
	let distance = 0;
	let tilt = 0;
	let previous = -1;
	let width = 0;
	let height = 0;
	const track = function (time: number, [a, b]: Pair, shake: number, reduceMotion: boolean) {
		const w = Math.max(1, canvas.clientWidth);
		const h = Math.max(1, canvas.clientHeight);
		if (width !== w || height !== h) {
			width = w;
			height = h;
			const dpr = Math.min(window.devicePixelRatio, 2, Math.sqrt(2200000 / (w * h)));
			renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false);
			camera.aspect = w / h;
			camera.updateProjectionMatrix();
			previous = -1;
		}
		const dt = previous === -1 ? 1 : Math.min(0.1, Math.max(0, time - previous));
		previous = time;
		const portrait = camera.aspect < 0.88;
		const dx = Math.abs(a.x - b.x);
		const dz = Math.abs(a.z - b.z);
		const frontHeight = (a.z > b.z ? a.y - b.y : b.y - a.y);
		// Rise to look down the depth axis when the nearer fighter would hide
		// the other. Never rotate the arena relative to the movement controls.
		const overlap = (1 - T.MathUtils.smoothstep(dx, 1.5, 6)) * T.MathUtils.smoothstep(dz, 0.7, 2.7);
		const climb = Math.atan2(frontHeight, dz);
		const rise = T.MathUtils.lerp(0.83, 0.23, T.MathUtils.smoothstep(dz, 4, 16));
		const desired = 0.19 + overlap * T.MathUtils.clamp(rise + climb, 0.15, 1.34);
		const turn = (reduceMotion ? 1.6 : 3.2) * dt;
		tilt = T.MathUtils.clamp(T.MathUtils.damp(tilt, desired, 8, dt), tilt - turn, tilt + turn);
		const sin = Math.sin(tilt);
		const cos = Math.cos(tilt);
		target.set((a.x + b.x) / 2, (a.y + b.y) / 2 + (portrait ? 1.45 : 2.46), (a.z + b.z) / 2);
		// Solve the perspective fit for both fighters, with independent
		// clearances for the HUD and for the bottom row of touch controls.
		const tailRoom = 2.25 * T.MathUtils.smoothstep(tilt, 0.9, 1.5);
		let fit = 11.35;
		for (const fighter of [a, b]) {
			const z = fighter.z - target.z;
			for (const y of [fighter.y - 0.2 - target.y, fighter.y + 4.8 - target.y]) {
				const depth = z * cos + y * sin;
				const projected = y * cos - z * sin;
				const space = projected > 0 ? 0.62 : portrait ? 0.39 : 0.68;
				fit = Math.max(fit, depth + 1.1 + Math.max(
					(dx * 0.5 + 2.5) / (tangent * camera.aspect * 0.91),
					(Math.abs(projected) + tailRoom) / (tangent * space),
				));
			}
		}
		distance = Math.max(fit, T.MathUtils.damp(distance, fit, 4.7, dt));
		target.x += shake * Math.sin(time * 102);
		target.y += shake * Math.sin(time * 133 + 0.86);
		camera.position.set(target.x, target.y + distance * sin, target.z + distance * cos);
		camera.lookAt(target);
		return distance;
	};
	return {camera, track};
};

const clearGraphics = function (scene: T.Scene) {
	const materials = new Set<T.Material>();
	const maps = new Set<T.Texture>();
	const shapes = new Set<T.BufferGeometry>();
	scene.traverse(function (obj) {
		if (obj instanceof T.InstancedMesh) obj.dispose();
		if (obj instanceof T.Mesh) shapes.add(obj.geometry);
		if (obj instanceof T.Mesh || obj instanceof T.Sprite) {
			for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) {
				materials.add(material);
				if ((material instanceof T.MeshBasicMaterial || material instanceof T.SpriteMaterial) && material.map) {
					maps.add(material.map);
				}
			}
		}
	});
	for (const shape of shapes) shape.dispose();
	for (const material of materials) material.dispose();
	for (const map of maps) map.dispose();
	scene.clear();
};

export const createArena = function (canvas: HTMLCanvasElement, stage: number, players: Pair) {
	const scene = new T.Scene();
	const renderer = new T.WebGLRenderer({canvas, antialias: true, alpha: false});
	const monsters: ReturnType<typeof createMonster>[] = [];
	const dispose = function () {
		for (const monster of monsters) monster.dispose();
		clearGraphics(scene);
		// The next match reuses this canvas and its WebGL pixel-store state.
		renderer.resetState();
		renderer.dispose();
	};
	try {
		const {camera, track} = view(canvas, renderer);
		const scenery = makeScenery(scene, stage);
		const fx = makeEffects(scene);
		const figures = players.map(function ({id, skin}, i) {
			const model = createMonster(id, skin);
			monsters.push(model);
			scene.add(model.root);
			const poseEffects = fighterEffects(scene, i, id);
			return function (fighter: Figure, time: number, reduceMotion: boolean) {
				model.root.position.set(fighter.x, fighter.y, fighter.z);
				model.root.rotation.y = fighter.yaw;
				model.pose({...fighter, time});
				poseEffects(fighter, time, reduceMotion);
			};
		});
		const draw = function (time: number, pair: Pair, shots: readonly Bolt[], reduceMotion: boolean) {
			pair.forEach(function (figure, i) { figures[i]?.(figure, time, reduceMotion); });
			const shake = fx.update(time, shots, reduceMotion);
			const distance = track(time, pair, shake, reduceMotion);
			scenery.update(reduceMotion ? 0 : time, distance);
			renderer.render(scene, camera);
		};
		return {draw, effect: fx.effect, dispose};
	} catch (error) {
		dispose();
		throw error;
	}
};
