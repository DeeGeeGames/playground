import { marketPorts, locked, sectorOf } from './sectors';
import type { Choice, Counter } from './dock-state';
import { dollars } from './frontier';
import { freeHold, payArrears, payroll, portFaction, wares, watchLength, watchRations } from './livelihood';
import { clamp, distance, type World } from './model';
import { factions } from './story';

const specialties = ['Supply depot', 'Fuel −40%', 'Guns −15%', 'Repairs −25%', 'Free clinic', 'Ice cutters', 'Seed buyers', 'Ice buyers', 'Copper smelter'];
const lane = function (good: number, port: number) {
	return good * wares[0].prices.length + marketPorts.indexOf(port);
};
// A signed quantity is a load (+) or a sale (−). Walk each marginal price
// so a bulk order costs exactly the same as that many single-ton orders.
const quote = function (w: World, port: number, good: number, quantity: number, budget = Infinity) {
	const base = wares[good]?.prices[marketPorts.indexOf(port)] ?? 0;
	const phase = lane(good, port) * 4.1 + (w.story.seed % 43) + w.time / 52;
	const price = base * (1 + Math.sin(phase) * 0.15);
	const standing = w.story.reputation[portFaction(port)];
	const spread = Math.max(2, Math.ceil(price * (0.065 - standing / 2000)));
	const dir = Math.sign(quantity);
	let pressure = w.captain.life.pressure[lane(good, port)] ?? 0;
	let total = 0;
	let tons = 0;
	while (tons < Math.abs(quantity)) {
		// Even a depressed ice market must pay the seller on every ton.
		const next = Math.max(1, Math.round(price + pressure * 0.9) + dir * spread);
		if (total + next > budget) break;
		total += next;
		pressure = clamp(pressure + dir, -10, 10);
		tons++;
	}
	return { total, tons, pressure };
};

const trade = function (counter: Counter, good: number): Choice[] {
	const { w, fly, notify } = counter;
	const c = w.captain,
		life = c.life;
	const name = wares[good]?.name ?? '';
	const aboard = life.cargo[good] ?? 0;
	const basis = life.basis[good] ?? 0;
	const fill = quote(w, c.port, good, freeHold(w), c.cash).tons;
	const sellValue = quote(w, c.port, good, -aboard).total;
	const profit = sellValue - basis;
	const exchange = function (qty: number, bulk: boolean): Choice {
		const load = qty > 0;
		const size = bulk ? (load ? fill : aboard) : 1;
		const { total, pressure } = quote(w, c.port, good, qty * size);
		const verb = load ? 'Buy' : 'Sell';
		const margin = profit < 0 ? 'Loss ' + dollars(-profit) : 'Profit ' + dollars(profit);
		return {
			title: verb + (bulk ? (load ? ' max' : ' all') : '') + ' · ' + size + 't ' + name,
			value: size ? dollars(total) : '—',
			detail: load
				? freeHold(w) +
					't free · Buying raises prices. ' +
					(c.kits.includes(7) ? 'Cargo webbing protects your load on tow.' : 'A tow loses ¼ of each load, rounded up.')
				: aboard + 't aboard · Cost ' + dollars(basis) + ' · ' + margin + ' on the whole load at this port.',
			run() {
				if (load && !freeHold(w)) return notify('Hold full · Sell goods or deliver freight');
				if (load && (!size || total > c.cash)) return notify('Cannot afford a ton');
				if (!load && !aboard) return notify('No ' + name + ' aboard');
				c.cash -= qty * total;
				life.cargo[good] = aboard + qty * size;
				life.pressure[lane(good, c.port)] = pressure;
				life.basis[good] = load ? basis + total : Math.round((basis * (aboard - size)) / aboard);
				notify((load ? 'Loaded ' : 'Sold ') + size + 't · ' + (load ? '−' : '+') + dollars(total));
			},
		};
	};
	return [
		exchange(1, false),
		exchange(1, true),
		exchange(-1, false),
		exchange(-1, true),
		...w.sites
			.filter(site => site.kind === 'port' && site.id !== c.port && !locked(w, sectorOf(site.id)))
			.map(site => {
				const sale = quote(w, site.id, good, -(aboard || 1)).total;
				const km = (distance(w.player, site) / 1000).toFixed(1);
				const sector = sectorOf(site.id);
				return {
					title: 'Fly to ' + site.name,
					value: dollars(sale) + '/' + (aboard || 1) + 't',
					detail: (w.story.sector === sector ? km + ' km' : 'Jump to ' + sector) + ' · ' + name + ' bid now. Prices move during flight. Launch and set course.',
					run: () => fly(site.id),
				};
			}),
	];
};

