import { enemy, incoming } from './combat';
import { dollars, heading, warrant } from './frontier';
import { officerAction, officerDetail, useOfficer, payroll } from './livelihood';
import { systemNames, cycleAim, cycleRepair, emergency } from './systems';
import { chapter, cleared, dispatch, due, evidence, factions, lead, log, objective, reveal, sign } from './story';
import type { World } from './model';
import type { Choice } from './dock';

export type Menu = { label: string; title: string; items: Choice[] };
export const orders = function (w: World, notify: (s: string) => void, back: () => void): Menu {
	const sys = w.player.systems;
	const target = enemy(w);
	const act = function (fn: (w: World) => void) {
		fn(w);
		notify(w.notice);
	};
	const aim = sys.aim;
	const active = aim === -1 ? 'Hull' : (systemNames[aim] ?? 'Hull');
	const condition = sys.hp.map((hp, i) => systemNames[i] + ' ' + Math.ceil(hp)).join(' · ');
	return {
		label: incoming(w) || 'Tactical pause · ' + Math.ceil(sys.heat) + '% heat',
		title: 'Bridge orders',
		items: [
			{
				title: 'Aim',
				value: active + (target && aim >= 0 ? ' ' + Math.ceil(target.systems.hp[aim] ?? 0) + '%' : ''),
				detail: target
					? target.name + ' · ' + target.systems.hp.map((hp, i) => systemNames[i] + ' ' + Math.ceil(hp)).join(' · ')
					: 'Cycle targets. Precision fire slows windup and trades hull damage for system damage.',
				run: () => act(cycleAim),
			},
			{
				title: 'Repair team',
				value: systemNames[sys.repair] ?? 'Off',
				detail: condition + '. Diverts shield charge. Field limit 75%.',
				run: () => act(cycleRepair),
			},
			{
				title: 'Emergency power',
				value: sys.cooldown ? Math.ceil(sys.cooldown) + 's' : 'Ready',
				detail: 'Overdrive for six seconds. Generates heat. At 100%, the reactor vents and guns cut out.',
				run: () => act(emergency),
			},
			{
				title: officerAction(w),
				portrait: w.captain.life.officer,
				detail: officerDetail(w),
				run: () => notify(useOfficer(w)),
			},
			...['Climb', 'Dive', 'Turn to port', 'Turn to starboard', 'Cancel maneuver'].map((title, i) => ({
				title,
				detail: 'Order six seconds of helm input after resume. Steering manually cancels the order.',
				run() {
					w.order = { time: i === 4 ? 0 : 6, yaw: i === 2 ? -1 : i === 3 ? 1 : 0, lift: i === 0 ? 1 : i === 1 ? -1 : 0 };
					if (i !== 4) w.pilot = w.boost = false;
					back();
				},
			})),
			{ title: 'Back', run: back },
		],
	};
};
export const radio = function (
	w: World,
	plot: (id: number) => void,
	notify: (s: string) => void,
	save: () => void,
	journal: () => void,
	resume: () => void,
	back: () => void,
): Menu {
	const a = w.story,
		c = w.captain;
	const id = lead(w);
	const items: Choice[] = [];
	const route = function (target: number) {
		const name = heading(w, target)?.name;
		if (name)
			items.push({
				title: 'Plot ' + name,
				detail: dispatch(w),
				run() {
					reveal(w, target);
					plot(target);
				},
			});
	};
	if (c.freed && !a.warrant) {
		items.push({
			title: 'Take a black star',
			value: '$650–1,300',
			detail: 'Hunt a new dreadnought. Double pay within two minutes. Raises danger across the sector.',
			run() {
				warrant(w);
				plot(a.warrant);
			},
		});
	}
	if (id !== undefined) route(id);
	if (!a.choice && evidence(w) && !c.freed) {
		for (const choice of [1, 2] as const) {
			items.push({
				title: choice === 1 ? 'Back the towns' : 'Sell the proof',
				value: choice === 1 ? '+8 loyalty' : '+$450',
				detail:
					choice === 1
						? 'Water pact. Carry copies to three towns and survey twice. Lien $2,500. Up to 6 stores.'
						: 'Side with the Company. Lose 8 loyalty. Steal another tape and hunt Red Ledger. Lien $1,750.',
				run() {
					sign(w, choice);
					save();
					notify(dispatch(w));
				},
			});
		}
	}
	if (a.choice === 1 && a.receipts.length < 3)
		items.push({
			title: 'Send the copies',
			value: a.receipts.length + '/3',
			detail:
				'Deliver freight to ' +
				w.sites
					.filter(s => s.kind === 'port' && !a.receipts.includes(s.id))
					.map(s => s.name)
					.join(', ') +
				'.',
			run: journal,
		});
	if (c.contract && c.contract.target !== id) route(c.contract.target);
	if (!c.freed && a.choice && due(w)) {
		const payment = Math.min(500, due(w), c.cash);
		items.push({
			title: 'Pay ' + dollars(payment),
			value: dollars(due(w)) + ' due',
			detail: 'Cash ' + dollars(c.cash) + ' · Keep a reserve for repairs, stores and payroll.',
			run() {
				if (!payment) return notify('No cash aboard');
				c.cash -= payment;
				a.paid += payment;
				log(w, 'Lien payment · ' + dollars(payment));
				save();
				notify(due(w) ? dollars(due(w)) + ' left on the lien' : 'Lien cleared');
			},
		});
	}
	if (!c.freed && !due(w) && !c.life.arrears && cleared(w) && c.defeated.includes(110))
		items.unshift({
			title: 'Record the deed',
			detail: 'The release is ready. Return to the helm to collect your title.',
			run: () => resume(),
		});
	items.push({ title: 'Captain’s ledger', value: dollars(c.cash), detail: dispatch(w), run: journal });
	items.push({ title: 'Back', run: back });
	return { label: chapter(w), title: objective(w), items };
};
export const journal = function (w: World, back: () => void): Menu {
	const a = w.story,
		l = w.captain.life;
	return {
		label: chapter(w),
		title: 'Captain’s ledger',
		items: [
			{ title: 'Next lead', detail: dispatch(w), run: back },
			{
				title: 'Watch bill',
				value: Math.ceil(180 - l.watch) + 's',
				detail:
					'Next payroll ' +
					dollars(payroll(w)) +
					' · Due ' +
					dollars(l.arrears) +
					' · ' +
					l.supplies +
					' stores · ' +
					Math.ceil(l.fuel) +
					'% fuel.',
				run: back,
			},
			{
				title: 'Freighters',
				value: a.rescues + ' saved',
				detail: a.lost + ' lost · Defeat pirates attacking a freighter to earn standing and $220.',
				run: back,
			},
			...factions.map((name, i) => ({
				title: name,
				value: String(a.reputation[i]),
				detail: 'Standing changes trade and contract rates. Local standing of 30 opens grade IV.',
				run: back,
			})),
			...a.archive.map((detail, i) => ({
				title: 'Log ' + (i + 1) + ' · ' + detail.split(' · ')[0]?.slice(0, 28),
				detail,
				run: back,
			})),
			{ title: 'Back', run: back },
		],
	};
};
