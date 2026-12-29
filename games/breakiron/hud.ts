import { html, nothing } from 'lit-html';
import { seeking, weapons } from './arsenal';
import { inRange, modes, type Battle } from './battle';
import type { Device } from './input';
import { clamp, distance, heading, wrap } from './spatial';
import type { View } from './view';

const bar = function (fraction: number, color: string) {
	return html`<div class="bar"><i style="width:${clamp(fraction, 0, 1) * 100}%;background:${color}"></i></div>`;
};
const location = function (x: number, y: number) { return 'left:' + x + '%;top:' + y + '%'; };

export const hud = function (b: Battle, view: View, device: Device, hints: boolean) {
	const pad = device === 'pad', touch = device === 'touch';
	const p = b.player, w = weapons[p.gun], lock = b.target;
	const center = view.project(lock && inRange(b) ? lock.center : { x: p.x + Math.sin(p.yaw) * 44, y: p.center.y + Math.tan(p.pitch) * 44, z: p.z - Math.cos(p.yaw) * 44 });
	const op = b.setup.mode;
	const uplink = Math.hypot(p.x, p.z);
	const period = op === 0 ? 'Wave ' + b.wave + ' / 3' : op === 1 ? '1 vs 1' : Math.floor(b.held) + ' / 40 s';
	const board = pad ? 'Y' : touch ? (p.suit ? 'Board' : 'Eject') : 'F';
	const fire = pad ? 'RT' : touch ? 'Fire' : 'LMB';
	const swap = pad ? 'RB' : touch ? 'Swap' : 'Q';
	const prompt = function () {
		if (b.outcome) return b.outcome === 'won' ? 'Objective secured' : 'Suit destroyed';
		if (b.board > 0) return p.suit ? 'Linking' : 'Ejecting';
		if (p.suit && b.time < b.linkUntil) return b.linkError;
		if (p.suit && b.release && b.seat) return 'Release ' + board + ' to link';
		if (p.suit && b.seat) return 'Hold ' + board + (b.seat.enemy ? ' • Capture ' : ' • Board ') + b.seat.data.name;
		if (p.overheated) return 'Overheated • venting';
		if (lock?.effect === 'Foil' && seeking(p.gun)) return 'Guidance jammed • ' + swap + ' to switch weapons';
		if (b.blocked > 0) return 'Blocked • ' + swap + ' to switch weapons';
		if (b.time < b.until) return b.noted;
		if (b.intermission) return 'Next wave in ' + Math.ceil(b.next - b.time) + ' s';
		if (p.suit) return 'Weaken to 50% • get within 15 m • hold ' + board;
		if (p.charge > 0) return 'Release ' + fire + ' • ' + Math.round(p.charge * 100) + '%';
		if (lock && distance(p, lock) > w.range && p.gun !== 'mine' && p.gun !== 'bomb') return 'Out of range • close to ' + w.range + ' m';
		if (!hints) return '';
		if (lock?.eligible && distance(p, lock) < 30) return 'Hold ' + board + ' to eject • capture within 15 m';
		if (b.time < 5) return pad ? 'LS Move   RS Aim   LT Track   RT Fire' : touch ? 'Drag to aim • auto track • hold Fire' : 'WASD Move   Mouse Aim   RMB Track   LMB Fire';
		if (b.time < 10) return pad ? 'LB Jets   RB Swap   X System' : touch ? 'Jets to dodge • Green cores repair' : 'Space Jets   Q Swap   E System';
		if (lock?.eligible) return 'Hold ' + board + ' to eject • capture within 15 m';
		return '';
	};
	const msg = prompt();
	const blips = [...b.enemies.filter(u => u.effect !== 'Veil'), ...b.vacant, ...b.zones.filter(z => z.type === 'repair')];
	const radar = html`<div class="radar"><span>▲</span>${[...blips, ...(op === 2 ? [{ x: 0, z: 0 }] : [])].map(function (u) {
		const a = heading(p, u) - p.yaw, r = Math.min(44, distance(p, u) * .37);
		const kind = 'enemy' in u && u.enemy ? 'red' : 'type' in u ? 'green' : 'blue';
		return html`<i class=${kind} style=${location(50 + Math.sin(a) * r, 50 - Math.cos(a) * r)}></i>`;
	})}</div>`;
	return html`<div class="hud">
		${b.hurt > 0 ? html`<div class="hurt" style="opacity:${b.hurt}"></div><div class="direction" style="transform:rotate(${wrap(b.threat - p.yaw)}rad)">▲</div>` : nothing}
		<div class="mission"><b>${modes[op]}</b> ${period}
			${op === 2 ? html`<div class="uplink">${uplink >= 18 ? 'Enter ring • ' + Math.ceil(uplink) + ' m' : 'Transmitting'}</div>` : nothing}</div>
		${radar}
		${[...b.enemies, ...b.vacant].map(function (u) {
			if (u.effect === 'Veil' || !u.enemy && distance(p, u) < 9) return nothing;
			const pt = view.project({ x: u.x, y: u.y + 6.7 * u.size + 1, z: u.z });
			const angle = wrap(heading(p, u) - p.yaw);
			if (pt.behind || pt.x < 3 || pt.x > 97 || pt.y < -10 || pt.y > 105) return u.enemy ? html`<span class="flank" style="left:${angle < 0 ? 3 : 96}%;top:43%">${angle < 0 ? '‹' : '›'}</span>` : nothing;
			const info = u === lock || !u.enemy || p.suit && u.eligible || distance(u, p) < 45;
			return html`<div class="tag ${u.eligible && p.suit || !u.enemy ? 'take' : ''}" style=${location(clamp(pt.x, 8, 92), clamp(pt.y, 13, 82))}>
				${info ? html`<b>${u.enemy ? u.data.name : 'Empty'} · ${Math.ceil(distance(u, p))} m</b>
				${bar(u.hp / u.data.hp, 'currentColor')}<small>${u.effect ?? (u.eligible && p.suit ? (u === b.seat ? 'Boardable' : 'Weakened') : '')}</small>` : '◆'}
			</div>`;
		})}
		<div class="sight ${b.blocked ? 'blocked' : lock && inRange(b) ? 'locked' : ''}" style=${location(center.x, center.y)}>
			<i></i>${b.marker ? html`<strong>×</strong>` : nothing}
		</div>
		${msg ? html`<div class="prompt">${msg}${b.board > 0 ? bar(b.board, '#45e7ff') : nothing}</div>` : nothing}
		<div class="health"><div><b>${p.data.name}</b> ${Math.ceil(p.hp)} ARM</div>
			${bar(p.hp / p.data.hp, p.hp < .3 * p.data.hp ? '#ff613a' : '#a4ce96')}
			<div class="secondary">${p.data.system} ${p.active ? Math.ceil(p.active) + 's active' : p.cooldown ? Math.ceil(p.cooldown) + 's' : 'ready'}<span>Jets</span></div>
			${bar(p.fuel / p.data.jets, '#8aaec4')}
		</div>
		<div class="weapon"><div><b>${w.name}</b> ${p.slot + 1}/3</div>
			${bar(p.heat / 100, p.heat > 78 ? '#ff4927' : '#d2a369')}
			<div class="secondary">${p.power > 0 ? 'Overdrive ' + Math.ceil(p.power) + 's' : w.charge > 0 ? 'Hold + release' : w.family + ' · ' + w.range + ' m'}<span>Heat ${Math.round(Math.min(100,p.heat))}%</span></div>
			${bar(p.charge || 1 - p.reload / w.delay, '#ffeed2')}
		</div>
	</div>`;
};
