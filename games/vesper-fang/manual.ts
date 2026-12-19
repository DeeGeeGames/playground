import { html, nothing } from 'lit-html';
import type { Weapon } from './contract';
import type { Device } from './input';
import type { Technique } from './techniques';
import { armory, cap, command, rankOf, thresholds, total, type Training } from './training';

const chapters = ['First cuts', 'Low branches', 'Closing distance', 'Reversals', 'Finishers', 'Turning cuts'];
const coaching = [
	'Tap heavy as the cut lands. Leave the stick neutral. Hold up with heavy for a plain lift.',
	'Sweep low, then release down and tap the next button on contact.',
	'→ means forward. Release it as the lunge lands. For a dash attack, strike during the dash.',
	'Tap heavy again as the branch hits, or right after a parry. Light still gives a riposte.',
	'Follow a launcher with a jump. For the ground finisher, land all three cuts before heavy.',
	'On the ground, roll from down to the side and strike. Mirror these inputs when facing left.',
];
export const weaponCard = function(t: Training, w: Weapon) {
	const info = armory[w];
	const locked = total(t) < info.gate;
	const xp = t.points[w];
	const rank = rankOf(xp);
	const next = thresholds[rank + 1];
	return html`<small>${locked ? 'Sealed' : 'Rank ' + rank + '  /  6'}</small>
		<canvas width="320" height="144" data-weapon=${w} class=${locked ? 'sealed' : ''}></canvas>
		<strong>${info.name}</strong><p>${info.style}</p>
		<b>${locked ? total(t) + ' / ' + info.gate + ' total mastery' : xp === cap ? 'Mastered' : xp + ' / ' + next + ' mastery'}</b>`;
};

export const chapter = function(t: Training, w: Weapon, level: number, choose: (value: number) => void) {
	const xp = t.points[w];
	const rank = rankOf(xp);
	const gate = armory[w].gate;
	const status = total(t) < gate ? 'Sealed  ·  ' + gate + ' total mastery' : level > rank
		? xp + ' / ' + thresholds[level] + ' mastery' : 'Rank ' + rank + '  ·  ' + t.landed[w].length + ' / 14 landed';
	return html`<header><small>${armory[w].name}  ·  ${status}</small><h1>${chapters[level - 1]}</h1></header>
		<div class="ranks">
			<button @click=${() => choose(level - 1)}>‹</button>
			${chapters.map((_, i) => html`<button class=${i + 1 === level ? 'current' : i < rank ? 'open' : ''}
				@click=${() => choose(i + 1)}>${i + 1}</button>`)}
			<button @click=${() => choose(level + 1)}>›</button>
		</div>
		<p class="coach">${coaching[level - 1]}</p>`;
};

const effects = {
	launch: 'Launch', wall: 'Wall bounce', pull: 'Gather', stun: 'Stun', bounce: 'Floor bounce',
	retreat: 'Retreat', execute: 'Below 35% life', pierce: 'Armor breaker', drain: 'Focus gain', deflect: 'Reflect',
};

export const lesson = function(t: Training, w: Weapon, m: Technique, device: Device) {
	const learned = rankOf(t.points[w]) >= m.rank;
	const state = !learned ? 'Locked' : t.pinned[w] === m.route ? 'Pinned' : t.landed[w].includes(m.route) ? 'Landed' : 'New';
	return html`<span><strong>${m.name}</strong><b>${command(device, m.route)}</b></span>
		<span><small>${effects[m.effect]}${m.cost ? '   ·   ' + m.cost + ' focus' : nothing}</small><p>${m.tip}</p></span>
		<span class=${learned ? 'learned' : ''}>${state}</span>`;
};
