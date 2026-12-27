import {html, render, svg} from 'lit-html';
import type { Action, Device } from './controls';
import { type Run, duration, boss, distance } from './combat';
import { frames, gear, parts, stats, weapons, type Offer } from './loadout';
import type { Frame } from './types';
import { score, type Profile } from './profile';

export type Page = 'title' | 'manual' | 'options' | 'pause' | 'draft' | 'play' | 'confirm' | 'result' | 'outro';
export interface Interface {
	page: Page;
	device: Device;
	cursor: number;
	model: Frame;
	message: string;
	paused: boolean;
	muted: boolean;
	hard: boolean;
	stored: boolean;
}
export const time = function (seconds: number) {
	return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
};
const marks = {
	lancer: 'M4 5L16 11L28 5V12L16 19L4 12ZM4 16L16 23L28 16V22L16 30L4 22Z',
	kite: 'M1 17L15 3L11 15L6 19ZM16 8L20 22L16 30L12 22ZM17 3L31 17L26 19L21 15Z',
	bastion: 'M2 5H10V21L2 16ZM12 5H20V26L16 29L12 26ZM22 5H30V16L22 21Z',
	pup: 'M3 7H29V17L16 27L3 17ZM8 12V15L16 21L24 15V12Z',
	gun: 'M2 12H12L17 7H29V11H20L15 16H30V20H11L8 26H2L4 18H2Z',
	salvo: 'M4 28L7 17L11 19ZM9 15L19 5L28 3L26 12L16 22ZM3 16L5 9L14 7ZM16 29L24 17L23 26Z',
	part: 'M12 2H20L21 6L25 8L29 8L32 15L28 19L27 24L20 29L14 30L7 27L2 20L2 12L6 8ZM16 9L9 13V20L16 24L23 20V13Z',
};
const mark = function (id: keyof typeof marks) {
	return svg`<svg class="symbol" viewBox="0 0 32 32"><path fill="currentColor" fill-rule="evenodd" d="${marks[id]}"/></svg>`;
};
export const titleOrder: Frame[] = ['lancer','bastion','kite','pup'];
export const menu = function (host: HTMLElement, ui: Interface, s: Run, profile: Profile,
	action: (a: Action) => void, hover: (index: number) => void) {
	const {page, cursor, device, model} = ui;
	const pad = device === 'pad', touch = device === 'touch';
	const key = function (gamepad: string, keyboard: string) {
		return touch ? '' : html`<kbd>${pad ? gamepad : keyboard}</kbd>`;
	};
	const nav = function (index: number, label: string, value?: string, disabled = false) {
		return html`<button class="row ${index === cursor ? 'selected' : ''}" ?disabled=${disabled}
			@pointermove=${(e: PointerEvent) => { if (e.pointerType === 'mouse') hover(index); }}
			@click=${() => {hover(index); action('ok');}}>
			<i>${String(index + 1).padStart(2, '0')}</i><strong>${label}</strong>
			${value ? html`<b @click=${(e: MouseEvent) => {e.stopPropagation(); hover(index); action('left');}}>−</b>
				<span>${value}</span><b>+</b>` : html`<em>»</em>`}</button>`;
	};
	const button = function (a: Action, label: string) {
		return html`<button class="minor" @click=${() => action(a)}>${label}</button>`;
	};
	const dial = function () {
		const frame = frames[model];
		return html`<aside class="dial">${button('prev', '‹')}<div>${mark(model)}<span><small>${frame.role} / ${profile.medals[model] ? profile.medals[model] + (profile.medals[model] === 1 ? ' win' : ' wins') : model === 'pup' ? 'Starter' : 'Lv 3 choice'}</small>
			${frame.name}</span></div>${button('next', '›')}</aside>`;
	};
	const loadout = function () {
		const spec = stats(s.rig);
		return html`<div class="kit"><div>${frames[s.rig.frame].name} ${s.rig.stage || ''} / ${spec.speed.toFixed(1)} m/s / ${spec.armor} armor / ${s.rig.guns.length} of ${spec.mounts} mounts</div>
			${s.rig.guns.map(g => html`<span>${weapons[g.id].name} · ${g.rank}</span>`)}
			${page === 'draft' ? '' : html`<section>${gear.filter(id => s.rig.parts[id]).map(id =>
				html`<span>${parts[id].name} · ${s.rig.parts[id]}</span>`)}</section>`}</div>`;
	};
	const card = function (offer: Offer, i: number) {
		const emblem = offer.kind === 'frame' ? offer.id : offer.kind === 'part' ? 'part' : offer.id === 'salvo' || offer.id === 'rocket' ? 'salvo' : 'gun';
		return html`<button class="card ${cursor === i ? 'selected' : ''}"
			@pointermove=${(e: PointerEvent) => { if (e.pointerType === 'mouse') hover(i); }}
			@click=${() => {hover(i); action('ok');}}>
			${mark(emblem)}<small>0${i + 1} / ${offer.tag}</small><strong>${offer.name}</strong>
			<p>${offer.text}</p><div>${offer.detail}</div></button>`;
	};
	const content = function () {
		switch (page) {
			case 'title':
				return html`<div class="home"><div class="unit">${mark('lancer')} SALVAGE CORPS <i></i> UNIT 07</div>
					<h1>GUN<span>STRIDE</span></h1><div class="strap">RED BASIN <i></i> SURVIVAL</div>
					<nav>${nav(0, 'Deploy Pup') }${profile.wins ? nav(1, 'Veteran run') : ''}
					${nav(profile.wins ? 2 : 1, 'Field manual') }${nav(profile.wins ? 3 : 2, 'Options')}</nav>
					<div class="record">${profile.runs ? 'BEST  ' + profile.best.toLocaleString() + '  / ' + profile.wins + (profile.wins === 1 ? ' CLEAR' : ' CLEARS') : 'Survive 3 minutes. Destroy the Monarch.'}</div>
				</div>${dial()}`;
			case 'draft': {
				const frame = s.level === 3;
				const evolve = s.level === 6 || s.level === 10;
				return html`<div class="sheet draft"><small>Mobile foundry / Level ${s.level}</small>
					<h2>${frame ? 'Choose your frame' : 'Field refit'}</h2>
					${frame ? html`<p>Commit to one chassis for this run. It evolves at levels 6 and 10.</p>` : loadout()}
					${evolve ? html`<div class="evolve">Included / ${frames[s.rig.frame].name} Mk ${s.rig.stage + 1} ·
					${stats({...s.rig, stage: s.rig.stage + 1}).mounts > stats(s.rig).mounts ? 'Rack · +1 weapon mount' : 'Armor and drive upgrade'}</div>` : ''}
					<div class="cards">${s.offers.map(card)}</div>
					${frame ? '' : html`<button class="minor roll" ?disabled=${!s.rig.rerolls} @click=${() => action('reroll')}>${key('X', 'R')} Reroll · ${s.rig.rerolls}</button>`}
				</div>`;
			}
			case 'manual':
				return html`<div class="sheet guide"><small>Unit 07 / Pilot systems</small><h2>Field manual</h2>
				<p>Guns fire automatically. Collect turquoise cells to level up. Pick a frame at level 3 and add mounts or tune your guns. At 3 minutes, points lock in. Kill the Monarch for a speed bonus.</p>
				<div class="grid">
					<b>Move</b><span>${touch ? 'Drag on the left' : pad ? 'Left stick' : 'W A S D'}</span>
					<b>Look</b><span>${touch ? 'Drag on the right' : pad ? 'Right stick' : 'Drag mouse / Arrows'}</span>
					<b>Boost</b><span>${touch ? 'Boost button' : pad ? 'RB / A / LT' : 'Space / Shift'}</span>
					${touch ? '' : html`<b>Favor targets ahead</b><span>${pad ? 'Hold RT' : 'Hold right mouse / F'}</span>`}
					<b>Pause</b><span>${touch ? 'Ⅱ' : pad ? 'Menu' : 'Esc / P'}</span>
				</div><p>Boost through red waves. Leave marked blast zones. Green repairs armor, gold speeds up guns and purple pulls in salvage.</p>
				${button('back', '‹ Return')}</div>`;
			case 'options':
				return html`<div class="sheet compact"><small>Service panel / 07</small><h2>Options</h2><nav>
				${nav(0, 'Music', profile.music * 10 + '%') }${nav(1, 'Effects', profile.fx * 10 + '%')}
				${nav(2, 'Look speed', String(profile.sensitivity))}${nav(3, document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen')}
				${nav(4, 'Return')}</nav><p>${ui.message || (!ui.stored ? 'Settings not saved' : '')}</p></div>`;
			case 'pause':
				return html`<div class="sheet compact"><small>Mission held / ${time(s.time)}</small><h2>Paused</h2>${loadout()}
					<nav>${nav(0, 'Resume') }${nav(1, 'Field manual') }${nav(2, 'Options') }${nav(3, 'Abort run')}</nav><p>${ui.message}</p></div>`;
			case 'confirm':
				return html`<div class="sheet compact"><small>Return to base</small><h2>Abort run?</h2>
					<p>Scrap this loadout and forfeit the score.</p><nav>${nav(0,'Keep playing') }${nav(1,'Abort run')}</nav></div>`;
			case 'result':
				return html`<div class="sheet compact"><small>${s.hard ? 'Veteran' : 'Red Basin'} / ${s.result === 'won' ? 'Monarch destroyed' : s.cause}</small>
					<h2>${s.result === 'won' ? 'Basin secured' : 'Hull breached'}</h2>
					<p>${time(s.time)} · ${s.kills} kills · ${score(s).toLocaleString()} points${ui.stored ? '' : ' · Score not saved'}</p>${loadout()}
					<p>${s.result === 'won' ? profile.wins === 1 ? 'Veteran difficulty unlocked. Double score, heavier opposition.' : 'Frame victories / ' + profile.medals[s.rig.frame] : s.cause === 'Siege wave' ? 'Boost as the red wave reaches your feet.' : 'Sweep up cells early. Keep a boost ready to escape.'}</p>
					<nav>${nav(0,'Redeploy') }${nav(1,'Return to base')}</nav></div>`;
			default: return '';
		}
	};
	const title = page === 'title';
	const hidden = page === 'play' || page === 'outro';
	render(hidden ? '' : html`<section class="${title ? 'title' : 'overlay'}">
		${content()}
		<footer>${touch ? '' : html`<span>${key('A','Enter')} ${page === 'draft' ? 'Install' : 'Select'}</span>
		${title ? html`<span>${key('LB RB','Q E')} View frames</span>` : page === 'draft' ? '' : html`<span>${key('B','Esc')} Back</span>`}`}
		${!ui.stored && title ? 'Progress not saved' : ui.muted && pad ? 'Tap for audio' : ''}
		</footer></section>`, host);
};

