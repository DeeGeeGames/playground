import { Color, Vector3, type Object3D } from 'three';
import { bearing, clamp, contact, current, type Battle, type Blast, type Shot } from './combat';
import { createParticles, type Particles } from './particles';
import type { Ink } from './cel';
import type { createHull } from './fleet';

type Hull = ReturnType<typeof createHull>;
type Gun = Shot['type'];
const white = new Color(0xfff4ce), cyan = new Color(0x23e9ff), gold = new Color(0xff951f);
const ember = new Color(0xff4928), ash = new Color(0x625866), powder = new Color(0xc5b4a4);
const hue = {
	beam: cyan, rail: new Color(0x708aff), torpedo: gold, scatter: new Color(0xffc754),
	cannon: gold, plasma: new Color(0xe951ff), pod: new Color(0xff2519),
};
const position = function (node: Object3D) { return new Vector3().setFromMatrixPosition(node.matrixWorld); };
const ejection = function (node: Object3D) { return new Vector3().setFromMatrixColumn(node.matrixWorld, 0).normalize(); };
const battery = function (gun: Gun) { return gun === 'scatter' || gun === 'cannon'; };
const socket = function (model: Hull, gun: Gun, side: number, i: number) {
	return gun === 'rail' ? model.rail : model.muzzles[side > 0 ? 1 : 0]?.[battery(gun) ? i : 1] ?? model.rail;
};
const spread = function (i: number) {
	return new Vector3(Math.sin(i * 6.95), Math.cos(i * 9.13), Math.sin(i * 14.04)).normalize();
};
const exhaust = function (fx: Particles, model: Hull, enemy: boolean, throttle: number, time: number) {
	const tint = enemy ? ember : cyan;
	const size = model.root.scale.x;
	for (const [i, node] of model.engines.entries()) {
		const start = position(node);
		const length = size * (39 + throttle * 76) * (1 + .08 * Math.sin(i + time * 24));
		const axis = ejection(node);
		const end = start.clone().addScaledVector(axis,length);
		fx.glow(start, 38*size, tint, .85);
		fx.glow(start, 18*size, white, .88);
		fx.streak(start.clone().addScaledVector(axis,-5), end, 18*size, 1, tint, .95, time*2);
		for (let j = 0; j < 4; j++) {
			const offset = spread(j+3).multiplyScalar(7 * size);
			const tip = end.clone().lerp(start, .16 + .18*Math.sin(j+time*12));
			fx.streak(start.clone().add(offset),tip,8*size,.2,tint,.5,time*2+j);
		}
	}
};
const windup = function (fx: Particles, ink: Ink, b: Battle, model: Hull, enemy: boolean) {
	const f = enemy ? clamp(1-b.countdown/3,0,1) : b.charging > 0 ? 1-b.charging/b.duration : 0;
	if (!f || b.status !== 'live') return;
	const gun = enemy ? b.pod ? 'pod' : b.volley%3 === 1 ? 'torpedo' : b.volley%3 === 2 ? 'plasma' : 'cannon' : current(b).type;
	const side = Math.sign(enemy ? bearing(b.enemy,b.player) : bearing(b.player,b.enemy));
	const tint = enemy ? ember : hue[gun];
	const count = battery(gun) ? 4 : 1;
	for (let i=0; i<count; i++) {
		const node = socket(model,gun,side,i);
		const center = position(node).addScaledVector(ejection(node),2);
		const size = (gun === 'rail' ? 48 : count === 4 ? 21 : 31) * f;
		fx.glow(center,size*1.8,tint,.76);
		fx.glow(center,size*.66,white,f);
		fx.glow(center,size*2.7,tint,f*.85,.075);
		if (count === 1) {
			for (let j=0; j<14; j++) {
				const d = (b.time*1.4+j*.618)%1;
				const unit = spread(j+1);
				const a = center.clone().addScaledVector(unit,(1-d)*49);
				fx.streak(a,a.clone().lerp(center,.42),1.4,.45,tint,f*Math.sin(d*Math.PI));
			}
		}
		if (i === Math.floor(count/2)) ink.flash(center,tint,95,f*f*1.5);
	}
};

