import { html, nothing, render, type TemplateResult } from 'lit-html';
import type { Action } from './controls';
import type { Input } from './types';
import { crew } from './campaign';
import type { CompanyPage } from './company-console';

export type Page = CompanyPage |
	'title' | 'map' | 'brief' | 'bay' | 'settings' | 'guide' | 'battle' | 'pause' | 'choice' | 'report' | 'ending' | 'reset' | 'abort';
export interface Row {
	name: string;
	run: (direction: number) => void;
	value?: string;
	dial?: boolean;
}
export interface Display {
	tag: string;
	title: string;
	rows: Row[];
	detail?: TemplateResult;
	ribbon?: TemplateResult;
	footer?: string;
	back?: () => void;
}
export const line = function (left: string, right: string | number) {
	return html`<div class="row">${left}<i>${right}</i></div>`;
};
export const person = function (id: number, text: string) {
	return html`<div class="speaker"><div class="portrait" style=${'background-position:' + 100 * (id % 2) + '% ' + 100 * Math.floor(id / 2) + '%'}></div>
	<div><div class="tag">Open channel</div><strong>${crew[id]}</strong></div></div><p>${text}</p>`;
};
const logo = html`<h1><svg viewBox="0 0 505 91" role="img" aria-label="Saltbound">
	<g transform="translate(14 1) skewX(-10)" fill="#fff0cc" fill-rule="evenodd">
		<path d="M8 0H51V16H18V27H43L51 35V66L43 74H0V58H33V45H8L0 37V8Z"/>
		<path d="M56 74V10L66 0H99L108 10V74H90V50H74V74ZM74 16V35H90V16Z"/>
		<path d="M113 0H131V58H157V74H113ZM139 0H189V16H173V74H155V16H139Z"/>
		<path d="M195 0H238L246 8V31L240 37L246 43V66L238 74H195ZM213 15V30H228V15ZM213 44V59H228V44Z"/>
		<path d="M261 0H293L303 10V64L293 74H261L251 64V10ZM269 16V58H285V16Z"/>
		<path d="M308 0H326V58H342V0H360V65L351 74H317L308 65Z"/>
		<path d="M365 0H383L400 37V0H417V74H399L382 37V74H365Z"/>
		<path d="M422 0H460L475 15V59L460 74H422ZM440 16V58H451L457 52V22L451 16Z"/>
		<path fill="#ff9d43" d="M0 81H377V88H0ZM383 81H398V88H383ZM404 81H419V88H404ZM425 81H475V88H425Z"/>
	</g></svg></h1>`;

export const createConsole = function (node: HTMLElement, sound: (cue: 'navigate' | 'confirm' | 'back') => void) {
	let cursor = 0,
		current: Display = { tag: '', title: '', rows: [] },
		redraw = () => {};
	const move = function (to: number) {
		if (cursor === to) return;
		cursor = to;
		sound('navigate');
		redraw();
	};
	const run = function (i: number, direction = 1) {
		const row = current.rows[i];
		if (!row) return;
		sound(row.name === 'Back' ? 'back' : 'confirm');
		cursor = i;
		row.run(direction);
	};
	const draw = function (page: Page, device: Input['device'], show: () => Display, notice: string, focus?: number) {
		if (focus !== undefined) cursor = focus;
		const paint = function () {
			current = show();
			const { title, tag, rows, detail, ribbon, footer } = current;
			const pad = device === 'pad';
			const hint = rows[cursor]?.dial;
			render(
				html`<div class="body">
				<aside>
					<header>${tag}</header>
					${page === 'title' ? logo : html`<h2>${title}</h2>`}
					${ribbon ?? nothing}
					<nav>${rows.map(
						(row, i) => html`<button class=${cursor === i ? 'selected' : ''}
						@pointermove=${(e: PointerEvent) => {
							if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) move(i);
						}}
						@click=${(e: MouseEvent) => {
							const value = e.currentTarget instanceof HTMLElement ? e.currentTarget.querySelector('span')?.getBoundingClientRect() : null;
							run(i, row.dial && value && e.clientX < value.left + value.width * 0.45 ? -1 : 1);
						}}>
						${row.name}${row.value ? html`<span>${row.dial ? '‹  ' : ''}${row.value}${row.dial ? '  ›' : ''}</span>` : nothing}
					</button>`
					)}</nav>
				</aside>
				${detail ? (page === 'bay' ? detail : html`<article>${detail}</article>`) : nothing}
			</div>
			<footer><b>${notice || footer || (page === 'title' ? 'DeeGee Games   /   S–09' : 'Saltbound   /   ' + page)}</b>
			${
				device === 'touch'
					? nothing
					: html`
				<span><kbd>${hint ? '‹ ›' : pad ? 'D-pad' : '↑ ↓'}</kbd> ${hint ? 'Adjust' : 'Move'}</span>
				${current.back ? html`<span><kbd>${pad ? 'B' : 'Esc'}</kbd> Back</span>` : nothing}
				<span><kbd>${pad ? 'A' : 'Enter'}</kbd> Select</span>`
			}
			</footer>`,
				node
			);
			const detailPanel = node.querySelector('article');
			if (detailPanel && (focus !== undefined || page === 'guide')) detailPanel.scrollTop = 0;
		};
		redraw = paint;
		paint();
	};
	const action = function (a: Action) {
		const n = current.rows.length;
		if (a === 'back' || a === 'pause') {
			if (current.back) {
				sound('back');
				current.back();
			}
		} else if (a === 'select') run(cursor);
		else if ((a === 'left' || a === 'right') && current.rows[cursor]?.dial) run(cursor, a === 'left' ? -1 : 1);
		else if (n) move((cursor + (a === 'up' || a === 'left' ? -1 : 1) + n) % n);
	};
	return { draw, action, index: () => cursor };
};

