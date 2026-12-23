import { html, nothing, svg } from 'lit-html';
import { abilityName, beamCost, canFire, combatStats, facing } from './combat';
import { deadline } from './campaign';
import { duration, formations, pct, type Game } from './state';
import type { Vessel } from './types';
import type { View } from './view';

const bar = function (amount: number, color = '') {
	return html`<div class="bar ${color}"><div style=${'width:' + pct(amount)}></div></div>`;
};
const shield = function (ship: Vessel, from?: Vessel) {
	const arc = from ? facing(ship, from.position) : null;
	return html`<svg class="shield" viewBox="0 0 100 100">
		<circle cx="50" cy="50" r="47" fill="#061421bf" stroke="#badaff66"/>
		<path fill="currentColor" d="M50 22 58 47 67 64 67 72 53 65 50 70 47 65 33 72 33 64 42 47Z"/>
		${(['fore', 'starboard', 'aft', 'port'] as const).map((side, i) => {
			const value = ship.systems.shields < .2 ? 0 : ship.shields[side] / ship.maxShield;
			return svg`<g transform=${'rotate(' + i * 90 + ',50,50)'} fill="none">
				<path d="M22 23 A39 39 0 0 1 78 23" stroke="#254361" stroke-width="8"/>
				<path d="M22 23 A39 39 0 0 1 78 23" pathLength="100" stroke-dasharray=${(value * 100) + ' 100'} stroke=${value < .28 ? '#ff9237' : '#4cdcff'} stroke-width="8"/>
				${arc === side ? svg`<path d="M15 17 A48 48 0 0 1 85 17" stroke="#ffd080" stroke-width="3"/>` : nothing}
			</g>`;
		})}
	</svg>`;
};

const marker = function (game: Game, ship: Vessel, view: View) {
	const current = ship.id === game.player?.target;
	if (ship === game.player || ship.hp <= 0 || (ship.side === 'enemy' && ship.faction === 'choir' && ship.active > 0)) return nothing;
	const pos = view.project(ship);
	const priority = game.sortie?.asset === ship || game.sortie?.mark === ship;
	if (!current && !pos.visible && !priority) return nothing;
	const size = current ? pos.size : 22;
	const style = 'left:' + pos.x + '%;top:' + pos.y + '%;--size:' + size + 'px;--angle:' + pos.angle + 'rad';
	return html`<button data-ship=${ship.id} style=${style}
		class="contact ${ship.side} ${current ? 'locked' : ''} ${pos.visible ? '' : 'edge'} ${priority ? 'priority' : ''}"
		@pointerdown=${() => game.select(ship)}>
		<i></i>
		${(current && pos.visible) || priority ? html`<span>${priority ? '◆ ' : ''}${ship.name} · ${ship.hull}</span>` : nothing}
	</button>`;
};

