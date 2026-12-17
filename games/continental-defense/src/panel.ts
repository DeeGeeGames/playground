import { html, svg } from 'lit-html';
import boundaries from './boundaries.json';
import { names, neighbors, type Country } from './europe';
import {
	canLiberate, counterattack, defense, destinations, duration, held, maxDefense, minimumHeld,
	reservePower, type Attack, type Game, type Report,
} from './game';
import { icon, insignia } from './symbols';

export type Menu = 'orders' | 'help' | 'history' | 'result' | 'counter';
export type Device = 'keys' | 'pad' | 'touch';

const turnNumber = function (n: number) { return String(n).padStart(2, '0'); };

export const tools = function (sound: boolean, zoom: number) {
	return html`
		<div class="brand">${insignia}<h1>Continental<br><span>Defense</span></h1></div>
		<nav class="tools">
			<button title="Toggle sound" data-action="sound">${icon(sound ? 'sound' : 'muted')}</button>
			<button title="How to play (H)" data-action="help">${icon('help', 22)}</button>
			<button title="Menu (Esc)" data-action="orders">${icon('menu', 22)}</button>
		</nav>
		<div class="legend">
			<span>${icon('objective', 15)} Objective</span>
			<span>${icon('reserve', 17)} Reserve</span>
			<span>${icon('alien', 17)} Infested</span>
		</div>
		<nav class="zoom">
			<button title="Zoom out" ?disabled=${zoom <= 1} data-action="out">${icon('minus')}</button>
			<button title="Fit map" data-action="center">${icon('center')}</button>
			<button title="Zoom in" ?disabled=${zoom >= 4} data-action="in">${icon('plus')}</button>
		</nav>
	`;
};

const objective = function ({ mission }: Game) {
	return html`Hold ${names[mission.protect[0]]} &amp; ${names[mission.protect[1]]}`;
};

const status = function (game: Game) {
	return html`
		<header>
			<div class="stats">
				<div>Turn <b>${turnNumber(game.turn)}</b> <span>/ ${duration}</span></div>
				<div class="supplies" title="Spend one supply to add one defense. Gain one each turn.">
					${icon('cube', 23)} <b>${game.supplies}</b> ${game.supplies === 1 ? 'Supply' : 'Supplies'} <small>+1/turn</small>
				</div>
			</div>
			<div class="progress">${Array.from({ length: duration }, (_, i) => html`<i class=${i < game.turn ? 'lit' : ''}></i>`)}</div>
			<div class="mission">
				${icon('objective', 21)}
				<div><strong>${objective(game)}</strong>
					<span class=${held(game) <= minimumHeld + 1 ? 'risk' : ''}>${held(game)} held · ${minimumHeld} needed</span>
				</div>
			</div>
		</header>`;
};

const counterHint = function (game: Game, attack: Attack) {
	if (!canLiberate(game, attack.from)) return '';
	const stationed = game.reserve === attack.to;
	if (!stationed && !destinations(game).includes(attack.to)) return '';
	const needed = attack.power + 1 - (game.levels[attack.to] ?? 1) - reservePower;
	if (needed > game.supplies) return '';
	const orders = [stationed ? '' : 'Send reserve', needed > 0 ? `Fortify +${needed}` : ''].filter(Boolean);
	return html`<small class="counter-hint">${icon('reserve', 13)}
		${orders.length ? `${orders.join(' + ')} to counterattack` : 'Counterattack ready · Choose at turn end'}
	</small>`;
};

const intelligence = function (game: Game) {
	const first = game.attacks.find(attack => attack.followUp);
	if (!first?.followUp) {
		return game.gathering ? html`<button class="intel" data-country=${game.gathering}>
			<strong>Next turn</strong> Aliens massing in ${names[game.gathering]}
		</button>` : '';
	}
	const next = first.followUp;
	const stopped = defense(game, first.to) >= first.power;
	return html`<button class="offensive ${stopped ? 'stopped' : ''}" data-country=${next.to}>
		<span class="forecast-title">${stopped ? 'Offensive stalled · 1 fewer attack next turn' : 'Enemy offensive · Next turn'}</span>
		<span class="forecast-route">
			${stopped ? names[first.to] : `If ${names[first.to]} falls`} ${icon('arrow', 18)}
			<strong>${names[next.to]}</strong>
			<span class="power">${icon('alien', 16)} ${next.power}</span>
		</span>
	</button>`;
};

const threats = function (game: Game, selected: Country) {
	return html`<section class="threats">
		<h3>${icon('signal', 19)} Incoming attacks
			<button title="Battle history (L)" data-action="history">${icon('history', 18)} Log</button>
		</h3>
		${game.attacks.map(function (attack) {
			const strength = defense(game, attack.to);
			const safe = attack.power <= strength;
			return html`<button class="attack ${selected === attack.to ? 'active' : ''} ${safe ? 'safe' : ''}"
				data-country=${attack.to} title=${safe ? 'Attack covered' : `Needs +${attack.power - strength} defense`}>
				<span class="power">${icon('alien', 17)} ${attack.power}</span>
				<span>${names[attack.from]}</span>
				${icon('arrow', 17)}
				<strong>${names[attack.to]}</strong>
				<span class="power">${icon('shield', 17)} ${strength}</span>
				${counterHint(game, attack)}
			</button>`;
		})}
		${intelligence(game)}
	</section>`;
};

