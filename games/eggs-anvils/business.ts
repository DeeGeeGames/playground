import { createSaveSlot } from '../../shared/save-slot';
import { cost, fits, goods, onFloor, orderAt, orders, type Layout, type Parcel, type Card } from './orders';

const key = 'eggs-anvils:dispatch:1';
export const initial = function() {
	return {
		cash: 0, shipped: 0, repeats: 0, music: 60, effects: 80,
		press: false, slots: 1, lines: new Set<number>(),
		best: new Map<number, Layout>(), drafts: new Map<number, Layout>(), current: 0,
	};
};

export type Business = ReturnType<typeof initial>;
export const base = function(id: number) { return id % orders.length; };
export const fee = function(id: number) {
	return orderAt(base(id)).fee + (id >= orders.length ? 500 : 0);
};
export const target = function(id: number) {
	return orderAt(base(id)).par + (id >= orders.length ? 75 : 0);
};
export const nextJob = function(data: Business) {
	for (let i = 0; i < orders.length * 2; i++) if (!data.best.has(i)) return i;
	return orders.length * 2;
};

export const dividend = function(data: Business, id: number) {
	const layout = data.best.get(id);
	return layout ? Math.floor((fee(id) - cost(layout)) / 2) : 0;
};

export const settle = function(data: Business, id: number, layout: Layout) {
	const previous = data.best.get(id);
	const record = !previous || cost(layout) < cost(previous);
	const margin = fee(id) - cost(layout);
	const recurring = [...data.lines].filter(job => base(job) !== base(id));
	const extra = recurring.reduce((sum, job) => sum + dividend(data, job), 0);
	if (record) data.best.set(id, layout);
	data.shipped++;
	data.repeats += recurring.length;
	data.cash += margin + extra;
	return { record, margin, extra, first: !previous };
};

const isObject = function(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
};
const integer = function(n: unknown, max = Number.MAX_SAFE_INTEGER): n is number {
	return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= max;
};
const position = function(v: Record<string, unknown>) {
	return integer(v['x'], 11) && integer(v['y'], 5) && integer(v['turn'], 3);
};
const validPlan = function(value: unknown, id: number, press: boolean): value is Layout {
	if (!isObject(value)) return false;
	const cargo: unknown = value['cargo'];
	const cards: unknown = value['cards'];
	const manifest = orderAt(base(id)).cargo;
	if (!Array.isArray(cargo) || cargo.length !== manifest.length || !Array.isArray(cards) || cards.length > 72) return false;
	const validParcel = function(p: unknown, i: number): p is Parcel {
		const kind = manifest[i]?.kind;
		return !!kind && isObject(p) && p['kind'] === kind && position(p) && typeof p['wrap'] === 'boolean'
			&& (!p['wrap'] || press || goods[kind].limit > 0);
	};
	const validCard = function(c: unknown): c is Card {
		return isObject(c) && position(c) && (c['type'] === 'fold' ? c['length'] === 3 :
			c['type'] === 'cut' && integer(c['turn'], 1) && integer(c['length'], 12) && c['length'] > 0);
	};
	return cargo.every(validParcel) && cards.every(validCard) && fits({ cargo, cards })
		&& cargo.every(p => !p.wrap || goods[p.kind].limit > 0 || onFloor(p));
};

export const openBusiness = function() {
	const slot = createSaveSlot(key);
	const data = initial();
	const save = function() {
		return slot.write(JSON.stringify({ ...data, drafts: [...data.drafts], best: [...data.best], lines: [...data.lines] }));
	};
	const session = { data, save, available: true };
	const protect = function() {
		slot.protect();
		session.available = false;
		return session;
	};
	try {
		const raw = slot.read();
		if (raw === null) return session;
		const value: unknown = JSON.parse(raw);
		if (!isObject(value) || Array.isArray(value)) return protect();
		for (const name of ['cash', 'shipped', 'repeats', 'music', 'effects', 'slots'] as const) {
			const n = value[name];
			if (integer(n, name === 'slots' ? 3 : name === 'music' || name === 'effects' ? 100 : undefined)) data[name] = n;
			else if (n !== undefined) protect();
		}
		if (data.slots < 1) {
			protect();
			data.slots = 1;
		}
		if ('press' in value && typeof value['press'] !== 'boolean') protect();
		data.press = value['press'] === true;
		for (const name of ['best', 'drafts'] as const) {
			const pairs = value[name];
			if (Array.isArray(pairs)) for (const pair of pairs) {
				if (!Array.isArray(pair)) continue;
				const [id, plan] = pair;
				if (!integer(id, orders.length * 2 - 1) || !validPlan(plan, id, data.press)) continue;
				if (name === 'drafts' || cost(plan) < fee(id)) data[name].set(id, plan);
			}
			if (pairs !== undefined && (!Array.isArray(pairs) || data[name].size !== pairs.length)) protect();
		}
		const lines = value['lines'];
		if (Array.isArray(lines)) for (const id of lines) {
			if (integer(id) && data.best.has(id) && data.lines.size < data.slots) data.lines.add(id);
		}
		if (lines !== undefined && (!Array.isArray(lines) || data.lines.size !== lines.length)) protect();
		const current = value['current'];
		if (integer(current, Math.min(nextJob(data), orders.length * 2 - 1))) data.current = current;
		else if (current !== undefined) protect();
	} catch {
		return protect();
	}
	return session;
};
