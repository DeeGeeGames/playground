import { symbols } from './art';
import { echoes, lands, packs } from './lore';
import type { Game } from './game';
import { crossings, reached } from './song';
import { height } from './terrain';
import { breadth, caches, distance, home, neck, region, rim, stones, throat, waters, type Point } from './world';

export const storyPin = -4;
// D-pad follows the layout, with the song above the main map.
const rows = [[storyPin], [6, 8, 7], [-2, 1, 0, 2, -3], [-1], [5, 4, 3]];
export const atlas = rows.flat();
export const movePin = function(selection: number, x: number, y: number) {
	const id = atlas[selection] ?? storyPin;
	if (x) return (selection + x + atlas.length) % atlas.length;
	const row = rows.findIndex(r => r.includes(id));
	const next = rows[(row + y + rows.length) % rows.length];
	if (!next) return 0;
	const col = rows[row]?.indexOf(id) ?? 0;
	const offset = col - Math.floor((rows[row]?.length ?? 1) / 2);
	const target = next[Math.max(0, Math.min(next.length - 1, Math.floor(next.length / 2) + offset))];
	return atlas.indexOf(target ?? storyPin);
};
const pos = function(p: Point) { return 'left:' + (p.x + 360) / 7.2 + '%;top:' + (p.z + 180) / 3.6 + '%'; };
let contours = '';
const relief = function() {
	if (contours) return contours;
	const tint = ['#274f5a', '#897157', '#706548', '#535d3e', '#294d40', '#315147', '#253d3a', '#384952', '#465965', '#617789', '#85959c',
		'#ab512c', '#ce773f', '#823b2c', '#165769', '#287e84', '#3e6574'];
	const lines: string[] = [];
	for (let z = -180; z < 180; z += 4) {
		for (let x = -344; x < 344; x += 4) {
			const side = Math.abs(x + 2);
			if (side > rim && Math.abs(z + 2) > (side < neck ? throat : breadth)) continue;
			const h = height(x, z);
			const band = x < -rim ? h > 7 ? 13 : h > 4 ? 12 : 11 : x >= rim ? h > 4.5 ? 16 : h > 3.9 ? 15 : 14 :
				z > 165 ? 0 : z > 80 ? h > 1.4 ? 2 : 1 : z > -60 ? h > 5 ? 5 : h > 3.2 ? 4 : 3 :
				h > 17 ? 10 : h > 15 ? 9 : h > 11 ? 8 : h > 8 ? 7 : 6;
			lines[band] = (lines[band] ?? '') + 'M' + x + ' ' + z + 'h4v4h-4Z';
		}
	}
	const drawing = lines.map((line, i) => '<path d="' + line + '" fill="' + tint[i] + '" stroke="' + tint[i] + '" stroke-width=".65"/>').join('');
	const paths = '<path d="M0 -137 Q-10 -50 0 16T0 126 M-110 119L-112 7 -112 -121 0 -137 112 -115 112 -4 107 111 0 126Z M-300 0L-112 7 0 -34 112 -4 244 0 296 -43 316 32 M-112 7 0 16 112 -4" fill="none" stroke="#f3da92" opacity=".7" stroke-dasharray="3 5"/>';
	const pools = waters.map(p => '<circle cx="' + p.x + '" cy="' + p.z + '" r="' + (p.radius + 1) + '" fill="#62deed"/>').join('');
	contours = '<svg class="relief" viewBox="-360 -180 720 360" aria-hidden="true">' + drawing + paths + pools + '</svg>';
	return contours;
};
export const storyTravel = function(game: Game) {
	const target = game.story.point;
	if (!game.safe || (game.s.ended && game.s.trail === 'river') || distance(target, game.hero) < 10) return;
	if (target === home) return { id: -1, name: 'Hollow den' };
	return crossings.find(c => reached(game.s, c.key) && region(target) === c.key && region(game.hero) !== c.key);
};
export const mapView = function(game: Game, selection: number) {
	const s = game.s;
	const index = atlas[selection] ?? storyPin;
	const song = game.story;
	const story = index === storyPin;
	const cross = crossings.find(c => c.id === index);
	const p = packs[index], destination = story ? song.point : cross?.point ?? p ?? home;
	const claimed = s.wins.includes(index) || index === -1;
	const pins = atlas.map(function(id, i) {
		if (id === storyPin) return '';
		const cut = crossings.find(c => c.id === id);
		const ours = cut ? reached(s, cut.key) : s.wins.includes(id) || id === -1;
		// Put travel pins at the pass mouths, clear of the first singing stone.
		const point = cut ? { x: Math.sign(cut.point.x) * (rim + 6), z: 0 } : packs[id] ?? home;
		const icon = cut ? ours ? symbols.paw : symbols.lock : id === -1 ? symbols.den : ours ? symbols.paw : String(id + 1);
		return '<button class="pin ' + (i === selection ? 'selected ' : '') + (ours ? 'ours' : cut ? 'sealed' : '') +
			'" data-pin="' + i + '" style="' + pos(point) + '" aria-label="' + (cut?.name ?? packs[id]?.name ?? 'Hollow den') + '">' +
			icon + '</button>';
	}).join('');
	const landsOpen = crossings.map(c => '<span class="outland ' + c.key + (reached(s, c.key) ? '' : ' closed') + '">' + c.name + '</span>').join('');
	const memories = echoes.map((e, i) => s.memories.includes(i) ? '' : '<i class="memory" style="' + pos(e) + '"></i>').join('');
	const secrets = caches.map((c, i) => !reached(s, c.x < 0 ? 'gorge' : 'fen') || s.caches.includes(i) ? '' :
		'<i class="memory cache" style="' + pos(c) + '"></i>').join('');
	const calls = reached(s, 'fen') ? stones.map((p, i) => '<i class="note" style="' + pos(p) + '">' + (i + 1) + '</i>').join('') : '';
	const direct = storyTravel(game);
	const name = story ? song.title : cross?.name ?? p?.name ?? 'Hollow den';
	const locked = cross && !reached(s, cross.key);
	const status = story ? song.task + ' · ' + song.prize : cross ? locked ? 'Trail sealed' : 'Trail open' :
		p ? claimed ? 'Held by the Hollow pack' : p.clan + ' · ' + p.alpha + ' · ' + (p.guards - (s.guards[index] ?? 0)) + ' guards' : '';
	const memo = story ? song.hint : cross ? locked ? cross.need : cross.description : p ? claimed ? p.tale : p.tactic : 'Return to Rowan and Pip to rest and recover.';
	const action = story ? direct ? 'Travel to ' + direct.name : 'Follow Mother’s song' : locked ? 'Show main trail' :
		claimed || cross ? game.safe ? 'Travel here' : 'Leave combat to travel' : 'Track alpha';
	return `<div class="atlas"><div class="chart">
		<button class="song-pin ${story ? 'selected' : ''}" data-pin="0">${symbols.gem} Mother’s song · ${song.task}</button>
		<div class="map">${relief()}${landsOpen}${pins}${memories}${secrets}${calls}<i class="waypoint" style="${pos(song.point)}"></i><i class="you" style="${pos(s)}"></i></div>
		<div class="legend">● You &nbsp; ◇ Story &nbsp; <em>● Spring &nbsp; ◆ Memory${calls ? ' &nbsp; ① Stone' : ''}</em> &nbsp; ◆ Cache</div></div>
		<div class="info"><small>${lands[region(destination)]} · ${Math.round(distance(destination, s))} m</small>
		<h2>${name}</h2><b>${status}</b><p>${memo}</p><button data-go="travel" class="primary">${action}</button></div></div>`;
};
