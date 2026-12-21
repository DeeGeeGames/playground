import { html, svg } from 'lit-html';

// Cut the nameplate from the same eight-unit serifs as the registry numbers.
const letters = {
	S: 'M5 0 H43 L48 5 V21 H33 V13 H15 V29 H43 L48 34 V67 L43 72 H5 L0 67 V51 H15 V59 H33 V43 H5 L0 38 V5Z',
	U: 'M0 0 H23 V11 H19 V57 L21 59 H31 L33 57 V11 H29 V0 H52 V11 H48 V65 L41 72 H11 L4 65 V11 H0Z',
	N: 'M0 0 H21 L38 40 V11 H34 V0 H55 V11 H51 V72 H35 L17 31 V61 H21 V72 H0 V61 H4 V11 H0Z',
	D: 'M0 0 H40 L51 11 V61 L40 72 H0 V61 H5 V11 H0Z M20 13 V59 H31 L36 54 V18 L31 13Z',
	O: 'M8 0 H41 L49 8 V64 L41 72 H8 L0 64 V8Z M18 13 L15 16 V56 L18 59 H31 L34 56 V16 L31 13Z',
	W: 'M0 0 H23 V11 H18 L22 48 L29 4 H41 L48 48 L52 11 H47 V0 H70 V11 H66 L57 72 H41 L35 37 L29 72 H13 L4 11 H0Z',
	R: 'M0 0 H43 L50 7 V33 L43 40 L50 58 H54 V72 H37 L26 45 H20 V61 H24 V72 H0 V61 H5 V11 H0Z M20 13 V32 H32 L35 29 V16 L32 13Z',
};
const line = function (word: (keyof typeof letters)[]) {
	let x = 0;
	return word.map(function (c) {
		const pos = x;
		x += { S: 48, U: 52, N: 55, D: 51, O: 49, W: 70, R: 54 }[c] + 4;
		return svg`<path transform="translate(${pos} 0)" d=${letters[c]}/>`;
	});
};
export const brand = function () {
	return html`<svg class="brand" aria-label="Sundown Run" viewBox="-7 -50 425 217">
	<defs><linearGradient id="bone" x2="0%" y2="100%"><stop stop-color="#fff7ce"/><stop offset="1" stop-color="#ffb055"/></linearGradient>
	<g id="plate" fill-rule="evenodd">${line(['S', 'U', 'N', 'D', 'O', 'W', 'N'])}<g transform="translate(112 83) scale(1.09 1)">${line(['R', 'U', 'N'])}</g></g>
	<g id="wing" fill="#ffb550"><path d="M0 108L101 103V111L0 110ZM12 120L101 116V124L12 122ZM30 132L101 129V136L30 134Z"/></g></defs>
	<g fill="#ff9951"><path d="M0-10H145L152-14H257L264-10H405L267-7H139ZM168-19A38 38 0 0 1 240-19Z"/>
	<path d="M204-49L209-34L221-32L211-24L214-9L204-18L194-9L197-24L187-32L199-34Z" fill="#ffe6ad" stroke="#391c20" stroke-width="3"/></g>
	<use href="#plate" fill="#803022" y="6" stroke="#371421" stroke-width="2"/><use href="#plate" fill="url(#bone)"/>
	<use href="#wing"/><use href="#wing" transform="translate(405 0) scale(-1 1)"/>
	</svg>`;
};
