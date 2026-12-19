import { html } from 'lit-html';

const shapes = {
	career: 'M3 6h18v13H3z M8 6V3h8v3 M3 11h18 M10 11v3h4v-3',
	combat: 'M12 2v6m0 8v6M2 12h6m8 0h6 M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0 M11 12h2',
	lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 15v2',
	guide: 'M3 4l9 2 9-2v15l-9 2-9-2z M12 6v15',
	options: 'M3 6h4m4 0h10M3 12h11m4 0h3M3 18h4m4 0h10 M7 4h4v4H7z M14 10h4v4h-4z M7 16h4v4H7z',
	play: 'M6 3v18l14-9z',
	pause: 'M7 5v14M16 5v14',
	full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
	back: 'M20 12H4m7-7-7 7 7 7',
	exit: 'M10 4H4v16h6 M8 12h13l-5-5m5 5-5 5',
	orders: 'M4 5h16M4 12h16M4 19h16',
	log: 'M8 5h13M8 12h13M8 19h13M3 5h1M3 12h1M3 19h1',
};
export const icon = function (name: keyof typeof shapes) {
	return html`<svg class="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
		<path d=${shapes[name]} /></svg>`;
};

export const insignia = html`<svg class="insignia" viewBox="0 0 78 66" fill="currentColor">
	<path d="M8 32a31 31 0 1 1 62 0H55L39 8 23 32ZM0 36h19l-5 8H5Zm59 0h19l-5 8h-9Z"/>
	<path d="M39 17 70 64H55L39 39 23 64H8Z M39 48l10 16H29Z"/>
</svg>`;
