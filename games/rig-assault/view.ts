import * as T from 'three';
import { buildLandscape } from './landscape';
import { createCockpit } from './cockpit';
import { finish } from './model-foundry';
import { createModels } from './models';
import { battlefieldEffects } from './effects';
import { rigGait } from './model-rigs';
import { soldierGait } from './model-soldier';
import { specs, isRig } from './armory';
import { options } from './menu';
import { clamp, obstruction, sightOrigin } from './sim-space';
import { screen, type Command } from './command';
import type { Position, Unit } from './types';

export const createView = function(canvas: HTMLCanvasElement) {
	const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
	renderer.shadowMap.type = T.PCFShadowMap;
	const scene = new T.Scene();
	const map = new T.OrthographicCamera(-1, 1, 1, -1, 1, 3300);
	const camera = new T.PerspectiveCamera(68, 1, .13, 3400);
	scene.add(camera);
	const terrain = buildLandscape(scene);
	const { paint, charred, interior } = finish(terrain.noise);
	const cockpit = createCockpit(camera, interior);
	const models = createModels(scene, paint, charred);
	const effects = battlefieldEffects(scene);
	const vector = new T.Vector3();
	const up = new T.Vector3(0, 1, 0);
	const forward = new T.Vector3();
	const project = function(p: Position) {
		vector.set(p.x, p.y, p.z).project(camera);
		if (vector.z > 1 || vector.z < -1) return;
		return screen((1 + vector.x) * innerWidth / 2, (1 - vector.y) * innerHeight / 2);
	};
	let stride = 0, lastTime = 0, lastId: number | null = null;
	const pilotView = function(c: Command, u: Unit) {
		const t = c.battle.time, spec = specs[u.kind];
		const sight = sightOrigin(u);
		const eye = camera.position;
		eye.set(sight.x, sight.y, sight.z);
		if (lastId !== u.id) stride = 0;
		const delta = clamp(t - lastTime, 0, .15);
		const { effort, cadence } = isRig(u.kind) ? rigGait(u)
			: u.kind === 'soldier' ? soldierGait(u) : { effort: 0, cadence: 0 };
		if (effort > .003 && lastId === u.id) stride += delta * cadence * Math.PI;
		const kick = Math.max(u.recoil[0], u.recoil[1] * .65) ** 2;
		const shock = Math.max(0, 1 - (t - u.lastHit) * 2.5);
		const pitch = u.pitch + (kick * .009 + Math.sin(t * 72) * shock * .012) * (c.optics ? .4 : 1);
		forward.set(Math.sin(u.yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(u.yaw) * Math.cos(pitch));
		const chase = c.chase && !c.optics;
		const magnitude = chase ? Math.max(6, spec.height * 2.85, spec.radius * 6.3) : 0;
		if (chase) {
			vector.copy(forward).multiplyScalar(-magnitude).addScaledVector(up, magnitude * .32);
			const stop = obstruction(sight, vector.x, vector.y, vector.z);
			eye.addScaledVector(vector, clamp(stop - .08, 0, 1));
		}
		eye.y += -Math.cos(stride * 2) * effort * spec.height * .011 + Math.sin(t * 49) * shock * .08;
		camera.aspect = c.width / c.height;
		camera.fov = (c.optics ? 25 : chase ? 57 : 66) + Math.max(0, 1 - camera.aspect) * 21;
		camera.rotation.set(pitch - (chase ? .145 : 0), -u.yaw, effort * Math.sin(stride) * .008 - u.turnRate * .014, 'YXZ');
		camera.updateProjectionMatrix();
		const hide = !chase || eye.distanceTo(sight) < magnitude * .44;
		return hide ? u.id : null;
	};
	let previousCamera: (number | boolean)[] = [];
	let previousBattle: Command['battle'] | undefined;
	let preparedDetail: number | undefined;
	canvas.addEventListener('webglcontextrestored', function() {
		previousBattle = undefined;
		preparedDetail = undefined;
	});
	const draw = function(c: Command) {
		const b = c.battle;
		// Slow motion and high refresh rates can present the same fixed step more than once.
		const sameStep = previousBattle === b && lastTime === b.time && lastId === b.pilot && !b.effects.length;
		const state = [c.center.x, c.center.z, c.scale, c.chase, c.optics, c.width, c.height, devicePixelRatio, options.detail];
		if (sameStep && state.every((value, i) => value === previousCamera[i])) return;
		const pilot = c.pilot;
		const ratio = Math.min(devicePixelRatio, options.detail ? 1.55 : 1, (options.detail ? 1800 : 1080) / Math.max(c.width, c.height));
		const w = Math.round(c.width * ratio), h = Math.round(c.height * ratio);
		if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
		// Only the static installations cast shadows under the map's fixed sun.
		// The pilot shares the shadow texture, so refresh it when returning to command.
		renderer.shadowMap.autoUpdate = !!pilot || lastId !== null || previousBattle !== b || !renderer.shadowMap.enabled;
		// The light's shadow count tells Three to refresh existing material programs on a quality switch.
		terrain.sun.castShadow = renderer.shadowMap.enabled = Boolean(options.detail);
		let hidden: number | null = null;
		if (pilot) hidden = pilotView(c, pilot);
		else {
			map.right = c.width / (2 * c.scale);
			map.left = -map.right;
			map.top = c.height * .48 / c.scale;
			map.bottom = -c.height * .52 / c.scale;
			map.position.set(c.center.x, 1300, c.center.z);
			map.rotation.x = -Math.PI / 2;
			map.updateProjectionMatrix();
		}
		const eye = pilot ? camera : map;
		// Panning or zooming the overhead camera never changes the distant unit models.
		if (pilot || !sameStep) {
			const muzzles = cockpit(pilot && !c.chase && !c.optics ? pilot : undefined, b.time);
			terrain.update(eye.position, b.time);
			const magnification = pilot ? Math.tan(Math.PI * 66 / 360) / Math.tan(camera.fov * Math.PI / 360) : 1;
			models.update(b.units, eye.position, b.time, hidden, magnification * (options.detail ? 1.67 : 1));
			effects(b, hidden, (id, slot) => id === hidden ? muzzles?.[slot] : models.muzzle(id, slot));
		}
		renderer.render(scene, eye);
		previousCamera = state;
		previousBattle = b;
		lastId = b.pilot;
		lastTime = b.time;
		// Compile the hidden ground-level materials after presenting the planning map.
		if (!pilot && preparedDetail !== options.detail) {
			preparedDetail = options.detail;
			requestAnimationFrame(function() {
				void renderer.compileAsync(scene, camera).catch(error => console.warn('Shader warmup failed', error));
			});
		}
	};
	return { draw, project };
};
export type View = ReturnType<typeof createView>;
