import type { Planet, Sky } from './campaign';
import {
	advance, collectDues, estimate, ledger, newOperations, nextEvent, validOperations, wingReady,
	type Operations, type Repair,
} from './operations';
import { validFireMode, validRack } from './systems';
import { newExchange, recover, validExchange, type Exchange } from './trade';
import type { Frame, Gun, Loadout, Sim } from './types';

export const worlds: readonly Planet[] = ['brine', 'cinder', 'rime', 'verdant', 'umbra'];
export const ports = {
	brine: {
		name: 'Brine',
		sky: 'amber',
		port: 'Lock Nine',
		employer: 'The Ferrymen',
		season: 'Naval stores',
		effect: '25% extra ammunition',
		history: 'The free port still takes distress calls on a salvage radio. Half the ships in this system are out of earshot.',
	},
	cinder: {
		name: 'Cinder',
		sky: 'haze',
		port: 'Kiln Road',
		employer: 'Furnace Union',
		season: 'Furnace wind',
		effect: '20% less cooling',
		history: 'The night shift votes by blowing steam whistles. Five short blasts means the whole mountain is coming down.',
	},
	rime: {
		name: 'Rime',
		sky: 'dawn',
		port: 'The Narrows',
		employer: 'Ring Cutters',
		season: 'Deep freeze',
		effect: '25% more cooling',
		history: 'Water for three worlds comes from the blue mines. The cutters sleep in the tunnels to hear the ice turn.',
	},
	verdant: {
		name: 'Verdant',
		sky: 'amber',
		port: 'Orchard Six',
		employer: 'Seed Library',
		season: 'Root network',
		effect: 'Scans take half as long',
		history: 'Nobody remembers planting the first orchard. Under the roots, an older network still carries a signal.',
	},
	umbra: {
		name: 'Umbra',
		sky: 'night',
		port: 'Shadow Keys',
		employer: 'The Night Watch',
		season: 'Magnetic storms',
		effect: '40% longer missile lock',
		history: 'A moon inside the giant’s shadow. Its pilots navigate by listening to the crystals ring against the hull.',
	},
} satisfies Record<Planet, { name: string; sky: Sky; port: string; employer: string; season: string; effect: string; history: string }>;

export const flags = ['Northstar', 'Kestrel', 'Ironwake', 'Bluefin', 'Harbor', 'Black Salt', 'Firefly', 'Peregrine', 'Sundog', 'Red Kite'];
export const trades = ['Salvage', 'Rescue', 'Company', 'Union', 'Works', 'Fleet'];
export const specialists = ['ren', 'pip', 'moss'] as const;
export type Specialist = (typeof specialists)[number];
export type Station = 'freight' | 'salvage';
export const staff = {
	ren: {
		id: 2,
		role: 'Wing pilot',
		price: 1600,
		line: 'Give me a berth and I’ll bring my Breakwater. You call the targets. I’ll make sure they’re looking at me.',
	},
	pip: {
		id: 1,
		role: 'Rigger',
		price: 1200,
		line: 'Most people cut the serial plates off a wreck. Leave them on and I can tell you where the good steel is.',
	},
	moss: {
		id: 0,
		role: 'Navigator',
		price: 1000,
		line: 'My mother ran mail through these lanes. I know where to slip through on the turn of a tide.',
	},
};
export const framePrice = { light: 1500, medium: 2100, heavy: 3900 };
export const stationPrice = 1800;
export type Work = 'charter' | 'rescue' | 'strike' | 'finale' | 'mayday';
export interface Posting {
	planet: Planet;
	job: Work;
	serial: number;
	title: string;
	credits: number;
	scrap: number;
	bonus: string;
	shares: number;
}
export interface Company {
	flag: string;
	trade: string;
	planet: Planet;
	credits: number;
	scrap: number;
	wins: number;
	kills: number;
	jumps: number;
	kit: boolean;
	rescues: Record<Planet, number>;
	fit: Loadout;
	fleet: Frame[];
	crew: Record<Specialist, number | null>;
	branches: Record<Planet, 'locked' | 'permit' | Station>;
	complete: boolean;
	operations?: Operations;
	exchange?: Exchange;
}
export const found = function (flag = 'Northstar', trade = 'Salvage', frame: 'medium' | 'light' = 'medium'): Company {
	return {
		flag,
		trade,
		planet: 'brine',
		credits: 2600,
		scrap: 0,
		wins: 0,
		kills: 0,
		jumps: 0,
		kit: false,
		rescues: { brine: 0, cinder: 0, rime: 0, verdant: 0, umbra: 0 },
		fit: { frame, guns: ['rotary', 'laser'], armor: 0, power: 0, cooling: 0, difficulty: 1, ally: false },
		fleet: [frame],
		crew: { ren: null, pip: null, moss: null },
		branches: { brine: 'locked', cinder: 'locked', rime: 'locked', verdant: 'locked', umbra: 'locked' },
		complete: false,
		operations: newOperations(),
		exchange: newExchange(),
	};
};
export const companyName = function (c: Company) {
	return c.flag + ' ' + c.trade;
};
export const staffed = function (c: Company, planet: Planet) {
	return c.branches[planet] === 'freight' || c.branches[planet] === 'salvage';
};
export const stations = function (c: Company) {
	return worlds.filter((p) => staffed(c, p)).length;
};
export const rank = function (c: Company) {
	if (c.complete && worlds.every((p) => c.rescues[p] > 0)) return 'Fleet master';
	return c.complete ? 'Lifeline' : stations(c) >= 4 ? 'Vanguard' : stations(c) >= 2 ? 'Pathfinder' : c.wins >= 1 ? 'Salvor' : 'Rookie';
};
const jumps = function (c: Company, dest: Planet) {
	const delta = Math.abs(worlds.indexOf(c.planet) - worlds.indexOf(dest));
	return Math.min(delta, worlds.length - delta);
};
export const travelDays = function (c: Company, dest: Planet) {
	return dest === c.planet ? 0 : 1 + jumps(c, dest) * 2;
};
export const pricing = function (c: Company, dest: Planet) {
	if (dest === c.planet || staffed(c, dest)) return 0;
	const fare = jumps(c, dest) * 200 + 100;
	return c.crew.moss === null ? fare : c.crew.moss >= 3 ? 0 : fare / 2;
};
export type Order =
	| Repair
	| { kind: 'wait' }
	| { kind: 'jump'; to: Planet }
	| { kind: 'kit' }
	| { kind: 'recruit'; id: Specialist }
	| { kind: 'commission'; frame: Frame }
	| { kind: 'branch'; station: Station };
