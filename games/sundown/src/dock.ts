import { html, type TemplateResult } from 'lit-html';
import { damage, ion, weaponPerk } from './combat';
import { crew } from './crew';
import type { Choice, Counter, DockState } from './dock-state';
import { dollars, heading, logbook, offerings, refit } from './frontier';
import { activeFavor, manifestTons, portFaction, releaseFavor } from './livelihood';
import { market } from './market';
import {
	capacity,
	crewDefs,
	distance,
	frame,
	hulls,
	kits,
	level,
	weapons,
	type Crew,
	type Job,
	type World,
} from './model';
import { factions, reveal } from './story';
import { hullPerk, repairCost, resetSystems, systemNames } from './systems';

export { nested, leaveDockPage, type Choice, type DockState } from './dock-state';
export const tabs = ['Jobs', 'Market', 'Guns', 'Kits', 'Yard', 'Crew'] as const;
export type Tab = (typeof tabs)[number];
export const grades = ['I', 'II', 'III', 'IV'];
export const range = function (r: number) {
	return r < 1000 ? Math.ceil(r) + ' m' : (r / 1000).toFixed(1) + ' km';
};
export const person = function (id: number) {
	return crewDefs[id] ?? crewDefs[0];
};
export const portrait = function (id: number) {
	return html`<i class="portrait" style="background-position:${(id % 3) * 50}% ${Math.floor(id / 3) * 100}%"></i>`;
};
export const roster = function (c: Crew) {
	return person(c.id).name + ' · Lv ' + level(c) + ' · ' + Math.ceil(c.hp) + ' HP';
};
export const caption = function (w: World, j: Job) {
	const cargo = j.goods === 'water filters' ? 'filters' : j.goods;
	return (j.tons ? j.tons + 't ' + cargo : j.type) + ' · ' + heading(w, j.target)?.name;
};

const jobs = function ({ w, notify, fly }: Counter): Choice[] {
	const c = w.captain;
	const j = c.contract;
	if (j) {
		const favor = activeFavor(w);
		return [
			{
				title: caption(w, j),
				value: dollars(j.pay),
				detail: (favor ? favor.title + ' · ' : '') + 'Leave dock and set a course. Steer to take over.',
				run: () => fly(j.target),
			},
			{
				title: 'Drop job',
				detail: favor
					? 'Forfeit payment and lose 5 loyalty. You can ask for this job again.'
					: 'Leave any bonded freight and forfeit payment.',
				run() {
					releaseFavor(w);
					c.contract = null;
					notify('Job released');
				},
			},
		];
	}
	return offerings(w).map(function (offer) {
		const site = heading(w, offer.target);
		const detail =
			offer.deadline !== undefined
				? 'Double pay within ' + Math.ceil(offer.deadline - w.time) + 's. Late earns base fare.'
				: offer.type === 'freight'
					? 'Deliver on docking.'
					: offer.type === 'bounty'
						? 'Destroy or board the mark for salvage.'
						: offer.type === 'survey'
							? 'Survey the claim and extract.'
							: 'Recover the evidence and extract.';
		return {
			title: caption(w, offer),
			value: dollars(offer.pay),
			detail: detail + ' ' + range(site ? distance(w.player, site) : 0) + ' · Accept and launch.',
			run() {
				c.contract = offer;
				reveal(w, offer.target);
				fly(offer.target);
			},
		};
	});
};

const guns = function ({ w, notify, buy }: Counter): Choice[] {
	const c = w.captain,
		p = w.player;
	const faction = portFaction(c.port);
	const reputation = w.story.reputation[faction];
	const rate = (c.port === 2 ? 0.85 : 1) - reputation / 1000;
	return weapons.flatMap(function (g, i): Choice[] {
		const n = c.tiers[i] ?? 0;
		const on = c.fitted.includes(i);
		const cost = Math.round(([250, 360, 670, 1190][n] ?? 0) * rate);
		const fit = c.fitted.length < frame(p).guns;
		const tier = Math.max(1, n);
		const hit = damage(g, tier);
		const item: Choice = {
			title: g.name + (n ? ' ' + grades[n - 1] : '') + ' · ' + g.arc,
			value: on ? 'Unfit' : n ? 'Fit' : dollars(cost),
			detail:
				hit +
				' hull · ' +
				Math.round(hit * ion(g, tier)) +
				' shield · ' +
				g.wind +
				's windup · ' +
				g.reload +
				's reload · ' +
				g.range +
				' m · ' +
				weaponPerk(g, tier),
			run() {
				if (on && c.fitted.length === 1) return notify('Keep a battery online');
				if (!on && n && !fit) return notify('Unfit a battery first');
				buy(n ? 0 : cost, g.name + (on ? ' stored' : fit ? ' fitted' : ' in storage'), function () {
					if (!n) c.tiers[i] = 1;
					if (on) c.fitted = c.fitted.filter(id => id !== i);
					else if (fit) c.fitted.push(i);
					if (!c.fitted.includes(p.weapon)) p.weapon = c.fitted[0] ?? 0;
				});
			},
		};
		if (!n || n === 4) return [item];
		const license = n === 3 && c.jobs < 8 && reputation < 30 && !c.freed;
		const lock =
			'Tier IV needs 8 jobs or 30 ' +
			factions[faction] +
			' standing here. You have ' +
			c.jobs +
			' jobs and ' +
			reputation +
			'.';
		return [
			item,
			{
				title: '↳ ' + g.name + ' ' + grades[n],
				value: license ? 'License' : dollars(cost),
				detail: license
					? lock
					: hit + ' → ' + damage(g, n + 1) + ' hull · ' + weaponPerk(g, n + 1) + ' · Lantern sells at 15% off.',
				run() {
					if (license) return notify(lock);
					buy(cost, 'Battery upgraded', function () {
						c.tiers[i] = n + 1;
					});
				},
			},
		];
	});
};

