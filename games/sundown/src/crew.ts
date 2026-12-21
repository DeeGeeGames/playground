import type { Choice, Counter } from './dock-state';
import { favors } from './favors';
import { dollars } from './frontier';
import { activeFavor, officerRole, orderDelay, wage } from './livelihood';
import { clamp, crewDefs, faces, level, skill, type Crew } from './model';
import { factions, log, reveal, standing } from './story';
import { stationNote } from './systems';

const homePorts = [0, 3, 4, 1, 3, 2];
const fieldSpecialties = ['Fast fire', 'Fast consoles', 'Stronger heals', 'Rifle damage', 'Squad speed', 'Better loot'];
const person = function (id: number) {
	return crewDefs[id] ?? crewDefs[0];
};
const trust = function (hand: Crew) {
	return hand.loyalty < 35 ? 'Shaken' : hand.loyalty >= 90 ? 'Loyal' : 'Steady';
};
const infirmary = function (counter: Counter): Choice {
	const { w, notify, buy } = counter;
	const c = w.captain;
	const wounds = c.crew.reduce((n, h) => n + 100 - h.hp, 0);
	const cost = c.port === 4 ? 0 : Math.ceil(wounds * 0.42);
	const down = c.crew.filter(h => !h.hp);
	const aid = c.cash < cost && down.length > 0;
	return {
		title: aid ? 'Stabilize fallen hands' : 'Infirmary',
		value: !wounds ? 'Healthy' : !cost || aid ? 'Free' : dollars(cost),
		detail: aid
			? 'Emergency aid brings downed hands back at 20 HP.'
			: 'Treat all hands. Downed crew cannot work. Saint Agnes heals for free.',
		run() {
			if (!wounds) return notify('All hands healthy');
			if (aid) {
				for (const h of down) h.hp = 20;
				return notify('Fallen hands stabilized at 20 HP');
			}
			buy(cost, 'All hands fit for duty', function () {
				for (const h of c.crew) h.hp = 100;
			});
		},
	};
};

const personal = function (counter: Counter, hand: Crew): Choice[] {
	const { w, notify, fly } = counter;
	const c = w.captain,
		life = c.life;
	const favor = favors[hand.id];
	if (!favor) return [];
	const name = person(hand.id).name;
	const stage = life.favors[hand.id] ?? 0;
	const friend = person(favor.friend).name.split(' ')[0] ?? '';
	const partner = c.crew.find(h => h.id === favor.friend);
	const delay = orderDelay(w, hand.id, true) + 's';
	if (stage >= 3) {
		const bonded = stage === 3;
		const reply = bonded ? favor.kept : favor.sold;
		const faction = factions[bonded ? favor.faction : 1];
		const decision = bonded ? favor.keep : favor.sell;
		return [
			{
				title: favor.title,
				value: bonded ? 'Bonded' : 'Closed',
				detail: '“' + reply + '”',
				run: () => notify(name + ' · ' + decision),
			},
			{
				title: friend + ' · ' + (partner ? 'Aboard' : 'For hire'),
				value: partner ? 'Loyalty ' + partner.loyalty : person(favor.friend).role,
				detail: bonded
					? name + ' can revive ' + friend + ' to 20 HP after a successful planet or wreck mission together.'
					: friend + ' opposed this deal. The crew remembers who took the money.',
				run: () => notify(bonded ? 'Take both hands on the same away team' : 'The deal is closed'),
			},
			{
				title: decision,
				value: faction + ' +15',
				detail: bonded
					? 'Your bond cuts this officer’s cooldown to ' + delay + '.'
					: 'The Company bought the evidence.',
				run: () => notify('Account settled'),
			},
		];
	}
	if (stage) {
		const bonus = stage === 2 ? 320 : 180;
		const decide = function (keep: boolean): Choice {
			const faction = keep ? favor.faction : 1;
			const trustChange = keep ? 12 : -8;
			return {
				title: keep ? favor.keep : favor.sell,
				value: keep ? 'Bond' : '+' + dollars(bonus),
				detail:
					factions[faction] +
					' +15 · ' +
					friend +
					(keep
						? ' loyalty +12 · Officer cooldown ' + delay + ' · Rescue partner.'
						: ' loyalty −8 · Company keeps the evidence.'),
				run() {
					life.favors[hand.id] = keep ? 3 : 4;
					standing(w, faction, 15);
					if (partner) partner.loyalty = clamp(partner.loyalty + trustChange, 0, 100);
					if (keep) hand.loyalty = Math.min(100, hand.loyalty + 18);
					else c.cash += bonus;
					log(w, name + ' · ' + (keep ? favor.kept : favor.sold));
					notify((keep ? 'Bond forged' : 'Sold · +' + dollars(bonus)) + ' · ' + factions[faction] + ' +15');
				},
			};
		};
		return [
			{
				title: favor.title,
				value: 'Decide',
				detail: '“' + favor.found + '”',
				run: () => notify('Choose an answer below'),
			},
			decide(true),
			decide(false),
		];
	}
	const site = w.sites[favor.target];
	if (!site) return [];
	const active = life.sponsor === hand.id;
	const pay = 240 + 95 * site.risk;
	const unavailable = !hand.hp
		? 'Treat in the infirmary'
		: hand.loyalty < 50
			? 'Needs 50 loyalty'
			: c.contract && !active
				? 'Finish or drop your job'
				: '';
	return [
		{
			title: favor.title,
			value: active ? 'Underway' : 'Request',
			detail: '“' + favor.ask + '”',
			run: () => notify('See the route below'),
		},
		{
			title: (active ? 'Resume · ' : 'Take job · ') + site.name,
			value: dollars(pay),
			detail:
				unavailable || 'Risk ' + site.risk + ' · Bring me for extra loyalty and pay. Extract, then talk at any port.',
			run() {
				if (unavailable) return notify(unavailable);
				if (!active) {
					life.sponsor = hand.id;
					c.contract = {
						type: site.kind === 'planet' ? 'survey' : 'salvage',
						goods: favor.title,
						tons: 0,
						target: site.id,
						pay,
					};
					reveal(w, site.id);
					log(w, name + ' · ' + favor.ask);
				}
				fly(site.id);
			},
		},
	];
};

