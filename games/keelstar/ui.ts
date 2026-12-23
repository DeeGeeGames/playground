import { html, nothing, type TemplateResult } from 'lit-html';
import { colors } from './art';
import { faction, type Owner } from './campaign';
import type { Session } from './state';

const glyphs = {
	money: 'M8 2H16L22 8V16L16 22H8L2 16V8ZM10 6L6 10V14L10 18H15L18 15H11L9 13V11L11 9H18L15 6Z',
	order: 'M2 5L12 1L22 5V10L12 6L2 10ZM2 13L12 9L22 13V18L12 14L2 18Z',
	world: 'M6 6L10 3H16L20 7V12L16 16H10L6 13ZM2 10H4V16L10 21H17V23H9L2 17ZM1 19L22 6V10L1 23Z',
	menu: 'M2 4H22V7H2ZM2 11H22V14H2ZM2 18H22V21H2Z',
	go: 'M2 3L21 12L2 21L6 13L15 12L6 11Z',
	build: 'M2 8L8 2H13V6H9L6 9V12L12 18H16L21 23H13L2 12ZM9 12L16 5V1H23V8H19L12 15Z',
	next: 'M2 4H7L14 12L7 20H2L9 12ZM11 4H16L23 12L16 20H11L18 12Z',
	ship: 'M12 1L16 9L22 14V20L14 17L12 22L10 17L2 20V14L8 9Z',
	mech: 'M8 2H16V6H8ZM3 5H7V8H17V5H21L23 11H20V16H17V12H16V16H8V12H7V16H4V11H1ZM6 17H11V22H4ZM13 17H18L20 22H13Z',
	plus: 'M10 3H14V10H21V14H14V21H10V14H3V10H10Z',
	minus: 'M3 10H21V14H3Z',
	center: 'M2 2H9V5H5V9H2ZM15 2H22V9H19V5H15ZM2 15H5V19H9V22H2ZM19 15H22V22H15V19H19ZM9 9H15V15H9Z',
	log: 'M3 2H21V22H3ZM6 6V8H18V6ZM6 11V13H18V11ZM6 16V18H14V16Z',
	guard: 'M12 1L22 5V13L18 19L12 23L6 19L2 13V5ZM12 5V19L18 13V8Z',
	flag: 'M3 2H6V4H11V2H22V14H14V16H6V22H3Z',
	back: 'M11 2V9H22V15H11V22L1 12Z',
	close: 'M3 6L6 3L12 9L18 3L21 6L15 12L21 18L18 21L12 15L6 21L3 18L9 12Z',
};
type Icon = keyof typeof glyphs;
export const icon = function (i: Icon) {
	return html`<svg class="icon" viewBox="0 0 24 24">
		<path fill-rule="evenodd" fill="currentColor" d=${glyphs[i]} />
	</svg>`;
};
export const brand = html`<div class="brand">
	<svg viewBox="0 0 56 48">
		<path
			fill="#ffb039"
			d="M0 10H17L20 16H7ZM7 19H21L24 25H14ZM15 28H24L26 37ZM56 10H39L36 16H49ZM49 19H35L32 25H42ZM41 28H32L30 37Z"
		/>
		<path fill="#ffeb89" d="M28 0L33 15L42 18L33 21L28 46L23 21L14 18L23 15Z" />
		<path fill="#ff9135" d="M28 0V46L33 21L42 18L33 15Z" /></svg
	><strong>Keelstar</strong>
</div>`;
export const banner = function (owner: Owner) {
	return html`<span class="banner" style="color:${colors[owner]}">${icon('flag')}${faction[owner]}</span>`;
};
export const hero = html`<div class="hero"><canvas width="200" height="88" class="vista"></canvas></div>`;

type Label = string | TemplateResult;
export const buttonsFor = function (s: Session) {
	return function (id: string, label: Label, glyph?: Icon, style = '', disabled = false) {
		return html`<button
			type="button"
			data-id=${id}
			class=${style + (s.usingPad && s.focus === id ? ' focused' : '')}
			?disabled=${disabled}
		>
			${glyph ? icon(glyph) : nothing}${label}
		</button>`;
	};
};