const burst = function (fx: Particles, ink: Ink, v: Blast) {
	const age = v.age;
	if (age < 0) return;
	const center = new Vector3(v.x,v.height,v.y);
	const shield = v.kind === 'shield' || v.kind === 'brace';
	const kill = v.kind === 'wreck';
	const tint = shield ? cyan : ember;
	const fade = Math.max(0,1-age/(kill ? .68 : .41));
	if (fade > 0) {
		const span = v.size*(1+age*3);
		fx.glow(center,span*2.4,tint,1.02*fade);
		fx.glow(center,span*.92,shield ? cyan : gold,1.75*fade);
		fx.glow(center,span*4.2,white,1.8*fade*fade,.055);
		ink.flash(center,tint,145,fade*5);
	}
	for (let i=0; i<(kill ? 24 : 14); i++) {
		const seed = v.seed * 47 + i+1;
		const dir = spread(seed);
		const life = .32 + .33 * (1 + Math.cos(seed*8.2));
		const t = age/life;
		if (t > 1) continue;
		const d = v.size*(.53+life*2.14)*(1-Math.exp(-t*2.6));
		const start = center.clone().addScaledVector(dir,d);
		const end = start.clone().addScaledVector(dir, (1-t)*v.size*.47);
		fx.streak(start,end,.7,2.2,shield ? cyan : gold,1-t);
		fx.glow(end,5*(1-t),white,1-t);
	}
	if (shield) return;
	for (let i=0; i<(kill ? 8 : 5); i++) {
		const seed = v.seed * 13 + i;
		const drift = spread(seed+9).multiplyScalar(v.size * (.12 + .54 * age));
		drift.y += age*18;
		const point = center.clone().add(drift);
		const life = Math.max(0,1-age/1.14);
		fx.mist(point, v.size * (.68 + age), ash, life * .78,seed,age);
		fx.glow(point,v.size*.91, i%2 ? gold : ember, fade*.81);
	}
};

type Plume = { start: Vector3; axis: Vector3; at: number; tint: Color; shot: Shot; trail: Vector3[] };
const muzzle = function (fx: Particles, ink: Ink, p: Plume, time: number) {
	const t = time-p.at;
	const power = p.shot.type === 'rail' ? 1.8 : p.shot.type === 'scatter' ? .65 : 1;
	const flare = Math.max(0, 1-t/.29);
	if (flare) {
		const a = p.start.clone().addScaledVector(p.axis,5);
		const tip = a.clone().addScaledVector(p.axis,(25+flare*27)*power);
		fx.streak(a,tip,22*power,2,p.tint,flare);
		fx.glow(a,57*power,p.tint,1.48*flare);
		fx.glow(a,22*power,white,1.35*flare);
		fx.glow(a,82*power,p.tint,1.2*flare,.082);
		ink.flash(a,p.tint,105,flare*5);
	}
	if (p.shot.type === 'beam') return;
	const alpha = Math.max(0,1-t/1.61);
	for (let i=0;i<7;i++) {
		const seed = i + p.shot.index * 17 + 1;
		const drift = spread(seed).multiplyScalar(2 + t*19);
		const size = power * (9 + 36 * Math.sqrt(t));
		const point = p.start.clone().add(drift).addScaledVector(p.axis,(1-Math.exp(-t*4))*(20+i*4));
		point.y += t*10;
		fx.mist(point,size,i%3 ? powder : ash,alpha*alpha*.49,seed,t);
		fx.glow(point,18,p.tint,flare*.91);
	}
};
const exhaustRate = 33;
const smokeLife = 1.3;
const wake = function (fx: Particles, plume: Plume, time: number) {
	for (const [i, sample] of plume.trail.entries()) {
		const age = time - plume.at - i / exhaustRate;
		if (age > smokeLife) continue;
		const center = sample.clone().addScaledVector(spread(i), age * 9);
		fx.mist(center, 11 + age * 18, powder, (1 - age / smokeLife) * .55, i, age);
	}
};
const missile = function (fx: Particles, p: Plume, dest: Vector3) {
	const s = p.shot;
	const progress = s.age / s.time;
	const path = function (t: number) {
		const point = p.start.clone().lerp(dest,t);
		point.y += Math.sin(Math.PI*t) * (s.type === 'pod' ? 32 : 60);
		return point;
	};
	const tip = path(progress);
	// Leave exhaust where the warhead passed, even as the target moves.
	while (p.trail.length <= s.age * exhaustRate) {
		p.trail.push(path(p.trail.length / (s.time * exhaustRate)));
	}
	fx.streak(path(Math.max(0,progress-.145)),tip,3,10,p.tint,1.25,s.age);
	fx.glow(tip,27,p.tint,1.28);
	fx.glow(tip,9,white,1);
};
const shotPath = function (fx: Particles, plume: Plume, b: Battle, model: Hull) {
	const s = plume.shot;
	const end = s.impact ?? contact(b,s);
	const dest = new Vector3(end.x,end.height,end.y);
	const t = s.age/s.time;
	const tint = plume.tint;
	if (s.type === 'torpedo' || s.type === 'pod') return missile(fx,plume,dest);
	if (s.type === 'beam' || s.type === 'rail') {
		const a = position(socket(model,s.type,s.side,s.index));
		const tip = a.clone().lerp(dest,Math.min(1,t));
		const fade = clamp(1-(s.age-s.time)/.25,0,1);
		const size = s.type === 'rail' ? 21 : 12;
		fx.streak(a,tip,size*1.9,size*1.6,tint,fade*.69,b.time);
		fx.streak(a,tip,size*.53,size*.85,tint,fade,b.time);
		fx.glow(tip,38,tint,fade);
		for (let j=0; j<18; j++) {
			const f = j/18;
			const q = a.clone().lerp(tip,f);
			const u = a.clone().lerp(tip,f+1/18);
			q.y += Math.sin(b.time*63+f*24)*4;
			u.y += Math.sin(b.time*63+(f+1/18)*24)*4;
			fx.streak(q,u,2,2,cyan,.9*fade);
		}
		return;
	}
	const tip = plume.start.clone().lerp(dest,t);
	if (s.type === 'plasma') {
		for (let i=0;i<14;i++) {
			const q = tip.clone().lerp(plume.start,Math.min(.17,i*.012));
			q.addScaledVector(spread(i),6*Math.sin(i+b.time*32));
			fx.glow(q,23-i*.8,tint,.95-i*.057);
		}
		fx.glow(tip,66,tint,.89);
	} else {
		const trail = tip.clone().lerp(plume.start, Math.min(1,.12/(t+.001)));
		fx.streak(trail,tip,1.1,6,tint,1.2);
		if (s.type === 'scatter') for (let i=0;i<7;i++) {
			const q = tip.clone().addScaledVector(spread(i+11*s.index),Math.sin(t*Math.PI)*21);
			fx.streak(q.clone().lerp(trail,.45),q,1,2.8,gold,1);
		}
	}
	fx.glow(tip,18,tint,.96);
	fx.glow(tip,8,white,1.2);
};

