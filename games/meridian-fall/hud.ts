import { html, nothing, svg } from 'lit-html';
import { abilityCooldown, abilityName, beamCost, beamRange, canFire, combatStats, facing, incoming, torpedoRange } from './combat';
import { cloaked, reloadSeconds } from './combat-stats';
import { deadline, escortWave, type Sortie } from './campaign';
import { duration, formations, pct, type Game } from './state';
import type { Facing, Vessel } from './types';
import type { View } from './view';

const bar = function (amount: number, color = '') {
	return html`<div class="bar ${color}"><div style=${'width:' + pct(amount)}></div></div>`;
};
const shield = function (ship: Vessel, from?: Vessel, threatened?: Facing) {
	const arc = from ? facing(ship, from.position) : null;
	return html`<svg class="shield" viewBox="0 0 100 100">
		<circle cx="50" cy="50" r="47" fill="#061421bf" stroke="#badaff66"/>
		<path fill="currentColor" d="M50 22 58 47 67 64 67 72 53 65 50 70 47 65 33 72 33 64 42 47Z"/>
		${(['fore', 'starboard', 'aft', 'port'] as const).map((side, i) => {
			const value = ship.systems.shields < .2 ? 0 : ship.shields[side] / ship.maxShield;
			return svg`<g transform=${'rotate(' + i * 90 + ',50,50)'} fill="none">
				<path d="M22 23 A39 39 0 0 1 78 23" stroke=${value ? '#254361' : '#91362d'} stroke-width="8"/>
				<path d="M22 23 A39 39 0 0 1 78 23" pathLength="100" stroke-dasharray=${(value * 100) + ' 100'} stroke=${value < .28 ? '#ff9237' : '#4cdcff'} stroke-width="8"/>
				${arc === side ? svg`<path d="M15 17 A48 48 0 0 1 85 17" stroke="#ffd080" stroke-width="3"/>` : nothing}
				${threatened === side ? svg`<path class="incoming" d="M30 27 Q50 13 70 27 M44 21 50 28 56 21" stroke="#ff6546" stroke-width="5"/>` : nothing}
			</g>`;
		})}
	</svg>`;
};

const marker = function (game: Game, ship: Vessel, view: View) {
	const current = ship.id === game.player?.target;
	if (ship === game.player || ship.hp <= 0 || (ship.side === 'enemy' && cloaked(ship))) return nothing;
	const pos = view.project(ship, game.device === 'touch');
	const priority = game.sortie?.asset === ship || game.sortie?.mark === ship;
	// Keep firing through crossing allies. A click on the lock must never
	// transfer command, even when a wingmate is between the camera and mark.
	if (ship.side === 'fleet' && game.target) {
		const lock = view.project(game.target, game.device === 'touch');
		const margin = lock.size / 2 + 12;
		if (Math.abs(pos.x - lock.x) * innerWidth / 100 < margin && Math.abs(pos.y - lock.y) * innerHeight / 100 < margin) return nothing;
	}
	if (!current && !pos.visible && !priority) return nothing;
	const size = current ? pos.size : 22;
	const upperEdge = pos.y - size * 50 / innerHeight;
	const below = upperEdge < 30 && pos.y + size * 50 / innerHeight < 63;
	const showLabel = pos.visible && (current || (priority && pos.y < 60)) && (below || upperEdge > 20);
	const style = 'left:' + pos.x + '%;top:' + pos.y + '%;--size:' + size + 'px;--angle:' + pos.angle + 'rad;--at:' + pos.x + 'vw';
	return html`<button data-ship=${ship.id} style=${style}
		class="contact ${ship.side} ${current ? 'locked' : ''} ${pos.visible ? '' : 'edge'} ${priority ? 'priority' : ''} ${below ? 'low-label' : ''}"
		@pointerdown=${() => game.select(ship)}>
		<i></i>
		${showLabel ? html`<span>${priority ? '◆ ' : ''}${ship.name}${current ? ' · ' + ship.hull : ''}</span>` : nothing}
	</button>`;
};

