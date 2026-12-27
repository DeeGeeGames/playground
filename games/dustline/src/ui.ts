import { html, svg, type TemplateResult } from 'lit-html';
import { boardable, current, salvoWarning, distance, face, nextAttack, reloadRate, weaponReady, windup, type Battle, type Ship } from './combat';
import { faces, frame, opponent, marks, person, level, type Crew } from './frontier';
import type { Command, Device } from './input';

const icons = {
	wheel: 'M2 5l6 2 4-5 4 5 6-2-2 7 2 7-6-2-4 5-4-5-6 2 2-7z M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
	guns: 'M3 21l6-9L2 5V2h3l7 7 7-7h3v3l-7 7 6 9-9-6z M3 12l9 9m0 0 9-9',
	book: 'M2 4h7l3 2 3-2h7v15h-7l-3 2-3-2H2zM12 6v14M5 9h4m6 0h4m-14 4h4m6 0h4',
	settings: 'M3 5h18M3 12h18M3 19h18M7 2v6m9 1v6m-7 1v6',
	play: 'M5 3l16 9-16 9zM1 5v14',
	map: 'M12 1l4 7 7 4-7 4-4 7-4-7-7-4 7-4zM12 8v8m-4-4h8',
	back: 'M11 4l-8 8 8 8M4 12h16',
	full: 'M2 9V3h6m8 0h6v6m0 6v6h-6m-8 0H2v-6',
	pause: 'M7 4v16m10-16v16',
};
export const icon = function (name: keyof typeof icons) {
	return svg`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"><path d=${icons[name]} /></svg>`;
};
export const key = function (device: Device, pad: string, keys: string) {
	return device === 'touch' ? '' : html`<kbd>${device === 'pad' ? pad : keys}</kbd>`;
};
export const portrait = function (id: number) {
	return html`<i class="portrait" style="background-position:${(id%3)*50}% ${id > 2 ? 100 : 0}%"></i>`;
};
export const crewCard = function (c: Crew) {
	const h = person(c.id);
	return html`${portrait(c.id)}<span class="grow">${h.name}<small>${h.role} · Lv ${level(c)} · ${faces[c.station]}</small></span><b class=${c.hp < 40 ? 'low' : 'mint'}>${c.hp} HP</b>`;
};

export type Content = TemplateResult | string;
export type Choice = {
	title: Content; run: () => void; hint?: Content; icon?: keyof typeof icons;
};
export const choices = function (items: Choice[], index: number, choose: (i: number) => void, hover: (i: number) => void) {
	return items.map((item, i) => html`
		<button class="choice ${index === i ? 'active' : ''}" @pointermove=${(e: PointerEvent) => {
			if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) hover(i);
		}} @click=${() => choose(i)}>
			${item.icon ? icon(item.icon) : ''}
			${typeof item.title === 'string' ? html`<span class="grow">${item.title}</span>` : item.title}
			${item.hint ? html`<b>${item.hint}</b>` : ''}
		</button>`);
};
const integrity = function (s: Ship, t: Ship, name: string) {
	const f = face(s, t);
	const hp = Math.ceil(s.shields[f] ?? 0);
	return html`<div class="hull"><div class="split"><strong>${name}</strong><b>${Math.ceil(s.hp)} / ${s.max}</b></div>
		<div class="bar"><i style="width:${s.hp / s.max * 100}%"></i></div>
		<div class="split arc"><span>${faces[f]} shield</span><span>${hp} / ${s.cap}</span></div>
		<div class="bar shield"><i style="width:${hp / s.cap * 100}%"></i></div></div>`;
};
const clock = function (seconds: number) { return (Math.ceil(seconds * 10) / 10).toFixed(1) + 's'; };
const intercept = function (b: Battle, eta: number, pod: boolean) {
	if (b.braceWait >= eta) return pod ? 'Prepare crew' : 'Brace spent';
	if (!b.power[1]) return 'Power shields';
	if (b.braceWait) return 'Brace in ' + clock(b.braceWait);
	return eta < 1.8 ? 'Brace now' : 'Tracking';
};

// The bonus is consumed at discharge. A committed shot keeps its original
// windup even if the captain moves power while it charges.
const counterOrder = function (b: Battle, reload: number, lock: string) {
	if (!b.power[0]) return 'Counterfire · Power guns';
	if (b.charging >= b.counter) return 'Counterfire · Shot too late';
	if (b.charging) return lock ? 'Counterfire · Recover aim' : 'Counterfire +50% · Hold aim';
	const deadline = b.counter - windup(b);
	if (deadline <= reload) return 'Counterfire · ' + (deadline <= 0 ? 'Windup too long' : 'Reload too long');
	if (deadline < .1) return 'Counterfire +50% · Last chance';
	return 'Counterfire +50% · Fire within ' + (Math.floor(deadline * 10) / 10).toFixed(1) + 's';
};

