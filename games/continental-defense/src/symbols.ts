import { svg } from 'lit-html';

const symbols = {
	crossing: svg`<path d="M2 12h2m4 0h2m4 0h8m-6-6 6 6-6 6"/>`,
	check: svg`<path d="m4 12 5 5L20 6" stroke-width="3"/>`,
	shield: svg`<path d="M12 2 3.5 5.5v6C4 17 8 20.5 12 22c4-1.5 8-5 8.5-10.5v-6Z"/>`,
	build: svg`<path d="M12 2 3.5 5.5v6C4 17 8 20.5 12 22c4-1.5 8-5 8.5-10.5v-6Z M12 8v7 M8.5 11.5h7"/>`,
	reserve: svg`<path fill="currentColor" stroke="none" d="M2 7 12 2l10 5v5L12 7 2 12zm0 9 10-5 10 5v5l-10-5-10 5Z"/>`,
	objective: svg`<path d="m12 2 3 6.1 6.7 1-4.9 4.8 1.2 6.8-6-3.2-6 3.2 1.2-6.8-4.9-4.8 6.7-1z" fill="currentColor"/>`,
	alien: svg`<path fill="currentColor" stroke="none" fill-rule="evenodd" d="m12 1 4.5 3-1.1 3.6 5.9-5.1-.7 7.4-3 1.8 4.5.1L24 18l-4.6-3.5-2.1 1.9 2.9 2.6-5.1 4 1-4.2-4.1 2.1-4.1-2.1L9 23l-5.2-4 3-2.6-2.2-1.9L0 18l1.9-6.2 4.5-.1-3-1.8-.7-7.4 5.9 5.1L7.5 4Zm-1.3 14.7-.7-3L5.4 11l2.2 3.7Zm2.6 0 .7-3 4.6-1.7-2.2 3.7Z"/>`,
	cube: svg`<path d="m12 2 9 5v10l-9 5-9-5V7z M3 7l9 5 9-5M12 12v10M7.5 4.5l9 5"/>`,
	signal: svg`<circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M7.5 7.5a6.4 6.4 0 0 0 0 9m9 0a6.4 6.4 0 0 0 0-9M5 4a10.6 10.6 0 0 0 0 16m14 0a10.6 10.6 0 0 0 0-16"/>`,
	next: svg`<path d="m6 5 7 7-7 7M13 5l7 7-7 7" stroke-width="3"/>`,
	arrow: svg`<path d="M2 12h19m-6-6 6 6-6 6"/>`,
	undo: svg`<path d="M3 10h11a6 6 0 0 1 0 12h-4M9 4l-6 6 6 6"/>`,
	plus: svg`<path d="M4 12h16M12 4v16"/>`,
	minus: svg`<path d="M4 12h16"/>`,
	center: svg`<path d="M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6"/><circle cx="12" cy="12" r="3"/>`,
	help: svg`<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4 2.8c-1 .4-1 1-1 2M12 17h.01"/>`,
	menu: svg`<path d="M3 6h18M3 12h18M3 18h18"/>`,
	history: svg`<path d="M3 10a9.3 9.3 0 1 1 1.7 8M3 4v6h6m3-3v6l4 2"/>`,
	sound: svg`<path d="M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8m3-11q7 7 0 14"/>`,
	muted: svg`<path d="M3 9h4l5-5v16l-5-5H3Zm13 0 6 6m0-6-6 6"/>`,
	cancel: svg`<path d="m5 5 14 14M19 5 5 19"/>`,
};

export const icon = function (name: keyof typeof symbols, size = 20) {
	return svg`<svg width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
		stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">${symbols[name]}</svg>`;
};

export const insignia = svg`<svg class="insignia" width="52" height="54" viewBox="0 0 52 54" fill="currentColor">
	<path d="M26 1 2 9v9l5 3v-8l19-6 19 6v8l5-3V9zM2 22l7 4 3 8 14 11 14-11 3-8 7-4-5 15-19 16L7 37z"/>
	<path d="M26 12 10 31l16-7 16 7zM19 31l7-3 7 3-7 7z"/>
</svg>`;