export const hud = function (g: Game, view: View) {
	const s = g.sortie, p = g.player, t = g.target;
	if (!p || !s) return nothing;
	const { battle: b, mission: m, asset } = s;
	const pad = g.device === 'pad', touch = g.device === 'touch';
	const key = function (padKey: string, key: string) { return touch ? nothing : html`<kbd>${pad ? padKey : key}</kbd>`; };
	const stats = combatStats(p.hull, p.faction);
	const solution = t ? canFire(p, t) : null;
	const fleet = b.ships.filter(ship => ship.side === 'fleet');
	const system = b.system;
	const intro = g.isStory && g.sector === 0 && b.time < 10;
	const first = pad ? 'Hold RT for beams and LT for torpedoes' : touch ? 'Hold Beam and Torp to fire' : 'Hold Space for beams and E for torpedoes';
	const shieldHint = g.isStory && g.sector === 0 && b.time >= 10 && b.time < 26 && p.cooldown === 0;
	const prompt = touch ? 'Ability' : 'X';
	const escortHint = s.asset?.destination && b.time < 9 ? (pad ? 'LB' : touch ? 'Orders · Aim at' : 'Q') + ' · Target weapons to protect ' + s.asset.name : '';
	const message = s.expires > b.time ? s.message : intro ? first + ' · Auto helm follows your target' :
		shieldHint ? prompt + ' · Breakwater restores all four blue shield arcs' : escortHint;
	const fault = p.systems.weapons < .2 ? 'Weapons' : p.systems.shields < .2 ? 'Shields' : p.systems.engines < .2 ? 'Engines' : '';
	const remaining = m.goal === 'hunt' ? duration(Math.max(0, deadline - b.time)) :
		m.goal === 'escort' && asset?.destination ? Math.round(asset.position.distanceTo(asset.destination)) + ' km' :
		'Wave ' + (s.wave + 1) + (m.goal === 'survival' ? '' : ' / ' + m.waves.length);
	const distance = t ? Math.round(t.position.distanceTo(p.position)) : 0;
	return html`<div class="hud ${touch ? 'touch' : ''}">
		${b.ships.map(ship => marker(g, ship, view))}
		<div class="mission">
			<small>${m.sector} &nbsp; / &nbsp; ${remaining}</small>
			<div>${m.objective}</div>
			${asset ? html`<strong>${asset.name} · ${pct(asset.hp / asset.maxHp)}</strong>${bar(asset.hp / asset.maxHp)}` : nothing}
		</div>
		<div class="wing">
			<button data-cmd="order">${key('RB', 'R')} ${formations[b.order]}</button>
			${fleet.map(ship => html`<button data-ship=${ship.id} class=${ship === p ? 'lead' : ''} @pointerdown=${() => g.select(ship)}>
				${ship === p ? '◆ ' : ''}${ship.name} ${ship.hp > 0 ? bar(ship.hp / ship.maxHp) : ' ×'}
			</button>`)}
			${fleet.length > 1 ? html`<button data-cmd="transfer">${key('Y','F')} Transfer</button>` : nothing}
		</div>
		<div class="bridge">
			<button data-cmd="camera">${key('RS', 'V')} ${g.camera}</button>
			<button data-cmd="tactics">${key('View', 'M')} Orders</button>
			<button data-cmd="pause">${key('Menu', 'Esc')} Ⅱ</button>
		</div>
		${fault ? html`<div class="radio warning">${fault} offline · Assign repairs in Orders</div>`
			: message ? html`<div class="radio">${message}</div>` : nothing}
		<div class="friendly readout">
			${shield(p, t)}
			<div><strong>${p.name} &nbsp; ${pct(p.hp / p.maxHp)}</strong>
			${bar(p.hp / p.maxHp, p.hp < p.maxHp * .3 ? 'danger' : '')}
			<button data-cmd="auto">${key('LS','T')} ${b.auto ? 'Auto' : 'Manual'} · ${p.speed.toFixed(1)} km/s</button>
			<div class="minor">${Math.round(p.throttle * 100)}% thrust · ${key('B','Shift')} ${pct(p.boost)} boost</div></div>
		</div>
		<div class="hostile readout">
			${t ? html`${shield(t, p)}
			<div><strong>${t.name} &nbsp; ${pct(t.hp / t.maxHp)}</strong>
			${bar(t.hp / t.maxHp, 'danger')}
			<button data-cmd="target">${key('A','Tab')} Target · ${distance} km</button>
			<button data-cmd="system" class="minor">${key('LB','Q')} Aim · ${system} ${system !== 'hull' ? pct(t.systems[system]) : ''}</button></div>` : 'Scanning…'}
		</div>
		<div class="weapons">
			<button data-cmd="fire" class=${solution?.beam && p.charge >= beamCost ? 'armed' : ''}>
				${key('RT', 'Space')} Beam
				${bar(p.charge)}
			</button>
			<button data-cmd="torpedo" class=${solution?.torpedo && p.reload <= 0 ? 'armed' : ''}>
				${key('LT','E')} Torp ${p.reload > 0 ? Math.ceil(p.reload) : ''}
				${bar(1 - p.reload / stats.reload, 'gold')}
			</button>
			<button data-cmd="ability" class=${p.cooldown <= 0 || p.active > 0 ? 'armed' : ''}>
				${key('X','X')} ${touch ? 'Ability' : abilityName[p.faction]} ${p.active > 0 ? 'ON' : p.cooldown > 0 ? Math.ceil(p.cooldown) : ''}
				${bar(1 - p.cooldown / 30, 'gold')}
			</button>
		</div>
		<div class="routing">
			<button data-cmd="power">${key('←','Z')} Power · ${p.power}</button>
			<button data-cmd="repair">${key('→','C')} Repair · ${p.repair}</button>
		</div>
		${touch ? html`<div class="helm">
			<button data-cmd="steer"><i></i></button>
			<div><button data-cmd="faster">+</button><button data-cmd="slower">−</button></div>
			<button data-cmd="boost">Boost</button>
		</div><button class="switch" data-cmd="target">Target</button>` : nothing}
	</div>`;
};
