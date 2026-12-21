import { capacity, clamp, crewDefs, level, tell, type Crew, type World } from './model';
import { favors } from './favors';

export const wares = [
	{ name: 'Seed corn', prices: [21, 47, 31, 37, 33, 38, 70, 44, 54] },
	{ name: 'Ice', prices: [42, 19, 34, 51, 31, 12, 32, 83, 67] },
	{ name: 'Relay tubes', prices: [67, 52, 34, 50, 74, 60, 72, 37, 70] },
	{ name: 'Copper', prices: [52, 65, 74, 36, 55, 82, 71, 39, 25] },
	{ name: 'Serum', prices: [78, 62, 92, 85, 47, 51, 99, 71, 69] },
] as const;
export const portFaction = function (port: number): 0 | 1 | 2 {
	return port === 3 || port === 28 ? 1 : port === 2 || port === 4 || port === 21 ? 2 : 0;
};
export const watchLength = 180;
const orderTime = 80;
export const freshLife = function () {
	return {
		fuel: 100,
		supplies: 24,
		watch: 0,
		arrears: 0,
		cargo: wares.map(() => 0),
		basis: wares.map(() => 0),
		pressure: wares.flatMap(g => g.prices.map(() => 0)),
		officer: 0,
		cooldown: 0,
		sponsor: -1,
		// Per hand, 0 is unclaimed, 1–2 await a decision and 3–4 are settled.
		favors: crewDefs.map(() => 0),
	};
};
export type Livelihood = ReturnType<typeof freshLife>;

const amount = function (n: unknown, max: number, min = 0): n is number {
	return typeof n === 'number' && n >= min && n <= max;
};
const integer = function (n: unknown, max: number, min = 0): n is number {
	return amount(n, max, min) && Number.isInteger(n);
};
const ledger = function (n: unknown, size: number, max: number, min = 0): n is number[] {
	return Array.isArray(n) && n.length === size && n.every((v: unknown) => integer(v, max, min));
};
const record = function (v: unknown): v is Record<string, unknown> {
	return typeof v === 'object' && v !== null && !Array.isArray(v);
};
export const readLife = function (v: unknown): Livelihood | undefined {
	if (!record(v)) return;
	const { fuel, supplies, watch, arrears, cargo, basis, pressure, officer, cooldown, sponsor, favors } = v;
	if (
		!amount(fuel, 100) ||
		!integer(supplies, 24) ||
		!amount(watch, watchLength) ||
		!integer(arrears, 10000) ||
		!ledger(cargo, wares.length, 100) ||
		!ledger(basis, wares.length, 20000) ||
		!cargo.every((tons, i) => integer(basis[i], tons * 200, tons)) ||
		(!ledger(pressure, wares.length * wares[0].prices.length, 10, -10) && !ledger(pressure, 25, 10, -10)) ||
		!integer(officer, crewDefs.length - 1) ||
		!amount(cooldown, orderTime) ||
		!integer(sponsor, crewDefs.length - 1, -1) ||
		!ledger(favors, crewDefs.length, 4) ||
		(sponsor >= 0 && favors[sponsor] !== 0)
	)
		return;
	// Original pressure rows contained just the five Rim markets.
	const prices = pressure.length === 25
		? wares.flatMap((ware, i) => ware.prices.map((_, j) => j < 5 ? pressure[i * 5 + j] ?? 0 : 0))
		: pressure;
	return { fuel, supplies, watch, arrears, cargo, basis, pressure: prices, officer, cooldown, sponsor, favors };
};

