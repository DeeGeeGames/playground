import { bellfoundry, locked, nightjar, sectorGuide, sectorOf, sectors, tallOrder, type Sector } from './sectors';
import { enemy, incoming } from './combat';
import { dollars, heading, warrant } from './frontier';
import { officerAction, officerDetail, useOfficer, payroll } from './livelihood';
import { systemNames, cycleAim, cycleRepair, emergency } from './systems';
import { chapter, cleared, dispatch, due, evidence, factions, lead, log, objective, ready, trainLead } from './story';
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
type RadioActions = {
	plot: (id: number) => void;
	notify: (s: string) => void;
	save: () => void;
	journal: () => void;
	resume: () => void;
	back: () => void;
	travel: (sector: Sector) => void;
	answer: (choice: 1 | 2) => void;
};
export const radio = function (w: World, wire: boolean, actions: RadioActions): Menu {
	const { plot, notify, save, journal, resume, back, travel, answer } = actions;
	const a = w.story,
		c = w.captain;
	const id = lead(w);
	const items: Choice[] = [];
	const route = function (target: number, story = true) {
		const dest = heading(w, target);
		if (!dest) return;
		const sector = sectorOf(target);
		const remote = sector !== a.sector;
		const action = 'kind' in dest ? dest.kind === 'planet' ? 'Land' : dest.kind === 'wreck' ? 'Board' : 'Dock' : 'Hunt';
		const task = action + (action === 'Land' || action === 'Dock' ? ' at ' : ' ') + dest.name;
		const detail = target === 5 ? 'Survey any Rim planet for the key. Beyond it lie ice-cutting towns, frozen wrecks and fog that triples gun cooling.'
			: target === nightjar ? 'Find the route to Cinder Crown, where mirror towns skim a black sun to power their shields.'
			: target === bellfoundry ? 'Defend the relay to send the deeds to all three towns in one broadcast.'
			: target === tallOrder ? 'Steal both rolls to send the water to the smelters. Expect armed resistance.'
			: target === 110 ? 'Capture or destroy the flagship. Arm up first. Brace against boarding pods.'
			: 'Set a course. Steer to take over.';
		items.push({
			title: (story ? '◆ ' : '★ ') + (remote ? 'Jump to ' + sector : 'Plot ' + dest.name),
			value: remote ? dest.name : action,
			detail: (remote ? task + '. ' : '') + (story ? detail : 'Resume your signed job.'),
			run() {
				plot(target);
			},
		});
	};
	if (c.freed && !a.warrant) {
		items.push({
			title: a.sector === 'Rim' ? 'Take a black star' : 'Jump to Rim for warrants',
			value: '$650–1,300',
			detail: 'Hunt a new dreadnought on the Rim. Double pay within two minutes. Raises danger across the frontier.',
			run() {
				if (a.sector !== 'Rim') return travel('Rim');
				warrant(w);
				plot(a.warrant);
			},
		});
	}
	if (id !== undefined) route(id);
	const train = trainLead(w);
	if (train !== undefined) route(train);
	if (!a.choice && evidence(w) && !c.freed) {
		const early = !c.visits.includes(nightjar);
		for (const choice of [1, 2] as const) {
			items.push({
				title: choice === 1 ? 'Back the towns' : 'Sell the proof',
				value: choice === 1 ? '+8 loyalty' : '+$450',
				detail:
					(choice === 1 ? 'Back the towns permanently. Up to 6 stores. Lien $2,500. ' : 'Sell out the towns. Lose 8 loyalty. Lien $1,750. ') +
					(early ? 'Next stop, Nightjar.' : choice === 1 ? 'Hold the Bellfoundry relay.' : 'Steal the auction rolls.'),
				run: () => answer(choice),
			});
		}
	}
	if (!c.freed && a.choice && due(w) && (!wire || cleared(w) && c.defeated.includes(110))) {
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
	if (!c.freed && ready(w))
		items.unshift({
			title: 'Record the deed',
			detail: 'The release is ready. Return to the helm to collect your title.',
			run: resume,
		});
	if (!items.length || wire) items.push({
		title: 'Free flight',
		detail: 'Follow other work. Return to this lead through Chart → Radio. Your signed job stays aboard.',
		run: resume,
	});
	if (!wire) {
		if (c.contract && c.contract.target !== id && c.contract.target !== train) route(c.contract.target, false);
		for (const sector of sectors) {
			if (sector === a.sector) continue;
			const lock = locked(w, sector);
			items.push({
				title: lock ? sector : 'Explore ' + sector,
				value: lock ? 'Locked' : 'Free jump',
				detail: (lock ? lock + '. ' : '') + sectorGuide[sector],
				run: () => travel(sector),
			});
		}
		items.push({ title: 'Captain’s ledger', value: dollars(c.cash), detail: 'Review your crew, accounts and recent signals.', run: journal });
		items.push({ title: 'Back', run: back });
	}
	return { label: chapter(w), title: objective(w).replace(/^Radio · /, ''), items };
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
