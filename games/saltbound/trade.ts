import { available, gunList } from './career';
import { worlds, type Company, type Posting, type Work } from './company';
import type { Planet } from './campaign';
import type { Enemy, Gun, Sim } from './types';

export const deals = [
	{ name: 'Split', credits: 0, shares: 0 },
	{ name: 'Cash', credits: 350, shares: -2 },
	{ name: 'Recovery', credits: -350, shares: 2 },
] as const;
type Deal = (typeof deals)[number]['name'];
type Stock = Record<Gun, number>;
export interface Exchange {
	stock: Stock; // includes mounted arms
	wrecks: Stock;
	shares: number;
	standing: Record<Planet, number>;
	deal: Deal;
}

export const newExchange = function (): Exchange {
	return {
		stock: { rotary: 1, laser: 1, shotgun: 1, railgun: 0, plasma: 0 },
		wrecks: { rotary: 0, laser: 0, shotgun: 0, railgun: 0, plasma: 0 },
		shares: 0,
		standing: { brine: 0, cinder: 0, rime: 0, verdant: 0, umbra: 0 },
		deal: 'Split',
	};
};

const record = function (v: unknown): v is Record<string, unknown> {
	return !!v && typeof v === 'object' && !Array.isArray(v);
};
const count = function (v: unknown, max = Number.MAX_SAFE_INTEGER): v is number {
	return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= max;
};
const mounted = function (guns: readonly Gun[], gun: Gun) {
	return guns.filter((slot) => slot === gun).length;
};
export const validExchange = function (v: unknown, guns: readonly Gun[]) {
	if (v === undefined) return true;
	if (!record(v)) return false;
	const { stock, wrecks, shares, standing, deal } = v;
	if (!record(stock) || !record(wrecks) || !record(standing) || !count(shares)) return false;
	return (
		deals.some((option) => option.name === deal) &&
		worlds.every((p) => count(standing[p], 5)) &&
		gunList.every((gun) => {
			const owned = stock[gun];
			return count(owned, 2) && owned >= mounted(guns, gun) && count(wrecks[gun]);
		})
	);
};

// A pre-exchange save had unlimited use of both mounts for every gun unlocked.
// Grant the equivalent pair on its first transaction, using pre-settlement wins.
export const inventory = function (c: Company, wins = c.wins): Exchange {
	if (c.exchange) return c.exchange;
	const book = newExchange();
	for (const gun of [...available(wins), ...c.fit.guns]) book.stock[gun] = 2;
	return book;
};
export const armChoices = function (c: Company, slot: number) {
	if (slot !== 0 && slot !== 1) return [];
	const { stock } = inventory(c);
	return gunList.filter((gun) => stock[gun] > 0);
};
export const fitArm = function (c: Company, slot: number, gun: Gun) {
	if (!armChoices(c, slot).includes(gun)) return false;
	const book = inventory(c);
	const [left, right] = c.fit.guns;
	const other = slot === 0 ? right : left;
	if (other === gun && book.stock[gun] === 1) c.fit.guns = [right, left];
	else c.fit.guns = slot === 0 ? [gun, right] : [left, gun];
	c.exchange = book;
	return true;
};

export const formatShares = function (n: number) {
	return n + (n === 1 ? ' share' : ' shares');
};
export const terms = function (c: Company, choice: Deal = c.exchange?.deal ?? 'Split') {
	const deal = deals.find((option) => option.name === choice) ?? deals[0];
	const standing = c.exchange?.standing[c.planet] ?? 0;
	const tier = Math.floor(standing / 2);
	return {
		name: deal.name,
		standing,
		credits: deal.credits + tier * 100,
		shares: 2 + deal.shares + tier,
	};
};
export const negotiate = function (c: Company, choice: Deal) {
	c.exchange ??= inventory(c);
	c.exchange.deal = choice;
};
export const rights = function (job: Work) {
	return job === 'strike' ? 1 : job === 'mayday' || job === 'finale' ? 2 : 0;
};

// The breakers recut hull components into compatible arms. Disabled weapon
// assemblies leave no usable parts, so a precision kill has economic value.
const parts = {
	tank: 'shotgun', turret: 'railgun', drone: 'laser', light: 'rotary', medium: 'plasma', heavy: 'railgun', boss: 'plasma',
} satisfies Record<Enemy, Gun>;
export const recover = function (c: Company, offer: Posting, sim: Sim) {
	const book = inventory(c, offer.serial);
	const port = offer.planet;
	book.standing[port] = Math.min(5, book.standing[port] + 1);
	book.shares += offer.shares;
	let wrecks = 0;
	for (const u of sim.units) {
		if (u.team !== 'hostile' || u.kind === 'tower' || u.hp > 0 || (u.left <= 0 && u.right <= 0)) continue;
		book.wrecks[parts[u.kind]]++;
		wrecks++;
	}
	c.exchange = book;
	return { wrecks, standing: book.standing[port] };
};

const market = {
	rotary: { credits: 800, shares: 2, origin: 'brine' },
	laser: { credits: 1200, shares: 3, origin: 'verdant' },
	shotgun: { credits: 950, shares: 3, origin: 'cinder' },
	railgun: { credits: 2100, shares: 5, origin: 'rime' },
	plasma: { credits: 2600, shares: 6, origin: 'umbra' },
} satisfies Record<Gun, { credits: number; shares: number; origin: Planet }>;
export const prices = function (c: Company, gun: Gun) {
	const book = inventory(c);
	const { credits, shares, origin } = market[gun];
	const discount = book.standing[c.planet] * 3 + (c.planet === origin ? 10 : 0);
	const installed = mounted(c.fit.guns, gun);
	return {
		owned: book.stock[gun], installed, wrecks: book.wrecks[gun], shares, discount, origin,
		buy: Math.round(credits * (100 - discount) / 100),
		sell: Math.floor(credits * 0.4),
	};
};

export type Transaction = 'buy' | 'sell' | 'claim' | 'strip';
export const trade = function (c: Company, gun: Gun, action: Transaction) {
	const { owned, installed, buy, sell, wrecks, shares } = prices(c, gun);
	const book = inventory(c);
	switch (action) {
		case 'buy':
			if (owned === 2 || c.credits < buy) return false;
			c.credits -= buy;
			book.stock[gun]++;
			break;
		case 'sell':
			if (owned <= installed) return false;
			c.credits += sell;
			book.stock[gun]--;
			break;
		case 'claim':
			if (owned === 2 || !wrecks || book.shares < shares) return false;
			book.shares -= shares;
			book.wrecks[gun]--;
			book.stock[gun]++;
			break;
		case 'strip':
			if (!wrecks || !book.shares) return false;
			book.shares--;
			book.wrecks[gun]--;
			c.scrap++;
			break;
	}
	c.exchange = book;
	return true;
};