export const manifestTons = function (w: World) {
	const c = w.captain;
	return c.life.cargo.reduce((total, n) => total + n, c.contract?.tons ?? 0);
};
export const freeHold = function (w: World) {
	return Math.max(0, capacity(w) - manifestTons(w));
};
export const activeFavor = function (w: World) {
	return favors[w.captain.life.sponsor];
};
export const releaseFavor = function (w: World) {
	const c = w.captain;
	const hand = c.crew.find(h => h.id === c.life.sponsor);
	if (hand) hand.loyalty = Math.max(0, hand.loyalty - 5);
	c.life.sponsor = -1;
};
export const afterWork = function (w: World, id: number, team: Crew[]) {
	const c = w.captain,
		life = c.life;
	let rescue = '';
	const kind = w.sites[id]?.kind;
	if (kind === 'planet' || kind === 'wreck') {
		for (const rescuer of team) {
			if (!rescuer.hp || life.favors[rescuer.id] !== 3) continue;
			const partner = team.find(h => h.id === favors[rescuer.id]?.friend);
			if (!partner || partner.hp >= 20) continue;
			partner.hp = 20;
			rescue = ' · ' + crewDefs[partner.id]?.name + ' rescued';
		}
	}
	const favor = activeFavor(w);
	if (!favor || favor.target !== id) return rescue;
	const went = team.some(h => h.id === life.sponsor);
	const sponsor = c.crew.find(h => h.id === life.sponsor);
	if (sponsor) {
		sponsor.loyalty = Math.min(100, sponsor.loyalty + (went ? 15 : 8));
		life.favors[sponsor.id] = went ? 2 : 1;
	}
	life.sponsor = -1;
	return rescue + ' · ' + favor.title + ' · Talk in Crew';
};
export const onTow = function (w: World) {
	const c = w.captain,
		life = c.life;
	// The tug can get the ship home. Unbonded cargo has no insurance.
	for (const [i, tons] of life.cargo.entries()) {
		if (!tons) continue;
		const lost = c.kits.includes(7) ? 0 : Math.ceil(tons / 4);
		life.cargo[i] = tons - lost;
		life.basis[i] = Math.round(((life.basis[i] ?? 0) * (tons - lost)) / tons);
	}
	life.fuel = Math.max(25, life.fuel);
	for (const h of c.crew) h.loyalty = Math.max(0, h.loyalty - 4);
};

export const wage = function (hand: Crew) {
	return 15 + 2 * (level(hand) - 1);
};
export const payroll = function (w: World) {
	return w.captain.crew.reduce((total, h) => total + wage(h), 10 + w.player.hull * 12);
};
export const watchRations = function (w: World) {
	const c = w.captain;
	return c.kits.includes(6) ? Math.ceil(c.crew.length / 2) : c.crew.length;
};
export const payArrears = function (w: World) {
	const c = w.captain,
		life = c.life;
	const payment = Math.min(c.cash, life.arrears);
	c.cash -= payment;
	life.arrears -= payment;
	if (payment && !life.arrears) {
		for (const h of c.crew) h.loyalty = Math.min(100, h.loyalty + 8);
	}
	return payment;
};
const changeWatch = function (w: World) {
	const c = w.captain,
		life = c.life;
	const due = payroll(w);
	const rations = watchRations(w);
	const fed = life.supplies >= rations;
	life.supplies = Math.max(0, life.supplies - rations);
	life.arrears = Math.min(10000, life.arrears + due - Math.min(due, c.cash));
	c.cash = Math.max(0, c.cash - due);
	for (const h of c.crew) {
		h.loyalty = clamp(h.loyalty + (life.arrears ? -12 : fed ? 3 : 0) - (fed ? 0 : 8), 0, 100);
		if (fed && h.hp > 0) h.hp = Math.min(100, h.hp + 5);
	}
	life.pressure = life.pressure.map(n => Math.trunc(n * 0.5));
	const pay = life.arrears ? 'Back pay due $' + life.arrears : 'Ship & wages −$' + due;
	const food = !fed ? 'Short rations · Loyalty down' : life.supplies < rations ? 'Restock at Market' : 'Crew fed';
	tell(w, pay + ' · ' + food, 6);
};
// Only time underway or engaged counts for payroll. Browsing a port, taking
// tactical pause, or simply watching the traffic at rest cannot bankrupt a crew.
export const voyage = function (w: World, dt: number) {
	const life = w.captain.life;
	life.cooldown = Math.max(0, life.cooldown - dt);
	const speed = Math.hypot(w.player.speed, w.player.lift);
	if (speed < 1 && w.quiet > 2) return;
	const fuel = life.fuel;
	if (fuel) {
		const load = 1 + w.player.hull * 0.09 + manifestTons(w) * 0.005;
		const rate = w.captain.kits.includes(5) ? 0.55 : 1;
		life.fuel = Math.max(0, fuel - (dt * speed * load * rate * (0.25 + w.spool * 0.75)) / 480);
		if (!life.fuel) {
			w.boost = false;
			tell(w, 'Fuel dry · Impulse available · Refill at Market', 6);
		} else if (fuel > 20 && life.fuel <= 20) tell(w, 'Low fuel · Refill at Market');
	}
	life.watch += dt;
	if (life.watch >= watchLength) {
		life.watch -= watchLength;
		changeWatch(w);
	}
};

