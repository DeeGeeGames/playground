import type { WebGLRenderer } from 'three';
import type { Cue } from './audio';
import { clamp, crewDefs, level, wrap, type Crew } from './model';
import { createDeck } from './away-view';

export type Mission = 'planet' | 'wreck' | 'boarding' | 'defense';
export type Spot = { x: number; z: number };
export type Wall = Spot & { radius: number };
export type Pawn = Spot & {
	role: 'hand' | 'gunner' | 'warden' | 'blade'; hand?: Crew; hp: number; max: number; color: string;
	heading: number; turnTo: number; stride: number; moving: number; facing: number; reload: number;
	salvos: number; hit: number; kick: number; aim: number; lock: Spot; down: number;
};
export type Bolt = Spot & { dx: number; dz: number; damage: number; ally: boolean; life: number };
export type Flash = Spot & { age: number; color: string; scale: number };
export type Beacon = Spot & { type: 'case' | 'helm' | 'exit' | 'kit'; progress: number };
export type Deck = {
	kind: Mission; danger: number; squad: Pawn[]; foes: Pawn[]; walls: Wall[]; flares: Flash[]; bolts: Bolt[];
	points: Beacon[]; kits: Beacon[]; time: number;
};
const names = {
	planet: ['Redrock dig', 'Solar fields', 'Sulfur wells'], wreck: ['The silent hold','The brig'],
	boarding: ['Bridge raid'], defense: ['Repel boarders'],
};
const start = { x: 0, z: 530 };
const points = function(kind: Mission): Beacon[] {
	switch (kind) {
		case 'planet': return [{ x: -470, z: -184, type: 'case', progress: 0 }, { x: 446, z: -525, type: 'case', progress: 0 }];
		case 'wreck': return [{ x: 380, z: -545, type: 'case', progress: 0 }];
		case 'boarding': return [{ x: 0, z: -588, type: 'helm', progress: 0 }];
		case 'defense': return [];
	}
};
const cover = function(kind: Mission): Wall[] {
	const positions: [number, number, number][] = [
		[-316, 357, 76], [319, 307, 65], [573, -31, 74], [-621, 94, 63],
		[-290,-449,65], [239,-292,66],
	];
	switch (kind) {
		case 'planet': positions.push([-115, -54, 87], [635,-347,63]); break;
		case 'wreck': positions.push([48, 42, 82], [-547, -245, 70]); break;
		case 'boarding': positions.push([-205,-12,62], [198,25,68]); break;
		case 'defense': positions.push([-122,-77,72], [445, -444, 84]); break;
	}
	return positions.map(([x,z,radius]) => ({x,z,radius}));
};
const distance = function(a: Spot, b: Spot) { return Math.hypot(a.x - b.x, a.z - b.z); };
const facing = function(a: Spot, b: Spot) { return Math.atan2(b.x - a.x, b.z - a.z); };
const alive = function(p: Pawn) { return p.hp > 0; };
const pawn = function(at: Spot, role: Pawn['role'], max: number, hand?: Crew): Pawn {
	return {
		...at, role, max, hp: hand?.hp ?? max, color: hand ? crewDefs[hand.id]?.color ?? '#c8fffc' : '#ff4937',
		...(hand ? { hand } : {}), heading: hand ? Math.PI : 0, turnTo: hand ? Math.PI : 0, stride: 0, moving: 0, facing: 0,
		reload: .4, salvos: 0, hit: 0, kick: 0, aim: 0, lock: at, down: 0,
	};
};
const nearest = function<T extends Spot>(choices: T[], origin: Spot) {
	let best: T | undefined;
	for (const point of choices) {
		if (!best || distance(point, origin) < distance(best, origin)) best = point;
	}
	return best;
};
const touches = function(a: Spot, b: Spot, at: Spot, radius: number) {
	const dx = b.x - a.x, dz = b.z - a.z;
	const t = clamp(((at.x - a.x) * dx + (at.z - a.z) * dz) / (dx*dx + dz*dz || 1), 0, 1);
	return Math.hypot(a.x + t * dx - at.x, a.z + t * dz - at.z) < radius;
};