export const cockpit = function (b: Battle, device: Device, paused: boolean, send: (cmd: Command) => void) {
	const k = function (pad: string, keys: string) { return key(device, pad, keys); };
	const w = current(b);
	const down = function (command: Command) {
		return function (e: PointerEvent) {
			if (e.button === 0) send(command);
		};
	};
	const wait = b.reload[b.chosen] ?? 0;
	const reload = wait / reloadRate(b);
	const lock = weaponReady(b);
	const enemy = b.enemy, p = b.player;
	const incoming = b.shots.find(s => s.hostile && s.age < s.time);
	const salvo = salvoWarning(b);
	const safe = salvo?.safe;
	const attack = incoming?.type ?? nextAttack(b);
	const weapon = attack === 'pod' ? 'Boarding pod' : attack === 'torpedo' ? 'Torpedo' : 'Hostile salvo';
	const eta = incoming ? incoming.time - incoming.age : b.countdown;
	const braced = b.brace > 0 && ((!salvo && !incoming) || b.brace > (salvo?.end ?? eta));
	const warning = !braced && !safe && (incoming || b.countdown <= 3);
	const threat = salvo ? (safe ? 'Clear' : salvo.gap < 0 ? 'Change course' : 'Evade ' + Math.ceil(salvo.gap) + ' m') + ' · ' + clock(salvo.end) :
		incoming ? (attack === 'pod' ? 'Boarders' : 'Torpedo') + ' · ' + intercept(b, eta, attack === 'pod') :
		weapon + ' · ' + Math.ceil(b.countdown) + 's';
	const live = b.status === 'live';
	const status = !b.power[0] ? 'Power guns' : wait ? 'Reload ' + clock(reload) :
		lock || (b.charging ? 'Charging ' + clock(b.charging) : 'Fire · ' + clock(windup(b)));
	const firing = b.charging > 0;
	const ratio = firing ? 1 - b.charging / b.duration : wait ? 1 - wait / w.reload : 1;
	const near = enemy.hp <= enemy.max * .4;
	const drift = Math.round(Math.hypot(p.drift.x, p.drift.y));
	const orders = 'Orders live · ' + (device === 'pad' ? 'R stick' : device === 'keys' ? 'Drag / IJKL' : 'Drag') + ' to orbit';
	const notice = salvo && !braced && !paused ? safe ? 'Stay clear until salvo ends' : salvo.gap < 0 ? 'On course for a hit · Turn or reverse' : 'Thrust or reverse out of red' :
		b.counter > 0 ? counterOrder(b, reload, lock) :
		paused ? orders :
		b.time < b.until ? b.note : near && !boardable(b) ? 'Board within 440 m' :
		drift > 4 ? 'Recoil drift · ' + drift + ' m/s' :
		b.time < 5 && b.power[0] && !wait ? lock || (firing ? 'Hold aim until the guns fire' :
			(device === 'pad' ? 'RT' : device === 'keys' ? 'F' : 'Tap Fire') + ' · Target in arc') : '';
	return html`<div class="topHud">
		${integrity(p, enemy, frame(b.run).name)}
		<div class="helmMenu ${live ? '' : 'spent'}"><button @pointerdown=${down('pause')}>${k('☰','Space')}${paused ? 'Resume' : 'Pause'}</button>
			<button @pointerdown=${down('back')}>${k('B','Esc')}Menu</button></div>
		${integrity(enemy, p, opponent(b.run))}
	</div>
	<div class="threat ${live && warning ? 'danger' : safe ? 'clear' : ''}">${!live ? b.status === 'won' ? 'Target down' : 'Hull breach' : braced ? 'Braced · ' + clock(b.brace) : threat}</div>

	<div class="callout ${paused ? 'paused' : ''}">${live ? notice : ''}</div>
	<div class="bottomHud ${live ? '' : 'spent'}">
		<div class="steer">${[['left','↶'],['up','▲'],['right','↷'],['down','▼']].map(([cmd, label]) =>
			html`<button data-steer=${cmd}>${label}</button>`)}
			<small>${device === 'pad' ? 'L Stick' : 'WASD'}</small></div>
		<div class="reactor">
			${b.power.map((n,i) => html`<button @pointerdown=${down(i === 0 ? 'left' : i === 1 ? 'up' : 'right')}>
				${k(['←','↑','→'][i] ?? '', String(i+1))}<span>${['Guns','Shield','Drive'][i]}</span>
				<span class="cells">${[1,2,3,4].map(v => html`<i class=${v <= n ? 'on' : ''}></i>`)}</span>
			</button>`)}
			<button @pointerdown=${down('balance')}>${k('↓','4')}Balance</button>
		</div>
		<div class="battery">
			<div class="selector"><button @pointerdown=${down('prev')}>${k('LB','Q')}‹</button>
				<strong>${w.name} ${marks[(b.run.levels[b.chosen] ?? 1)-1]}</strong>
				<button @pointerdown=${down('next')}>›${k('RB','E')}</button></div>
			<small>${w.arc} · ${Math.round(distance(p, enemy))} / ${w.range} m</small>
			<button class="trigger ${firing ? 'charging' : lock || wait || !b.power[0] ? 'wait' : 'ready'}" @pointerdown=${down('fire')}>
				<i style="width:${ratio * 100}%"></i>${k('RT','F')}<span>${status}</span></button>
		</div>
		<div class="aux">
			<button class=${b.brace ? 'lit' : ''} @pointerdown=${down('brace')}>${k('LT','R')}${b.braceWait ? 'Brace ' + Math.ceil(b.braceWait) : 'Brace'}</button>
			<button class=${boardable(b) ? 'lit' : ''} @pointerdown=${down('board')}>${k('Y','B')}Board</button>
		</div>
	</div>`;
};
