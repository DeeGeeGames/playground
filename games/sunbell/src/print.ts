const icons = {
	route: '<path d="M4 21 4 7l6-3 7 3 5-3v14l-5 3-7-3zM10 4v14m7-11v14"/>',
	arcade: '<path d="M8 6h8q4 0 5 7l1 4c.5 4-3 4-6-1H8c-3 5-6.5 5-6 1l1-4q1-7 5-7Z"/><path d="M8 9v5m-2.5-2.5h5M16 12h.2m2-2.5h.2"/>',
	mail: '<rect x="2" y="5" width="20" height="15" rx="2"/><path d="m3 6 9 8 9-8M3 19l6-6m12 6-6-6"/>',
	settings: '<path d="M3 6h9m5 0h4M3 12h3m5 0h10M3 18h10m5 0h3"/><circle cx="14.5" cy="6" r="2.5"/><circle cx="8.5" cy="12" r="2.5"/><circle cx="15.5" cy="18" r="2.5"/>',
	help: '<circle cx="12" cy="12" r="10"/><path d="M9 9a3 3 0 1 1 4.5 2.6Q12 12.5 12 14m0 3v.2"/>',
	back: '<path d="M10 5 3 12l7 7M3 12h18"/>',
	next: '<path d="m9 5 7 7-7 7"/>',
	prev: '<path d="m15 5-7 7 7 7"/>',
	play: '<path fill="currentColor" d="m6 4 14 8-14 8Z"/>',
	pause: '<path stroke-width="5" d="M8 5v14m8-14v14"/>',
	lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
	retry: '<path d="M4 10a8 8 0 1 1 1 7m-1-7V4m0 6h6"/>',
	star: '<path fill="currentColor" d="m12 2 3.1 6.4 7 .9-5.1 5 1.3 7-6.3-3.4-6.3 3.4 1.3-7-5.1-5 7-.9Z"/>',
	shot: '<circle cx="12" cy="12" r="9"/><path d="M7 12q0-5 5-5"/>',
	bell: '<path d="M3 17c6-7 0-13 9-13s3 6 9 13ZM10 20q2 3 4 0M12 4V2"/>',
	basket: '<path d="M3 10h18l-3 10H6ZM6 10l4-7m8 7-4-7m-4 11v2m4-2v2"/>',
	quit: '<path d="M12 2v9m-6-6a9 9 0 1 0 12 0"/>',
	full: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
	calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 11h18m-13 5h2m4 0h2"/>',
	infinity: '<path d="M12 12C3-1-2 21 7 17c4-1 7-12 12-10s3 15-4 9Z"/>',
};
export type Icon = keyof typeof icons;
export const icon = function(name: Icon) {
	return `<svg class="icon ${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
};
export const rating = function(count: number) {
	return '<span class="stars">' + [1,2,3].map(n => `<i class="${count >= n ? 'lit' : ''}">${icon('star')}</i>`).join('') + '</span>';
};
export const logo = `<div class="logo">
	<div class="wings"><i></i><img src="./mark.svg" alt=""><i></i></div>
	<h1 data-name="Sunbell">Sunbell</h1>
	<div class="ribbon"><b></b><strong>EXPRESS</strong><b></b></div>
</div>`;
export const pretty = function(n: number) { return n.toLocaleString('en-US'); };
export const two = function(n: number) { return String(n).padStart(2, '0'); };
export const plate = function(title: string, subtitle: string, body: string, kind = '') {
	return `<section class="paper ${kind}"><small>${subtitle}</small><h2>${title}</h2>${body}</section>`;
};