export const hud = function (host: HTMLElement, ui: Interface, s: Run, pause: () => void, focusing: boolean) {
	const touch = ui.device === 'touch', pad = ui.device === 'pad';
	const spec = stats(s.rig);
	const target = s.foes.find(e => e.kind === 'monarch') ?? s.foes.find(boss);
	let incoming = Infinity;
	for (const e of s.foes) {
		if (!boss(e) || e.pulse >= 1.65) continue;
		const eta = e.pulse + distance(s.player, e) / 23;
		if (eta >= 0) incoming = Math.min(eta, incoming);
	}
	const tutorial = s.time < 4 ? (touch ? 'Drag left to move · Right to look' : pad ? 'LS move    RS look    RB boost' : 'WASD move   Drag to look   Space boost') :
		s.level < 3 ? 'Auto-fire · Collect turquoise cells to refit' : '';
	const notice = function () {
		if (incoming >= 1.8) return s.noticeTime > 0 ? s.notice : tutorial;
		if (s.shield > incoming + .07) return 'Siege wave / Shield active';
		if (s.invulnerable > incoming + .07) return 'Siege wave / Guard active';
		if (s.cooldown > incoming) return 'Siege wave / Boost charging';
		if (incoming < .46 && !s.cooldown) return 'Boost into the wave now';
		return 'Siege wave / Ready boost';
	};
	const health = Math.ceil(s.rig.health);
	const status = s.shield > 0 ? 'Shield' : s.rush > 0 ? 'Overdrive' : s.rig.frame === 'kite' && s.moving ? '2× damage' : '';
	render(html`<div class="hud ${touch ? 'touch' : ''}">
		<div class="clock"><b>${time(Math.ceil(Math.max(0, duration - s.time)))}</b> ${s.time < duration ? 'Survive' : 'Kill Monarch'} / ${s.kills} ${s.kills === 1 ? 'kill' : 'kills'}</div>
		<button class="pause" @click=${pause}>Ⅱ</button>
		${target ? html`<div class="boss">${target.kind} ${target.shielded ? ' / shielded' : ''}<div><i style="width:${100 * target.health / target.max}%"></i></div></div>` : ''}
		<div class="notice ${incoming < 1.8 ? 'warning' : ''}">${notice()}</div>
		<div class="meters"><div class="line"><b>${frames[s.rig.frame].name} LV ${s.level}</b> <span>${health} / ${spec.armor}</span></div>
			<div class="bar"><i style="width:${100 * health / spec.armor}%;background:${health < spec.armor * .3 ? '#ff4863' : '#ffaf36'}"></i></div>
			<div class="xp"><i style="width:${Math.min(100, 100 * s.xp / s.needed)}%"></i></div>
			<div class="line"><span>${s.rig.guns.length} / ${spec.mounts} mounts</span><b>${status}</b></div>
		</div>
		<button data-boost="yes" class="boost ${s.cooldown > 0 ? 'charging' : ''}">${s.cooldown > 0 ? s.cooldown.toFixed(1) + ' s' : touch ? 'Boost' : pad ? 'RB  Boost' : 'Space  Boost'}</button>
		${focusing ? html`<div class="focus">＋</div>` : ''}
		<div class="damage" style="opacity:${Math.max(0, s.hurt * 2)}"></div>
	</div>`, host);
};
