import { html, svg } from 'lit-html';
import { names } from './career';
import { staffed, type Company } from './company';
import { cr, type Bridge } from './company-console';
import { line, type Display, type Row } from './console';
import { condition, estimate, ledger, nextEvent, upkeep, type Repair } from './operations';

const percent = function (n: number) {
	return (n < 1 ? Math.min(99, Math.ceil(n * 100)) : 100) + '%';
};
export const status = function (c: Company, frame = c.fit.frame) {
	const rig = condition(c, frame);
	if (rig.ready) return 'Day ' + rig.ready;
	if (!rig.core) return 'Grounded';
	return percent(rig.core) + ' core';
};

const diagnostic = function (c: Company) {
	const rig = condition(c);
	const tint = function (n: number) {
		return n > .7 ? '#77e6db' : n > .3 ? '#ffb44f' : '#ff7855';
	};
	const gauge = function (name: string, n: number, y: number) {
		return svg`<g transform=${'translate(139 ' + y + ')'}>
			<text fill="#fff1cf">${name}</text>
			<path stroke="#284258" stroke-width="9" d="M86 -6h132"/>
			<path stroke=${tint(n)} stroke-width="9" d=${'M86 -6h' + 132 * n}/>
			<text x="276" fill=${tint(n)} text-anchor="end">${percent(n)}</text>
		</g>`;
	};
	return html`<svg viewBox="0 0 420 144" width="100%" style="display:block;font:700 19px Condensed,sans-serif">
		<path fill="#142c3f" d="M0 0h127v132l-12 12H0Z"/>
		<path stroke="#497484" fill="none" d="M7 25V7h18M102 7h18v18M7 119v18h18M102 137h13l5-5v-13"/>
		<g stroke="#081621" stroke-width="2" stroke-linejoin="round">
			<path fill=${tint(rig.legs)} d="M37 76l19-4 4 22-8 7v24H25v-9l7-7v-12l9-4zM90 76l-19-4-4 22 8 7v24h27v-9l-7-7v-12l-9-4z"/>
			<path fill=${tint(rig.left)} d="M32 30H16l-5 7v18h7l-4 20v13h16V76l6-18zm-14 59h8v10h-8z"/>
			<path fill=${tint(rig.right)} d="M95 30h16l5 7v18h-7l4 20v13H97V76l-6-18zm14 59h-8v10h8z"/>
			<path fill=${tint(rig.core)} d="M38 26h15v-7h21v7h15l-2 31-9 11v11H49V68L40 57Z"/>
			<path fill="#142c3f" d="M48 34h31l-6 12H54Z"/>
			<path fill="none" d="M39 48l15 10h19l15-10M45 67h37M14 73h15m69 0h15m-81 37h20m23 0h20"/>
		</g>
		${gauge('CORE', rig.core, 26)}${gauge('LEFT', rig.left, 60)}
		${gauge('RIGHT', rig.right, 94)}${gauge('LEGS', rig.legs, 128)}
	</svg>`;
};

type Review = (order: Repair | { kind: 'wait' }, title: string, body: string, previous: 'maintenance') => void;
export const maintenance = function (c: Company, ui: Bridge, review: Review, dock: Pick<Display, 'tag' | 'ribbon' | 'footer'> & { back(): void }): Display {
	const ops = ledger(c);
	const bill = upkeep(c);
	const frame = c.fit.frame;
	const rig = condition(c);
	const wait = nextEvent(c);
	const rows: Row[] = [{
		name: c.fleet.length > 1 ? 'Active rig' : 'Fleet yard',
		value: names[frame],
		dial: c.fleet.length > 1,
		run(dir) {
			if (c.fleet.length === 1) {
				ui.go('shipyard');
				return;
			}
			c.fit.frame = c.fleet[(c.fleet.indexOf(frame) + dir + c.fleet.length) % c.fleet.length] ?? frame;
			ui.persist();
			ui.refresh();
		},
	}];
	for (const patch of [false, true]) {
		const order: Repair = { kind: 'repair', frame, patch };
		const job = estimate(c, order);
		if (!job) continue;
		const name = patch ? 'Dock relief' : 'Full repair';
		rows.push({
			name,
			value: (patch ? 'Free' : cr(job.amount)) + '   /   ' + job.days + 'd',
			run() {
				const terms = patch ? 'The dock union brings damaged sections up to at least 50%.' : 'Restore core, legs and both arms to 100%.';
				review(order, name, terms + ' ' + names[frame] + ' stays grounded until day ' + (ops.day + job.days) + '.', 'maintenance');
			},
		});
	}
	if (wait) {
		const due = ops.day + wait;
		const ready = c.fleet.filter((f) => condition(c, f).ready === due).map((f) => names[f]);
		if (ops.renReady === due) ready.push('Ren');
		rows.push({
			name: 'Wait ' + wait + (wait === 1 ? ' day' : ' days'),
			value: 'Day ' + due,
			run() {
				review({ kind: 'wait' }, 'Stand down', 'Back in service on day ' + due + ' — ' + ready.join(', ') + '.', 'maintenance');
			},
		});
	}
	rows.push(
		{ name: 'Accounts', value: cr(bill.amount) + ' / 30d', run() { ui.go('accounts'); } },
		{ name: 'Contracts', run() { ui.go('board'); } },
		{ name: 'Bridge', run: dock.back },
	);
	const note = rig.ready
		? (rig.patch ? 'Dock relief' : 'Full repair') + ' in progress. Wait here or deploy another rig.'
		: !rig.core ? 'Core breached. Order a repair or use free dock relief, then wait for completion.'
		: 'Work continues during travel and contracts. Dock relief brings critical sections up to 50%.';
	return {
		...dock,
		title: 'Maintenance',
		rows,
		detail: html`<h3>${names[frame]}   /   ${rig.ready ? 'Ready day ' + rig.ready : status(c)}</h3>
			${diagnostic(c)}<p>${note}</p>
			${c.fleet.filter((f) => f !== frame).map((f) => line(names[f], status(c, f)))}
			${ops.renReady ? line('Ren   /   Medical leave', 'Day ' + ops.renReady) : ''}
			${staffed(c, c.planet) ? line('Station discount', '20% off repairs') : ''}
			${line('Upkeep   /   Day ' + bill.due, cr(bill.amount))}`,
	};
};
