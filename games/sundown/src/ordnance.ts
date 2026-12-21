import { Color, Vector3 } from 'three';
import type { Ink } from './cel';
import { clamp, distance, gun, type Burst, type Ship, type Shot, type World } from './model';
import { blocked, muzzle, scale, tail, toWorld, vector } from './mounts';
import { createParticles, type Particles } from './particles';

const white = new Color(0xfffada), gold = new Color(0xffaf1e), cyan = new Color(0x28eeff);
const ember = new Color(0xff341d), jade = new Color(0x5cffb8), powder = new Color(0xb9a18b), ash = new Color(0x574059);
const hues = {
	beam: cyan, cannon: gold, scatter: new Color(0xffe270), plasma: new Color(0xff44e4),
	rail: new Color(0x729bff), torpedo: new Color(0xff8017), pod: ember,
};
const bearings = Array.from({length: 73}, function (_, i) {
	const y = 1 - 2*(i+.5)/73, radius = Math.sqrt(1-y*y);
	return new Vector3(Math.cos(i*2.4)*radius,y,Math.sin(i*2.4)*radius);
});
const spread = function (i: number) { return bearings[(i*31)%73] ?? new Vector3(1,0,0); };

// These rounds use the freighter's raid clock. They remain frozen in a
// tactical pause and never enter the player's projectile/brace simulation.
const raid = function (fx: Particles, w: World, trader: Ship) {
	if (trader.target < 100 || trader.delay < 4.8 || trader.delay > 6 || distance(w.player,trader) > 3600) return;
	const raider = w.ships.find(s => s.id === trader.target);
	if (!raider || raider.target === w.player.id || blocked(w,raider,trader)) return;
	const start = vector(muzzle(raider,0,'beam',1,trader));
	for (let i=0;i<3;i++) {
		const t = (6-trader.delay-i*.17)/.79;
		if (t<0 || t>1.1) continue;
		const end = vector(trader).addScaledVector(spread(i),trader.size*20);
		const tip = start.clone().lerp(end,Math.min(1,t));
		fx.streak(start.clone().lerp(end,Math.max(0,t-.11)),tip,2,6,ember,1.35,t);
		fx.glow(tip,24,ember,1.2);
		fx.glow(start,42,ember,1-t*6);
	}
};

const equipment = [[-127,12,0],[14,18,42],[14,18,-42],[95,15,0]] as const;
const damageFX = function (fx: Particles, s: Ship, time: number) {
	const size = scale(s);
	for (const [i,[x,y,z]] of equipment.entries()) {
		if ((s.systems.hp[i] ?? 100) >= 30) continue;
		const start = toWorld(s,new Vector3(x,y,z));
		const spark = .55+.4*Math.sin(time*26+i*4);
		fx.glow(start,size*24,ember,spark);
		for (let j=0;j<5;j++) {
			const f = (time*1.7+j*.2)%1;
			const point = start.clone().addScaledVector(spread(i*7+j),size*28*f);
			point.y += size*22*f;
			fx.streak(point,point.clone().lerp(start,.3),size,2*size,gold,(1-f)*spark);
			fx.mist(point,size*(9+20*f),ash,.75*(1-f),j,f);
		}
	}
	for (const side of [-1,1]) {
		const vent = toWorld(s,new Vector3(-98,22,side*28));
		if (s.systems.heat > 50) fx.glow(vent,size*27,ember,(s.systems.heat-50)/40);
		if (!s.systems.vent) continue;
		for (let i=0;i<8;i++) {
			const t = (time+i/8)%1;
			const point = toWorld(s,new Vector3(-98-59*t,22+61*t,side*(28+75*t)));
			fx.mist(point,size*(14+31*t),white,.79*(1-t),i,t);
		}
	}
};

