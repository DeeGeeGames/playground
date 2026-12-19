import { html, nothing, render, type TemplateResult } from 'lit-html';
import type { Action } from './controls';
import type { Input } from './types';
import { crew } from './campaign';
import type { CompanyPage } from './company-console';

export type Page = CompanyPage |
	'title' | 'map' | 'brief' | 'bay' | 'settings' | 'guide' | 'battle' | 'pause' | 'choice' | 'report' | 'ending' | 'reset' | 'abort' | 'gunnery';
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
			const nav = node.querySelector('nav');
			const active = nav?.querySelector('button.selected');
			if (nav && active && nav.scrollHeight > nav.clientHeight) {
				const frame = nav.getBoundingClientRect();
				const button = active.getBoundingClientRect();
				if (button.top < frame.top) nav.scrollTop -= frame.top - button.top;
				else if (button.bottom > frame.bottom) nav.scrollTop += button.bottom - frame.bottom;
			}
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
			return html`<h3>Two independent bearings</h3><p>Cruise keeps your speed. Hold slows you on release. Watch the white radar line for leg direction. Align your legs to turn past the twist limit. Change throttle and arm aim in Settings.</p>
			${line('Throttle / reverse', keys('Left stick ↑ ↓', 'W / S', 'Left pad ↑ ↓'))}
			${line('Turn legs', keys('Left stick ← →', 'A / D', 'Left pad ← →'))}
			${line('Aim torso', keys('Right stick', 'Mouse / arrows', 'Drag glass'))}
			${line('Legs to sight', keys('A', 'F', 'Align'))}
			${line('Sight to legs', keys('Press LS', 'R', 'Face'))}
			${line('Full stop', keys('B', 'Space', 'Stop'))}
			${line('Tactical map', keys('View', 'M', 'Pause → map'))}
			${line('Pause', keys('Menu', 'Esc / P', 'Ⅱ'))}`;
		case 1:
			return html`<h3>Fire control</h3><p>Split fires each arm separately. In Linked, either trigger fires both arms. Chain staggers them. Vent early. At maximum heat the rig brakes and shuts down.</p>
			${line('Left / right arm', keys('RT / LT', 'LMB / RMB  ·  J / K', 'I / II'))}
			${line('Cycle mode', keys('D-pad →', 'G', 'Mode'))}
			${line('Mark / clear contact', keys('Press RS', 'E', 'Mark'))}
			${line('Shoulder rack', keys('RB', 'Q / middle', 'Lock'))}
			${line('Scope', keys('Hold LB', 'Hold Shift', 'Hold zoom'))}
			${line('Vent heat', keys('X', 'V', 'Vent'))}`;
		case 2:
			return html`<h3>Know your guns</h3>
			<p>Hold the rotary to spin up. Track a laser burn for half a second. The railgun lands instantly. Close in for shotgun spread. Plasma detonates in a 24 m blast.</p>
			<p>${device === 'mouse' ? 'Lead moving targets with the mint circles. The tick points to the firing arm. Mark a contact to keep the lead visible.' : 'Aim at a moving target to lead it automatically.'} A sheltered arm can hit cover. If both arms run dry, the left switches to a weak salvage laser.</p>
			<p>For missiles, stay between 40 and 485 m. Hold the target in sight until the gold ring closes. Each rack releases three seekers. Swap to rockets for a close six-round spread. Aim the square brackets with your torso.</p>`;
		case 3:
			return html`<h3>Read the fight</h3><p>Gold marks your objective. Stop inside the ring for scans, holds and extraction. A red chevron marks a hostile contact. Bright white means it’s charging a shot. Break sight behind cover.</p>
			<p>Hit the rear for 35% extra damage. Shoot legs to slow a rig, arms to cut its fire rate. Your own broken arms cycle at half speed. Hit a broken section for 50% extra damage. Sever an arm on the flood engine to cut its missile feed.</p>`;
		default:
			if (company) return html`${person(2, 'Hire me at the crew office and I’ll fly your wing. Mark a contact and call Engage. I’ll stay on it while you cover me. Guard holds my ground. Follow brings me back.')}
				${line('Cycle order', keys('Y', 'C', 'Wing'))}
				<p>Choose pay or salvage rights under Terms. Collect wrecks at the Exchange. Every drop costs four days. Damage lasts until repaired. Maintenance offers a free patch if you’re short on credits. Watch payroll every 30 days.</p>`;
			return html`${person(2, 'I fly your wing after the second job. Call a hunt and I’ll pick up your target. Call a guard and I’ll plant my feet. One more brings me back to you.')}
			${line('Cycle order', keys('Y', 'C', 'Wing'))}
			<p>Bring Ren home for one bonus scrap. Finish with over 60% core for another. Spend it in the rig bay. Repair and reload are free.</p>`;
	}
};
