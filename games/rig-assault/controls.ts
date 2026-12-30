import { html, render, type TemplateResult } from 'lit-html';
import { unsafeHTML } from 'lit-html/directives/unsafe-html.js';
import {
	actionFor, applyBindings, bindings, defaultBindings, isBindable, keyToken, labelFor, layouts,
	padButtons, rebind, sameBindings, tokenFor, type Column, type Mode,
} from './bindings';
import { controlDiagram } from './control-diagram';
import { icon } from './control-icons';
import type { Device } from './menu';

const face = new Map(Object.entries({ A: '#83e0a8', B: '#ff9189', X: '#89c4ff', Y: '#ffda78' }));
const cap = function(value: string, column: Column, waiting: boolean) {
	const color = column === 'pad' && face.get(value);
	const style = color ? 'abxy' : isBindable(column, value) ? '' : 'stick';
	const mouse = value.startsWith('Mouse');
	const label = mouse ? html`${icon('mouse')}${['Left', 'Mid', 'Right', '4', '5'][Number(value.slice(-1))]}` : labelFor(value);
	return html`<span class=${'cap ' + style} style=${color ? '--button:' + color : ''}>${waiting ? '…' : label}</span>`;
};

type Prompt = { title: string; body: TemplateResult; verb: string; run: () => void };
export const createControls = function(menu: HTMLElement, initialDevice: Device, paused: boolean, back: () => void, tick: () => void) {
	const page = document.createElement('section');
	menu.className = paused ? 'controls overlay' : 'controls';
	menu.replaceChildren(page);
	let draft = bindings;
	let device = initialDevice;
	let mode: Mode = 'pilot';
	let column: Column = 'pad';
	let index = 2;
	let zone: 'tabs' | 'list' | 'footer' = 'list';
	let footer = 0;
	let waiting = false;
	let prompt: Prompt | undefined;
	let confirm = false;
	let notice = '';

	const selected = function() { return layouts[mode][index] ?? layouts[mode][0]; };
	const current = function() { return tokenFor(draft, mode, selected()[0], column); };
	const dirty = function() { return !sameBindings(bindings, draft); };
	const cancelCapture = function() {
		if (!waiting) return;
		waiting = false;
		notice = '';
		draw();
	};
	const answer = function(yes: boolean) {
		const action = prompt;
		prompt = undefined;
		confirm = false;
		if (yes) action?.run();
		if (page.isConnected) draw(true);
	};
	const exit = function() {
		if (prompt) return answer(false);
		if (waiting) return cancelCapture();
		if (!dirty()) return back();
		prompt = {
			title: 'Discard changes?', body: html`Leave Controls without applying your edits?`,
			verb: 'Discard', run: back,
		};
		draw();
	};
	const changeMode = function(next: Mode) {
		if (prompt || waiting || next === mode) return;
		mode = next;
		index = 0;
		zone = 'list';
		notice = '';
		draw(true);
	};
	const select = function(i: number, col: Column) {
		index = i;
		column = tokenFor(draft, mode, selected()[0], col) ? col : col === 'keys' ? 'pad' : 'keys';
		zone = 'list';
		notice = '';
	};
	const assign = function(value: string) {
		if (!waiting || !isBindable(column, value)) return;
		waiting = false;
		notice = '';
		const [id, name] = selected();
		const original = current();
		const next = rebind(draft, mode, id, column, value);
		const other = actionFor(draft, mode, column, value);
		if (other && other !== id) {
			const otherName = layouts[mode].find(([action]) => action === other)?.[1];
			prompt = {
				title: 'Swap bindings?', verb: 'Swap', run: function() { draft = next; },
				body: html`<strong>${labelFor(value)}</strong> is assigned to ${otherName} in ${mode} mode.<br><br>
					${name} will use <strong>${labelFor(value)}</strong>.<br>
					${otherName} will use <strong>${labelFor(original)}</strong>.`,
			};
		} else draft = next;
		draw(true);
	};
	const capture = function(i: number, col: Column) {
		if (prompt) return;
		if (waiting && col === column && i === index) return cancelCapture();
		select(i, col);
		waiting = isBindable(col, current());
		if (!waiting) notice = 'Stick directions are fixed. Select a key or button to change it.';
		draw(true);
	};
	const diagramClick = function(e: MouseEvent) {
		if (prompt || !(e.target instanceof Element)) return;
		const value = e.target.closest('[data-bind]')?.getAttribute('data-bind');
		if (!value) return;
		if (waiting) return assign(value);
		const action = actionFor(draft, mode, column, value);
		const i = layouts[mode].findIndex(([id]) => id === action);
		if (i >= 0) select(i, column);
		else notice = labelFor(value) + ' is available in this mode.';
		draw(true);
	};
	const runFooter = function(i: number) {
		if (prompt || waiting) return;
		notice = '';
		if (i === 0) {
			if (sameBindings(draft, defaultBindings)) notice = 'Both modes already use the default controls.';
			else prompt = {
				title: 'Restore defaults?', verb: 'Restore',
				body: html`Reset Pilot and Command for both devices? Apply changes to save the reset.`,
				run: function() { draft = defaultBindings; },
			};
		} else {
			if (!dirty()) return;
			if (i === 1) {
				draft = bindings;
				notice = 'Changes discarded.';
			} else {
				notice = applyBindings(draft) ? 'Controls saved.' : 'Storage unavailable. Controls applied for this session.';
			}
			zone = 'list';
		}
		footer = 0;
		draw(true);
	};

	const cell = function(i: number, col: Column) {
		const item = layouts[mode][i];
		if (!item) return;
		const value = tokenFor(draft, mode, item[0], col);
		if (!value) return html`<span class="empty">—</span>`;
		const hot = zone === 'list' && index === i && column === col;
		const edited = value !== tokenFor(bindings, mode, item[0], col);
		const hover = function(e: PointerEvent) {
			if (!waiting && !prompt && !hot && e.pointerType === 'mouse' && (e.movementX || e.movementY)) {
				select(i, col);
				draw();
			}
		};
		return html`<button data-row=${i} data-col=${col} @pointermove=${hover} @click=${() => capture(i, col)}
			class=${col + (hot ? ' hot' : '') + (edited ? ' edited' : '') + (hot && waiting ? ' waiting' : '')}>
			${cap(value, col, hot && waiting)}</button>`;
	};
	const message = function(changed: boolean) {
		if (waiting) return html`${icon('pick')}<span>${column === 'pad' ? 'Press a button or choose one on the diagram.'
			: 'Press a key, click the background or use the diagram.'}</span><button @click=${cancelCapture}>Cancel</button>`;
		if (notice) return html`${icon('info')}${notice}`;
		if (changed) return html`${icon('info')}Apply changes to save your bindings.`;
		return html`${icon('pick')}${device === 'pad' ? 'D-pad to move · A to rebind · B to go back · LB / RB to switch modes'
			: 'Select a key or controller button to change it.'}`;
	};
	const dialog = function(question: Prompt) {
		return html`<div id="confirm"><div class="prompt">
			<h2 class="display">${question.title}</h2><p>${question.body}</p>
			<div><button class=${confirm ? 'cta' : 'cta primary'} @click=${() => answer(false)}>Cancel</button>
			<button class=${confirm ? 'cta primary' : 'cta'} @click=${() => answer(true)}>${question.verb}</button></div>
		</div></div>`;
	};
	const draw = function(scroll = false) {
		const changed = dirty();
		const [id, name, , , , detail] = selected();
		const token = current();
		const tab = function(next: Mode) {
			return html`<button class=${next === mode ? 'active' : ''} @click=${() => changeMode(next)}>${icon(next)}${next}</button>`;
		};
		const cta = function(i: number, label: TemplateResult) {
			const focus = zone === 'footer' && footer === i;
			return html`<button class=${'cta' + (i === 2 ? ' primary' : '') + (focus ? ' cursor' : '')}
				?disabled=${waiting || (i > 0 && !changed)} @click=${() => runFooter(i)}>${label}</button>`;
		};
		page.classList.toggle('listening', waiting);
		render(html`
			<div class="top"><div class="eyebrow"><i class="insignia"></i>7th Armored Division</div>
				<button class="return" @click=${exit}>${icon('left')} Settings</button></div>
			<h2 class="heading display">Controls</h2>
			<div class="workspace">
				<div class="bindings">
					<div class=${zone === 'tabs' ? 'tabs cursor' : 'tabs'}>${tab('pilot')}${tab('command')}</div>
					<div class="titles"><span>Action</span><span>${icon('keys')} Keys &amp; mouse</span><span>${icon('pad')} Controller</span></div>
					<div class="scroller"><div id="rows">
						${layouts[mode].map(([action, title, , , symbol], i) => html`
							<div class=${'binding' + (zone === 'list' && id === action ? ' selected' : '')}>
								<span class="name" @click=${() => { if (!waiting) { select(i, column); draw(); } }}>${icon(symbol)}${title}</span>
								${cell(i, 'keys')}${cell(i, 'pad')}
							</div>`)}
					</div></div>
				</div>
				<aside class="inspector">
					<div class="diagram" @click=${diagramClick}>${unsafeHTML(controlDiagram(column, token))}</div>
					<div class="readout"><h2 class="display">${name}</h2>
						<p>${waiting ? 'Current binding · ' + labelFor(token) + (column === 'pad' ? '. Menu or Esc cancels.' : '. Esc cancels.') : detail}</p></div>
				</aside>
			</div>
			<div id="status" class=${waiting || notice ? 'pending' : ''}>${message(changed)}</div>
			<div class="actions">
				${cta(0, html`${icon('undo')}<span><span class="restore">Restore </span>defaults</span>`)}
				${cta(1, html`Discard`)}${cta(2, html`${icon('check')}Apply changes`)}
			</div>
			${prompt ? dialog(prompt) : ''}
		`, page);
		if (scroll && !waiting && !prompt) page.querySelector('.hot, .cursor')?.scrollIntoView({ block: 'nearest' });
	};

	const navigate = function(key: string) {
		tick();
		if (key === 'back' || key === 'menu') return exit();
		if (waiting) return;
		if (key === 'accept') {
			if (prompt) return answer(confirm);
			if (zone === 'footer') return runFooter(footer);
			if (zone === 'list') return capture(index, column);
			zone = 'list';
		} else if (key === 'left' || key === 'right') {
			if (prompt) confirm = !confirm;
			else if (zone === 'tabs') {
				changeMode(mode === 'pilot' ? 'command' : 'pilot');
				zone = 'tabs';
			} else if (zone === 'footer') footer = dirty() ? (footer + (key === 'left' ? 2 : 1)) % 3 : 0;
			else select(index, key === 'left' ? 'keys' : 'pad');
		} else if (!prompt && (key === 'up' || key === 'down')) {
			const n = layouts[mode].length;
			const at = zone === 'tabs' ? 0 : zone === 'footer' ? n + 1 : index + 1;
			const next = (at + (key === 'down' ? 1 : n + 1)) % (n + 2);
			if (next === 0) zone = 'tabs';
			else if (next === n + 1) {
				zone = 'footer';
				footer = dirty() ? 2 : 0;
			} else select(next - 1, column);
		}
		draw(true);
	};
	page.addEventListener('contextmenu', e => e.preventDefault());
	page.addEventListener('mousedown', function(e) {
		if (!waiting || column !== 'keys' || !(e.target instanceof Element)) return;
		if (e.button === 0 && e.target.closest('button, .diagram, .name')) return;
		e.preventDefault();
		assign('Mouse' + e.button);
	});
	page.addEventListener('click', tick);
	draw();
	return {
		navigate, cancelCapture,
		device(next: Device) { device = next; },
		captureKey(code: string) {
			if (!waiting || code === 'Escape') return false;
			const value = keyToken(code);
			if (column === 'keys' && value) assign(value);
			return true;
		},
		captureButton(i: number) {
			if (waiting) {
				if (column === 'pad') assign(padButtons[i] ?? '');
				else if (i === 1) cancelCapture();
				return true;
			}
			if (!prompt && (i === 4 || i === 5)) {
				changeMode(mode === 'pilot' ? 'command' : 'pilot');
				return true;
			}
			return false;
		},
	};
};
