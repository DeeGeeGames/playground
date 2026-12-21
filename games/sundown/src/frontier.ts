import { outerRaiders, outerSites, outerTraders, sectorOf } from './sectors';
import { freshSystems, resetSystems } from './systems';
import { freshLife, freeHold, afterWork, onTow, releaseFavor, portFaction } from './livelihood';
import { freshStory, belt, record, ready, objective, standing, log } from './story';
import {
	clamp,
	crewDefs,
	distance,
	frame,
	hulls,
	level,
	point,
	skill,
	tell,
	weapons,
	type Crew,
	type Job,
	type Point,
	type Ship,
	type Site,
	type World,
} from './model';

const landmarks = [
	[
		'port',
		'Copperhead',
		-550,
		0,
		-1100,
		0xffa449,
		1,
		'A cattle exchange bolted to a spent booster. The drovers pay in cash.',
	],
	['port', 'Last Water', 3400, 265, -3450, 0x54ebd9, 1, 'Every family here owns a share in the condenser.'],
	['port', 'Lantern', 6800, -200, 3670, 0xff8066, 2, 'A relay town that stayed lit after the post stopped coming.'],
	['port', 'Nine Irons', -4770, 180, 3780, 0xffb452, 2, 'The rail crews bought the mine. They still owe for the air.'],
	['port', 'Saint Agnes', -8130, -300, -4200, 0x87ccff, 3, 'Runaway miners built the free clinic inside a rusted ore mill.'],
	['planet', 'Red Bluff', -2300, 0, -4500, 0xe25d2e, 1, 'A landslide uncovered the old survey vault.'],
	['planet', 'Glass Prairie', 4900, 300, 6860, 0x36bdc0, 2, 'Raiders camp beside the cracked solar furnaces.'],
	['planet', 'Brimstone', -8050, -230, 2080, 0xffae45, 3, 'The last prospectors left a beacon in the sulfur wells.'],
	['wreck', 'Mayflower', 1820, 110, -2460, 0xed9b7a, 1, 'The mail steamer still broadcasts a distress call.'],
	['wreck', 'Old Glory', 5440, -310, 580, 0xe49042, 2, 'An abandoned prison barge. Someone has been through the locks.'],
	[
		'wreck',
		'Liberty Belle',
		-4170,
		240,
		-1200,
		0x98badb,
		2,
		'The mutineers got out with the payroll. The recorder is still aboard.',
	],
] as const;

