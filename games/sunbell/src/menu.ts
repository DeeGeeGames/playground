import type { Command, Device } from './input';
import type { Soundtrack } from './audio';
import { icon, type Icon } from './print';

type Action = () => void;
type Navigation = {
	back?: Action, selected?: number, horizontal?: (step: number) => void, page?: (step: number) => void,
	prompt?: string,
};
const element = function(id: string) {
	const node = document.getElementById(id);
	if (!node) throw new Error('Missing element ' + id);
	return node;
};
const stage = element('game');
const hints = element('controls');
const sky = element('landscape');
const wind = element('wind');
const notice = element('notice');
let timer: number;
export const notify = function(message: string) {
	clearTimeout(timer);
	notice.textContent = message;
	timer = window.setTimeout(() => { notice.textContent = ''; }, 3200);
};
export const scene = function(index: number) {
	sky.style.backgroundImage = `url("./art/${index}.webp")`;
	wind.dataset['sky'] = String(index);
};
export const startWind = function() {
	for (let i = 0; i < 26; ++i) {
		const particle = document.createElement('i');
		particle.style.cssText = `top:${Math.random() * 99}%;animation-delay:${-Math.random() * 22}s;animation-duration:${12 + Math.random() * 16}s;--s:${.55 + Math.random()}`;
		wind.append(particle);
	}
};
export const clearScene = function() {
	window.clearTimeout(timer);
	notice.textContent = '';
	hints.replaceChildren();
	wind.replaceChildren();
	sky.style.backgroundImage = '';
	stage.replaceChildren();
};
export const btn = function(label: string, glyph?: Icon, style = '') {
	return `<button class="btn ${style}">${glyph ? icon(glyph) : ''}${label}</button>`;
};
export const backButton = btn('Back', 'back', 'corner');
export const turns = function(index: number, count: number) {
	return `<div class="turns"><button class="round" data-page="-1">${icon('prev')}</button>
		<div>${Array.from({ length: count }, (_, i) => `<i class="${i === index ? 'on' : ''}"></i>`).join('')}</div>
		<button class="round" data-page="1">${icon('next')}</button></div>`;
};

export class Menu {
	private nav: Navigation = {};
	private nodes: HTMLButtonElement[] = [];
	private audio: Soundtrack;
	private device: Device = 'keys';
	index = 0;
	active = true;

	constructor(audio: Soundtrack) { this.audio = audio; }
	change(device: Device) {
		this.device = device;
		document.body.dataset['input'] = device;
		this.hint();
	}
	private hint() {
		const pad = this.device === 'pad';
		const hintsList = [
			...(this.nav.page ? [[pad ? 'LB RB' : 'Q E', 'Page']] : []),
			[pad ? '✚' : this.nav.horizontal ? '↔' : '↕', this.nav.prompt ?? 'Move'],
			[pad ? 'A' : 'Enter', 'Select'],
			...(this.nav.back ? [[pad ? 'B' : 'Esc', 'Back']] : []),
		];
		hints.innerHTML = !this.active || this.device === 'touch' ? '' : hintsList.map(([key, name]) =>
			`<span><kbd>${key}</kbd>${name}</span>`).join('');
	}
	private mark(index: number, sound = true) {
		const next = (index + this.nodes.length) % this.nodes.length;
		if (this.index !== next && sound) this.audio.cue('move');
		this.nodes[this.index]?.classList.remove('chosen');
		this.index = next;
		const node = this.nodes[next];
		node?.classList.add('chosen');
		if (node?.closest('.paper')) node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	}
	open(name: string, html: string, actions: Action[], nav: Navigation = {}) {
		this.active = true;
		this.nav = nav;
		document.body.dataset['view'] = name;
		stage.innerHTML = html;
		this.nodes = [...stage.querySelectorAll<HTMLButtonElement>('button:not([data-page]):not([data-aux])')];
		if (this.nodes.length !== actions.length) throw new Error('Missing controls on ' + name);
		this.nodes.forEach((node, index) => {
			node.onpointermove = e => {
				if (e.pointerType === 'mouse' && (e.movementX || e.movementY) && this.index !== index) this.mark(index);
			};
			node.onclick = () => {
				this.audio.cue(node.classList.contains('corner') ? 'back' : 'select');
				actions[index]?.();
			};
		});
		for (const node of stage.querySelectorAll<HTMLButtonElement>('[data-page]')) {
			node.onclick = () => { this.audio.cue('move'); nav.page?.(Number(node.dataset['page'])); };
		}
		this.mark(nav.selected ?? 0, false);
		this.hint();
	}
	close() {
		this.active = false;
		this.nodes = [];
		this.nav = {};
		document.body.dataset['view'] = 'play';
		this.hint();
	}
	command(command: Command) {
		if (command === 'accept') this.nodes[this.index]?.click();
		if ((command === 'back' || command === 'pause') && this.nav.back) {
			this.audio.cue('back');
			this.nav.back();
		}
		if (command === 'up' || command === 'down') this.mark(this.index + (command === 'up' ? -1 : 1));
		if (command === 'left' || command === 'right') {
			const step = command === 'left' ? -1 : 1;
			if (this.nav.horizontal) this.nav.horizontal(step);
			else this.mark(this.index + step);
		}
		if (this.nav.page && (command === 'prev' || command === 'next')) {
			this.audio.cue('move');
			this.nav.page(command === 'prev' ? -1 : 1);
		}
	}
}
