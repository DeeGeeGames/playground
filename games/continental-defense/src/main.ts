import { html, render } from 'lit-html';
import { mountGame } from '../../../shared/lifecycle';
import { createAudio } from './audio';
import { countries, type Country } from './europe';
import { advance, counterattack, destinations, fortify, move, newMission, start, type Game } from './game';
import { bindInputs } from './input';
import { home, layout, map, markers, navigate, type Point } from './map';
import { dialog, panel, summary, tools, type Device, type Menu } from './panel';

const directions = new Map(Object.entries({
	left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
	up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
}));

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
	let sound = true;
	let game = start();
	let selected = game.mission.opening[0].to;
	const undo: Game[] = [];
	let moving = false;
	let menu: Menu | undefined;
	let fullscreenError = false;
	let device: Device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
	let camera = home;
	let notice = 0;
	const play = function (cue: Parameters<typeof audio.play>[0]) {
		if (sound) audio.play(cue);
	};

	const viewport = function () {
		return layout(surface.clientWidth || 1, surface.clientHeight || 1, camera);
	};
	const drawMap = function () {
		const report = notice ? game.reports.at(-1) : undefined;
		render(map(game, selected, moving, viewport(), report), surface);
		render(html`${tools(sound, camera.zoom)}
			${moving ? html`<div class="notice">Choose a highlighted neighbor</div>`
				: report ? html`<div class="notice">${summary(report)}</div>` : ''}`, overlay);
	};
	const drawMenu = function () {
		const fullscreen = document.fullscreenElement === root;
		const label = fullscreen ? 'Exit fullscreen' : document.fullscreenEnabled ? 'Fullscreen' : undefined;
		render(menu ? dialog(menu, game, device, fullscreenError ? 'Fullscreen failed · Retry' : label) : '', modal);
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
		drawMap();
		render(panel(game, selected, moving, device, undo.length > 0), sidebar);
		drawMenu();
	};
	const reveal = function () {
		const { left, top, w, h, token } = viewport();
		const { x, y } = markers[selected];
		if (x < left + 50 * token || x > left + w - 50 * token || y < top + 60 * token || y > top + h - 60 * token) {
			camera = { x, y, zoom: camera.zoom };
		}
	};
	const zoom = function (factor: number, anchor?: Point) {
		if (menu) return;
		const view = viewport();
		const zoom = Math.max(1, Math.min(4, camera.zoom * factor));
		const location = anchor ? {
			x: view.left + anchor.x / view.scale,
			y: view.top + anchor.y / view.scale,
		} : markers[selected];
		const ratio = anchor ? camera.zoom / zoom : 0;
		camera = zoom === 1 ? home : {
			x: location.x + (view.left + view.w / 2 - location.x) * ratio,
			y: location.y + (view.top + view.h / 2 - location.y) * ratio,
			zoom,
		};
		drawMap();
	};

	const order = function (next: Game, cue: 'build' | 'move') {
		if (next === game) return;
		undo.push(game);
		game = next;
		moving = false;
		play(cue);
		draw();
	};
	const select = function (id: Country, confirm = true) {
		if (menu || (moving && !destinations(game).includes(id))) return;
		selected = id;
		reveal();
		if (moving && confirm) order(move(game, id), 'move');
		else {
			play('select');
			draw();
		}
	};
	const stopNotice = function () {
		window.clearTimeout(notice);
		notice = 0;
	};
	const open = function (next?: Menu) {
		menu = next;
		fullscreenError = false;
		sidebar.inert = !!menu;
		overlay.inert = !!menu;
		draw();
		if (menu) {
			element('.dialog-copy').scrollTop = 0;
			element('.menu-actions button').focus();
		}
	};
	const end = function (order: 'hold' | 'counterattack') {
		stopNotice();
		game = advance(game, order);
		undo.length = 0;
		const loss = game.reports.at(-1)?.some(r => r.power > r.defense);
		play(game.result === 'won' ? 'won' : loss ? 'loss' : 'held');
		if (game.result !== 'playing') return open('result');
		selected = game.attacks.find(attack => attack.followUp)?.to ?? game.attacks[0]?.to ?? selected;
		reveal();
		notice = window.setTimeout(function () {
			notice = 0;
			drawMap();
		}, 3200);
		open();
	};

	const menuAction = function (action: string) {
		if (action === 'fullscreen') return void toggleFullscreen();
		if (menu === 'counter' && (action === 'hold' || action === 'counterattack')) return end(action);
		const direction = directions.get(action);
		if (direction) {
			if (direction.x || menu === 'help' || menu === 'history') {
				element('.dialog-copy').scrollBy({ top: (direction.y || direction.x) * 85 });
				return;
			}
			const options = Array.from(modal.querySelectorAll<HTMLElement>('.menu-actions > *'));
			const i = options.findIndex(option => option === document.activeElement);
			options[(i + direction.y + options.length) % options.length]?.focus();
		} else if (action === 'confirm' || (action === 'end' && menu !== 'counter')) {
			if (document.activeElement instanceof HTMLElement && modal.contains(document.activeElement)) document.activeElement.click();
		} else if (action === 'new' || action === 'retry') {
			stopNotice();
			game = action === 'new' ? newMission(game) : start(game.mission);
			selected = game.mission.opening[0].to;
			moving = false;
			camera = home;
			undo.length = 0;
			open();
		} else if (action === 'history' || action === 'help') {
			open(action);
		} else if (['close', 'orders', 'back', 'cancel'].includes(action)) {
			open(game.result === 'playing' ? undefined : 'result');
		}
	};

	const action = function (key: string) {
		if (menu) return menuAction(key);
		const direction = directions.get(key);
		const options = destinations(game);
		if (direction) return select(navigate(selected, direction, moving ? options : countries), false);
		switch (key) {
			case 'previous':
			case 'next': {
				const ids = moving ? options : game.attacks.map(a => a.to);
				const followUp = game.attacks.find(attack => attack.followUp)?.followUp;
				if (!moving && followUp) ids.push(followUp.to);
				const index = ids.indexOf(selected);
				const offset = key === 'next' ? index + 1 : index <= 0 ? ids.length - 1 : index - 1;
				const id = ids[offset] ?? ids[0];
				if (id) select(id, false);
				return;
			}
			case 'confirm':
			case 'build':
				if (moving) order(move(game, selected), 'move');
				else order(fortify(game, selected), 'build');
				return;
			case 'move':
				if (options.includes(selected)) return order(move(game, selected), 'move');
				if (options[0]) {
					moving = true;
					select(options[0], false);
				}
				return;
			case 'back':
				if (!moving) return open('orders');
				moving = false;
				break;
			case 'cancel':
			case 'undo':
				if (moving) moving = false;
				else game = undo.pop() ?? game;
				break;
			case 'help':
			case 'history':
			case 'orders': return open(key);
			case 'end':
				if (moving) return;
				if (counterattack(game)) return open('counter');
				return end('hold');
			case 'sound': sound = !sound; play('select'); break;
			case 'center': camera = home; break;
			case 'in': return zoom(1.5);
			case 'out': return zoom(1 / 1.5);
		}
		draw();
	};

	const observer = new ResizeObserver(drawMap);
	let unbind: (() => void) | undefined;
	const dispose = async function () {
		stopNotice();
		document.removeEventListener('fullscreenchange', syncFullscreen);
		observer.disconnect();
		unbind?.();
		if (document.fullscreenElement === root) await document.exitFullscreen().catch(console.error);
		render('', root);
		await audio.dispose();
	};
	try {
		draw();
		document.addEventListener('fullscreenchange', syncFullscreen);
		observer.observe(surface);
		unbind = bindInputs(root, surface, {
			action, select, zoom,
			device(next) {
				if (device === next) return;
				device = next;
				draw();
			},
			pan(dx, dy) {
				if (menu || camera.zoom === 1) return;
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
