import { html, nothing, render } from 'lit-html';
import { names } from './combat';
import type { Game, Icon } from './game';
import type { Device } from './input';

const paths: Record<Icon, string> = {
	sword: 'M16 1h5v5L10 17l2 2-2 2-4-4-3 3-2-2 3-3-3-3 2-2 2 2z M18 4h-1L7 14l1 1L18 5z',
	book: 'M1 4h2v13h6v2H1zm3-2h5v1h2v14H9v-2H4zm9 1h2V2h5v13h-5v2h-2zm8 1h2v15h-8v-2h6zM10 18h4v3h-4z',
	gear: 'M9 1h6v3h2l2-2 3 4-2 2v2h3v5h-3v2l2 2-4 3-2-2h-2v3H9v-3H7l-2 2-3-4 2-2v-2H1V9h3V7L2 5l4-3 2 2h1zm1 7v1H8v6h2v1h4v-1h2V9h-2V8z',
	play: 'M5 2v20l16-10z',
	back: 'M10 2v6h9v2h3v10h-4v-7h-8v6L1 10z',
	sound: 'M1 8h5l6-6v20l-6-6H1zm14-1h2v2h1v6h-1v2h-2zM18 3h2v2h2v3h1v8h-1v3h-2v2h-2v-3h2V6h-2z',
	mute: 'M1 8h5l6-6v20l-6-6H1zm14-1h2l2 3 2-3h2v3l-2 2 2 2v3h-2l-2-3-2 3h-2v-3l2-2-2-2z',
	full: 'M2 2h8v3H5v5H2zm12 0h8v8h-3V5h-5zM2 14h3v5h5v3H2zm17 0h3v8h-8v-3h5z',
	music: 'M8 5l13-3v15h-2v2h-5v-5h4V7l-8 2v10H8v2H3v-5h5z',
	shield: 'M2 4l10-3 10 3v9l-4 6-6 4-6-4-4-6zM5 6v6l3 5 4 3V4z',
	heart: 'M2 5h2V3h6v2h4V3h6v2h2v8h-2v2h-2v2h-2v2h-2v2h-4v-2H8v-2H6v-2H4v-2H2z',
	coat: 'M7 2h2v2h6V2h2l6 6-4 4-2-2v12H7V10l-2 2-4-4z',
	crown: 'M1 5l6 4 5-7 5 7 6-4-3 12H4zm3 14h16v3H4z',
	pause: 'M5 3h5v18H5zm9 0h5v18h-5z',
	moon: 'M15 1H8v2H5v2H3v3H1v8h2v3h2v2h3v2h8v-2h3v-2h2v-3h2v-4h-2v2h-3v1h-5v-2h-2v-2H9V6h2V3h4z',
	left: 'M16 2h4L10 12l10 10h-6L4 12z',
	right: 'M8 2H4l10 10L4 22h6l10-10z',
};
const icon = function(name: Icon) {
	return html`<svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d=${paths[name]}/></svg>`;
};
const binding = function(device: Device) {
	if (device === 'pad') return { move: 'Stick', attack: 'X', guard: 'LB', pause: 'Menu', accept: 'A', nav: 'D-pad' };
	if (device === 'touch') return { move: 'Arrows', attack: 'Sword', guard: 'Shield', pause: 'Ⅱ', accept: 'Tap', nav: 'Tap' };
	return { move: 'A D', attack: 'J', guard: 'K', pause: 'Esc', accept: 'Enter', nav: '↑ ↓' };
};

