import * as T from 'three';
import type { Event } from './battle';
import { Plating, edge, steel } from './plating';
import { clamp, type Point } from './spatial';
import type { Vapor } from './vapor';

interface Cloud extends Point {
	age: number; life: number; size: number; seed: number;
	color: number; opacity: number; heat: number;
	vx: number; vy: number; vz: number;
}
interface Cinder extends Point {
	velocity: T.Vector3; age: number; life: number; size: number;
	shard: boolean; color: number; roll: number;
}
interface Burn { at: Point; width: number; age: number; angle: number }

const random = function () { return Math.random() - .5; };
const TAU = Math.PI * 2;

// A bent piece of skin with a bare fracture edge and a raised reinforcing rib.
const panel = function () {
	const metal = new Plating();
	metal.shell('z', steel, [
		[-.96, -.31, .29, .29, .09], [-.56, -.19, .08, .93, .12],
		[.08, 0, -.11, 1.21, .14], [.78, .11, -.04, .69, .09],
	]);
	metal.shell('z', edge, [[.77, .11, -.04, .69, .09], [.97, .28, .03, .34, .055]]);
	metal.plate(-.06, .018, .24, .106, .096, .86, -.075);
	const finish = new T.MeshPhongMaterial({ vertexColors: true, specular: 0xb4a592, shininess: 19 });
	return new T.InstancedMesh(metal.fit(new T.Group(), finish).geometry, finish, 90);
};

