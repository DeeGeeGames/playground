import { html } from 'lit-html';

const shapes = {
	back: 'M20 12H4m7-7-7 7 7 7',
	next: 'M4 12h16m-7-7 7 7-7 7',
	full: 'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
	small: 'M9 3v6H3M21 9h-6V3M15 21v-6h6M3 15h6v6',
	sound: 'M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8m3-11q7 7 0 14',
	mute: 'M3 9h4l5-5v16l-5-5H3ZM16 9l6 6m0-6-6 6',
	book: 'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
	pause: 'M7 4v16m10-16v16',
	undo: 'M4 9h10a6 6 0 1 1 0 12H9M10 3 4 9l6 6',
	reset: 'M3 4v6h6M3 10a9 9 0 1 1 2 8',
	hint: 'M11 2q1 9 9 11-8 1-9 10-1-9-9-10 8-2 9-11ZM19 2v5M16.5 4.5h5',
	heart: 'M12 21S1.5 14 1.5 8a5.5 5.5 0 0 1 10.5-2 5.5 5.5 0 0 1 10.5 2C22.5 14 12 21 12 21Z',
};
export type Icon = keyof typeof shapes;
export const icon = (key: Icon) => html`<svg class="icon" viewBox="0 0 24 24" fill="none"
	stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
	<path d=${shapes[key]}/></svg>`;
export const flourish = html`<div class="rule"><i></i></div>`;

export const sparks = Array.from({length: 50}, (_, index) => {
	if (index < 10) {
		return html`<b style=${`left:${Math.random()*110}%;animation-duration:${11+Math.random()*9}s;
			animation-delay:-${Math.random()*16}s;--sway:${Math.random()*12+4}vw`}></b>`;
	}
	const size = Math.random() * 3 + 1;
	return html`<i style=${`left:${Math.random()*100}%;top:${12 + Math.random()*100}%;
		width:${size}px;height:${size}px;animation-duration:${6 + Math.random()*10}s;
		animation-delay:-${Math.random()*14}s;--drift:${Math.random()*120-60}px`}></i>`;
});
export const burst = function (element: Element | null, color: string) {
	if (!element) return;
	for (let i = 0; i < 14; i++) {
		const mote = document.createElement('i');
		const a = Math.random() * Math.PI * 2;
		const r = 28 + Math.random() * 82;
		mote.className = 'spark';
		mote.style.color = color;
		element.append(mote);
		const flight = mote.animate([
			{ transform: 'scale(1)', opacity: 1 },
			{ transform: `translate(${r * Math.cos(a)}px, ${r * Math.sin(a)}px) scale(.1)`, opacity: 0 },
		], { duration: 520 + Math.random()*540, easing: 'ease-out' });
		flight.onfinish = () => mote.remove();
	}
};
