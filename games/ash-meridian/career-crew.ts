import { html } from 'lit-html';
import { dossier, dossiers, posts, postsList } from './career-data';
import { berths, note, recruit, type Career, type Pilot } from './career-sim';
import { rail, type Actions } from './career-ui';
import { frames } from './model';
import { pilotArt } from './portraits';

const training = function (ui: Actions, p: Pilot, stat: 'gunnery' | 'piloting') {
	const level = p[stat];
	const xp = (6 - level) * 2;
	return html`<button ?disabled=${level <= 2 || p.xp < xp} @click=${ui.change(next => {
		const pilot = next.pilots.find(item => item.id === p.id);
		if (!pilot) return;
		pilot[stat]--;
		pilot.xp -= xp;
	}, `${dossier(p.id).name} improved ${stat}.`)}>
		${level === 2 ? 'Elite' : `Train ${stat} · ${xp} XP`}
	</button>`;
};

export const crew = function (c: Career, ui: Actions) {
	const available = dossiers.flatMap((_, id) => c.lost.includes(id) || c.pilots.some(p => p.id === id) ? [] : [recruit(id)]);
	const roster = [...c.pilots, ...available];
	const id = roster.some(p => p.id === c.selected) ? c.selected : roster[0]?.id ?? 0;
	const pilot = c.pilots.find(p => p.id === id);
	const stats = pilot ?? recruit(id);
	const profile = dossier(id);
	const waiting = Math.max(0, stats.ready - c.day);
	const cost = 35 + 24 * (9 - stats.gunnery - stats.piloting);
	const frame = c.fleet.find(m => m.pilot === id)?.frame;
	const row = function (p: Pilot) {
		const status = p.ready > c.day ? `Med bay ${p.ready - c.day}d` : `${p.xp} XP`;
		return html`<button class=${`am-row ${p.id === id ? 'chosen' : ''}`} @click=${ui.select(p.id)}>
			<img src=${pilotArt(p.id)}><span>${dossier(p.id).name}
			<small>${p.gunnery}/${p.piloting} · ${c.pilots.includes(p) ? status : 'For hire'}</small></span>
		</button>`;
	};
	return html`<div class="am-split am-crew">
		<section class="am-slab">
			${rail('Flight crew', `${c.pilots.length} / ${berths}`)}
			<div class="am-list">${c.pilots.map(row)}</div>
			${rail('Recruiting', 'Gunnery / piloting')}
			<div class="am-list">${available.map(row)}</div>
			${c.lost.length ? html`<p class="am-subtle">In memory of ${c.lost.map(i => dossier(i).name).join(' · ')}</p>` : ''}
		</section>
		<section class="am-slab">
			<div class="am-showcase am-profile">
				<img src=${pilotArt(id)}>
				<div><span class="eyebrow">${pilot ? frame ? frames[frame].name : 'Reserve' : 'Applicant'}</span>
				<h2>${profile.name}</h2><b>${waiting ? `Recovering · ${waiting}d` : 'Fit for duty'}</b></div>
			</div>
			<p>${profile.origin}</p>
			<div class="am-stats">
				<span>Gunnery<b>${stats.gunnery}</b></span><span>Piloting<b>${stats.piloting}</b></span>
				<span>Sorties<b>${stats.sorties}</b></span><span>Kills<b>${stats.kills}</b></span><span>XP<b>${stats.xp}</b></span>
			</div>
			<p class="am-subtle">Lower scores improve aim and balance. Pay 8 CR per pilot every 30 days.</p>
			${pilot ? html`<div class="am-pair">${training(ui, pilot, 'gunnery')}${training(ui, pilot, 'piloting')}</div>
				<div class="am-pair">
					<button @click=${ui.go('Hangar')}>Assign in hangar ›</button>
					${c.notice === 'Release this pilot and forfeit their training?' ? html`<button @click=${ui.change(next => {
						next.pilots = next.pilots.filter(p => p.id !== id);
						for (const m of next.fleet) if (m.pilot === id) m.pilot = null;
						note(next, `${profile.name} left the crew.`);
					}, `${profile.name} returned to the hiring pool.`)}>Confirm release</button>` :
					html`<button ?disabled=${c.pilots.length === 1 || waiting > 0} @click=${ui.change(() => {}, 'Release this pilot and forfeit their training?')}>Release pilot</button>`}
				</div>` :
				html`<button class="primary" ?disabled=${c.funds < cost || c.pilots.length >= berths} @click=${ui.change(next => {
					next.pilots.push(recruit(id));
					next.funds -= cost;
					note(next, `${profile.name} signed · −${cost} CR.`);
				}, `${profile.name} hired. Assign in the hangar.`)}>${c.pilots.length >= berths ? 'Quarters full' : `Hire ${profile.name} · ${cost} CR`}</button>`}
			${rail('Ship staff', '12 CR each / 30 days')}
			${postsList.map(post => {
				const active = c.posts.includes(post);
				const { name, role, benefit } = posts[post];
				return html`<div class="am-staff"><div><b>${name} · ${role}</b><small>${benefit}</small></div>
					<button ?disabled=${!active && c.funds < 60} @click=${ui.change(next => {
						if (active) next.posts = next.posts.filter(person => person !== post);
						else {
							next.posts.push(post);
							next.funds -= 60;
						}
						note(next, `${name} ${active ? 'left the ship' : 'joined the ship · −60 CR'}.`);
					})}>${active ? 'Release' : 'Hire · 60 CR'}</button>
				</div>`;
			})}
		</section>
	</div>`;
};
