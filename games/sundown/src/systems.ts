import { clamp, faces, skill, tell, type Ship, type World } from './model';

export const systemNames = ['Drive', 'Battery', 'Shield', 'Reactor'] as const;
// The four exposed compartments follow the same clockwise order as shield facings.
const compartments = [3, 1, 0, 2] as const;
const section = function (system: number) {
	return compartments.findIndex((n) => n === system);
};
export type Systems = {
	hp: number[];
	heat: number;
	vent: number;
	aim: number;
	repair: number;
	surge: number;
	cooldown: number;
};
export const freshSystems = function (): Systems {
	return { hp: [100, 100, 100, 100], heat: 0, vent: 0, aim: -1, repair: -1, surge: 0, cooldown: 0 };
};
export const resetSystems = function (s: Ship) {
	s.systems = freshSystems();
};
export const repairCost = function (s: Ship) {
	return Math.ceil(s.systems.hp.reduce((n, hp) => n + 100 - hp, 0) / 2);
};
const bounded = function (v: unknown, max: number, min = 0): v is number {
	return typeof v === 'number' && v >= min && v <= max;
};
const assignment = function (v: unknown): v is number {
	return bounded(v, systemNames.length - 1, -1) && Number.isInteger(v);
};
const health = function (v: unknown): v is number[] {
	return Array.isArray(v) && v.length === systemNames.length && v.every((n) => bounded(n, 100));
};
export const readSystems = function (v: unknown): Systems | undefined {
	if (!v || typeof v !== 'object') return;
	if (!('hp' in v && 'heat' in v && 'vent' in v && 'aim' in v && 'repair' in v && 'surge' in v && 'cooldown' in v))
		return;
	const { hp, heat, vent, aim, repair, surge, cooldown } = v;
	if (
		health(hp) &&
		bounded(heat, 100) &&
		bounded(vent, 5) &&
		assignment(aim) &&
		assignment(repair) &&
		bounded(surge, 6) &&
		bounded(cooldown, 30)
	)
		return { hp: [...hp], heat, vent, aim, repair, surge, cooldown };
	return undefined;
};
export const hullPerk = function (i: number) {
	return ['20% faster cooling', '+15% broadside damage', '20% less hull damage', '20% faster reloads'][i] ?? '';
};
export const stationNote = function (i: number) {
	return (
		[
			'Reactor · faster bow charge',
			'Battery · faster right bank',
			'Drive · faster cooling',
			'Shield · faster left bank',
		][i] ?? ''
	);
};
export const staffed = function (w: World, i: number) {
	return w.captain.crew.some((c) => c.hp > 0 && c.station === i);
};
export const cycleAim = function (w: World) {
	if (w.player.charge || w.player.salvo) {
		tell(w, 'Battery committed · change aim after the salvo');
		return;
	}
	const sys = w.player.systems;
	sys.aim = sys.aim === systemNames.length - 1 ? -1 : sys.aim + 1;
	tell(w, sys.aim < 0 ? 'Center mass · full hull damage' : 'Target ' + systemNames[sys.aim] + ' · reduced hull damage');
};
export const cycleRepair = function (w: World) {
	const sys = w.player.systems;
	const working = sys.repair >= 0;
	sys.repair = sys.hp.findIndex((hp, i) => i > sys.repair && hp < 75);
	if (sys.repair < 0) {
		tell(w, working ? 'Repair team recalled' : 'Field limit 75% · dock for full repairs');
		return;
	}
	tell(w, 'Patching ' + systemNames[sys.repair] + ' · shield recharge diverted');
};
export const emergency = function (w: World) {
	const sys = w.player.systems;
	if (sys.vent || sys.cooldown || !sys.hp[3]) {
		tell(
			w,
			sys.vent
				? 'Venting reactor'
				: !sys.hp[3]
					? 'Patch reactor first'
					: 'Surge ready in ' + Math.ceil(sys.cooldown) + 's',
		);
		return;
	}
	sys.surge = 6;
	sys.cooldown = 30;
	tell(w, 'Emergency power · 6s · watch heat');
};
const integrity = function (s: Ship, i: number) {
	return (s.systems.hp[i] ?? 0) / 100;
};
const output = function (s: Ship) {
	return (0.55 + integrity(s, 3) * 0.45) * (s.systems.surge ? 1.4 : 1);
};
export const driveFactor = function (s: Ship) {
	return output(s) * (0.16 + 0.84 * integrity(s, 0));
};
export const turnFactor = function (s: Ship) {
	return output(s) * (0.42 + 0.58 * integrity(s, 0));
};
export const shieldFactor = function (s: Ship) {
	return output(s) * integrity(s, 2);
};
export const gunFactor = function (s: Ship) {
	return output(s) * (0.45 + 0.55 * integrity(s, 1));
};
export const combatRange = function (s: Ship) {
	return [430, 790, 1080, s.hp > s.max / 2 ? 725 : 535][s.hull] ?? 675;
};

