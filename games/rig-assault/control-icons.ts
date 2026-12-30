import { html } from 'lit-html';

const icons = {
	pilot: 'M12 2v5m0 10v5M2 12h5m10 0h5 M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M12 11.5v1',
	command: 'M2 5l6-3 8 3 6-3v17l-6 3-8-3-6 3zM8 2v17m8-14v17',
	keys: 'M3 5h18q1 0 1 1v12H2V6q0-1 1-1M5.5 9h.2m4 0h.2m4 0h.2m4 0h.2M5.5 12h.2m4 0h.2m4 0h.2m4 0h.2M8 15h8',
	pad: 'M8 6h8C21 3 22 12 23 17c0 4-4 3-7-1H8c-3 4-7 5-7 1C2 12 3 3 8 6ZM5 11h4M7 9v4m9-1h.1m2.2-2.4h.1',
	fire: 'M6 14l4 4m-6-2 4 4m-6-2 4 4m-2-6L15 5l6-2-2 6L8 20M12 8l4 4',
	salvo: 'M3 15l4-9 5-4v6l-5 9zM2 18l4 2m5-4 4-8 5-4v6l-5 8zm-1 3 4 2',
	optics: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0M12 7.5V6m0 12v-1.5M7.5 12H6m12 0h-1.5',
	camera: 'M3 7h4l2-3h6l2 3h4v13H3zM15.5 13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
	brake: 'M4.5 5q-6 7 0 14m15-14q6 7 0 14M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0M12 8.5v4m0 3v.2',
	align: 'M4 11l8-8 8 8m-16 7 8-8 8 8M12 10v11',
	center: 'M4 15a8.5 8.5 0 1 0 .5-7M4 3v6h6M12 9v6m-3-3h6',
	play: 'M5 4h5v16H5zM15 4h5v16h-5z',
	time: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 7v5l3 2M10 1h4',
	up: 'M12 21V3m-8 8 8-8 8 8',
	down: 'M12 3v18m-8-8 8 8 8-8',
	right: 'M3 12h18m-8-8 8 8-8 8',
	left: 'M21 12H3m8-8-8 8 8 8',
	mouse: 'M5 9a7 7 0 1 1 14 0v6a7 7 0 1 1-14 0zM12 2v9',
	pick: 'M5 3l15 10-7 1-4 7z',
	order: 'M5 21V4l8-2 7 3v10l-7-3-8 2',
	x: 'M5 5l14 14M5 19 19 5',
	group: 'M2 9l10 5 10-5-10-5zM2 13l10 5 10-5M2 17l10 5 10-5',
	free: 'M21 3l-5 18-5-8-8-5zM11 13 21 3',
	check: 'M4 12l5 5L20 6',
	undo: 'M3 10a9 9 0 1 1 2 8M3 4v6h6',
	info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.2',
};

export const icon = function(name: keyof typeof icons) {
	return html`<svg class="icon" viewBox="0 0 24 24"><path d=${icons[name]}/></svg>`;
};
