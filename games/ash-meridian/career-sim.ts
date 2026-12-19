import { frames, weapons, type BattleConfig, type BattleResult, type Deployment, type Frame, type Weapon } from './model';
import { dossier, factions, flags, manifest, missions, objectives, routes, world, worlds, type Flag, type Post } from './career-data';

export interface Pilot {
	id: number;
	gunnery: number;
	piloting: number;
	xp: number;
	kills: number;
	sorties: number;
	ready: number;
}

export interface Mech {
	id: number;
	frame: Frame;
	pilot: number | null;
	active: boolean;
	loadout: Weapon[];
	condition: number;
}

export const sections = ['Sector', 'Contracts', 'Hangar', 'Crew', 'Market', 'Ledger'] as const;
export type Section = typeof sections[number];
export const channels = ['ship', 'transit', 'action'] as const;
export type Channel = typeof channels[number];

interface Report {
	won: boolean;
	status: string;
	summary: string;
	changes: string[];
}

export interface Career {
	day: number;
	funds: number;
	location: number;
	nextId: number;
	owners: Flag[];
	forts: number[];
	rep: Record<Flag, number>;
	wins: number;
	sorties: number;
	kills: number;
	taken: number;
	sites: number[];
	fleet: Mech[];
	pilots: Pilot[];
	lost: number[];
	posts: Post[];
	stock: Weapon[];
	log: string[];
	panel: Section;
	selected: number;
	job: number;
	dispatch: Channel | null;
	nextDispatch: number;
	stories: Record<Channel, number>;
	slot: number;
	salvage: boolean;
	active: number | null;
	report: Report | null;
	status: 'running' | 'scored' | 'extended' | 'broke';
	notice: string;
}

export const charterDays = 180;
export const debtLimit = 150;
export const drops = 4;
export const berths = 8;
export const minimum = 30;
export const stockLimit = 64;
export const arsenal: Weapon[] = ['spark', 'beam', 'lance', 'ion', 'slug', 'gun', 'maul', 'swarm', 'needle', 'breach'];

export const recruit = function (id: number): Pilot {
	const { gunnery, piloting } = dossier(id);
	return { id, gunnery, piloting, xp: 0, kills: 0, sorties: 0, ready: 0 };
};

export const newMech = function (id: number, frame: Frame, pilot: number | null): Mech {
	return { id, frame, pilot, active: pilot !== null, condition: 100, loadout: [...frames[frame].loadout] };
};

export const startCareer = function (): Career {
	return {
		day: 1, funds: 220, location: 4, nextId: 4,
		owners: worlds.map(w => w.founder), forts: worlds.map(() => 0),
		rep: { kiln: 0, vela: 0, oriel: 0 }, wins: 0, sorties: 0, kills: 0, taken: 0, sites: [],
		fleet: [newMech(1, 'rook', 0), newMech(2, 'adder', 1), newMech(3, 'kite', 2)],
		pilots: [0, 1, 2].map(recruit), lost: [], posts: [], stock: ['beam', 'spark'],
		log: ['01   •   Axle issued a 180-day mercenary charter.'], panel: 'Sector', selected: 4, slot: 0,
		dispatch: null, nextDispatch: 10, stories: { ship: 0, transit: 0, action: 0 },
		job: 0, salvage: false, active: null, report: null, status: 'running', notice: '',
	};
};

export const owner = function (c: Career, id = c.location): Flag {
	return c.owners[id] ?? world(id).founder;
};

export const secured = function (c: Career) {
	return c.wins >= 8 && c.sites.length >= 4;
};

export const wages = function (c: Career) {
	return 24 + c.pilots.length * 8 + c.posts.length * 12;
};

export const payday = function (c: Career) {
	return 30 - (c.day - 1) % 30;
};

export const note = function (c: Career, message: string) {
	c.log.unshift(`${String(c.day).padStart(2, '0')}   •   ${message}`);
	c.log.length = Math.min(c.log.length, 24);
};

export const navigate = function (c: Career, panel: Section, selected = panel === 'Sector' ? c.location : panel === 'Contracts' ? c.job : 0) {
	c.panel = panel;
	c.selected = selected;
	if (panel === 'Contracts') c.job = selected;
	c.slot = 0;
	c.notice = '';
};

const capture = function (c: Career, id: number, flag: Flag) {
	c.owners[id] = flag;
	c.forts[id] = 0;
	const message = `${factions[flag].name} took ${world(id).name}.`;
	note(c, message);
	return message;
};

