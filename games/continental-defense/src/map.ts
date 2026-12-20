import { html, svg } from 'lit-html';
import { keyed } from 'lit-html/directives/keyed.js';
import boundaries from './boundaries.json';
import { countries, names, type Country } from './europe';
import { defense, destinations, reservePower, type Attack, type Game, type Report } from './game';
import { icon } from './symbols';

export interface Point {
	readonly x: number;
	readonly y: number;
}

// Marker positions in the projected coordinates of the terrain and borders.
export const markers: Record<Country, Point> = {
	PT: { x: -17, y: 683 }, ES: { x: 151, y: 659 }, FR: { x: 350, y: 417 },
	BE: { x: 439, y: 257 }, NL: { x: 492, y: 171 }, LU: { x: 503, y: 310 },
	DE: { x: 633, y: 222 }, DK: { x: 602, y: 1 }, CH: { x: 558, y: 439 },
	IT: { x: 691, y: 610 }, AT: { x: 754, y: 392 }, CZ: { x: 779, y: 295 },
	PL: { x: 892, y: 165 }, SK: { x: 926, y: 319 }, HU: { x: 911, y: 411 },
	SI: { x: 758, y: 476 }, HR: { x: 842, y: 490 }, BA: { x: 876, y: 582 },
	RS: { x: 972, y: 548 }, RO: { x: 1107, y: 423 },
};

export const home = { x: 586, y: 446, zoom: 1 };

export const layout = function (width: number, height: number, camera: typeof home) {
	const scale = Math.min(width / 1500, height / 1130) * camera.zoom;
	const w = width / scale;
	const h = height / scale;
	const centerX = Math.max(-40, Math.min(camera.x, 1220));
	const centerY = Math.max(0, Math.min(camera.y, 865));
	const left = Math.max(-660, Math.min(centerX - w / 2, 1840 - w));
	const top = Math.max(-410, Math.min(centerY - h / 2, 1290 - h));
	return {
		left: w > 2500 ? home.x - w / 2 : left, top: h > 1700 ? home.y - h / 2 : top,
		w, h, scale, token: Math.min(1.62, Math.max(0.63, 1 / scale)),
	};
};

export type Layout = ReturnType<typeof layout>;

export const navigate = function (from: Country, direction: Point, options: readonly Country[]) {
	let best = from;
	let score = Infinity;
	for (const id of options) {
		const x = markers[id].x - markers[from].x;
		const y = markers[id].y - markers[from].y;
		const forward = direction.x * x + direction.y * y;
		const side = Math.abs(direction.x * y - direction.y * x);
		if (forward <= 0 || side > forward * 2) continue;
		const distance = forward + side * 2 + side * side / forward;
		if (distance < score) {
			best = id;
			score = distance;
		}
	}
	return best;
};

const tokenAt = function (id: Country, scale: number) {
	return `translate(${markers[id].x} ${markers[id].y}) scale(${scale})`;
};

const route = function (attack: Attack, scale: number, safe: boolean, forecast = false) {
	const from = markers[attack.from];
	const to = markers[attack.to];
	const x = to.x - from.x;
	const y = to.y - from.y;
	const length = Math.hypot(x, y);
	const inset = Math.min(length * 0.32, 23 * scale);
	// Bow short diagonals away from the labels below each shield.
	const high = Math.abs(y) > Math.abs(x) * 0.67;
	const arc = high ? Math.min(80 * scale, length) : Math.min(38, length * 0.14);
	const bend = x < 0 ? -arc : arc;
	const angle = Math.atan2(2 * bend, length);
	const dx = inset * Math.cos(angle);
	const dy = -inset * Math.sin(angle);
	const path = `M${dx} ${dy} Q${length / 2} ${-bend} ${length - dx} ${dy}`;
	return svg`<g class="route ${safe ? 'covered' : ''} ${forecast ? 'forecast' : ''}"
		transform="translate(${from.x} ${from.y}) rotate(${Math.atan2(y, x) * 180 / Math.PI})">
		<path d=${path} class="shadow"/>
		<path d=${path} class="advance"/>
		${forecast ? '' : svg`<path d=${path} class="march"/><path d=${path} class="salvo" pathLength="1"/>`}
		<path transform="translate(${length - dx} ${dy}) scale(${Math.min(scale, length / 48)}) rotate(${angle * 180 / Math.PI})"
			d="M3 0 -11 -6 -8 0 -11 6Z" fill="currentColor"/>
	</g>`;
};

const impact = function (id: Country, scale: number, result: 'Held' | 'Fallen' | 'Liberated') {
	return svg`<g transform=${tokenAt(id, scale)}>
		<g class="impact ${result === 'Fallen' ? '' : 'held'}">
			<circle r="22"/><text y="7">${result}</text>
		</g>
	</g>`;
};

