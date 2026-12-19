import { html } from 'lit-html';
import { contracts } from './career-contracts';
import { crew } from './career-crew';
import { world } from './career-data';
import { dispatch } from './career-events';
import { hangar } from './career-hangar';
import { market } from './career-market';
import { ledger, sector } from './career-sector';
import { payday, sections, secured, wages, type Career } from './career-sim';
import { commands, type Actions, type CareerApi } from './career-ui';
import { icon, insignia } from './icons';
import { planetArt } from './planets';

export { activeConfig, finishContract, startCareer, type Career } from './career-sim';
export { validCareer } from './career-save';

const pages = { Sector: sector, Contracts: contracts, Crew: crew, Hangar: hangar, Ledger: ledger, Market: market };

const settlement = function (c: Career, ui: Actions) {
	const { report } = c;
	if (report) return html`<section class="am-slab am-result">
		<span class="eyebrow">${world(c.location).name} · After action</span>
		<h2>${report.status}</h2>
		<p>${report.summary}</p>
		<ul class="am-dispatches">${report.changes.map(item => html`<li>${item}</li>`)}</ul>
		<button class="primary" data-default @click=${ui.change(next => { next.report = null; })}>Continue ›</button>
	</section>`;
	const bankrupt = c.status === 'broke';
	const score = c.wins * 100 + c.sites.length * 75 + c.taken * 50 + c.kills * 10 + Math.floor(c.funds / 10);
	return html`<section class="am-slab am-result">
		${insignia}
		<span class="eyebrow">Service record · Day ${c.day}</span>
		<h2>${bankrupt ? 'Company dissolved' : secured(c) ? 'Charter earned' : 'Charter expired'}</h2>
		<p>${bankrupt ? c.pilots.length ? 'The last creditor called in the ship.' : 'No pilots returned to carry the company flag.' :
			secured(c) ? 'The port captains signed your permanent charter. The frontier is yours to patrol.' :
				'The ports needed eight victories across four worlds. You can keep flying as an independent company.'}</p>
		<div class="am-stats"><span>Wins<b>${c.wins}</b></span><span>Worlds<b>${c.sites.length}</b></span>
			<span>Captures<b>${c.taken}</b></span><span>Kills<b>${c.kills}</b></span><span>Score<b>${score}</b></span></div>
		${bankrupt ? '' : html`<button data-default class="primary" @click=${ui.change(next => { next.status = 'extended'; })}>Continue in open play</button>`}
		<button @click=${ui.menu}>Main menu</button>
	</section>`;
};

export const careerView = function (c: Career, api: CareerApi) {
	const ui = commands(c, api);
	const settled = c.report || c.status === 'broke' || c.status === 'scored';
	return html`<div class="am-career">
		<div class="am-console">
			<header class="am-head">
				<img src=${planetArt(c.location)}>
				<b>${world(c.location).name}</b><span>Day ${c.day}</span>
				<strong>${c.funds} CR</strong><span class="am-pay">Payroll ${wages(c)} CR in ${payday(c)}d</span>
				<button title="Field guide" @click=${api.help}>${icon('guide')}</button>
				<button title="Options" @click=${api.options}>${icon('options')}</button>
				<button title="Main menu" @click=${api.menu}>${icon('back')}<span>Menu</span></button>
			</header>
			${settled ? settlement(c, ui) : c.dispatch ? dispatch(c, c.dispatch, ui) : html`
				<nav class="am-tabs">${sections.map(section => html`<button class=${c.panel === section ? 'chosen' : ''}
					?data-default=${section === c.panel} @click=${ui.go(section)}>${section}</button>`)}</nav>
				${pages[c.panel](c, ui)}
				${c.notice ? html`<div class="am-notice">${c.notice}</div>` : ''}
			`}
		</div>
	</div>`;
};
