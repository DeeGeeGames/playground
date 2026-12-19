import {
	AdditiveBlending, Color, Mesh, PerspectiveCamera, Scene, ShaderMaterial,
	SphereGeometry, Vector3, WebGLRenderer,
} from 'three';
import { createInk, disposeGeometry } from './cel';
import { bearing, clamp, dangerRadius, dangerZone, distance, type Battle, type Point, type Ship } from './combat';
import { createHull } from './fleet';
import { instruments } from './paint';
import { createPlanets } from './planets';
import type { Site } from './universe';
import { ordnance } from './weapons-fx';

const shield = function (enemy: boolean) {
	const intensity = { value: 0 };
	const shell = new Mesh(new SphereGeometry(1,48,24), new ShaderMaterial({
		uniforms: { intensity, tint: { value: new Color(enemy ? 0xff6042 : 0x2df6ff) } },
		transparent: true, blending: AdditiveBlending, depthWrite: false,
		vertexShader: `
			varying vec3 n, eye;
			void main() {
				vec4 pos = modelViewMatrix * vec4(position,1.);
				n = normalMatrix * normal;
				eye = -pos.xyz;
				gl_Position = projectionMatrix * pos;
			}`,
		fragmentShader: `
			uniform float intensity;
			uniform vec3 tint;
			varying vec3 n, eye;
			void main() {
				float rim = 1.-max(0.,dot(normalize(n),normalize(eye)));
				gl_FragColor = vec4(tint,intensity*(.075 + pow(rim,2.4)));
				#include <colorspace_fragment>
			}`,
	}));
	return {
		shell,
		update(s: Ship, brace: number) {
			intensity.value = brace ? .92 : s.flash * 2.1;
			shell.visible = !!s.hp && intensity.value > 0;
			shell.position.set(s.x, 0, s.y);
			shell.scale.set(171*s.size,68*s.size,84*s.size);
			shell.rotation.y = -s.angle;
		},
		dispose() { shell.material.dispose(); shell.geometry.dispose(); },
	};
};

const cameraRig = function () {
	const camera = new PerspectiveCamera(32,1,1,20000);
	const center = new Vector3();
	const forward = new Vector3(), right = new Vector3(), up = new Vector3(), offset = new Vector3();
	let yaw = 0, tilt = 0;
	let mark: Point | undefined;
	let weight = 0, lastTime = 0;
	const reset = function () { yaw = tilt = 0; };
	return {
		camera, reset,
		orbit(x: number, y: number, yard: boolean) {
			yaw += x;
			tilt = clamp(tilt + y, yard ? -.91 : -.32, yard ? .97 : .8);
		},
		frame(w: number, h: number, time: number, battle?: Battle, top = 0, bottom = h) {
			const portrait = w < h;
			const bearing = portrait ? -.41 : .04;
			const a = yaw + (battle ? bearing : .56 + Math.sin(time * .26)*.24);
			const elevation = tilt + (battle ? .65 : .44);
			forward.set(Math.sin(a)*Math.cos(elevation), Math.sin(elevation), Math.cos(a)*Math.cos(elevation));
			right.set(Math.cos(a), 0, -Math.sin(a));
			up.crossVectors(forward, right);
			const focal = h / (2 * Math.tan(camera.fov * Math.PI / 360));
			const across = 2*focal / (w*.94);
			const vertical = 2*focal / Math.max(1,(bottom-top)*.96);
			// Each point limits the distance to each side of the frustum.
			// Center between opposing limits to compensate for perspective.
			let east = -Infinity, west = -Infinity, north = -Infinity, south = -Infinity;
			const include = function (x: number, y: number, z: number) {
				offset.set(x,y,z).sub(center);
				const depth = offset.dot(forward);
				const u = offset.dot(right) * across, v = offset.dot(up) * vertical;
				east = Math.max(east,depth+u);
				west = Math.max(west,depth-u);
				north = Math.max(north,depth+v);
				south = Math.max(south,depth-v);
			};
			if (battle) {
				const p = battle.player, e = battle.enemy;
				center.set((p.x+e.x)/2, 0, (p.y+e.y)/2);
				for (const s of [p,e]) {
					for (let i=0; i<24; i++) {
						const angle = i*Math.PI/12;
						const x = 182*s.size*Math.cos(angle), z = 104*s.size*Math.sin(angle);
						include(s.x + x*Math.cos(s.angle) - z*Math.sin(s.angle), 0, s.y + z*Math.cos(s.angle) + x*Math.sin(s.angle));
					}
					include(s.x, 60*s.size, s.y);
					include(s.x, -30*s.size, s.y);
				}
				// Ease out to keep a distant lead marker above the helm, then
				// close back in after the last shell without snapping the view.
				if (time < lastTime) { weight = 0; mark = undefined; }
				const aim = dangerZone(battle);
				if (aim) mark = aim;
				const dt = Math.max(0, time - lastTime);
				lastTime = time;
				weight += ((aim ? 1 : 0) - weight) * (1 - Math.exp(-dt * 8));
				if (mark && weight > .001) {
					const radius = dangerRadius(battle) + 24;
					for (let i = 0; i < 16; i++) {
						const angle = i * Math.PI / 8;
						include(p.x + weight * (mark.x - p.x + radius * Math.cos(angle)), 0,
							p.y + weight * (mark.y - p.y + radius * Math.sin(angle)));
					}
				}
			} else {
				center.set(-5, 7, 0);
				for (const x of [-174,151]) for (const y of [-26,36]) for (const z of [-37,37]) include(x,y,z);
				for (const z of [-70,70]) include(-65,51,z);
				include(70,-21,70);
			}
			const dist = Math.max(east+west,north+south) / 2;
			center.addScaledVector(right,(east-west)/(2*across));
			center.addScaledVector(up,(north-south)/(2*vertical));
			const jolt = battle?.shake ?? 0;
			camera.position.copy(center).addScaledVector(forward, dist);
			camera.lookAt(center);
			camera.setViewOffset(w,h,-jolt*Math.sin(time*107),(h-top-bottom)/2-jolt*Math.cos(time*97),w,h);
			camera.updateMatrixWorld();
		},
	};
};

