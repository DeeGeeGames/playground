import { html } from 'lit-html';
import { dossier, factions, world } from './career-data';
import { offer, pilotFor, readiness, type Career } from './career-sim';
import { rail, sponsor, type Actions } from './career-ui';
import { portrait } from './field';
import { frames, weapons } from './model';

export const contracts = function (c: Career, ui: Actions) {
	const index = Math.min(c.selected, 2);
	const selected = offer(c, index);
	const { client, rival, prize, loot, salvageCost, effect, config } = selected;
	const count = config.allies.length;
	const tonnage = config.allies.reduce((sum, m) => sum + frames[m.frame].tons, 0);
	const opposing = config.enemies.reduce((sum, m) => sum + frames[m.frame].tons, 0);
	const warning = tonnage < opposing ? 'Outweighed. ' : '';
	const name = world(c.location).name;
	const launch = function () {
		ui.launch({ ...c, active: index }, config);
	};
	return html`<div class="am-split am-board">
		<section class="am-slab">
			${!c.sorties ? html`<button @click=${ui.train}>Practice first · No time or crew cost</button>` : ''}
			${rail('Contracts', `${name} · ${config.biome}`)}
			${['Patrol', 'Strike', 'Siege'].map((level, i) => {
				const job = offer(c, i);
				return html`<button class=${`am-row ${i === index ? 'chosen' : ''}`} @click=${ui.select(i)}>
					<span class="am-stack">${sponsor(job.client)}<strong>${job.title}</strong><small>${level} · ${i + 2} hostiles</small></span>
					<b>${job.prize} CR</b>
				</button>`;
			})}
			${rail('Terms', 'On victory')}
			<div class="am-pair">
				<button class=${!c.salvage ? 'chosen' : ''} @click=${ui.change(next => { next.salvage = false; })}>Full pay</button>
				<button class=${c.salvage ? 'chosen' : ''} @click=${ui.change(next => { next.salvage = true; })}>Salvage · −${salvageCost} CR</button>
			</div>
			<p class="am-subtle">${c.salvage ? `${loot.map(w => weapons[w].name).join(' · ')}. Excess stock sells at half price.` :
				'Trade pay for three recovered weapons. Contracts refresh after each battle or every 15 days.'}</p>
		</section>
		<section class="am-slab">
			<span class="eyebrow">${effect} ${name} for ${factions[client].short}</span>
			<h2>${selected.title}</h2><p>${selected.summary}</p>
			${rail(factions[rival].name, `${config.enemies.length} hostiles · ${opposing} t`)}
			<div class="am-enemies">${config.enemies.map((m, i) => html`<div>
				<img src=${portrait(m.frame, true)}><span>${config.objective === 'assassinate' && !i ? '★ ' : ''}${frames[m.frame].name}</span>
			</div>`)}</div>
			${rail('Your drop', `${count} / 4 ready · ${tonnage} t`)}
			<div class="am-lineup">${c.fleet.map((m, i) => {
				const pilot = pilotFor(c, m);
				const status = readiness(c, m);
				return html`<button class=${`am-row ${status || !m.active ? 'reserve' : ''}`} @click=${ui.go('Hangar', i)}>
					<img src=${portrait(m.frame)}>
					<span>${frames[m.frame].name}<small>${pilot ? dossier(pilot.id).name : 'Vacant'}</small></span>
					<span>${!m.active ? 'Reserve' : status || `${m.condition}%`}</span>
				</button>`;
			})}</div>
			<p class="am-subtle">${count ? html`<strong>${warning}</strong>Only ready mechs deploy. A loss or retreat gives the rival the field. Allow 4–8 days.` :
				'Open the hangar to repair, assign pilots and ready your mechs.'}</p>
			<button class="primary" ?disabled=${!count} @click=${launch}>Deploy ${count} · ${prize} CR</button>
		</section>
	</div>`;
};