const menu = function(g: Game) {
	return html`<nav>${g.choices.map(({ title, info, icon: image, color }, i) => {
		const focus = g.selection === i;
		const volume = info && g.page === 'settings';
		return html`<button class="row ${focus ? 'selected' : ''} ${info && !volume ? 'equip' : ''}"
			@pointermove=${(e: PointerEvent) => { if (e.pointerType === 'mouse') g.focus(i); }}
			@click=${(e: MouseEvent) => {
				const box = e.currentTarget instanceof HTMLElement ? e.currentTarget.getBoundingClientRect() : undefined;
				g.pick(i, volume && box && e.clientX - box.left < box.width * .74 ? -1 : 1);
			}}>
			<span class="plate"></span>
			<span class="sigil" style=${color ? 'color:' + color : ''}>${icon(image)}</span>
			<span class="label">${title}${info && !volume ? html`<small>${info}</small>` : nothing}</span>
			${volume ? html`<span class="level">${icon('left')}${info}${icon('right')}</span>` : nothing}
			${focus ? html`<i class="pointer"></i>` : nothing}
		</button>`;
	})}</nav>`;
};
const title = function(g: Game) {
	const { nav, accept } = binding(g.input.device);
	return html`<section class="title ${g.record.wins ? 'won' : ''}">
		<img class="logo" src="./art/logo.webp" alt="Moonforge" draggable="false">
		${menu(g)}
	</section>
	<footer>
		${g.input.device === 'touch' ? nothing : html`<div class="hints"><kbd>${nav}</kbd> Navigate <kbd>${accept}</kbd> Select</div>`}
		<div class="tools"><button title="Toggle sound" @click=${() => g.mute()}>${icon(g.record.muted ? 'mute' : 'sound')}</button>
		${document.fullscreenEnabled ? html`<button title="Fullscreen" @click=${() => g.full()}>${icon('full')}</button>` : nothing}</div>
	</footer>`;
};

const guide = function(device: Device) {
	const k = binding(device);
	return html`<h2>How to play</h2>
		<p>Cut a path to Moonrise Keep. Defeat the Hollow King to lift the curse.</p>
		<div class="manual">
			<div><kbd>${k.move}</kbd> Move <kbd>${k.attack}</kbd> Strike <kbd>${k.guard}</kbd> Guard <kbd>${k.pause}</kbd> Pause</div>
			<p>Hold strike for a three-hit combo. You turn to face nearby foes.</p>
			<p>Raise your shield when <b>! turns gold</b> to counter or reflect a spell. Block two hits, then lower your shield to recharge. Give missed parries a beat to reset.</p>
			${device === 'keys' ? html`<p>Mouse · Left to strike, right to guard, middle to walk.</p>` : nothing}
			<p>If you fall, the forge sends you back to that area.</p>
		</div>`;
};

const fitting = function(g: Game) {
	const remake = g.lives > 1;
	return html`<section class="fitting panel">
		<div class="eyebrow">${g.eclipse ? 'Eclipse' : 'Moonforge'} · Knight ${String(g.lives).padStart(2, '0')}</div>
		${g.page === 'forge' ? html`<h2>${remake ? 'Forged anew' : 'A spark of life'}</h2>
			<p>${remake ? 'The machine calls your spark home.' : 'The forge awakens. Moonrise Keep needs a knight.'}</p>
			<div class="loading"><i style=${'width:' + Math.min(100, g.age / .022) + '%'}></i></div>` :
		html`<h2>${g.page === 'cloth' ? 'Choose a tunic' : g.page === 'armor' ? 'Choose armor' : 'Ready for battle'}</h2>
		${g.page === 'ready' ? html`<p>${g.outfit.cloth === 'red' ? 'Ember tunic' : 'Tide tunic'} · ${g.outfit.armor === 'silver' ? 'Silver plate' : 'Sunsteel'}</p>` : nothing}
		${menu(g)}`}
	</section>`;
};

const overlay = function(g: Game) {
	const b = g.battle;
	const heading = function() {
		switch (g.page) {
			case 'guide': return guide(g.input.device);
			case 'settings': return html`<h2>Settings</h2>`;
			case 'pause': return html`<div class="eyebrow">${b && names[b.stage]}</div><h2>Paused</h2>`;
			case 'cleared': return html`<div class="eyebrow">${b && names[b.stage]} · Complete</div>
				<h2>${b?.stage === 'training' ? 'Knighted!' : 'Path cleared'}</h2>
				<p>${b?.stage === 'training' ? 'Onward to the castle.' : html`${b?.kills} defeated · ${b?.parries} parried<br>Rest here to recover up to 3 hearts.`}</p>`;
			case 'win': return html`<div class="crown">${icon('crown')}</div><h2>The keep is free</h2>
				<p>The king falls. The gates open to welcome Knight ${g.lives} home.</p>
				<div class="eyebrow">${g.kills} defeated · ${g.parries} parried</div>
				<p>${g.eclipse ? 'Eclipse victories · ' + g.record.eclipseWins : 'Eclipse unlocked · Faster, stronger foes'}</p>`;
			default: return nothing;
		}
	};
	return html`<div class="shade"><section class="panel ${g.page}">${heading()}${menu(g)}</section></div>`;
};

