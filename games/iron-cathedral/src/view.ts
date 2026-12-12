import * as T from 'three';
import { createRig } from './rig';
import { glowMap, buildChamber } from './chamber';
import { createEffects } from './effects';
import { armor, type Game } from './simulation';

export const createView = function (canvas: HTMLCanvasElement, game: Game) {
	const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
	const scene = new T.Scene();
	const map = glowMap();
	const dispose = function () {
		const materials = new Set<T.Material>();
		const geometries = new Set<T.BufferGeometry>();
		scene.traverse(function (object) {
			if (object instanceof T.InstancedMesh) object.dispose();
			if (object instanceof T.Mesh || object instanceof T.Points || object instanceof T.Sprite) {
				geometries.add(object.geometry);
				if (Array.isArray(object.material)) object.material.forEach(material => materials.add(material));
				else materials.add(object.material);
			}
		});
		materials.forEach(material => material.dispose());
		geometries.forEach(geometry => geometry.dispose());
		map.dispose();
		renderer.dispose();
	};
	try {
		const updateChamber = buildChamber(scene, map);
		const effects = createEffects(scene, map);
		const rigs = game.battle.rigs.map(function (_, index) {
			const model = createRig(index === 0);
			scene.add(model.root);
			return model;
		});
		const muzzle = new T.Vector3();
		const key = new T.PointLight(0xff942f, 40, 11);
		scene.add(key);
		const resize = function () {
			const { clientWidth: width, clientHeight: height } = canvas;
			if (!width || !height) return;
			renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65, Math.sqrt(2500000 / (width * height))));
			renderer.setSize(width, height, false);
			game.resize(width / height);
		};
		resize();
		const draw = function (titleTime: number) {
			const { battle, sight } = game;
			const title = game.world.getCurrentScreen() === 'ready';
			const time = title ? titleTime : battle.time;
			updateChamber(time, battle.time - battle.lastHit < 0.11);
			effects.showSwarm(game, time, title);
			rigs.forEach(function (model, index) {
				const rig = battle.rigs[index];
				if (!rig) return;
				const spread = index === 0 && battle.spread;
				model.root.position.copy(rig.base);
				model.root.rotation.y = index === 0 ? battle.angle : rig.angle;
				model.aim(rig.target, spread, time, rig.hull / armor, rig.fell);
				if (rig.hull === 0) {
					effects.wreck(rig.base, time, index);
					return;
				}
				effects.trace(model.left.getWorldPosition(muzzle), rig.target, time, index, -1, spread);
				effects.trace(model.right.getWorldPosition(muzzle), rig.target, time, index, 1, spread);
				if (!index) key.position.copy(muzzle).y += 1.3;
			});
			key.intensity = 38 + Math.sin(time * 62) * 15;
			effects.impacts(battle);
			effects.flush();
			renderer.render(scene, sight.camera);
		};
		return { draw, resize, dispose };
	} catch (error) {
		dispose();
		throw error;
	}
};