export const createAway = function(kind: Mission, team: Crew[], difficulty: number, cue: (name: Cue) => void) {
	const danger = clamp(difficulty, 1, 4);
	const squad = team.map((member,i) => pawn({x: i === 0 ? 0 : i === 1 ? -114 : 114, z: start.z + (i ? 81 : 0)}, 'hand', 100, member));
	const deck: Deck = {
		kind, danger, squad, walls: cover(kind), time: 0, foes: [], flares: [], bolts: [], points: points(kind),
		kits: [{ x: -483, z: 279, type: 'kit', progress: 0 }, { x: 572, z: -185, type: 'kit', progress: 0 }],
	};
	let view: ReturnType<typeof createDeck> | undefined;
	let result: 'won' | 'lost' | null = squad.some(alive) ? null : 'lost';
	let wave = 1;
	let followThrough = 0;
	const focus = { ...start };
	let pointer: { x: number; y: number; expires: number } | undefined;
	const spawn = function(x: number, z: number, role: Pawn['role']) {
		const hp = (role === 'warden' ? 92 : role === 'gunner' ? 57 : 37) + danger * 7;
		const foe = pawn({ x, z }, role, hp);
		foe.reload += (deck.foes.length % 3) * .27;
		deck.foes.push(foe);
	};
	spawn(-394, -50, 'gunner');
	spawn(310, -82, 'blade');
	if (kind !== 'defense') spawn(-42, -510, kind === 'boarding' ? 'warden' : 'gunner');
	if (danger >= 2 || team.length === 3) spawn(574, -485, 'gunner');
	if (danger >= 3) spawn(-612, -513, 'blade');
	const flash = function(at: Spot, color: string, scale = 1) {
		deck.flares.push({ x: at.x, z: at.z, age: 0, color, scale });
	};
	const clear = function(a: Spot, b: Spot) {
		return !deck.walls.some(w => touches(a,b,w,w.radius));
	};
	const hurt = function(p: Pawn, damage: number) {
		p.hp = Math.max(0, p.hp - damage);
		if (p.hand) p.hand.hp = p.hp;
		p.hit = .21;
		flash(p, p.hand ? '#ff5830' : '#ffbb50', p.hp ? 1 : 1.8);
		if (p.hand || !p.hp) cue('hit');
	};
	const walk = function(p: Pawn, dx: number, dz: number) {
		const prev = {x:p.x, z:p.z};
		p.x = clamp(p.x + dx, -785,785);
		p.z = clamp(p.z + dz, -685,685);
		for (const wall of deck.walls) {
			const d = distance(p,wall), limit = wall.radius + 26;
			if (d >= limit) continue;
			const theta = facing(wall,p);
			p.x = wall.x + Math.sin(theta) * limit;
			p.z = wall.z + Math.cos(theta) * limit;
		}
		for (const item of deck.points) {
			if (item.type === 'exit' || distance(p,item) > 55) continue;
			const theta = facing(item,p);
			p.x = item.x + Math.sin(theta) * 55;
			p.z = item.z + Math.cos(theta) * 55;
		}
		const travel = distance(p,prev);
		if (travel > .01) {
			p.stride += travel / 18;
			p.moving = 1;
			p.facing = facing(prev,p);
		}
	};
	// Follow the nearer tangent around the first crate across the path.
	const follow = function(p: Pawn, goal: Spot, step: number) {
		const wall = nearest(deck.walls.filter(w => touches(p,goal,w,w.radius + 25)),p);
		let a = facing(p,goal);
		if (wall) {
			const toWall = facing(p,wall);
			const turn = Math.asin(Math.min(1, (wall.radius + 27) / distance(p,wall)));
			a = toWall + (wrap(a - toWall) > 0 ? 1 : -1) * (turn + .09);
		}
		walk(p, Math.sin(a) * step, Math.cos(a) * step);
	};
	const shoot = function(p: Pawn, target: Spot) {
		const a = facing(p,target);
		const dx = Math.sin(a), dz = Math.cos(a);
		const speed = p.hand ? 1490 : 550;
		const damage = p.hand ? 13 + 3 * level(p.hand) + (p.hand.id === 3 ? 9 : 0) :
			(p.role === 'warden' ? 20 : 11) + danger * 2;
		p.turnTo = a;
		p.kick = .16;
		p.salvos++;
		p.reload = p.hand ? .47 : p.role === 'warden' ? .66 : 1.05;
		const offset = Math.min(45,distance(p,target));
		const at = {x: p.x + dx * offset,z: p.z + dz * offset};
		flash(at, p.hand ? '#61fcfb' : '#ff733e',.74);
		deck.bolts.push({ ...at, dx: dx*speed, dz: dz*speed, damage, ally: !!p.hand, life: 820 / speed });
		cue('shot');
	};
	const fly = function(b: Bolt, dt: number) {
		const end = { x: b.x + b.dx * dt, z: b.z + b.dz * dt };
		if (!clear(b,end)) { flash(end, '#fdae63',.69); return false; }
		const struck = (b.ally ? deck.foes : squad).find(p => alive(p) && touches(b,end,p,32));
		if (struck) { hurt(struck,b.damage); return false; }
		b.x = end.x; b.z = end.z;
		b.life -= dt;
		return b.life > 0;
	};
	const attack = function(p: Pawn, dt: number) {
		const target = nearest(squad.filter(alive),p);
		if (!target) return;
		const knife = p.role === 'blade';
		if (p.aim > 0) {
			p.aim = Math.max(0, p.aim - dt);
			if (p.aim > 0) return;
			if (knife) {
				p.kick = .22;
				if (distance(p,target) < 96 && clear(p,target)) hurt(target, 17 + danger * 3);
				p.reload = .87;
			} else shoot(p,p.lock);
		}
		// Rifle crews open with a long warning shot, then close into return fire.
		const reach = knife ? 68 : p.salvos ? 452 : 589;
		if (distance(p,target) > reach || !clear(p,target)) {
			follow(p,target,dt * (knife ? 187 : 115));
			p.turnTo = p.facing;
			return;
		}
		p.turnTo = facing(p,target);
		if (p.reload <= 0) {
			p.aim = knife ? .36 : .49;
			p.lock = {x:target.x,z:target.z};
		}
	};
	const leader = function() { return squad.find(alive); };
	const move = function(dt: number, x: number, y: number, fire: boolean) {
		const lead = leader();
		if (!lead) return;
		const speed = (fire ? 156 : 229) * dt / Math.max(1, Math.hypot(x,y));
		walk(lead,x * speed,y * speed);
		let wing = -1;
		for (const p of squad.filter(alive)) {
			if (p !== lead) {
				const slot = { x: clamp(lead.x + wing * 98,-780,780), z: clamp(lead.z + 78,-680,680) };
				wing = 1;
				const goal = clear(lead,slot) && !deck.walls.some(w => distance(w,slot) < w.radius + 26) ? slot : lead;
				if (distance(p,goal) > (goal === lead ? 74 : 10)) follow(p,goal,258 * dt);
			}
			const targets = deck.foes.filter(f => alive(f) && distance(f,p) < 540 && clear(p,f));
			const selected = pointer && pointer.expires > deck.time && view ? view.pick(pointer, targets) : undefined;
			const aim = selected ?? nearest(targets,p);
			if (fire && aim) {
				p.turnTo = facing(p,aim);
				if (p.reload <= 0 && Math.abs(wrap(p.turnTo - p.heading)) < .16) shoot(p,aim);
			} else if (p.moving > .1) p.turnTo = p.facing;
		}
	};
	const use = function(dt: number, interact: boolean) {
		const lead = leader();
		if (!lead) { result = 'lost'; return; }
		const kit = deck.kits.find(k => distance(lead,k) < 87);
		if (kit && squad.some(p => alive(p) && p.hp < 100)) {
			deck.kits = deck.kits.filter(k => k !== kit);
			for (const p of squad) if (p.hand && alive(p)) {
				p.hp = Math.min(100, p.hp + 29);
				p.hand.hp = p.hp;
				flash(p,'#6eff90');
			}
			cue('pay');
		}
		if (kind === 'defense') {
			if (deck.foes.some(alive)) return;
			if (wave === 2) { result = 'won'; return; }
			wave++;
			for (const x of [-702,702]) spawn(x, lead.z > 0 ? -360 : 410, x > 0 ? 'gunner' : 'blade');
			if (danger >= 2) spawn(0,lead.z > 0 ? -636 : 566,'warden');
			cue('breach');
			return;
		}
		for (const point of deck.points) {
			const near = distance(lead,point) < 115;
			if (near && interact) point.progress += dt / (point.type === 'helm' ? 2.8 : 1.15);
			else point.progress = Math.max(0,point.progress - dt * .48);
			if (point.progress < 1) continue;
			deck.points = deck.points.filter(v => v !== point);
			flash(point,'#ffca51',1.8);
			cue('pay');
			if (kind === 'wreck' && point.type !== 'exit') {
				deck.points.push({ ...start, type: 'exit', progress: 0 });
				spawn(-362, 15, 'blade');
				spawn(292, 528, 'gunner');
				cue('breach');
			}
			if (!deck.points.length) result = 'won';
		}
	};
	// Keep advancing attackers from overlapping their targets or each other.
	const separate = function() {
		const units = [...squad,...deck.foes].filter(alive);
		for (const [i,p] of units.entries()) {
			for (const q of units.slice(i+1)) {
				const gap = 59 - distance(p,q);
				if (gap <= 0) continue;
				const a = facing(p,q);
				walk(q,Math.sin(a)*gap,Math.cos(a)*gap);
			}
		}
	};
	const step = function(dt: number, x: number, y: number, fire: boolean, interact: boolean) {
		if (result && followThrough <= 0) return;
		deck.time += dt;
		for (const p of [...squad,...deck.foes]) {
			p.hit = Math.max(0,p.hit-dt);
			p.kick = Math.max(0,p.kick-dt);
			p.moving = Math.max(0,p.moving-dt*7);
			p.reload -= dt;
			if (!alive(p)) p.down += dt;
		}
		deck.flares = deck.flares.filter(f => (f.age += dt) < .31);
		if (result) {
			followThrough -= dt;
			return;
		}
		move(dt,x,y,fire);
		for (const foe of deck.foes.filter(alive)) attack(foe,dt);
		separate();
		for (const p of [...squad,...deck.foes]) {
			p.heading += clamp(wrap(p.turnTo - p.heading), -dt * 15, dt * 15);
		}
		deck.bolts = deck.bolts.filter(b => fly(b,dt));
		use(dt,interact);
		if (result) {
			deck.bolts = [];
			for (const p of deck.foes) p.aim = 0;
			followThrough = .56;
		}
		const lead = leader();
		if (lead) {
			const ease = 1 - Math.exp(-dt * 13);
			focus.x += (lead.x - focus.x) * ease;
			focus.z += (lead.z - focus.z) * ease;
		}
	};
	const info = function() {
		const lead = leader() ?? start;
		const nearestPoint = nearest(deck.points,lead);
		const near = nearestPoint && distance(lead,nearestPoint) < 115;
		const left = deck.foes.filter(alive).length;
		const objective = kind === 'defense' ? 'Wave ' + wave + '/2 · ' + left + ' hostile' + (left === 1 ? '' : 's') :
			kind === 'boarding' ? 'Seize the helm' : kind === 'planet' ? 'Recover drill cores · ' + (2 - deck.points.length) + '/2' :
				nearestPoint?.type === 'exit' || result === 'won' ? 'Return to the airlock' : 'Take the flight recorder';
		const hint = result ? (result === 'lost' ? 'Squad down' : 'Secured') : near ? 'Hold Use · ' + Math.floor(nearestPoint.progress * 100) + '%' :
			kind === 'defense' ? 'Strafe to dodge · Hold Fire' : left ? 'Gold marks the goal · Hold Fire' : 'Move to gold · Hold Use';
		const title = names[kind][danger-1] ?? names[kind][0] ?? 'Away team';
		return { title, objective, hint, result: followThrough > 0 ? null : result };
	};
	return {
		step, info,
		aim(x: number, y: number) { pointer = { x, y, expires: deck.time + .8 }; },
		draw(renderer: WebGLRenderer) {
			view ??= createDeck(deck);
			view.draw(renderer, focus, leader());
		},
		dispose() { view?.dispose(); view = undefined; },
	};
};
