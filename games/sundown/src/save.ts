import { buildWorld, flagship, heading, raider, refit } from './frontier';
import {
	capacity,
	crewDefs,
	faces,
	frame,
	hulls,
	kits,
	weapons,
	type Captain,
	type Crew,
	type Job,
	type Ship,
	type World,
} from './model';

const key = 'experiments:sundown:v1';
const object = function (v: unknown): v is Record<string, unknown> {
	return typeof v === 'object' && v !== null && !Array.isArray(v);
};
const list = function (v: unknown): v is unknown[] {
	return Array.isArray(v);
};
const within = function (v: unknown, max: number, min = 0): v is number {
	return typeof v === 'number' && v >= min && v <= max;
};
const integer = function (v: unknown, max = 1e9, min = 0): v is number {
	return within(v, max, min) && Number.isInteger(v);
};
const ids = function (v: unknown, last: number): v is number[] {
	return list(v) && v.length <= last + 1 && v.every(n => integer(n, last)) && new Set(v).size === v.length;
};
const hand = function (v: unknown): v is Crew {
	return (
		object(v) &&
		integer(v['id'], crewDefs.length - 1) &&
		within(v['hp'], 100) &&
		integer(v['xp'], 400) &&
		integer(v['station'], faces.length - 1)
	);
};
const job = function (v: unknown): v is Job | null {
	if (v === null) return true;
	if (!object(v)) return false;
	const { type, target, pay, goods, tons } = v;
	return (
		(type === 'freight' || type === 'bounty' || type === 'survey' || type === 'salvage') &&
		integer(target) &&
		integer(pay, 10000) &&
		typeof goods === 'string' &&
		goods.length <= 100 &&
		integer(tons, 100) &&
		(type === 'freight' ? tons > 0 : tons === 0)
	);
};
const validCaptain = function (v: unknown, w: World): v is Captain {
	if (!object(v)) return false;
	const { cash, crew, tiers, fitted, jobs, kills, contract, port, freed, visits, defeated } = v;
	return (
		integer(cash) &&
		list(crew) &&
		crew.length >= 2 &&
		crew.length <= crewDefs.length &&
		crew.every(hand) &&
		new Set(crew.map(c => c.id)).size === crew.length &&
		list(tiers) &&
		tiers.length === weapons.length &&
		tiers.every(n => integer(n, 4)) &&
		ids(fitted, weapons.length - 1) &&
		fitted.length > 0 &&
		fitted.every(n => tiers[n]) &&
		ids(v['kits'], kits.length - 1) &&
		integer(jobs) &&
		integer(kills) &&
		job(contract) &&
		integer(port) &&
		w.sites[port]?.kind === 'port' &&
		ids(visits, w.sites.length - 1) &&
		ids(defeated, w.serial - 1) &&
		defeated.every(id => id >= 200 || (id >= 100 && id <= flagship)) &&
		typeof freed === 'boolean' &&
		(!freed || (jobs >= 5 && defeated.includes(flagship)))
	);
};

// Store changes to the world, leaving meshes, ship statistics, active
// projectiles and controls to be rebuilt on a fresh bridge.
const state = function (s: Ship) {
	const { id, x, y, z, yaw, hp, shields, route, volley } = s;
	return { id, x, y, z, yaw, hp, shields, route, volley };
};
const restoreShip = function (s: Ship, v: unknown, w: World) {
	if (!object(v)) return false;
	const { id, x, y, z, yaw, hp, shields, route, volley } = v;
	if (
		s.id !== id ||
		!within(x, 1e6, -1e6) ||
		!within(z, 1e6, -1e6) ||
		!within(y, 650, -650) ||
		!within(yaw, 100, -100) ||
		!within(hp, s.max) ||
		!hp ||
		!integer(route) ||
		w.sites[route]?.kind !== 'port' ||
		!integer(volley) ||
		!list(shields) ||
		shields.length !== faces.length ||
		!shields.every(n => within(n, s.cap))
	)
		return false;
	Object.assign(s, { x, y, z, yaw, hp, shields, route, volley });
	return true;
};

