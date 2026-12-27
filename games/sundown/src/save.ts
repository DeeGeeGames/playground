import { createSaveSlot } from '../../../shared/save-slot';
import { locked, sectorOf } from './sectors';
import { selectSector } from './travel';
import { readStory } from './story';
import { readSystems } from './systems';
import { activeFavor, manifestTons, readLife } from './livelihood';
import { starMark, buildWorld, flagship, heading, raider, refit } from './frontier';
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
	type Shot,
	type Point,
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
		integer(v['station'], faces.length - 1) &&
		integer(v['perk'], 2) &&
		integer(v['loyalty'], 100)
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
		(v['deadline'] === undefined || within(v['deadline'], 1e9)) &&
		(type === 'freight' ? tons > 0 : tons === 0)
	);
};
const validCaptain = function (v: unknown, w: World): v is Captain {
	if (!object(v)) return false;
	const { cash, crew, tiers, fitted, jobs, kills, contract, port, freed, visits, defeated } = v;
	return (
		integer(cash) &&
		!!readLife(v['life']) &&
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
		defeated.every(id => id >= 200 || (id >= 100 && id <= 116)) &&
		typeof freed === 'boolean' &&
		(!freed || defeated.includes(flagship))
	);
};

// Snapshot the live engagement. Reloading cannot dodge a shot or clear a reactor vent.
const state = function (s: Ship) {
	const {
		id,
		x,
		y,
		z,
		yaw,
		hp,
		shields,
		route,
		volley,
		systems,
		weapon,
		target,
		brace,
		charge,
		salvo,
		locked,
		delay,
		side,
		speed,
		turn,
		lift,
		roll,
		pitch,
		drift,
	} = s;
	return {
		id,
		x,
		y,
		z,
		yaw,
		hp,
		shields,
		route,
		volley,
		systems,
		weapon,
		target,
		brace,
		charge,
		salvo,
		locked,
		delay,
		side,
		speed,
		turn,
		lift,
		roll,
		pitch,
		drift,
	};
};
const vector = function (v: unknown): v is Point {
	return object(v) && ['x', 'y', 'z'].every(k => within(v[k], 1e6, -1e6));
};
const projectile = function (v: unknown): v is Shot {
	if (!object(v)) return false;
	const { type, source, target, from, velocity, side, barrel, age, life, hit, ion, aim, hostile } = v;
	return (
		vector(v) &&
		vector(from) &&
		vector(velocity) &&
		(type === 'pod' || weapons.some(g => g.type === type)) &&
		integer(source) &&
		integer(target) &&
		integer(side, 1, -1) &&
		integer(barrel, 16) &&
		within(age, 60) &&
		within(life, 60, 0.01) &&
		within(hit, 5000) &&
		within(ion, 100, 0.01) &&
		integer(aim, 3, -1) &&
		typeof hostile === 'boolean'
	);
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
	if (v['systems'] !== undefined) {
		const systems = readSystems(v['systems']);
		const { weapon, target, brace, charge, salvo, locked, delay, side, speed, turn, lift, roll, pitch, drift } = v;
		if (
			!systems ||
			!integer(weapon, weapons.length - 1) ||
			!integer(target, 1e9, -1) ||
			!within(brace, 10) ||
			!within(charge, 1) ||
			!integer(salvo, 16) ||
			!vector(locked) ||
			!within(delay, 120) ||
			!integer(side, 1, -1) ||
			!within(speed, 1500, -1500) ||
			!within(turn, 5, -5) ||
			!within(lift, 200, -200) ||
			!within(roll, 5, -5) ||
			!within(pitch, 5, -5) ||
			!vector(drift)
		)
			return false;
		Object.assign(s, {
			systems,
			weapon,
			target,
			brace,
			charge,
			salvo,
			locked,
			delay,
			side,
			speed,
			turn,
			lift,
			roll,
			pitch,
			drift,
		});
	}
	Object.assign(s, { x, y, z, yaw, hp, shields, route, volley });
	return true;
};

