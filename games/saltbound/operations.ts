import type { Company } from './company';
import type { Frame, Sim } from './types';

interface RigRecord {
	core: number;
	left: number;
	right: number;
	legs: number;
	ready: number; // Completion day, zero when the cradle is free.
	patch: boolean;
}
export interface Operations {
	day: number;
	rigs: Record<Frame, RigRecord>;
	renReady: number;
	reserve: boolean;
	arrears: number;
	lastPaid: number;
	paid: number;
	repairs: number;
}
const intact = function (): RigRecord {
	return { core: 1, left: 1, right: 1, legs: 1, ready: 0, patch: false };
};
export const newOperations = function (): Operations {
	return {
		day: 1,
		rigs: { light: intact(), medium: intact(), heavy: intact() },
		renReady: 0,
		reserve: false,
		arrears: 0,
		lastPaid: 0,
		paid: 0,
		repairs: 0,
	};
};
// Legacy companies enter service on day one with fully repaired frames.
export const ledger = function (c: Company): Operations {
	return c.operations ??= newOperations();
};
export const condition = function (c: Company, frame = c.fit.frame): Readonly<RigRecord> {
	return ledger(c).rigs[frame];
};
export const grounded = function (c: Company, frame = c.fit.frame) {
	const rig = condition(c, frame);
	return rig.core <= 0 || rig.ready !== 0;
};
export const wingReady = function (c: Company) {
	const ops = ledger(c);
	return c.crew.ren !== null && !ops.reserve && !ops.renReady;
};

export const dropDays = 4;
export const wage = 180;
const cycle = 30;
export const upkeep = function (c: Company) {
	const ops = ledger(c);
	const berth = 200 + c.fleet.length * 140;
	const wages = Object.values(c.crew).filter((p) => p !== null).length * wage;
	const rent = Object.values(c.branches).filter((s) => s === 'freight' || s === 'salvage').length * 80;
	const due = ops.day + cycle - (ops.day - 1) % cycle;
	return { berth, wages, rent, due, amount: berth + wages + rent };
};
export const nextEvent = function (c: Company) {
	const ops = ledger(c);
	const dates = [ops.renReady, ...c.fleet.map((frame) => ops.rigs[frame].ready)].filter((d) => d > ops.day);
	return dates.length ? Math.min(...dates) - ops.day : 0;
};
export const billFor = function (c: Company, days: number) {
	const bill = upkeep(c);
	const cycles = 1 + Math.floor((ledger(c).day + days - bill.due) / cycle);
	return cycles * bill.amount;
};
const sections = ['core', 'left', 'right', 'legs'] as const;
export const advance = function (c: Company, days: number) {
	const ops = ledger(c);
	const charge = billFor(c, days);
	ops.lastPaid = Math.min(charge, c.credits);
	c.credits -= ops.lastPaid;
	ops.paid += ops.lastPaid;
	ops.arrears += charge - ops.lastPaid;
	ops.day += days;
	if (ops.renReady <= ops.day) ops.renReady = 0;
	for (const frame of c.fleet) {
		const rig = ops.rigs[frame];
		if (!rig.ready || rig.ready > ops.day) continue;
		for (const part of sections) rig[part] = rig.patch ? Math.max(rig[part], .5) : 1;
		rig.ready = 0;
		rig.patch = false;
	}
};
// Rescue work can always get a penniless crew back in business, even after
// several failed voyages. Keep at least half of each win for new orders.
export const collectDues = function (c: Company, payout: number) {
	const ops = ledger(c);
	const withheld = Math.min(ops.arrears, Math.floor(payout / 2));
	ops.arrears -= withheld;
	ops.paid += withheld;
	return withheld;
};

export interface Repair {
	kind: 'repair';
	frame: Frame;
	patch: boolean;
}
export const estimate = function (c: Company, { frame, patch }: Repair) {
	const rig = condition(c, frame);
	if (!c.fleet.includes(frame) || rig.ready || !sections.some((part) => rig[part] < (patch ? .5 : 1))) return null;
	if (patch) return { amount: 0, days: 10 };
	const branch = c.branches[c.planet];
	const local = branch === 'freight' || branch === 'salvage';
	const labor = (1 - rig.core) * .55 + (3 - rig.left - rig.right - rig.legs) * .15;
	const cost = { light: 1200, medium: 1700, heavy: 2500 }[frame];
	const pip = c.crew.pip;
	const speed = pip === null ? 1 : pip >= 3 ? .65 : .8;
	return {
		amount: Math.ceil((50 + cost * labor) * (local ? .8 : 1)),
		days: Math.ceil((1 + 7 * labor) * speed),
	};
};

// Time and damage are committed during a sortie, independently of the win
// payout. Withdrawing or closing the tab cannot erase repairs or a crew injury.
export const startDrop = function (c: Company, sim: Sim) {
	if (sim.loadout.frame !== c.fit.frame || grounded(c)) return false;
	const rig = condition(c);
	sim.player.hp = sim.player.maxHp * rig.core;
	sim.player.left = rig.left;
	sim.player.right = rig.right;
	sim.player.legs = rig.legs;
	advance(c, dropDays);
	return true;
};
export const checkpoint = function (c: Company, sim: Sim) {
	const ops = ledger(c);
	const rig = ops.rigs[sim.loadout.frame];
	const { hp, maxHp, left, right, legs } = sim.player;
	const core = hp / maxHp;
	const injury = !ops.renReady && sim.units.some((u) => u.team === 'ally' && u.hp <= 0);
	if (!injury && rig.core === core && rig.left === left && rig.right === right && rig.legs === legs && c.kit === sim.kitReady)
		return false;
	if (injury) ops.renReady = ops.day + 9;
	c.kit = sim.kitReady;
	Object.assign(rig, { core, left, right, legs });
	return true;
};

const record = function (v: unknown): v is Record<string, unknown> {
	return !!v && typeof v === 'object' && !Array.isArray(v);
};
const count = function (v: unknown): v is number {
	return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
};
export const validOperations = function (v: unknown, fleet: readonly Frame[], hired: boolean): v is Operations | undefined {
	if (v === undefined) return true;
	if (!record(v)) return false;
	const { day, rigs, renReady, reserve, arrears, lastPaid, paid, repairs } = v;
	if (!count(day) || !day || !record(rigs) || !count(renReady) || typeof reserve !== 'boolean') return false;
	if (![arrears, lastPaid, paid, repairs].every(count) || (!hired && (reserve || renReady))) return false;
	if (renReady && (renReady <= day || renReady > day + 9)) return false;
	return (['light', 'medium', 'heavy'] as const).every((frame) => {
		const rig = rigs[frame];
		if (!record(rig)) return false;
		const { ready, patch } = rig;
		if (!count(ready) || typeof patch !== 'boolean' || (patch && !ready)) return false;
		if (ready && (!fleet.includes(frame) || ready <= day || ready > day + 10)) return false;
		return sections.every((part) => {
			const ratio = rig[part];
			return typeof ratio === 'number' && ratio >= 0 && ratio <= 1 && (ratio === 1 || fleet.includes(frame));
		});
	});
};