const exhaust = function (fx: Particles, s: Ship, w: World, far: boolean) {
	const tint = s.systems.surge ? white : s.faction === 'raider' ? ember : s.faction === 'trader' ? jade : cyan;
	const size = scale(s), throttle = clamp(s.speed/70,0,1);
	const boost = s === w.player ? w.spool : 0;
	const {driveOffset:wing, span, mast} = tail(s.hull,s.faction === 'raider');
	const axis = toWorld(s,new Vector3(-1,0,0)).sub(s).normalize();
	for (const z of s.hull >= 2 ? [-wing,wing,0] : [-wing,wing]) {
		const start = toWorld(s, new Vector3(z === 0 ? -144 : -152, 0, z));
		const flare = s.systems.hp[0] ? .93+.055*Math.sin(z+w.time*29) : .32+.27*Math.sin(z+w.time*19);
		const radius = size*flare*(19+15*throttle+11*boost);
		const tip = start.clone().addScaledVector(axis, size * (17+61*throttle+135*boost) * flare);
		fx.glow(start, radius*1.5, tint, .69);
		fx.streak(start, tip, radius*.55, .5, tint, .91, w.time*3);
		if (far) continue;
		fx.glow(start, radius*.52, white, .83);
		fx.glow(start, radius*2.1, tint, .72, .064);
		for (let j=0;j<3;j++) {
			const point = start.clone().addScaledVector(spread(j+7), 8*size);
			fx.streak(point,tip.clone().lerp(start,.14+.14*Math.sin(j+w.time*16)),size*5,.2,tint,.55);
		}
	}
	if (far) return;
	damageFX(fx,s,w.time);
	for (const side of [-1,1]) {
		if (s.speed < -1) {
			const retro = toWorld(s,new Vector3(118, -5, 20*side));
			const jet = toWorld(s,new Vector3(118-s.speed*1.7, -5, 20*side));
			fx.glow(retro,13*size,tint,.7);
			fx.streak(retro,jet,8*size,.25,tint,.94,w.time*2);
		}
		const lamp = toWorld(s,new Vector3(-147,mast-1,span*side));
		fx.glow(lamp,14*size,side === 1 ? jade : ember, .55+.5*Math.pow(Math.sin(w.time*2.6),24));
	}
	if (s.hp >= s.max * .42) return;
	for (let i=0;i<15;i++) {
		const f = (w.time*.64+i/15)%1;
		const point = toWorld(s,new Vector3(-68-128*f,21+51*f,-12)).addScaledVector(spread(i),f*7);
		fx.mist(point, size*(12+45*f), ash, (1-f)*.81,i,f);
		fx.glow(point, size*21, ember, 1-f*6);
	}
};

// Each windup starts at the reactor. Sparks travel to the active hardpoints,
// then collapse into narrow flares in the last instant of commitment.
const charge = function (fx: Particles, ink: Ink, s: Ship, time: number, target?: Ship) {
	const f = s.charge;
	if (f <= 0) return;
	const type = gun(s).type;
	const count = type === 'cannon' || type === 'scatter' ? 4 : 1;
	const color = s.faction === 'raider' ? ember : hues[type];
	const spine = toWorld(s,new Vector3(-70,26,0));
	const power = type === 'rail' ? 1.55 : count === 4 ? .86 : 1;
	for (let i=0; i<count; i++) {
		const center = vector(muzzle(s,i,type,s.side,target));
		const gain = Math.pow(f,1.3);
		const radius = (5+16*gain)*s.size*power;
		fx.glow(center,radius*1.65,color,.6+gain*.4);
		fx.glow(center,radius*.45,white,gain);
		fx.glow(center,radius*4,color,gain,.066);
		for (let j=0;j<(count === 4 ? 3 : 14);j++) {
			const d = (time*1.35 + j*.618)%1;
			const point = center.clone().addScaledVector(spread(j+31*i), (1-d)*25*power);
			fx.streak(point,point.clone().lerp(center,.54),.5,1.7,color,Math.sin(d*Math.PI)*f);
		}
		for (let j=0;j<3;j++) {
			const d = (time*1.7+j/3)%1;
			const point = spine.clone().lerp(center,d);
			point.y += Math.sin(d*Math.PI)*10*s.size;
			fx.glow(point,5*s.size,color,Math.sin(d*Math.PI)*f);
		}
		if (i === Math.floor(count/2)) ink.flash(center,color,65,gain*1.7);
	}
};

type Plume = {shot: Shot; axis: Vector3; start: Vector3; time: number; tint: Color; trail: {p: Vector3; time: number}[]};