const hint = function (device: Device, key: string, pad: string) {
	return device === 'touch' ? '' : html`<kbd>${device === 'pad' ? pad : key}</kbd>`;
};

const selection = function (game: Game, id: Country, moving: boolean, device: Device) {
	const enemy = game.infested.includes(id);
	const level = game.levels[id] ?? 1;
	const attack = game.attacks.find(a => a.to === id);
	const shortfall = (attack?.power ?? 0) - defense(game, id);
	const protectedSite = game.mission.protect.includes(id);
	const { viewBox, path } = boundaries[id];
	const reserve = game.reserve;
	const options = destinations(game);
	const reachable = options.includes(id);
	const reserveLabel = !reserve ? 'Reserve lost' : game.moved ? 'Reserve moved' : moving ?
		'Confirm move' : reachable ? 'Send reserve here' : 'Move reserve';
	const reserveHint = reserve ? `${reachable ? 'From' : 'In'} ${names[reserve]} · +${reservePower} defense` : 'No retreat route';
	const exposed = neighbors(id).filter(country => !game.infested.includes(country));

	return html`<section class="selection">
		<div class="country">
			<svg class="silhouette" viewBox=${viewBox}>${svg`<path d=${path} fill-rule="evenodd"/>`}</svg>
			<div class="eyebrow">${moving ? 'Select a destination' : enemy ? 'Infested' : protectedSite ? 'Objective' : 'Selected country'}</div>
			<h2 class=${id === 'BA' ? 'long' : ''}>${names[id]}</h2>
			${enemy ? html`<div class="exposed">${exposed.length ? 'Can spread to ' + exposed.map(c => names[c]).join(', ') : 'No friendly neighbors'}</div>`
				: html`<div class="standing">
					${icon('shield', 17)} <b>${defense(game, id)} defense</b>
					${game.reserve === id ? html`<span>+${reservePower} included</span>` : ''}
					${attack ? html`<strong class=${shortfall > 0 ? 'risk' : 'secure'}>${shortfall > 0 ? `Needs +${shortfall}` : 'Covered'}</strong>` : ''}
				</div>`}
		</div>
		<div class="actions">
			${moving ? html`<button data-action="cancel">${icon('cancel')} Cancel move ${hint(device, 'Esc', 'B')}</button>` :
				html`<button data-action="build" ?disabled=${enemy || level >= maxDefense || game.supplies === 0}>
					${icon('build', 24)}
					<span>${level >= maxDefense && !enemy ? 'Max defense' : 'Fortify +1'}</span>
					<span class="cost">${icon('cube', 16)} 1</span>
					${hint(device, 'F', 'A')}
				</button>`}
			<button data-action="move" ?disabled=${!options.length || (moving && !reachable)}>
				${icon('reserve', 24)}
				<span>${reserveLabel}<small>${reserveHint}</small></span>
				${hint(device, 'M', 'X')}
			</button>
		</div>
	</section>`;
};

export const panel = function (game: Game, id: Country, moving: boolean, device: Device, canUndo: boolean) {
	return html`
		${status(game)}
		${threats(game, id)}
		${selection(game, id, moving, device)}
		<footer>
			<button title="Undo order (U)" data-action="undo" ?disabled=${!canUndo || moving}>${icon('undo', 22)}</button>
			<button class="end" data-action="end" ?disabled=${moving}>
				${icon('next', 22)} End turn ${hint(device, 'Space', 'Y')}
			</button>
		</footer>`;
};

const consequences = function (hit: Report) {
	const stopped = hit.power <= hit.defense;
	return html`
		${hit.followUp ? html`<span class=${stopped ? 'secure' : 'risk'}>
			${stopped ? 'Offensive stalled · 1 fewer attack' : `Offensive advances on ${names[hit.followUp.to]}`}
		</span>` : ''}
		${hit.liberated ? html`<span class="secure">${names[hit.from]} liberated</span>` : ''}`;
};

export const summary = function (hits: readonly Report[]) {
	return hits.map(hit => html`<span class=${hit.power <= hit.defense ? 'secure' : 'risk'}>
		${names[hit.to]} ${hit.power <= hit.defense ? 'held' : 'fell'}
	</span>${consequences(hit)}`);
};

const history = function (game: Game) {
	return html`
		<h2>Battle log</h2>
		${game.reports.length ? game.reports.map((report, i) => html`
			<h3>Turn ${turnNumber(i + 1)}</h3>
			${report.map(hit => html`<p>${names[hit.from]} (${hit.power}) → ${names[hit.to]} (${hit.defense})
				<strong class=${hit.power <= hit.defense ? 'secure' : 'risk'}>${hit.power <= hit.defense ? 'Held' : 'Fell'}</strong>
				${consequences(hit)}</p>`)}
		`).reverse() : html`<p>End your first turn to see battle results.</p>`}`;
};

