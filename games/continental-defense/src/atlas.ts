import { html, svg } from 'lit-html';
import coast from './coast.json';
import world from './world.json';
import type { Game, Mission, Report } from './game';
import { continents, locations, names, type Continent, type Country } from './geography';
import { links } from './routes';

export interface Point {
	readonly x: number;
	readonly y: number;
}
export type Markers = Readonly<Record<Country, Point>>;

// Paths and anchors share centidegrees, positive south. For Pacific missions,
// put the date line inside the map instead of cutting Oceania in two.
const wrap = function (ids: readonly Country[], seam: number) {
	const markers: Record<Country, Point> = { ...world };
	for (const id of ids) {
		const { x, y } = world[id];
		if (x < seam) markers[id] = { x: x + 36000, y };
		if (x > seam + 36000) markers[id] = { x: x - 36000, y };
	}
	return markers;
};

export const project = function (mission: Mission) {
	const regions = mission.continents;
	const polar = regions.length === 1 && regions[0] === 'Antarctica';
	const pacific = regions.includes('Oceania') || (regions.includes('Asia') && regions.includes('North America'));
	const atlantic = regions.includes('Europe') || regions.includes('Africa');
	const americas = regions.includes('North America') || regions.includes('South America');
	const seam = !pacific || (atlantic && americas) ? -18000 : atlantic ? -10000 : 0;
	const markers = polar ? { ...world, ...coast.stations } : wrap(mission.countries, seam);
	const xs = mission.countries.map(id => markers[id].x);
	const ys = mission.countries.map(id => markers[id].y);
	const left = Math.min(...xs);
	const right = Math.max(...xs);
	const top = Math.min(...ys);
	const bottom = Math.max(...ys);
	const home = polar ? { x: 0, y: -250, zoom: 1 }
		: { x: (left + right) / 2, y: (top + bottom) / 2, zoom: 1 };
	const width = polar ? 5700 : right - left + 1500;
	const height = polar ? 5600 : bottom - top + 1400;
	return { markers, home, width, height, polar, seam, countries: mission.countries, maxZoom: 128 };
};

export const worldLayout = function (projection: ReturnType<typeof project>, width: number, height: number, camera: Point & { zoom: number }) {
	const { home, polar } = projection;
	const scale = Math.min(width * .92 / projection.width, height * .78 / projection.height) * camera.zoom;
	const w = width / scale;
	const h = height / scale;
	const wrapping = !polar && w < 36000 && camera.zoom > 1;
	const x = wrapping ? camera.x - Math.floor((camera.x + 18000) / 36000) * 36000
		: Math.max(home.x - projection.width / 2, Math.min(home.x + projection.width / 2, camera.x));
	const y = polar ? Math.max(-3050, Math.min(2550, camera.y)) : Math.max(-9000, Math.min(9000, camera.y));
	const seam = wrapping ? x - 18000 : projection.seam;
	const markers = wrapping ? wrap(projection.countries, seam) : projection.markers;
	const size = width < 510 || height < 400 ? .74 : .92;
	return { left: x - w / 2, top: y - h / 2, w, h, scale, token: size / scale, markers, polar, seam };
};

const ice = svg`<g class="ice">
	<path d=${coast.polar}/>
	${[1000, 2000, 3000].map(r => svg`<circle r=${r}/>`)}
	${Array.from({ length: 6 }, (_, i) => svg`<path transform="rotate(${i * 30})" d="M0-3600V3600"/>`)}
</g>`;

export const terrain = function (game: Game, selected: Country, eligible: readonly Country[], view: ReturnType<typeof worldLayout>) {
	if (view.polar) return ice;
	const { countries, continents } = game.mission;
	const copies = view.seam === -18000 ? [0] : [0, view.seam < -18000 ? -36000 : 36000];
	return svg`
		<defs>
			<pattern id="grid" width="1000" height="1000" patternUnits="userSpaceOnUse">
				<path d="M0 1000V0H1000" fill="none" stroke="#72d5eb33" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
			</pattern>
			<clipPath id="extent"><rect x=${view.seam} y="-9000" width="36000" height="18000"/></clipPath>
		</defs>
		<g clip-path="url(#extent)">
			${copies.map(offset => svg`<g transform="translate(${offset} 0)">
				<image href="./earth.webp" x="-18000" y="-9000" width="36000" height="18000" opacity=".28"/>
				<rect x="-18000" y="-9000" width="36000" height="18000" fill="url(#grid)"/>
				${continents.includes('Antarctica') ? svg`<path d=${coast.ice} class="ice-sheet"/>` : ''}
				${countries.map(id => world[id].path ? svg`<use href="#${id}" data-id=${id}
					class="land ${game.infested.includes(id) ? 'outbreak' : ''} ${eligible.includes(id) ? 'eligible' : ''}"/>` : '')}
				<g class="boundaries">
					<path d=${coast.shore}/>
					<path d=${coast.rank1}/>
					<path d=${coast.rank2} stroke-dasharray="5 3"/>
					<path d=${coast.rank3} stroke-dasharray="1 3"/>
				</g>
				${game.infested.map(id => svg`<use href="#${id}" fill="url(#hatch)" class="stripes"/>`)}
				<use class="outline ${game.infested.includes(selected) ? 'enemy' : ''}" href="#${selected}"/>
			</g>`)}
		</g>`;
};