export const restore = function (v: unknown): World | undefined {
	if (!object(v)) return;
	const { serial, reinforcement, time, nav, taken, hull, weapon, power, player, traffic, braceWait, reload } = v;
	let captain = v['captain'];
	if (!integer(serial, 1e9, 200) || !within(time, 1e9) || !within(reinforcement, 1e9, -1e9) || !integer(nav)) return;
	const story = readStory(v['story']);
	const w = buildWorld(story?.seed);
	if (story) {
		w.story = story;
		const { shots, quiet, throttle, spool, boost, pilot, pinned, order } = v;
		if (
			!list(shots) ||
			shots.length > 300 ||
			!shots.every(projectile) ||
			!within(quiet, 1e9) ||
			!within(throttle, 1, -1) ||
			!within(spool, 1) ||
			typeof boost !== 'boolean' ||
			typeof pilot !== 'boolean' ||
			typeof pinned !== 'boolean' ||
			!object(order) ||
			!within(order['time'], 15) ||
			!within(order['yaw'], 1, -1) ||
			!within(order['lift'], 1, -1)
		)
			return;
		Object.assign(w, { shots, quiet, throttle, spool, boost, pilot, pinned, order });
	} else {
		if ('story' in v || !object(captain) || !list(captain['crew']) || 'life' in captain) return;
		captain = {
			...captain,
			life: w.captain.life,
			crew: captain['crew'].map(c => (object(c) ? { ...c, loyalty: 65, perk: 0 } : c)),
		};
		w.story.training = 255;
		w.story.known = w.localSites.filter(s => s.kind !== 'cache').map(s => s.id);
	}
	w.time = time;
	w.serial = serial;
	w.reinforcement = reinforcement;
	if (!validCaptain(captain, w) || !integer(hull, hulls.length - 1) || !integer(weapon) || !captain.fitted.includes(weapon))
		return;
	const life = readLife(captain.life);
	if (!life || sectorOf(captain.port) !== w.story.sector) return;
	w.captain = { ...captain, life };
	if (locked(w, w.story.sector)) return;
	if (!captain.crew.some(h => h.id === life.officer)) return;
	if (
		life.sponsor >= 0 &&
		(!captain.crew.some(h => h.id === life.sponsor) ||
			!captain.contract ||
			activeFavor(w)?.target !== captain.contract.target)
	)
		return;
	refit(w, hull, false);
	const h = frame(w.player);
	if (
		manifestTons(w) > capacity(w) ||
		captain.fitted.length > h.guns ||
		captain.kits.length > h.bays ||
		!restoreShip(w.player, player, w)
	)
		return;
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
	const fleet = [...w.ships, ...w.parked];
	if (!list(traffic) || traffic.length > fleet.length + 1) return;
	const survivors = new Map<number, Ship>();
	const fallen = new Set(captain.defeated);
	for (const row of traffic) {
		if (!object(row)) return;
		const id = row['id'];
		if (!integer(id, serial - 1) || survivors.has(id) || fallen.has(id)) return;
		const star = id === w.story.warrant;
		const ship = star ? starMark(w, id) : id >= 200 ? raider(id % 10, id) : fleet.find(s => s.id === id);
		if (!ship || !restoreShip(ship, row, w)) return;
		if (ship.faction === 'trader' && sectorOf(ship.route) !== sectorOf(id)) return;
		if (id >= 200 && !star) ship.name += ' gang';
		survivors.set(id, ship);
	}
	// Pre-sector snapshots have no outer traffic. Seed only those new ships.
	if (!object(v['story']) || !('sector' in v['story'])) {
		for (const ship of w.parked) survivors.set(ship.id, ship);
	}
	if (fleet.some(s => !fallen.has(s.id) && !survivors.has(s.id))) return;
	if (w.story.warrant && !survivors.has(w.story.warrant)) return;
	w.ships = [...survivors.values()];
	w.parked = [];
	selectSector(w, w.story.sector);
	const j = captain.contract;
	if (j) {
		if (j.tons > capacity(w) || locked(w, sectorOf(j.target))) return;
		if (j.type === 'bounty') {
			if (survivors.get(j.target)?.faction !== 'raider') return;
		} else {
			const kind = j.type === 'freight' ? 'port' : j.type === 'survey' ? 'planet' : 'wreck';
			if (w.sites[j.target]?.kind !== kind) return;
		}
	}
	w.nav = heading(w, nav) && sectorOf(nav) === w.story.sector ? nav : captain.port;
	return w;
};

const slotKey = function (slot: number) {
	return slot ? key + ':' + (slot + 1) : key;
};
export const snapshot = function (w: World) {
	const { captain, serial, reinforcement, time, nav, power, player, braceWait } = w;
	const { hull, weapon, reload } = player;
	return {
		story: w.story,
		shots: w.shots,
		quiet: w.quiet,
		throttle: w.throttle,
		spool: w.spool,
		boost: w.boost,
		pilot: w.pilot,
		pinned: w.pinned,
		order: w.order,
		saved: Date.now(),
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
		traffic: [...w.ships, ...w.parked].map(state),
		taken: w.sites.filter(s => s.kind === 'cache' && s.taken).map(s => s.id),
	};
};
export const openLogs = function () {
	const logs = [0, 1, 2].map(i => createSaveSlot(slotKey(i)));
	const readSlot = function (i: number) {
		const slot = logs[i];
		if (!slot) return;
		let json: string | null;
		try {
			json = slot.read();
		} catch {
			return { world: undefined, date: 0, unavailable: true };
		}
		if (json === null) return;
		try {
			const value: unknown = JSON.parse(json);
			const saved = object(value) ? value['saved'] : undefined;
			return { world: restore(value), date: within(saved, 1e14) ? saved : 0, unavailable: false };
		} catch {
			return { world: undefined, date: 0, unavailable: false };
		}
	};
	return {
		readSlot,
		list: () => logs.map((_, i) => readSlot(i)),
		changed: (i: number) => logs[i]?.changed,
		erase: (i: number) => logs[i]?.write(null) ?? false,
		save(w: World, i: number) {
			try {
				const data = snapshot(w);
				// Do not replace the previous checkpoint with an unrestorable one.
				return !!restore(data) && !!logs[i]?.write(JSON.stringify(data));
			} catch {
				return false;
			}
		},
	};
};
