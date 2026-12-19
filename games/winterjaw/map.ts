import { symbols } from './art';
import { echoes, lands, packs } from './lore';
import type { Game } from './game';
import { height } from './terrain';
import { biome, distance, home, waters, type Point } from './world';

export const atlas = [6, 8, 7, 1, 0, 2, 5, 4, 3, -1];
const pos = function(p: Point) { return 'left:' + (p.x + 180) / 3.6 + '%;top:' + (p.z + 180) / 3.6 + '%'; };
let contours = '';
const relief = function() {
	if (contours) return contours;
	const tint = ['#274f5a', '#897157', '#706548', '#535d3e', '#294d40', '#315147', '#253d3a', '#384952', '#465965', '#617789', '#85959c'];
	const lines: string[] = [];
	for (let z = -180; z < 180; z += 4) {
		for (let x = -180; x < 180; x += 4) {
			const h = height(x, z);
			const band = z > 165 ? 0 : z > 80 ? h > 1.4 ? 2 : 1 : z > -60 ? h > 5 ? 5 : h > 3.2 ? 4 : 3 :
				h > 17 ? 10 : h > 15 ? 9 : h > 11 ? 8 : h > 8 ? 7 : 6;
			lines[band] = (lines[band] ?? '') + 'M' + x + ' ' + z + 'h4v4h-4Z';
		}
	}
	const drawing = lines.map((line, i) => '<path d="' + line + '" fill="' + tint[i] + '" stroke="' + tint[i] + '" stroke-width=".65"/>').join('');
	const paths = '<path d="M0 -137 Q-10 -50 0 16T0 126 M-110 119L-112 7 -112 -121 0 -137 112 -115 112 -4 107 111 0 126Z M-112 7 0 -34 112 -4 M-112 7 0 16 112 -4" fill="none" stroke="#f3da92" opacity=".7" stroke-dasharray="3 5"/>';
	const pools = waters.map(p => '<circle cx="' + p.x + '" cy="' + p.z + '" r="' + (p.radius + 1) + '" fill="#62deed"/>').join('');
	contours = '<svg class="relief" viewBox="-180 -180 360 360" aria-hidden="true">' + drawing + paths + pools + '</svg>';
	return contours;
};
export const mapView = function(game: Game, selection: number) {
	const s = game.s;
	const index = atlas[selection] ?? -1;
	const p = packs[index], destination = p ?? home;
	const claimed = s.wins.includes(index) || index === -1;
	const pins = atlas.map(function(id, i) {
		const location = packs[id];
		const point = location ?? home;
		return '<button class="pin ' + (i === selection ? 'selected ' : '') + (s.wins.includes(id) || id < 0 ? 'ours' : '') +
			'" data-pin="' + i + '" style="' + pos(point) + '" aria-label="' + (location?.name ?? 'Hollow den') + '">' +
			(id === -1 ? symbols.den : s.wins.includes(id) ? symbols.paw : String(id + 1)) + '</button>';
	}).join('');
	const memories = echoes.map((e, i) => s.memories.includes(i) ? '' : '<i class="memory" style="' + pos(e) + '"></i>').join('');
	const name = p?.name ?? 'Hollow den';
	return `<div class="atlas"><div class="map">${relief()}${pins}${memories}<i class="you" style="${pos(s)}"></i></div>
		<div class="info"><small>${lands[biome(destination.z)]} · ${Math.round(distance(destination, s))} m</small>
		<h2>${name}</h2>
		${p ? '<b>' + (claimed ? 'Held by the Hollow pack' : p.clan + ' · ' + p.alpha + ' · ' + (p.guards - (s.guards[index] ?? 0)) + ' guards') + '</b>' : ''}
		<p>${p ? claimed ? p.tale : p.tactic : 'Where the old river bends. Return to Rowan and Pip to rest and recover.'}</p>
		<div class="legend">● You &nbsp; <em>● Spring &nbsp; ◆ Memory</em></div>
		<button data-go="travel" class="primary">${claimed ? game.safe ? 'Travel here' : 'Leave combat to travel' : 'Track alpha'}</button></div></div>`;
};
