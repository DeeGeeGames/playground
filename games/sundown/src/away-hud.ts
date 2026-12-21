import { html, svg } from 'lit-html';
import type { createAway } from './away';
import type { Dispatch } from './hud';
import type { Device } from './input';
import { crewDefs, type Crew } from './model';

type Readout = ReturnType<ReturnType<typeof createAway>['info']>;
const scope = function (a: Readout) {
	return svg`<svg class="away-scope" viewBox="-860 -760 1720 1520">
		<path fill="none" stroke="#ffc58455" stroke-width="10" d="M0-736v1472M-835 0H835"/>
		${a.walls.map(w => svg`<circle cx=${w.x} cy=${w.z} r=${w.radius} fill="#7f7c80"/>`)}
		${a.vents.map(v => svg`<circle cx=${v.x} cy=${v.z} r=${v.radius} fill=${v.until < 1.5 ? '#ff7354ac' : '#e750402d'}/>`)}
		${a.kits.map(v => svg`<path transform="translate(${v.x} ${v.z})" d="M0-66V66 M-66 0H66" stroke="#81ffa2" stroke-width="43"/>`)}
		${a.points.map(v => svg`<path transform="translate(${v.x} ${v.z})" d="M0-88L78 0 0 88 -78 0Z" fill=${v.job === 'bypass' || v.job === 'cash' || v.job === 'rescue' ? '#72fefe' : '#ffcb4d'}/>`)}
		${a.threats.map(v => svg`<circle cx=${v.x} cy=${v.z} r=${a.focus === v ? 65 : 44} fill="#ff6740" stroke=${a.focus === v ? 'white' : 'none'} stroke-width="13"/>`)}
		${a.allies.map(v => svg`<circle cx=${v.x} cy=${v.z} r="39" fill=${v.role === 'survivor' ? '#83ffaa' : '#93bedb'}/>`)}
		<circle cx=${a.x} cy=${a.z} r="56" fill="#fff"/><circle cx=${a.x} cy=${a.z} r="87" stroke="#fff" stroke-width="12" fill="none"/>
	</svg>`;
};

export const deckHud = function (away: ReturnType<typeof createAway>, team: Crew[], d: Device, send: Dispatch) {
	const a = away.info();
	const touch = d === 'touch';
	const k = function (pad: string, key: string) {
		return touch ? '' : html`<kbd>${d === 'pad' ? pad : key}</kbd>`;
	};
	return html`<div class="deck expedition">
		<div class="away-mast">
			<small>${a.title} · ${a.final ? '2' : '1'}/2 · ${a.room}</small>
			<strong>${a.objective}</strong>
			<span class="away-hint">${a.hint}</span>
		</div>
		<div class="away-watch">
			<button @click=${() => send('pause')}>${k('☰', 'Space')}Pause</button>
			${scope(a)}
		</div>
		<div class="away-hands">${team.map(h => {
			const person = crewDefs[h.id];
			return html`<div class=${h.id === a.lead ? 'point' : ''} style="--hand:${person?.color}">
				<div><span>${h.id === a.lead ? '▸ ' : ''}${person?.name.split(' ')[0]}</span> ${Math.ceil(h.hp) || 'Down'}</div>
				<i style="width:${h.hp}%"></i>
			</div>`;
		})}</div>
		${a.action ? html`<div class="away-use">${k('A', 'Enter')}Hold · ${a.action}<i style="width:${a.progress * 100}%"></i></div>` : ''}
		${touch ? html`<div class="stick">Move</div>` : ''}
		<div class="away-orders">
			${touch ? '' : html`<span class="away-move">${k('LS', 'WASD')} Move</span>`}
			<button @click=${() => send('switch')}>${k('X', 'C')}Lead</button>
			<button @click=${() => send('track')}>${k('Y', 'T')}${a.formation}</button>
			<button @click=${() => send('rise')}>${k('LB/RB', 'Q/E')}${a.target ?? 'Focus'}</button>
			<button @click=${() => send('brace')} class=${a.charges || a.shield ? 'packed' : 'spent'}>${k('LT', 'R')}${a.shield ? 'Shield ' + Math.ceil(a.shield) : a.gear + ' ×' + a.charges}</button>
		</div>
		<div class="away-triggers">
			<button class=${a.action ? 'hot' : ''} data-hold="ok">${k('A', 'Enter')}Use</button>
			<button class="away-fire" data-hold="fire">${k('RT', 'F')}Fire</button>
		</div>
		${a.transfer ? html`<div class="away-transfer"><small>${a.title}</small><strong>${a.objective}</strong></div>` : ''}
	</div>`;
};