const orders = [
	{ name: 'Hot reload', effect: 'Cut six base seconds from all reloads.' },
	{ name: 'Jump start', effect: 'Recover 30 shield on each facing.' },
	{ name: 'Triage', effect: 'Restore 20 HP to all hands, including the downed.' },
	{ name: 'Lockdown', effect: 'Boost brace even during cooldown. Shields set duration.' },
	{ name: 'Reclaim fuel', effect: 'Distill 16 fuel from stores.' },
	{ name: 'Call in a debt', effect: 'Claim 28 hull repair from the salvage union.' },
] as const;
export const officerRole = function (id: number) {
	return orders[id] ?? orders[0];
};
export const orderDelay = function (w: World, id: number, bonded = w.captain.life.favors[id] === 3) {
	const base = bonded ? 60 : orderTime;
	return w.captain.kits.includes(8) ? Math.round(base / 1.2) : base;
};
export const officerAction = function (w: World) {
	const life = w.captain.life;
	const name = crewDefs[life.officer]?.name.split(' ')[0];
	return officerRole(life.officer).name + ' · ' + (life.cooldown ? Math.ceil(life.cooldown) + 's' : name);
};
export const officerDetail = function (w: World) {
	return (
		officerRole(w.captain.life.officer).effect +
		' 1 supply · ' +
		orderDelay(w, w.captain.life.officer) +
		's · Assign in Crew.'
	);
};
export const useOfficer = function (w: World) {
	const c = w.captain,
		life = c.life,
		p = w.player;
	const hand = c.crew.find(h => h.id === life.officer);
	if (!hand?.hp) return 'Officer down · Treat or reassign in Crew';
	if (life.cooldown) return 'Officer busy · ' + Math.ceil(life.cooldown) + 's';
	if (!life.supplies) return 'Out of supplies · Refill at Market';
	if (hand.id === 1 || hand.id === 3) {
		if (!p.systems.hp[2]) return 'Repair the shield generator first';
		if (!w.power[1]) return 'Route power to shields first';
	}
	switch (hand.id) {
		case 0:
			if (!p.reload.some(t => t > 0)) return 'No battery reloading';
			p.reload = p.reload.map(t => Math.max(0, t - 6));
			break;
		case 1:
			if (p.shields.every(s => s >= p.cap)) return 'Shields full';
			p.shields = p.shields.map(s => Math.min(p.cap, s + 30));
			break;
		case 2:
			if (c.crew.every(h => h.hp === 100)) return 'Crew healthy';
			for (const h of c.crew) h.hp = Math.min(100, h.hp + 20);
			break;
		case 3:
			if (p.brace >= 5) return 'Already braced';
			p.brace = 5;
			break;
		case 4:
			if (Math.ceil(life.fuel) === 100) return 'Fuel full';
			life.fuel = Math.min(100, life.fuel + 16);
			break;
		case 5:
			if (p.hp >= p.max) return 'Hull sound';
			p.hp = Math.min(p.max, p.hp + 28);
			break;
	}
	life.supplies--;
	life.cooldown = orderDelay(w, hand.id);
	return officerRole(hand.id).name + ' · −1 supply';
};
