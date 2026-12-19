import { html, svg } from 'lit-html';
import { ref } from 'lit-html/directives/ref.js';
import { factions, flags, routes, worlds, type Flag } from './career-data';
import { owner, trip, type Career } from './career-sim';
import { sigil, type Actions } from './career-ui';
import { gestures } from './gestures';
import { icon } from './icons';
import { planetArt } from './planets';
import { starfield, systems } from './starfield';

const clamp = function (v: number, low: number, high: number) { return Math.min(high, Math.max(low, v)); };

const camera = function (chart: HTMLElement) {
	// Keep pan in fractions of the viewport so resizing preserves the same center.
	let left = 0, top = 0, scale = 1;
	const shift = function (dx: number, dy: number, factor: number, x: number, y: number) {
		const next = clamp(scale * factor, 1, 3.5);
		if (!chart.clientWidth || !chart.clientHeight) return;
		const axis = function (start: number, delta: number, at: number, size: number) {
			const pivot = at / size;
			return clamp(pivot + (start + delta / size - pivot) * next / scale, 1 - next, 0);
		};
		left = axis(left, dx, x, chart.clientWidth);
		top = axis(top, dy, y, chart.clientHeight);
		scale = next;
		chart.style.setProperty('--x', left * 100 + '%');
		chart.style.setProperty('--y', top * 100 + '%');
		chart.style.setProperty('--scale', String(scale));
		chart.classList.toggle('zoomed', scale > 1);
		chart.classList.toggle('close', scale >= 1.65);
		const output = chart.parentElement?.querySelector('output');
		if (output) output.textContent = Math.round(scale * 100) + '%';
	};
	const pan = function (dx: number, dy: number) { shift(dx, dy, 1, 0, 0); };
	const reveal = function (node: Element) {
		const area = chart.getBoundingClientRect();
		const box = node.getBoundingClientRect();
		const x = box.x + box.width / 2 - area.x;
		const y = box.y + box.height / 2 - area.y;
		pan(clamp(x, 82, area.width - 82) - x, clamp(y, 68, area.height - 110) - y);
	};
	const zoom = function (dir: number) {
		const focused = chart.querySelector('.am-planet:focus') ?? chart.querySelector('.am-planet.marked');
		const box = focused?.getBoundingClientRect();
		const area = chart.getBoundingClientRect();
		const x = box ? box.x + box.width / 2 - area.x : -1;
		const y = box ? box.y + box.height / 2 - area.y : -1;
		if (x < 0 || y < 0 || x > area.width || y > area.height) shift(0, 0, 1.35 ** dir, area.width / 2, area.height / 2);
		else {
			shift(0, 0, 1.35 ** dir, x, y);
			if (focused) reveal(focused);
		}
	};
	const reset = function () { shift(0, 0, 0, 0, 0); };
	return { pan, zoom, reset, reveal, shift };
};
const cameras = new WeakMap<Element, ReturnType<typeof camera>>();
export const chartControls = function (root: HTMLElement) {
	const chart = root.querySelector('.am-chart');
	return chart && !chart.closest('[inert]') ? cameras.get(chart) : undefined;
};

const place = function ({x, y}: {x: number; y: number}) {
	return `left:${x / 6}%;top:${y / 4.32}%`;
};

// Each system has a clear patch for a banner. Favor the one with the most
// allied neighbors, using this order to break ties as the frontier moves.
const anchors = [
	[2, 485, 55], [4, 341, 256], [3, 138, 222],
	[6, 115, 390], [5, 465, 205], [7, 318, 402],
	[1, 333, 138], [0, 220, 32], [8, 466, 325],
] as const;

const banner = function (c: Career, flag: Flag) {
	const links = function (id: number) {
		return routes[id]?.filter(other => owner(c, other) === flag).length ?? 0;
	};
	const held = anchors.filter(([id]) => owner(c, id) === flag);
	const home = held.sort(([a], [b]) => links(b) - links(a))[0];
	if (!home) return;
	const [, x, y] = home;
	const faction = factions[flag];
	return html`<div class="am-banner" style=${`${place({x, y})};color:${faction.color}`}>
		${sigil(flag)}<span>${faction.short}</span><span>${faction.name}</span>
	</div>`;
};

