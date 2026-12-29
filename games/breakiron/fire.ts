import * as T from 'three';
import { weapons, type Gun } from './arsenal';
import type { Battle, Event, Shot, Unit } from './battle';
import { createExhaust } from './exhaust';
import type { buildRig } from './models';
import { bodyLength, createOrdnance } from './ordnance';
import { between, obstruction, type Point } from './spatial';
import { createVapor } from './vapor';

type Rig = ReturnType<typeof buildRig>;
interface Pulse {
	shot: Shot;
	end?: Point;
	age: number;
	duration: number;
}
interface Flight { offset: T.Vector3; last: T.Vector3; direction: T.Vector3; carry: number }
const along = function (p: Point, v: Point, d: number) {
	return { x: p.x + v.x*d, y: p.y + v.y*d, z: p.z + v.z*d };
};
const correction = function (distance: number) { return Math.max(0, 1 - distance / 12) ** 2; };
const tracerTail = function (s: Shot, trail: Flight, distance: number, length: number) {
	const back = Math.max(0, distance - length);
	const at = between(s.origin, s, back / (distance || 1));
	return along(at, trail.offset, correction(back));
};
const rocket = function (gun: Gun) {
	return gun === 'sworn' || gun === 'hunter' || gun === 'breach' || gun === 'wire';
};
const burner = function (gun: Gun) { return gun === 'torch' || gun === 'flux'; };

const lightColor = function (gun: Gun, hostile: boolean) {
	if (hostile) return 0xff653a;
	switch (gun) {
		case 'beam': return 0xff6034;
		case 'ion': case 'pulse': return 0x70bdff;
		case 'plasma': case 'gravity': return 0xb4bdff;
		case 'rail': return 0xffefcf;
		default: return 0xffac57;
	}
};