export const createSpace = function (renderer: WebGLRenderer) {
	const scene = new Scene(), ink = createInk(), effects = ordnance(ink);
	const planets = createPlanets();
	const battleCam = cameraRig(), yardCam = cameraRig();
	const defense = shield(false), enemyDefense = shield(true);
	scene.add(...effects.meshes, defense.shell, enemyDefense.shell);
	const fleet = new Map<number, ReturnType<typeof createHull>>();
	const select = function (index: number, enemy: boolean) {
		const key = enemy ? -index-1 : index;
		let model = fleet.get(key);
		if (!model) {
			model = createHull(index, enemy, ink);
			fleet.set(key, model);
			scene.add(model.root);
		}
		model.root.visible = true;
		return model;
	};
	const vessel = function (b: Battle, unit: Ship, target: Ship) {
		const hostile = unit === b.enemy;
		const model = select(unit.hull, hostile);
		const { root } = model;
		const recoil = [0,0,0,0];
		let rail = 0;
		for (const s of b.shots) {
			if (s.hostile !== hostile || s.age < 0) continue;
			const kick = Math.max(0,1-s.age/.42);
			if (s.type === 'rail') rail = kick;
			else recoil[s.type === 'scatter' || s.type === 'cannon' ? s.index : 1] = kick;
		}
		const fall = unit.hp ? 0 : b.ending;
		const roll = .025*Math.sin(b.time*1.36) + unit.turn*.22 + unit.side*unit.recoil*.08 + fall*.77;
		root.visible = fall < .76;
		root.scale.setScalar(unit.size);
		root.rotation.set(roll,-unit.angle,.015*Math.cos(b.time*1.7)-fall*.28,'YZX');
		root.position.set(unit.x, 2*Math.sin(b.time*1.25)-fall*32, unit.y);
		const aim = hostile ? dangerZone(b) ?? target : target;
		model.pose(bearing(unit,aim),recoil,unit.side,rail,b.time,distance(unit,aim)/unit.size);
		root.updateMatrixWorld();
		return model;
	};
	const canvas = renderer.domElement;
	canvas.className = 'viewport';
	const mount = function (host: HTMLElement) {
		if (canvas.parentElement !== host) host.prepend(canvas);
		const w = host.clientWidth, h = host.clientHeight;
		const ratio = Math.min(2, window.devicePixelRatio, Math.sqrt(3000000 / Math.max(1,w*h)));
		const width = Math.round(w*ratio), height = Math.round(h*ratio);
		if (canvas.width !== width || canvas.height !== height) renderer.setSize(width,height,false);
		return { w, h };
	};
	return {
		mount,
		hide() { canvas.remove(); },
		orbit(dx: number, dy: number, yard: boolean, reset: boolean) {
			const rig = yard ? yardCam : battleCam;
			if (reset) rig.reset();
			else rig.orbit(dx,dy,yard);
		},
		reset: battleCam.reset,
		chart(host: HTMLElement, diameter: number, time: number, world: readonly Site[], start: number) {
			const {w,h} = mount(host);
			planets.draw(renderer,w,h,diameter,time,world,start);
		},
		yard(host: HTMLElement, index: number, time: number) {
			const {w,h} = mount(host);
			if (!w || !h) return;
			for (const model of fleet.values()) model.root.visible = false;
			defense.shell.visible = enemyDefense.shell.visible = false;
			const model = select(index,false);
			const root = model.root;
			root.scale.setScalar(1);
			root.position.set(0,0,0);
			root.rotation.set(0,0,0);
			model.pose(0,[],0,0,time);
			root.updateMatrixWorld();
			effects.preview(model,time);
			yardCam.frame(w,h,time);
			renderer.render(scene,yardCam.camera);
		},
		fight(host: HTMLElement, c: CanvasRenderingContext2D, b: Battle, top: number, bottom: number) {
			const {w,h} = mount(host);
			if (!w || !h) return;
			for (const model of fleet.values()) model.root.visible = false;
			const p = vessel(b,b.player,b.enemy), e = vessel(b,b.enemy,b.player);
			defense.update(b.player,b.brace);
			enemyDefense.update(b.enemy,0);
			effects.draw(b,p,e);
			battleCam.frame(w,h,b.time,b,top,bottom);
			instruments(c,battleCam.camera,b,w,h);
			renderer.render(scene,battleCam.camera);
		},
		release() {
			for (const model of fleet.values()) disposeGeometry(model.root);
			ink.dispose(); effects.dispose(); planets.dispose(); defense.dispose(); enemyDefense.dispose();
		},
	};
};
