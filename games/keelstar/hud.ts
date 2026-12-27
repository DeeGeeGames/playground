import { html, render, nothing } from 'lit-html';
import { keyed } from 'lit-html/directives/keyed.js';
import { colors, panorama } from './art';
import { battleSeed, canBuy, cost, faction, income, lossReport, routeError, type Owner, type Planet } from './campaign';
import { act, createBattle, returnFire, roundLimit, shot, startsGuarded, stats, survivors, type Kind, type Shot, type Theater } from './combat';
import { campaignMenu } from './menus';
import { banner, brand, buttonsFor, hero, icon } from './ui';
import { drawUnit } from './sprites';
import { kinds, type Session } from './state';

const breakdown = function (hit: Shot, space: boolean) {
	const weapon = hit.broadside ? 'Broadside' : space ? 'Bow / aft' : 'Cannon';
	return [
		weapon + ' ' + hit.base,
		hit.flank && 'Rear +2',
		hit.adjacent && 'Close +' + hit.adjacent,
		hit.guard && 'Guard −' + hit.guard,
		hit.cover && 'Cover −' + hit.cover,
		hit.damage === 1 && hit.armor >= hit.base + (hit.flank ? 2 : 0) + hit.adjacent && 'Min 1',
	].filter(Boolean).join(' · ');
};

const count = function (units: Kind[], k: Kind) {
	return units.filter(u => u === k).length;
};
const art = function (kind: Kind, owner: Owner = 0) {
	return html`<canvas
		class="sprite"
		data-kind=${kind}
		data-color=${colors[owner]}
		width="120"
		height="96"
	></canvas>`;
};
const line = function (p: Planet, space: boolean) {
	const units = p.roster.filter(k => (stats[k].theater === 'space') === space);
	return html`<div class="wing">
		<div class="eyebrow">
			${icon(space ? 'ship' : 'mech')}${space ? 'Orbital fleet' : 'Ground forces'}<b>${units.length}</b>
		</div>
		<div class="composition">
			${units.length ? kinds.filter(k => units.includes(k)).map(k => html`<span>${art(k, p.owner)}${count(units, k)}× ${stats[k].name}</span>`) : html`<i>Undefended</i>`}
		</div>
	</div>`;
};
const roster = function (p: Planet) {
	return html`<div class="roster">${line(p, true)}${line(p, false)}</div>`;
};

