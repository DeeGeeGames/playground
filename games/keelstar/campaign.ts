import { autoBattle, createBattle, stats, survivors, type Battle, type Kind, type Side, type Theater } from './combat';

export type Force = 0 | 1 | 2;
export type Owner = Force | -1;
export type Size = 9 | 12 | 15;
export type Difficulty = 'cadet' | 'captain' | 'admiral';
export type Biome = 'Terran' | 'Glacial' | 'Dune' | 'Volcanic' | 'Ocean' | 'Amethyst';

export interface Planet {
	id: number;
	name: string;
	biome: Biome;
	x: number;
	y: number;
	links: number[];
	income: number;
	owner: Owner;
	roster: Kind[];
	spent: boolean;
}

export interface War {
	from: number;
	to: number;
	cargo: Kind[];
	battle: Battle;
	delegated?: true;
}

export interface Campaign {
	seed: number;
	size: Size;
	difficulty: Difficulty;
	round: number;
	planets: Planet[];
	credits: [number, number, number];
	active: Force;
	orders: number;
	war: War | null;
	winner: Force | null;
	finalWorld?: number;
	log: string[];
	lastStand?: { round: number; world: number; rival: 1 | 2; log: string[] };
	captures?: { world: number; rival: 1 | 2 }[];
}

export const faction: Record<Owner, string> = {
	0: 'Sol Accord', 1: 'Ember Pact', 2: 'Violet Crown', [-1]: 'Independent',
};
export const cost: Record<Kind, number> = { frigate: 4, cruiser: 6, scout: 3, titan: 5 };
// A larger front can sustain a breakthrough instead of trading the same two
// worlds forever. Capture bonuses start next turn, like production.
export const orderLimit = function (worlds: number) {
	return 2 + Math.floor(worlds / 4);
};

const theaters: Theater[] = ['space', 'ground'];
const wing = function (units: readonly Kind[], theater: Theater) {
	return units.filter(unit => stats[unit].theater === theater);
};

const names = [
	'Kora', 'Orion', 'Helix', 'Rime', 'Nix', 'Vale', 'Eos', 'Sagan', 'Vesta', 'Arc', 'Atlas',
	'Lumen', 'Nova', 'Rhea', 'Zion', 'Tau', 'Juno', 'Leto', 'Indra', 'Aster', 'Io', 'Lyra',
];
const biomes: Biome[] = ['Glacial', 'Dune', 'Volcanic', 'Ocean', 'Amethyst', 'Terran'];

interface Point { x: number; y: number }

const distanceSq = function (a: Point, b: Point) {
	return ((a.x - b.x) * 1.5) ** 2 + (a.y - b.y) ** 2;
};

const layout = function (seed: number, size: Size) {
	let state = seed;
	const random = function () {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return state / 2 ** 32;
	};
	const worlds: Planet[] = [];
	const labels = [...names];
	const terrain: Biome[] = [];
	const position = function (id: number) {
		if (id === 0) return { x: .04 + random() * .05, y: .42 + random() * .16 };
		if (id < 3) return { x: .82 + random() * .16, y: Math.abs(id - 1 - random() * .12) };
		// Choose well-spaced samples in screen space, without imposing a regular lattice.
		let best = { x: 0, y: 0 };
		let score = 0;
		for (let i = 0; i < 50; i++) {
			const point = { x: random(), y: random() };
			const nearest = Math.min(...worlds.map(p => distanceSq(point, p)));
			if (nearest > score) {
				best = point;
				score = nearest;
			}
		}
		return best;
	};

	for (let id = 0; id < size; id++) {
		const owner = id === 0 || id === 1 || id === 2 ? id : -1;
		if (terrain.length === 0) terrain.push(...biomes);
		const biome = id === 0 ? 'Terran' : terrain.splice(Math.floor(random() * terrain.length), 1)[0] ?? 'Dune';
		const name = labels.splice(Math.floor(random() * labels.length), 1)[0] ?? String(id);
		const income = owner === -1 ? 2 + Math.floor(random() * 3) : 3;
		const roster: Kind[] = [];
		if (owner !== -1) roster.push('frigate', 'cruiser', 'scout', 'titan');
		else {
			if (random() < .55) roster.push(income === 4 ? 'cruiser' : 'frigate');
			if (random() < .7) roster.push(income === 4 ? 'titan' : 'scout');
		}
		worlds.push({ id, ...position(id), owner, name, income, biome, roster, links: [], spent: false });
	}

	// Gabriel graph. Empty diameter disks keep lanes clear and include the spanning tree.
	for (const a of worlds) {
		for (const b of worlds) {
			if (b.id <= a.id) continue;
			const span = distanceSq(a, b);
			if (worlds.some(p => distanceSq(a, p) + distanceSq(p, b) < span)) continue;
			a.links.push(b.id);
			b.links.push(a.id);
		}
	}
	for (const a of worlds) {
		a.links.sort((b, c) => distanceSq(a, worlds[b] ?? a) - distanceSq(a, worlds[c] ?? a));
	}
	return worlds;
};