export const ordnance = function (ink: Ink) {
	const fx = createParticles();
	let plumes: Plume[] = [];
	let last: Battle | undefined;
	return {
		meshes: fx.meshes,
		preview(model: Hull, time: number) {
			ink.reset();
			exhaust(fx,model,false,.24,time);
			fx.flush();
		},
		draw(b: Battle, player: Hull, enemy: Hull) {
			if (b !== last) { last = b; plumes = []; }
			ink.reset();
			plumes = plumes.filter(p => b.time - p.at < Math.max(1.62, p.trail.length / exhaustRate + smokeLife) || b.shots.includes(p.shot));
			for (const s of b.shots) {
				if (s.age < 0) continue;
				const model = s.hostile ? enemy : player;
				let plume = plumes.find(p => p.shot === s);
				if (!plume) {
					const node = socket(model,s.type,s.side,s.index);
					const start = position(node);
					const axis = ejection(node);
					const tint = s.hostile && s.type !== 'plasma' ? ember : hue[s.type];
					plume = { shot: s, start, axis, at: b.time-s.age, tint, trail: [] };
					plumes.push(plume);
				}
				shotPath(fx,plume,b,model);
			}
			for (const v of b.blasts) burst(fx,ink,v);
			for (const p of plumes) {
				muzzle(fx,ink,p,b.time);
				wake(fx,p,b.time);
			}
			for (const [model, unit] of [[player,b.player],[enemy,b.enemy]] as const) {
				if (!unit.hp) continue;
				exhaust(fx,model,unit === b.enemy,unit.burn,b.time);
				windup(fx,ink,b,model,unit === b.enemy);
				if (unit.hp < unit.max*.4) {
					for (let j=0; j<13; j++) {
						const f = (b.time*.46+j/13)%1;
						const a = new Vector3(-64-104*f,27+36*f,0).applyMatrix4(model.root.matrixWorld);
						a.addScaledVector(spread(j),f*17);
						fx.mist(a,17+41*f,ash,(1-f)*.89,j,f);
						fx.glow(a,25,ember,Math.max(0,1-f*6));
					}
				}
			}
			fx.flush();
		},
		dispose: fx.dispose,
	};
};