export const createExhaust = function (scene: T.Scene, vapor: Vapor) {
	const smoke: Cloud[] = [], sparks: Cinder[] = [], burns: Burn[] = [];
	const scrap = panel();
	scrap.count = 0;
	scrap.frustumCulled = false;
	const piece = new T.Object3D(), tint = new T.Color();
	scene.add(scrap);

	// Keep the light count stable so a blast never causes a shader recompile.
	// Multiple missiles in one salvo should light the same patch of armor once.
	const lights = Array.from({ length: 3 }, function () {
		const bulb = new T.PointLight(0xffffff, 0, 16, 1.6);
		scene.add(bulb);
		return bulb;
	});
	const light = function (at: Point, color: number, intensity: number, range: number) {
		let weakest: T.PointLight | undefined;
		for (const bulb of lights) {
			if (bulb.intensity && bulb.position.distanceToSquared(at) < 5) {
				weakest = bulb;
				break;
			}
			if (!weakest || weakest.intensity > bulb.intensity) weakest = bulb;
		}
		if (!weakest || intensity <= weakest.intensity) return;
		weakest.position.copy(at);
		weakest.color.setHex(color);
		weakest.distance = range;
		weakest.intensity = intensity;
	};
	const puff = function (at: Point, size: number, life: number, color: number, opacity: number,
		heat = 0, vx = 0, vy = 1, vz = 0) {
		if (smoke.length >= 760) return;
		smoke.push({ x: at.x, y: at.y, z: at.z, age: 0, life, size, color, opacity, heat,
			vx, vy, vz, seed: Math.random() * TAU });
	};
	const trail = function (...args: Parameters<typeof puff>) {
		// Leave room for the actual detonation even during overlapping salvos.
		if (smoke.length < 560) puff(...args);
	};
	const scatter = function (at: Point, size: number, count: number, wreck: boolean, electric: boolean) {
		for (let i = 0; i < count && sparks.length < 420; i++) {
			const angle = Math.random() * TAU;
			const speed = (7 + Math.random() * 16) * Math.sqrt(size);
			const shard = wreck && i % 5 === 0;
			const velocity = new T.Vector3(Math.cos(angle), random() * 1.3 + .38, Math.sin(angle)).multiplyScalar(speed * (shard ? .64 : 1));
			sparks.push({ x: at.x, y: at.y, z: at.z, velocity, age: 0,
				life: (shard ? .97 : .17) + Math.random() * (wreck ? .71 : .26),
				size: shard ? Math.sqrt(size) * (.044 + .117 * Math.random()) : .055 + .11 * Math.random(),
				color: electric ? 0x8acaff : i % 4 ? 0xff9c37 : 0xffe2a5, shard, roll: Math.random() * TAU });
		}
	};
	const scorch = function (at: Point, size: number) {
		if (at.y > size + 1.5) return;
		if (burns.length >= 38) burns.shift();
		burns.push({ at: { x: at.x, y: .034, z: at.z }, width: size * 3.5, age: 0, angle: Math.random() * TAU });
	};
	const impact = function (e: Event) {
		const p = e.contact ?? e.at, r = e.size;
		if (e.kind === 'boom') {
			const count = Math.min(22, 5 + Math.floor(r * 3));
			const wreck = r >= 3;
			for (let i = 0; i < count; i++) {
				const a = (i + random()) * TAU / count;
				const push = r * (.5 + Math.random() * 2.35);
				const hot = i % 3 !== 0;
				puff(p, r * (1.24 + Math.random() * 1.57), (.8 + Math.random() * 1.7) * (wreck ? 1.2 : .69),
					hot ? 0x3a342e : 0x211f1d, .89, hot ? 1.23 : .41,
					Math.sin(a) * push, 1.5 + Math.random() * 2 * r, Math.cos(a) * push);
			}
			if (p.y < r + 1) {
				for (let i = 0; i < 12; i++) {
					const a = i * TAU / 12;
					puff({ ...p, y: .18 }, r * 2, 1.5 + random(), 0x998774, .54, 0, Math.sin(a)*r*3, .64, Math.cos(a)*r*3);
				}
			}
			scatter(p, r, count * 2, wreck, false);
			scorch(p,r);
			light(p, 0xff9e4f, 31 * r * r, r * 5 + 8);
		} else if (e.kind === 'hit' || e.kind === 'spark') {
			const electric = e.kind === 'spark' && e.size > 1;
			const color = electric ? 0x99cfff : 0xffb763;
			scatter(p, r, Math.ceil(11 * r), false, electric);
			puff(p, 2.3 * r, .61, 0x696056, .73, electric ? 0 : .69, random()*3, 2.5, random()*3);
			light(p, color, 22 * r, 8);
			if (p.y < .12) scorch(p,.53*r);
		} else if (e.kind === 'step' || e.kind === 'jump') {
			const size = r * (e.kind === 'jump' ? 2.4 : 1);
			for (const s of [-1,1]) puff({ x:p.x,y:.18,z:p.z }, size * 2.2, .69, 0x9d8d79, .41, 0, s*size*1.5, .95, random()*2);
		} else if (e.kind === 'eject' || e.kind === 'heat') {
			for (let i = 0; i < 6; i++) puff(p, 2.1, .74, 0xaaa99e, .65, 0, random()*6, 4, random()*6);
		}
	};
	const render = function (dt: number) {
		for (const bulb of lights) bulb.intensity *= Math.exp(-dt * 16);
		for (let i = smoke.length - 1; i >= 0; i--) {
			const p = smoke[i];
			if (!p) continue;
			p.age += dt;
			const t = p.age / p.life;
			if (t >= 1) { smoke.splice(i,1); continue; }
			const drag = Math.exp(-2.8*p.age);
			p.x += dt * (p.vx * drag + t * 1.28);
			p.y = Math.max(.1, p.y + dt * (p.vy * (.47 + .53 * drag)));
			p.z += dt * p.vz * drag;
			const heat = p.heat * Math.max(0, 1 - t * 2.45);
			const w = p.size * (.38 + Math.sqrt(t) * 1.24);
			vapor.plume(p, w, p.color, p.opacity * (1-t*t), heat, p.seed + t*.88, t);
			if (heat > .38) vapor.glow(p, w*1.64, 0xff7b24, (heat-.38)*.79);
		}
		let count = 0;
		for (let i = sparks.length - 1; i >= 0; i--) {
			const p = sparks[i];
			if (!p) continue;
			p.age += dt;
			const left = 1 - p.age / p.life;
			if (left <= 0) { sparks.splice(i,1); continue; }
			const v = p.velocity;
			v.y -= dt * 32;
			p.x += dt*v.x; p.y += dt*v.y; p.z += dt*v.z;
			if (p.y < .04) {
				p.y = .04;
				v.y = Math.abs(v.y) * .34;
				v.x *= .66; v.z *= .66;
			}
			if (p.shard) {
				if (count === scrap.instanceMatrix.count) continue;
				const w = p.size * clamp(left*4,0,1);
				piece.position.copy(p);
				piece.rotation.set((7+p.roll)*p.age, p.roll + 3*p.age, p.age * 15);
				piece.scale.set(w*(.34+.13*p.roll), w, w);
				piece.updateMatrix();
				tint.setHex(p.roll < 2 ? 0xb27555 : p.roll < 4 ? 0xdbd6c1 : 0x91999c);
				scrap.setColorAt(count, tint);
				scrap.setMatrixAt(count++,piece.matrix);
			} else {
				const tail = { x:p.x-v.x*.041, y:p.y-v.y*.041, z:p.z-v.z*.041 };
				vapor.streak(tail,p,p.size,p.color,left*1.33);
				if (left > .62) vapor.glow(p,.61,p.color,left);
			}
		}
		for (let i = burns.length - 1; i >= 0; i--) {
			const burn = burns[i];
			if (!burn) continue;
			burn.age += dt;
			if (burn.age > 18) burns.splice(i,1);
			else vapor.scorch(burn.at,burn.width,0x1a1510,Math.min(.89,(18-burn.age)*.27),0,burn.angle);
		}
		scrap.count = count;
		if (count) {
			scrap.instanceMatrix.needsUpdate = true;
			if (scrap.instanceColor) scrap.instanceColor.needsUpdate = true;
		}
	};
	return { light, puff, trail, impact, render, clear() {
		smoke.length = sparks.length = burns.length = scrap.count = 0;
		for (const bulb of lights) bulb.intensity = 0;
	}, dispose() {
		scrap.geometry.dispose();
		scrap.material.dispose();
		scrap.removeFromParent();
		scrap.dispose();
		for (const bulb of lights) { bulb.removeFromParent(); bulb.dispose(); }
	} };
};