const galaxy = function (seed: number, size: Size) {
	let worlds = layout(seed, size);
	// Give each home at least two independent neighbors and a buffer before first contact.
	for (let i = 1; i <= 32; i++) {
		if (worlds.slice(0, 3).every(p => p.links.length >= 2 && p.links.every(id => id >= 3))) break;
		worlds = layout(seed + i * 32872417, size);
	}
	const first = worlds[0]?.links.find(id => id >= 3);
	const target = first === undefined ? undefined : worlds[first];
	// Teach both theaters. Richer first destinations can field a heavy unit
	// and even a second light unit in the other theater. Use existing map
	// features so the layout, income and routes of v1 saves stay identical.
	if (target) {
		const cruiser = target.biome === 'Ocean' || target.biome === 'Glacial' || target.biome === 'Amethyst';
		if (target.income === 4) target.roster = cruiser ? ['cruiser', 'scout', 'scout'] : ['frigate', 'frigate', 'titan'];
		else if (target.income === 3) target.roster = cruiser ? ['cruiser', 'scout'] : ['frigate', 'titan'];
		else target.roster = ['frigate', 'scout'];
	}
	return worlds;
};

export const newCampaign = function (seed: number, size: Size = 9, difficulty: Difficulty = 'captain'): Campaign {
	return {
		seed: seed >>> 0, size, difficulty, round: 1, planets: galaxy(seed >>> 0, size),
		credits: [6, 0, 0], active: 0, orders: orderLimit(1), war: null, winner: null, log: [],
	};
};

export const income = function (c: Campaign, f: Force) {
	const yieldTotal = c.planets.reduce((sum, p) => sum + (p.owner === f ? p.income : 0), 0);
	const bonus = f === 0 ? c.difficulty === 'cadet' : c.difficulty === 'admiral';
	return yieldTotal ? yieldTotal + 4 + (bonus ? 2 : 0) : 0;
};

const report = function (c: Campaign, text: string) {
	c.log.unshift(`${c.round} · ${text}`);
	c.log.length = Math.min(c.log.length, 24);
};

export const canBuy = function (c: Campaign, id: number, kind: Kind): boolean {
	const p = c.planets[id];
	return c.winner === null && !c.war && p?.owner === c.active && c.credits[c.active] >= cost[kind]
		&& wing(p.roster, stats[kind].theater).length < 4;
};

export const buy = function (c: Campaign, id: number, kind: Kind) {
	const p = c.planets[id];
	if (!p || !canBuy(c, id, kind)) return false;
	c.credits[c.active] -= cost[kind];
	p.roster.push(kind);
	return true;
};

const remove = function (roster: Kind[], cargo: readonly Kind[]) {
	for (const unit of cargo) {
		const index = roster.indexOf(unit);
		if (index < 0) return false;
		roster.splice(index, 1);
	}
	return true;
};