const lanes = function (here: number, selected: number) {
	const a = systems[here], b = systems[selected];
	if (!a || !b) return;
	return svg`<svg class="am-lanes" viewBox="0 0 600 432" preserveAspectRatio="none">
		${[100, 200, 300, 400, 500].map(r => svg`<ellipse cx=${a.x} cy=${a.y} rx=${r} ry=${r * .88} />`)}
		${routes.map((targets, i) => targets.filter(k => k > i).map(k => {
			const p = systems[i], q = systems[k];
			if (p && q) return svg`<line x1=${p.x} y1=${p.y} x2=${q.x} y2=${q.y} />`;
			return undefined;
		}))}
		${here === selected ? '' : svg`<line class="am-course" x1=${a.x} y1=${a.y} x2=${b.x} y2=${b.y} />`}
	</svg>`;
};

export const chart = function (c: Career, ui: Actions, selected: number) {
	let view: ReturnType<typeof camera> | undefined;
	const bind = function (node?: Element) {
		if (!(node instanceof HTMLElement)) return;
		view = cameras.get(node) ?? camera(node);
		cameras.set(node, view);
	};
	const focus = function (e: FocusEvent) {
		if (e.currentTarget instanceof Element && e.currentTarget.closest('[data-device=pad], [data-device=keys]')) view?.reveal(e.currentTarget);
	};
	const select = function (index: number) {
		return function (event: MouseEvent) {
			// A stick pan can move the focused system out of the viewport.
			if (!event.detail && event.currentTarget instanceof Element) view?.reveal(event.currentTarget);
			ui.select(index)(event);
		};
	};
	const g = gestures((...args) => view?.shift(...args));
	const layer = function (e: Event) {
		if (e.currentTarget instanceof Element) e.currentTarget.closest('.am-atlas')?.classList.toggle('show-costs');
	};
	return html`<section class="am-atlas">
		<div class="am-mapbar">
			<h3>Meridian front</h3>
			<button class="am-costs" @click=${layer}>Jump costs</button>
		</div>
		<div class="am-chart" ${ref(bind)}
			@pointerdown=${g.down} @pointermove=${g.move} @pointerup=${g.up} @pointercancel=${g.cancel}
			@lostpointercapture=${g.cancel} @wheel=${g.wheel} @click=${g.click}>
			<div class="am-space">
				<canvas ${ref(el => { if (el instanceof HTMLCanvasElement) starfield(el, c.owners); })}></canvas>
				${lanes(c.location, selected)}
				${flags.map(flag => banner(c, flag))}
				${systems.map((p, i) => {
					const flag = owner(c, i);
					const {days, cost} = trip(c, i);
					return html`<button class=${`am-planet ${i === selected ? 'marked' : ''} ${i === c.location ? 'here' : ''}`}
						style=${`${place(p)};--flag:${factions[flag].color}`} @click=${select(i)} @focus=${focus}>
						<img draggable="false" src=${planetArt(i)}>
						<span>${sigil(flag)}${worlds[i]?.name}${c.forts[i] ? '+' : ''}${c.sites.includes(i) ? ' ★' : ''}</span>
						<em>${worlds[i]?.biome} · ${c.forts[i] ? 'Garrison' : 'Exposed'}</em>
						<small>${i === c.location ? 'In orbit' : `${days}d · ${cost} CR`}</small>
					</button>`;
				})}
			</div>
		</div>
		<footer class="am-mapbar">
			<div class="am-flags">${flags.map(flag => html`<span>${sigil(flag)}<span>${factions[flag].short}</span> <strong>${c.owners.filter(v => v === flag).length}</strong></span>`)}</div>
			<div class="am-chart-tools">
				<button title="Zoom out" @click=${() => view?.zoom(-1)}>−</button>
				<button title="Fit sector" @click=${() => view?.reset()}>${icon('full')}<output>100%</output></button>
				<button title="Zoom in" @click=${() => view?.zoom(1)}>+</button>
			</div>
		</footer>
	</section>`;
};
