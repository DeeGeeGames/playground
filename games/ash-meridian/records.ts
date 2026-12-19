import { html, type TemplateResult } from 'lit-html';
import { integrity, type Battle, type Unit, type Section } from './combat';
import { frames, weapons } from './model';
import { portrait } from './field';
import { pilotArt } from './portraits';

export interface Dialog {
	title: string;
	view(): TemplateResult;
	wide?: boolean;
}

const labels: Record<Section, string> = {
	HD: 'Head', CT: 'Core', LT: 'L. torso', RT: 'R. torso', LA: 'L. arm', RA: 'R. arm', LL: 'L. leg', RL: 'R. leg',
};
const sections: Section[] = ['HD', 'CT', 'LT', 'RT', 'LA', 'RA', 'LL', 'RL'];

export const condition = function (u: Unit) {
	if (u.dead) return 'Destroyed';
	if (u.unconscious) return 'Unconscious';
	if (u.shutdown) return 'Shutdown';
	if (u.prone) return 'Prone';
	return integrity(u) + '%';
};
export const personnel = function (u: Unit) {
	return html`<img class="face" src=${pilotArt(u.portrait)}>
		<span><strong>${u.pilot}</strong><small>${frames[u.frame].name} · ${frames[u.frame].tons} t</small></span>`;
};

export const manifest = function (b: Battle, first: Unit, update: () => void, save: () => void): Dialog {
	let focus = first;
	return { title: 'Field roster', wide: true, view() {
		const u = focus;
		const frame = frames[u.frame];
		return html`<div class="chapters">${b.units.map(unit => html`<button
			class=${[unit.side, unit === u ? 'chosen' : ''].join(' ')}
			@click=${() => { focus = unit; update(); }}>${unit.pilot}</button>`)}</div>
			<div class="record">
				<div><div class="pilot">${personnel(u)}</div>
					<div class="model"><img src=${portrait(u.frame, u.side === 'enemy')}></div>
					<h3>${frame.role} / ${condition(u)}</h3>
					<p>Gunnery ${u.gunnery} · Piloting ${u.piloting} · Injuries ${u.injuries}/6<br>
					Heat ${u.heat} (+${u.heatGain}) · ${frame.sinks} base sinks
					${u.club ? html`<br>Carrying a ${u.club} club` : ''}</p>
					${u.side === 'ally' && !b.result && !u.dead && !u.shutdown && !u.unconscious ? html`
						<button class="wide" @click=${() => { u.powerDown = !u.powerDown; save(); update(); }}>
							${u.powerDown ? 'Cancel shutdown' : 'Shut down at round end'}</button>
						<small>Skip the next round. Enemies can aim at individual sections.</small>` : ''}
				</div>
				<div>
					<div class="plating"><b>Zone</b><b>Armor</b><b>Rear</b><b>Hull</b><b>Criticals</b>
					${sections.map(id => {
						const p = u.parts[id];
						return html`<span class=${p.structure ? '' : 'danger'}>${labels[id]}</span>
							<span class=${p.armor ? '' : 'danger'}>${p.armor}/${p.maxArmor}</span>
							<span>${p.maxRear ? p.rear + '/' + p.maxRear : '—'}</span>
							<span>${p.structure}/${p.maxStructure}</span>
							<span>${p.crits.join(', ') || '—'}</span>`;
					})}</div>
					${u.mounts.map(m => html`<div class="spec-line"><strong>${m.section} · ${weapons[m.weapon].name}</strong>
						${m.broken ? 'Broken' : weapons[m.weapon].ammo ? m.ammo + ' rounds' : 'Energy'} · +${weapons[m.weapon].heat} heat</div>`)}
				</div>
			</div>`;
	} };
};

export const journal = function (b: Battle): Dialog {
	return { title: 'Combat log', wide: true, view() {
		return html`<p>Latest first · Roll / required · HD head, CT core, L/R left and right torso (T), arm (A) or leg (L)</p>
			<div class="journal">${b.log.slice().reverse().map(line =>
				html`<div class=${line.startsWith('Round ') ? 'round' : ''}>${line}</div>`)}</div>`;
	} };
};