const handPage = function (counter: Counter, hand: Crew): Choice[] {
	const { w, notify, buy } = counter;
	const c = w.captain,
		life = c.life;
	const def = person(hand.id);
	const lv = level(hand);
	const officer = officerRole(hand.id);
	const xp = lv < 5 ? (hand.xp % 100) + '/100 XP' : 'Veteran';
	const train = function (perk: 1 | 2): Choice {
		const trained = hand.perk === perk;
		const cost = hand.perk ? 120 : 0;
		return {
			title: perk === 1 ? 'Specialist' : 'Generalist',
			value: trained ? 'Trained' : lv < 2 ? 'Lv 2' : cost ? dollars(cost) : 'Train',
			detail:
				perk === 1
					? '+1 ' + def.role + ' skill · ' + fieldSpecialties[hand.id] + ' away. Replaces Generalist.'
					: 'Faster ship repairs. Takes 20% less damage away. Replaces Specialist.',
			run() {
				if (trained) return notify('Already trained');
				if (lv < 2) return notify('Reach level 2 on jobs and away missions');
				buy(cost, def.name + ' · ' + (perk === 1 ? 'Specialist' : 'Generalist'), function () {
					hand.perk = perk;
				});
			},
		};
	};
	return [
		{
			title: def.name + ' · Lv ' + lv,
			value: faces[hand.station] ?? 'Bow',
			portrait: hand.id,
			detail: xp + ' · ' + stationNote(hand.station) + '. Select to move. Hull hits wound local hands.',
			run() {
				hand.station = (hand.station + 1) % 4;
				notify(def.name + ' · ' + faces[hand.station]);
			},
		},
		{
			title: officer.name,
			value: life.officer === hand.id ? 'Officer' : 'Promote',
			detail: officer.effect + ' 1 supply · ' + orderDelay(w, hand.id) + 's · One officer at a time.',
			run() {
				if (!hand.hp) return notify('Treat this hand first');
				life.officer = hand.id;
				notify('Watch officer · ' + def.name);
			},
		},
		...personal(counter, hand),
		train(1),
		train(2),
		{
			title: 'Shore leave · ' + hand.loyalty + ' loyalty',
			value: hand.loyalty < 100 ? '$95' : 'Loyal',
			detail: '+12 loyalty · Below 35 loses a skill rank. Reach 90 to gain a rank. Settle back pay first.',
			run() {
				if (life.arrears) return notify('Settle wages at Market');
				if (hand.loyalty >= 100) return notify('Already loyal');
				buy(95, 'Shore leave granted', function () {
					hand.loyalty = Math.min(100, hand.loyalty + 12);
				});
			},
		},
	];
};

export const crew = function (counter: Counter): Choice[] {
	const { w, state, buy } = counter;
	const c = w.captain,
		life = c.life;
	const selected = c.crew.find(h => h.id === state.hand);
	if (selected) return handPage(counter, selected);
	return [
		infirmary(counter),
		...crewDefs.map(function (def, id): Choice {
			const hand = c.crew.find(h => h.id === id);
			const home = c.port === homePorts[id];
			const cost = home ? 240 : 320;
			if (!hand)
				return {
					title: def.name + ' · ' + def.role,
					value: 'Hire ' + dollars(cost),
					portrait: id,
					detail: def.bonus + ' · $15/watch. “' + def.line + '”',
					run() {
						buy(cost, def.name + ' signed on', function () {
							const partner = favors.findIndex(f => f.friend === id);
							const history = life.favors[partner];
							const loyalty = history === 3 ? 77 : history === 4 ? 57 : 65;
							c.crew.push({ id, station: (id + 2) % 4, hp: 100, xp: 0, perk: 0, loyalty });
						});
					},
				};
			const stage = life.favors[id] ?? 0;
			const status =
				stage === 1 || stage === 2 ? 'Talk' : life.officer === id ? 'Officer' : (faces[hand.station] ?? 'Bow');
			const job = life.sponsor === id ? activeFavor(w)?.title : !stage ? 'Job' : '';
			return {
				title: def.name + ' · L' + level(hand) + ' · ' + Math.ceil(hand.hp) + ' HP',
				value: status,
				portrait: id,
				detail:
					def.role +
					' ' +
					skill(w, id) +
					' · ' +
					def.bonus +
					' · ' +
					trust(hand) +
					' ' +
					hand.loyalty +
					' · ' +
					dollars(wage(hand)) +
					'/watch' +
					(job ? ' · ' + job : ''),
				run() {
					state.hand = id;
					state.returnTo = id + 1;
				},
			};
		}),
	];
};
