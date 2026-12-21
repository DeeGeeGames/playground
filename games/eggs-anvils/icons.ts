import { svg } from 'lit-html';

const paths = {
	Move: 'M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4',
	Cut: 'M9 7a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 1 1 6.4 0ZM9 17a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 1 1 6.4 0ZM8 9l13 10M8 15 21 5',
	Fold: 'M3 3h7v11h11v7H3zM14 4c5 0 6 3 6 6l-3-2m3 2 2-3',
	Pad: 'M12 2 3 6v6q1 6 9 10 8-4 9-10V6zM8 12h8m-4-4v8',
	Strip: 'M3 14 14 3l7 7-11 11H8zM7 10l7 7m-4 4h11',
	Turn: 'M4 11a8 8 0 1 1 3 8M4 4v7h7',
	Undo: 'M9 5l-6 6 6 6m-6-6h11q7 0 7 8',
	Menu: 'M4 6h16M4 12h16M4 18h16',
	Pause: 'M8 5v14M16 5v14',
	Ship: 'M2 16V5h12v11H8m-6 0h1m11-8h4l4 5v3h-2m-6 0h1M8 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM20 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
	Next: 'M3 12h17m-7-7 7 7-7 7',
	Star: 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
};
export const icon = function(name: keyof typeof paths) {
	return svg`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d=${paths[name]} /></svg>`;
};
