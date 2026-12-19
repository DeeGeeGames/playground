import {
	CircleGeometry, CylinderGeometry, DoubleSide, LineSegments, MathUtils, Mesh, MeshBasicMaterial,
	PerspectiveCamera, RingGeometry, Scene, ShaderMaterial, Vector3, WebGLRenderer,
} from 'three';
import { createArena } from './arena';
import { createFighter, type Pose } from './fighters';
import { power, type Duel } from './duel';
import { effects } from './effects';

// Expand the radius in the shader so the crest stays the same width as the
// damage band. The cylinder's vertical segments trace its cross-section.
const createTide = function (scene: Scene) {
	const radius = { value: 0 }, time = { value: 0 }, warning = { value: 0 };
	const mesh = new Mesh(new CylinderGeometry(1, 1, 1, 192, 10, true), new ShaderMaterial({
		uniforms: { radius, time, warning }, transparent: true, depthWrite: false, side: DoubleSide,
		vertexShader: `
			uniform float radius, time, warning;
			varying vec2 profile;
			void main() {
				float angle = uv.x * 6.2831853;
				float band = uv.y * 2. - 1.;
				float crest = .9 + .06 * sin(angle * 24. + time * 12.) + .04 * sin(angle * 57. - time * 9.);
				float r = max(.0, radius + band * mix(1.6, .51, warning));
				float y = .05 + mix(2.55, .39, warning) * crest * exp(-4. * band * band);
				profile = vec2(band, angle);
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * r, y, position.z * r, 1.);
			}
		`,
		fragmentShader: `
			uniform float time;
			varying vec2 profile;
			void main() {
				float x = abs(profile.x);
				float swirl = sin(profile.y * 33. + time * 8. - x * 17.);
				float foam = 1. - smoothstep(.1, .33 + .1 * swirl, x);
				float edge = 1. - smoothstep(.02, .09, abs(x - .82));
				vec3 tint = mix(vec3(1., .15, .015), vec3(1., .84, .21), max(foam, edge));
				tint += (1. - smoothstep(.015, .15, x)) * .67;
				gl_FragColor = vec4(tint, (.23 + .72 * max(foam, edge)) * (1. - smoothstep(.91, 1., x)));
			}
		`,
	}));
	mesh.frustumCulled = false;
	scene.add(mesh);
	return { mesh, radius, time, warning };
};