export const quote = function (c: Company, order: Order) {
	switch (order.kind) {
		case 'repair':
			return estimate(c, order)?.amount ?? null;
		case 'wait':
			return nextEvent(c) ? 0 : null;
		case 'kit':
			return c.kit ? null : 1100;
		case 'jump':
			return order.to === c.planet ? null : pricing(c, order.to);
		case 'recruit':
			return c.crew[order.id] === null ? staff[order.id].price : null;
		case 'commission':
			return c.fleet.includes(order.frame) ? null : framePrice[order.frame];
		case 'branch': {
			const branch = c.branches[c.planet];
			if (branch === 'locked' || branch === order.station) return null;
			return branch === 'permit' ? stationPrice : 600;
		}
	}
};
export const execute = function (c: Company, order: Order) {
	const amount = quote(c, order);
	if (amount === null || amount > c.credits) return false;
	c.credits -= amount;
	switch (order.kind) {
		case 'repair': {
			const job = estimate(c, order);
			if (!job) throw new Error('Invalid work order');
			const ops = ledger(c);
			const rig = ops.rigs[order.frame];
			rig.ready = ops.day + job.days;
			rig.patch = order.patch;
			ops.repairs += amount;
			break;
		}
		case 'wait':
			advance(c, nextEvent(c));
			break;
		case 'kit':
			c.kit = true;
			break;
		case 'jump':
			advance(c, travelDays(c, order.to));
			c.planet = order.to;
			c.jumps++;
			break;
		case 'recruit':
			c.crew[order.id] = 0;
			if (order.id === 'ren') c.fit.ally = true;
			break;
		case 'commission':
			c.fleet.push(order.frame);
			c.fit.frame = order.frame;
			break;
		case 'branch':
			c.branches[c.planet] = order.station;
			break;
	}
	return true;
};
export const offers = function (c: Company): Work[] {
	const list: Work[] = ['rescue', 'strike'];
	if (c.branches[c.planet] === 'locked') list.unshift('charter');
	if (staffed(c, c.planet)) list.push('mayday');
	if (!c.complete && stations(c) === worlds.length && c.planet === 'brine') list.unshift('finale');
	return list;
};
export const forecast = function (c: Company) {
	const pip = c.crew.pip;
	return {
		credits: worlds.filter((p) => c.branches[p] === 'freight').length * 250,
		scrap: worlds.filter((p) => c.branches[p] === 'salvage').length + (pip === null ? 0 : pip >= 3 ? 2 : 1),
	};
};
export const operatorFit = function (c: Company): Loadout {
	const ren = c.crew.ren;
	return { ...c.fit, ally: wingReady(c), wingVeteran: ren !== null && ren >= 3, kit: c.kit };
};
export const premium = 500;
export const deadline = 100;
export const meetsBonus = function (job: Work, sim: Sim) {
	if (job === 'rescue') return sim.player.hp >= sim.player.maxHp * 0.75;
	if (job === 'strike') return sim.time <= deadline;
	return sim.player.left > 0 && sim.player.right > 0;
};
export const settleJob = function (c: Company, offer: Posting, sim: Sim) {
	if (sim.status !== 'won' || offer.serial !== c.wins || offer.planet !== c.planet || !offers(c).includes(offer.job)) return;
	const earned = meetsBonus(offer.job, sim);
	const income = forecast(c);
	const credits = offer.credits + income.credits + (earned ? premium : 0);
	const scrap = offer.scrap + income.scrap;
	const withheld = collectDues(c, credits);
	c.credits += credits - withheld;
	c.scrap += scrap;
	c.wins++;
	const salvage = recover(c, offer, sim);
	c.kills += sim.kills;
	if (offer.job === 'charter') c.branches[c.planet] = 'permit';
	if (offer.job === 'mayday') c.rescues[c.planet]++;
	if (offer.job === 'finale') c.complete = true;
	const promoted: Specialist[] = [];
	for (const id of specialists) {
		const count = c.crew[id];
		if (count === null || (id === 'ren' && !sim.loadout.ally)) continue;
		c.crew[id] = count + 1;
		if (count === 2) promoted.push(id);
	}
	return { credits, scrap, earned, promoted, income, withheld, salvage };
};

