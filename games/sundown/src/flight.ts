import { marketPorts, sectorOf } from './sectors';
import { blocked } from './mounts';
import { scan, log, standing } from './story';
import { voyage, portFaction } from './livelihood';
import { driveFactor, turnFactor, combatRange } from './systems';
import ECSpresso from 'ecspresso';
import { enemies, enemy, fire, gunnery, type Sound } from './combat';
import { heading, near, raider } from './frontier';
import { clamp, distance, frame, point, relative, skill, tell, wrap, type Point, type Ship, type World } from './model';

export type Helm = { yaw: number; thrust: number; lift: number; fire: boolean };
export const stop = function (w: World) {
	w.order.time = 0;
	w.throttle = w.spool = 0;
	w.boost = w.pilot = false;
};
export const course = function (w: World, id: number) {
	if (sectorOf(id) !== w.story.sector) return;
	w.order.time = 0;
	w.nav = id;
	w.pilot = true;
};
const approach = function (a: number, b: number, delta: number) {
	return a + clamp(b - a, -delta, delta);
};
const move = function (s: Ship, dt: number, yaw: number, thrust: number, climb: number, speed: number, agility: number) {
	s.turn = approach(s.turn, yaw * agility, dt * (0.06 + agility * 0.77));
	s.yaw = wrap(s.yaw + s.turn * dt);
	s.roll += (-s.turn * 0.68 - s.roll) * (1 - Math.exp(-dt * 1.7));
	s.lift = approach(s.lift, climb * Math.min(speed * 0.78, 82), dt * 27);
	s.pitch += (clamp(s.lift / 185, -0.33, 0.33) - s.pitch) * (1 - Math.exp(-dt * 1.2));
	const brake = Math.abs(s.speed) > 105 ? 112 : 22;
	s.speed = approach(
		s.speed,
		thrust * speed,
		(dt * (Math.abs(s.speed) > Math.abs(thrust * speed) ? brake : speed > 110 ? 72 : 16)) / s.size,
	);
	s.x += dt * (Math.sin(s.yaw) * s.speed + s.drift.x);
	s.z += dt * (-Math.cos(s.yaw) * s.speed + s.drift.z);
	s.y = clamp(s.y + dt * s.lift, -650, 650);
	s.drift.x *= Math.exp(-dt * 0.6);
	s.drift.z *= Math.exp(-dt * 0.6);
};
const steer = function (w: World, dt: number, control: Helm, cue: Sound) {
	const p = w.player;
	let yaw = control.yaw,
		climb = control.lift;
	if (yaw || climb || control.thrust) {
		w.order.time = 0;
		if (w.pilot) w.pilot = w.boost = false;
	} else if (w.order.time > 0) {
		yaw = w.order.yaw;
		climb = w.order.lift;
		w.order.time = Math.max(0, w.order.time - dt);
	}
	w.throttle = clamp(w.throttle + control.thrust * dt * 0.85, -0.55, 1);
	const nav = heading(w);
	if (w.pilot && nav) {
		const r = distance(p, nav);
		const delta = relative(p, nav);
		const finish = 'kind' in nav ? (nav.kind === 'port' ? 395 : nav.kind === 'cache' ? 100 : 325) : 1020;
		const level = nav.y - p.y;
		yaw = clamp((delta - p.turn * 0.46) * 2.7, -1, 1);
		climb = clamp((level - p.lift * 0.94) / 80, -1, 1);
		w.throttle = clamp((r - finish) / 255, 0.21, 1) * clamp(Math.cos(delta) * 1.3, 0, 1);
		w.boost = r > finish + 770 && Math.abs(delta) < 0.26;
		// Keep a clear flight path between high and low rocks. The outer
		// bounds alone would treat the open gap between them as solid.
		let obstructed = false;
		let above = -Infinity,
			below = Infinity,
			nearest = Infinity;
		for (const rock of w.rocks) {
			const dx = rock.x - p.x,
				dz = rock.z - p.z;
			const safe = rock.radius + 84 * p.size;
			const along = dx * Math.sin(p.yaw) - dz * Math.cos(p.yaw);
			if (along < -safe || along > Math.min(1750, r) || Math.abs(dx * Math.cos(p.yaw) + dz * Math.sin(p.yaw)) > safe)
				continue;
			above = Math.max(above, rock.y + safe);
			below = Math.min(below, rock.y - safe);
			if (rock.y + safe > Math.min(nav.y, p.y - 40) && rock.y - safe < Math.max(nav.y, p.y + 40)) obstructed = true;
			if (p.y < rock.y + safe && p.y > rock.y - safe) nearest = Math.min(nearest, along);
		}
		if (obstructed) {
			const height = above - p.y < p.y - below ? above : below;
			climb = clamp((height - p.y - p.lift * 0.8) / 42, -1, 1);
			if (nearest < 1220) w.boost = false;
			if (nearest < 455 && Math.abs(height - p.y) > 16) w.throttle = 0;
		}
		if (Math.hypot(nav.x - p.x, nav.z - p.z) < finish * 0.6) w.throttle = 0;
		if (r < finish || ('kind' in nav && nav.kind !== 'cache' && near(w, nav) && Math.abs(p.speed) < 32)) {
			stop(w);
			if ('faction' in nav && !p.charge && !p.salvo) p.target = nav.id;
			cue('select');
			tell(w, 'On station · ' + nav.name, 3);
		}
	}
	if (w.boost && (w.throttle < 0.1 || p.charge || !w.power[2] || !w.captain.life.fuel)) w.boost = false;
	if (w.boost && w.spool === 0) cue('jump');
	w.spool = approach(w.spool, w.boost ? 1 : 0, dt / 2.8);
	const drive = (0.48 + 0.26 * w.power[2]) * (w.captain.kits.includes(3) ? 1.2 : 1);
	const speed = (frame(p).speed * drive + w.spool * w.spool * 245) * driveFactor(p);
	const turn = (((0.19 + 0.009 * skill(w, 4)) * Math.sqrt(drive)) / p.size) * (1 - w.spool * 0.52);
	move(p, dt, yaw, w.throttle, climb, speed, turn * turnFactor(p));
	const r = Math.hypot(p.x, p.z);
	if (r > 12300 && !w.pilot) {
		const port = w.localSites.filter(s => s.kind === 'port').sort((a, b) => distance(p, a) - distance(p, b))[0];
		if (port) {
			tell(w, 'Signal fading · Turn back toward ' + port.name);
			course(w, port.id);
		}
	}
};
const avoid = function (s: Ship, obstacle: Point, radius: number) {
	const gap = distance(s, obstacle);
	if (gap >= radius || gap < 0.01) return;
	const amount = (radius - gap) / gap;
	s.x += (s.x - obstacle.x) * amount;
	s.z += (s.z - obstacle.z) * amount;
	s.y = clamp(s.y + (s.y - obstacle.y) * amount, -650, 650);
};
const piracy = function (w: World, s: Ship, dt: number, cue: Sound) {
	s.delay = Math.max(0, s.delay - dt);
	const near = distance(s, w.player) < 3200;
	const raider = w.ships.find(r => r.faction === 'raider' && r.id === s.target);
	if (!raider || distance(s, raider) > 2250) {
		if (s.target !== -1) {
			s.target = -1;
			s.delay = 20;
		}
		if (!s.delay) {
			const attacker = w.ships.find(r => r.faction === 'raider' && r.target !== w.player.id && distance(r, s) < 1050);
			if (attacker) {
				s.target = attacker.id;
				s.delay = 6;
				if (near) tell(w, 'SOS · ' + s.name + ' under fire from ' + attacker.name + ' · $220');
			}
		}
		s.hp = Math.min(s.max, s.hp + dt * 2);
		return;
	}
	if (s.delay || raider.target === w.player.id || blocked(w, raider, s)) return;
	s.delay = 6;
	s.hp -= s.max * 0.24;
	if (near)
		w.bursts.push({ ...point(raider), age: 0, size: 0.5, kind: 'miss' }, { ...point(s), age: 0, size: 0.7, kind: 'hull' });
	if (s.hp > 0) return;
	if (near) {
		cue('explode');
		w.bursts.push({ ...point(s), age: 0, size: s.size, kind: 'kill' });
		tell(w, s.name + ' lost · cargo prices rising');
	}
	w.story.lost++;
	const at = s.route;
	const pressure = w.captain.life.pressure;
	for (let i = marketPorts.indexOf(at); i >= 0 && i < pressure.length; i += marketPorts.length) pressure[i] = Math.min(10, (pressure[i] ?? 0) + 2);
	if (near) standing(w, portFaction(at), -3);
	log(w, s.name + ' raided on the ' + w.sites[at]?.name + ' line. Replacement tug dispatched.');
	Object.assign(s, point(s.home));
	s.hp = s.max;
	s.target = -1;
	s.delay = 65;
};
const traffic = function (w: World, dt: number, cue: Sound) {
	const p = w.player;
	w.quiet += dt;
	for (const s of w.ships) {
		const range = distance(s, p);
		if (s.faction === 'trader') {
			piracy(w, s, dt, cue);
			const dock = w.sites[s.route];
			if (!dock) continue;
			if (distance(s, dock) < 340) {
				const ports = w.localSites.filter(d => d.kind === 'port');
				s.route = ports[(ports.indexOf(dock) + 1) % ports.length]?.id ?? s.route;
			}
			move(
				s,
				dt,
				clamp(relative(s, dock), -1, 1),
				1,
				clamp((dock.y + 100 - s.y) / 200, -1, 1),
				s.target >= 0 ? 16 : 62,
				0.19,
			);
		} else {
			const aware = range < (s.target === p.id ? 2480 : 1300) || (p.target === s.id && !!p.charge);
			if (aware) {
				if (s.target !== p.id) cue('alert');
				s.target = p.id;
				w.quiet = 0;
				const aim = relative(s, p);
				const desired = clamp(1.57 - (range - combatRange(s)) * 0.002, 0.2, 2.6);
				const delta = wrap(aim - (aim > 0 ? 1 : -1) * desired);
				move(
					s,
					dt,
					clamp(delta * 1.6, -1, 1),
					range > 1450 && Math.cos(aim) < 0 ? -0.55 : 1,
					clamp((p.y - s.y) / 260, -1, 1),
					(range > 920 ? 49 : 27) * driveFactor(s),
					(0.19 * turnFactor(s)) / s.size,
				);
			} else {
				s.target = -1;
				s.charge = s.salvo = 0;
				const a = w.time * 0.042 + s.id;
				const patrol = { x: s.home.x + 320 * Math.cos(a), y: s.home.y, z: s.home.z + 320 * Math.sin(a) };
				move(
					s,
					dt,
					clamp(relative(s, patrol), -1, 1),
					1,
					clamp((patrol.y - s.y) / 150, -1, 1),
					19 * driveFactor(s),
					0.16 * turnFactor(s),
				);
			}
		}
		for (const rock of w.rocks) avoid(s, rock, rock.radius + 65 * s.size);
		avoid(s, p, 91 * (p.size + s.size));
		for (const d of w.localSites) if (d.kind !== 'cache') avoid(s, d, d.kind === 'port' ? 205 : 130);
	}
	for (const rock of w.rocks) {
		const radius = rock.radius + 65 * p.size;
		const gap = distance(p, rock);
		if (gap > radius + 450) continue;
		if (gap < radius) {
			avoid(p, rock, radius);
			if (Math.abs(p.speed) > 95) {
				p.hp = Math.max(1, p.hp - 12);
				w.shake = 2;
				w.bursts.push({ ...point(p), kind: 'hull', size: 1, age: 0 });
				p.speed = 20;
				stop(w);
				cue('hit');
				tell(w, 'Rock strike · 12 armor lost');
			}
		} else if (w.boost && Math.abs(relative(p, rock)) < 0.44 && Math.abs(rock.y - p.y) < radius)
			tell(w, 'Rock ahead · Brake or climb', 1);
	}
	for (const d of w.localSites) {
		if (d.kind !== 'cache') {
			avoid(p, d, d.kind === 'port' ? 215 : 140);
			continue;
		}
		if (!d.taken && distance(p, d) < 178) {
			d.taken = true;
			w.captain.cash += 115;
			w.captain.life.fuel = Math.min(100, w.captain.life.fuel + 6);
			if (w.nav === d.id) {
				const target = w.captain.contract?.target;
				w.nav = target !== undefined && sectorOf(target) === w.story.sector ? target : w.captain.port;
				stop(w);
			}
			const extra = d.id === 12 ? 6 : d.id === 15 ? 24 : 0;
			if (d.id === 12) w.captain.life.supplies = Math.min(24, w.captain.life.supplies + extra);
			if (d.id === 15) w.captain.life.fuel = Math.min(100, w.captain.life.fuel + extra);
			const count = w.localSites.filter(s => s.taken).length;
			const total = w.story.sector === 'Rim' ? 10 : 3;
			const bonus = count === total ? (total === 10 ? 850 : 450) : count % 3 === 0 ? 225 : 0;
			w.captain.cash += bonus;
			const text = d.name + ' · ' + count + '/' + total + ' bonds · +$' + (115 + bonus);
			if (bonus) standing(w, 2, 10);
			log(w, text);
			tell(w, text);
			cue('pay');
			w.bursts.push({ ...point(d), age: 0, kind: 'loot', size: 0.65 });
		}
	}
	if (w.story.sector === 'Rim' && w.ships.length < 13 && (w.reinforcement -= dt) <= 0) {
		const n = w.serial++;
		const replacement = raider(n % 10, n);
		if (distance(p, replacement) > 2600 && !w.ships.some(s => distance(s.home, replacement.home) < 100)) {
			replacement.name += ' gang';
			w.ships.push(replacement);
			w.reinforcement = 75;
		} else w.reinforcement = 1;
	}
	const t = enemy(w);
	if (!t || distance(p, t) > 2650) {
		p.target = enemies(w)[0]?.id ?? -1;
		p.charge = p.salvo = 0;
	} else if (!p.charge && !p.salvo && !w.pinned && distance(p, t) > 1450 && w.quiet === 0) {
		p.target = enemies(w)[0]?.id ?? -1;
	}
};
export const simulate = function (w: World, helm: Helm, dt: number, cue: Sound) {
	if (!w.player.hp || w.invasion) return;
	w.time += dt;
	w.pulse = Math.max(0, w.pulse - dt);
	steer(w, dt, helm, cue);
	traffic(w, dt, cue);
	scan(w);
	voyage(w, dt);
	if (helm.fire) fire(w, cue);
	gunnery(w, dt, cue);
};
export const boot = async function (w: World, sound: Sound, initial: 'helm' | 'title' = 'helm') {
	const helm: Helm = { yaw: 0, thrust: 0, lift: 0, fire: false };
	const blank = {
		initialState: function () {
			return {};
		},
	};
	const ecs = ECSpresso.create()
		.withResource('sector', w)
		.withResource('helm', helm)
		.withScreens(s =>
			s
				.add('helm', blank)
				.add('title', blank)
				.add('files', blank)
				.add('confirm', blank)
				.add('intro', blank)
				.add('wire', blank)
				.add('credits', blank)
				.add('radio', blank)
				.add('orders', blank)
				.add('journal', blank)
				.add('port', blank)
				.add('nav', blank)
				.add('pause', blank)
				.add('team', blank)
				.add('away', blank)
				.add('lost', blank)
				.add('deed', blank)
				.add('settings', blank)
				.add('guide', blank),
		)
		.withFixedTimestep(1 / 60)
		.build();
	ecs
		.addSystem('sail and engage')
		.inPhase('fixedUpdate')
		.inScreens(['helm'])
		.withResources(['sector', 'helm'])
		.setProcess(function ({ resources, dt }) {
			simulate(resources.sector, resources.helm, dt, sound);
		});
	try {
		await ecs.initialize();
		await ecs.setScreen(initial, {});
	} catch (err) {
		await ecs.dispose();
		throw err;
	}
	return { ecs, helm };
};
export type Screen = NonNullable<ReturnType<Awaited<ReturnType<typeof boot>>['ecs']['getCurrentScreen']>>;
