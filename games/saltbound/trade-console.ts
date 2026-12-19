import { html } from 'lit-html';
import { weapons } from './arsenal';
import { gunList } from './career';
import { ports, type Company } from './company';
import { cr, type Bridge } from './company-console';
import { line, type Display, type Row } from './console';
import { deals, formatShares, inventory, negotiate, prices, terms, trade, type Transaction } from './trade';
import type { Gun } from './types';

export type ExchangePage = 'exchange' | 'salvage' | 'deal';
type Dock = Pick<Display, 'tag' | 'ribbon' | 'footer'> & { back(): void };

const source = {
	rotary: 'Petrel drives',
	laser: 'Osprey lenses',
	shotgun: 'Skiff hulls',
	railgun: 'Leviathan or Watchgun barrels',
	plasma: 'Breakwater or Flood engine cores',
};
const signed = function (n: number) {
	return (n > 0 ? '+' : '') + cr(n);
};
export const createExchangeConsole = function (ui: Bridge) {
	let selected: Gun | undefined;
	const board = function () {
		ui.go('board');
	};
	const bargaining = function (c: Company, selection: number, dock: Dock): Display {
		const current = terms(c);
		const preview = terms(c, deals[selection]?.name);
		const port = ports[c.planet];
		return {
			...dock,
			title: 'Terms',
			back: board,
			rows: [
				...deals.map(({ name }) => {
					const option = terms(c, name);
					return {
						name: current.name === name ? name + ' ✓' : name,
						value: signed(option.credits) + '   /   ' + formatShares(option.shares),
						run() {
							negotiate(c, name);
							ui.persist();
							board();
						},
					};
				}),
				{ name: 'Contracts', run: board },
			],
			detail: html`<h3>${port.employer}   /   ${preview.name}</h3>
				${line('Pay adjustment', signed(preview.credits))}
				${line('Salvage rights', formatShares(preview.shares))}
				<p>Applies to all postings until changed. Strikes add one share. Maydays and the final crossing add two. Redeem shares at the Exchange.</p>
				${line('Local standing', current.standing + ' / 5')}
				<p>Each win here cuts local weapon prices by 3%. Earn an extra 100 CR and one share per contract at standing 2 and again at 4.</p>`,
		};
	};
	const display = function (c: Company, page: ExchangePage, selection: number, dock: Dock): Display {
		if (page === 'deal') return bargaining(c, selection, dock);
		const salvage = page === 'salvage';
		const book = inventory(c);
		const title = salvage ? 'Salvage' : 'Exchange';
		const rows: Row[] = [];
		const gun = selected ?? gunList[selection];
		const cancel = function () {
			const slot = selected ? gunList.indexOf(selected) : 0;
			selected = undefined;
			ui.refresh(slot);
		};
		if (selected) {
			const order = selected;
			const price = prices(c, order);
			const option = function (name: string, value: string, action: Transaction): Row {
				return {
					name, value,
					run() {
						if (!trade(c, order, action)) {
							ui.feedback('back');
							return;
						}
						ui.persist();
						ui.feedback('objective');
						cancel();
					},
				};
			};
			if (salvage) {
				const claim = !price.wrecks ? 'No parts' : price.owned === 2 ? 'Full'
					: book.shares < price.shares ? 'Need ' + formatShares(price.shares - book.shares) : formatShares(price.shares);
				const strip = !price.wrecks ? 'No parts' : !book.shares ? 'Need 1 share' : '1 share';
				rows.push(option('Rebuild', claim, 'claim'), option('Strip for scrap', strip, 'strip'));
			} else {
				const buy = price.owned === 2 ? 'Full' : c.credits < price.buy ? 'Need ' + cr(price.buy - c.credits) : cr(price.buy);
				const sell = price.owned > price.installed ? cr(price.sell) : 'No spares';
				rows.push(option('Buy one', buy, 'buy'), option('Sell one', sell, 'sell'));
			}
			rows.push({ name: 'Cancel', run: cancel });
		} else {
			for (const item of gunList) {
				const price = prices(c, item);
				rows.push({
					name: item,
					value: salvage ? price.wrecks + ' in hold' : price.owned + '/2   ·   ' + cr(price.buy),
					run() {
						selected = item;
						ui.refresh(0);
					},
				});
			}
			rows.push({
				name: salvage ? 'Exchange' : 'Salvage',
				value: salvage ? 'Buy & sell' : formatShares(book.shares),
				run() {
					ui.go(salvage ? 'exchange' : 'salvage');
				},
			}, { name: 'Bridge', run: dock.back });
		}
		const screen = { ...dock, rows, title: selected ?? title, back: selected ? cancel : dock.back };
		if (!gun) return {
			...screen,
			detail: html`<h3>Shipbreakers   /   ${formatShares(book.shares)}</h3>
				<p>A win banks salvage shares and wrecks. Leave at least one arm intact to recover parts from a downed rig.</p>
				<p>Rebuild parts into working weapons or strip a wreck for one scrap. Unused shares and parts travel with you.</p>`,
		};
		const spec = weapons[gun];
		const { owned, installed, wrecks, shares: cost, buy, sell, discount, origin } = prices(c, gun);
		const stock = line('Owned   /   mounted', owned + '   /   ' + installed);
		if (salvage) {
			const hint = !wrecks ? 'No parts in the hold.' : owned >= 2 ? 'Both weapon slots stocked.'
				: book.shares < cost ? 'Need ' + formatShares(cost - book.shares) + ' to rebuild.' : 'Rebuild one for the rig bay.';
			return {
				...screen,
				detail: html`<h3>${gun}   /   ${formatShares(book.shares)} banked</h3>
					${stock}${line(source[gun], wrecks)}${line('Rebuild cost', formatShares(cost))}
					<p>${hint} Stripping one wreck costs one share and yields one scrap.</p>
					<p>Win to bank wrecks and shares. Keep one arm intact on a downed rig to recover its parts.</p>`,
			};
		}
		const hint = owned >= 2 ? 'Stock full.' : c.credits < buy ? 'Need ' + cr(buy - c.credits) + ' to buy.' : 'Fit purchases in the rig bay.';
		return {
			...screen,
			detail: html`<h3>${gun}   /   ${ports[origin].name} foundry</h3>
				${stock}${line('Buy   /   sell', cr(buy) + '   /   ' + cr(sell))}
				${line('Local discount', discount + '%')}${line('Base damage   /   cycle', spec.damage + '   /   ' + spec.cooldown + ' s')}
				${line('Range   /   heat', spec.range + ' m   /   ' + spec.heat)}
				<p>${hint} Only spares can be sold. Buy at the foundry for a 10% discount.</p>`,
		};
	};
	return { display };
};