// One skirmish on a border away from the company. Fortified worlds repel one attack.
const raids = function (c: Career) {
	const targets = routes.flatMap((neighbors, index) =>
		neighbors.filter(id => id !== c.location && owner(c, id) !== owner(c, index))
			.map(id => ({ id, invader: owner(c, index) })));
	if (targets.length === 0) return;
	const target = targets[(Math.floor(c.day / 15) * 13 + c.taken) % targets.length];
	if (!target) return;
	if (c.forts[target.id]) {
		c.forts[target.id] = 0;
		note(c, `${world(target.id).name} repelled a raid and lost its garrison.`);
		return;
	}
	capture(c, target.id, target.invader);
};

export const advance = function (c: Career, days: number, channel: Channel = 'ship') {
	const end = c.status === 'extended' ? c.day + days : Math.min(charterDays + 1, c.day + days);
	while (c.day < end) {
		c.day++;
		if ((c.day - 1) % 15 === 0) {
			c.job = 0;
			raids(c);
		}
		if (payday(c) === 30) {
			c.funds -= wages(c);
			note(c, `Payroll paid · −${wages(c)} CR.`);
		}
		if (c.funds < -debtLimit || c.pilots.length === 0) {
			c.status = 'broke';
			return;
		}
		if (c.status === 'running' && c.day > charterDays) c.status = 'scored';
	}
	if (c.day >= c.nextDispatch && (c.status === 'running' || c.status === 'extended')) c.dispatch = channel;
};

export const trip = function (c: Career, id: number) {
	const a = world(c.location);
	const b = world(id);
	const legs = Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) / 100);
	return { days: legs + 2, cost: legs * 5 + 5 };
};

export const mass = function (list: Weapon[]) {
	return list.reduce((sum, w) => sum + weapons[w].tons, 0);
};

export const repair = function (c: Career, mech: Mech) {
	const deficit = (100 - mech.condition) / (c.posts.includes('engineer') ? 2 : 1);
	return { days: Math.ceil(deficit / 25), cost: Math.ceil(frames[mech.frame].price * deficit / 400) };
};

export const price = function (c: Career, base: number, specialist: boolean) {
	const discount = Math.max(-10, Math.min(10, c.rep[owner(c)] * 2)) + (specialist ? 12 : 0);
	return Math.ceil(base * (1 - discount / 100));
};

export const resale = function (m: Mech) {
	const frame = frames[m.frame];
	const gunValue = function (list: Weapon[]) {
		return list.reduce((sum, w) => sum + weapons[w].price, 0);
	};
	return Math.max(0, Math.floor((frame.price - gunValue(frame.loadout) + gunValue(m.loadout)) * m.condition / 200));
};

export const pilotFor = function (c: Career, mech: Mech) {
	return c.pilots.find(p => p.id === mech.pilot);
};

export const readiness = function (c: Career, mech: Mech) {
	const pilot = pilotFor(c, mech);
	if (!pilot) return 'No pilot';
	if (pilot.ready > c.day) return `Med bay · ${pilot.ready - c.day}d`;
	if (mech.condition < minimum) return 'Needs repair';
	if (!mech.loadout.length) return 'Unarmed';
	return '';
};

export const deployable = function (c: Career) {
	return c.fleet.filter(m => m.active && !readiness(c, m));
};

const deployment = function (c: Career): Deployment[] {
	return deployable(c).flatMap(m => {
		const pilot = pilotFor(c, m);
		if (!pilot) return [];
		return [{
			id: `a${m.id}`, frame: m.frame, pilot: dossier(pilot.id).name, portrait: pilot.id,
			gunnery: pilot.gunnery, piloting: pilot.piloting, loadout: [...m.loadout], condition: m.condition,
		}];
	});
};

// A contract takes consecutive entries from its pool, wrapping at the end.
// Strike wings weigh 120–155 t. The heavy artillery pairs stay on sieges.
const threats: Frame[][] = [
	['kite', 'adder', 'kite', 'rook', 'adder'],
	['rook', 'adder', 'rook', 'anvil', 'kite'],
	['crown', 'anvil', 'mortar', 'rook', 'anvil'],
];
const basePay = [104, 218, 310];