const outfitter = function ({ w, notify, buy }: Counter): Choice[] {
	const c = w.captain,
		p = w.player,
		h = frame(p);
	return kits.map(function (kit, i) {
		const fitted = c.kits.includes(i);
		const cost = Math.round(240 * (1 - w.story.reputation[portFaction(c.port)] / 1000));
		return {
			title: kit.name,
			value: fitted ? 'Sell $140' : dollars(cost),
			detail: kit.note + ' · ' + c.kits.length + '/' + h.bays + ' bays · Rebalances reactor on refit.',
			run() {
				if (!fitted && c.kits.length >= h.bays) return notify('Sell a kit to free a bay');
				if (fitted && i === 2 && manifestTons(w) > h.hold) return notify('Unload cargo first');
				buy(fitted ? -140 : cost, kit.name + (fitted ? ' sold' : ' installed'), function () {
					c.kits = fitted ? c.kits.filter(v => v !== i) : [...c.kits, i];
					refit(w, p.hull, false);
				});
			},
		};
	});
};

const yard = function ({ w, notify, buy }: Counter): Choice[] {
	const c = w.captain,
		p = w.player,
		h = frame(p);
	const rate = c.port === 3 ? 0.75 : 1;
	const armor = Math.ceil((p.max - p.hp) * rate);
	const repair = Math.min(c.cash, armor);
	const systems = Math.ceil(repairCost(p) * rate);
	return [
		{
			title: 'Patch armor',
			value: armor ? dollars(repair) : 'Sound',
			detail: Math.ceil(p.hp) + '/' + p.max + ' hull · Patch what you can afford. Nine Irons repairs at 25% off.',
			run() {
				if (!repair) return notify(armor ? 'Need cash for repairs' : 'Hull sound');
				buy(repair, 'Armor patched', function () {
					p.hp = Math.min(p.max, p.hp + repair / rate);
				});
			},
		},
		{
			title: 'Repair systems',
			value: systems ? dollars(systems) : 'Sound',
			detail: systemNames.map((name, i) => name + ' ' + Math.ceil(p.systems.hp[i] ?? 0) + '%').join(' · '),
			run() {
				if (!systems) return notify('Systems sound');
				buy(systems, 'All systems restored', function () {
					p.systems.hp.fill(100);
					p.systems.repair = -1;
				});
			},
		},
		...hulls.map(function (ship, i) {
			const ours = p.hull === i;
			// The yard gives full list credit less outstanding repairs. Changing
			// hulls twice can't earn cash or clear damage for free.
			const cost = ship.price - h.price + armor + systems;
			return {
				title: ship.name + ' · ' + (ship.role === 'Armored hauler' ? 'Hauler' : ship.role),
				value: ours ? 'Yours' : cost < 0 ? '+' + dollars(-cost) : dollars(cost),
				detail:
					hullPerk(i) +
					' · ' +
					ship.hp +
					' hull · ' +
					ship.shield +
					' shield · ' +
					ship.speed +
					' m/s · ' +
					ship.guns +
					' guns · ' +
					ship.bays +
					' bays · ' +
					ship.hold +
					't',
				run() {
					if (ours) return notify('You own this hull');
					if (c.kits.length > ship.bays) return notify('Sell kits to fit ' + ship.bays + ' bays');
					if (c.fitted.length > ship.guns) return notify('Unfit guns to fit ' + ship.guns + ' mounts');
					if (manifestTons(w) > ship.hold + (c.kits.includes(2) ? 6 : 0)) return notify('Unload cargo first');
					buy(cost, ship.name + ' ready to fly', function () {
						refit(w, i, true);
						resetSystems(p);
					});
				},
			};
		}),
	];
};
export const dock = function (
	w: World,
	tab: Tab,
	notify: (message: string) => void,
	fly: (id: number) => void,
	state: DockState = {},
): Choice[] {
	const counter: Counter = {
		w,
		state,
		notify,
		fly,
		buy(cost, success, fn) {
			if (w.captain.cash < cost) return notify('Short by ' + dollars(cost - w.captain.cash));
			fn();
			w.captain.cash -= cost;
			notify(success);
		},
	};
	switch (tab) {
		case 'Jobs':
			return jobs(counter);
		case 'Market':
			return market(counter);
		case 'Guns':
			return guns(counter);
		case 'Kits':
			return outfitter(counter);
		case 'Yard':
			return yard(counter);
		case 'Crew':
			return crew(counter);
	}
};
export const manifest = function (w: World): TemplateResult {
	const p = w.player,
		c = w.captain;
	return html`<div class="manifest">
		<b>${p.name}</b> · ${Math.ceil(p.hp)}/${p.max} hull · ${c.fitted.length}/${frame(p).guns} guns ·
		${manifestTons(w)}/${capacity(w)} t · ${Math.ceil(c.life.fuel)}% fuel<br />${logbook(w)}
	</div>`;
};
