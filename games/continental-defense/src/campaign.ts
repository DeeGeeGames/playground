import { countries, isCountry, type Country } from './europe';
import { advance, counterattack, duration, fortify, held, minimumHeld, missions, move, start, type Game } from './game';

type Order = { readonly type: 'build' | 'move'; readonly id: Country } | { readonly type: 'hold' | 'counterattack' };
export type Records = Readonly<Partial<Record<Country, number>>>;
export type Sound = 'full' | 'effects' | 'muted';

export interface Campaign {
	readonly game: Game;
	readonly orders: readonly Order[];
	readonly undo: readonly Game[];
}

export const begin = function (game = start()): Campaign {
	return { game, orders: [], undo: [] };
};

export const issue = function (campaign: Campaign, order: Order): Campaign {
	const { game, orders, undo } = campaign;
	if (order.type === 'counterattack' && !counterattack(game)) return campaign;
	const next = order.type === 'build' ? fortify(game, order.id)
		: order.type === 'move' ? move(game, order.id) : advance(game, order.type);
	if (next === game) return campaign;
	return {
		game: next, orders: [...orders, order],
		undo: order.type === 'build' || order.type === 'move' ? [...undo, game] : [],
	};
};

export const undoOrder = function (campaign: Campaign): Campaign {
	const game = campaign.undo.at(-1);
	if (!game) return campaign;
	return { game, orders: campaign.orders.slice(0, -1), undo: campaign.undo.slice(0, -1) };
};

const recordWin = function (records: Records, game: Game): Records {
	const id = game.mission.reserve;
	if (game.result !== 'won' || (records[id] ?? 0) >= held(game)) return records;
	return { ...records, [id]: held(game) };
};

const isOrder = function (value: unknown): value is Order {
	if (!value || typeof value !== 'object' || !('type' in value)) return false;
	if (value.type === 'hold' || value.type === 'counterattack') return true;
	return (value.type === 'build' || value.type === 'move')
		&& 'id' in value && typeof value.id === 'string' && isCountry(value.id);
};

// Only store the opening and legal orders. Replay restores undo, reports and
// forecasts without trusting a snapshot of the board from browser storage.
export const resume = function (data: unknown): Campaign | undefined {
	if (!data || typeof data !== 'object' || !('operation' in data) || !('seed' in data) || !('orders' in data)) return;
	const { operation, seed, orders } = data;
	const mission = missions.find(m => m.reserve === operation);
	if (!mission || typeof seed !== 'number' || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return;
	// At most one move and one resolution per turn, plus 11 supplies.
	if (!Array.isArray(orders) || orders.length > duration * 3 + 1) return;
	let campaign = begin(start(mission, seed));
	for (const order of orders) {
		if (!isOrder(order)) return;
		const next = issue(campaign, order);
		if (next === campaign) return;
		campaign = next;
	}
	return campaign;
};

const key = 'experiments:continental-defense:v1';

const read = function (): unknown {
	try {
		return JSON.parse(localStorage.getItem(key) ?? 'null');
	} catch {
		return undefined;
	}
};

// A tab restored from the back/forward cache may predate a victory elsewhere.
const bestResults = function (data: unknown, current: Records = {}): Records {
	if (!data || typeof data !== 'object' || !('records' in data)
		|| !data.records || typeof data.records !== 'object') return current;
	const records = { ...current };
	for (const [id, count] of Object.entries(data.records)) {
		if (isCountry(id) && missions.some(m => m.reserve === id) && typeof count === 'number'
			&& Number.isInteger(count) && count >= minimumHeld && count <= countries.length - 3) {
			records[id] = Math.max(count, records[id] ?? 0);
		}
	}
	return records;
};

export const load = function () {
	const data = read();
	let music = true;
	let sound: Sound = 'full';
	let volume = 100;
	if (data && typeof data === 'object') {
		if ('volume' in data && (data.volume === 40 || data.volume === 70)) volume = data.volume;
		if ('sound' in data && (data.sound === 'effects' || data.sound === 'muted')) sound = data.sound;
		if ('music' in data && data.music === false) music = false;
	}
	return { campaign: resume(data) ?? begin(), records: bestResults(data), sound, music, volume };
};

export const save = function ({ game, orders }: Campaign, best: Records, sound: Sound, music: boolean, volume: number) {
	const records = recordWin(bestResults(read(), best), game);
	try {
		localStorage.setItem(key, JSON.stringify({
			operation: game.mission.reserve, seed: game.seed, orders, records, sound, music, volume,
		}));
		return { records, local: true };
	} catch {
		return { records, local: false };
	}
};