export const offer = function (c: Career, index: number) {
	const home = owner(c);
	const seed = 17 + c.location * 541 + c.sorties * 323 + Math.floor((c.day - 1) / 15) * 19 + index * 79;
	const others = flags.filter(f => f !== home);
	const client = index === 0 ? home : others[(index - 1 + c.sorties) % 2] ?? 'kiln';
	const rival = index === 0 ? others[seed % 2] ?? 'vela' : home;
	const objective = objectives[(c.sorties + c.location + index + Math.floor((c.day - 1) / 15)) % objectives.length] ?? 'destroy';
	const pool = threats[index] ?? manifest;
	const enemies: Deployment[] = Array.from({ length: index + 2 }, (_, i) => {
		const frame = pool[(seed + i) % pool.length] ?? 'kite';
		return {
			id: `e${i}`, pilot: `${factions[rival].short} ${i + 1}`, portrait: (seed + i) % 12, frame,
			gunnery: index === 2 ? 3 : 4, piloting: index === 2 ? 4 : 5,
			loadout: [...frames[frame].loadout], condition: 100,
		};
	});
	const reward = Math.round(((basePay[index] ?? 104) + c.rep[client] * 4) * (c.posts.includes('broker') ? 1.2 : 1));
	const spoils = enemies.flatMap(e => e.loadout).sort((a, b) => weapons[b].price - weapons[a].price).slice(0, 3);
	// Keep negotiated salvage cheaper than retail but more expensive than selling it straight back.
	const salvageCost = Math.ceil(spoils.reduce((sum, w) => sum + weapons[w].price, 0) * .6);
	const prize = reward - (c.salvage ? salvageCost : 0);
	const loot = c.salvage ? spoils : [];
	const config: BattleConfig = { seed, objective, biome: world(c.location).biome, allies: deployment(c), enemies };
	const effect = client === home ? 'Fortify' : c.forts[c.location] ? 'Break garrison at' : 'Capture';
	return { client, rival, prize, loot, salvageCost, config, effect, ...missions[objective] };
};

export const activeConfig = function (c: Career): BattleConfig | null {
	return c.active === null ? null : offer(c, c.active).config;
};


const transfer = function (c: Career, client: Flag, won: boolean) {
	const id = c.location;
	if (client === owner(c)) {
		c.forts[id] = 1;
		return `${world(id).name} garrison secured for ${factions[client].short}.`;
	}
	if (c.forts[id]) {
		c.forts[id] = 0;
		return `Garrison broken. One more invasion will take ${world(id).name}.`;
	}
	if (won) c.taken++;
	return capture(c, id, client);
};

export const finishContract = function (career: Career, result: BattleResult): Career {
	if (career.active === null) return career;
	const c = structuredClone(career);
	const { client, rival, prize, loot, config, title } = offer(c, career.active);
	const { won, retreat } = result;
	const pay = won ? prize : 0;
	const sponsor = won ? client : rival;
	const loser = won ? rival : client;
	const duration = Math.min(8, 3 + Math.ceil(result.rounds / 3), c.status === 'running' ? charterDays + 1 - c.day : Infinity);
	const changes: string[] = [];
	c.sorties++;
	c.job = 0;
	c.active = null;
	if (won) c.rep[client] = Math.min(6, c.rep[client] + 2);
	c.rep[loser] = Math.max(-6, c.rep[loser] - 1);
	if (won) {
		c.wins++;
		if (!c.sites.includes(c.location)) c.sites.push(c.location);
		c.funds += pay;
		if (loot.length) {
			const available = Math.max(0, stockLimit - c.stock.length);
			const sold = loot.slice(available).reduce((sum, w) => sum + Math.floor(weapons[w].price / 2), 0);
			c.stock.push(...loot.slice(0, available));
			c.funds += sold;
			const receipt = sold ? ` · Surplus sold +${sold} CR` : '';
			changes.push(`Salvaged ${loot.map(w => weapons[w].name).join(' · ')}${receipt}`);
		}
	}
	const control = transfer(c, sponsor, won);
	for (const unit of config.allies) {
		const outcome = result.units.find(o => o.id === unit.id);
		const mech = c.fleet.find(m => `a${m.id}` === unit.id);
		if (!outcome || !mech) continue;
		mech.condition = Math.min(mech.condition, outcome.condition);
		const pilot = pilotFor(c, mech);
		if (!pilot) continue;
		const name = dossier(pilot.id).name;
		pilot.kills += outcome.kills;
		c.kills += outcome.kills;
		if (outcome.injuries >= 6) {
			changes.push(`${name} killed in action · ${frames[mech.frame].name} recovered`);
			c.lost.push(pilot.id);
			c.pilots = c.pilots.filter(p => p.id !== pilot.id);
			mech.pilot = null;
			continue;
		}
		const xp = (won ? 2 : retreat ? 0 : 1) + outcome.kills;
		const days = outcome.injuries * (c.posts.includes('surgeon') ? 2 : 4);
		if (days) pilot.ready = c.day + days + duration;
		pilot.xp += xp;
		pilot.sorties++;
		changes.push(`${name} +${xp} XP${days ? ` · Med bay ${days}d` : ''} · ${frames[mech.frame].name} ${mech.condition}%`);
	}
	const status = won ? 'Contract paid' : retreat ? 'Withdrew' : 'Contract failed';
	note(c, `${title} · ${status} on ${world(c.location).name} · ${pay} CR.`);
	advance(c, duration, 'action');
	navigate(c, 'Sector');
	c.report = { won, status, summary: `${pay} CR · ${duration} days · ${control}`, changes };
	return c;
};