export const routeError = function (c: Campaign, from: number, to: number, cargo: readonly Kind[]) {
	const a = c.planets[from];
	const b = c.planets[to];
	if (c.war || c.winner !== null || a?.owner !== c.active) return 'No command here';
	if (c.orders === 0) return 'No orders left';
	if (a.spent) return 'Already moved this turn';
	if (!b || !a.links.includes(to)) return 'Choose a linked world';
	if (!cargo.length || !remove([...a.roster], cargo)) return 'Select available units';
	if (b.owner !== c.active) {
		if (theaters.some(t => !wing(cargo, t).length)) return 'Take a ship and a mech';
	} else if (theaters.some(t => wing([...b.roster, ...cargo], t).length > 4)) {
		return 'Limit of 4 ships and 4 mechs';
	}
	return null;
};

export const battleSeed = function (c: Campaign, a: Planet, b: Planet) {
	return c.seed + c.round * 256 + a.id * 16 + b.id;
};

const invade = function (c: Campaign, a: Planet, b: Planet, cargo: Kind[]) {
	for (const t of theaters) {
		const defenders = wing(b.roster, t);
		if (!defenders.length) continue;
		const battle = createBattle(t, wing(cargo, t), defenders, battleSeed(c, a, b));
		c.war = { from: a.id, to: b.id, cargo, battle };
		return;
	}
	const previous = b.owner;
	b.owner = c.active;
	b.roster = cargo;
	b.spent = true;
	report(c, `${faction[c.active]} took ${b.name}`);
	if (c.active !== 0 && !c.lastStand) {
		const alive = c.planets.some(p => p.owner === 0);
		if (alive || previous === 0) (c.captures ??= []).push({ world: b.id, rival: c.active });
		if (!alive && previous === 0) {
			c.lastStand = { round: c.round, world: b.id, rival: c.active, log: [...c.log] };
		}
	}
	if (c.planets.every(p => p.owner === c.active)) {
		c.winner = c.active;
		c.finalWorld = b.id;
	}
};

export const deploy = function (c: Campaign, from: number, to: number, cargo: readonly Kind[]) {
	const a = c.planets[from];
	const b = c.planets[to];
	if (!a || !b || routeError(c, from, to, cargo)) return false;
	// Copy before changing the garrison. A full deployment can pass the roster itself.
	const fleet = [...cargo];
	remove(a.roster, fleet);
	c.orders--;
	a.spent = true;
	if (b.owner === c.active) {
		b.roster.push(...fleet);
		b.spent = true;
		report(c, `${b.name} reinforced from ${a.name}`);
	} else {
		invade(c, a, b, fleet);
	}
	return true;
};

export const lossReport = function (battle: Battle, side: Side) {
	const lost = battle.units.filter(u => u.side === side && !u.hp).map(u => u.kind);
	if (!lost.length) return '';
	const names = Array.from(new Set(lost), kind => lost.filter(k => k === kind).length + '× ' + stats[kind].name);
	const value = lost.reduce((total, k) => total + cost[k], 0);
	return 'Lost ' + names.join(', ') + ' · ' + value + ' credits to rebuild';
};

export const settleBattle = function (c: Campaign) {
	const war = c.war;
	if (!war || war.battle.winner === null) return;
	const a = c.planets[war.from];
	const b = c.planets[war.to];
	if (!a || !b) return;
	const battle = war.battle;
	if (c.active === 0 || b.owner === 0) {
		const losses = lossReport(battle, c.active === 0 ? 0 : 1);
		if (losses) report(c, b.name + (battle.theater === 'space' ? ' orbit · ' : ' surface · ') + losses);
	}
	const reserve = (units: Kind[]) => units.filter(k => stats[k].theater !== battle.theater);
	const cargo = [...reserve(war.cargo), ...survivors(battle, 0)];
	b.roster = [...reserve(b.roster), ...survivors(battle, 1)];
	c.war = null;
	if (battle.winner === 0) {
		invade(c, a, b, cargo);
	} else {
		a.roster.push(...cargo);
		report(c, `${b.name} held against ${faction[c.active]}`);
	}
};

