import { cardCost, cells, cols, cost, fits, goods, money, onFloor, rows, same, size, wrapCost, type Card, type Cell, type Layout, type Parcel } from './orders';
import type { Cue } from './audio';

export const tools = ['Move', 'Cut', 'Fold', 'Pad', 'Strip'] as const;
export type Tool = typeof tools[number];

export class Bench {
	tool: Tool = 'Move';
	cursor: Cell = { x: 0, y: 0 };
	held: Parcel | undefined;
	anchor: Cell | undefined;
	turn = 0;
	offset = { x: 0, y: 0 };
	history: Layout[] = [];
	lastTrip: { plan: Layout; damage: ReadonlyMap<Parcel, string> } | undefined;
	message = '';
	plan: Layout;
	press: boolean;

	constructor(plan: Layout, press: boolean) {
		this.plan = plan;
		this.press = press;
		const first = plan.cargo.find(p => !goods[p.kind].limit) ?? plan.cargo[0];
		if (first) this.cursor = { x: first.x + Math.floor(size(first).w / 2), y: first.y };
	}

	get selected() {
		return this.plan.cargo.find(p => cells(p).some(c => same(this.cursor, c)));
	}

	get damage() {
		return this.lastTrip?.plan === this.plan ? this.lastTrip.damage : undefined;
	}

	get support() {
		return this.plan.cards.find(p => cells(p).some(c => same(this.cursor, c)));
	}

	get card(): Card {
		const { x, y } = this.cursor;
		if (this.tool === 'Fold') return { x, y, type: 'fold', length: 3, turn: this.turn };
		const a = this.anchor ?? this.cursor;
		const vertical = Math.abs(y - a.y) > Math.abs(x - a.x);
		return {
			x: vertical ? a.x : Math.min(a.x, x), y: vertical ? Math.min(a.y, y) : a.y,
			type: 'cut', length: 1 + Math.abs(vertical ? y - a.y : x - a.x), turn: vertical ? 1 : 0,
		};
	}

	get preview(): Layout {
		const { held, turn, cursor, offset, plan } = this;
		if (held) {
			const { w, h } = size({ ...held, turn });
			const x = Math.max(0, Math.min(cols - w, cursor.x - offset.x));
			const y = Math.max(0, Math.min(rows - h, cursor.y - offset.y));
			return { ...plan, cargo: plan.cargo.map(p => p === held ? { ...held, turn, x, y } : p) };
		}
		return this.tool === 'Cut' || this.tool === 'Fold' ? { ...plan, cards: [...plan.cards, this.card] } : plan;
	}

	hint(rotate: string) {
		if (this.message) return this.message;
		if (this.tool === 'Move' && this.selected?.wrap && !goods[this.selected.kind].limit && !this.held) return 'Strapped to the floor · Use Strip to release';
		if (this.tool === 'Move' && this.damage?.size) {
			const p = this.held ?? this.selected;
			const reason = p && this.damage.get(p);
			if (reason) return reason + (this.held ? ' · Place in a clear spot' : ' · Pick up to move');
			if (!this.held) return 'Red marks show damage from the last trip. Pick one up to see why.';
		}
		if (this.held) return `Place ${goods[this.held.kind].name.toLowerCase()} in a clear spot · ${rotate} to turn`;
		switch (this.tool) {
			case 'Move': {
				const p = this.selected;
				if (!p) return 'Pick up any item and place it inside the box.';
				return goods[p.kind].name + (goods[p.kind].limit ? ' · Fragile' : ' · Heavy') + ' · Pick up to move';
			}
			case 'Cut': return this.anchor ? 'Set the other end · ' + money(cardCost(this.card)) : 'Mark both ends of a support. Twice on one square cuts a block.';
			case 'Fold': return `Place an L-shaped brace · ${rotate} to turn`;
			case 'Pad': {
				const p = this.selected;
				if (!p) return this.press ? 'Pad fragile goods or strap down heavy ones.' : 'Wrap a fragile item to absorb more than twice the shock.';
				if (p.wrap) return 'Remove protection · Refund ' + money(wrapCost(p.kind));
				if (!goods[p.kind].limit) {
					if (!this.press) return 'Heavy · Buy a strapping press in the office to anchor it.';
					return onFloor(p) ? 'Strap to floor · $1.45' : 'Move this item to the floor before strapping.';
				}
				return 'Pad ' + goods[p.kind].name.toLowerCase() + ' · ' + money(wrapCost(p.kind));
			}
			case 'Strip': return 'Remove a support, padding or strap for a full refund.';
		}
	}

