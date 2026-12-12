import * as T from 'three';
import { buildValley } from './valley';
import { buildShip } from './ship';
import { createEffects } from './effects';
import type { Game } from './simulation';

export const createView = function (canvas: HTMLCanvasElement, game: Game) {
	const renderer = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
	const scene = new T.Scene();
	const maps: T.Texture[] = [];
	const dispose = function () {
		const geometries = new Set<T.BufferGeometry>();
		const materials = new Set<T.Material>();
		scene.traverse(function (object) {
			if (object instanceof T.InstancedMesh) object.dispose();
			if (object instanceof T.Mesh) {
				geometries.add(object.geometry);
				if (Array.isArray(object.material)) object.material.forEach(m => materials.add(m));
				else materials.add(object.material);
			}
		});
		geometries.forEach(geometry => geometry.dispose());
		materials.forEach(material => material.dispose());
		maps.forEach(map => map.dispose());
		renderer.dispose();
	};
	try {
		const valley = buildValley(scene);
		maps.push(valley.map);
		const ship = buildShip();
		scene.add(ship.root);
		const effects = createEffects(scene, game, ship);
		maps.push(effects.map);
		const resize = function () {
			const { clientWidth: width, clientHeight: height } = canvas;
			if (!width || !height) return;
			renderer.setPixelRatio(Math.min(Math.max(1.25, devicePixelRatio), 1.65, Math.sqrt(2400000 / (width * height))));
			renderer.setSize(width, height, false);
			game.resize(width / height);
		};
		resize();
		const draw = function (now: number) {
			const title = game.world.getCurrentScreen() === 'ready';
			const t = title ? now : game.battle.time;
			valley.update(t, title);
			ship.aim(game.battle, t, title);
			effects.draw(t, title);
			renderer.render(scene, game.sight.camera);
		};
		return { resize, draw, dispose };
	} catch (error) {
		dispose();
		throw error;
	}
};