const manual = function (game: Game, device: Device) {
	return html`
		<h2>How to play</h2>
		<p>${objective(game)} and keep at least ${minimumHeld} countries through turn ${duration}.</p>
		<h3>${icon('alien')} Stop the spread</h3>
		<p>Select an attack to inspect its target. Match or beat the red attack number with the country's shield. All attacks resolve together. Fallen countries can attack across land borders.</p>
		<h3>${icon('signal')} Break an offensive</h3>
		<p>A dashed arrow shows where the aliens will strike next turn if the first country falls. Hold it and face one fewer attack next turn.</p>
		<h3>${icon('build')} Build a defense</h3>
		<p>Fortify adds 1 permanent defense for 1 supply, up to ${maxDefense} defense. You earn 1 supply each turn. Save unused supplies for later.</p>
		<h3>${icon('reserve')} Send the reserve</h3>
		<p>Your reserve adds ${reservePower} defense wherever it stands. Select a friendly neighbor to send it there for free, once per turn. If overrun, it retreats to an allied neighbor or is lost.</p>
		<h3>${icon('next')} Counterattack</h3>
		<p>Win by at least 1 with the reserve present. At turn end you can send it into the attacking country, restoring that country to 1 base defense. You can do this once per mission. The three starting infestations are permanent.</p>
		<h3>Controls</h3>
		<p>${device === 'pad' ? 'D-pad or left stick selects · LB/RB cycle targets · A fortifies or confirms · X moves reserve · B undoes · Y ends turn · triggers zoom · Start opens menu' :
			device === 'touch' ? 'Tap a country or attack to select it. Drag to pan and pinch to zoom. Tap the curved arrow to undo an order.' :
			'Arrows or WASD select · Q/E cycle targets · F fortifies · M moves reserve · U undoes · Space ends turn · Enter confirms · Drag to pan · Scroll to zoom · Esc opens menu'}</p>`;
};

export const dialog = function (menu: Menu, game: Game, device: Device, fullscreenLabel?: string) {
	const attack = menu === 'counter' ? counterattack(game) : undefined;
	if (attack) return html`<div class="scrim"><section class="dialog counter">
		<div class="dialog-copy">
			<div class="eyebrow">Turn ${turnNumber(game.turn)} · Once per mission</div>
			<h2>Counterattack?</h2>
			<div class="counter-route">${icon('reserve')} ${names[attack.to]} ${icon('arrow')} ${names[attack.from]}</div>
			<p>${names[attack.to]} holds ${defense(game, attack.to)}–${attack.power}. If the reserve advances,
				${names[attack.from]} regains 1 base defense and ${names[attack.to]} loses the reserve’s +${reservePower} bonus.</p>
		</div>
		<div class="menu-actions">
			<button class="end" data-action="counterattack">Retake ${names[attack.from]}</button>
			<button data-action="hold">Hold position</button>
			<button data-action="close">Back to orders</button>
		</div>
	</section></div>`;
	const won = game.result === 'won';
	const lost = game.mission.protect.filter(id => game.infested.includes(id));
	const end = menu === 'result';
	return html`<div class="scrim"><section class="dialog">
		<div class="dialog-copy">
			${menu === 'help' ? manual(game, device) : menu === 'history' ? history(game) : end ? html`
				<div class="eyebrow">Turn ${game.turn} · ${held(game)} countries held</div>
				<h2 class=${won ? 'secure' : 'risk'}>${won ? 'Line held' : 'Defense collapsed'}</h2>
				<p>${won ? `${game.mission.protect.map(id => names[id]).join(' and ')} survived all ${duration} turns.` :
					lost.length ? `${lost.map(id => names[id]).join(' and ')} fell to the infestation.` : `You needed to hold ${minimumHeld} countries.`}</p>
				<div class="results">${summary(game.reports.at(-1) ?? [])}</div>`
				: html`<h2>Continental Defense</h2><p>Turn ${game.turn} of ${duration} · ${objective(game)}</p>`}
		</div>
		<div class="menu-actions">
			${end ? '' : html`<button class="end" data-action="close">${game.result !== 'playing' ? 'Back' : 'Resume'}</button>`}
			${menu === 'orders' ? html`<button data-action="help">How to play</button>` : ''}
			${menu === 'orders' || end ? html`
				<button class=${end ? 'end' : ''} data-action="retry">Retry mission</button>
				<button data-action="new">New mission</button>
				<button data-action="history">Battle log</button>
				${fullscreenLabel ? html`<button data-action="fullscreen">${fullscreenLabel}</button>` : ''}
				<a href="../../">Back to Playground</a>` : ''}
		</div>
	</section></div>`;
};