export const instructions = function (section: number, device: Input['device'], company: boolean) {
	const pad = device === 'pad',
		touch = device === 'touch';
	const keys = function (p: string, k: string, t: string) {
		return touch ? t : pad ? p : k;
	};
	switch (section) {
		case 0:
			return html`<h3>Two independent bearings</h3><p>Set your speed and release. Your legs keep walking while you turn the cockpit. The white radar line shows your course.</p>
			${line('Throttle / reverse', keys('Left stick ↑ ↓', 'W / S', 'Left pad ↑ ↓'))}
			${line('Turn legs', keys('Left stick ← →', 'A / D', 'Left pad ← →'))}
			${line('Aim torso', keys('Right stick', 'Mouse / arrows', 'Drag glass'))}
			${line('Face aim', keys('A', 'F', 'Align'))}
			${line('Full stop', keys('B', 'Space', 'Stop'))}
			${line('Tactical map', keys('View', 'M', 'Pause → map'))}
			${line('Pause', keys('Menu', 'Esc / P', 'Ⅱ'))}`;
		case 1:
			return html`<h3>Fire control</h3><p>Hold aim for a gold missile lock. Each side of the sight warns if its arm is blocked by cover or out of range. A broken arm or empty magazine halves fire rate. Vent before shutdown.</p>
			${line('Left / right arm', keys('RT / LT', 'LMB / RMB  ·  J / K', 'I / II'))}
			${line('Missile rack', keys('RB', 'Q / middle', 'Lock'))}
			${line('Scope', keys('Hold LB', 'Hold Shift', 'Hold zoom'))}
			${line('Vent heat', keys('X', 'V', 'Vent'))}`;
		case 2:
			return html`<h3>Read the fight</h3><p>Gold marks your objective. Stop inside the ring for scans, holds and extraction. A red chevron marks a hostile contact. Bright white means it’s charging a shot. Break sight behind cover.</p>
			<p>Hit the rear for 35% extra damage. Shoot legs to slow a rig, arms to cut its fire rate. Hit a broken section for 50% extra damage. Sever an arm on the flood engine to cut its missile feed.</p>`;
		default:
			if (company) return html`${person(2, 'Hire me at the crew office and I’ll fly your wing. Order me to hunt your target, guard my position or follow you.')}
				${line('Cycle order', keys('Y', 'C', 'Wing'))}
				<p>Each contract lists a bonus goal. Stations and crew add income on every win. Spend credits on the bridge and scrap in the rig bay. Repairs are free.</p>`;
			return html`${person(2, 'I fly your wing after the second job. Call a hunt and I’ll pick up your target. Call a guard and I’ll plant my feet. One more brings me back to you.')}
			${line('Cycle order', keys('Y', 'C', 'Wing'))}
			<p>Bring Ren home for one bonus scrap. Finish with over 60% core for another. Spend it in the rig bay. Repair and reload are free.</p>`;
	}
};