const launch = function (fx: Particles, ink: Ink, p: Plume, time: number) {
	const t = Math.max(0,time-p.time);
	const type = p.shot.type;
	const power = type === 'rail' ? 1.6 : type === 'scatter' ? .65 : 1;
	const f = Math.max(0, 1-t/.34);
	if (f > 0) {
		const tip = p.start.clone().addScaledVector(p.axis,(20+19*f)*power);
		fx.streak(p.start,tip,15*power,.5,p.tint,f*1.45);
		fx.glow(p.start,32*power,p.tint,1.3*f);
		fx.glow(p.start,11*power,white,1.3*f);
		fx.glow(p.start,64*power,p.tint,f,.083);
		ink.flash(p.start,p.tint,57*power,f*4.2);
	}
	if (type === 'beam' || t > 1.5) return;
	for (let j=0;j<7;j++) {
		const i = j+p.shot.barrel*11;
		const point = p.start.clone().addScaledVector(spread(i), 1.5+t*9)
			.addScaledVector(p.axis, (1-Math.exp(-t*5))*(8+j*3));
		point.y += t*6;
		fx.mist(point,power*(4+18*Math.sqrt(t)),i%3 ? powder : ash,(1-t/1.5)**2*.6,i,t);
		fx.glow(point,13,p.tint,f);
	}
};

const projectile = function (fx: Particles, p: Plume, w: World, origin?: Ship) {
	const { shot: s, tint } = p;
	const tip = vector(s);
	if (s.type === 'beam' || s.type === 'rail') {
		const f = clamp(1-s.age/.38,0,1);
		const start = origin ? vector(muzzle(origin,s.barrel,s.type,s.side,s)) : p.start;
		const span = (s.type === 'beam' ? 8 : 17)*(.42+f*.58);
		fx.streak(start,tip,span*1.25,span,tint,.8*f,w.time*8);
		fx.streak(start,tip,span*.32,span*.43,white,f,w.time*8);
		let prev = start;
		for (let i=1;i<=20;i++) {
			const next = start.clone().lerp(tip,i/20);
			next.y += Math.sin(i*.65+w.time*34)*Math.sin(Math.PI*i/20)*4;
			fx.streak(prev,next,1.5,1.5,tint,.94*f);
			prev = next;
		}
		fx.glow(tip,39,tint,f);
		return;
	}
	const axis = vector(s.velocity).normalize();
	const length = Math.min(p.start.distanceTo(tip), s.type === 'cannon' ? 78 : 42);
	const tail = tip.clone().addScaledVector(axis,-length);
	if (s.type === 'pod' || s.type === 'torpedo') {
		const last = p.trail.at(-1);
		if (!last || w.time-last.time >= .033) p.trail.push({p: tip, time: w.time});
		fx.streak(tail,tip,1,6,tint,1.25,w.time*4);
		fx.glow(tip,24,tint,1.23);
	} else if (s.type === 'plasma') {
		for (let i=0;i<12;i++) {
			const point = tip.clone().lerp(tail,i/12).addScaledVector(spread(i),4*Math.sin(w.time*27+i));
			fx.glow(point,18-i,tint,.84-i*.06);
		}
		fx.glow(tip,42,tint,.84);
	} else {
		fx.streak(tail,tip,1.7,5,tint,1.33,s.age);
		if (s.type === 'scatter') for (let i=0;i<7;i++) {
			const q = tip.clone().addScaledVector(spread(i+9*s.barrel),Math.min(15,length*.38));
			fx.streak(q.clone().lerp(tail,.74),q,.7,2.5,tint,1.27);
		}
	}
	fx.glow(tip,16,tint,.85);
	fx.glow(tip,6,white,1.36);
};