const combat = function(g: Game) {
	const b = g.battle;
	if (!b) return nothing;
	if (b.clear && b.stage === 'castle') return html`<div class="welcome"><h2>Moonrise Keep</h2><p>Welcome home, Knight ${g.lives}.</p></div>`;
	const device = g.input.device;
	const k = binding(device);
	const parry = b.parrying ? 'Parrying' : b.guarding ? b.shields ? 'Blocking' : 'Lower shield' :
		b.guardLock ? 'Parry in ' + (Math.ceil(b.guardLock * 10) / 10).toFixed(1) + 's' : 'Parry ready';
	const lesson = [
		html`<kbd>${k.move}</kbd> Walk to the dummy`,
		html`<kbd>${k.attack}</kbd> Hold for a sword combo`,
		html`<kbd>${k.guard}</kbd> Hold to block the swing`,
		b.guarding && !b.parrying ? html`Release <kbd>${k.guard}</kbd> and wait for <b>gold</b>` :
			b.guardLock && !b.parrying ? 'Wait for your parry to reset' :
				html`Tap <kbd>${k.guard}</kbd> once when <b>! turns gold</b>`,
		'Riposte!',
	];
	const boss = b.stage === 'castle' ? b.enemies[0] : undefined;
	return html`<div class="hud">
		<div class="vitals">
			<div class="hearts">${Array.from({ length: b.maximum }, (_, i) => html`<span class=${i < b.hp ? 'lit' : ''}>${icon('heart')}</span>`)}</div>
			<div class="shields ${b.guardLock > 0 && !b.guarding ? 'cooling' : ''}">
				${[0, 1].map(i => html`<span class=${i < b.shields ? 'lit' : ''}>${icon('shield')}</span>`)}
				${!b.dead && !b.clear && (b.stage !== 'training' || b.lesson === 3) ? html`<span class="parry">${parry}</span>` : nothing}
			</div>
		</div>
		<div class="objective"><h3>${names[b.stage]}</h3>
			${boss ? html`<div class="boss"><i style=${'width:' + boss.hp / boss.max * 100 + '%'}></i></div>The Hollow King` :
			b.stage === 'training' ? nothing : html`Wave ${b.wave + 1} / ${b.rounds.length}`}
		</div>
		<button title="Pause" @click=${() => g.pause()}>${icon('pause')}</button>
	</div>
	${b.stage === 'training' ? html`<div class="lesson">${lesson[b.lesson]}</div>` : nothing}
	${b.dead ? html`<div class="loss"><h2>Knight fallen</h2><p>Returning to the forge…</p></div>` : nothing}
	${device === 'touch' ? html`<aside>
		<button data-pad="left">${icon('left')}</button><button data-pad="right">${icon('right')}</button>
		<button data-pad="guard">${icon('shield')}</button><button data-pad="attack">${icon('sword')}</button>
	</aside>` : html`<footer><div class="hints"><kbd>${k.move}</kbd> Move <kbd>${k.attack}</kbd> Strike <kbd>${k.guard}</kbd> Guard <kbd>${k.pause}</kbd> Pause</div></footer>`}`;
};

export const update = function(g: Game, ui: HTMLElement) {
	const locked = g.input.device === 'pad' && !g.audio.ready && !g.record.muted && g.time > .5;
	const message = g.message || (g.page !== 'battle' && g.saveWarning) || (locked ? 'Tap or press a key for sound' : '');
	const view = g.page === 'title' ? title(g) : g.workshop ? fitting(g) : g.page === 'battle' ? combat(g) : overlay(g);
	render(html`${view}${message ? html`<div class="toast">${message}</div>` : nothing}`, ui);
};