const natural = function (v: unknown, max = Number.MAX_SAFE_INTEGER): v is number {
	return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= max;
};
const isFrame = function (v: unknown): v is Frame {
	return v === 'medium' || v === 'heavy' || v === 'light';
};
const isGun = function (v: unknown): v is Gun {
	return v === 'laser' || v === 'shotgun' || v === 'rotary' || v === 'railgun' || v === 'plasma';
};
const record = function (v: unknown): v is Record<string, unknown> {
	return !!v && typeof v === 'object' && !Array.isArray(v);
};
export const validCompany = function (v: unknown): v is Company {
	if (!record(v)) return false;
	const { flag, trade, planet, credits, scrap, wins, kills, jumps, fleet, fit, crew, branches, complete, kit, rescues } = v;
	if (!flags.some((f) => f === flag) || !trades.some((t) => t === trade) || !worlds.some((p) => p === planet)) return false;
	if (!natural(credits) || !natural(scrap) || !natural(wins) || !natural(kills) || !natural(jumps) || typeof complete !== 'boolean')
		return false;
	if (typeof kit !== 'boolean' || !record(rescues) || !worlds.every((p) => natural(rescues[p], wins))) return false;
	if (!record(crew) || !specialists.every((id) => crew[id] === null || natural(crew[id], wins))) return false;
	if (
		!record(branches) ||
		!worlds.every((p) => {
			const state = branches[p];
			return state === 'freight' || state === 'salvage' || (!complete && (state === 'locked' || state === 'permit'));
		})
	)
		return false;
	if (!Array.isArray(fleet) || !fleet.every(isFrame) || new Set(fleet).size !== fleet.length || !record(fit)) return false;
	if ('kit' in fit || 'wingVeteran' in fit) return false;
	const { frame, guns, armor, power, cooling, difficulty, ally, livery } = fit;
	if (livery !== undefined && livery !== 'standard' && !worlds.some((p) => p === livery && rescues[p])) return false;
	return (
		isFrame(frame) &&
		fleet.includes(frame) &&
		Array.isArray(guns) &&
		guns.length === 2 &&
		guns.every(isGun) &&
		validExchange(v['exchange'], guns) &&
		validOperations(v['operations'], fleet, crew['ren'] !== null) &&
		validFireMode(fit['fireMode']) && validRack(fit['rack']) &&
		natural(armor, 3) &&
		natural(power, 3) &&
		natural(cooling, 3) &&
		difficulty === 1 &&
		ally === (crew['ren'] !== null)
	);
};
