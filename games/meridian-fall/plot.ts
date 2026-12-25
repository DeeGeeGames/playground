import { html, nothing, svg } from 'lit-html';
import { cloaked, facing } from './combat-stats';
import { incoming } from './combat';
import type { Sortie } from './campaign';
import { skills } from './guide';
import { pct, type Game } from './state';
import type { Order, Power, Target, Vessel } from './types';

const doctrine: Record<Order, string> = {
	focus: 'Your wing pursues your target and attacks the same subsystem.',
	guard: 'Wingmates draw locks by moving closer to attackers. Missiles in flight stay on course.',
	escort: 'Your wing forms up on you and fires independently.',
	hold: 'Your wing stops advancing and turns to engage.',
	free: 'Wingmates pursue and flank independently.',
};
const routing: Record<Power, string> = {
	balanced: 'Normal thrust, shield strength and weapons cycling.',
	engines: '35% more thrust and turn rate. Weaker shields and slower guns.',
	weapons: '40% faster weapons cycling. Weaker shields and slower turns.',
	shields: 'Shields take 28% less damage and recharge faster. Slower guns and turns.',
};
const precision: Record<Target, string> = {
	hull: 'Maximum hull damage. Aim at a system to disable it below 20%.',
	weapons: 'Silence both weapons. Switch to hull once the guns are out.',
	engines: 'Stop thrust and slow the turn. Stay on the exposed side.',
	shields: 'Collapse all four arcs at once. Keep the pressure on as they repair.',
};

const guidance = function (g: Game, s: Sortie, p: Vessel, selection: string) {
	const { battle: b, asset } = s;
	switch (selection) {
		case 'Helm': return skills[p.faction];
		case 'Target': return 'The plot shows horizontal positions with your bow up. Weapon range includes altitude.';
		case 'Aim at': return precision[b.system];
		case 'Wing order': return doctrine[b.order];
		case 'Power': return routing[p.power];
		case 'Repair': return p.repair === 'balanced' ? 'Crews restore all systems slowly. Concentrate repairs to bring one back online faster.'
			: 'Crews restore ' + p.repair + ' only. Return to balanced to resume other repairs.';
		case 'Auto helm': return 'Pursuit turns the bow toward your mark. Steer or change thrust to take the helm.';
		case 'Camera': return 'Chase follows your bow. Track faces the target. Tactical shows your firing arcs.';
	}
	const shot = incoming(b, p);
	if (shot) return 'Torpedoes · ' + shot.arc + ' · ' + shot.seconds.toFixed(1) + 's. Turn a fresh shield into the salvo.';
	if (asset && g.canOrder && b.order !== 'guard') return asset.destination && !s.wave
		? 'Time Guard for the ambush. Send your wing too soon and it faces both waves.'
		: 'Use Guard to send your wing to protect ' + asset.name + '.';
	return g.canOrder ? doctrine[b.order] : skills[p.faction];
};

const chart = function (g: Game, s: Sortie, p: Vessel) {
	const { battle: b, asset, mark } = s;
	const contacts = b.ships.filter(ship => ship.hp > 0 && (ship.side !== 'enemy' || !cloaked(ship)));
	const farthest = Math.max(...contacts.map(ship => ship.position.distanceTo(p.position)));
	const range = Math.max(40, Math.ceil(farthest / 20) * 20);
	const scale = 173 / range;
	const cos = Math.cos(p.yaw), sin = Math.sin(p.yaw);
	const points = contacts.map(function (ship) {
		const dx = ship.position.x - p.position.x, dz = ship.position.z - p.position.z;
		return { ship, x: (dx * cos - dz * sin) * scale, y: (dx * sin + dz * cos) * scale };
	});
	const target = g.target;
	return html`<svg class="radar" viewBox="-204 -204 408 408">
		<circle r="192" fill="#05162acd" stroke="#6694aa"/>
		<circle r="184" fill="none" pathLength="360" stroke-dasharray="1 4" stroke-width="5" stroke="#6694aa"/>
		<path d="M-181 0H181 M0 -181V181" stroke="#3e6b83"/>
		<circle r="86.5" fill="#287bab25" stroke="#509fba" stroke-dasharray="3 5"/>
		<circle r="43.25" fill="none" stroke="#4185a066"/>
		<path d="M-5 -178 0 -190 5 -178Z" fill="#fff"/>
		${points.map(function (point) {
			if (point.ship.side !== 'enemy') return nothing;
			const end = points.find(other => other.ship.id === point.ship.target);
			return end ? svg`<path d=${'M' + point.x + ',' + point.y + ' L' + end.x + ',' + end.y}
				stroke=${end.ship === asset ? '#ff7351' : '#ff83699e'} stroke-width=${end.ship === asset ? 2.5 : 1.4} stroke-dasharray="5 3"/>` : nothing;
		})}
		${points.map(function ({ship, x, y}) {
			const color = ship === asset || ship === mark ? 'var(--gold)' : ship.side === 'enemy' ? 'var(--red)' : ship === p ? '#fff' : 'var(--ice)';
			const rotation = ship === asset || ship === mark ? 0 : (p.yaw - ship.yaw) * 180 / Math.PI;
			return svg`<g transform=${'translate(' + x + ' ' + y + ')'} fill=${color}>
				${ship === target ? svg`<circle r="14" fill="none" stroke="white" stroke-width="2"/>` : nothing}
				<path transform=${'rotate(' + rotation + ')'} stroke="#061424" stroke-width="1.2"
					d=${ship === asset || ship === mark ? 'M0 -10 9 0 0 10 -9 0Z' : 'M0 -10 7 7 0 4 -7 7Z'}/>
				${ship === p || ship.side === 'ally' ? nothing : svg`<circle class="blip" r="12" fill="transparent" @click=${() => g.select(ship)}/>`}
			</g>`;
		})}
	</svg>
	<div class="key"><span>◇ Objective</span><span>┄ Enemy locks</span><span>◌ ${range / 2} km</span></div>`;
};

export const plot = function (game: Game, selection: string) {
	const s = game.sortie, p = game.player, t = game.target;
	if (!s || !p) return nothing;
	const tracked = s.battle.ships.find(ship => ship.id === t?.target && ship.hp > 0);
	const arc = t && facing(t, p.position);
	return html`<aside class="plot">
		<small>Battle paused &nbsp; / &nbsp; Bow up</small>
		${chart(game, s, p)}
		<div class="contact-log">
			${t && arc ? html`<strong>${t.name} · ${t.hull} · ${Math.ceil(t.position.distanceTo(p.position))} km</strong>
				<div>${arc} shield ${t.systems.shields < .2 ? 'offline' : pct(t.shields[arc] / t.maxShield)}
				${tracked ? ' · Tracking ' + tracked.name : ''}</div>` : 'Scanning for contacts…'}
		</div>
		<p>${guidance(game, s, p, selection)}</p>
	</aside>`;
};
