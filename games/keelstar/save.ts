import { newCampaign, orderLimit, type Campaign, type Force, type Planet, type War } from './campaign';
import { isBattle, isRecord, stats, type Kind } from './combat';

const isForce = function (value: unknown): value is Force {
	return value === 0 || value === 1 || value === 2;
};

const natural = function (value: unknown): value is number {
	return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
};

const isLog = function (value: unknown): value is string[] {
	return Array.isArray(value) && value.length <= 24 && value.every(s => typeof s === 'string' && s.length < 128);
};

const isCapture = function (value: unknown, size: number) {
	return isRecord(value) && natural(value['world']) && value['world'] < size
		&& (value['rival'] === 1 || value['rival'] === 2);
};

const isRoster = function (value: unknown): value is Kind[] {
	if (!Array.isArray(value) || value.length > 8) return false;
	const kinds: unknown[] = Array.from(value);
	if (!kinds.every((k): k is Kind => typeof k === 'string' && Object.hasOwn(stats, k))) return false;
	const ships = kinds.filter(k => stats[k].theater === 'space').length;
	return ships <= 4 && kinds.length - ships <= 4;
};

const isPlanet = function (p: unknown, expected: Planet): p is Planet {
	if (!isRecord(p)) return false;
	const { owner, roster, spent, id, x, y, name, biome, income, links } = p;
	return (owner === -1 || isForce(owner)) && typeof spent === 'boolean' && isRoster(roster)
		&& id === expected.id && x === expected.x && y === expected.y
		&& name === expected.name && biome === expected.biome && income === expected.income
		&& Array.isArray(links) && links.length === expected.links.length
		&& expected.links.every((v, i) => v === links[i]);
};

const isWar = function (value: unknown, worlds: Planet[], active: Force): value is War {
	if (!isRecord(value)) return false;
	const { from, to, cargo, battle, delegated } = value;
	if (!natural(from) || !natural(to) || !isRoster(cargo) || !isBattle(battle)) return false;
	if (delegated !== undefined && (delegated !== true || battle.winner === null)) return false;
	const a = worlds[from];
	const b = worlds[to];
	if (!a?.spent || a.owner !== active || !a.links.includes(to) || !b || b.owner === active
		|| (active !== 0 && b.owner !== 0)
		|| !isRoster([...a.roster, ...cargo])) return false;

	// The deployed roster stays intact until the engagement resolves, even for wrecks.
	const deployed = (units: Kind[]) => units.filter(k => stats[k].theater === battle.theater);
	const attackers = deployed(cargo);
	const defenders = deployed(b.roster);
	const combined = [...attackers, ...defenders];
	return attackers.length > 0 && defenders.length > 0 && attackers.length < cargo.length
		&& (battle.theater === 'space' || defenders.length === b.roster.length)
		&& battle.units.length === combined.length
		&& battle.units.every((u, i) => u.kind === combined[i] && u.side === (i < attackers.length ? 0 : 1));
};

const isCampaign = function (value: unknown): value is Campaign {
	if (!isRecord(value)) return false;
	const { seed, size, difficulty, round, planets, credits, active, orders, war, winner, log, captures, lastStand, finalWorld } = value;
	if (!natural(seed) || seed > 0xffffffff || !natural(round) || !round
		|| (size !== 9 && size !== 12 && size !== 15)
		|| (difficulty !== 'cadet' && difficulty !== 'captain' && difficulty !== 'admiral')
		|| !isForce(active) || !natural(orders)
		|| !Array.isArray(credits) || credits.length !== 3 || !credits.every(natural)
		|| !isLog(log)
		|| (finalWorld !== undefined && (winner === null || !natural(finalWorld) || finalWorld >= size))
		|| (captures !== undefined && (!Array.isArray(captures) || captures.length > 10 || !captures.every(v => isCapture(v, size))))
		|| (lastStand !== undefined && (!isRecord(lastStand) || !isCapture(lastStand, size)
			|| !natural(lastStand['round']) || !lastStand['round'] || lastStand['round'] > round || !isLog(lastStand['log'])))
		|| !Array.isArray(planets) || planets.length !== size) return false;

	// Regenerate the immutable map to verify navigation and resource values together.
	const expected = newCampaign(seed, size, difficulty).planets;
	const worlds: unknown[] = Array.from(planets);
	if (!worlds.every((p, i): p is Planet => {
		const world = expected[i];
		return world !== undefined && isPlanet(p, world);
	})) return false;
	const held = worlds.filter(p => p.owner === active).length;
	return held > 0 && orders <= orderLimit(held) && (!lastStand || worlds.every(p => p.owner !== 0))
		&& winner === (held === size ? active : null)
		&& (war === null || (orders < orderLimit(held) && isWar(war, worlds, active)));
};

export const parseCampaign = function (data: unknown): Campaign | null {
	return isCampaign(data) ? data : null;
};
