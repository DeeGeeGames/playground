import { createSaveSlot } from '../../../shared/save-slot';
import { continents, isCountry, type Country } from './geography';
import { advance, counterattack, duration, fortify, held, move, start, type Game } from './game';
import { missions, worldGoals, worldId, worldMission } from './missions';

type Order = { readonly type: 'build' | 'move'; readonly id: Country } | { readonly type: 'hold' | 'counterattack' };
export type Records = Readonly<Partial<Record<string, number>>>;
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
	const id = game.mission.id;
	if (game.result !== 'won' || (records[id] ?? 0) >= held(game)) return records;
	return { ...records, [id]: held(game) };
};

const isOrder = function (value: unknown): value is Order {
	if (!value || typeof value !== 'object' || !('type' in value)) return false;
	if (value.type === 'hold' || value.type === 'counterattack') return true;
	return (value.type === 'build' || value.type === 'move')
		&& 'id' in value && typeof value.id === 'string' && isCountry(value.id);
};

// World records use the same canonical key regardless of the order of selection.
// Original saves identify the four classic operations by their reserve country.
const operationFor = function (id: unknown) {
	if (typeof id !== 'string') return;
	const classic = missions.find(m => m.id === id);
	if (classic) return classic;
	const parts = id.split('+');
	const regions = continents.filter(region => parts.includes(region));
	return regions.length && worldId(regions) === id ? regions : undefined;
};

// Only store the opening and legal orders. Replay restores undo, reports and
// forecasts without trusting a snapshot of the board from browser storage.
export const resume = function (data: unknown): Campaign | undefined {
	if (!data || typeof data !== 'object' || !('operation' in data) || !('seed' in data) || !('orders' in data)) return;
	const { operation, seed, orders } = data;
	if (typeof seed !== 'number' || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return;
	const choice = operationFor(operation);
	if (!choice) return;
	const opening = start(Array.isArray(choice) ? worldMission(choice, seed) : choice, seed);
	// One move and resolution per turn, plus initial supplies and one per later turn.
	if (!Array.isArray(orders) || orders.length > duration * 2 + opening.supplies + duration - 1) return;
	let campaign = begin(opening);
	for (const order of orders) {
		if (!isOrder(order)) return;
		const next = issue(campaign, order);
		if (next === campaign) return;
		campaign = next;
	}
	return campaign;
};

const key = 'experiments:continental-defense:v1';

const bestResults = function (data: unknown): Records {
	if (!data || typeof data !== 'object' || !('records' in data)
		|| !data.records || typeof data.records !== 'object') return {};
	const records: Partial<Record<string, number>> = {};
	for (const [id, count] of Object.entries(data.records)) {
		const choice = operationFor(id);
		const goals = Array.isArray(choice) ? worldGoals(choice) : choice;
		if (goals && typeof count === 'number' && Number.isInteger(count)
			&& count >= goals.minimumHeld && count <= goals.maximumHeld) {
			records[id] = count;
		}
	}
	return records;
};

export const load = function () {
	const slot = createSaveSlot(key);
	let data: unknown;
	let campaign: Campaign | undefined;
	let local = true;
	try {
		const raw = slot.read();
		if (raw !== null) {
			data = JSON.parse(raw);
			campaign = resume(data);
			if (!campaign) local = false;
		}
	} catch {
		local = false;
	}
	if (!local) slot.protect();
	let music = true;
	let sound: Sound = 'full';
	let volume = 100;
	if (data && typeof data === 'object') {
		if ('volume' in data && (data.volume === 40 || data.volume === 70)) volume = data.volume;
		if ('sound' in data && (data.sound === 'effects' || data.sound === 'muted')) sound = data.sound;
		if ('music' in data && data.music === false) music = false;
	}
	return { campaign: campaign ?? begin(), records: bestResults(data), sound, music, volume, slot, local };
};

export const save = function (
	slot: ReturnType<typeof createSaveSlot>, { game, orders }: Campaign, best: Records, sound: Sound, music: boolean, volume: number,
) {
	const records = recordWin(best, game);
	const local = slot.write(JSON.stringify({
		operation: game.mission.id, seed: game.seed, orders, records, sound, music, volume,
	}));
	return { records, local };
};