export const overview = function (selected: readonly Continent[]) {
	return html`<svg class="overview" viewBox="-18200 -9200 36400 18400">
		${continents.map(region => svg`<g class=${selected.includes(region) ? 'chosen' : ''}>
			${region === 'Antarctica' ? svg`<path d=${coast.ice}/>`
				: locations(region).map(id => svg`<path d=${world[id].path} fill-rule="evenodd"/>`)}
		</g>`)}
	</svg>`;
};

// Mark non-border routes around the current selection or the moving reserve.
export const crossings = function (game: Game, selected: Country, moving: boolean, markers: Markers) {
	const focus = moving ? game.reserve : selected;
	return links.filter(([a, b]) => a === focus || b === focus).map(function ([a, b]) {
		if (!game.mission.countries.includes(a) || !game.mission.countries.includes(b)) return '';
		return segments(markers[a], markers[b], (from, to) => svg`<path class="crossing" d="M${from.x} ${from.y} L${to.x} ${to.y}"/>`);
	});
};

// Duplicate a seam-crossing route at the two edges. The map clip keeps
// the visible halves, including the arrowhead on the destination side.
export const segments = function <T>(from: Point, to: Point, draw: (from: Point, to: Point) => T) {
	if (Math.abs(from.x - to.x) <= 18000) return draw(from, to);
	const offset = from.x < to.x ? 36000 : -36000;
	return [draw(from, { x: to.x - offset, y: to.y }), draw({ x: from.x + offset, y: from.y }, to)];
};

type View = ReturnType<typeof worldLayout>;
interface Box extends Point { width: number; height: number }

// At overview scale, pin the important shields first. Quiet locations remain
// selectable as dots until there's room for the full shield and name.
export const pins = function (game: Game, selected: Country, eligible: readonly Country[], view: View, hits: readonly Report[]) {
	const impacts = hits.flatMap(hit => hit.liberated ? [hit.to, hit.from] : [hit.to]);
	const priority = new Set([...impacts, selected, ...eligible, ...game.attacks.flatMap(a => [a.to, a.from, a.followUp?.to]),
		game.reserve, ...game.mission.protect, game.gathering]);
	const remaining = game.mission.countries.filter(id => !priority.has(id));
	remaining.sort((a, b) => Number(game.infested.includes(b)) - Number(game.infested.includes(a)) || world[b].rank - world[a].rank);
	const { left, top, w, h, token, markers } = view;
	const placed: Record<Country, Point> = { ...markers };
	const boxes: Box[] = [];
	const small = w * view.scale < 540 || h * view.scale < 410;
	const padding = (small ? 43 : 76) / view.scale;
	const room = function (box: Box) {
		const half = box.width / 2;
		return box.x - half > left && box.x + half < left + w
			&& box.y - box.height / 2 > top + padding && box.y + box.height / 2 < top + h - padding;
	};
	const clear = function (box: Box) {
		return boxes.every(b => Math.abs(b.x - box.x) * 2 >= b.width + box.width || Math.abs(b.y - box.y) * 2 >= b.height + box.height);
	};
	const shields: Country[] = [];
	const dots: Country[] = [];
	const visible = function (p: Point) {
		return p.x >= left && p.x <= left + w && p.y >= top && p.y <= top + h;
	};
	const labels = new Map<Country, Point>();
	const label = function (id: Country) {
		const { x, y } = placed[id];
		const width = (names[id].length * (small ? 9 : 7.5) + 9) * token;
		const gap = width / 2 + 23 * token;
		for (const [dx, dy] of [[0, 39], [0, -44], [gap / token, 0], [-gap / token, 0]] as const) {
			const box = { x: x + dx * token, y: y + dy * token, width, height: 21 * token };
			if (!clear(box) || !room(box)) continue;
			boxes.push(box);
			labels.set(id, { x: dx, y: dy + 5 });
			break;
		}
	};
	for (const id of priority) {
		if (!id || !visible(markers[id])) continue;
		const { x, y } = markers[id];
		const width = impacts.includes(id) ? 96 : game.reserve === id ? 81 : 46;
		const box = { x, y, width: width * token, height: 52 * token };
		// Separate close fronts and tether displaced markers to their actual sites.
		for (let i = 0; i < 48 && (!clear(box) || !room(box)); i++) {
			const angle = i * Math.PI / 4;
			const distance = (1 + Math.floor(i / 8)) * 56 * token;
			const point = { x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance };
			const candidate = { ...box, ...point };
			if (room(candidate) && clear(candidate)) {
				box.x = point.x;
				box.y = point.y;
				break;
			}
		}
		placed[id] = box;
		boxes.push(box);
		shields.push(id);
	}
	shields.forEach(label);
	for (const id of remaining) {
		const point = markers[id];
		if (!visible(point)) continue;
		const box = { ...point, width: 54 * token, height: 50 * token };
		const important = game.infested.includes(id) || game.levels[id] !== undefined;
		if (clear(box) && room(box) && (important || view.scale * world[id].rank > 20 || view.polar || view.scale > .16)) {
			boxes.push(box);
			label(id);
			if (labels.has(id) || important) {
				shields.push(id);
				continue;
			}
			boxes.pop();
		}
		dots.push(id);
	}
	return { placed, shields, dots, labels };
};
