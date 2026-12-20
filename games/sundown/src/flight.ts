import ECSpresso from 'ecspresso';
import { enemies, enemy, fire, gunnery, type Sound } from './combat';
import { heading, near, raider } from './frontier';
import { clamp, distance, frame, point, relative, skill, tell, wrap, type Point, type Ship, type World } from './model';

export type Helm = { yaw: number; thrust: number; lift: number; fire: boolean };
export const stop = function (w: World) {
	w.throttle = w.spool = 0;
	w.boost = w.pilot = false;
};
export const course = function (w: World, id: number) {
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
	if (w.pilot && (yaw || climb || control.thrust)) w.pilot = w.boost = false;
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
		if (r < finish || ('kind' in nav && nav.kind !== 'cache' && near(w, nav) && Math.abs(p.speed) < 32)) {
			stop(w);
			if ('faction' in nav && !p.charge && !p.salvo) p.target = nav.id;
			cue('select');
			tell(w, 'On station · ' + nav.name, 3);
		}
	}
	if (w.boost && (w.throttle < 0.1 || p.charge || !w.power[2])) w.boost = false;
	if (w.boost && w.spool === 0) cue('jump');
	w.spool = approach(w.spool, w.boost ? 1 : 0, dt / 2.8);
	const drive = (0.48 + 0.26 * w.power[2]) * (w.captain.kits.includes(3) ? 1.2 : 1);
	const speed = frame(p).speed * drive + w.spool * w.spool * 245;
	const turn = (((0.19 + 0.009 * skill(w, 4)) * Math.sqrt(drive)) / p.size) * (1 - w.spool * 0.52);
	move(p, dt, yaw, w.throttle, climb, speed, turn);
	const r = Math.hypot(p.x, p.z);
	if (r > 12300 && !w.pilot) {
		const port = w.sites.filter(s => s.kind === 'port').sort((a, b) => distance(p, a) - distance(p, b))[0];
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
const traffic = function (w: World, dt: number, cue: Sound) {
	const p = w.player;
	w.quiet += dt;
	for (const s of w.ships) {
		const range = distance(s, p);
		if (s.faction === 'trader') {
			const dock = w.sites[s.route];
			if (!dock) continue;
			if (distance(s, dock) < 340) s.route = (s.route + 1) % 5;
			move(s, dt, clamp(relative(s, dock), -1, 1), 1, clamp((dock.y + 100 - s.y) / 200, -1, 1), 62, 0.19);
		} else {
			const aware = range < (s.target === p.id ? 2480 : 1300) || (p.target === s.id && !!p.charge);
			if (aware) {
				if (s.target !== p.id) cue('alert');
				s.target = p.id;
				w.quiet = 0;
				const aim = relative(s, p);
				const desired = clamp(1.57 - (range - 675) * 0.002, 0.2, 2.6);
				const delta = wrap(aim - (aim > 0 ? 1 : -1) * desired);
				move(s, dt, clamp(delta * 1.6, -1, 1), 1, clamp((p.y - s.y) / 260, -1, 1), range > 920 ? 49 : 27, 0.19 / s.size);
			} else {
				s.target = -1;
				s.charge = s.salvo = 0;
				const a = w.time * 0.042 + s.id;
				const patrol = { x: s.home.x + 320 * Math.cos(a), y: s.home.y, z: s.home.z + 320 * Math.sin(a) };
				move(s, dt, clamp(relative(s, patrol), -1, 1), 1, clamp((patrol.y - s.y) / 150, -1, 1), 19, 0.16);
				for (const [i, v] of s.shields.entries()) s.shields[i] = Math.min(s.cap, v + dt * 0.9);
			}
		}
		avoid(s, p, 91 * (p.size + s.size));
		for (const d of w.sites) if (d.kind !== 'cache') avoid(s, d, d.kind === 'port' ? 205 : 130);
	}
	for (const d of w.sites) {
		if (d.kind !== 'cache') {
			avoid(p, d, d.kind === 'port' ? 215 : 140);
			continue;
		}
		if (!d.taken && distance(p, d) < 178) {
			d.taken = true;
			w.captain.cash += 115;
			tell(w, 'Lost cargo recovered · +$115');
			cue('pay');
			w.bursts.push({ ...point(d), age: 0, kind: 'loot', size: 0.65 });
		}
	}
	if (w.ships.length < 13 && (w.reinforcement -= dt) <= 0) {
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
	steer(w, dt, helm, cue);
	traffic(w, dt, cue);
	if (helm.fire) fire(w, cue);
	gunnery(w, dt, cue);
};
export const boot = async function (w: World, sound: Sound) {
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
		await ecs.setScreen('helm', {});
	} catch (err) {
		await ecs.dispose();
		throw err;
	}
	return { ecs, helm };
};
export type Screen = NonNullable<ReturnType<Awaited<ReturnType<typeof boot>>['ecs']['getCurrentScreen']>>;