const advice = function (g: Game, s: Sortie, p: Vessel) {
	const { battle: b, asset } = s;
	if (s.outcome) return '';
	const pad = g.device === 'pad', touch = g.device === 'touch';
	if (s.mission.goal === 'hunt' && s.mark && s.mark.id !== p.target) {
		return (pad ? 'A' : touch ? 'Target' : 'Tab') + ' · Cycle to ' + s.mark.name + ' ◆ before extraction';
	}
	if (s.expires > b.time) return s.message;
	if (asset?.destination && s.wave && !b.ships.some(ship => ship.side === 'enemy' && ship.hp > 0) && !b.torpedoes.length)
		return asset.name + '  /  Route clear. Making final approach.';
	const special = touch ? 'Ability' : 'X';
	const aim = pad ? 'LB' : touch ? 'Aim' : 'Q';
	if (g.isStory && g.sector === 0) {
		if (b.time < 6) return (pad ? 'Hold RT + LT' : touch ? 'Hold Beam + Torp' : 'Hold Space + E') + ' to fire' + (b.auto ? ' · Auto helm follows your target' : '');
		if (p.cooldown === 0 && b.time < 26 && Object.values(p.shields).some(v => v < p.maxShield * .6))
			return special + ' · Breakwater restores shields and absorbs fire';
		if (s.wave && b.time < 24 && b.system === 'hull' && g.target && g.target.systems.weapons >= .2) return aim + ' · Target weapons to silence their guns';
	}
	if (asset?.destination && !s.wave && b.time >= 7 && g.canOrder) {
		if (b.order === 'guard') return b.time < 15 ? 'Wing guarding ' + asset.name + ' · Keep firing on pursuers' : '';
		if (touch && b.order === 'focus') return 'At ambush · Tap the wing order to Guard ' + asset.name;
		const guard = b.order === 'focus' ? (pad ? 'RB' : 'R') : 'Cycle wing orders';
		return 'When the ambush hits · ' + guard + ' to Guard ' + asset.name;
	}
	if (asset && b.time < 7 && b.system === 'hull') return aim + ' · Target weapons to protect ' + asset.name;
	if (g.isStory && b.time < 8 && p.cooldown === 0 && p.faction === 'choir') return special + ' · Veil breaks incoming locks for 4s';
	if (g.isStory && b.time < 11 && p.cooldown === 0 && p.faction === 'crown') return special + ' · Redline doubles weapons cycling for 6s';
	return '';
};

const turnHint = function (p: Vessel, t: Vessel) {
	const delta = t.position.clone().sub(p.position);
	const yaw = Math.atan2(-delta.x, -delta.z) - p.yaw;
	const turn = -Math.atan2(Math.sin(yaw), Math.cos(yaw));
	const pitch = Math.atan2(delta.y, Math.hypot(delta.x, delta.z)) - p.pitch;
	if (Math.abs(pitch) > Math.abs(turn)) return pitch > 0 ? '↑' : '↓';
	return turn > 0 ? '→' : '←';
};

const targetStatus = function (ship: Vessel, p: Vessel) {
	const arc = facing(ship, p.position);
	const strength = ship.systems.shields < .2 ? 0 : ship.shields[arc] / ship.maxShield;
	const fault = ship.systems.weapons < .2 ? 'Guns' : ship.systems.shields < .2 ? 'Shields' : ship.systems.engines < .2 ? 'Engines' : '';
	const special = ship.active > 0 ? abilityName[ship.faction] : '';
	return html`<div class="strip ${!strength ? 'opening' : ''}">
		${arc} ${strength ? pct(strength) : 'open'}${fault ? ' · ' + fault + ' out' : special ? ' · ' + special : ''}
	</div>`;
};

