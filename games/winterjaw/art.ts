const svg = function(path: string) {
	return '<svg viewBox="0 0 32 32" aria-hidden="true" fill="currentColor">' + path + '</svg>';
};
export const symbols = {
	lock: svg('<path d="M8 14V9a8 8 0 0 1 16 0v5h3v15H5V14Zm4 0h8V9a4 4 0 0 0-8 0Zm2 5v6h4v-6Z" fill-rule="evenodd"/>'),
	wolf: svg('<path d="M2 2 11 7 16 6 21 7 30 2 27 14 30 20 24 18 16 31 8 18 2 20 5 14ZM6 7 8 13 11 10ZM26 7 21 10 24 13ZM8 14 12 18 14 17ZM24 14 18 17 20 18ZM13 23 16 27 19 23Z" fill-rule="evenodd"/>'),
	life: svg('<path d="M16 28 4 16C-3 8 9 0 16 9 23 0 35 8 28 16Z"/>'),
	food: svg('<path d="M8 23Q7 6 28 3 30 24 10 25L4 30 3 28 18 13Z"/>'),
	water: svg('<path d="M16 2C11 10 6 15 6 20a10 10 0 0 0 20 0C26 15 21 10 16 2ZM10 18Q11 24 18 26 8 27 10 18Z" fill-rule="evenodd"/>'),
	breath: svg('<path d="M20 1 5 18H14L11 31 27 12H17Z"/>'),
	den: svg('<path d="M1 27 16 4 31 27H21Q16 8 11 27Z"/>'),
	gem: svg('<path d="M16 1 28 16 16 31 4 16ZM16 6 8 16 16 26 24 16ZM16 10 20 16 16 22 12 16Z" fill-rule="evenodd"/>'),
	paw: svg('<ellipse cx="12" cy="7" rx="3" ry="5"/><ellipse cx="21" cy="7" rx="3" ry="5"/><ellipse cx="5" cy="14" rx="3" ry="4"/><ellipse cx="27" cy="14" rx="3" ry="4"/><path d="M7 23Q16 4 25 23C28 33 19 26 16 27 13 26 4 33 7 23Z"/>'),
};
export const emblem = `<svg class="emblem" viewBox="0 0 300 80" aria-hidden="true" fill="none" stroke="currentColor">
<path d="m4 53 81-1 28-12 10 5 27-39 27 39 10-5 28 12 81 1M98 51l20 2 32 21 32-21 20-2M121 48l29-33 29 33M135 29l-9-18 17 9M165 29l9-18-17 9" stroke-width="1.6"/>
<path d="m150 30-8 10-11-4 14 14 5 17 5-17 14-14-11 4Zm-9 10 5 2 1 6Zm18 0-5 2-1 6Z" fill-rule="evenodd" fill="currentColor" stroke="none"/>
<path d="m87 48 4 4-4 4-4-4Zm126 0 4 4-4 4-4-4Z" fill="currentColor"/></svg>`;
export const keycap = function(label: string) {
	return '<kbd class="' + (['A', 'B', 'X', 'Y'].includes(label) ? 'pad ' + label : '') + '">' + label + '</kbd>';
};