export const market = function (counter: Counter): Choice[] {
	const { w, notify, state, buy } = counter;
	if (state.good !== undefined) return trade(counter, state.good);
	const c = w.captain,
		life = c.life;
	const port = c.port;
	const fuelRate = port === 1 ? 0.6 : 1;
	const supplyRate = port === 0 ? 3 : 5;
	const missing = 100 - Math.ceil(life.fuel);
	const fuel = Math.min(missing, Math.floor(c.cash / fuelRate));
	const supplies = Math.min(24 - life.supplies, Math.floor(c.cash / supplyRate));
	const service = Math.ceil(missing * fuelRate) + (24 - life.supplies) * supplyRate;
	const faction = portFaction(port);
	return [
		{
			title: 'Refuel & provision',
			value: service ? dollars(service) : 'Full',
			detail:
				Math.ceil(life.fuel) +
				'% fuel · ' +
				life.supplies +
				'/24 supplies · ' +
				factions[faction] +
				' ' +
				w.story.reputation[faction] +
				' · ' +
				specialties[marketPorts.indexOf(port)],
			run() {
				if (!service) return notify('Ready for the trail');
				buy(service, 'Tanks and lockers full', function () {
					life.fuel = 100;
					life.supplies = 24;
				});
			},
		},
		{
			title: 'Fuel · ' + Math.ceil(life.fuel) + '%',
			value: life.fuel < 20 && c.cash < 1 ? 'Reserve' : missing ? dollars(Math.ceil((fuel || 1) * fuelRate)) : 'Full',
			detail: 'Top up what you can. Last Water sells at 40% off. Impulse still works on empty.',
			run() {
				if (life.fuel < 20 && c.cash < 1) {
					life.fuel = 20;
					return notify('Dockmaster’s reserve · Fuel to 20%');
				}
				if (!fuel) return notify(missing ? 'Need $1 for fuel' : 'Tanks full');
				buy(Math.ceil(fuel * fuelRate), 'Tanks refueled', function () {
					life.fuel = fuel === missing ? 100 : life.fuel + fuel;
				});
			},
		},
		{
			title: 'Supplies · ' + life.supplies + '/24',
			value: life.supplies < 24 ? dollars((supplies || 1) * supplyRate) : 'Full',
			detail:
				'Top up at ' +
				dollars(supplyRate) +
				' each · ' +
				watchRations(w) +
				' per watch · 1 per officer order. Cheap at Copperhead.',
			run() {
				if (!supplies)
					return notify(life.supplies < 24 ? 'Need ' + dollars(supplyRate) + ' per supply' : 'Lockers full');
				buy(supplies * supplyRate, '+' + supplies + ' supplies', function () {
					life.supplies += supplies;
				});
			},
		},
		{
			title: life.arrears ? 'Settle back pay' : 'Ship & wages',
			value: life.arrears ? dollars(life.arrears) : dollars(payroll(w)) + '/watch',
			detail:
				'Due in ' +
				Math.ceil(watchLength - life.watch) +
				's underway · ' +
				dollars(payroll(w)) +
				' & ' +
				watchRations(w) +
				' stores. Short pay or rations cost loyalty.',
			run() {
				if (!life.arrears) return notify('All hands paid up');
				const paid = payArrears(w);
				notify('Paid ' + dollars(paid) + (life.arrears ? ' · Owe ' + dollars(life.arrears) : ' · Loyalty +8'));
			},
		},
		...wares.map(function (ware, i) {
			const localAsk = quote(w, port, i, 1).total;
			const localBid = quote(w, port, i, -1).total;
			const best = marketPorts
				.filter(id => !locked(w, sectorOf(id)))
				.map(id => ({ id, bid: quote(w, id, i, -1).total }))
				.sort((a, b) => b.bid - a.bid)[0];
			const tip =
				best && best.id !== port ? 'Best bid ' + w.sites[best.id]?.name + ' ' + dollars(best.bid) : 'Best bid here';
			return {
				title: ware.name + ' · ' + life.cargo[i] + 't',
				value: dollars(localAsk) + ' / ' + dollars(localBid),
				detail: 'Buy / sell per ton · ' + tip + ' · Open trade & routes.',
				run() {
					state.good = i;
					state.returnTo = i + 4;
				},
			};
		}),
	];
};