export const createFire = function (scene: T.Scene, rigs: ReadonlyMap<Unit, Rig>) {
	const vapor = createVapor(scene);
	const exhaust = createExhaust(scene, vapor);
	const shells = createOrdnance(scene);
	const pulses: Pulse[] = [];
	const tracks = new WeakMap<Shot, Flight>();
	const forward = new T.Vector3(), pos = new T.Vector3();
	let clock = 0;
	const muzzle = function (s: Shot, battle: Battle) {
		const tip = rigs.get(s.source)?.muzzle(s.gun, s.tube);
		// Keep the flash on the near face of any cover pressed against the bore.
		if (!tip || obstruction(s.source.center, tip, battle.blocks).block) return new T.Vector3().copy(s.origin);
		// An offset emitter can clip a corner even when the aiming ray clears it.
		if (s.gun === 'beam' && obstruction(tip, s, battle.blocks).t < .9999) return new T.Vector3().copy(s.origin);
		return tip;
	};
	const fire = function (s: Shot, b: Battle, end?: Point) {
		if (s.gun === 'bomb') return;
		const tip = muzzle(s,b);
		const heat = burner(s.gun);
		const large = s.gun === 'rail' || s.gun === 'ion' || s.gun === 'breach' || s.gun === 'mortar';
		const scale = s.source.size;
		const power = (large ? 83 : s.gun === 'rotary' ? 15 : 42) * scale * scale;
		exhaust.light(tip,lightColor(s.gun,s.hostile),power,12*scale);
		pulses.push({ shot: s, ...(end && { end }), age: 0, duration: end ? .12 : large ? .115 : .079 });
		if (heat || weapons[s.gun].family === 'Energy') return;
		const spread = rocket(s.gun) ? 2.4 : large ? 2.5 : 1.3;
		const dir = forward.copy(s.velocity).normalize();
		const count = Math.ceil(3 / weapons[s.gun].salvo);
		for (let i = 0; i < count; i++) {
			const speed = 3 + Math.random() * 8;
			exhaust.puff(tip,spread*scale,.42+Math.random()*.39,0x857e74,.52,0,dir.x*speed,dir.y*speed+2,dir.z*speed);
		}
	};

	const flash = function (pulse: Pulse, b: Battle) {
		const s = pulse.shot, tip = muzzle(s,b), alpha = 1 - pulse.age / pulse.duration;
		const tint = lightColor(s.gun,s.hostile), scale = s.source.size;
		const width = scale * (s.gun === 'rotary' ? .58 : s.gun === 'rail' ? 1.44 : weapons[s.gun].salvo > 1 ? .56 : 1);
		if (pulse.end) {
			vapor.streak(tip,pulse.end,.165*alpha+.068,tint,alpha*1.6,true);
			vapor.streak(tip,pulse.end,.74,tint,alpha*.19,true);
			vapor.glow(pulse.end,3.8,tint,alpha);
		} else if (!burner(s.gun)) {
			const axis = forward.copy(s.velocity).normalize();
			const d = width * (1.06+alpha*1.87);
			vapor.streak(along(tip,axis,d),tip,width*.62,tint,alpha);
			if (weapons[s.gun].family === 'Kinetic') {
				const transverse = { x: axis.z, y: 0, z: -axis.x };
				for (const side of [-1,1]) {
					const end = along(along(tip,axis,d*.13),transverse,side*d*.4);
					vapor.streak(end,tip,width*.37,0xffc882,alpha*.83);
				}
			}
		}
		vapor.glow(tip,6.2*width,tint,alpha*1.4,.58);
	};

	const flight = function (s: Shot, b: Battle, dt: number) {
		const gun = s.gun, tint = lightColor(gun,s.hostile);
		let trail = tracks.get(s);
		if (!trail) {
			const barrel = muzzle(s,b);
			trail = { last: barrel, offset: barrel.clone().sub(s.origin), direction: new T.Vector3().copy(s.velocity).normalize(), carry: 0 };
			tracks.set(s,trail);
		}
		// Converge from the animated port to the round's simulated center.
		// The rigid body, tracer and smoke use the same render position.
		const distance = pos.copy(s).distanceTo(s.origin);
		pos.addScaledVector(trail.offset, correction(distance));
		const travel = trail.last.distanceTo(pos);
		const dir = trail.direction;
		if (travel > .0001) dir.subVectors(pos, trail.last).normalize();
		shells.draw(gun,pos,dir,s.hostile);
		if (rocket(gun) || burner(gun)) {
			const flame = burner(gun), heavy = gun === 'breach';
			const nozzle = along(pos,dir,-.5*bodyLength(gun));
			const exhaustLength = (heavy ? 2.42 : flame ? 3.3 : 1.67) * (1+.14*Math.sin(clock*73+s.tube));
			const start = along(nozzle,dir,-Math.min(distance,exhaustLength));
			vapor.streak(start,nozzle,flame ? .61 : .34,tint,1.5);
			vapor.glow(nozzle,heavy ? 3.8 : 2.55,tint,1.63);
			// Distance sampling keeps the smoke continuous at low frame rates,
			// while a stationary or paused shot emits no additional particles.
			if (dt > 0 && travel > 0) {
				const gap = flame ? .71 : .83;
				for (let d = gap - trail.carry; d <= travel; d += gap) {
					const at = between(trail.last,pos,d/travel);
					if (flame) {
						const length = distance / weapons[gun].range;
						const size = (.94 + length*2.34) * (.79 + Math.random()*.5);
						exhaust.trail(at,size,.39+length*.27,0x51463d,.75,gun === 'torch' ? 1.24 : .91,dir.x*10,dir.y*10+2,dir.z*10);
					} else {
						const drift = (Math.random()-.5)*1.8;
						exhaust.trail(along(at,dir,-.5*bodyLength(gun)),heavy ? 1.72 : 1.08,.81+Math.random()*.39,
							0xafa99e,.57,0,drift,.72,-drift*.42);
					}
				}
				trail.carry = (trail.carry+travel)%gap;
			}
		} else if (gun === 'ion' || gun === 'plasma' || gun === 'pulse') {
			const r = gun === 'ion' ? 1.12 : gun === 'plasma' ? .81 : .41;
			const tail = tracerTail(s,trail,distance,r*6.4);
			vapor.streak(tail,pos,r*.76,tint,1.36);
			vapor.glow(pos,r*5.9,tint,1.87,.23);
			vapor.glow(pos,r*1.9,0xe6faff,2.8);
			if (gun !== 'pulse') {
				exhaust.light(pos,tint,32*r,10);
				for (let i = 0; i < 5; i++) {
					const a = i * 1.26 + clock*17;
					const p = { x:pos.x + r*.43*Math.cos(a), y:pos.y + r*.4*Math.sin(a), z:pos.z + r*.41*Math.sin(a*2) };
					vapor.streak(p,pos,.17,tint,.96);
				}
			}
		} else if (gun === 'slag') {
			vapor.glow(pos,2.4,0xff611b,1.82);
			if (dt > 0 && travel > 0) {
				for (let d = 1 - trail.carry; d <= travel; d++) {
					exhaust.trail(between(trail.last,pos,d/travel),1.4,.48,0x352d28,.67,.93);
				}
				trail.carry = (trail.carry + travel) % 1;
			}
		} else if (gun !== 'bomb') {
			const rail = gun === 'rail', heavy = gun === 'cannon' || gun === 'gravity';
			const length = rail ? 23 : heavy ? 6.2 : 3.9;
			const tail = tracerTail(s,trail,distance,length);
			vapor.streak(tail,pos,rail ? .2 : heavy ? .16 : .09,tint,1.3);
			vapor.glow(pos,heavy ? 1.67 : 1.28,tint,s.hostile ? 2.6 : 1.73);
		}
		trail.last.copy(pos);
	};

	const machinery = function (u: Unit, rig: Rig, dt: number) {
		const s = u.size;
		const field = u.invulnerable > 0 || u.active > 0;
		const rim = rig.metal.field.value;
		if (u.effect === 'Veil') rim.setRGB(.38, .22, .55);
		else rim.setRGB(.16, .47, .62);
		rim.multiplyScalar(field ? .6 + .16*Math.sin(clock*6) + .52*u.hit : 0);
		if (u.charge) {
			const nose = rig.muzzle(u.gun);
			const tint = lightColor(u.gun,u.enemy);
			const power = u.charge * (.92+.08*Math.sin(clock*56));
			vapor.glow(nose, s*(1.2+4.6*power),tint,power*2.1,.19);
			exhaust.light(nose,tint,power*38*s*s,8*s);
			for (let i = 0; i < 7; i++) {
				const angle = 2.4*i + clock*3.4;
				const r = ((i*.381+2-clock*2.5)%1+1)%1 * power * s;
				vapor.streak({ x:nose.x+Math.cos(angle)*r, y:nose.y+Math.sin(angle)*r, z:nose.z+Math.sin(i*6)*r }, nose, .058, tint, power);
			}
		}
		if (u.hp < u.data.hp*.32 && dt > 0 && Math.random() < 14*dt) {
			exhaust.puff({ x:u.x,y:u.center.y+1,z:u.z },s*3.2,1.93,0x2a2622,.81,.39,0,4);
		}
		if (!u.jet) return;
		const axis = u.id >= 34 ? { x:0,y:-1,z:0 } : { x:-Math.sin(u.yaw)*.69,y:-.72,z:Math.cos(u.yaw)*.69 };
		for (const nozzle of rig.nozzles()) {
			const length = s * (2.28 + .32*Math.sin(clock*88 + nozzle.x));
			const end = along(nozzle,axis,length);
			vapor.streak(end,nozzle,s*.5,0xffb477,1.84);
			vapor.glow(nozzle,s*2.81,0xa9d5ee,1.42,.22);
			vapor.plume(along(nozzle,axis,length*.69),s*.92,0x9d8775,.74,.99,clock*4,clock);
			if (dt > 0 && Math.random() < dt*26) {
				exhaust.puff(end,1.66*s,.45,0xaaa49e,.46,.27,axis.x*6,-6,axis.z*6);
			}
		}
	};

	return {
		render(b: Battle, dt: number, events: readonly Event[]) {
			clock += dt;
			for (const pulse of pulses) pulse.age += dt;
			for (const e of events) {
				if (!e.rounds) exhaust.impact(e);
				else for (const shot of e.rounds) fire(shot,b,e.end);
			}
			for (let i = pulses.length - 1; i >= 0; i--) {
				const pulse = pulses[i];
				if (!pulse) continue;
				if (pulse.age >= pulse.duration) pulses.splice(i,1);
				else flash(pulse,b);
			}
			for (const shot of b.shots) flight(shot,b,dt);
			for (const [u, rig] of rigs) if (rig.root.visible && (u === b.player || u.enemy)) machinery(u,rig,dt);
			exhaust.render(dt);
			shells.flush();
			vapor.flush();
		},
		clear() {
			pulses.length = 0;
			clock = 0;
			exhaust.clear();
			shells.flush();
			vapor.flush();
		},
		dispose() { exhaust.dispose(); shells.dispose(); vapor.dispose(); },
	};
};
