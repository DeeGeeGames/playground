import { html, render, nothing, type TemplateResult } from 'lit-html';
import { colors, panorama } from './art';
import { canBuy, cost, faction, income, routeError, type Owner, type Planet } from './campaign';
import { roundLimit, shot, stats, survivors, type Kind } from './combat';
import { drawUnit } from './sprites';
import { kinds, quantity, type Session } from './state';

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
const icon = function (i: Icon) {
	return html`<svg class="icon" viewBox="0 0 24 24">
		<path fill-rule="evenodd" fill="currentColor" d=${glyphs[i]} />
	</svg>`;
};
const brand = html`<div class="brand">
	<svg viewBox="0 0 56 48">
		<path
			fill="#ffb039"
			d="M0 10H17L20 16H7ZM7 19H21L24 25H14ZM15 28H24L26 37ZM56 10H39L36 16H49ZM49 19H35L32 25H42ZM41 28H32L30 37Z"
		/>
		<path fill="#ffeb89" d="M28 0L33 15L42 18L33 21L28 46L23 21L14 18L23 15Z" />
		<path fill="#ff9135" d="M28 0V46L33 21L42 18L33 15Z" /></svg
	><strong>Keelstar</strong>
</div>`;
const banner = function (owner: Owner) {
	return html`<span class="banner" style="color:${colors[owner]}">${icon('flag')}${faction[owner]}</span>`;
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

type Label = string | TemplateResult;
export const hud = function (root: HTMLElement, s: Session) {
	const { c, planet: p, battle: b, unit: u, origin, modal } = s;
	const ally = p.owner === 0;
	const button = function (id: string, label: Label, glyph?: Icon, style = '', disabled = false) {
		return html`<button
			type="button"
			data-id=${id}
			class=${style + (s.usingPad && s.focus === id ? ' focused' : '')}
			?disabled=${disabled}
		>
			${glyph ? icon(glyph) : nothing}${label}
		</button>`;
	};
	const menu = button('menu', '', 'menu', 'square');
	const help = button('help', '?', undefined, 'square help');
	const hero = html`<div class="hero"><canvas width="200" height="88" class="vista"></canvas></div>`;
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
		${!ally && !origin && invade === 'Need fleet' ? html`<div class="need">Build a ship and a mech on one linked world.</div>` : nothing}
		${origin ? html`<div class="route">${origin.name} → ${p.name} ${defense}${button('prev', '‹')}${button('next', '›')}</div>` : nothing}
		<div class="actions">${actions}</div>`;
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
		const unit = actor && actor.type !== 'end' ? visible.units[actor.id] : u;
		const profile = unit ? stats[unit.kind] : null;
		const enemy = b.turn !== s.side;
		const hint = function () {
			if (actor?.type === 'fire') return 'Weapons firing…';
			if (enemy) return faction[other] + ' is moving';
			if (!u) return 'End turn to continue';
			if (hit && foe) {
				const weapon = hit.broadside ? 'Broadside' : space ? 'Bow / aft' : 'Cannon';
				const flank = hit.flank ? ' · Rear +2' : '';
				const armor = hit.armor ? ' · Armor −' + hit.armor : '';
				return weapon + flank + armor + ' → ' + stats[foe.kind].name;
			}
			if (plan) return 'Gold numbers preview your damage';
			if (u.moved) return 'Select a target or guard';
			return space ? 'Blue hexes move · Gold arcs fire broadsides' : 'Blue hexes move · Rocks block 2 at range';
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
					${space ? 'Turn your flank toward the enemy. Gold arcs deal full damage.' : 'Use rock cover to block 2 damage at range. Scouts hit harder up close.'}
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
			case 'menu':
				return html`${brand}
					<p>
						${s.saved ? 'Campaign autosaved' : 'Storage unavailable · progress is temporary'} · ${c.difficulty} ·
						${c.size} worlds
					</p>
					${button('resume', 'Resume', 'go', 'primary')}${button('help', 'Field manual', 'log')}${button('new', 'New campaign', 'world')}
					${s.mode === 'pad' && !navigator.userActivation?.hasBeenActive ? html`<p>Some browsers need a tap or key press for audio and fullscreen.</p>` : nothing}
					<div class="pair">
						${button('music', 'Music ' + ['off', '1', '2', '3'][s.music])}${button('sound', 'FX ' + ['off', '1', '2', '3'][s.sound])}
					</div>
					${button('fast', 'Battle speed · ' + (s.fast ? 'Fast' : 'Standard'))}
					${document.fullscreenEnabled ? button('fullscreen', document.fullscreenElement ? 'Windowed' : 'Fullscreen', 'center') : nothing}
					${button('exit', 'Playground', 'back')}`;
			case 'new':
				return html`<h2>New campaign</h2>
					<p>Lead the Sol Accord. Capture every planet before the Ember Pact or Violet Crown does.</p>
					<small>Galaxy size</small>
					<div class="pair">
						${[9, 12, 15].map(n => button('size' + n, n + ' worlds', undefined, s.size === n ? 'choice' : ''))}
					</div>
					<small>Difficulty</small>
					<div class="pair">
						${['cadet', 'captain', 'admiral'].map(d => button(d, d, undefined, s.difficulty === d ? 'choice' : ''))}
					</div>
					<p>
						${s.difficulty === 'captain' ? 'Equal income for all forces.' : s.difficulty === 'cadet' ? 'You earn 2 extra credits per turn.' : 'Each rival earns 2 extra credits per turn.'}
					</p>
					<p class="gold">Starting replaces your current campaign.</p>
					${button('start', 'Start campaign', 'go', 'primary')}${button('cancel', 'Cancel')}`;
			case 'help':
				return html`<h2>Field manual</h2>
					${close}
					<h3>Take every world</h3>
					<p>
						You command the teal Sol Accord. Select your planet and set course for a linked world. Load a ship and a
						mech to invade. Leave defenders behind or build replacements.
					</p>
					<p>
						Each departure costs one order. Both ports are spent after a transfer or conquest. Begin each turn with
						two orders plus one per four worlds. Build up to four ships and four mechs per planet. Income includes a
						4 credit stipend.
					</p>
					<h3>Break orbit, then land</h3>
					<p>
						Tap a unit, then a blue hex to move or ↶ ↷ to pivot 60°. Check the preview and confirm. Attack once or
						guard to block 2 damage. Ending your turn guards all unused units. Defenders hold after ${roundLimit}
						rounds.
					</p>
					<p>
						Fire into gold broadside arcs for full power. Bow and stern guns hit at half power. A rear hit adds 2
						damage. Mechs face their shots. Rock cover (◆) blocks 2 damage beyond one hex. Scouts get +1 up close.
						Survivors repair after battle.
					</p>
					<h3>Controls</h3>
					<p>Drag or pinch to explore. Tap twice to confirm a target. Use +/− or scroll to zoom.</p>
					<p>
						D-pad or arrows to navigate, A / Enter to select, B / Esc to cancel, X / Tab for actions, Y / E to end
						turn, bumpers / Q R to cycle. Right stick pans, triggers zoom. Start / P opens the menu. Use up and down
						to scroll this manual.
					</p>
					${button('cancel', 'Return', 'back')}`;
			case 'log':
				return html`<h2>Campaign log</h2>
					${close}
					${([0, 1, 2, -1] as const).map(f => html`<div class="tally">${banner(f)}<strong>${quantity(c.planets.filter(a => a.owner === f).length, 'world')}</strong></div>`)}
					<h3>Turn ${c.round} · ${c.difficulty}</h3>
					${c.log.length ? c.log.map(l => html`<p>${l}</p>`) : html`<p>The galaxy is divided. Take all ${c.size} worlds for the Sol Accord.</p>`}
					${button('cancel', 'Return', 'back')}`;
			case 'build':
				return html`<h2>${p.name} · Build ${money}</h2>
					${close}
					<p>Build instantly. Limit of four per theater.</p>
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
				const error = routeError(c, origin.id, p.id, s.cargo);
				return html`<h2>${origin.name} → ${p.name}</h2>
					${close}
					<div class="tally">${banner(p.owner)} ${defense}</div>
					<p>
						${ally ? 'Transfer to your garrison.' : 'Take a ship and a mech. Units left behind defend ' + origin.name + '.'}
					</p>
					${kinds
						.filter(k => origin.roster.includes(k))
						.map(
							k =>
								html`<div class="load">
									${art(k)}
									<div>${stats[k].name}<small>Stay · ${count(origin.roster, k) - count(s.cargo, k)}</small></div>
									${button('minus' + k, '', 'minus', 'square', !s.cargo.includes(k))}<strong
										>${count(s.cargo, k)}</strong
									>
									${button('plus' + k, '', 'plus', 'square', count(s.cargo, k) >= count(origin.roster, k))}
								</div>`,
						)}
					<p class="gold">
						${error ?? (s.cargo.length === origin.roster.length ? origin.name + ' will be undefended.' : 'Costs one order.')}
					</p>
					${button('send', ally ? 'Transfer' : 'Launch invasion', 'go', 'primary', !!error)}${button('cancel', 'Back')}`;
			}
			case 'end':
				return html`<h2>End turn?</h2>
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
				return html`<small>${p.name} · Round ${b.round}</small>
					<h2>${win ? 'Victory' : 'Defeat'} in ${b.theater === 'space' ? 'orbit' : 'battle'}</h2>
					<div class="survivors">${alive.map(k => art(k))}</div>
					<p>${alive.length} survived · ${lost} destroyed</p>
					<p>
						${land ? (s.side === 0 ? 'Orbit secured. The garrison still holds the surface.' : 'Orbit lost. Your mechs must hold the surface.') : b.winner === 1 ? 'The defenders held ' + p.name + '.' : p.name + ' falls to the ' + faction[c.active] + '.'}
					</p>
					${button('settle', land ? (s.side === 0 ? 'Land mechs' : 'Defend surface') : 'Return to map', 'go', 'primary')}`;
			}
			case 'finish':
				return html`${hero}<small>Turn ${c.round} · ${c.difficulty}</small>
					<h2>${c.winner === 0 ? 'Galaxy united' : 'Empire fallen'}</h2>
					<p>
						The ${faction[c.winner ?? 0]} controls all ${c.size} worlds.
						${c.winner === 0 ? 'From the first launch to the last landing, the stars now fly your colors.' : 'Your fleet has gone silent. Another galaxy awaits.'}
					</p>
					${button('new', 'New campaign', 'world', 'primary')}${button('log', 'Campaign log', 'log')}${button('menu', 'Menu', 'menu')}`;
			case null:
				return nothing;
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
	render(
		html`<header class=${b ? 'combat' : ''}>
				${brand}${status}
				<div class="tools">${!b ? next : nothing}${help}${menu}</div>
			</header>
			<div id="view" class=${b ? 'combat' : ''}></div>
			${!b ? html`<nav>${button('minus', '', 'minus', 'square')}${button('center', '', 'center', 'square')}${button('plus', '', 'plus', 'square')}${goal ? html`<span class="goal">Take all ${c.size} worlds</span>` : nothing}${button('log', 'Log', 'log')}</nav>` : nothing}
			<div class="bindings">${hints()}</div>
			<aside style="--owner:${colors[p.owner]}" class=${b ? 'combat' : ''}>${b ? tactic() : mapPanel}</aside>
			${modal ? html`<div class="veil"><section class=${modal}>${dialog()}</section></div>` : nothing}
			${s.toast ? html`<div class="toast">${s.toast}</div>` : nothing}
			${!s.saved ? html`<div class="unsaved">Autosave unavailable</div>` : nothing} `,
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