const burst = function (fx: Particles, ink: Ink, b: Burst) {
	const age = b.age;
	const center = vector(b);
	const kill = b.kind === 'kill', shield = b.kind === 'shield', loot = b.kind === 'loot';
	const color = loot ? jade : shield ? cyan : b.kind === 'miss' ? powder : ember;
	const size = (kill ? 72 : loot ? 24 : b.kind === 'miss' ? 6 : 20)*b.size;
	const fade = Math.max(0,1-age/(kill ? .92 : .52));
	const salt = Math.floor(Math.abs(b.x+b.z))%71;
	if (fade > 0) {
		const span = size*(1+age*1.27);
		fx.glow(center,span*2.4,color,1.3*fade);
		fx.glow(center,span,shield || loot ? color : gold,1.6*fade);
		fx.glow(center,span*4,white,1.63*fade*fade,.046);
		ink.flash(center,color,size*4,fade*5);
	}
	if (kill && age < 1.33) {
		const radius = size * (1-Math.exp(-age*3.5)) * 3.5;
		let prev = center.clone().add(new Vector3(radius,0,0));
		for (let i=1; i<=60; i++) {
			const a = i*Math.PI/30;
			const point = center.clone().add(new Vector3(Math.cos(a),.2*Math.sin(a),Math.sin(a)).multiplyScalar(radius));
			fx.streak(prev.clone().lerp(point,-.14),point.clone().lerp(prev,-.24),5,5,gold,.86*(1-age/1.33));
			prev = point;
		}
	}
	for (let i=0; i<(kill ? 60 : 16); i++) {
		const seed = salt+i, dir = spread(seed);
		const t = age / ((kill ? 2.4 : 1)*(.65+.34*Math.cos(i*8.2)));
		if (t >= 1) continue;
		const travel = size*(1.6+Math.sin(i*4.8))*(1-Math.exp(-t*3.1));
		const start = center.clone().addScaledVector(dir,travel);
		const end = start.clone().addScaledVector(dir,(1-t)*size*.42);
		fx.streak(start,end,.68,kill ? 4 : 2,shield || loot ? color : gold,1-t);
		fx.glow(end,5*(1-t),white,1-t);
	}
	if (shield || loot || b.kind === 'miss') return;
	for (let i=0;i<(kill ? 22 : 6);i++) {
		const seed = i+salt;
		const t = (age-(kill ? i*.034 : 0))/(kill ? 1.82 : 1.1);
		if (t < 0 || t >= 1) continue;
		const point = center.clone().addScaledVector(spread(seed+5), size*(.16+.66*t)*(1+.40*Math.sin(seed)));
		const flame = Math.max(0,1-t*1.86);
		fx.mist(point,size*(.38+.78*t),ash,(1-t)*.92,seed,t);
		fx.glow(point,size*.65,i%2 ? gold : ember,flame*.82);
	}
};

export const ordnance = function (ink: Ink) {
	const fx = createParticles();
	const plumes = new Map<Shot, Plume>();
	let last: World | undefined;
	let previousTime = 0;
	return {
		meshes: fx.meshes,
		begin(w: World) {
			ink.reset();
			for (const ship of w.ships) if (ship.faction === 'trader') raid(fx,w,ship);
			if (last !== w || w.time < previousTime) plumes.clear();
			previousTime = w.time;
			last = w;
			for (const s of w.shots) {
				let p = plumes.get(s);
				if (!p) {
					const start = vector(s.from);
					const axis = s.type === 'rail' || s.type === 'beam' ? vector(s).sub(start) : vector(s.velocity);
					const tint = s.hostile && s.type !== 'plasma' ? ember : hues[s.type];
					p = {shot:s, start, axis:axis.normalize(), tint, time:w.time-s.age, trail:[]};
					plumes.set(s,p);
				}
				projectile(fx,p,w,s.source === w.player.id ? w.player : w.ships.find(ship => ship.id === s.source));
			}
			for (const p of plumes.values()) {
				launch(fx,ink,p,w.time);
				while (p.trail[0] && w.time-p.trail[0].time > 1.19) p.trail.shift();
				for (const sample of p.trail) {
					const t = w.time-sample.time, i = Math.floor(sample.time*31)%73;
					const point = sample.p.clone().addScaledVector(spread(i),t*4);
					fx.mist(point,6+12*t,powder,(1-t/1.2)*.52,i,t);
				}
				if (w.time-p.time > 1.5 && !p.trail.length && !w.shots.includes(p.shot)) plumes.delete(p.shot);
			}
			for (const b of w.bursts) burst(fx,ink,b);
		},
		kick(s: Ship, time: number) {
			const barrels = [0,0,0,0];
			let side = s.side, rail = 0;
			for (const p of plumes.values()) {
				if (p.shot.source !== s.id || time-p.time > .62) continue;
				const k = (1-clamp((time-p.time)/.62,0,1))**2;
				if (p.shot.type === 'rail') rail = k;
				if (p.shot.type === 'cannon' || p.shot.type === 'scatter') {
					side = p.shot.side;
					barrels[p.shot.barrel] = k;
				}
			}
			return {side, barrels, rail};
		},
		exhaust(s: Ship, w: World, far: boolean) { exhaust(fx,s,w,far); },
		charge(s: Ship, time: number, target?: Ship) { charge(fx,ink,s,time,target); },
		end: fx.flush,
		dispose: fx.dispose,
	};
};