const makeSites = function (): Site[] {
	const sites = landmarks.map(function ([kind, name, x, y, z, color, risk, story], id): Site {
		return { id, kind, name, x, y, z, color, risk, story, taken: false };
	});
	for (const [x, y, z] of [
		[64, 0, -630],
		[2350, 150, -3300],
		[-1690, 90, -2680],
		[3030, -80, 1760],
		[-1590, -70, 2180],
		[-5940, 95, -1990],
		[-6700, 200, 3390],
		[5600, 15, 4590],
		[4140, -170, -1860],
		[-1250, 250, 5450],
	] as const) {
		sites.push({
			id: sites.length,
			name:
				[
					'Lost cargo',
					'Medic chest',
					'Water bond',
					'Spare coil',
					'Fuel drums',
					'Ore sample',
					'Cattle tags',
					'Depot key',
					'Payroll',
					'Seed bank',
				][sites.length - landmarks.length] ?? 'Lost cargo',
			kind: 'cache',
			x,
			y,
			z,
			risk: 0,
			taken: false,
			color: 0x77ffbc,
			story: 'Fly within 178 m for the cargo bond and fuel.',
		});
	}
	for (const [kind, name, x, y, z, color, risk, story] of outerSites)
		sites.push({ id: sites.length, kind, name, x, y, z, color, risk, story, taken: false });
	return sites;
};
export const flagship = 110;
const outlaws = [
	['Little Crow', 580, 60, -1660, 0],
	['Ruby Knives', 3920, 200, -4630, 0],
	['Picket', -4110, 20, -4750, 1],
	['Dust Devil', 3090, -170, 2650, 1],
	['Black Powder', -3700, 220, 3840, 1],
	['Tin Soldier', 7040, -170, 1880, 2],
	['Red Ledger', -6220, 0, -3120, 2],
	['Reverend', -8290, -160, 650, 2],
	['Banshee', 630, 90, 4660, 0],
	['Double Cross', -5110, -180, -6480, 1],
	['Foreclosure', -7810, -35, -7930, 3],
	...outerRaiders,
] as const;
const makeShip = function (id: number, name: string, faction: Ship['faction'], hull: number, at: Point, yaw: number): Ship {
	const h = hulls[hull] ?? hulls[0];
	const hp = faction === 'raider' ? ([135, 205, 310, 610][hull] ?? 130) : h.hp;
	const cap = faction === 'raider' ? h.shield - 12 : h.shield;
	return {
		id,
		systems: freshSystems(),
		name,
		faction,
		hull,
		...point(at),
		yaw,
		pitch: 0,
		roll: 0,
		speed: 0,
		turn: 0,
		lift: 0,
		drift: { x: 0, y: 0, z: 0 },
		size: h.size,
		hp,
		max: hp,
		cap,
		shields: [cap, cap, cap, cap],
		brace: 0,
		target: -1,
		charge: 0,
		weapon: 0,
		side: 1,
		reload: weapons.map(() => 0),
		home: point(at),
		route: 0,
		volley: 0,
		salvo: 0,
		delay: 0,
		locked: point(at),
	};
};
export const raider = function (i: number, id = 100 + i) {
	const [name, x, y, z, hull] = outlaws[i] ?? outlaws[0];
	const s = makeShip(id, name, 'raider', hull, { x, y, z }, i === 0 ? 2.28 : i * 1.8);
	s.delay = 3;
	return s;
};
export const buildWorld = function (seed = 0, danger = 0): World {
	const sites = makeSites();
	const player = makeShip(1, hulls[0].name, 'player', 0, { x: 0, y: 0, z: 0 }, 0);
	const ships = outlaws.map((_, i) => raider(i));
	for (const [i, name] of ['Pilgrim', 'Della Mae', 'Cattle Queen', 'Lark', 'Tinker'].entries()) {
		const start = sites[i];
		if (!start) continue;
		const s = makeShip(50 + i, name, 'trader', i % 2 ? 1 : 2, { x: start.x + 310, y: start.y + 90, z: start.z + 250 }, 0);
		s.route = (i + 1) % 5;
		ships.push(s);
	}
	for (const [i, [name, port, route]] of outerTraders.entries()) {
		const start = sites[port];
		if (!start) continue;
		const ship = makeShip(55 + i, name, 'trader', 1, { x: start.x + 310, y: start.y + 90, z: start.z + 250 }, 0);
		ship.route = route;
		ships.push(ship);
	}
	const localSites = sites.filter(s => sectorOf(s.id) === 'Rim');
	return {
		player,
		story: freshStory(seed, danger),
		rocks: belt(seed, localSites),
		order: { yaw: 0, lift: 0, time: 0 },
		ships: ships.filter(s => sectorOf(s.id) === 'Rim'),
		parked: ships.filter(s => sectorOf(s.id) !== 'Rim'),
		sites,
		localSites,
		time: 0,
		shots: [],
		bursts: [],
		power: [2, 2, 2],
		throttle: 0,
		boost: false,
		spool: 0,
		braceWait: 0,
		quiet: 20,
		shake: 0,
		pinned: false,
		pulse: 0,
		nav: 0,
		pilot: false,
		invasion: false,
		notice: '',
		until: 0,
		serial: 200,
		reinforcement: 0,
		captain: {
			life: freshLife(),
			cash: 260,
			crew: [
				{ id: 0, hp: 100, xp: 0, perk: 0, loyalty: 65, station: 1 },
				{ id: 1, hp: 100, xp: 0, perk: 0, loyalty: 65, station: 2 },
			],
			tiers: [1, 1, 0, 0, 0, 0],
			fitted: [0, 1],
			kits: [],
			jobs: 0,
			kills: 0,
			contract: null,
			port: 0,
			freed: false,
			visits: [],
			defeated: [],
		},
	};
};
export const heading = function (w: World, id = w.nav) {
	return w.sites[id] ?? w.ships.find(s => s.id === id) ?? w.parked.find(s => s.id === id);
};
export const near = function (w: World, dest: Site) {
	return distance(w.player, dest) <= (dest.kind === 'port' ? 445 : 360);
};
export const dollars = function (n: number) {
	return '$' + n.toLocaleString('en-US');
};
export const logbook = objective;
export const deed = function (w: World) {
	if (w.captain.freed || !ready(w)) return false;
	w.captain.freed = true;
	w.captain.cash += 1500;
	return true;
};
export const offerings = function (w: World): Job[] {
	const c = w.captain,
		hold = freeHold(w);
	const ports = w.localSites
		.filter(d => d.kind === 'port' && c.port !== d.id)
		.sort((a, b) => distance(w.player, a) - distance(w.player, b));
	const pay = function (n: number) {
		return Math.round(n * (1 + 0.07 * skill(w, 5) + w.story.reputation[portFaction(c.port)] / 800));
	};
	const list: Job[] = [];
	for (const dest of ports.slice(0, hold ? 2 : 0)) {
		const tons = Math.min(hold, 4 + ((dest.id + c.jobs) % 4) + 3 * w.player.hull);
		const goods = ['water filters', 'seed corn', 'copper wire', 'penicillin', 'drill bits'][dest.id] ?? 'mail';
		list.push({
			type: 'freight',
			target: dest.id,
			tons,
			goods,
			pay: pay(80 + tons * 24 + Math.floor(distance(w.player, dest) / 55)),
		});
	}
	// The relay pays for speed. A late run still earns the base freight rate.
	const rush = ports[2];
	if (rush && hold > 0) {
		const tons = Math.min(4, hold),
			r = distance(w.player, rush);
		list.push({
			type: 'freight',
			target: rush.id,
			goods: 'express',
			tons,
			pay: pay(100 + tons * 22 + Math.round(r / 85)),
			deadline: w.time + Math.ceil(r / 228 + 18),
		});
	}
	const hunters = w.ships.filter(s => s.faction === 'raider').sort((a, b) => distance(w.player, a) - distance(w.player, b));
	for (const s of hunters.slice(0, 2))
		list.push({ type: 'bounty', target: s.id, tons: 0, goods: s.name, pay: pay(320 + 130 * s.hull) });
	for (const kind of ['planet', 'wreck']) {
		const dest = w.localSites
			.filter(s => s.kind === kind)
			.sort(
				(a, b) =>
					Number(c.visits.includes(a.id)) - Number(c.visits.includes(b.id)) || distance(w.player, a) - distance(w.player, b),
			)[0];
		if (dest)
			list.push({
				type: kind === 'planet' ? 'survey' : 'salvage',
				target: dest.id,
				tons: 0,
				goods: dest.name,
				pay: pay(290 + 125 * dest.risk),
			});
	}
	return list;
};
export const train = function (team: Crew[], amount: number) {
	const leveled: string[] = [];
	for (const c of team) {
		if (c.hp <= 0) continue;
		const old = level(c);
		c.xp = Math.min(400, c.xp + amount);
		if (level(c) !== old) leveled.push(crewDefs[c.id]?.name ?? 'Hand');
	}
	return leveled.length ? ' · ' + leveled.join(' & ') + ' leveled up' : '';
};
export const settle = function (w: World, id: number, salvage: number, message: string, team = w.captain.crew) {
	const c = w.captain;
	const cash = c.cash;
	const job = c.contract?.target === id ? c.contract : undefined;
	const rush = job?.deadline !== undefined && job.deadline >= w.time;
	const fee = (job?.pay ?? 0) * (rush ? 2 : 1);
	if (job?.deadline) message = rush ? 'Express · Double pay' : 'Late · Base fare';
	if (fee) {
		c.jobs++;
		c.contract = null;
		const heal = skill(w, 2) * 10;
		for (const hand of c.crew) hand.hp = Math.min(100, hand.hp + heal);
	}
	const xp = train(team, fee ? (w.sites[id]?.kind === 'port' ? 18 : 45) : 24);
	c.cash += fee + salvage;
	record(w, id, !!fee);
	const favor = afterWork(w, id, team);
	for (const trader of w.ships) {
		if (trader.faction !== 'trader' || trader.target !== id) continue;
		trader.target = -1;
		trader.delay = 50;
		standing(w, portFaction(trader.route), 12);
		w.story.rescues++;
		c.cash += 220;
		message += ' · ' + trader.name + ' saved';
		log(w, trader.name + ' made port. Escort bonus $220.');
	}
	if (id === w.nav && id >= 100) {
		w.pilot = false;
		w.nav = c.port;
	}
	tell(w, message + ' · +' + dollars(c.cash - cash) + xp + favor, 6);
};
export const refit = function (w: World, hull: number, repair: boolean) {
	const p = w.player;
	p.hull = hull;
	const h = frame(p);
	p.size = h.size;
	p.max = h.hp;
	p.name = h.name;
	p.cap = h.shield + (w.captain.kits.includes(1) ? 20 : 0);
	p.shields.fill(p.cap);
	if (repair) p.hp = h.hp;
	w.power = [w.captain.kits.includes(0) ? 3 : 2, 2, 2];
};
export const tow = function (w: World) {
	const c = w.captain;
	c.cash -= Math.min(180, Math.floor(c.cash * 0.25));
	if (c.contract?.type === 'freight') {
		releaseFavor(w);
		c.contract = null;
	}
	onTow(w);
	resetSystems(w.player);
	w.order.time = 0;
	const dock = w.sites[c.port];
	if (dock) Object.assign(w.player, point(dock), { z: dock.z + 330 });
	w.player.hp = Math.ceil(w.player.max * 0.68);
	w.player.shields.fill(w.player.cap);
	w.player.speed = w.player.turn = w.player.lift = w.player.roll = w.player.pitch = 0;
	w.player.charge = w.player.salvo = w.player.brace = w.pulse = 0;
	w.player.target = -1;
	w.player.drift = { x: 0, y: 0, z: 0 };
	w.throttle = w.spool = w.braceWait = w.shake = w.until = 0;
	w.notice = '';
	w.quiet = 20;
	w.nav = c.port;
	w.boost = w.pilot = w.invasion = w.pinned = false;
	w.shots = [];
	w.bursts = [];
	for (const s of w.ships) {
		if (s.faction !== 'raider') continue;
		s.target = -1;
		s.charge = s.salvo = 0;
		if (distance(w.player, s) < 1600) {
			Object.assign(s, point(s.home));
			s.delay = 10;
		}
	}
	for (const hand of c.crew) hand.hp = clamp(hand.hp + 20, 20, 100);
};

