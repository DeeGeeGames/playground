import { html, render } from 'lit-html';
import { mountGame } from '../../../shared/lifecycle';
import { createAudio } from './audio';
import { begin, issue, load, save, undoOrder, type Campaign, type Sound } from './campaign';
import { dialog, summary, type Menu } from './dialog';
import { continents, isContinent, isCountry, names, type Continent, type Country } from './geography';
import { counterattack, destinations, missions, resolve, start, worldMission, type Game, type Mission } from './game';
import { bindInputs } from './input';
import { layout, map, navigate, projection, type Effect, type Point } from './map';
import { panel, tools, type Device } from './panel';

const directions = new Map(Object.entries({
	left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
	up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
}));

const initialSelection = function (game: Game) {
	return game.attacks.find(a => game.mission.protect.includes(a.to))?.to
		?? game.attacks.find(a => a.followUp)?.to ?? game.attacks[0]?.to ?? game.mission.opening[0].to;
};

const mount = async function (root: HTMLElement) {
	render(html`<div class="board"><div class="surface"></div><div class="overlay"></div></div>
		<aside></aside><div class="modal"></div>`, root);
	const element = function (selector: string) {
		const node = root.querySelector<HTMLElement>(selector);
		if (!node) throw new Error(`Missing ${selector}`);
		return node;
	};
	const surface = element('.surface');
	const overlay = element('.overlay');
	const sidebar = element('aside');
	const modal = element('.modal');
	const audio = createAudio();
	const profile = load();
	let { campaign, records, sound, music, volume, local } = profile;
	let selected = initialSelection(campaign.game);
	let moving = false;
	let menu: Menu | undefined;
	let pending: Mission | undefined;
	let fullscreenError = false;
	let device: Device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
	let atlas = projection(campaign.game);
	let camera = atlas.home;
	let regions: readonly Continent[] = [];
	let effect: Effect | undefined;
	let effectTimer = 0;
	let battleTimer = 0;
	const parents: { menu: Menu; focus: number; scroll: number }[] = [];

	const persist = function (next: Campaign) {
		({ records, local } = save(profile.slot, next, records, sound, music, volume));
	};
	const viewport = function () {
		return layout(atlas, surface.clientWidth || 1, surface.clientHeight || 1, camera);
	};
	const drawMap = function () {
		const { game } = campaign;
		render(map(game, selected, moving, viewport(), effect), surface);
		const hits = effect?.type === 'report' && game.result === 'playing' ? effect.hits : undefined;
		const fallen = hits?.filter(hit => hit.power > hit.defense);
		const liberated = hits?.find(hit => hit.liberated);
		const stalled = hits?.find(hit => hit.followUp && hit.power <= hit.defense);
		const short = liberated ? `${names[liberated.from]} liberated`
			: stalled ? 'Offensive stopped' : fallen?.length ? `${fallen.length} fallen` : 'All held';
		render(html`${tools(sound, camera.zoom, atlas.maxZoom, device, audio.blocked)}
			${!local ? html`<button class="unsaved" data-action="orders">Not saved · Menu</button>` : ''}
			${moving ? html`<div class="notice move-prompt">
				${game.mission.continents.length ? html`
					<button data-action="previous">‹</button> Pick a destination <button data-action="next">›</button>
				` : 'Pick a marked neighbor'}
			</div>`
				: hits ? html`<div class="notice report">${summary(hits)}</div>
					<button class="flash-report" data-action="history">${short} · Log</button>` : ''}`, overlay);
	};
	const drawMenu = function () {
		const fullscreen = document.fullscreenElement === root;
		const label = fullscreen ? 'Exit fullscreen' : document.fullscreenEnabled ? 'Fullscreen' : undefined;
		render(menu ? dialog(menu, campaign.game, {
			device, sound, volume, blocked: audio.blocked, fullscreen: fullscreenError ? 'Fullscreen failed · Tap to retry' : label, records, pending, local,
			regions, inProgress: campaign.orders.length > 0,
		}) : '', modal);
	};
	const syncFullscreen = function () {
		fullscreenError = false;
		drawMenu();
	};
	const toggleFullscreen = async function () {
		try {
			if (document.fullscreenElement === root) await document.exitFullscreen();
			else await root.requestFullscreen();
		} catch {
			fullscreenError = true;
			drawMenu();
		}
	};
	const draw = function () {
		const { game } = campaign;
		audio.update(sound, volume, game.result !== 'playing' ? 'end' : menu ? 'menu' : game.turn >= 7 ? 'pressure' : 'orders');
		const busy = !!menu || !!battleTimer;
		sidebar.inert = busy;
		overlay.inert = busy;
		surface.inert = busy;
		drawMap();
		if (game.result === 'playing') {
			render(panel(game, selected, moving, device, campaign.undo.length > 0), sidebar);
			const threats = element('.threats');
			if (!busy && threats.scrollHeight > threats.clientHeight) {
				threats.querySelector(`[data-country="${selected}"]`)?.scrollIntoView({ block: 'nearest' });
			}
		} else {
			render(html`<section class="last-wave">
				<div class="eyebrow">${game.mission.name} · Turn ${game.turn}</div>
				<h2>Final battles</h2>
				<div class="results">${summary(game.reports.at(-1) ?? [], true)}</div>
			</section>`, sidebar);
		}
		drawMenu();
	};
	const reveal = function () {
		if (camera.zoom === 1) return;
		const { left, top, w, h, token, markers } = viewport();
		const { x, y } = markers[selected];
		if (x < left + 50 * token || x > left + w - 50 * token || y < top + 60 * token || y > top + h - 60 * token) {
			camera = { x, y, zoom: camera.zoom };
		}
	};
	const zoom = function (factor: number, anchor?: Point) {
		if (menu || battleTimer) return;
		const view = viewport();
		const zoom = Math.max(1, Math.min(atlas.maxZoom, camera.zoom * factor));
		const location = anchor ? {
			x: view.left + anchor.x / view.scale,
			y: view.top + anchor.y / view.scale,
		} : view.markers[selected];
		const ratio = anchor ? camera.zoom / zoom : 0;
		camera = zoom === 1 ? atlas.home : {
			x: location.x + (view.left + view.w / 2 - location.x) * ratio,
			y: location.y + (view.top + view.h / 2 - location.y) * ratio,
			zoom,
		};
		drawMap();
	};

	const animate = function (next?: Effect) {
		window.clearTimeout(effectTimer);
		effect = next;
		if (effect) effectTimer = window.setTimeout(function () {
			effect = undefined;
			drawMap();
		}, effect.type === 'report' ? 2600 : 1100);
	};
	const order = function (type: 'build' | 'move') {
		const next = issue(campaign, { type, id: selected });
		if (next === campaign) return audio.play('denied');
		const from = campaign.game.reserve;
		animate(type === 'move' && from ? { type, from, to: selected } : { type: 'build', to: selected });
		campaign = next;
		persist(next);
		moving = false;
		audio.play(type);
		draw();
	};
	const select = function (id: Country, confirm = true) {
		if (menu || battleTimer || !campaign.game.mission.countries.includes(id)) return;
		if (moving && !destinations(campaign.game).includes(id)) return audio.play('denied');
		if (effect?.type === 'report') animate();
		selected = id;
		reveal();
		if (moving && confirm) order('move');
		else {
			audio.play('select');
			draw();
		}
	};

	const options = function () {
		return Array.from(modal.querySelectorAll<HTMLElement>('.menu-actions > *'));
	};
	let focus = 0;
	const trackFocus = function () {
		const index = options().findIndex(option => option === document.activeElement);
		if (index >= 0) focus = index;
	};
	const show = function (next?: Menu, index = 0, scroll = 0) {
		menu = next;
		fullscreenError = false;
		draw();
		if (next) {
			focus = index;
			element('.dialog-copy').scrollTop = scroll;
			options()[focus]?.focus();
		}
	};
	const open = function (next: Menu) {
		if (menu === next) return;
		if (menu) parents.push({ menu, focus, scroll: element('.dialog-copy').scrollTop });
		if (effect?.type === 'report') animate();
		const review = next === 'commit' && resolve(campaign.game, 'counterattack').result === 'lost';
		show(next, review ? (counterattack(campaign.game) ? 2 : 1) : 0);
		audio.play(next === 'commit' ? review ? 'denied' : 'counter' : 'select');
	};
	const back = function () {
		if (menu === 'result' || menu === 'title') return;
		const parent = parents.pop();
		show(parent?.menu, parent?.focus, parent?.scroll);
		audio.play('undo');
	};
	const restart = function () {
		const { game } = campaign;
		campaign = begin(pending ? start(pending) : start(game.mission, game.seed));
		persist(campaign);
		selected = initialSelection(campaign.game);
		atlas = projection(campaign.game);
		moving = false;
		camera = atlas.home;
		parents.length = 0;
		animate();
		show();
		audio.play('move');
	};
	const replace = function (mission?: Mission) {
		pending = mission;
		if (campaign.game.result === 'playing' && campaign.orders.length) return open('restart');
		restart();
	};

	const end = function (type: 'hold' | 'counterattack') {
		const next = issue(campaign, { type });
		// Commit before the visual sequence, even if the page closes mid-strike.
		persist(next);
		parents.length = 0;
		animate();
		camera = atlas.home;
		surface.classList.add('firing');
		audio.play('attack');
		battleTimer = window.setTimeout(function () {
			surface.classList.remove('firing');
			campaign = next;
			const { game } = next;
			const hits = game.reports.at(-1) ?? [];
			animate({ type: 'report', hits });
			const loss = hits.find(hit => hit.power > hit.defense);
			const stalled = hits.some(hit => hit.followUp && hit.power <= hit.defense);
			audio.play(hits.some(hit => hit.liberated) ? 'liberated' : stalled ? 'stalled' : loss ? 'loss' : 'held');
			if (game.result === 'playing') {
				battleTimer = 0;
				selected = initialSelection(game);
			} else {
				selected = loss?.to ?? selected;
				battleTimer = window.setTimeout(function () {
					battleTimer = 0;
					animate();
					show('result');
					audio.play(game.result === 'won' ? 'won' : 'lost');
				}, 1450);
			}
			draw();
		}, 420);
		show();
	};

	const setSound = function (next: Sound) {
		sound = next;
		if (sound !== 'muted') music = sound === 'full';
		persist(campaign);
		draw();
		audio.unlock();
		audio.play('select');
	};
	const menuAction = function (action: string) {
		if (menu === 'title' && action === 'start') {
			show(campaign.game.result === 'playing' ? undefined : 'result');
			return audio.play('select');
		}
		if (action === 'title') {
			parents.length = 0;
			moving = false;
			return show('title');
		}
		if (action === 'fullscreen') return void toggleFullscreen();
		if (action === 'settings') return open('settings');
		if (action === 'volume') {
			volume = volume === 100 ? 40 : volume + 30;
			return setSound(sound);
		}
		if (action === 'mix') return setSound(sound === 'full' ? 'effects' : sound === 'effects' ? 'muted' : 'full');
		if (menu === 'commit' && (action === 'hold' || action === 'counterattack')) return end(action);
		if (menu === 'continents') {
			if (action === 'launch' && regions.length) return replace(worldMission(regions));
			if (isContinent(action) || action === 'all') {
				if (action === 'all') regions = regions.length === continents.length ? [] : continents;
				else regions = regions.includes(action) ? regions.filter(c => c !== action) : [...regions, action];
				drawMenu();
				return audio.play('select');
			}
		}
		if (menu === 'orders' && action === 'index') return open('index');
		if (menu === 'index' && isCountry(action) && campaign.game.mission.countries.includes(action)) {
			parents.length = 0;
			moving = false;
			menu = undefined;
			const { x, y } = atlas.markers[action];
			camera = { x, y, zoom: Math.max(4, camera.zoom) };
			return select(action, false);
		}
		if (menu === 'operations') {
			const mission = missions.find(m => m.reserve === action);
			if (mission) return replace(mission);
		}
		const direction = directions.get(action);
		if (direction) {
			if (menu === 'continents') {
				const buttons = options();
				const step = direction.x || direction.y * 2;
				let index = focus;
				do {
					index = (index + step + buttons.length) % buttons.length;
				} while (buttons[index]?.matches(':disabled'));
				buttons[index]?.focus();
				return audio.play('select');
			}
			if (menu === 'index' && direction.x) {
				const buttons = options();
				buttons[Math.max(0, Math.min(buttons.length - 1, focus + direction.x * 10))]?.focus();
				return audio.play('select');
			}
			if (direction.x || menu === 'help' || menu === 'history') {
				element('.dialog-copy').scrollBy({ top: (direction.y || direction.x) * 85 });
				return;
			}
			const buttons = options();
			buttons[(focus + direction.y + buttons.length) % buttons.length]?.focus();
			audio.play('select');
		} else if (action === 'confirm') {
			options()[focus]?.click();
		} else if (action === 'new') {
			regions = campaign.game.mission.continents;
			open('continents');
		} else if (action === 'classic') {
			open('operations');
		} else if (action === 'retry') {
			replace();
		} else if (action === 'replace') {
			restart();
		} else if (action === 'history' || action === 'help') {
			if (menu !== 'help' && menu !== 'history') open(action);
		} else if (['close', 'orders', 'back', 'cancel'].includes(action)) {
			back();
		}
	};

	const action = function (key: string) {
		if (battleTimer) return;
		if (menu) return menuAction(key);
		const { game } = campaign;
		const direction = directions.get(key);
		const options = destinations(game);
		if (direction) return select(navigate(viewport().markers, selected, direction, moving ? options : game.mission.countries), false);
		switch (key) {
			case 'previous':
			case 'next': {
				const ids = moving ? options : game.attacks.map(a => a.to);
				const forecast = game.attacks.find(attack => attack.followUp)?.followUp?.to ?? game.gathering;
				if (!moving && forecast) ids.push(forecast);
				const index = ids.indexOf(selected);
				const offset = key === 'next' ? index + 1 : index <= 0 ? ids.length - 1 : index - 1;
				const id = ids[offset] ?? ids[0];
				if (id) select(id, false);
				return;
			}
			case 'confirm':
			case 'build': return order(moving ? 'move' : 'build');
			case 'move':
				if (options.includes(selected)) return order('move');
				if (options[0]) {
					moving = true;
					select(options[0], false);
				} else audio.play('denied');
				return;
			case 'back':
				if (!moving) return open('orders');
				moving = false;
				break;
			case 'cancel':
			case 'undo':
				if (moving) moving = false;
				else {
					if (!campaign.undo.length) return audio.play('denied');
					campaign = undoOrder(campaign);
					persist(campaign);
				}
				animate();
				audio.play('undo');
				break;
			case 'index':
				if (game.mission.continents.length) open('index');
				return;
			case 'help':
			case 'history':
			case 'orders': return open(key);
			case 'end':
				if (moving) return audio.play('denied');
				if (counterattack(game) || resolve(game).result === 'lost') return open('commit');
				return end('hold');
			case 'sound': return setSound(sound === 'muted' ? music ? 'full' : 'effects' : 'muted');
			case 'center': camera = atlas.home; break;
			case 'in': return zoom(game.mission.continents.length ? 2 : 1.5);
			case 'out': return zoom(game.mission.continents.length ? .5 : 1 / 1.5);
		}
		draw();
	};

	const observer = new ResizeObserver(drawMap);
	let unbind: (() => void) | undefined;
	const dispose = async function () {
		animate();
		window.clearTimeout(battleTimer);
		document.removeEventListener('fullscreenchange', syncFullscreen);
		modal.removeEventListener('focusin', trackFocus);
		observer.disconnect();
		unbind?.();
		if (document.fullscreenElement === root) await document.exitFullscreen().catch(console.error);
		render('', root);
		await audio.dispose();
	};
	try {
		modal.addEventListener('focusin', trackFocus);
		show('title');
		document.addEventListener('fullscreenchange', syncFullscreen);
		observer.observe(surface);
		unbind = bindInputs(root, surface, {
			action, select, zoom,
			device(next) {
				const blocked = audio.blocked;
				audio.unlock();
				if (device === next && blocked === audio.blocked) return;
				device = next;
				draw();
			},
			pan(dx, dy) {
				if (menu || battleTimer || camera.zoom === 1) return;
				const view = viewport();
				camera = {
					x: view.left + view.w / 2 + dx / view.scale,
					y: view.top + view.h / 2 + dy / view.scale,
					zoom: camera.zoom,
				};
				drawMap();
			},
		});
		return dispose;
	} catch (error) {
		await dispose();
		throw error;
	}
};

void mountGame('game', mount).then(function (dispose) {
	import.meta.hot?.dispose(() => { void dispose(); });
});
