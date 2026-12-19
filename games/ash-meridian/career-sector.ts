import { html } from 'lit-html';
import { factions, flags, routes, world, worlds } from './career-data';
import { charterDays, deployable, note, owner, payday, secured, trip, wages, type Career } from './career-sim';
import { rail, sponsor, type Actions } from './career-ui';
import { chart, chartControls } from './chart';
import { planetArt } from './planets';

export { chartControls };

const charter = function (c: Career) {
	if (c.status === 'extended') return 'Open charter · No time limit';
	if (secured(c)) return 'Charter earned · Build your score by day 180.';
	return 'Win 8 contracts on at least 4 different worlds by day 180.';
};

export const sector = function (c: Career, ui: Actions) {
	const id = worlds[c.selected] ? c.selected : c.location;
	const port = world(id);
	const here = c.location === id;
	const { cost, days } = trip(c, id);
	const ready = deployable(c).length;
	const links = routes[id] ?? [];
	const hostile = links.filter(other => owner(c, other) !== owner(c, id));
	const orbit = function (event: MouseEvent) {
		const button = event.currentTarget;
		const map = button instanceof HTMLElement ? button.closest<HTMLElement>('.am-map') : undefined;
		ui.select(c.location)(event);
		if (map) {
			chartControls(map)?.reset();
			map.querySelector('.am-atlas')?.scrollIntoView({block: 'nearest'});
		}
	};
	return html`<div class="am-split am-map">
		${chart(c, ui, id)}
		<section class="am-slab am-port">
			<div class="am-orbit"><img src=${planetArt(id)}><div><span class="eyebrow">${here ? 'In orbit' : 'Destination'} · ${port.biome}</span><h2>${port.name}</h2>${sponsor(owner(c, id))}</div></div>
			<p>${port.description}</p>
			<div class="am-stats am-intel">
				<span>Defense<b>${c.forts[id] ? 'Garrison' : 'Exposed'}</b></span>
				<span>Hostile links<b>${hostile.length} / ${links.length}</b></span>
				<span>Charter seal<b>${c.sites.includes(id) ? '★ Earned' : 'Missing'}</b></span>
			</div>
			${!here && c.funds < cost ? html`<small>Need ${cost - c.funds} more CR for this jump.</small>` : ''}
			${!here && payday(c) <= days ?
				html`<small>Payroll of ${wages(c)} CR falls due in transit.</small>` : ''}
			${here ? html`<button class="primary" @click=${ui.go('Contracts')}>Contracts · 3 available ›</button>
				<button @click=${ui.go('Hangar')}>Hangar · ${ready} ready to deploy</button>` :
				html`<button class="primary" ?disabled=${c.funds < cost} @click=${ui.change(next => {
					next.funds -= cost;
					next.location = id;
					next.job = 0;
					note(next, `Jump to ${port.name} · −${cost} CR.`);
				}, `Arrived at ${port.name}.`, days)}>Jump · ${cost} CR / ${days} days</button>
				<button @click=${orbit}>Return to ${world(c.location).name} view</button>`}
			<div class="am-goal">
				${rail('Company charter', `Day ${c.day}`)}
				<p>${charter(c)}</p>
				<div class="am-flags"><strong>${c.wins} wins</strong><strong>${c.sites.length} worlds</strong><button @click=${ui.go('Ledger')}>Ledger ›</button></div>
			</div>
		</section>
	</div>`;
};

export const ledger = function (c: Career, ui: Actions) {
	return html`<div class="am-split">
		<section class="am-slab">
			${rail('Relations', 'Influence / 6')}
			${flags.map(flag => html`<div class="am-faction">
				<div class="am-rail">${sponsor(flag)}<b>${c.rep[flag] > 0 ? '+' : ''}${c.rep[flag]} · ${c.owners.filter(f => f === flag).length} worlds</b></div>
				<p>${factions[flag].charter}</p>
			</div>`)}
			<p class="am-subtle">A win gives your client +2 and their rival −1. Defeat costs 1 with your client. Favor raises payouts and cuts local prices. An invasion takes a world or breaks its garrison. A defense installs a garrison. Other fronts shift every 15 days.</p>
			${rail('Payroll', `Due in ${payday(c)}d`)}
			<p>Ship 24 · Pilots ${8 * c.pilots.length} · Staff ${12 * c.posts.length} · <b>${wages(c)} CR / 30 days</b></p>
			<p class="am-subtle">Your company closes below −150 CR or if every pilot dies.</p>
		</section>
		<section class="am-slab">
			${rail('Company charter', c.status === 'extended' ? 'Open' : `${charterDays + 1 - c.day} days left`)}
			<p>${charter(c)}</p>
			<div class="am-stats"><span>Wins<b>${c.wins}/${c.sorties}</b></span><span>Worlds<b>${c.sites.length}</b></span><span>Captures<b>${c.taken}</b></span><span>Kills<b>${c.kills}</b></span></div>
			<button @click=${ui.change(() => {}, 'Board and medical records updated.', 5)}>Stand down · 5 days</button>
			${rail('Dispatches', 'Latest first')}
			<ol class="am-dispatches">${c.log.map(entry => html`<li>${entry}</li>`)}</ol>
		</section>
	</div>`;
};
