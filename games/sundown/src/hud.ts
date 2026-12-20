import { html, svg } from 'lit-html';
import type { createAway } from './away';
import { canBoard, enemy, fault, incoming, rate, wind } from './combat';
import { caption, grades, person, range } from './dock';
import { dollars, hail, heading, near } from './frontier';
import type { Command, Device } from './input';
import {
	bearing,
	clamp,
	distance,
	face,
	faces,
	gun,
	relative,
	wrap,
	type Crew,
	type Ship,
	type Site,
	type World,
} from './model';
import type { View } from './view';

export const key = function (d: Device, pad: string, keyboard: string) {
	return d === 'touch' ? '' : html`<kbd>${d === 'pad' ? pad : keyboard}</kbd>`;
};
export const localSite = function (w: World) {
	return w.sites.find(d => d.kind !== 'cache' && near(w, d));
};
const dial = function (w: World, v: View) {
	const p = w.player;
	const angle = function (n: number) {
		return (n * 180) / Math.PI;
	};
	const sweep = angle(wrap(v.heading() - p.yaw));
	return svg`<svg class="scope" viewBox="-60 -60 120 120">
		<circle r="55" fill="#090d1fbe" stroke="#f7d7ab88" stroke-width=".8"/>
		<path d="M0 0 L-30 -45 A54 54 0 0 1 30 -45Z" transform="rotate(${sweep})" fill="#ffdfa923"/>
		<path d="M0 -55V55M-55 0H55" stroke="#e9f3f938" stroke-dasharray="2 3"/>
		<circle r="28" stroke="#e9f3f93b" fill="none"/>
		${[...w.sites, ...w.ships].map(function (s) {
			const r = distance(p, s),
				dest = w.nav === s.id;
			if (!dest && (r > 2500 || ('taken' in s && s.taken))) return;
			const a = relative(p, s),
				mag = clamp(r / 47, 7, 50);
			const hue = 'kind' in s ? (dest ? '#ffbf50' : '#fde3ba') : s.faction === 'raider' ? '#ff694d' : '#65fff0';
			return svg`<circle cx=${Math.sin(a) * mag} cy=${-Math.cos(a) * mag} r=${dest ? 3.7 : s.id === p.target ? 3 : 2} fill=${hue} stroke=${dest ? '#fff' : 'none'}/>`;
		})}
		<path fill="#fff6da" d="M0-8L5 6 0 4-5 6Z"/>
		${p.shields.map(
			(
				hp,
				i,
			) => svg`<g transform="rotate(${90 * i})"><path d="M-38-44A58 58 0 0 1 38-44" fill="none" stroke="#d34431" stroke-width="3"/>
			<path d="M-38-44A58 58 0 0 1 38-44" fill="none" stroke=${p.brace ? 'white' : '#64e7ea'} stroke-width="3" stroke-dasharray="${(83 * hp) / p.cap} 100"/></g>`,
		)}
	</svg>`;
};
const marker = function (w: World, view: View, s: Ship | Site, act: () => void) {
	const mark = view.project(s);
	const hostile = 'faction' in s;
	const r = distance(w.player, s);
	const main = s.id === w.nav;
	const edge = !mark.visible || mark.x < 0.08 || mark.x > 0.92 || mark.y < 0.17 || mark.y > 0.72;
	if (edge && !main && (!hostile || r > 1500)) return;
	const dir = wrap(bearing(w.player, s) - view.heading()) > 0 ? 1 : -1;
	const narrow = innerWidth < 500;
	const margin = narrow ? 20 : innerWidth < 850 ? 13 : 9;
	const left = edge ? (dir > 0 ? 100 - margin : margin) : clamp(mark.x * 100, margin, 100 - margin);
	const top = edge ? (main ? 38 : 53) : mark.y * 100;
	const pip = hostile ? '▾' : !main ? '✧' : '◆';
	return html`<button class="marker ${hostile ? 'hostile' : main ? 'route' : ''} ${edge ? 'edge' : ''}"
		style="left:${left}%;top:${top}%" @click=${act}>
		<span>${edge ? (dir > 0 ? '› ' : '‹ ') : ''}${s.name} · ${range(r)}</span><b>${pip}</b></button>`;
};
// The nearest aligned beacon is available straight from the helm. A job
// or explicit auto-helm always keeps priority over a passing signal.
export const sightedSite = function (w: World, view: View) {
	if (w.pilot || w.captain.contract || w.pinned || w.quiet < 5 || localSite(w)) return;
	return w.sites
		.filter(function (s) {
			if (s.id === w.nav || s.kind === 'cache' || distance(w.player, s) > 5800) return false;
			const q = view.project(s);
			return q.visible && q.y > 0.22 && q.y < 0.66 && Math.abs(wrap(bearing(w.player, s) - view.heading())) < 0.135;
		})
		.sort((a, b) => distance(w.player, a) - distance(w.player, b))[0];
};
export const interaction = function (w: World, signal?: Site) {
	const t = enemy(w),
		site = localSite(w),
		nav = heading(w);
	if (t && canBoard(w, t)) return 'Board ' + t.name;
	if (site) return (site.kind === 'port' ? 'Dock · ' : site.kind === 'planet' ? 'Land · ' : 'Explore · ') + site.name;
	if (w.pilot) return 'Manual helm';
	const offer = hail(w);
	if (offer) return 'Take post · ' + dollars(offer.job.pay);
	if (signal) return 'Course · ' + signal.name;
	return nav ? 'Course · ' + nav.name : 'Plot course';
};
const bar = function (n: number, max: number, cls = '') {
	return html`<div class="bar ${cls}"><i style="width:${100 * clamp(n / max, 0, 1)}%"></i></div>`;
};
export type Dispatch = (cmd: Command) => void;
export const helmHud = function (
	w: World,
	view: View,
	d: Device,
	send: Dispatch,
	setCourse: (id: number) => void,
	paused: boolean,
) {
	const p = w.player,
		c = w.captain,
		s = enemy(w),
		nav = heading(w),
		g = gun(p);
	const k = function (pad: string, keys: string) {
		return key(d, pad, keys);
	};
	const t = d === 'touch';
	const button = function (cmd: Command, pad: string, keys: string, title: string, cls = '') {
		return html`<button class=${cls} @click=${() => send(cmd)}>${k(pad, keys)}${title}</button>`;
	};
	const target = function () {
		send('track');
	};
	const threat = incoming(w);
	const signal = sightedSite(w, view);
	const reload = p.reload[p.weapon] ?? 0;
	const status = p.charge
		? 'Charge ' + ((1 - p.charge) * wind(w)).toFixed(1) + 's'
		: p.salvo
			? 'Firing'
			: reload
				? 'Reload ' + (reload / rate(w)).toFixed(1) + 's'
				: fault(w) || 'Fire';
	const faceId = s ? face(p, s) : 0;
	const side = s ? face(s, p) : 0;
	const teach =
		innerHeight > 490 && innerWidth > 490 && w.quiet > 5 && !paused && !w.captain.jobs && !w.captain.kills && w.time < 25;
	const offer = !localSite(w) && hail(w);
	const msg = p.brace
		? 'Braced · ' + p.brace.toFixed(1) + 's'
		: threat
			? threat
			: w.until > w.time
				? w.notice
				: s && s.hp <= s.max * 0.38 && !canBoard(w, s)
					? 'Close under 470 m to board'
					: offer
						? offer.ship.name + ' → ' + offer.dest.name + ' · ' + offer.job.tons + 't mail'
						: teach && !w.pilot
							? t
								? 'Steer with the helm · Drag to orbit'
								: d === 'pad'
									? 'LS steer & throttle · RS look · LB / RB dive & climb'
									: 'W/S throttle · A/D turn · Q/E dive & climb · Drag to look'
							: '';
	return html`<div class="hud">
		${
			!paused && signal
				? marker(w, view, signal, () => setCourse(signal.id))
				: !paused && nav && 'kind' in nav && !nav.taken && !view.tracking()
					? marker(w, view, nav, () => setCourse(nav.id))
					: ''
		}
		${s && !paused ? marker(w, view, s, target) : ''}
		${!paused && !view.tracking() && !signal && w.quiet > 5 ? w.sites.filter(v => v.kind === 'cache' && !v.taken && v.id !== w.nav && distance(v, p) < 850).map(v => marker(w, view, v, () => setCourse(v.id))) : ''}
		<div class="mast">
			<div class="place"><small>${dollars(c.cash)} &nbsp; / &nbsp; ${c.contract ? 'On contract' : 'Sundown Run'}</small>
				<strong>${c.contract ? caption(w, c.contract) : (nav?.name ?? 'Free flight')}</strong>
				<span>${w.pilot ? 'Auto helm' : (localSite(w)?.name ?? 'Free helm')} · ${nav ? range(distance(nav, p)) : 'Rim'}</span></div>
			<div class="system">${button('nav', 'View', 'M', paused ? 'Options' : 'Chart')}${button('pause', '☰', 'Space', paused ? 'Resume' : 'Pause')}</div>
			${
				s
					? html`<div class="target"><small>${s.name} · ${range(distance(p, s))}</small>${bar(s.hp, s.max, 'red')}${bar(s.shields[side] ?? 0, s.cap, 'shield')}
				${button('track', 'Y', 'T', view.tracking() ? 'Release' : 'Track')}</div>`
					: ''
			}
		</div>
		${
			paused
				? html`<div class="orders">
			<small>Time stopped · Orders live</small>
			<strong>${s ? faces[faceId] + ' exposed' : 'Tactical pause'}</strong>
			${faces.map(
				(face, i) => html`<div class=${i === faceId && s ? 'gold' : ''}><b>${face} · ${Math.ceil(p.shields[i] ?? 0)}</b>
			${
				c.crew
					.filter(h => h.station === i)
					.map(h => person(h.id).name.split(' ')[0] + ' ' + Math.ceil(h.hp))
					.join(' · ') || '—'
			}</div>`,
			)}
			<p>Route power, brace or order a shot. Resume to execute.</p>
			${button('nav', 'View', 'M', 'Guide & settings')}</div>`
				: ''
		}
		<div class="status ${threat ? 'danger' : ''}">${paused ? '' : msg}</div>
		<div class="systems">
			<div class="instruments"><button class="radar" @click=${() => send('center')}>${dial(w, view)}</button>
				<div class="readings">
					<small>${p.name} · ${Math.ceil(p.hp)}/${p.max}</small>${bar(p.hp, p.max)}
					<strong>${Math.round(p.speed)} <em>m/s</em></strong>
					<small>${w.boost ? 'Cruise' : Math.round(w.throttle * 100) + '%'} · ${Math.round(p.y)} m</small>
				</div>
			</div>
			<div class="reactor">
				${w.power.map(
					(n, i) => html`<button @click=${() => send(i === 0 ? 'left' : i === 1 ? 'up' : 'right')}>
					<span>${k(['←', '↑', '→'][i] ?? '', String(i + 1))}${['Guns', 'Shield', 'Drive'][i]}</span>
					<div class="pips">${[1, 2, 3, 4].map(x => html`<i class=${x <= n ? 'on' : ''}></i>`)}</div></button>`,
				)}
				${button('down', '↓', '4', 'Equalize', 'equal')}
			</div>
			<div class="battery">
				${button('switch', 'X', 'C', g.name + ' ' + grades[(c.tiers[p.weapon] ?? 1) - 1], 'selectGun')}
				<small>${g.arc} · ${g.range} m</small>
				${bar(p.charge || 1 - reload / g.reload, 1)}
				<button data-hold="fire" class="fire ${(!fault(w) && !reload) || p.charge ? 'hot' : ''}">${k('RT', 'F')}${status}</button>
				${button('brace', 'LT', 'R', w.braceWait ? 'Brace ' + Math.ceil(w.braceWait) : 'Brace')}
			</div>
		</div>
		${
			paused
				? ''
				: html`<div class="actions">
			${button('ok', 'A', 'Enter', interaction(w, signal), 'action')}
			${button('boost', 'L3', 'Shift', w.boost ? 'Cut drive' : 'Cruise')}
			${button('back', 'B', 'X', 'Stop')}
		</div>`
		}
		${t && !paused ? html`<div class="stick">Helm</div><div class="vertical"><button data-hold="rise">▲</button><button data-hold="sink">▼</button></div>` : ''}
	</div>`;
};
export const deckHud = function (away: ReturnType<typeof createAway>, team: Crew[], d: Device, send: Dispatch) {
	const a = away.info();
	return html`<div class="deck">
		<header><div><small>${a.title}</small><strong>${a.result === 'won' ? 'Secured' : a.result === 'lost' ? 'Pulled out' : a.objective}</strong></div>
			<button @click=${() => send('pause')}>${key(d, '☰', 'Space')}Pause</button></header>
		<div class="squad">${team.map(c => html`<b style="color:${person(c.id).color}">${person(c.id).name.split(' ')[0]} ${Math.ceil(c.hp)}</b>`)}</div>
		${d === 'touch' ? html`<div class="stick">Move</div>` : ''}
		<footer><span>${a.hint}</span><button data-hold="ok">${key(d, 'A', 'Enter')}Use</button><button data-hold="fire">${key(d, 'RT', 'F')}Fire</button></footer>
	</div>`;
};
