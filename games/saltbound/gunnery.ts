import { html } from 'lit-html';
import { line } from './console';
import { names } from './career';
import type { Sim } from './types';

const accuracy = function (hits: number, shots: number) {
	return shots ? Math.round(100 * hits / shots) + '%' : '—';
};
export const gunReport = function (s: Sim) {
	const mounts = new Set([...s.loadout.guns, 'missiles', ...s.gunnery.keys()] as const);
	return html`<h3>${names[s.loadout.frame]}   /   Fire control</h3>
		<div class="results">
			<b>Weapon</b><b>Hits</b><b>Rate</b><b>Damage</b>
			${Array.from(mounts, function (weapon) {
				const { shots, hits, damage } = s.gunnery.get(weapon) ?? { shots: 0, hits: 0, damage: 0 };
				const name = weapon === 'missiles' ? s.loadout.rack ?? 'seekers' : weapon;
				return html`<span>${name}</span><span>${hits} / ${shots}</span><span>${accuracy(hits, shots)}</span><span>${Math.round(damage)}</span>`;
			})}
		</div>
		${line('Damage dealt', Math.round(s.damage))}
		${line('Shutdown time', s.stalledTime.toFixed(1) + ' s')}
		<p>Hits count once per burst of laser fire or shotgun shell, and once per projectile. Damage includes splash and hits on exposed sections. Matching guns share a row.</p>`;
};
