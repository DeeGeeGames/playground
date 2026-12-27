import { bands } from './sectors';
import { html, svg } from 'lit-html';
import { lead, objective } from './story';
import { systemNames } from './systems';
import { boardingStatus, braceRemaining, braceCooldown, canBoard, enemy, enemies, fault, incoming, rate, wind } from './combat';
import { caption, grades, person, range } from './dock';
import { dollars, hail, heading, near } from './frontier';
import type { Command, Device } from './input';
import { bearing, clamp, distance, face, faces, gun, relative, wrap, type Ship, type Site, type World } from './model';
import type { View } from './view';

export const key = function (d: Device, pad: string, keyboard: string) {
	return d === 'touch' ? '' : html`<kbd>${d === 'pad' ? pad : keyboard}</kbd>`;
};
export const localSite = function (w: World) {
	return w.localSites.find(d => d.kind !== 'cache' && (!w.pilot || w.nav === d.id) && near(w, d));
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
		${w.pulse ? svg`<circle r=${(6 - w.pulse) * 9} fill="none" stroke="#68ffff" stroke-width="1.3"/>` : ''}
		<circle r="28" stroke="#e9f3f93b" fill="none"/>
		${[...w.localSites, ...w.ships].map(function (s) {
			const r = distance(p, s),
				dest = w.nav === s.id;
			if (!dest && (r > (w.pulse ? 5400 : 2500) || ('taken' in s && s.taken))) return;
			const a = relative(p, s),
				mag = clamp(r / (w.pulse ? 102 : 47), 7, 50);
			const hue = 'kind' in s ? (dest ? '#ffbf50' : '#fde3ba') : s.faction === 'raider' ? '#ff694d' : '#65fff0';
			const dy = s.y - p.y;
			const elevation = Math.abs(dy) > 90 ? (dy > 0 ? -1 : 1) : 0;
			return svg`<g transform="translate(${Math.sin(a) * mag} ${-Math.cos(a) * mag})">${elevation ? svg`<path d="M-3 4L0 7 3 4" transform="scale(1 ${elevation})" fill="none" stroke=${hue} stroke-width="1.5"/>` : ''}<circle r=${dest ? 3.7 : s.id === p.target ? 3 : 2} fill=${hue} stroke=${dest ? '#fff' : 'none'}/></g>`;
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
	const small = innerHeight < 481 || innerWidth < 500;
	const edge = !mark.visible || mark.x < 0.08 || mark.x > 0.92 || mark.y < (small ? 0.41 : 0.32) || mark.y > 0.72;
	if (edge && !main && (!hostile || r > 1500)) return;
	const height = s.y - w.player.y;
	const vertical =
		Math.abs(height) > 100 && Math.hypot(s.x - w.player.x, s.z - w.player.z) < Math.max(340, Math.abs(height));
	const dir = wrap(bearing(w.player, s) - view.heading()) > 0 ? 1 : -1;
	const narrow = innerWidth < 500;
	const margin = narrow ? 21 : innerWidth < 850 ? 15 : 11;
	const left = edge && vertical ? 50 : edge ? (dir > 0 ? 100 - margin : margin) : clamp(mark.x * 100, margin, 100 - margin);
	const top = edge && vertical ? (height > 0 ? 37 : 62) : edge ? (main ? (small ? 40 : 38) : 53) : mark.y * 100;
	const pip = hostile ? '▾' : !main ? '✧' : '◆';
	return html`<button class="marker ${hostile ? 'hostile' : main ? 'route' : ''} ${edge ? 'edge' : ''}"
		style="left:${left}%;top:${top}%" @click=${act}>
		<span>${vertical ? (height > 0 ? '▲ ' : '▼ ') : edge ? (dir > 0 ? '› ' : '‹ ') : ''}${s.name} · ${range(r)}</span><b>${pip}</b></button>`;
};
// A manual detour never forfeits a contract. Steering takes over from auto helm.
export const sightedSite = function (w: World, view: View) {
	if (w.pilot || w.pinned || w.quiet < 5 || localSite(w)) return;
	return w.localSites
		.filter(function (s) {
			if (s.kind === 'cache' || distance(w.player, s) > 5800) return false;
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
const lesson = function (w: World, d: Device) {
	const a = w.story.training;
	const binding = function (pad: string, keys: string, touch: string) {
		const name = w.quiet < 5 || !(a & 1) ? 'June' : 'Abel';
		return name + ' · ' + (d === 'pad' ? pad : d === 'touch' ? touch : keys);
	};
	if (a === 255) return '';
	if (w.pilot) {
		if (w.quiet < 5) return '';
		if (w.time > 12) return w.time < 20 && w.nav === 5 && lead(w) === 5
			? 'June · We have time to stop for salvage on the way to Red Bluff.'
			: '';
		return binding(
			'Auto helm · RS looks around · LS takes over',
			'Auto helm · Drag to look · WASD takes over',
			'Auto helm · Drag space to look · Steer to take over',
		);
	}
	if (w.quiet < 5 && !(a & 16))
		return binding('Y track · X guns · Hold RT', 'T track · C guns · Hold F', 'Track · Tap gun to switch · Hold Fire');
	if (w.time > 100 || w.captain.jobs || w.captain.kills || w.quiet < 5) return '';
	if (!(a & 1))
		return binding(
			'Push LS forward to throttle · RS looks around',
			'W throttle · A / D steer · Drag to look',
			'Drag Helm forward to throttle · Drag space to look',
		);
	if (!(a & 2))
		return binding('RB climb · LB dive · B brake', 'E climb · Q dive · X brake', 'Try ▲ climb · ▼ dive · Stop to brake');
	if (!(a & 4)) return binding('D-pad → routes power to drive', '3 routes power to drive', 'Tap Drive to route power');
	if (!(a & 32))
		return binding(
			'R3 centers and sweeps for new beacons',
			'Home centers and scans for new beacons',
			'Tap radar to scan for beacons',
		);
	if (!(a & 8))
		return binding(
			'View opens chart · ◆ marks a lead',
			'M opens chart · ◆ marks a lead',
			'Chart opens routes · ◆ marks a lead',
		);
	return '';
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
	const status =
		!p.systems.hp[1] || p.systems.vent
			? fault(w)
			: p.charge
				? 'Charge ' + ((1 - p.charge) * wind(w)).toFixed(1) + 's'
				: p.salvo
					? 'Firing'
					: reload
						? 'Reload ' + (reload / rate(w)).toFixed(1) + 's'
						: fault(w) || 'Fire';
	const faceId = s ? face(p, s) : 0;
	const side = s ? face(s, p) : 0;
	const teach = lesson(w, d);
	const boarding = s && boardingStatus(w, s);
	const local = localSite(w);
	const aim = p.systems.aim;
	const offer = !localSite(w) && hail(w);
	const msg =
		threat ||
		(p.brace
			? 'Braced · ' + braceRemaining(w).toFixed(1) + 's'
			: w.until > w.time
				? w.notice
				: boarding === 'distant' || boarding === 'blocked'
					? boarding === 'blocked' ? 'Clear the path to board' : 'Close under 470 m to board'
					: offer
						? offer.ship.name + ' → ' + offer.dest.name + ' · ' + offer.job.tons + 't mail'
						: w.order.time
							? w.order.lift
								? w.order.lift > 0
									? 'Climbing'
									: 'Diving'
								: w.order.yaw > 0
									? 'Turning right'
									: 'Turning left'
							: !local
								? teach
								: '');
	return html`<div class="hud">
		${
			!paused && signal
				? marker(w, view, signal, () => setCourse(signal.id))
				: !paused && nav && 'kind' in nav && !nav.taken && !view.tracking()
					? marker(w, view, nav, () => setCourse(nav.id))
					: ''
		}
		${s && !paused ? marker(w, view, s, target) : ''}
		${!paused && !view.tracking() && (!signal || signal.id === w.nav) && w.quiet > 5 && innerWidth > 490 ? w.localSites.filter(v => v.kind === 'cache' && !v.taken && v.id !== w.nav && distance(v, p) < 850).map(v => marker(w, view, v, () => setCourse(v.id))) : ''}
		<div class="mast">
			<div class="place"><small>${dollars(c.cash)} &nbsp; / &nbsp; ${Math.ceil(c.life.fuel) + '% fuel' + (innerWidth >= 730 ? ' · ' + c.life.supplies + ' stores' : '')}</small>
				<strong>${c.contract ? (c.contract.deadline ? (c.contract.deadline > w.time ? Math.ceil(c.contract.deadline - w.time) + 's ×2 · ' : 'Base · ') : '') + caption(w, c.contract) : (local?.name ?? (w.pilot ? 'Under way' : 'Free helm'))}</strong>
				<span>${w.pilot ? 'Auto · ' : ''}${nav ? (local?.id === nav.id ? 'On station' : nav.name) + ' · ' + range(distance(nav, p)) : 'Rim'}${nav && Math.abs(nav.y - p.y) > 85 ? (nav.y > p.y ? ' ▲ ' : ' ▼ ') + Math.round(Math.abs(nav.y - p.y)) + ' m' : ''}</span>
				<small class="lead">${w.story.warrant ? '★ ' + Math.max(0, Math.ceil(120 - w.time + w.story.issued)) + 's · ' : ''}${objective(w)}</small>
				${bands(w) ? html`<small class="band">${bands(w)}</small>` : ''}</div>
			<div class="system">${paused ? html`${button('ok', 'A', 'Enter', 'Orders')}${button('sink', 'LB', 'Q', 'Radio')}` : ''}${button('nav', 'View', 'M', paused ? 'Options' : 'Chart')}${button('pause', '☰', 'Space', paused ? 'Resume' : 'Pause')}</div>
			${
				s
					? html`<div class="target"><small>${s.name} · ${range(distance(p, s))}</small>${bar(s.hp, s.max, 'red')}${bar(s.shields[side] ?? 0, s.cap, 'shield')}
				${aim >= 0 ? html`<small>${systemNames[aim]} · ${Math.ceil(s.systems.hp[aim] ?? 0)}%</small>` : ''}
				${button('track', 'Y', 'T', view.tracking() ? (enemies(w).some(t => distance(t, p) > distance(s, p)) ? 'Next' : 'Release') : 'Track')}</div>`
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
			<p>Route power, brace or fire. Open orders to patch systems or queue a turn.</p>
			<small>Fuel ${Math.ceil(c.life.fuel)}% · Stores ${c.life.supplies}</small></div>`
				: ''
		}
		<div class="status ${threat ? 'danger' : ''}">${paused ? threat || (p.brace ? 'Braced · ' + braceRemaining(w).toFixed(1) + 's' : '') : msg}</div>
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
				<small>${g.arc} · ${g.range} m · <b class=${p.systems.heat > 75 ? 'warningHeat' : ''}>${Math.ceil(p.systems.heat)}% heat</b></small>
				${bar(p.charge || 1 - reload / g.reload, 1)}
				<button data-hold="fire" class="fire ${(!fault(w) && !reload) || p.charge ? 'hot' : ''}">${k('RT', 'F')}${status}</button>
				${button('brace', 'LT', 'R', !p.systems.hp[2] ? 'Shield down' : p.brace ? 'Braced ' + braceRemaining(w).toFixed(1) : w.braceWait ? 'Brace ' + Math.ceil(braceCooldown(w)) + 's' : 'Brace')}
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
export { deckHud } from './away-hud';