const makeWorld = function (stage: number) {
	const scene = new Scene();
	const environment = createArena(scene, stage);
	const asha = createFighter(-1), foe = createFighter(stage);
	foe.root.scale.setScalar(1.14);
	scene.add(asha.root, foe.root);
	const shadows = [asha, foe].map(function () {
		const mesh = new Mesh(new CircleGeometry(0.95, 32).rotateX(-Math.PI / 2),
			new MeshBasicMaterial({ color: 0x03112a, transparent: true, opacity: 0.37, depthWrite: false }));
		scene.add(mesh);
		return mesh;
	});
	const water = function (color: number) {
		const mesh = new Mesh(new RingGeometry(0.93, 1, 96).rotateX(-Math.PI / 2),
			new MeshBasicMaterial({ color, side: DoubleSide, transparent: true, depthWrite: false }));
		scene.add(mesh);
		return mesh;
	};
	const waves: ReturnType<typeof createTide>[] = [];
	const wakes = [water(0xe0ffff), water(0xffdfbb)];
	const dispose = function () {
		scene.traverse(function (obj) {
			if (!(obj instanceof Mesh || obj instanceof LineSegments)) return;
			obj.geometry.dispose();
			if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
			else obj.material.dispose();
		});
		scene.clear();
	};
	return { scene, stage, environment, asha, foe, shadows, wakes, waves, dispose };
};
export type Shot = 'title' | 'battle' | 'rival' | 'victory' | 'defeat' | 'fall';
const up = new Vector3(0, 1, 0);
const { sin, cos } = Math;
export const createScene = function (canvas: HTMLCanvasElement, layer: HTMLCanvasElement) {
	const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
	const camera = new PerspectiveCamera(54, 1, 0.08, 950);
	const paint = effects(layer, camera);
	let world: ReturnType<typeof makeWorld> | undefined;
	let heading = 0, shift = 0, zoom = 0;
	let last: Duel | null = null;
	const resize = function (high: boolean) {
		const scale = Math.min(devicePixelRatio, high ? 1.6 : 1, (high ? 1920 : 1152) / Math.max(innerWidth, innerHeight));
		camera.aspect = innerWidth / innerHeight;
		renderer.setSize(innerWidth * scale, innerHeight * scale, false);
		layer.width = canvas.width;
		layer.height = canvas.height;
	};
	const draw = function (d: Duel, t: number, dt: number, shot: Shot, fall: number) {
		if (shot === 'title') {
			paint(d, up, up, up, up, t, false);
			return;
		}
		if (world?.stage !== d.stage) {
			world?.dispose();
			world = makeWorld(d.stage);
		}
		const { scene, asha, foe, environment, waves, shadows, wakes } = world;
		const a = asha.root.position, b = foe.root.position;
		const f = d.hero;
		const fighting = shot === 'battle';
		const clash = d.phase === 'clash' || d.phase === 'impact';
		const look = new Vector3();
		const aspect = camera.aspect;
		camera.fov = 47;
		asha.root.visible = fighting || shot === 'victory' || (shot === 'fall' && !d.life);
		foe.root.visible = fighting || !asha.root.visible;
		const distance = f.position.distanceTo(d.foe);
		let heroPose: Pose = d.hit ? 'hurt' : d.firing ? 'beam' : f.boosting || f.quick ? 'dash' :
			d.cooldown > (d.combo === 3 ? 0.39 : 0.09) ? 'strike' : d.charging || f.windup ? 'charge' :
				f.rising ? 'rise' : f.velocity.length() > 13 || !f.grounded ? 'fly' : f.velocity.length() > 2 ? 'run' : 'idle';
		let enemyPose: Pose = d.flash || d.phase === 'broken' ? 'hurt' : d.phase === 'ray' ? 'beam' :
			d.phase === 'tell' ? 'charge' : d.phase === 'rush' ? 'dash' : d.foe.y > 0 ? 'rise' : 'idle';
		if (shot === 'fall') {
			const progress = 1 - fall;
			const lift = 2.5 * Math.max(0, 1 - progress * 2.8) ** 2;
			a.set(0, lift, 0);
			b.copy(a);
			camera.position.set(2.5 - progress * 1.7, 1.55 - progress, 5.6 - progress * 1.35);
			look.set(0, 1.45 + lift * 0.45 - progress * 0.55, 0);
			asha.root.rotation.set(0, -2.38, 0);
			foe.root.rotation.set(0, 2.62, 0);
			heroPose = enemyPose = progress < 0.26 ? 'hurt' : 'down';
		} else if (!fighting) {
			const portrait = aspect <= 1.2;
			const offset = portrait ? 0 : 0.89 * aspect;
			a.set(offset, 0.04, 0);
			b.copy(a);
			camera.position.set(Math.sin(t * 0.32) * 0.34, 1.46, portrait ? 6.5 : 4.72);
			look.set(0, portrait ? 0.89 : 1.62, 0);
			asha.root.rotation.set(0, 2.44, 0);
			foe.root.rotation.set(0, 2.56, 0);
			heroPose = 'win';
			enemyPose = shot === 'defeat' ? 'win' : 'idle';
		} else if (clash) {
			// A cut along the line of battle isolates the two silhouettes. The
			// collision front, charge and impact remain simulation-driven.
			a.set(-4.6, 0.12, 0);
			b.set(4.6, 0.03, 0);
			asha.root.rotation.set(0, -Math.PI / 2, 0);
			foe.root.rotation.set(0, Math.PI / 2, 0);
			heroPose = d.phase === 'impact' && !d.impactWon ? 'hurt' : 'beam';
			enemyPose = d.phase === 'impact' && d.impactWon ? 'hurt' : 'beam';
			camera.position.set(0.3 * sin(t * 1.5), 1.45, Math.max(6.6, 14.9 / aspect) + 0.52 * cos(t * 2));
			look.set(0, 1.5, 0);
		} else {
			a.copy(f.position);
			b.copy(d.foe);
			const yaw = Math.atan2(b.x - a.x, a.z - b.z);
			if (d !== last) {
				heading = yaw;
				zoom = 0;
			}
			const delta = yaw - heading;
			const gap = Math.atan2(Math.sin(delta), Math.cos(delta));
			heading += gap * (1 - Math.exp(-dt * 16));
			const speed = f.velocity.length();
			zoom = MathUtils.damp(zoom, f.boosting ? 1 : Math.min(0.68, speed / 88), 6, dt);
			camera.fov = 51 + 14 * zoom - (f.windup ? 6 : 0);
			const forward = new Vector3(Math.sin(heading), 0, -Math.cos(heading));
			const right = new Vector3(-forward.z, 0, forward.x);
			const pitch = Math.asin(MathUtils.clamp((b.y - a.y) / Math.max(0.001, distance), -1, 1));
			const slope = MathUtils.clamp(pitch * 0.85, -1.1, 0.29);
			const follow = 5.55 + zoom * 0.86;
			const side = Math.min(2.86, 1.54 * aspect);
			const angle = Math.max(0, pitch - 0.29);
			camera.position.copy(a).addScaledVector(forward, -follow * Math.cos(slope) - angle * 2)
				.addScaledVector(right, side);
			camera.position.y += 2.64 - Math.sin(slope) * follow;
			look.copy(a).lerp(b, Math.min(0.54, 5 / distance)).addScaledVector(right, 0.18);
			look.y += 1.59 + Math.max(0, angle) * 1.7;
			asha.root.rotation.set(f.boosting || d.firing ? pitch * 0.62 : 0, -yaw, 0, 'YXZ');
			foe.root.rotation.set(-pitch * 0.4, Math.PI - yaw, 0, 'YXZ');
			shift = MathUtils.damp(shift, f.velocity.dot(right) / 28, 10, dt);
			// Aim the world-space camera at the middle of the visible angular
			// interval on steep approaches, avoiding loss of either target.
			const low = a.clone().addScaledVector(up, 1.2).sub(camera.position).normalize();
			const high = b.clone().addScaledVector(up, 1.4).sub(camera.position).normalize();
			if (pitch > 0.38 || aspect < 1) {
				const mid = low.clone().add(high).normalize();
				const arc = MathUtils.radToDeg(low.angleTo(high));
				const target = camera.position.clone().addScaledVector(mid, camera.position.distanceTo(look));
				look.lerp(target, aspect < 1 ? 1 : MathUtils.smoothstep(pitch, 0.38, 0.78));
				camera.fov = Math.max(camera.fov, Math.min(99, arc + 34));
			}
		}
		last = d;
		if (fighting) {
			const shake = d.shake + (clash ? d.excess * 0.13 : 0);
			camera.position.x += sin(t * 123) * shake * 0.22;
			camera.position.y += cos(t * 167) * shake * 0.17;
		}
		asha.animate(heroPose, t, fighting ? d.firing ? power(d) : d.charging ? 0.8 : zoom : 0.4, fighting && !clash ? shift : 0);
		foe.animate(enemyPose, t, fighting ? clash ? d.rival : d.phase === 'tell' ? 1.6 : 0.25 : 0.5, 0);
		shadows.forEach(function (shadow, i) {
			const actor = i ? foe : asha;
			const pos = actor.root.position;
			shadow.position.set(pos.x, 0.035, pos.z);
			shadow.visible = actor.root.visible;
			shadow.material.opacity = 0.45 / (1 + pos.y * 0.33);
			const ripple = wakes[i];
			if (!ripple) return;
			ripple.visible = shadow.visible && pos.y < 1;
			ripple.position.copy(shadow.position);
			const progress = (t * (fighting ? 1.45 : 0.66)) % 1;
			ripple.scale.setScalar(shot === 'fall' ? 0.7 + Math.max(0, 0.7 - fall) * 6 : 0.54 + 1.9 * progress);
			ripple.material.opacity = (1 - progress) * 0.6;
		});
		// Consecutive tides can overlap after a jump. Keep a mesh for each one.
		let active = 0;
		const tide = function (origin: Vector3, radius: number, warning = false) {
			const wave = waves[active] ??= createTide(scene);
			active++;
			wave.mesh.visible = true;
			wave.mesh.position.set(origin.x, 0, origin.z);
			wave.radius.value = radius;
			wave.time.value = t;
			wave.warning.value = Number(warning);
		};
		if (fighting && !clash) {
			for (const shot of d.shots) if (shot.wave) tide(shot.origin, shot.age * 35);
			if (d.phase === 'tell' && d.attack === 'tide') tide(b, 1.1 + 3.6 * (1 - d.clock / d.duration), true);
		}
		waves.forEach((wave, i) => { if (i >= active) wave.mesh.visible = false; });
		camera.lookAt(look);
		camera.updateProjectionMatrix();
		environment(t);
		renderer.render(scene, camera);
		paint(d, a, b, asha.palm.getWorldPosition(new Vector3()), foe.palm.getWorldPosition(new Vector3()), t, fighting);
	};
	return { draw, resize, dispose() { world?.dispose(); renderer.dispose(); } };
};
