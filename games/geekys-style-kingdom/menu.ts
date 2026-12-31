import { html, render, nothing } from 'lit-html';
import { perks, powers } from './battle';
import { rooms, type Game } from './game';
import { animals, dresses, names, palette, skinTones, teas, tools } from './looks';
import { iconUrl } from './props';

export const keys = function<T extends string>(record: Record<T, unknown>): T[] {
	const result: T[] = [];
	for (const k in record) if (Object.hasOwn(record, k)) result.push(k);
	return result;
};
const say = function(g: Game) {
	if (g.messageTime) return g.notice;
	switch (g.scene) {
		case 'salon': {
			if (g.guided) return g.mode === 'pad' ? 'Move stick  ·  Hold A to style  ·  B done' : 'Arrows move  ·  Hold Space to style  ·  Esc done';
			const hint = {
				brush: 'Brush my hair or try a new color!',
				curl: 'Sweep over a lock to curl it.',
				cut: 'Snip anywhere along a lock.',
				grow: 'Brush the ends to grow them back.',
				dye: 'Pick a color and paint a streak!',
				clip: 'Tap Clip to change my hair accessory.',
			};
			return hint[g.tool];
		}
		case 'dress': return 'Which outfit feels like magic today?';
		case 'tea':
			if (g.pouring) return 'Pouring ' + teas[g.tea].name.toLowerCase() + ' tea…';
			if (g.full) return 'Tea’s ready! Sip it together.';
			return names[g.pet] + ' is here for tea. Pick a flavor!';
		case 'friends':
			if (g.hugging) return g.afterBattle ? 'Tell ' + names[g.pet] + ' what a good job they did!' : 'Snuggle up, ' + names[g.pet] + '!';
			if (g.friend) return names[g.pet] + ' is on your team!  ♥  ' + g.save.friends.length + ' / 4';
			return 'Pet ' + names[g.pet] + ' to make friends!';
		case 'battle': {
			const b = g.battle;
			switch (b.phase) {
				case 'arrival': return b.rival.name + '   “' + b.rival.line + '”';
				case 'shield': return b.returning ? 'Double scoop!' : b.ice > 2 ? 'Zap the flying scoop to bounce it back!' : 'Round ' + (b.round + 1) + '/' + b.rounds + '   ·   Zap the stars with your brush!';
				case 'ready': return 'Shield down! Who leads the rush?';
				case 'rush': return powers[b.lead] + '!';
				case 'won': return '“I’m sorry!”   ' + (g.save.wins <= 3 ? 'You won ' + b.rival.gift + '!' : 'The kingdom is safe!');
			}
		}
		case 'title': return '';
	}
};
const picture = function(icon: string) { return html`<img draggable="false" alt="" src=${iconUrl(icon)}>`; };
const button = function(icon: string, text: string, action: () => void, chosen = false, extra = '') {
	return html`<button data-id=${icon} class=${'item ' + extra + (chosen ? ' selected' : '')} @click=${action}>
		${picture(icon)}<span>${text}</span></button>`;
};
const large = function(id: string, label: string, action: () => void) {
	return html`<button data-id=${id} class="primary" @click=${action}>${label}</button>`;
};
const controls = function(g: Game) {
	const undo = html`<button data-id="undo" class="undo" title="Undo" ?disabled=${!g.undo.length} @click=${() => g.restore()}>${picture('undo')}</button>`;
	const friends = animals.map(function(a) {
		return button(a, names[a], () => g.select(a), a === g.pet, g.save.friends.includes(a) ? 'bond' : '');
	});
	const toolbelt = function() {
		switch (g.scene) {
			case 'salon': return keys(tools).map(function(tool) {
				return button(tool, tools[tool], () => g.choose(tool), g.tool === tool);
			});
			case 'dress': return keys(dresses).map(function(outfit) {
				return button(outfit, dresses[outfit], () => g.outfit(outfit), g.style.dress === outfit);
			});
			case 'friends': return friends;
			case 'tea': return keys(teas).map(function(tea) {
				return button(tea, teas[tea].name, () => g.pour(tea), g.tea === tea && !!(g.pouring || g.full || g.sipping));
			});
			default: return nothing;
		}
	};
	const tray = function() {
		switch (g.scene) {
			case 'salon': return html`<div class="swatches">${palette.map(function([name, dark, base, light], i) {
				return html`<button data-id=${name} title=${name} class=${'swatch' + (i === g.dye ? ' selected' : '')}
					style=${'--dark:' + dark + ';--base:' + base + ';--light:' + light} @click=${() => g.color(i)}></button>`;
			})}${undo}</div>`;
			case 'dress': return html`<div class="swatches">${skinTones.map(function([base, dark], i) {
				return html`<button data-id=${'tone-' + i} title="Complexion" class=${'swatch' + (i === g.style.skin ? ' selected' : '')}
					style=${'--dark:' + dark + ';--base:' + base + ';--light:' + base} @click=${() => { g.style.skin = i; g.persist(); }}></button>`;
			})}</div>`;
			case 'friends': return html`
				${g.hugging ? large('praise', 'Good job!', () => g.care('praise')) : html`
					${button('pet', 'Pet', () => g.care('pet'))}
					${button('brush', 'Brush', () => g.care('brush'))}`}
				${button('hug', g.hugging ? 'Set down' : 'Cuddle', () => g.care('hug'))}
			`;
			case 'tea': return g.full ? large('sip', 'Sip together', () => g.sip()) : g.pouring || g.sipping ? nothing : friends;
			case 'battle': {
				const b = g.battle;
				if (b.phase === 'ready') return g.save.friends.map(function(friend) {
					return button(friend, b.round + 1 === b.rounds ? names[friend] : perks[friend], () => b.charge(friend, g.save.friends, g));
				});
				if (b.phase === 'rush' || b.returning) return nothing;
				const label = {
					arrival: g.save.friends.length ? 'Transform!' : 'Meet a friend',
					shield: b.ice > 2 ? 'Bounce back!' : 'Zap!',
					won: 'Scoop them up!',
				}[b.phase];
				return large('cast', label, () => g.fight());
			}
			default: return nothing;
		}
	};
	return html`<nav>${keys(rooms).map(function(room) {
		return button(room, rooms[room], () => g.enter(room), g.scene === room);
	})}</nav>
	<div class="hint">${say(g)}</div>
	<aside>${toolbelt()}</aside>
	<div class="tray">${tray()}</div>
	${g.mode !== 'pointer' && !g.guided ? html`<div class="legend">${g.mode === 'pad' ? 'A Choose · B Menu' : 'Enter Choose · Esc Menu'}${g.scene === 'salon' ? g.mode === 'pad' ? ' · X Style' : ' · S Style' : ''}</div>` : nothing}`;
};
export const toggle = function(g: Game) {
	g.end();
	g.guided = false;
	g.settings = !g.settings;
	g.fullscreenFailed = false;
	g.change = true;
};
const toggleFullscreen = async function(g: Game) {
	try {
		if (document.fullscreenElement) await document.exitFullscreen();
		else await document.documentElement.requestFullscreen();
	} catch {
		g.fullscreenFailed = true;
		g.change = true;
	}
};
const options = function(g: Game) {
	const guide = g.mode === 'pad' ? 'D-pad moves · A picks · B goes back · X styles hair · Bumpers switch rooms'
		: g.mode === 'pointer' && g.touchInput ? 'Tap a tool, then swipe over a lock. Stroke a friend to give them a curl. Tap a flying scoop to send it back!'
		: 'Arrows move · Enter picks · Esc goes back · S styles hair · Q / E switch rooms';
	return html`<section class="veil"><div class="options">
		<h1>Royal settings</h1>
		<div class="row">${(['music', 'sound'] as const).map(function(key) {
			return html`<button data-id=${key} @click=${() => {
				g.save[key] = !g.save[key]; g.sound.enable(); g.persist();
			}}>${key === 'sound' ? 'Sounds' : 'Music'} ${g.save[key] ? 'on' : 'off'}</button>`;
		})}
		${document.fullscreenEnabled ? html`<button data-id="fullscreen" @click=${() => toggleFullscreen(g)}>
			${document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen'}
		</button>` : nothing}</div>
		${g.fullscreenFailed ? html`<small>Couldn’t switch fullscreen. Try tapping the button.</small>` : nothing}
		<p>Drag through hair to style it. Share tea or pet an animal to make a friend. In Battle, pop the stars and pick a friend to lead the charge.</p>
		<p>${guide}</p>
		<small>${g.canSave ? 'Your look and friends save on this device.' : 'Storage unavailable. Playing without saving.'}</small>
		<div class="row">${large('resume', 'Back', () => toggle(g))}
		${g.scene !== 'title' ? html`<button data-id="home" @click=${() => g.enter('title')}>Title</button>` :
			html`<button data-id="exit" @click=${() => location.assign('../../')}>More games</button>`}</div>
		<small>DeeGee Games · Music made with Sound<br>Lettering in Lilita One &amp; Nunito</small>
	</div></section>`;
};
export const paintMenu = function(root: HTMLElement, g: Game) {
	const current = document.activeElement;
	const focus = !g.roomChange && current instanceof HTMLElement ? current.dataset['id'] : undefined;
	const title = g.scene === 'title';
	document.body.dataset['scene'] = g.scene;
	document.body.dataset['input'] = g.mode;
	render(html`
		<div id="space"></div>
		${title ? html`<div class="welcome">
			<img class="logo" src="./logo.webp" alt="Geeky's Style Kingdom" draggable="false">
			${large('start', g.continuing ? 'Continue' : 'Play', () => g.enter('salon'))}
		</div>` : controls(g)}
		<button data-id="settings" class="gear" title="Settings" @click=${() => toggle(g)}>${picture('settings')}</button>
		${!g.canSave ? html`<div class="warning">Playing without saving</div>` : nothing}
		${g.settings ? options(g) : nothing}
	`, root);
	g.change = g.roomChange = false;
	const space = root.querySelector('#space');
	if (space) g.space = space.getBoundingClientRect();
	if (g.mode === 'pointer' || g.guided || g.betweenMoves) {
		if (current instanceof HTMLElement) current.blur();
		return;
	}
	const scope = root.querySelector('.options') ?? root;
	const preferTray = g.scene === 'battle' || g.scene === 'friends' || g.scene === 'tea' && g.full;
	const target = (g.scene === 'tea' && g.full ? scope.querySelector<HTMLButtonElement>('.tray button') : null)
		?? scope.querySelector<HTMLButtonElement>('[data-id="' + focus + '"]:enabled')
		?? (preferTray ? scope.querySelector<HTMLButtonElement>('.tray button') : null)
		?? scope.querySelector<HTMLButtonElement>('.primary, aside button.selected')
		?? scope.querySelector<HTMLButtonElement>('aside button')
		?? scope.querySelector<HTMLButtonElement>('button');
	target?.focus({ preventScroll: true });
};
