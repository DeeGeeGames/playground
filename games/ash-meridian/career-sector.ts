import { html, svg } from 'lit-html';
import { factions, flags, routes, world, worlds } from './career-data';
import { charterDays, deployable, note, owner, payday, secured, trip, wages, type Career } from './career-sim';
import { rail, sigil, sponsor, type Actions } from './career-ui';
import { planetArt } from './planets';

const chart = function (c: Career, ui: Actions, selected: number) {
	const here = world(c.location);
	const target = world(selected);
	return html`<div class="am-chart">
		<svg viewBox="0 0 600 432" preserveAspectRatio="none">
			${worlds.map((w, i) => {
				const color = factions[owner(c, i)].color;
				return svg`<polygon points=${w.sector} fill=${color} fill-opacity=${i === selected ? '.32' : '.13'} stroke=${color} stroke-opacity=".6" stroke-width="2"/>`;
			})}
			${routes.map((targets, i) => targets.filter(k => k > i).map(k => svg`<line x1=${world(i).x} y1=${world(i).y} x2=${world(k).x} y2=${world(k).y} stroke="#f4e6b4" stroke-opacity=".36" stroke-width="1.5" stroke-dasharray="4,4"/>`))}
			<line x1=${here.x} y1=${here.y} x2=${target.x} y2=${target.y} stroke="var(--accent)" stroke-width="3" stroke-dasharray="5,3"/>
		</svg>
		${worlds.map((w, i) => {
			const flag = owner(c, i);
			return html`<button class=${`am-planet ${i === selected ? 'marked' : ''}`}
				style=${`left:${w.x / 6}%;top:${w.y / 4.32}%;--flag:${factions[flag].color}`} @click=${ui.select(i)}>
				<img src=${planetArt(i)}>
				<span>${sigil(flag)}${w.name}${c.forts[i] ? '+' : ''}</span>
				${c.location === i ? html`<strong>HERE</strong>` : ''}
			</button>`;
		})}
	</div>`;
};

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
	return html`<div class="am-split am-map">
		<section class="am-slab">
			${rail('Meridian front', 'Select a world')}
			${chart(c, ui, id)}
			<div class="am-flags">${flags.map(flag => html`<span>${sigil(flag)} ${factions[flag].short} <strong>${c.owners.filter(v => v === flag).length}</strong></span>`)}</div>
		</section>
		<section class="am-slab am-port">
			<div class="am-orbit"><img src=${planetArt(id)}><div><span class="eyebrow">${here ? 'In orbit' : 'Destination'} · ${port.biome}</span><h2>${port.name}</h2>${sponsor(owner(c, id))}</div></div>
			<p>${port.description}</p>
			<p class="am-subtle">${c.forts[id] ? '+ Garrison · Repels one attack.' : 'Exposed · One invasion can flip control.'} ${c.sites.includes(id) ? 'Charter seal earned.' : 'No victories here yet.'}</p>
			${here ? html`<button class="primary" @click=${ui.go('Contracts')}>Contracts · 3 available ›</button>
				<button @click=${ui.go('Hangar')}>Hangar · ${ready} ready to deploy</button>` :
				html`<button class="primary" ?disabled=${c.funds < cost} @click=${ui.change(next => {
					next.funds -= cost;
					next.location = id;
					next.job = 0;
					note(next, `Jump to ${port.name} · −${cost} CR.`);
				}, `Arrived at ${port.name}.`, days)}>Jump · ${cost} CR / ${days} days</button>
				<button @click=${ui.select(c.location)}>Return to ${world(c.location).name} view</button>`}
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