export const hud = function (root: HTMLElement, s: Session) {
	const { c, planet: p, battle: b, unit: u, origin, modal } = s;
	const ally = p.owner === 0;
	const button = buttonsFor(s);
	const menu = button('menu', '', 'menu', 'square');
	const help = button('help', '?', undefined, 'square help');
	const owned = c.planets.filter(t => t.owner === 0);
	const next = button('end', 'End turn', 'next', 'end', !s.ready || !!origin);
	const status = b
		? html`<div class="title">
					${icon(b.theater === 'space' ? 'ship' : 'mech')} ${b.theater === 'space' ? 'Orbit' : 'Surface'} ·
					${p.name}
				</div>
				<div class="round">Round ${b.round}/${roundLimit}</div>
				${button('auto', 'Auto', undefined, '', b.winner !== null)}`
		: html`<div class="stat turn"><small>Turn</small> ${c.round}</div>
				<div class="stat teal">${icon('world')} ${owned.length}<small>/${c.size}</small></div>
				<div class="stat gold">${icon('money')} ${c.credits[0]}<small>+${income(c, 0)}</small></div>
				<div class="stat">${icon('order')} ${c.active === 0 ? c.orders : '–'}<small>${c.orders === 1 && c.active === 0 ? 'Order' : 'Orders'}</small></div>`;
	const source = s.invasionSource;
	const neighbors = owned.filter(a => a.links.includes(p.id));
	const attackLabel = function () {
		if (source) return 'Invade';
		if (!neighbors.length) return 'No route';
		if (!c.orders) return 'No orders';
		return neighbors.every(a => a.spent) ? 'Moved' : 'Need fleet';
	};
	const invade = attackLabel();
	const needFleet = !ally && !origin && invade === 'Need fleet';
	const launchable = s.ready && !p.spent && c.orders > 0;
	const title = html`<div class="planet">
		<div>
			<h1>${p.name}</h1>
			${banner(p.owner)}
		</div>
		<div class="output">
			<small>${p.biome}</small><span class="gold">${icon('money')} +${p.income} / turn</span>
		</div>
	</div>`;
	const actions = origin
		? html`${button('cancel', 'Cancel', 'back')}${button('deploy', 'Load fleet', 'ship', 'primary')}`
		: ally
			? html`${button('build', 'Build', 'build', '', !s.ready)}
				${button('route', p.spent ? 'Moved' : !c.orders ? 'No orders' : !p.roster.length ? 'No units' : 'Set course', 'go', 'primary', !launchable || !p.roster.length)}`
			: html`${button('home', 'Home', 'back')}${button('attack', invade, 'go', 'primary', !source || !c.orders || !s.ready)}`;
	const defense = html`<span class="defense"
		>${icon('ship')}${p.roster.filter(k => stats[k].theater === 'space').length}
		${icon('mech')}${p.roster.filter(k => stats[k].theater === 'ground').length}</span
	>`;
	const mapPanel = html`${hero}${title}${roster(p)}
		${needFleet ? html`<div class="need">Build a ship and a mech on one linked world.</div>` : nothing}
		${origin ? html`<div class="route">${origin.name} → ${p.name} ${defense}${button('prev', '‹')}${button('next', '›')}</div>` : nothing}
		<div class="actions">${actions}</div>`;
	const incoming = s.lastHit?.target.side === s.side;
	const damageReport = function () {
		if (!s.lastHit || !b) return nothing;
		const { target, shot } = s.lastHit;
		const hp = b.units[target.id]?.hp;
		return html`<span class="damage ${incoming ? '' : 'dealt'}">
			<strong>${incoming ? 'Your' : 'Enemy'} ${stats[target.kind].name} −${shot.damage} ·
				${hp ? hp + ' HP left' : 'Destroyed'}</strong>
			${breakdown(shot, b.theater === 'space')}</span>`;
	};
	const tactic = function () {
		if (!b || !s.war) return nothing;
		const player = s.side === 0;
		const visible = s.anim && !s.anim.impact ? s.anim.before : b;
		const other = player ? p.owner : c.active;
		const space = b.theater === 'space';
		const plan = s.plan;
		const foe = plan?.type === 'fire' ? b.units[plan.target] : null;
		const hit = foe && u ? shot(b, u, foe) : null;
		const actor = s.anim?.action;
		const enemy = b.turn !== s.side;
		const activeUnit = function () {
			if (actor && actor.type !== 'end') return visible.units[actor.id];
			if (!enemy) return u;
			return visible.units.find(v => v.side === b.turn && v.hp && !v.done)
				?? (incoming ? s.lastHit?.attacker : visible.units.find(v => v.side === b.turn && v.hp));
		};
		const unit = activeUnit();
		const profile = unit ? stats[unit.kind] : null;
		const hint = function () {
			if (actor?.type === 'fire') {
				if (s.anim?.impact) return damageReport();
				return enemy ? 'Incoming fire' : 'Weapons firing…';
			}
			if (incoming && !plan) return damageReport();
			if (enemy) return faction[other] + ' is moving';
			if (actor) return actor.type === 'guard' ? 'Guard raised · Blocks 2 damage' : 'Maneuvering…';
			if (!u) return 'End turn to continue';
			if (plan) {
				const preview = act(b, plan);
				const moved = preview.units[u.id];
				const risk = returnFire(preview, u.id);
				const attack = hit && foe ? breakdown(hit, space) + ' → ' + stats[foe.kind].name
					: moved && preview.units.some(v => shot(preview, moved, v))
						? 'Gold numbers show damage' : 'No target in range';
				return html`${attack}
					${risk ? html`<span class="risk ${risk.hit.damage >= u.hp ? 'lethal' : ''}">
						Risk · ${risk.count === 1 ? stats[risk.kind].name : risk.count + ' foes'} · Max hit ${risk.hit.damage}${risk.hit.flank ? ' (rear)' : ''}
					</span>` : html`<span class="risk clear">${preview.winner === s.side ? 'Finishing shot' : 'No return fire in reach'}</span>`}`;
			}
			if (u.moved) return 'Select a target or guard';
			if (b.round === 1 && b.units.some(v => v.side !== s.side && v.hp && v.guard))
				return 'Guard blocks 2 damage until the defenders’ turn';
			return space ? 'Move or pivot · Gold arcs fire at full power' : 'Rocks block 2 at range · Scouts deal +1 up close';
		};
		return html`<div class="battle-head">
				<div class="eyebrow">
					${player ? 'Attack' : 'Defend'} · ${p.name}<b
						>${survivors(visible, s.side).length} vs ${survivors(visible, player ? 1 : 0).length}</b
					>
				</div>
				${banner(other)}
				<h1>${enemy ? 'Enemy turn' : 'Your turn'}</h1>
				<p>
					${space ? 'Move to a blue hex or pivot in place. Turn your flank toward the enemy to fire a broadside.' : 'Use rock cover to block 2 damage at range. Mechs face their shots. Scouts hit harder up close.'}
				</p>
			</div>
			${
				unit && profile
					? html`<div class="active-unit">
							${art(unit.kind, unit.side === s.side ? 0 : other)}
							<div>
								<strong>${profile.name} · ${unit.hp}/${profile.hp} HP</strong>
								<small>Move ${profile.move} · Range ${profile.range} · Power ${profile.power}</small>
							</div>
							${button('cycle', '›', undefined, 'square', !s.ready)}
						</div>`
					: nothing
			}
			<div class="hint">${hint()}</div>
			<div class="actions tactics">
				${
					plan
						? html`${button('cancel', 'Cancel', 'back')}${button('apply', hit ? 'Fire · ' + hit.damage + ' dmg' : plan.type === 'move' ? 'Move' : 'Pivot', 'go', 'primary')}`
						: html`${button('left', '↶', undefined, 'turner', !s.ready || !u || u.moved)}${button('right', '↷', undefined, 'turner', !s.ready || !u || u.moved)}
							${button('guard', 'Guard', 'guard', '', !s.ready || !u)}${next}`
				}
			</div>`;
	};
	const close = button('close', '', 'close', 'square close');
	const money = html`<span class="gold">${icon('money')} ${c.credits[0]}</span>`;
	const dialog = function () {
		switch (modal) {
			case 'build':
				return html`<h2>${p.name} · Build ${money}</h2>
					${close}
					<p>Income +${income(c, 0)} per turn. Build up to four ships and four mechs, even after launch. Pair a Cruiser or Titan with another unit in its battle to start on Guard when defending.</p>
					${kinds.map(k => {
						const profile = stats[k];
						return button(
							'buy' + k,
							html`${art(k)}
								<div>
									${profile.name} ×${count(p.roster, k)}<small
										>${profile.hp} HP · Move ${profile.move} · Range ${profile.range} · Pwr ${profile.power}</small
									>
								</div>
								<span class="gold">${icon('money')}${cost[k]}</span>`,
							undefined,
							'purchase',
							!canBuy(c, p.id, k),
						);
					})}
					${button('cancel', 'Done', 'back')}`;
			case 'deploy': {
				if (!origin) return nothing;
				const cargo = s.cargo;
				const error = routeError(c, origin.id, p.id, cargo);
				const units = kinds.filter(k => p.roster.includes(k));
				const defenders = units.map(k => count(p.roster, k) + '× ' + stats[k].name).join(' · ');
				const guarded = units.filter(k => startsGuarded(k, p.roster));
				const formation = function (theater: Theater) {
					const wing = cargo.filter(k => stats[k].theater === theater);
					const first = wing[0];
					if (!first) return nothing;
					const mixed = wing.some(k => k !== first);
					const { units } = createBattle(theater, wing, [], battleSeed(c, origin, p));
					const label = html`<span class="slots">
						${units.map(u => html`<span style="grid-row:${u.r + 2};grid-column:${2 * u.q + u.r + 7}">${u.kind.charAt(0)}</span>`)}
					</span><span>${stats[first].name}<small>Leads</small></span>`;
					return mixed ? button('lead' + theater, html`${label}<b>⇄</b>`, undefined, 'lead')
						: html`<div class="lead">${label}</div>`;
				};
				return html`<h2>${origin.name} → ${p.name}</h2>
					${close}
					<div class="tally">${banner(p.owner)} ${defense}</div>
					<p>${defenders || 'Undefended'}
						${!ally && guarded.length ? html`<br>${guarded.map(k => stats[k].name).join(' · ')} on Guard (−2) until their turn.` : nothing}</p>
					${kinds
						.filter(k => origin.roster.includes(k))
						.map(
							k =>
								html`<div class="load">
									${art(k)}
									<div>${stats[k].name}<small>Stay · ${count(origin.roster, k) - count(cargo, k)}</small></div>
									${button('minus' + k, '', 'minus', 'square', !cargo.includes(k))}<strong
										>${count(cargo, k)}</strong
									>
									${button('plus' + k, '', 'plus', 'square', count(cargo, k) >= count(origin.roster, k))}
								</div>`,
						)}
					${!ally && !error && cargo.length > 2 ? html`<div class="formation">
						<small>Formation · Lead starts closer →</small>
						<div class="pair">${formation('space')}${formation('ground')}</div>
					</div>` : nothing}
					<p>1 order · ${origin.name} and ${p.name}${ally ? '' : ' (if taken)'} must wait until next turn to launch again.</p>
					${error || cargo.length === origin.roster.length ? html`<p class="gold">${error ?? origin.name + ' undefended · Can still build'}</p>` : nothing}
					${button('send', ally ? 'Transfer' : 'Launch invasion', 'go', 'primary', !!error)}${button('cancel', 'Back')}`;
			}
			case 'end':
				return html`<h2>End turn?</h2>
					${!b && owned.every(a => a.spent) ? html`<p>All ports have moved. You can still build.</p>` : nothing}
					${!b && owned.some(a => !a.roster.length) ? html`<p class="gold">Undefended · ${owned.filter(a => !a.roster.length).map(a => a.name).join(', ')}</p>` : nothing}
					<p>
						${b ? 'Unused units will guard until your next turn.' : c.orders + ' unused order' + (c.orders === 1 ? '' : 's') + ' will expire. Credits carry over.'}
					</p>
					${button('pass', 'End turn', 'next', 'primary')}${button('cancel', 'Cancel')}`;
			case 'auto':
				return html`<h2>Delegate battle?</h2>
					<p>Your officers will finish this ${b?.theater} battle. Losses are permanent.</p>
					${button('resolve', 'Auto battle', 'next', 'primary')}${button('cancel', 'Cancel')}`;
			case 'result': {
				if (!b) return nothing;
				const win = b.winner === s.side;
				const land = b.theater === 'space' && b.winner === 0 && p.roster.some(k => stats[k].theater === 'ground');
				const alive = survivors(b, s.side);
				const lost = b.units.filter(v => v.side === s.side && !v.hp).length;
				const kills = b.units.filter(v => v.side !== s.side && !v.hp).length;
				const timedOut = b.winner === 1 && b.units.some(v => v.side === 0 && v.hp);
				const home = s.war && c.planets[s.war.from];
				return html`<small>${p.name} · Round ${b.round}${s.war?.delegated ? ' · Auto' : ''}</small>
					<h2>${win ? 'Victory' : 'Defeat'} in ${b.theater === 'space' ? 'orbit' : 'battle'}</h2>
					${alive.length ? html`<div class="survivors">${alive.map(k => art(k))}</div>` : nothing}
					${incoming ? damageReport() : nothing}
					<p>Your units · ${alive.length} survived · ${lost} lost<br>Enemy losses · ${kills}</p>
					${lost ? html`<p class="gold">${lossReport(b, s.side)}</p>` : nothing}
					${timedOut ? html`<p class="gold">The defenders held for ${roundLimit} rounds. Surviving attackers withdraw.</p>` : nothing}
					${home && !win && s.side === 0 && b.theater === 'space'
						? html`<p>Your mechs return to ${home.name} without landing.</p>` : nothing}
					<p>
						${land ? (s.side === 0 ? 'Orbit secured. The garrison still holds the surface.' : 'Orbit lost. Your mechs must hold the surface.') : b.winner === 1 ? 'The defenders held ' + p.name + '.' : p.name + ' falls to the ' + faction[c.active] + '.'}
					</p>
					${button('settle', land ? (s.side === 0 ? 'Land mechs' : 'Defend surface') : 'Return to map', 'go', 'primary')}`;
			}
			default:
				return campaignMenu(s);
		}
	};
	const goal = c.round === 1 && !c.log.length && !b && !origin && ally && s.camera.zoom === 1;
	const hints = function () {
		if (s.mode === 'pad') return b
			? 'D-pad Aim    A Select    X Actions    B Back    LB RB Cycle'
			: 'A Select    X Actions    B Back    LT RT Zoom    Y End turn';
		if (s.mode === 'keys') return 'Arrows Navigate    Enter Select    Tab Actions    Esc Back    E End turn';
		if (b) return 'Select a unit or hex  ·  Tap again to confirm';
		return goal
			? 'Conquer all ' + c.size + ' worlds   ·   Drag to pan   ·   Scroll to zoom'
			: 'Drag to pan   ·   Scroll to zoom   ·   Select a planet';
	};
	const captures = c.captures ?? [];
	const briefing = !b && s.ready && captures.length > 0
		? html`<div class="dispatch">
			${([1, 2] as const).map(rival => {
				const names = captures.filter(v => v.rival === rival).map(v => c.planets[v.world]?.name);
				return names.length ? html`<span><b style="color:${colors[rival]}">${rival === 1 ? 'Pact' : 'Crown'} took</b> ${names.join(', ')}</span>` : nothing;
			})}
		</div>` : nothing;
	const board = c.winner !== null
		? html`<header class="outcome">${brand}${banner(c.winner)}<strong>${c.size} / ${c.size} worlds</strong></header>
			<div id="view" class="united"></div>`
		: html`<header class=${b ? 'combat' : ''}>
				${brand}${status}
				<div class="tools">${!b ? next : nothing}${help}${menu}</div>
			</header>
			<div id="view" class=${b ? 'combat' : ''}>${briefing}</div>
			${!b ? html`<nav>${button('minus', '', 'minus', 'square')}${button('center', '', 'center', 'square')}${button('plus', '', 'plus', 'square')}${goal ? html`<span class="goal">Take all ${c.size} worlds</span>` : nothing}${needFleet ? html`<span class="need">Build ship + mech<br>on a linked world</span>` : nothing}${button('log', 'Log', 'log')}</nav>` : nothing}
			<div class="bindings">${hints()}</div>
			<aside style="--owner:${colors[p.owner]}" class=${b ? 'combat' : ''}>${b ? tactic() : mapPanel}</aside>`;
	const screen = modal === 'title' ? 'splash' : modal;
	render(
		html`${s.onTitle ? nothing : board}
			${screen ? html`<div class="veil ${screen === 'splash' || screen === 'finish' ? 'clear' : ''}">
				${keyed(screen, html`<section class=${screen}>${dialog()}</section>`)}
			</div>` : nothing}
			${s.toast ? html`<div class="toast">${s.toast}</div>` : nothing}
			${!s.saved ? html`<div class="unsaved">${s.changedElsewhere ? 'Save changed elsewhere · Not saving' : 'Autosave unavailable'}</div>` : nothing}`,
		root,
	);
	for (const canvas of root.querySelectorAll<HTMLCanvasElement>('.vista')) {
		if (canvas.dataset['id'] === p.name + p.biome) continue;
		canvas.dataset['id'] = p.name + p.biome;
		const ctx = canvas.getContext('2d');
		if (ctx) {
			panorama(ctx, p);
			if (canvas.closest('.finish') && c.winner !== null) {
				drawUnit(ctx, 'cruiser', colors[c.winner], 86, 40, 69, -0.26, 2);
				drawUnit(ctx, 'frigate', colors[c.winner], 44, 21, 35, -0.26, 2);
				drawUnit(ctx, 'frigate', colors[c.winner], 136, 55, 42, -0.26, 2);
			}
		}
	}
	for (const canvas of root.querySelectorAll<HTMLCanvasElement>('.sprite')) {
		const k = kinds.find(k => k === canvas.dataset['kind']);
		const color = canvas.dataset['color'] ?? colors[0];
		if (!k || canvas.dataset['id'] === k + color) continue;
		canvas.dataset['id'] = k + color;
		const ctx = canvas.getContext('2d');
		if (!ctx) continue;
		ctx.clearRect(0, 0, 120, 96);
		drawUnit(
			ctx,
			k,
			color,
			60,
			48,
			stats[k].theater === 'space' ? 105 : 88,
			stats[k].theater === 'space' ? -0.51 : 0.65,
			1,
		);
	}
	s.dirty = false;
};