const marker = function (game: Game, id: Country, size: number, selected: boolean, eligible: boolean) {
	const infested = game.infested.includes(id);
	const key = game.mission.protect.includes(id);
	const reserve = game.reserve === id;
	const offset = id === 'SI' ? -24 : id === 'HR' ? 7 : id === 'BE' ? -16 : 0;
	const label = id === 'BA' ? svg`Bosnia and<tspan x="0" dy=".95em">Herzegovina</tspan>` : names[id];
	return svg`<g transform=${tokenAt(id, size)} data-id=${id}
		class="marker ${infested ? 'infected' : key ? 'key' : ''} ${selected ? 'selected' : ''}">
		<circle r="20" fill="transparent"/>
		${eligible ? svg`<circle class="reachable" r="21"/>` : ''}
		${selected ? svg`<path class="brackets" d="M-22 -13v-9h9m26 0h9v9M-22 12v9h9m26 0h9v-9"/>` : ''}
		${infested ? svg`<g class="swarm"><circle r="21"/><circle r="15"/></g>
				<g transform="translate(-17 -17)">${icon('alien', 34)}</g>` :
			svg`<path class="shield" d="M0-15 13-11V0Q12 10 0 16Q-12 10-13 0v-11Z"/>
				<text class="score" y="6">${defense(game, id)}</text>
				${key ? svg`<g transform="translate(-9 -32)">${icon('objective', 18)}</g>` : ''}
				${reserve ? svg`<g class="mobile-unit" transform="translate(-43 -12)">${icon('reserve', 24)}</g>` : ''}`}
		<text class="country-name" x=${offset} y="36">${label}</text>
	</g>`;
};

export type Effect =
	| { type: 'build'; to: Country }
	| { type: 'move'; from: Country; to: Country }
	| { type: 'report'; hits: readonly Report[] };

const effectLayer = function (effect: Effect, token: number) {
	if (effect.type === 'report') return effect.hits.map(hit => svg`
		${impact(hit.to, token, hit.defense >= hit.power ? 'Held' : 'Fallen')}
		${hit.liberated ? impact(hit.from, token, 'Liberated') : ''}`);
	const to = markers[effect.to];
	const from = effect.type === 'move' ? markers[effect.from] : undefined;
	return svg`<g class="order-fx ${effect.type}">
		${from ? svg`<path class="trail" d="M${from.x} ${from.y} L${to.x} ${to.y}" pathLength="1"/>
			<g transform=${tokenAt(effect.to, token)}>
				<g class="travel" style="--dx:${(from.x - to.x) / token}px;--dy:${(from.y - to.y) / token}px">
					<g transform="translate(-14 -14)">${icon('reserve', 28)}</g>
				</g>
			</g>` : ''}
		<g transform=${tokenAt(effect.to, token)}>
			<path class="reinforce" d="M0-19 16-14V0Q15 12 0 20Q-15 12-16 0v-14Z"/>
			<text x="20" y="-10">+${from ? reservePower : 1}</text>
		</g>
	</g>`;
};

export const map = function (game: Game, selected: Country, moving: boolean, view: Layout, effect?: Effect) {
	const eligible = moving ? destinations(game) : [];
	const { left, top, w, h, token } = view;
	const fontSize = Math.min(25, 14 / (token * view.scale));
	return html`<svg class="atlas ${view.scale < 0.56 ? 'compact' : ''}"
		style="--label: ${fontSize}px" viewBox="${left} ${top} ${w} ${h}">
		<defs>
			<pattern id="hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(37)">
				<rect width="2" height="10" fill="#ff6c63" opacity=".3"/>
			</pattern>
			<radialGradient id="infection">
				<stop stop-color="#ff5939" stop-opacity=".5"/>
				<stop offset="1" stop-color="#a60922" stop-opacity=".72"/>
			</radialGradient>
			${countries.map(id => svg`<path id=${id} d=${boundaries[id].path} fill-rule="evenodd"/>`)}
		</defs>
		<image href="./terrain.webp" x="-660" y="-410" width="2500" height="1700"/>
		<image href="./graticule.svg" x="-660" y="-410" width="2500" height="1700"/>
		<g class="seas">
			<text x="427" y="67">North Sea</text>
			<text x="28" y="410" transform="rotate(-16 28 410)">Atlantic Ocean</text>
			<text x="509" y="838" transform="rotate(6 509 838)">Mediterranean Sea</text>
		</g>
		${countries.map(id => svg`<use href="#${id}" data-id=${id}
			class="land ${game.infested.includes(id) ? 'outbreak' : ''} ${eligible.includes(id) ? 'eligible' : ''}"/>`)}
		${game.infested.map(id => svg`<use href="#${id}" fill="url(#hatch)" class="stripes"/>`)}
		<use class="outline ${game.infested.includes(selected) ? 'enemy' : ''}" href="#${selected}"/>
		${game.attacks.map(function (attack) {
			const safe = defense(game, attack.to) >= attack.power;
			return svg`${route(attack, token, safe)}
				${attack.followUp ? route(attack.followUp, token, safe, true) : ''}`;
		})}
		${countries.map(id => marker(game, id, token, id === selected, eligible.includes(id)))}
		${game.attacks.map(attack => attack.followUp && defense(game, attack.to) < attack.power ? svg`
			<g transform=${tokenAt(attack.followUp.to, token)}><circle class="next-target" r="21"/></g>` : '')}
		${effect ? keyed(effect, effectLayer(effect, token)) : ''}
	</svg>`;
};
