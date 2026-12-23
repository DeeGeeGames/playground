import { html, render } from 'lit-html';
import { experiments } from './catalog';

const list = document.getElementById('experiments');
if (!list) throw new Error('Experiment list is missing.');

render(experiments.map(function (experiment) {
	return html`
		<li class="game-card">
			${experiment.thumbnail ? html`<img class="game-art" src=${experiment.thumbnail} alt=${experiment.thumbnailAlt ?? ''} width="1100" height="619" />` : ''}
			<div class="game-meta"><p class="status">${experiment.status ?? 'Prototype'}</p><p class="genre">${experiment.category}</p></div>
			<h2>${experiment.title}</h2>
			<p class="game-description">${experiment.description}</p>
			<p class="controls">${experiment.controls}</p>
			<a class="action action-primary" href=${experiment.href} aria-label=${`Play — ${experiment.title}`}><span aria-hidden="true">▷</span> Play</a>
		</li>`;
}), list);

const games = Array.from(list.querySelectorAll<HTMLAnchorElement>('a.action'));
const focusGame = function (link: HTMLAnchorElement | undefined) {
	if (!link) return;
	link.focus({ preventScroll: true });
	link.closest('.game-card')?.scrollIntoView({ block: 'nearest' });
	link.scrollIntoView({ block: 'nearest' });
};
const controller = function () {
	try {
		return navigator.getGamepads?.().find(pad => pad?.connected);
	} catch {
		// The embedding page can block gamepad access.
		return undefined;
	}
};
const control = function (pad: Gamepad) {
	const pressed = pad.buttons.findIndex((b, i) => b.pressed && (i === 0 || (i >= 12 && i <= 15)));
	if (pressed !== -1) return pressed;
	const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0;
	if (Math.max(Math.abs(x), Math.abs(y)) < 0.55) return -1;
	return Math.abs(x) > Math.abs(y) ? (x < 0 ? 14 : 15) : y < 0 ? 12 : 13;
};

let frame = 0;
const stop = function () {
	cancelAnimationFrame(frame);
	frame = 0;
};
const watch = function () {
	stop();
	if (!document.hasFocus()) return;
	const pad = controller();
	if (!pad) return;
	if (document.activeElement === document.body && !window.scrollY) {
		focusGame(games.find(link => link.href === document.referrer) ?? games[0]);
	}
	// Ignore a carried confirm, then launch on release so the game starts at neutral.
	let held = pad.buttons[0]?.pressed ? 0 : -1;
	let repeat = 0;
	let pending: HTMLAnchorElement | undefined;
	const poll = function (now: number) {
		const current = controller();
		if (!current || current.index !== pad.index) return watch();
		frame = requestAnimationFrame(poll);
		const key = control(current);
		if (key === held && (key < 12 || now < repeat)) return;
		repeat = now + (key === held ? 145 : 320);
		held = key;
		if (pending) {
			const link = pending;
			pending = undefined;
			if (link === document.activeElement) link.click();
			return;
		}
		if (key < 0) return;
		const i = games.findIndex(link => link === document.activeElement);
		if (i < 0) return focusGame(games[0]);
		if (key === 0) {
			pending = games[i];
			return;
		}
		const columns = getComputedStyle(list).gridTemplateColumns.split(' ').length;
		const step = key < 14 ? columns : 1;
		focusGame(games[i + (key === 12 || key === 14 ? -step : step)]);
	};
	frame = requestAnimationFrame(poll);
};
window.addEventListener('gamepadconnected', watch);
window.addEventListener('gamepaddisconnected', watch);
window.addEventListener('pageshow', watch);
window.addEventListener('pagehide', stop);
window.addEventListener('focus', watch);
window.addEventListener('blur', stop);