// Passing freighters can hand off a consignment over the radio, even far from a dock.
export const hail = function (w: World) {
	if (w.captain.contract || w.pilot || w.quiet < 5) return;
	const ship = w.ships.find(s => s.faction === 'trader' && s.target < 0 && distance(s, w.player) < 490);
	if (!ship) return;
	const dest = w.sites[ship.route];
	if (!dest || distance(dest, w.player) < 940) return;
	const tons = Math.min(freeHold(w), 5 + 3 * w.player.hull);
	if (!tons) return;
	const pay = Math.round((125 + tons * 23) * (1 + 0.07 * skill(w, 5)));
	const job: Job = { type: 'freight', target: ship.route, pay, tons, goods: 'post' };
	return { ship, dest, job };
};

export const starMark = function (w: World, id: number) {
	const s = raider(10, id);
	const a = w.story;
	const base = raider((a.cycle * 3 + a.seed) % 10);
	const at = { x: base.home.x * 1.24, y: base.y, z: base.home.z * 1.18 };
	Object.assign(s, at);
	s.home = at;
	s.name = ['Dry Lightning', 'Wild Bill', 'Tennessee', 'Iron Belle', 'Hail Mary'][a.cycle % 5] ?? 'Black Star';
	s.hp = s.max = 650 + Math.min(600, a.cycle * 55);
	return s;
};
export const warrant = function (w: World) {
	const a = w.story;
	if (!w.captain.freed || a.warrant) return;
	a.danger = 2;
	a.issued = w.time;
	a.warrant = w.serial++;
	const fleet = a.sector === 'Rim' ? w.ships : w.parked;
	fleet.push(starMark(w, a.warrant));
	a.known.push(a.warrant);
};