export const hud = function (g: Game, view: View) {
	const s = g.sortie, p = g.player, t = g.target;
	if (!p || !s) return nothing;
	const { battle: b, mission: m, asset } = s;
	if (s.outcome) return html`<div class="hud"><div class="verdict ${s.outcome}">${s.outcome === 'victory' ? 'Objective secured' : 'Signal lost'}</div></div>`;
	const pad = g.device === 'pad', touch = g.device === 'touch';
	const key = function (padKey: string, key: string) { return touch ? nothing : html`<kbd>${pad ? padKey : key}</kbd>`; };
	const stats = combatStats(p.hull, p.faction);
	const solution = t ? canFire(p, t) : null;
	const fleet = b.ships.filter(ship => ship.side === 'fleet');
	const system = b.system;
	const volley = incoming(b, p);
	const locks = asset ? b.ships.filter(ship => ship.side === 'enemy' && ship.hp > 0 && ship.target === asset.id).length : 0;
	const message = advice(g, s, p);
	// Keep the ambush radio and repair warnings visible while calling out the order.
	const guardNow = asset && locks > 0 && (s.wave > 0 || !asset.destination) && b.order === 'focus' && g.canOrder;
	const pressure = function () {
		if (locks) return ' · ' + locks + (locks === 1 ? ' lock' : ' locks');
		if (!asset?.destination) return '';
		if (s.wave) return b.ships.some(ship => ship.side === 'enemy' && ship.hp > 0) ? ' · Ambush' : '';
		return b.time >= 7 ? ' · Ambush ≤' + Math.ceil(escortWave - b.time) + 's' : '';
	};
	const wear = (['weapons','shields','engines'] as const).filter(k => p.systems[k] < .2 || (p.systems[k] < .75 && p.repair !== k))
		.sort((a, c) => p.systems[a] - p.systems[c])[0];
	const repair = wear ? wear + ' ' + (p.systems[wear] < .2 ? 'offline' : pct(p.systems[wear]))
		+ (p.repair === wear ? ' · Repairing' : ' · Orders to repair') : '';
	const remaining = m.goal === 'hunt' ? duration(Math.max(0, deadline - b.time)) :
		m.goal === 'escort' && asset?.destination ? Math.round(asset.position.distanceTo(asset.destination)) + ' km' :
		'Wave ' + (s.wave + 1) + (m.goal === 'survival' ? '' : ' / ' + m.waves.length);
	const distance = t ? t.position.distanceTo(p.position) : 0;
	const unavailable = function (range: number) {
		if (p.systems.weapons < .2) return 'Offline';
		if (!t) return 'No lock';
		return distance > range ? 'Range ' + range : (b.auto ? 'Auto ' : 'Turn ') + turnHint(p, t);
	};
	const veiled = !t && b.ships.find(ship => ship.hp > 0 && ship.side === 'enemy' && cloaked(ship));
	return html`<div class="hud ${touch ? 'touch' : ''} ${m.goal}">
		${b.ships.map(ship => marker(g, ship, view))}
		<div class="mission">
			<small>${m.sector} &nbsp; / &nbsp; ${remaining}</small>
			<div>${m.objective}</div>
			${asset ? html`<strong class=${locks ? 'warning' : ''}>${asset.name} · ${pct(asset.hp / asset.maxHp)}${pressure()}</strong>
				${bar(asset.hp / asset.maxHp, locks ? 'danger' : '')}` : nothing}
		</div>
		<div class="wing">
			${g.canOrder ? html`<button data-cmd="order" class=${guardNow ? 'guard-now' : ''}>${key('RB', 'R')} ${guardNow ? 'Send Guard' : formations[b.order]}</button>` : nothing}
			${fleet.map(ship => html`<button data-ship=${ship.id} class=${ship === p ? 'lead' : ''} @pointerdown=${() => g.select(ship)}>
				${ship === p ? '◆ ' : ''}${ship.name} ${ship.hp > 0 ? bar(ship.hp / ship.maxHp) : ' ×'}
			</button>`)}
			${g.canOrder ? html`<button data-cmd="transfer">${key('Y','F')} Transfer</button>` : nothing}
		</div>
		<div class="bridge">
			<button data-cmd="camera">${key('RS', 'V')} ${g.camera}</button>
			<button data-cmd="tactics">${key('View', 'M')} Orders</button>
			<button data-cmd="pause">${key('Menu', 'Esc')} Ⅱ</button>
		</div>
		${message ? html`<div class="radio">${message}</div>`
			: repair ? html`<div class="radio warning">${repair}</div>` : nothing}
		<div class="friendly readout">
			${volley ? html`<div class="strip alert">${volley.count > 1 ? volley.count + '× ' : ''}Torp · ${volley.arc} · ${volley.seconds.toFixed(1)}s</div>` : nothing}
			${shield(p, t, volley ? volley.arc : undefined)}
			<div><strong>${p.name} &nbsp; ${pct(p.hp / p.maxHp)}</strong>
			${bar(p.hp / p.maxHp, p.hp < p.maxHp * .3 ? 'danger' : '')}
			<button data-cmd="auto">${key('LS','T')} ${b.auto ? 'Auto' : 'Manual'} · ${p.speed.toFixed(1)} km/s</button>
			<div class="minor">${pct(p.throttle)} thrust · ${key('B','Shift')} ${pct(p.boost)} boost</div></div>
		</div>
		<div class="hostile readout">
			${t ? html`${targetStatus(t, p)}${shield(t, p)}
			<div><strong>${t.name} &nbsp; ${pct(t.hp / t.maxHp)}</strong>
			${bar(t.hp / t.maxHp, 'danger')}
			<button data-cmd="target">${key('A','Tab')} Target · ${Math.ceil(distance)} km</button>
			<button data-cmd="system" class="aim">${key('LB','Q')} Aim · ${system} ${system !== 'hull' ? pct(t.systems[system]) : ''}</button></div>`
				: veiled ? 'Veiled · ' + Math.ceil(veiled.active) + 's' : 'Scanning…'}
		</div>
		<div class="weapons">
			<button data-cmd="fire" class=${solution?.beam && p.charge >= beamCost ? 'armed' : ''}>
				${key('RT', 'Space')} Beam
				<small>${!solution?.beam ? unavailable(beamRange) : p.charge < beamCost ? 'Charging' : 'In arc'}</small>
				${bar(p.charge)}
			</button>
			<button data-cmd="torpedo" class=${solution?.torpedo && p.reload <= 0 ? 'armed' : ''}>
				${key('LT','E')} Torp
				<small>${!solution?.torpedo ? unavailable(torpedoRange) : p.reload > 0 ? reloadSeconds(p).toFixed(1) + 's' : 'Ready'}</small>
				${bar(1 - p.reload / stats.reload, 'gold')}
			</button>
			<button data-cmd="ability" class=${p.cooldown <= 0 || p.active > 0 ? 'armed' : ''}>
				${key('X','X')} ${touch ? 'Ability' : abilityName[p.faction]}
				<small>${p.active > 0 ? 'On · ' + Math.ceil(p.active) + 's' : p.cooldown > 0 ? Math.ceil(p.cooldown) + 's' : touch ? abilityName[p.faction] : 'Ready'}</small>
				${bar(1 - p.cooldown / abilityCooldown, 'gold')}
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
		</div><button class="switch" data-cmd="target">Target</button>
			${fleet.length > 1 ? html`<button class="wing-order ${guardNow ? 'guard-now' : ''}" data-cmd="order" ?disabled=${!g.canOrder}>
				${guardNow ? 'Send Guard' : g.canOrder ? formations[b.order] : 'Wing lost'}
				<div>${fleet.filter(v => v !== p).map(v => bar(v.hp / v.maxHp, v.hp < v.maxHp * .4 ? 'danger' : ''))}</div>
			</button>` : nothing}` : nothing}
	</div>`;
};
