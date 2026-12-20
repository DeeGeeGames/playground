import { html, type TemplateResult } from 'lit-html';
import { damage } from './combat';
import { dollars, heading, logbook, offerings, refit } from './frontier';
import {
	capacity,
	crewDefs,
	distance,
	faces,
	frame,
	hulls,
	kits,
	level,
	weapons,
	type Crew,
	type Job,
	type World,
} from './model';

export type Choice = { title: string; value?: string; detail?: string; portrait?: number; run: () => void };
export const tabs = ['Jobs', 'Guns', 'Kits', 'Yard', 'Crew'] as const;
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
	return (j.tons ? j.tons + 't ' + j.goods : j.type) + ' · ' + heading(w, j.target)?.name;
};
export const dock = function (w: World, tab: Tab, notify: (message: string) => void, fly: (id: number) => void): Choice[] {
	const c = w.captain,
		p = w.player,
		h = frame(p);
	const buy = function (cost: number, success: string, fn: () => void) {
		if (c.cash < cost) return notify('Short by ' + dollars(cost - c.cash));
		fn();
		c.cash -= cost;
		notify(success);
	};
	switch (tab) {
		case 'Jobs': {
			const j = c.contract;
			if (j)
				return [
					{
						title: caption(w, j),
						value: dollars(j.pay),
						detail: 'Leave dock and set a course. Steer to take over at any time.',
						run: () => fly(j.target),
					},
					{
						title: 'Drop job',
						detail: 'Leave the goods and forfeit payment.',
						run() {
							c.contract = null;
							notify('Job released');
						},
					},
				];
			return offerings(w).map(function (offer) {
				const site = heading(w, offer.target);
				const detail =
					offer.type === 'freight'
						? 'Delivery on docking.'
						: offer.type === 'bounty'
							? 'Destroy or board the mark for extra salvage.'
							: offer.type === 'survey'
								? 'Land and recover two drill cores.'
								: 'Extract the flight recorder.';
				return {
					title: caption(w, offer),
					value: dollars(offer.pay),
					detail: detail + ' ' + range(site ? distance(p, site) : 0) + ' · Accept and launch.',
					run() {
						c.contract = offer;
						fly(offer.target);
					},
				};
			});
		}
		case 'Guns':
			return weapons.flatMap(function (g, i): Choice[] {
				const n = c.tiers[i] ?? 0;
				const on = c.fitted.includes(i);
				const cost = [250, 360, 670, 1190][n] ?? 0;
				const fit = c.fitted.length < h.guns;
				const info =
					g.note +
					' ' +
					damage(g, Math.max(1, n)) +
					' hull · ' +
					Math.round(damage(g, Math.max(1, n)) * g.ion) +
					' shield · ' +
					g.wind +
					's windup · ' +
					g.range +
					' m';
				const item: Choice = {
					title: g.name + (n ? ' ' + grades[n - 1] : ''),
					value: on ? 'Unfit' : n ? 'Fit' : dollars(cost),
					detail: info,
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
				return [
					item,
					{
						title: '↳ Upgrade to ' + grades[n],
						value: dollars(cost),
						detail: g.name + ' · ' + damage(g, n) + ' → ' + damage(g, n + 1) + ' hull per salvo. Applies in storage too.',
						run() {
							buy(cost, 'Battery upgraded', function () {
								c.tiers[i] = n + 1;
							});
						},
					},
				];
			});
		case 'Kits':
			return kits.map(function (kit, i) {
				const fitted = c.kits.includes(i);
				return {
					title: kit.name,
					value: fitted ? 'Sell $140' : '$240',
					detail: kit.note + ' · ' + c.kits.length + '/' + h.bays + ' bays',
					run() {
						if (!fitted && c.kits.length >= h.bays) return notify('Sell a kit to free a bay');
						if (fitted && i === 2 && (c.contract?.tons ?? 0) > h.hold) return notify('Deliver the freight first');
						buy(fitted ? -140 : 240, kit.name + (fitted ? ' sold' : ' installed'), function () {
							c.kits = fitted ? c.kits.filter(v => v !== i) : [...c.kits, i];
							refit(w, p.hull, false);
						});
					},
				};
			});
		case 'Yard': {
			const repair = Math.min(c.cash, Math.ceil(p.max - p.hp));
			return [
				{
					title: 'Patch armor',
					value: p.hp === p.max ? 'Sound' : dollars(repair),
					detail: h.name + ' · ' + Math.ceil(p.hp) + '/' + p.max + ' hull · Repair as much as you can afford.',
					run() {
						buy(repair, repair ? 'Hull repaired' : 'No repairs made', function () {
							p.hp = Math.min(p.max, p.hp + repair);
						});
					},
				},
				...hulls.map(function (ship, i) {
					const cost = ship.price - h.price;
					return {
						title: ship.name,
						value: cost > 0 ? dollars(cost) : cost === 0 ? 'Yours' : 'Traded',
						detail:
							ship.role +
							' · ' +
							ship.hp +
							' armor · ' +
							ship.shield +
							' shield · ' +
							ship.guns +
							' guns · ' +
							ship.bays +
							' bays · ' +
							ship.hold +
							' tons',
						run() {
							if (cost <= 0) return notify('Trade up to a larger hull');
							buy(cost, ship.name + ' ready to fly', () => refit(w, i, true));
						},
					};
				}),
			];
		}
		case 'Crew': {
			const cost = Math.ceil(c.crew.reduce((n, s) => n + 100 - s.hp, 0) * 0.42);
			return [
				{
					title: 'Infirmary',
					value: cost ? dollars(cost) : 'Healthy',
					detail: 'Treat everyone. A downed hand can’t work until healed. Emergency aid for a broke crew.',
					run() {
						if (c.crew.every(hand => !hand.hp) && c.cash < cost) {
							for (const hand of c.crew) hand.hp = 20;
							return notify('All hands stabilized at 20 HP');
						}
						buy(cost, 'All hands healthy', function () {
							for (const hand of c.crew) hand.hp = 100;
						});
					},
				},
				...crewDefs.map(function (def, i) {
					const hand = c.crew.find(v => v.id === i);
					return {
						title: hand ? roster(hand) : def.name,
						value: hand ? (faces[hand.station] ?? 'Bow') : 'Hire $320',
						portrait: i,
						detail:
							def.role +
							' · ' +
							def.bonus +
							'. ' +
							(hand
								? (level(hand) === 5 ? 'Veteran' : (hand.xp % 100) + '/100 XP') +
									' · Select to move station. Penetrating hits wound this section.'
								: '“' + def.line + '”'),
						run() {
							if (hand) {
								hand.station = (hand.station + 1) % 4;
								notify(def.name + ' · ' + faces[hand.station]);
								return;
							}
							buy(320, def.name + ' signed on', function () {
								c.crew.push({ id: i, station: (i + 2) % 4, hp: 100, xp: 0 });
							});
						},
					};
				}),
			];
		}
	}
};
export const manifest = function (w: World): TemplateResult {
	const p = w.player,
		c = w.captain;
	return html`<div class="manifest"><b>${p.name}</b> · ${Math.ceil(p.hp)}/${p.max} hull · ${c.fitted.length}/${frame(p).guns} guns · ${c.contract?.tons ?? 0}/${capacity(w)} t<br>${logbook(c)}</div>`;
};