export const endTurn = function (c: Campaign) {
	if (c.war || c.winner !== null) return;
	if (c.active === 0) c.captures = [];
	do {
		c.active = c.active === 0 ? 1 : c.active === 1 ? 2 : 0;
		if (c.active === 0) c.round++;
	} while (!c.planets.some(p => p.owner === c.active));
	c.orders = orderLimit(c.planets.filter(p => p.owner === c.active).length);
	c.credits[c.active] += income(c, c.active);
	for (const p of c.planets) p.spent = false;
};

const frontier = function (c: Campaign, p: Planet) {
	return c.planets.filter(b => p.links.includes(b.id) && b.owner !== c.active);
};

// Compare fronts by the cost to field an advantage in *both* theaters.
// A strong armada cannot compensate for a missing landing force.
const shortage = function (a: Planet, b: Planet, t: Theater) {
	return Math.min(4, wing(b.roster, t).length + 1) - wing(a.roster, t).length;
};

const target = function (c: Campaign) {
	const options = c.planets.flatMap(a => {
		if (a.owner !== c.active || a.spent) return [];
		return frontier(c, a).map(b => {
			const need = theaters.reduce((n, t) => n + Math.max(0, shortage(a, b, t)), 0);
			// Vary close choices across turns, reproducibly after a reload.
			const hash = Math.imul(c.seed + c.round * 73 + a.id * 13 + b.id, 2654435761);
			const jitter = (hash >>> 0) / 2 ** 32 * 3;
			// Ember raids thin orbital defenses. Violet contests rich worlds.
			const priority = c.active === 1 ? -wing(b.roster, 'space').length : b.income;
			const score = jitter + b.income + (b.owner === -1 ? 0 : 2) - need * 4 - b.roster.length + priority;
			return { a, b, score };
		});
	});
	return options.sort((x, y) => y.score - x.score)[0];
};

const preferredHeavy = function (c: Campaign) {
	return c.active === 1 ? 'titan' : 'cruiser';
};

const recruit = function (c: Campaign, a: Planet, b: Planet | undefined) {
	const heavy = preferredHeavy(c);
	const gap = (t: Theater) => b ? shortage(a, b, t) : 1 - wing(a.roster, t).length;
	while (gap('space') > 0 || gap('ground') > 0) {
		const space = gap('space') >= gap('ground');
		const reserve = (space ? cost.scout : cost.frigate) * Math.max(0, gap(space ? 'ground' : 'space'));
		const light = space ? 'frigate' : 'scout';
		const kind = stats[heavy].theater === stats[light].theater && c.credits[c.active] >= cost[heavy] + reserve
			? heavy : light;
		if (!buy(c, a.id, kind)) break;
	}
};

const finishCPU = function (c: Campaign) {
	const vulnerable = c.planets.filter(a => a.owner === c.active && frontier(c, a).some(b => b.owner !== -1));
	const heavy = preferredHeavy(c);
	for (const a of vulnerable.sort((a, b) => a.roster.length - b.roster.length)) {
		recruit(c, a, undefined);
		if (a.income === 4 && wing(a.roster, stats[heavy].theater).length < 2) buy(c, a.id, heavy);
	}
	endTurn(c);
};

const resolveRivals = function (c: Campaign) {
	while (c.war) {
		c.war.battle = autoBattle(c.war.battle);
		settleBattle(c);
	}
};

export const stepCPU = function (c: Campaign) {
	if (c.active === 0 || c.war || c.winner !== null) return;
	const route = c.orders > 0 ? target(c) : undefined;
	if (!route) return finishCPU(c);
	const { a, b } = route;
	recruit(c, a, b);
	if (theaters.some(t => shortage(a, b, t) > (wing(b.roster, t).length ? 1 : 0))) return endTurn(c);

	const exposed = frontier(c, a).some(p => p !== b && p.owner !== -1);
	const cargo = theaters.flatMap(t => {
		const team = wing(a.roster, t);
		return exposed && shortage(a, b, t) < 0 ? team.slice(1) : team;
	});
	if (!deploy(c, a.id, b.id, cargo)) return endTurn(c);
	if (b.owner !== 0) resolveRivals(c);
};