	cancel() {
		this.held = undefined;
		this.anchor = undefined;
		this.message = '';
	}

	choose(tool: Tool) {
		this.cancel();
		this.tool = tool;
		this.turn = 0;
	}

	rotate(): Cue {
		if (this.tool === 'Move' && !this.held && this.apply() === 'deny') return 'deny';
		if (!this.held && this.tool !== 'Fold') return this.deny('Pick up an item or select Fold first.');
		if (this.held) {
			const { h } = size({ ...this.held, turn: this.turn });
			this.offset = { x: h - this.offset.y - 1, y: this.offset.x };
		}
		this.turn = (this.turn + 1) % 4;
		this.message = '';
		return 'fold';
	}

	deny(message: string): Cue {
		this.message = message;
		return 'deny';
	}

	replace(next: Layout, cue: Cue): Cue {
		if (!fits(next)) return this.deny('That space is blocked. Try a clear square.');
		this.history.push(this.plan);
		if (this.history.length > 100) this.history.shift();
		this.plan = next;
		this.cancel();
		return cue;
	}

	undo(): Cue {
		if (this.held || this.anchor) {
			this.cancel();
			return 'erase';
		}
		const previous = this.history.pop();
		if (!previous) return this.deny('Nothing to undo.');
		this.plan = previous;
		this.cancel();
		return 'erase';
	}

	apply(): Cue {
		this.message = '';
		const p = this.selected;
		const card = this.support;
		const { cursor, plan } = this;
		switch (this.tool) {
			case 'Move':
				if (this.held) return this.replace(this.preview, 'place');
				if (!p) return this.deny(card ? 'Use Strip to remove cardboard.' : 'Pick up a piece of cargo.');
				if (p.wrap && !goods[p.kind].limit) return this.deny('Use Strip to release the floor strap first.');
				this.offset = { x: cursor.x - p.x, y: cursor.y - p.y };
				this.turn = p.turn;
				this.held = p;
				return 'pick';
			case 'Cut':
				if (!this.anchor) {
					if (p || card) return this.deny('Start your cut on a clear square.');
					this.anchor = cursor;
					return 'pick';
				}
				return this.replace(this.preview, 'cut');
			case 'Fold': return this.replace(this.preview, 'fold');
			case 'Strip':
				if (card) return this.replace({ ...plan, cards: plan.cards.filter(c => c !== card) }, 'erase');
				if (!p?.wrap) return this.deny('Select a support or a wrapped item.');
				break;
			case 'Pad':
				if (!p) return this.deny('Select a fragile item to pad.');
				if (!goods[p.kind].limit && !this.press) return this.deny('Get a strapping press at the office for heavy freight.');
				if (!goods[p.kind].limit && !onFloor(p)) return this.deny('Move this item to the floor before strapping.');
				break;
		}
		const next = { ...plan, cargo: plan.cargo.map(c => c === p ? { ...c, wrap: !p.wrap } : c) };
		const cue = this.replace(next, p.wrap ? 'erase' : 'pad');
		this.message = (p.wrap ? 'Refunded ' : goods[p.kind].limit ? 'Padded · ' : 'Strapped · ') + money(Math.abs(cost(plan) - cost(next)));
		return cue;
	}
}
