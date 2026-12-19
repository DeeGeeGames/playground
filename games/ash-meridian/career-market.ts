import { html } from 'lit-html';
import { manifest, world } from './career-data';
import { arsenal, berths, navigate, newMech, note, owner, price, stockLimit, type Career } from './career-sim';
import { chassisStats, gunStats, rail, sponsor, type Actions } from './career-ui';
import { portrait } from './field';
import { frames, weapons } from './model';

export const market = function (c: Career, ui: Actions) {
	const frame = manifest[c.selected];
	const gun = arsenal[c.selected - manifest.length] ?? 'beam';
	const item = weapons[gun];
	const local = function (i: number) {
		return (i + c.location) % 3 === 0;
	};
	const cost = price(c, frame ? frames[frame].price : item.price, local(c.selected));
	const owned = c.stock.filter(w => w === gun).length;
	const sale = Math.floor(item.price / 2);
	return html`<div class="am-split am-market">
		<section class="am-slab">
			${rail('Mech dealers', `${c.fleet.length} / ${berths} bays filled`)}
			<div class="am-list">
				${manifest.map((id, i) => html`<button class=${`am-row ${i === c.selected ? 'chosen' : ''}`} @click=${ui.select(i)}>
					<img src=${portrait(id)}>
					<span>${frames[id].name} <small>${price(c, frames[id].price, local(i))} CR ${local(i) ? '★' : ''}</small></span>
				</button>`)}
			</div>
			${rail('Arms exchange', '★ Local stock')}
			<div class="am-list">
				${arsenal.map((w, i) => {
					const index = manifest.length + i;
					return html`<button class=${`am-row ${index === c.selected ? 'chosen' : ''}`} @click=${ui.select(index)}>
						<span>${weapons[w].name} <small>${price(c, weapons[w].price, local(index))} CR ${local(index) ? '★' : ''}</small></span>
						<b>×${c.stock.filter(g => g === w).length}</b>
					</button>`;
				})}
			</div>
		</section>
		<section class="am-slab">
			${sponsor(owner(c))}
			<p class="am-subtle">${world(c.location).name} dealers offer 12% off local goods. Standing adjusts prices by up to 10%.</p>
			${frame ? html`<div class="am-showcase">
				<img src=${portrait(frame)}><div><span class="eyebrow">${frames[frame].tons} t · ${frames[frame].role}</span>
				<h2>${frames[frame].name}</h2><b>${cost} CR</b></div>
			</div>
			${chassisStats(frame)}
			<p>${frames[frame].loadout.map(w => weapons[w].name).join(' · ')}</p>
			<button class="primary" ?disabled=${c.funds < cost || c.fleet.length >= berths} @click=${ui.change(next => {
				next.funds -= cost;
				next.fleet.push(newMech(next.nextId++, frame, null));
				note(next, `Bought ${frames[frame].name} · −${cost} CR.`);
				navigate(next, 'Hangar', next.fleet.length - 1);
				next.notice = 'Added to reserve. Assign a pilot and add to drop.';
			})}>${c.fleet.length >= berths ? 'No free bay' : `Buy ${frames[frame].name} · ${cost} CR`}</button>` :
			html`<span class="eyebrow">${item.rack ? 'Missile' : item.ammo ? 'Ballistic' : 'Energy'} · ${owned} in stores</span><h2>${item.name}</h2>
				${gunStats(gun)}
				<p class="am-subtle">Ranges show short, medium and long limits in hexes. Ammo refills at the start of each contract.</p>
				<button class="primary" ?disabled=${c.funds < cost || c.stock.length >= stockLimit} @click=${ui.change(next => {
					next.funds -= cost;
					next.stock.push(gun);
				}, `${item.name} added to stores.`)}>${c.stock.length >= stockLimit ? 'Stores full' : `Buy ${item.name} · ${cost} CR`}</button>
				<button ?disabled=${!owned} @click=${ui.change(next => {
					next.stock.splice(next.stock.indexOf(gun), 1);
					next.funds += sale;
				}, `Sold ${item.name}.`)}>Sell one · ${sale} CR</button>`}
			<button @click=${ui.go('Hangar')}>Go to hangar ›</button>
		</section>
	</div>`;
};
