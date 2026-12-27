import { html, nothing } from 'lit-html';
import { challenges } from './career';
import { canFollowJab, cost, distance, limit, type Fighter, type Fight } from './fight';
import { lessons } from './drills';
import { mapping, type Device } from './input';
import { monster } from './roster';
import type { Session } from './session';

export const portrait = function(id: number, skin = 0) {
	return html`<span class="portrait skin-${skin}" style="background-position:${id % 5 * 25}% ${id < 5 ? 0 : 100}%" role="img" aria-label=${monster(id).name}></span>`;
};

const status = function(unit: Fighter, local: boolean) {
	const side = unit.side;
	const name = monster(unit.id).name;
	return html`<div class="vitals side-${side}">
		${portrait(unit.id, unit.skin)}
		<div class="meters">
			<div class="nametag"><b>${!side ? 'P1' : local ? 'P2' : 'CPU'}</b> ${name} <small>${Math.ceil(unit.hp)}</small></div>
			<div class="life"><i style="width:${unit.hp / unit.max * 100}%"></i></div>
			<div class="stamina"><i style="width:${unit.stamina}%"></i></div>
			<div class="charge ${unit.charge === 100 ? 'full' : ''}"><i style="width:${unit.charge}%"></i><span>${unit.charge === 100 ? 'Ultimate' : unit.charge + ' ⚡' + (unit.charge >= cost(unit) ? ' Ready' : '')}</span></div>
			<div class="feedback">${unit.show ? unit.label : unit.guard ? 'Guard' : unit.flight ? 'Flight' : ''}</div>
		</div></div>`;
};

const touchLabel = function(action: string, name: string) {
	return action === 'special' ? 'Skill' : action === 'ultimate' ? 'Ult' : action === 'kick' ? 'Lift' : name;
};
const drillButtons = [['Move'], ['jab'], ['jab', 'hook'], ['kick'], ['flight', 'slam'], ['grab'], ['guard'], ['special'], ['ultimate']];
const prompt = function(action: string, device: Device) {
	const key = mapping.find(([type]) => type === action);
	if (!key) return device === 'touch' ? 'Stick' : device === 'pad' ? 'Left stick' : 'WASD';
	return device === 'touch' ? touchLabel(key[0], key[1]) : key[device === 'pad' ? 3 : 2];
};
const drillHint = function(fight: Fight, index: number, text: string, device: Device) {
	const [hero, rival] = fight.pair;
	// A mistimed second hit can knock the dummy out of reach for the next try.
	if (index > 0 && index <= 5 && !hero.attack && distance(hero, rival) > 4.4) {
		return html`Move closer to try again. <kbd>${prompt('Move', device)}</kbd>`;
	}
	if (index === 2 && canFollowJab(hero)) {
		return html`Jab landed! Tap Hook <kbd>${prompt('hook', device)}</kbd>`;
	}
	if (index === 4 && hero.flight && hero.y > .7) {
		return html`Dive onto your rival. <kbd>${prompt('slam', device)}</kbd>`;
	}
	return html`${text} ${drillButtons[index]?.map(key => html`<kbd>${prompt(key, device)}</kbd>`)}`;
};
const objective = function(fight: Fight, index: number, device: Device) {
	const challenge = challenges[index];
	if (!challenge) return nothing;
	const done = challenge[1](fight) && (index < 7 || fight.winner === 0);
	const combo = index === 0 ? ['jab', 'hook'] : index === 4 ? ['jab', 'kick', 'slam'] : undefined;
	const sequence = !done && combo ? ' · ' + combo.map(key => prompt(key, device)).join(' → ') : '';
	return html`<div class="objective">${done ? '✓' : '★'} ${challenge[0]}${sequence}</div>`;
};
export const hints = function(device: Device) {
	return html`<div class="hints">${mapping.map(([, name, key, pad]) => html`<span><kbd>${device === 'pad' ? pad : key}</kbd>${name}</span>`)}</div>`;
};

export const controls = function() {
	return html`<div class="stick" data-stick><i></i></div>
		<div class="actions">${mapping.map(([action, name]) => html`<button tabindex="-1" data-attack=${action} aria-label=${name}>${touchLabel(action, name)}</button>`)}</div>`;
};

export const display = function(s: Session, fight: Fight, intro: number, drillPass: number, device: Device, pause: () => void) {
	const lesson = lessons[s.lesson];
	const practice = fight.practice;
	return html`<div class="scores">
		${status(fight.pair[0], s.mode === 'local')}
		<div class="clock">${practice ? '∞' : Math.ceil((limit - fight.frame) / 60)}
			<button aria-label="Pause" @click=${pause}>Ⅱ</button>
		</div>
		${status(fight.pair[1], s.mode === 'local')}
	</div>
	${fight.pair.map(a => a.combo > 1 ? html`<div class="combo c${a.side}">${a.combo} hits!</div>` : nothing)}
	${intro > 0 || fight.winner !== undefined ? html`<div class="callout">${intro > 24 ? 'Ready?' : intro > 0 ? 'Fight!' : fight.winner === 'draw' ? 'Draw' : fight.frame >= limit ? 'Time!' : 'K.O.!'}</div>` : nothing}
	${practice && lesson ? html`<div class="lesson"><b>${drillPass ? 'Nice!' : lesson[0]} · ${s.lesson + 1}/9</b>
		${drillPass ? s.lesson === 8 ? 'All drills complete! Free practice next.' : 'Drill complete' : drillHint(fight, s.lesson, lesson[1], device)}</div>` :
		practice && s.hints ? html`<div class="objective">Free practice · Pause to set rival</div>` :
		s.mode === 'story' && s.hints ? objective(fight, s.index, device) : nothing}
	${s.hints && device !== 'touch' && (!practice || !lesson) ? hints(device) : nothing}`;
};
