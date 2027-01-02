import * as T from 'three';
import { buildLandscape, surfaceNoise } from './landscape';
import { createCockpit } from './cockpit';
import { finish } from './model-foundry';
import { createModels } from './models';
import { battlefieldEffects } from './effects';
import { wreckDebris } from './wreck-debris';
import { rigGait } from './model-rigs';
import { soldierGait } from './model-soldier';
import { specs, isRig } from './armory';
import { options } from './menu';
import { angle, clamp, obstruction, sightOrigin } from './sim-space';
import { screen, type Command } from './command';
import type { Position, Unit } from './types';

const magnifiedFov = function(degrees: number, factor: number) {
	return Math.atan(Math.tan(degrees * Math.PI / 360) / factor) * 360 / Math.PI;
};

export const createView = function(canvas: HTMLCanvasElement) {
	const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
	renderer.shadowMap.type = T.PCFShadowMap;
	const scene = new T.Scene();
	const map = new T.OrthographicCamera(-1, 1, 1, -1, 1, 3300);
	const camera = new T.PerspectiveCamera(68, 1, .13, 5200);
	scene.add(camera);
	const scope = new T.PerspectiveCamera(10, 1, camera.near, camera.far);
	let inset: { x: number; y: number; width: number; height: number; fullFov: number } | undefined;
	const noise = surfaceNoise();
	let terrain: ReturnType<typeof buildLandscape> | undefined;
	const { paint, charred, interior } = finish(noise);
	const models = createModels(scene, paint, charred);
	const cockpit = createCockpit(camera, interior, models.muzzle);
	const effects = battlefieldEffects(scene);
	const debris = wreckDebris(scene, paint.map);
	const vector = new T.Vector3();
	const up = new T.Vector3(0, 1, 0);
	const forward = new T.Vector3();
	const project = function(p: Position, scoped?: boolean | 'sight') {
		if (inset && scoped !== false) {
			vector.set(p.x, p.y, p.z).project(scope);
			if (vector.z >= -1 && vector.z <= 1 &&
				(scoped === 'sight' || Math.abs(vector.x) <= 1 && Math.abs(vector.y) <= 1)) {
				return {
					x: inset.x + (1 + vector.x) * inset.width / 2,
					y: inset.y + (1 - vector.y) * inset.height / 2,
					scoped: true,
				};
			}
			if (scoped) return;
		}
		vector.set(p.x, p.y, p.z).project(camera);
		if (vector.z > 1 || vector.z < -1) return;
		const point = screen((1 + vector.x) * innerWidth / 2, (1 - vector.y) * innerHeight / 2);
		if (inset && point.x >= inset.x && point.x <= inset.x + inset.width &&
			point.y >= inset.y && point.y <= inset.y + inset.height) return;
		return { ...point, scoped: false };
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
		const sights = u.kind === 'soldier' && !c.chase ? u.sights : 0;
		const pitch = u.pitch + (kick * .009 + Math.sin(t * 72) * shock * .012) * c.opticsScale;
		forward.set(Math.sin(u.yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(u.yaw) * Math.cos(pitch));
		const chase = 1 - T.MathUtils.smoothstep(c.boarding, 0, 1);
		const magnitude = chase ? Math.max(6, spec.height * 2.85, spec.radius * 6.3) : 0;
		if (chase) {
			vector.copy(forward).multiplyScalar(-magnitude).addScaledVector(up, magnitude * .32);
			const stop = obstruction(u.terrain, sight, vector.x, vector.y, vector.z);
			eye.addScaledVector(vector, clamp(stop - .08, 0, 1) * chase);
		}
		eye.y += -Math.cos(stride * 2) * effort * spec.height * .011 * (1 - sights) + Math.sin(t * 49) * shock * .08;
		camera.aspect = c.width / c.height;
		camera.fov = (66 - 9 * chase) + Math.max(0, 1 - camera.aspect) * 21;
		if (u.kind === 'soldier') {
			camera.fov -= (u.equipped ? 32 : 21) * sights * (1 - chase);
			if (c.combatZoom === 2) camera.fov = magnifiedFov(camera.fov, 1 + sights * (1 - chase));
		}
		const roll = (effort * Math.sin(stride) * .008 - u.turnRate * .014) * (1 - sights);
		camera.rotation.set(pitch - .145 * chase, -u.yaw, roll, 'YXZ');
		camera.updateProjectionMatrix();
		inset = undefined;
		if (c.optics && !c.inFlight && (u.kind !== 'soldier' || c.chase)) {
			const height = Math.min(c.height * .41, c.width * .56);
			const width = Math.min(height * 1.7, c.width * .68);
			// Match the former sight magnification in pixels despite the smaller viewport.
			const fullFov = magnifiedFov(25 + Math.max(0, 1 - camera.aspect) * 21, c.combatZoom === 2 ? 2 : 1);
			inset = { x: (c.width - width) / 2, y: (c.height - height) / 2, width, height, fullFov };
			scope.fov = magnifiedFov(fullFov, c.height / height);
			scope.aspect = width / height;
			scope.position.copy(sight);
			scope.rotation.set(pitch, -u.yaw, camera.rotation.z, 'YXZ');
			scope.updateProjectionMatrix();
		}
		return c.boarding >= .72 || eye.distanceTo(sight) < magnitude * .44 * chase;
	};
	let heading = 0;
	const fly = function(c: Command) {
		const t = c.descent;
		const { smoothstep, lerp } = T.MathUtils;
		const center = smoothstep(t, 0, .55);
		const distance = (map.position.y - camera.position.y) * Math.exp(-6 * t * t) * (1 - smoothstep(t, .78, 1));
		// Unwrap the heading so a unit turning past south cannot spin the camera.
		heading += angle(camera.rotation.y - heading);
		const yaw = heading * smoothstep(t, .14, .89);
		const pitch = camera.rotation.x, roll = camera.rotation.z;
		// Pull back along the chase camera's sight line as it tilts down.
		// At touchdown this offset vanishes, leaving the normal chase pose.
		camera.position.x = lerp(map.position.x, camera.position.x, center);
		camera.position.z = lerp(map.position.z, camera.position.z, center);
		const level = smoothstep(t, .38, 1);
		camera.rotation.set(lerp(-Math.PI / 2, pitch, level), yaw, roll * level, 'YXZ');
		camera.translateZ(distance);

		// Blend clip coordinates at the unit's depth so map zoom and the
		// tactical framing carry through the change of projection.
		const blend = smoothstep(t, 0, .54);
		if (blend < 1) {
			const projection = camera.projectionMatrix;
			projection.multiplyScalar(blend / distance);
			const scale = distance / map.position.y;
			map.projectionMatrix.elements.forEach(function(value, i) {
				const zoom = i === 0 || i === 5 ? scale : 1;
				projection.elements[i] = (projection.elements[i] ?? 0) + value * (1 - blend) / zoom;
			});
			camera.projectionMatrixInverse.copy(projection).invert();
		}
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
		if (terrain?.map !== b.terrain.map) {
			terrain?.dispose();
			terrain = buildLandscape(scene, noise, b.terrain);
			preparedDetail = undefined;
		}
		// Slow motion and high refresh rates can present the same fixed step more than once.
		const sameStep = previousBattle === b && lastTime === b.time && lastId === (c.cameraUnit?.id ?? null) && !b.effects.length;
		const state = [c.descent, c.boarding, c.center.x, c.center.z, c.scale, c.chase, c.combatZoom, c.optics, c.width, c.height, devicePixelRatio, options.detail];
		if (sameStep && state.every((value, i) => value === previousCamera[i])) return;
		const pilot = c.cameraUnit;
		const ratio = Math.min(devicePixelRatio, options.detail ? 1.55 : 1, (options.detail ? 1800 : 1080) / Math.max(c.width, c.height));
		const w = Math.round(c.width * ratio), h = Math.round(c.height * ratio);
		if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
		// Only the static installations cast shadows under the map's fixed sun.
		// The pilot shares the shadow texture, so refresh it when returning to command.
		renderer.shadowMap.autoUpdate = !!pilot || lastId !== null || previousBattle !== b || !renderer.shadowMap.enabled;
		// The light's shadow count tells Three to refresh existing material programs on a quality switch.
		terrain.sun.castShadow = renderer.shadowMap.enabled = Boolean(options.detail);
		let hideHull = false;
		if (c.descent < 1) {
			inset = undefined;
			map.right = c.width / (2 * c.scale);
			map.left = -map.right;
			map.top = c.height / (2 * c.scale);
			map.bottom = -map.top;
			map.position.set(c.center.x, 1300, c.center.z);
			map.rotation.x = -Math.PI / 2;
			map.updateProjectionMatrix();
		}
		if (pilot) {
			hideHull = pilotView(c, pilot);
			if (c.descent < 1) {
				fly(c);
				if (c.descent < .88) hideHull = false;
			}
		}
		const eye = pilot ? camera : map;
		// Panning or zooming the overhead camera never changes the distant unit models.
		if (pilot || !sameStep || lastId !== null) {
			const entry = hideHull && !c.chase ? T.MathUtils.smoothstep(c.boarding, .7, 1) : 0;
			terrain.update(eye.position, b.time);
			const detailFov = inset?.fullFov ?? camera.fov;
			const magnification = pilot ? Math.tan(Math.PI * 66 / 360) / Math.tan(detailFov * Math.PI / 360) : 1;
			const detailScale = magnification * (options.detail ? 1.67 : 1);
			// Switch the weapons with the hull under the boarding fade. Only
			// the instrument panel continues to move as the camera settles.
			const body = entry > 0 ? 'cockpit' : hideHull ? 'hidden' : 'exterior';
			models.update(b, eye.position, { pilot, body, detailScale });
			debris(b);
			cockpit(entry > 0 ? pilot : undefined, b.time, entry);
			effects(b, hideHull ? pilot : undefined, models.torso, models.muzzle, inset ? pilot : undefined);
		}
		renderer.render(scene, eye);
		if (pilot && inset) {
			const x = Math.round(inset.x * w / c.width), y = Math.round(inset.y * h / c.height);
			renderer.setViewport(x, y, w - 2 * x, h - 2 * y);
			renderer.setScissor(x, y, w - 2 * x, h - 2 * y);
			renderer.setScissorTest(true);
			renderer.shadowMap.autoUpdate = false;
			camera.visible = false; // The cockpit is mounted to the main camera.
			const visible = models.setVisible(pilot.id, false);
			renderer.render(scene, scope);
			models.setVisible(pilot.id, visible);
			camera.visible = true;
			renderer.setScissorTest(false);
			renderer.setViewport(0, 0, w, h);
		}
		previousCamera = state;
		previousBattle = b;
		lastId = pilot?.id ?? null;
		if (!pilot) heading = 0;
		else if (!c.inFlight) heading = camera.rotation.y;
		lastTime = b.time;
		// Compile the hidden ground-level materials after presenting the planning map.
		if (!pilot && preparedDetail !== options.detail) {
			preparedDetail = options.detail;
			requestAnimationFrame(function() {
				void renderer.compileAsync(scene, camera).catch(error => console.warn('Shader warmup failed', error));
			});
		}
	};
	return { draw, project, get inset() { return inset; } };
};
export type View = ReturnType<typeof createView>;