// Aimed rounds trade hull damage for a chance to kill a particular system.
// Ordinary hull hits damage the equipment installed in the section breached.
export const breakSystem = function (w: World, s: Ship, facing: number, aim: number, damage: number) {
	const sys = s.systems;
	const i = aim < 0 ? compartments[facing] : aim;
	if (i === undefined) return;
	const local = s === w.player && staffed(w, section(i));
	const before = sys.hp[i] ?? 0;
	if (!before) return;
	const armor = s.hull === 3 ? 0.52 : 1;
	const loss = (damage * (aim < 0 ? 0.65 : 1.65) * (local ? 0.85 : 1) * armor) / s.size;
	sys.hp[i] = Math.max(0, before - loss);
	if (sys.hp[i]) return;
	if (i === 1) {
		s.charge = s.salvo = 0;
		// The flagship has a second gun crew. Its emergency rebuild takes
		// ten seconds and suspends shield recharge, just like a field repair.
		if (s.hull === 3 && s !== w.player) sys.repair = 1;
	}
	if (i === 2) {
		s.shields.fill(0);
		s.brace = 0;
	}
	if (i === 3) sys.surge = 0;
	tell(
		w,
		s === w.player ? faces[section(i)] + ' · patch ' + systemNames[i] : s.name + ' · ' + systemNames[i] + ' disabled',
	);
};
export const heat = function (w: World, s: Ship, amount: number) {
	const sys = s.systems;
	if (sys.vent) return;
	sys.heat = clamp(sys.heat + amount, 0, 100);
	if (sys.heat < 100) return;
	sys.vent = 5;
	sys.surge = 0;
	s.charge = s.salvo = 0;
	tell(w, s.name + ' overheated · venting for 5s');
};

const patch = function (w: World, s: Ship, dt: number) {
	const sys = s.systems;
	if (s !== w.player) {
		if (sys.repair === 1) {
			sys.hp[1] = Math.min(45, (sys.hp[1] ?? 0) + dt * 4.5);
			if (sys.hp[1] === 45) {
				sys.repair = -1;
				tell(w, s.name + ' · reserve battery online');
			}
			return;
		}
		// Ordinary raiders must disengage before they can repair.
		if (s.target >= 0) return;
		const i = sys.hp.findIndex((hp) => hp < 25);
		if (i < 0) return;
		sys.hp[i] = Math.min(25, (sys.hp[i] ?? 0) + dt * 1.8);
		return;
	}
	if (sys.repair < 0) return;
	const i = sys.repair;
	const local = staffed(w, section(i));
	const generalists = w.captain.crew.filter((c) => c.hp > 0 && c.perk === 2).length;
	const speed = 1.25 + 0.75 * skill(w, 1) + (local ? 1.5 : 0) + generalists * 0.65;
	const value = (sys.hp[i] ?? 0) + dt * speed;
	if (value < 75) {
		sys.hp[i] = value;
		return;
	}
	sys.hp[i] = Math.max(sys.hp[i] ?? 0, 75);
	sys.repair = -1;
	tell(w, systemNames[i] + ' patched · back on shields');
};
export const tickSystems = function (w: World, s: Ship, dt: number) {
	const sys = s.systems;
	patch(w, s, dt);
	sys.cooldown = Math.max(0, sys.cooldown - dt);
	if (sys.vent) {
		sys.vent = Math.max(0, sys.vent - dt);
		sys.heat = Math.max(0, sys.heat - dt * 16);
	} else if (sys.surge) {
		heat(w, s, 6 * Math.min(sys.surge, dt));
		sys.surge = Math.max(0, sys.surge - dt);
	} else {
		const cool = s === w.player ? 5.4 - w.power[0] * 0.75 + (staffed(w, 2) ? 0.5 : 0) : 3;
		const cold = s === w.player && w.story.sector === 'Frostline' && s.y < -120;
		const sun = s === w.player && w.story.sector === 'Cinder Crown' && s.y > 120;
		heat(w, s, -dt * (cold ? 3 : sun ? 0.2 : 1) * cool * (s.hull === 0 ? 1.2 : 1) * (0.5 + 0.5 * integrity(s, 3)));
	}
	if (sys.repair >= 0) return;
	const regen =
		s === w.player
			? (w.quiet > 8 ? 6 : 0.26 * w.power[1] ** 1.8) * (1 + 0.17 * skill(w, 1))
			: s.target < 0
				? 0.9
				: 0.12 * s.hull;
	const solar = s === w.player && w.story.sector === 'Cinder Crown' && s.y > 120;
	const gain = dt * regen * shieldFactor(s) * (solar ? 3 : 1);
	for (const [i, hp] of s.shields.entries()) s.shields[i] = Math.min(s.cap, hp + gain);
};
