import { html, svg } from 'lit-html';
import type { Contract } from './campaign';
import type { Sim } from './types';
import { distance } from './field';

export const chart = function (site: Contract, sim: Sim | undefined) {
	const pilot = sim?.player ?? site.start;
	const active = sim?.index ?? 0;
	const size = site.size;
	const route = [pilot, ...site.stages.slice(active)].map((p) => p.x + ',' + p.z).join(' ');
	const sector = site.stages[active];
	const bearing = ((sim?.player.hull ?? pilot.yaw) * 180) / Math.PI;
	return html`<div class="chart">
		<svg viewBox=${[-size, -size, 2 * size, 2 * size].join(' ')}>
			${site.buildings.map((b) => svg`<rect x=${b.x - b.w / 2} y=${b.z - b.d / 2} width=${b.w} height=${b.d} fill="#476071"/>`)}
			<polyline points=${route} fill="none" stroke="#e6c471" stroke-width="3" stroke-dasharray="8,8"/>
			${site.stages.map(
				(s, i) => svg`<g transform=${'translate(' + s.x + ' ' + s.z + ')'}>
				<circle r="26" fill="#061622" stroke=${i < active ? '#688092' : '#fab45c'} stroke-width="4"/>
				<text font-size="34" y="11" text-anchor="middle" fill=${i < active ? '#688092' : '#fab45c'}>${i + 1}</text>
			</g>`
			)}
			${sim?.units.filter((u) => u.hp > 0 && u.team !== 'player').map((u) => svg`<circle cx=${u.x} cy=${u.z} r="9" fill=${u.team === 'hostile' ? '#ff643c' : '#5fffee'}/>`)}
			${sim ? svg`<path d="M-32 -49 L0 0 L32 -49" fill="#70ffef33" stroke="#70ffef" stroke-width="2" transform=${'translate(' + pilot.x + ' ' + pilot.z + ') rotate(' + sim.torsoYaw * 180 / Math.PI + ')'}/>` : ''}
			${sim?.designated ? svg`<circle cx=${sim.designated.x} cy=${sim.designated.z} r="18" stroke="#ffbf52" stroke-width="4" fill="none"/>` : ''}
			<path d="M0 -28 L19 19 L0 10 L-19 19Z" fill="#70ffef" stroke="#132933" stroke-width="3" transform=${'translate(' + pilot.x + ' ' + pilot.z + ') rotate(' + bearing + ')'}/>
			<text x="304" y="-319" fill="#fff8d6" font-size="35">N</text>
		</svg>
	</div>
	${sector ? html`<div class="row">${sector.label}<i>${Math.round(distance(pilot, sector))} m</i></div>` : ''}`;
};
