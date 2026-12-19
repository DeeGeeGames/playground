import { html } from 'lit-html';
import { dossier } from './career-data';
import { arsenal, drops, mass, navigate, note, pilotFor, readiness, repair, resale, stockLimit, type Career, type Mech } from './career-sim';
import { chassisStats, gunStats, rail, type Actions } from './career-ui';
import { portrait } from './field';
import { frames, weapons } from './model';
import { pilotArt } from './portraits';

const refit = function (c: Career, ui: Actions, m: Mech) {
	const capacity = frames[m.frame].capacity;
	const index = Math.min(c.slot, m.loadout.length);
	const fitted = m.loadout[index];
	const weight = mass(m.loadout);
	const available = capacity - weight + (fitted ? weapons[fitted].tons : 0);
	return html`${rail('Hardpoints', `${weight} / ${capacity} t`)}
		<div class="am-mounts">
			${Array.from({ length: Math.min(6, m.loadout.length + 1) }, (_, slot) => {
				const w = m.loadout[slot];
				return html`<button class=${slot === index ? 'chosen' : ''} @click=${ui.change(next => { next.slot = slot; })}>
					<small>${slot + 1}</small> ${w ? weapons[w].name : '+ Add'}
				</button>`;
			})}
		</div>
		${fitted ? gunStats(fitted) : ''}
		${rail('Fit from stores', `${available} t free`)}
		<div class="am-mounts">
			${arsenal.filter(w => c.stock.includes(w)).map(w => html`<button ?disabled=${weapons[w].tons > available || w === fitted}
				@click=${ui.change(next => {
					next.stock.splice(next.stock.indexOf(w), 1);
					if (fitted) next.stock.push(fitted);
					const mech = next.fleet[c.selected];
					if (mech) mech.loadout[index] = w;
				}, `${weapons[w].name} installed.`)}>
				${weapons[w].name} <small>${weapons[w].tons} t × ${c.stock.filter(g => g === w).length}</small>
			</button>`)}
			${fitted ? html`<button ?disabled=${m.loadout.length <= 1 || c.stock.length >= stockLimit} @click=${ui.change(next => {
				next.stock.push(fitted);
				next.fleet[c.selected]?.loadout.splice(index, 1);
				next.slot = Math.max(0, index - 1);
			}, `${weapons[fitted].name} returned to stores.`)}>${c.stock.length >= stockLimit ? 'Stores full' : 'Strip ' + weapons[fitted].name}</button>` : ''}
			<button @click=${ui.go('Market', 6)}>Buy arms ›</button>
		</div>`;
};

const berths = function (c: Career, ui: Actions, m: Mech) {
	const pilot = pilotFor(c, m);
	return html`${rail('Pilot', 'Assign or swap')}
		<div class="am-mounts">
			${c.pilots.map(p => {
				const assigned = c.fleet.find(item => item.pilot === p.id);
				return html`<button class=${`am-row ${pilot?.id === p.id ? 'chosen' : ''}`} @click=${ui.change(next => {
					const target = next.fleet[c.selected];
					if (!target) return;
					const previous = next.fleet.find(item => item.pilot === p.id);
					if (previous) previous.pilot = target.pilot;
					target.pilot = p.id;
				}, `${dossier(p.id).name} assigned to ${frames[m.frame].name}.`)}>
					<img src=${pilotArt(p.id)}><span>${dossier(p.id).name} · ${p.gunnery}/${p.piloting}<small>
						${p.ready > c.day ? `Med bay ${p.ready - c.day}d` : assigned ? frames[assigned.frame].name : 'Reserve'}
					</small></span>
				</button>`;
			})}
		</div>`;
};

export const hangar = function (c: Career, ui: Actions) {
	const m = c.fleet[c.selected];
	if (!m) return html`<button @click=${ui.go('Hangar')}>Select a mech</button>`;
	const frame = frames[m.frame];
	const active = c.fleet.filter(item => item.active).length;
	const { cost, days } = repair(c, m);
	const sale = resale(m);
	const pilot = pilotFor(c, m);
	return html`<div class="am-split am-hangar">
		<section class="am-slab">
			${rail('Hangar', `${active} / ${drops} on drop`)}
			<div class="am-list">
				${c.fleet.map((unit, i) => {
					const person = pilotFor(c, unit);
					const status = readiness(c, unit);
					return html`<button class=${`am-row ${i === c.selected ? 'chosen' : ''}`} @click=${ui.select(i)}>
						<img src=${portrait(unit.frame)}>
						<span>${frames[unit.frame].name} · ${unit.condition}%
							<small>${person ? dossier(person.id).name : 'Vacant'} / ${status || (unit.active ? 'On drop' : 'Reserve')}</small>
						</span>
					</button>`;
				})}
			</div>
			<button class="primary" @click=${ui.go('Contracts')}>Review contracts ›</button>
			<button @click=${ui.change(next => {
				for (const unit of next.fleet) if (unit.condition < 50) unit.condition = Math.min(50, unit.condition + 25);
			}, 'Field team patched armor. Pilots rested for 5 days.', 5)}>Rest & patch · 5 days</button>
			<p class="am-subtle">Field repairs restore 25% to every mech up to 50% for free. Deploy at 30% or better.</p>
		</section>
		<section class="am-slab">
			<div class="am-showcase">
				<img src=${portrait(m.frame)}><div><span class="eyebrow">${frame.tons} t · ${frame.role}</span>
				<h2>${frame.name}</h2><b>${m.condition}% · ${pilot ? dossier(pilot.id).name : 'Vacant'}</b></div>
			</div>
			${chassisStats(m.frame)}
			<div class="am-pair">
				<button ?disabled=${!m.active && active >= drops} @click=${ui.change(next => {
					const target = next.fleet[c.selected];
					if (target) target.active = !target.active;
				})}>${m.active ? 'Send to reserve' : active < drops ? 'Add to drop' : 'Drop full'}</button>
				<button ?disabled=${!cost || c.funds < cost} @click=${ui.change(next => {
					const target = next.fleet[c.selected];
					if (target) target.condition = 100;
					next.funds -= cost;
					note(next, `${frame.name} overhauled · −${cost} CR.`);
				}, `${frame.name} restored.`, days)}>${cost ? `Repair · ${cost} CR / ${days}d` : 'Fully repaired'}</button>
			</div>
			${berths(c, ui, m)}
			${refit(c, ui, m)}
			${c.fleet.length > 1 ? html`<div class="am-sale">
				${c.notice === 'Confirm sale including installed weapons?' ? html`<div class="am-pair">
					<button @click=${ui.change(next => {
						next.fleet.splice(c.selected, 1);
						next.funds += sale;
						note(next, `${frame.name} sold · +${sale} CR.`);
						navigate(next, 'Hangar');
					})}>Confirm +${sale} CR</button><button @click=${ui.select(c.selected)}>Cancel</button>
				</div>` : html`<button ?disabled=${sale <= 0} @click=${ui.change(() => {}, 'Confirm sale including installed weapons?')}>Sell outfitted ${frame.name} · ${sale} CR</button>`}
			</div>` : ''}
		</section>
	</div>`;
};
