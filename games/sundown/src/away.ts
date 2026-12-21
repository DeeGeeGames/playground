import type { WebGLRenderer } from 'three';
import type { Cue } from './audio';
import { clamp, crewDefs, level, wrap, type Crew } from './model';
import { createDeck } from './away-view';
import { dispatchSite, gearOptions, planRoom, type Field } from './away-sites';
export { briefing, gearOptions } from './away-sites';

export type Mission = 'planet' | 'wreck' | 'boarding' | 'defense';
export type Spot = { x: number; z: number };
export type Wall = Spot & { radius: number };
export type Pawn = Spot & {
	role: 'hand' | 'gunner' | 'warden' | 'blade' | 'survivor';
	hand?: Crew;
	hp: number;
	max: number;
	color: string;
	heading: number;
	turnTo: number;
	stride: number;
	moving: number;
	facing: number;
	reload: number;
	salvos: number;
	hit: number;
	kick: number;
	aim: number;
	lock: Spot;
	down: number;
	stun: number;
};
export type Bolt = Spot & { dx: number; dz: number; damage: number; ally: boolean; life: number };
export type Flash = Spot & { age: number; color: string; scale: number };
export type Beacon = Spot & {
	type: 'case' | 'helm' | 'exit';
	job: 'goal' | 'door' | 'exit' | 'bypass' | 'rescue' | 'cash';
	progress: number;
	label: string;
	relay?: 'guarded' | 'vacant' | 'contested';
};
export type Deck = {
	kind: Mission;
	field: Field;
	final: boolean;
	danger: number;
	squad: Pawn[];
	foes: Pawn[];
	walls: Wall[];
	flares: Flash[];
	bolts: Bolt[];
	points: Beacon[];
	kits: Spot[];
	time: number;
	vents: (Wall & { until: number })[];
	mines: Spot[];
	shield: number;
	target: Pawn | undefined;
	survivor?: Pawn;
};
type Command = 'switch' | 'track' | 'brace' | 'rise' | 'sink';
type MissionOptions = { siteId: number; gear: number; seed: number; choice?: number };
const start = { x: 0, z: 530 };
const distance = function (a: Spot, b: Spot) {
	return Math.hypot(a.x - b.x, a.z - b.z);
};
const facing = function (a: Spot, b: Spot) {
	return Math.atan2(b.x - a.x, b.z - a.z);
};
const alive = function (p: Pawn) {
	return p.hp > 0;
};
const pawn = function (at: Spot, role: Pawn['role'], max: number, hand?: Crew): Pawn {
	return {
		...at,
		role,
		max,
		hp: hand?.hp ?? max,
		color: hand ? (crewDefs[hand.id]?.color ?? '#c8fffc') : '#ff4937',
		...(hand ? { hand } : {}),
		heading: hand ? Math.PI : 0,
		turnTo: hand ? Math.PI : 0,
		stride: 0,
		moving: 0,
		facing: 0,
		reload: 0.4,
		salvos: 0,
		hit: 0,
		kick: 0,
		aim: 0,
		lock: at,
		down: 0,
		stun: 0,
	};
};
const nearest = function <T extends Spot>(choices: T[], origin: Spot) {
	let best: T | undefined;
	for (const point of choices) {
		if (!best || distance(point, origin) < distance(best, origin)) best = point;
	}
	return best;
};
const touches = function (a: Spot, b: Spot, at: Spot, radius: number) {
	const dx = b.x - a.x,
		dz = b.z - a.z;
	const t = clamp(((at.x - a.x) * dx + (at.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
	return Math.hypot(a.x + t * dx - at.x, a.z + t * dz - at.z) < radius;
};

export const createAway = function (
	kind: Mission,
	team: Crew[],
	difficulty: number,
	cue: (name: Cue) => void,
	options?: MissionOptions,
) {
	const danger = clamp(difficulty, 1, 4);
	const siteId = options?.siteId ?? danger + (kind === 'planet' ? 4 : 7);
	const story = dispatchSite(kind, siteId, options?.choice);
	const seed = (options?.seed ?? 0) + siteId * 13;
	const gear = gearOptions[options?.gear ?? 0] ?? gearOptions[0];
	const squad = team.map((member, i) =>
		pawn({ x: i === 0 ? 0 : i === 1 ? -114 : 114, z: start.z + (i ? 81 : 0) }, 'hand', 100, member),
	);
	let room = planRoom(story, seed, false, false);
	const deck: Deck = {
		kind,
		danger,
		field: story.field,
		final: false,
		squad,
		walls: room.walls,
		time: 0,
		foes: [],
		flares: [],
		bolts: [],
		points: room.goals,
		kits: [room.kit],
		vents: [],
		mines: [],
		shield: 0,
		target: undefined,
	};
	let view: ReturnType<typeof createDeck> | undefined;
	let result: 'won' | 'lost' | null = squad.some(alive) ? null : 'lost';
	let followThrough = 0;
	let transfer = 0;
	let quiet = false;
	let secured = false;
	let counterattack = false;
	let report = '';
	let bonus = 0,
		loyalty = 0;
	let formation: 'Trail' | 'Spread' | 'Hold' = 'Trail';
	let charges = gear === gearOptions[1] ? 2 : 1;
	let commander = squad.find(alive);
	const leader = function () {
		if (!commander || !alive(commander)) commander = squad.find(alive);
		return commander;
	};
	const allies = function () {
		return deck.survivor ? [...squad, deck.survivor] : squad;
	};
	const focus = { ...start };
	let pointer: { x: number; y: number; expires: number } | undefined;
	let toast = '',
		expiry = 0;
	const notify = function (text: string) {
		toast = text;
		expiry = deck.time + 2.5;
	};
	const training = function (h: Crew) {
		return h.perk === 1 ? 1.5 : 1;
	};
	const role = function (id: number) {
		const hand = team.find(h => h.id === id && h.hp > 0);
		return hand ? training(hand) : 0;
	};
	const spawn = function (x: number, z: number, role: 'blade' | 'warden' | 'gunner') {
		const hp = (role === 'warden' ? 112 : role === 'gunner' ? 54 : 34) + danger * 7;
		const foe = pawn({ x: x * room.sign, z }, role, hp);
		foe.reload += (deck.foes.length % 3) * 0.27;
		deck.foes.push(foe);
	};
	const patrol = function () {
		spawn(-418, -164, 'gunner');
		spawn(535, -265, 'blade');
		if (deck.final || danger > 1 || kind === 'defense')
			spawn(-31, -526, deck.final && story.work === 'secure' ? 'warden' : 'gunner');
		if (danger > 2 || (deck.final && !quiet && danger > 1)) spawn(-652, -511, 'blade');
		if (danger >= 4) spawn(684, -546, deck.final ? 'warden' : 'gunner');
	};
	patrol();
	const flash = function (at: Spot, color: string, scale = 1) {
		deck.flares.push({ x: at.x, z: at.z, age: 0, color, scale });
	};
	const clear = function (a: Spot, b: Spot) {
		return !deck.walls.some(w => touches(a, b, w, w.radius));
	};
	const hurt = function (p: Pawn, damage: number) {
		if ((p.hand || p === deck.survivor) && deck.shield > 0) {
			flash(p, '#7bffec');
			return;
		}
		p.hp = Math.max(0, p.hp - Math.round(damage * (p.hand?.perk === 2 ? 0.8 : 1)));
		if (p.hand) p.hand.hp = p.hp;
		p.hit = 0.21;
		flash(p, p.hand ? '#ff5830' : '#ffbb50', p.hp ? 1 : 1.8);
		if (p.hand || !p.hp) cue('hit');
		if (p === deck.survivor && !p.hp) {
			loyalty = 0;
			report = 'Survivor lost';
			notify('Survivor lost · Fall back');
			cue('alert');
		}
	};
	const walk = function (p: Pawn, dx: number, dz: number) {
		const prev = { x: p.x, z: p.z };
		p.x = clamp(p.x + dx, -785, 785);
		p.z = clamp(p.z + dz, -685, 685);
		for (const wall of deck.walls) {
			const d = distance(p, wall),
				limit = wall.radius + 26;
			if (d >= limit) continue;
			const theta = facing(wall, p);
			p.x = wall.x + Math.sin(theta) * limit;
			p.z = wall.z + Math.cos(theta) * limit;
		}
		for (const item of deck.points) {
			if (item.type === 'exit' || distance(p, item) > 55) continue;
			const theta = facing(item, p);
			p.x = item.x + Math.sin(theta) * 55;
			p.z = item.z + Math.cos(theta) * 55;
		}
		const travel = distance(p, prev);
		if (travel > 0.01) {
			p.stride += travel / 18;
			p.moving = 1;
			p.facing = facing(prev, p);
		}
	};
	// Follow the nearer tangent around the first crate across the path.
	const follow = function (p: Pawn, goal: Spot, step: number) {
		const wall = nearest(
			deck.walls.filter(w => touches(p, goal, w, w.radius + 25)),
			p,
		);
		let a = facing(p, goal);
		if (wall) {
			const toWall = facing(p, wall);
			const turn = Math.asin(Math.min(1, (wall.radius + 27) / distance(p, wall)));
			a = toWall + (wrap(a - toWall) > 0 ? 1 : -1) * (turn + 0.09);
		}
		walk(p, Math.sin(a) * step, Math.cos(a) * step);
	};
	const shoot = function (p: Pawn, target: Spot) {
		const a = facing(p, target);
		const dx = Math.sin(a),
			dz = Math.cos(a);
		const speed = p.hand ? 1490 : 550;
		const damage = p.hand
			? 12 + 3 * level(p.hand) + (p.hand.id === 3 ? 10 * training(p.hand) : 0)
			: (p.role === 'warden' ? 20 : 11) + danger * 2;
		p.turnTo = a;
		p.kick = 0.16;
		p.salvos++;
		p.reload = p.hand ? 0.52 - (p.hand.id === 0 ? 0.11 * training(p.hand) : 0) : p.role === 'warden' ? 0.66 : 1.05;
		const offset = Math.min(45, distance(p, target));
		const at = { x: p.x + dx * offset, z: p.z + dz * offset };
		flash(at, p.hand ? '#61fcfb' : '#ff733e', 0.74);
		deck.bolts.push({ ...at, dx: dx * speed, dz: dz * speed, damage, ally: !!p.hand, life: 820 / speed });
		cue('shot');
	};
	const fly = function (b: Bolt, dt: number) {
		const end = { x: b.x + b.dx * dt, z: b.z + b.dz * dt };
		if (!clear(b, end)) {
			flash(end, '#fdae63', 0.69);
			return false;
		}
		const struck = (b.ally ? deck.foes : allies()).find(p => alive(p) && touches(b, end, p, 32));
		if (struck) {
			hurt(struck, b.damage);
			return false;
		}
		b.x = end.x;
		b.z = end.z;
		b.life -= dt;
		return b.life > 0;
	};
	const attack = function (p: Pawn, dt: number) {
		const target = nearest(allies().filter(alive), p);
		if (!target) return;
		const knife = p.role === 'blade';
		if (p.aim > 0) {
			p.aim = Math.max(0, p.aim - dt);
			if (p.aim > 0) return;
			if (knife) {
				p.kick = 0.22;
				if (distance(p, target) < 96 && clear(p, target)) hurt(target, 17 + danger * 3);
				p.reload = 0.87;
			} else shoot(p, p.lock);
		}
		// Rifle crews open with a long warning shot, then close into return fire.
		const reach = knife ? 68 : p.role === 'warden' ? 665 : p.salvos ? 452 : 589;
		if (distance(p, target) > reach || !clear(p, target)) {
			follow(p, target, dt * (knife ? 187 : 115));
			p.turnTo = p.facing;
			return;
		}
		p.turnTo = facing(p, target);
		if (p.reload <= 0) {
			p.aim = knife ? 0.36 : p.role === 'warden' ? 0.86 : 0.53;
			p.lock = { x: target.x, z: target.z };
		}
	};
	const heal = function (amount: number, revive = false) {
		if (deck.survivor && alive(deck.survivor)) deck.survivor.hp = Math.min(deck.survivor.max, deck.survivor.hp + amount);
		for (const p of squad) {
			if (!p.hand) continue;
			if (!alive(p)) {
				if (!revive) continue;
				p.hp = 25;
				p.down = 0;
				revive = false;
			} else p.hp = Math.min(100, p.hp + amount);
			p.hand.hp = p.hp;
			flash(p, '#6eff90');
		}
	};
	const command = function (cmd: Command) {
		const lead = leader();
		if (!lead || result || transfer > 0) return;
		const active = squad.filter(alive);
		if (cmd === 'switch') {
			commander = active[(active.indexOf(lead) + 1) % active.length];
			notify(active.length > 1 ? 'Point · ' + (crewDefs[commander?.hand?.id ?? -1]?.name ?? 'Crew') : 'Last hand standing');
		} else if (cmd === 'track') {
			formation = formation === 'Trail' ? 'Spread' : formation === 'Spread' ? 'Hold' : 'Trail';
			notify(
				formation === 'Hold'
					? 'Hold position · Fire on command'
					: formation === 'Spread'
						? 'Fan out for crossfire'
						: 'Follow the leader',
			);
		} else if (cmd === 'brace') {
			if (!charges || (gear === gearOptions[0] && !allies().some(h => h.hp < 100 && (h !== deck.survivor || h.hp > 0)))) {
				notify(!charges ? 'Pack empty' : 'Crew at full health');
				return cue('deny');
			}
			charges--;
			if (gear === gearOptions[0]) {
				heal(40 + Math.round(16 * role(2)), true);
				notify('Trauma kit · Team treated');
				return cue('pay');
			}
			if (gear === gearOptions[1]) {
				deck.mines.push({ x: lead.x, z: lead.z });
				notify('Mine armed · Draw them in');
			} else {
				deck.shield = 8;
				notify('Bulwark · Squad protected');
			}
			return cue('shield');
		} else {
			const targets = deck.foes.filter(alive).sort((a, b) => a.x - b.x);
			const index = deck.target ? targets.indexOf(deck.target) : -1;
			deck.target = targets[(index + (cmd === 'rise' ? 1 : -1) + targets.length + 1) % (targets.length + 1)];
			pointer = undefined;
			notify(deck.target ? 'Focus fire · ' + deck.target.role : 'Focus · Nearest hostile');
		}
		cue('select');
	};
	const move = function (dt: number, x: number, y: number, fire: boolean, using: boolean) {
		const lead = leader();
		if (!lead) return;
		const speed = ((fire ? 146 : 216) * (1 + role(4) * 0.14) * dt) / Math.max(1, Math.hypot(x, y));
		walk(lead, x * speed, y * speed);
		let wing = -1;
		if (deck.target && !alive(deck.target)) deck.target = undefined;
		const survivor = deck.survivor;
		if (survivor && alive(survivor) && distance(survivor, lead) > 88) {
			follow(survivor, lead, 235 * dt);
			survivor.turnTo = survivor.facing;
		}
		for (const p of squad.filter(alive)) {
			if (p !== lead && formation !== 'Hold') {
				const slot = {
					x: clamp(lead.x + wing * (formation === 'Spread' ? 205 : 96), -780, 780),
					z: clamp(lead.z + (formation === 'Spread' ? -14 : 81), -680, 680),
				};
				wing = 1;
				const goal = clear(lead, slot) && !deck.walls.some(w => distance(w, slot) < w.radius + 26) ? slot : lead;
				if (distance(p, goal) > (goal === lead ? 74 : 10)) follow(p, goal, 275 * dt);
			}
			const targets = deck.foes.filter(f => alive(f) && distance(f, p) < 553 && clear(p, f));
			const selected = pointer && pointer.expires > deck.time && view ? view.pick(pointer, targets) : undefined;
			const aim = selected ?? (deck.target && targets.includes(deck.target) ? deck.target : nearest(targets, p));
			const busy = p === lead && using && deck.points.some(t => distance(t, p) < 115 && !t.relay && !blocked(t));
			if (fire && aim && !busy) {
				p.turnTo = facing(p, aim);
				if (p.reload <= 0 && Math.abs(wrap(p.turnTo - p.heading)) < 0.16) shoot(p, aim);
			} else if (p.moving > 0.1) p.turnTo = p.facing;
		}
	};
	const hazards = function (dt: number) {
		for (const vent of deck.vents) {
			vent.until -= dt;
			if (vent.until > 0) continue;
			vent.until += 4.8;
			flash(vent, '#ff6840', 3.2);
			for (const p of [...allies(), ...deck.foes]) if (alive(p) && distance(vent, p) < vent.radius) hurt(p, 16 + danger * 2);
		}
		deck.mines = deck.mines.filter(mine => {
			if (!deck.foes.some(p => alive(p) && distance(mine, p) < 138)) return true;
			for (const p of deck.foes)
				if (alive(p) && distance(p, mine) < 243) {
					hurt(p, 83);
					p.aim = 0;
					p.stun = 3;
				}
			flash(mine, '#7bfffc', 3.2);
			cue('plasma');
			return false;
		});
	};
	const enter = function () {
		view?.dispose();
		view = undefined;
		deck.final = true;
		room = planRoom(story, seed, true, quiet);
		deck.walls = room.walls;
		deck.points = room.goals;
		deck.kits = [room.kit];
		deck.vents = room.vents;
		deck.foes = [];
		deck.bolts = [];
		deck.flares = [];
		deck.mines = [];
		deck.target = undefined;
		pointer = undefined;
		for (const [i, p] of squad.entries()) {
			p.x = i === 0 ? 0 : i === 1 ? -114 : 114;
			p.z = start.z + (i ? 81 : 0);
			p.heading = p.turnTo = Math.PI;
			p.moving = 0;
		}
		formation = 'Trail';
		Object.assign(focus, start);
		patrol();
		notify(quiet ? 'Bypass active · No traps' : 'Red circles erupt · Stay clear');
		cue('jump');
	};
	const rally = function () {
		if (counterattack) return;
		counterattack = true;
		// The jailers rush the relay. The paymaster's guard fights from range.
		if (story.work === 'relay') spawn(682, -114, 'blade');
		else spawn(0, -548, deck.field === 'payroll' ? 'warden' : 'gunner');
		if (!quiet) {
			spawn(672, 423, 'blade');
			if (danger >= 2) spawn(-578, 443, 'gunner');
			if (danger >= 3) spawn(360, -546, 'blade');
		}
		notify('Ambush · Keep moving');
		cue('breach');
	};
	const defend = function (item: Beacon) {
		return deck.final && story.work === 'defend' && item.job === 'goal';
	};
	const blocked = function (item: Beacon) {
		return item.job === 'goal' && (deck.final ? story.work === 'secure' : kind === 'defense') && deck.foes.some(alive);
	};
	const haul = function () {
		return Math.round((56 + danger * 28) * (1 + role(5) * 0.25));
	};
	const complete = function (point: Beacon) {
		if (deck.final && story.work === 'relay' && point.job === 'goal' && !point.relay) {
			point.relay = 'guarded';
			point.progress = 0;
			rally();
			return;
		}
		flash(point, '#ffca51', 1.8);
		cue('pay');
		deck.points = deck.points.filter(p => p !== point);
		switch (point.job) {
			case 'bypass':
				quiet = true;
				notify('Traps offline · Patrols thinned');
				break;
			case 'door':
				transfer = 0.7;
				break;
			case 'rescue':
			case 'cash':
				deck.points = [room.door];
				// A detour buys credits or trust, but draws pursuit to the landing pad.
				if (point.job === 'rescue') {
					deck.survivor = pawn({ x: point.x, z: point.z }, 'survivor', 100);
					loyalty = 8;
					report = 'Survivor aboard';
					notify('Escort the survivor to gold');
				} else {
					bonus = haul();
					report = 'Cache recovered';
					notify('Cache +$' + bonus + ' · Get out');
				}
				spawn(42, 331, point.job === 'rescue' ? 'gunner' : 'blade');
				if (!quiet && danger > 1) spawn(point.job === 'rescue' ? 490 : -490, 530, 'gunner');
				if (!quiet && danger > 2) spawn(-48, -482, 'blade');
				cue('breach');
				break;
			case 'exit':
				result = 'won';
				break;
			case 'goal':
				if (!deck.final) {
					deck.points.push(room.door);
					notify(quiet ? 'Passage open' : 'Passage open · Cyan bypass optional');
					break;
				}
				if (deck.points.some(p => p.job === 'goal')) {
					rally();
					break;
				}
				if (story.work === 'escape') rally();
				secured = true;
				deck.points = [room.door, ...room.extras];
				break;
		}
	};
	const use = function (dt: number, interact: boolean) {
		const lead = leader();
		if (!lead) {
			result = 'lost';
			return;
		}
		const kit = deck.kits.find(k => distance(lead, k) < 87);
		if (kit && allies().some(p => alive(p) && p.hp < p.max)) {
			deck.kits = deck.kits.filter(k => k !== kit);
			heal(23 + Math.round(14 * role(2)));
			cue('pay');
		}
		for (const point of deck.points) {
			const near = distance(lead, point) < 115;
			if (point.relay) {
				const guarded = squad.some(p => alive(p) && distance(p, point) < 180);
				const contested = deck.foes.some(p => alive(p) && distance(p, point) < 180);
				point.relay = contested ? 'contested' : guarded ? 'guarded' : 'vacant';
				if (point.relay === 'guarded') point.progress += dt / 7.5;
			} else if (near && interact && !blocked(point)) {
				if (defend(point)) rally();
				const duration = defend(point) ? 6.6 : point.type === 'exit' ? 1 : point.type === 'helm' ? 2.3 : 1.5;
				point.progress += (dt * (1 + role(1) * 0.3)) / duration;
			} else point.progress = Math.max(0, point.progress - dt * (defend(point) ? 0.065 : 0.32));
			if (point.progress >= 1) return complete(point);
		}
	};
	// Keep advancing attackers from overlapping their targets or each other.
	const separate = function () {
		const units = [...allies(), ...deck.foes].filter(alive);
		for (const [i, p] of units.entries()) {
			for (const q of units.slice(i + 1)) {
				const gap = 59 - distance(p, q);
				if (gap <= 0) continue;
				const a = facing(p, q);
				walk(q, Math.sin(a) * gap, Math.cos(a) * gap);
			}
		}
	};
	const step = function (dt: number, x: number, y: number, fire: boolean, interact: boolean) {
		if (result && followThrough <= 0) return;
		deck.time += dt;
		if (transfer > 0) {
			transfer = Math.max(0, transfer - dt);
			if (!transfer) enter();
			return;
		}
		deck.shield = Math.max(0, deck.shield - dt);
		for (const p of [...allies(), ...deck.foes]) {
			p.stun = Math.max(0, p.stun - dt);
			p.hit = Math.max(0, p.hit - dt);
			p.kick = Math.max(0, p.kick - dt);
			p.moving = Math.max(0, p.moving - dt * 7);
			p.reload -= dt;
			if (!alive(p)) p.down += dt;
		}
		deck.flares = deck.flares.filter(f => (f.age += dt) < 0.31);
		if (result) {
			followThrough -= dt;
			return;
		}
		move(dt, x, y, fire, interact);
		hazards(dt);
		for (const foe of deck.foes.filter(alive)) if (!foe.stun) attack(foe, dt);
		separate();
		for (const p of [...allies(), ...deck.foes]) {
			p.heading += clamp(wrap(p.turnTo - p.heading), -dt * 15, dt * 15);
		}
		deck.bolts = deck.bolts.filter(b => fly(b, dt));
		use(dt, interact);
		if (result) {
			deck.bolts = [];
			for (const p of deck.foes) p.aim = 0;
			followThrough = 0.56;
		}
		const lead = leader();
		if (lead) {
			const ease = 1 - Math.exp(-dt * 13);
			focus.x += (lead.x - focus.x) * ease;
			focus.z += (lead.z - focus.z) * ease;
		}
	};
	const hintFor = function (main: Beacon | undefined, activity: Beacon | undefined) {
		if (result === 'lost') return 'Crew incapacitated';
		if (result === 'won') return report || 'Returning to the ship';
		if (main?.relay === 'vacant') return 'Keep one crew member in the ring';
		if (main?.relay === 'contested') return 'Clear the ring of guards';
		if (main?.relay === 'guarded') return 'Hold the ring · Keep firing';
		if (activity) {
			if (activity.job === 'cash') return 'Ambush · +$' + haul();
			if (activity.job === 'rescue') return 'Escort · +8 loyalty';
			if (activity.job === 'bypass') return 'Disable traps & thin patrols';
			if (defend(activity)) return 'Hold Use · Your squad can fire';
			return 'Hold Use';
		}
		if (expiry > deck.time) return toast;
		if (main && blocked(main)) return 'Dodge red sight lines · Hold Fire';
		if (!deck.final) return quiet ? 'Gold · Mission' : 'Cyan · Disable traps & thin patrols';
		if (loyalty) return 'Escort the survivor to gold';
		if (report) return report;
		if (secured)
			return room.sign === 1 ? '← Escort +8 loyalty · $' + haul() + ' →' : '← $' + haul() + ' · Escort +8 loyalty →';
		return quiet ? 'Move to gold · Hold Use' : 'Stay clear of red circles';
	};
	const info = function () {
		const lead = leader();
		const origin = lead ?? start;
		const point = nearest(deck.points, origin);
		const near = point && distance(origin, point) < 115 ? point : undefined;
		const main = nearest(
			deck.points.filter(p => p.job === 'goal' || p.job === 'door' || p.job === 'exit'),
			origin,
		);
		const count = deck.foes.filter(alive).length;
		const guard = main && blocked(main);
		const progress = deck.final && !secured && story.work === 'sweep' ? ' · ' + (2 - deck.points.length) + '/2' : '';
		let objective = (main?.label ?? 'Entering ' + story.rooms[1]) + progress;
		if (main?.relay) objective = (deck.field === 'bells' ? 'On air · ' : 'Prison uplink · ') + Math.floor(main.progress * 100) + '%';
		if (guard) objective = 'Clear hostiles · ' + count;
		if (result) objective = result === 'won' ? 'Secured' : 'Squad down';
		const activity = near && !result && !transfer && !near.relay && !blocked(near) ? near : undefined;
		const hint = hintFor(main, activity);
		return {
			title: story.title,
			room: story.rooms[deck.final ? 1 : 0],
			final: deck.final,
			transfer,
			objective,
			hint,
			action: activity?.label ?? '',
			progress: activity?.progress ?? 0,
			lead: lead?.hand?.id,
			count,
			formation,
			target: deck.target?.role,
			gear: gear.name,
			charges,
			shield: deck.shield,
			report,
			bonus,
			loyalty,
			result: followThrough > 0 ? null : result,
			x: origin.x,
			z: origin.z,
			points: deck.points,
			walls: deck.walls,
			vents: deck.vents,
			allies: allies().filter(alive),
			threats: deck.foes.filter(alive),
			kits: deck.kits,
			focus: deck.target,
		};
	};
	return {
		step,
		info,
		command,
		aim(x: number, y: number) {
			pointer = { x, y, expires: deck.time + 0.8 };
		},
		draw(renderer: WebGLRenderer) {
			view ??= createDeck(deck);
			view.draw(renderer, focus, leader());
		},
		dispose() {
			view?.dispose();
			view = undefined;
		},
	};
};
