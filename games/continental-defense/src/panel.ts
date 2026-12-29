import { html, svg } from 'lit-html';
import type { Sound } from './campaign';
import { shape } from './map';
import { isLink, locationType, names, type Country } from './geography';
import {
	adjacent, canLiberate, counterattack, defense, destinations, duration, held, maxDefense, resolve,
	reservePower, type Attack, type Game,
} from './game';
import { icon, insignia } from './symbols';

export type Device = 'keys' | 'pad' | 'touch';

export const turnNumber = function (n: number) { return String(n).padStart(2, '0'); };

export const tools = function (sound: Sound, zoom: number, maxZoom: number, device: Device, blocked: boolean) {
	return html`
		<div class="brand">${insignia}<h1>Continental<br><span>Defense</span></h1></div>
		<nav class="tools">
			<button title="Toggle sound" data-action="sound">${icon(sound === 'muted' ? 'muted' : 'sound')}</button>
			<button title="How to play (H)" data-action="help">${icon('help', 22)}</button>
			<button title="Menu (Esc)" data-action="orders">${icon('menu', 22)}</button>
		</nav>
		${blocked ? html`<span class="unlock">Tap or press a key for audio</span>` : ''}
		<div class="legend">
			<span>${icon('objective', 15)} Objective</span>
			<span>${icon('reserve', 17)} Reserve</span>
			<span>${icon('alien', 17)} Infested</span>
		</div>
		${device === 'touch' ? '' : html`<div class="bindings">${device === 'pad'
			? 'LB / RB  Fronts　 B  Undo　 Start  Menu'
			: 'Q / E  Fronts　 U  Undo　 Esc  Menu'}</div>`}
		<nav class="zoom">
			<button title="Zoom out" ?disabled=${zoom <= 1} data-action="out">${icon('minus')}</button>
			<button title="Fit map" data-action="center">${icon('center')}</button>
			<button title="Zoom in" ?disabled=${zoom >= maxZoom} data-action="in">${icon('plus')}</button>
		</nav>
	`;
};

export const objective = function ({ mission }: Game) {
	return html`Hold ${names[mission.protect[0]]} &amp; ${names[mission.protect[1]]}`;
};

const status = function (game: Game, projection: Game, rescue: boolean) {
	const { minimumHeld } = game.mission;
	const count = held(projection);
	const forecast = rescue ? `${count} or ${count + 1}` : held(game) === count ? count : `${held(game)} → ${count}`;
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
					<span class=${projection.result === 'lost' || held(projection) <= minimumHeld + 1 ? 'risk' : ''}>${forecast} held · ${minimumHeld} needed</span>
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
			const viaLink = isLink(attack.from, attack.to);
			return html`<button class="attack ${selected === attack.to ? 'active' : ''} ${safe ? 'safe' : ''}"
				data-country=${attack.to} title=${safe ? 'Attack covered' : `Needs +${attack.power - strength} defense`}>
				<span class="power">${icon('alien', 17)} ${attack.power}</span>
				<span>${names[attack.from]}</span>
				${viaLink ? html`<span class="via" title="Game route">${icon('crossing', 18)}</span>` : icon('arrow', 17)}
				<strong class=${game.mission.protect.includes(attack.to) ? 'priority' : ''}>${names[attack.to]}</strong>
				<span class="power">${icon('shield', 17)} ${strength}</span>
				${counterHint(game, attack)}
			</button>`;
		})}
		${intelligence(game)}
		${game.turn === 1 ? html`<p class="briefing">Match each attack with equal or greater defense. The reserve moves for free. Unspent supplies carry over.</p>` : ''}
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
	const { viewBox, path } = shape(game, id);
	const reserve = game.reserve;
	const options = destinations(game);
	const reachable = options.includes(id);
	const reserveLabel = !reserve ? 'Reserve lost' : game.moved ? 'Reserve moved' : moving ?
		'Confirm move' : reachable ? 'Send reserve here' : 'Move reserve';
	const crossing = reserve && reachable && isLink(reserve, id);
	const reserveHint = reserve ? `${crossing ? 'Route from' : reachable ? 'From' : 'In'} ${names[reserve]} · +${reservePower}` : 'No retreat route';
	const exposed = adjacent(game.mission, id).filter(country => !game.infested.includes(country));

	return html`<section class="selection">
		<div class="country">
			<svg class="silhouette" viewBox=${viewBox}>${svg`<path d=${path} fill-rule="evenodd"/>`}</svg>
			<div class="eyebrow">${moving ? 'Select a destination' : enemy ? 'Infested' : protectedSite ? 'Objective' : locationType(id)}</div>
			<h2 class=${names[id].length > 16 ? 'long' : ''}>${names[id]}</h2>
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
				<span>${reserveLabel}<small>${reserveHint}${reserve ? html`<span class="unit"> defense</span>` : ''}</small></span>
				${hint(device, 'M', 'X')}
			</button>
		</div>
	</section>`;
};

export const panel = function (game: Game, id: Country, moving: boolean, device: Device, canUndo: boolean) {
	const projection = resolve(game);
	const rescue = projection.result === 'lost' && !!counterattack(game) && resolve(game, 'counterattack').result !== 'lost';
	const atRisk = game.mission.protect.find(country => projection.infested.includes(country));
	const warning = atRisk ? `${names[atRisk]} falls` : projection.result === 'lost' ? 'Too few held' : '';
	const hintText = rescue ? `Retake to hold ${game.mission.minimumHeld}` : warning;
	return html`
		${status(game, projection, rescue)}
		${threats(game, id)}
		${selection(game, id, moving, device)}
		<footer>
			<button title="Undo order (U)" data-action="undo" ?disabled=${!canUndo || moving}>${icon('undo', 22)}</button>
			<button class="end ${warning && !rescue ? 'danger' : ''}" data-action="end" ?disabled=${moving}>
				${icon('next', 22)}
				<span>End turn${hintText ? html`<small>${hintText}</small>` : ''}</span>
				${hint(device, 'Space', 'Y')}
			</button>
		</footer>`;
};