const restore = function (v: unknown): World | undefined {
	if (!object(v)) return;
	const { captain, serial, reinforcement, time, nav, taken, hull, weapon, power, player, traffic, braceWait, reload } = v;
	if (!integer(serial, 1e9, 200) || !within(time, 1e9) || !within(reinforcement, 1e9, -1e9) || !integer(nav)) return;
	const w = buildWorld();
	w.time = time;
	w.serial = serial;
	w.reinforcement = reinforcement;
	if (!validCaptain(captain, w) || !integer(hull, hulls.length - 1) || !integer(weapon) || !captain.fitted.includes(weapon))
		return;
	w.captain = captain;
	refit(w, hull, false);
	const h = frame(w.player);
	if (captain.fitted.length > h.guns || captain.kits.length > h.bays || !restoreShip(w.player, player, w)) return;
	if (!list(power) || power.length !== 3) return;
	const [guns, shield, drive] = power;
	if (
		!integer(guns, 4) ||
		!integer(shield, 4) ||
		!integer(drive, 4) ||
		guns + shield + drive !== w.power[0] + w.power[1] + w.power[2]
	)
		return;
	w.power = [guns, shield, drive];
	w.player.weapon = weapon;
	if (!within(braceWait, 60) || !list(reload) || reload.length !== weapons.length || !reload.every(t => within(t, 60)))
		return;
	w.player.reload = reload;
	w.braceWait = braceWait;
	if (!ids(taken, w.sites.length - 1)) return;
	for (const site of w.sites) if (site.kind === 'cache') site.taken = taken.includes(site.id);

	// Retain the identity of every active mark, including replacement gangs.
	// A missing ship must never leave a signed bounty pointing at empty space.
	if (!list(traffic) || traffic.length > w.ships.length) return;
	const survivors = new Map<number, Ship>();
	const fallen = new Set(captain.defeated);
	for (const row of traffic) {
		if (!object(row)) return;
		const id = row['id'];
		if (!integer(id, serial - 1) || survivors.has(id) || fallen.has(id)) return;
		const ship = id >= 200 ? raider(id % 10, id) : w.ships.find(s => s.id === id);
		if (!ship || !restoreShip(ship, row, w)) return;
		if (id >= 200) ship.name += ' gang';
		survivors.set(id, ship);
	}
	if (w.ships.some(s => !fallen.has(s.id) && !survivors.has(s.id))) return;
	w.ships = [...survivors.values()];
	const j = captain.contract;
	if (j) {
		if (j.tons > capacity(w)) return;
		if (j.type === 'bounty') {
			if (survivors.get(j.target)?.faction !== 'raider') return;
		} else {
			const kind = j.type === 'freight' ? 'port' : j.type === 'survey' ? 'planet' : 'wreck';
			if (w.sites[j.target]?.kind !== kind) return;
		}
	}
	w.nav = heading(w, nav) ? nav : (j?.target ?? captain.port);
	return w;
};

export const save = function (w: World): boolean {
	const { captain, serial, reinforcement, time, nav, power, player, braceWait } = w;
	const { hull, weapon, reload } = player;
	const data = {
		captain,
		serial,
		reinforcement,
		time,
		nav,
		power,
		braceWait,
		hull,
		weapon,
		reload,
		player: state(player),
		traffic: w.ships.map(state),
		taken: w.sites.filter(s => s.kind === 'cache' && s.taken).map(s => s.id),
	};
	try {
		// Do not replace the previous checkpoint with an unrestorable one.
		if (!restore(data)) return false;
		localStorage.setItem(key, JSON.stringify(data));
		return true;
	} catch {
		return false;
	}
};
export const load = function (): World | undefined {
	try {
		const json = localStorage.getItem(key);
		return json ? restore(JSON.parse(json)) : undefined;
	} catch {
		return undefined;
	}
};
