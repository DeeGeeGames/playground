import { html } from 'lit-html';

export const wordmark = html`
<svg class="wordmark" viewBox="0 0 514 216" role="img" aria-label="Meridian Fall">
	<defs>
		<linearGradient id="steel" x1="0" x2="0" y1="0" y2="1">
			<stop stop-color="white"/><stop offset=".47" stop-color="#f8fbff"/>
			<stop offset=".53" stop-color="#d5e5f0"/><stop offset="1" stop-color="#9cb4c7"/>
		</linearGradient>
		<linearGradient id="brass" x1="0" x2="0" y1="0" y2="1">
			<stop stop-color="#fff4c9"/><stop offset="1" stop-color="#f3ae49"/>
		</linearGradient>
	</defs>
	<g transform="translate(257 49)" fill="url(#brass)">
		<g stroke="#f4be67" fill="none">
			<circle r="30" stroke-dasharray="43 4" stroke-width="1.7"/>
			<circle r="35" stroke-dasharray=".9 4.6" opacity=".8" stroke-width="3"/>
			<path d="M-145 0H-42M145 0H42M-25-25 25 25M-25 25 25-25" opacity=".7"/>
		</g>
		<path d="M0-48 7-8 38 0 7 7 0 46-7 7-38 0-7-8Z"/>
		<path fill="#182c3b" d="M0-23 3-3 18 0 3 3 0 21-3 3-18 0-3-3Z"/>
		<path d="M-43-4h-41l-27-6h67zm0 8h-31l18 5h15z M43-4h41l27-6H44zm0 8h31L56 9H41z"/>
		<circle r="2.6" cx="-132"/><circle r="2.6" cx="132"/>
	</g>
	<g transform="translate(3 103)" fill="url(#steel)" fill-rule="evenodd">
		<path d="M0 53V0H14L36 27 58 0H72V53H59V17L36 44 13 17V53Z"/>
		<path d="M85 0H144V11H98V21H137V31H98V42H144V53H85Z"/>
		<path d="M157 53V0H211L221 10V24L210 34H205L224 53H206L188 34H170V53ZM170 11V23H204L208 20V14L205 11Z"/>
		<path d="M235 0H249V53H235Z"/>
		<path d="M263 0H313L328 14V39L313 53H263ZM276 11V42H307L315 34V19L307 11Z"/>
		<path d="M341 0H355V53H341Z"/>
		<path d="M365 53 396 0H411L443 53H427L403 12 392 32H408L414 42H386L380 53Z"/>
		<path d="M451 53V0H463L495 33V0H508V53H496L464 20V53Z"/>
	</g>
	<g fill="url(#brass)" transform="translate(0 177)">
		<path d="M155 0H190V5H161V15H185V20H161V34H155ZM207 34 226 0H232L252 34H245L229 6 220 23H234L237 28H217L214 34ZM276 0H282V29H309V34H276ZM332 0H338V29H365V34H332Z"/>
		<path d="M0 17 126 15V19ZM514 17 390 15V19ZM132 17 137 12 142 17 137 22ZM374 17 379 12 384 17 379 22Z"/>
	</g>
</svg>`;

const icons = {
	campaign: 'M2 5l6-2 8 3 6-2v15l-6 2-8-3-6 2zM8 3v15m8-12v15M5 14l5-4 4 2 5-4',
	fight: 'M3 3l5 1 12 13-3 3L4 8zM14 20l6-6m-2 4 4 4M3 22l6-6m1-3-5 5m-2-4 7 7m4-12 4-5 4-1-1 5-5 5',
	fleet: 'M2 14 12 2l10 12-10-4zM2 21l10-8 10 8-10-4z',
	book: 'M2 4h6l4 2 4-2h6v15h-6l-4 2-4-2H2zM12 6v15M5 9h4m6 0h4M5 13h4m6 0h4',
	settings: 'M2 6h5m4 0h11M2 12h12m4 0h4M2 18h5m4 0h11M7 4h4v4H7zM14 10h4v4h-4zM7 16h4v4H7z',
	back: 'M10 5 3 12l7 7M3 12h14l4 4v3',
	start: 'M5 3v18l15-9z',
	info: 'M12 3l10 9-10 9L2 12zM12 11v5m0-9v1',
	exit: 'M13 4H3v16h10m-3-8h12l-5-5m0 10 5-5',
};
export type Icon = keyof typeof icons;
export const icon = function (name: Icon) {
	return html`<svg class="icon" viewBox="0 0 24 24"><path d=${icons[name]} fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
};
