import { mountGame } from '../../../shared/lifecycle';
import { Soundscape, type AudioScene } from './audio';
import { contracts, startBattle, startHaul, stepBattle } from './battle';
import { settle } from './career';
import { openLog } from './persistence';
import { Helm } from './controls';
import { Hud } from './hud';
import { Menu, type Captain } from './menus';
import { View } from './view';

const start = async function (root: HTMLElement) {
	const ocean = root.querySelector('#sea');
	const overlay = root.querySelector('#hud');
	const panel = root.querySelector('#panel');
	const message = root.querySelector('#toast');
	const touch = root.querySelector('#touch');
	if (!(ocean instanceof HTMLCanvasElement && overlay instanceof HTMLCanvasElement &&
		panel instanceof HTMLElement && message instanceof HTMLElement && touch instanceof HTMLElement)) throw new Error('Incomplete cockpit');
	const context = overlay.getContext('2d');
	if (!context) throw new Error('No canvas');
	const hud = new Hud(context);
	const audio = new Soundscape();
	const life = new AbortController();
	const options = { signal: life.signal };
	let view: View | undefined;
	let frame = 0;
	let last = performance.now();
	let noticeTime = 0;
	let stopped = false;
	let lost = false;
	let freeze = 0;
	let elapsed = 0;
	let finish = 0;
	const log = openLog(() => localStorage);
	const { career } = log;
	const conflict = function () {
		game.open('reload');
	};
	const toast = function (text: string) {
		message.textContent = text;
		noticeTime = performance.now() + 2800;
	};
	const volume = function () { audio.volume(career.music / 10, career.effects / 10); };
	const scene = function (): AudioScene {
		if (document.hidden) return 'silent';
		if (root.dataset['scene'] === 'ending') return 'ending';
		if (game.battle) {
			if (game.screen === 'result') return game.battle.result === 'won' ? 'victory' : 'defeat';
			if (game.screen !== 'battle') return 'pause';
			return game.battle.foes.some(foe => foe.boss) ? 'boss' : 'combat';
		}
		return root.dataset['scene'] === 'title' ? 'title' : 'port';
	};
	const game: Captain = {
		screen: 'title', career, battle: null, result: null, mission: 0,
		sound: sound => audio.play(sound),
		toast,
		save: function () {
			volume();
			const result = log.save(career);
			if (result === 'conflict') conflict();
			if (result === 'unavailable') toast('Could not save. Progress lasts until you close this page.');
		},
		open: function (screen) {
			if (game.screen === 'reload') return;
			if (screen === 'battle') {
				if (log.changed()) return conflict();
				if (lost) return toast('Waiting for graphics to reconnect');
				if (!view) return toast('WebGL 2 is required to sail');
				if (game.screen !== 'pause') {
					const run = game.mission > 12 ? career.haul : null;
					game.battle = run ? startHaul(run.seed, run.leg, run, run.hp) : startBattle(game.mission, career);
					hud.reset();
					game.result = null;
					finish = 0;
				}
				elapsed = freeze = 0;
				last = performance.now();
				root.dataset['scene'] = 'sea';
			}
			if (screen === 'result' && game.result?.voyage && game.result.ending) root.dataset['scene'] = 'ending';
			if (screen === 'port' || screen === 'title' || screen === 'ending' || screen === 'haul') {
				game.battle = null;
				game.result = null;
				root.dataset['scene'] = screen;
			}
			game.screen = screen;
			root.dataset['screen'] = screen;
			helm.clear();
			menu.draw();
			audio.scene(scene());
		},
		back: function () {
			switch (game.screen) {
				case 'reload': case 'title': return;
				case 'battle':
					if (game.battle?.result === 'playing') game.open('pause');
					break;
				case 'pause': game.open('battle'); break;
				case 'port': case 'ending': case 'haul': game.open('title'); break;
				case 'result': {
					if (game.result?.voyage) {
						if (career.haul) game.mission = 13 + career.haul.leg;
						game.open(career.haul ? 'port' : 'title');
					} else game.open(game.result?.ending ? 'ending' : 'port');
					break;
				}
				default: menu.leave();
			}
		},
	};
	const menu = new Menu(panel, game);
	const pause = function () {
		helm.clear();
		if (game.screen === 'battle') game.back();
	};
	const helm = new Helm(cmd => {
		audio.unlock();
		if (game.screen === 'battle') {
			if (cmd === 'start' || cmd === 'cancel') pause();
			return;
		}
		if (cmd === 'accept' || cmd === 'start') audio.play('confirm');
		if (cmd === 'cancel') audio.play('back');
		menu.command(cmd);
	}, () => { root.dataset['input'] = helm.device; }, () => game.screen === 'battle',
	() => { pause(); toast('Controller disconnected'); }, touch, () => audio.unlock());
	const stop = function () {
		stopped = true;
		cancelAnimationFrame(frame);
		life.abort();
		helm.dispose();
		audio.dispose();
		view?.dispose();
		panel.replaceChildren();
		touch.replaceChildren();
	};
	const play = function (dt: number, renderer: View) {
		const b = game.battle;
		if (!b || game.screen !== 'battle') return;
		if (b.result !== 'playing') {
			finish -= dt;
			if (finish <= 0) game.open('result');
			return;
		}
		if (freeze > 0) { freeze -= dt; return; }
		const tick = 1 / 120;
		elapsed += dt;
		if (elapsed < tick) return;
		const orders = helm.read(renderer, b.ship);
		while (elapsed >= tick && b.result === 'playing') {
			stepBattle(b, orders, tick);
			elapsed -= tick;
		}
		for (const effect of b.events) {
			renderer.event(effect);
			hud.event(effect);
			audio.play(effect.kind, (effect.x - b.ship.x) / 24);
			if (effect.kind === 'hurt' || effect.kind === 'sink' || effect.kind === 'special') {
				freeze = .034;
				if (career.rumble) helm.rumble(effect.kind === 'hurt' ? .91 : .65, 115);
			} else if (effect.kind === 'hit' || effect.kind === 'cast') {
				if (career.rumble) helm.rumble(.31, 62);
			}
		}
		b.events.length = 0;
		audio.scene(scene());
		audio.engine(Math.min(1, Math.hypot(b.ship.vx, b.ship.vy) / 10), b.ball.state === 'tow');
		if (b.result !== 'playing') {
			finish = .75;
			game.result = settle(career, b, contracts[b.mission]?.par ?? 0);
			game.save();
		}
	};
	const loop = function (now: number) {
		if (stopped) return;
		const dt = Math.max(0, Math.min(.1, (now - last) / 1000));
		last = now;
		if (!document.hidden && !lost) {
			if (document.hasFocus()) helm.poll(now);
			if (message.textContent && now > noticeTime) message.textContent = '';
			if (view && (root.dataset['scene'] === 'port' || root.dataset['scene'] === 'sea')) {
				play(dt, view);
				const b = game.battle;
				const width = root.clientWidth, height = root.clientHeight;
				const running = !b || game.screen === 'battle';
				if (width && height && (running || width !== view.width || height !== view.height)) {
					const region = game.mission > 12 ? Math.floor((game.mission - 13) / 6) :
						game.mission === 12 ? 3 : Math.floor(game.mission / 4);
					const head = b?.loadout.head ?? (game.mission > 12 ? career.haul?.head : undefined) ?? career.head;
					view.draw(b, { paint: career.paint, head }, dt, width, height, region);
					if (b) {
						hud.draw(view, b, dt, helm.device);
						if (helm.device === 'touch') {
							touch.style.setProperty('--boost', b.boost * 100 + '%');
							touch.style.setProperty('--charge', b.special * 100 + '%');
						}
					}
				}
			}
		}
		frame = requestAnimationFrame(loop);
	};
	try {
		root.style.setProperty('--cover', 'url("./cover.webp")');
		touch.innerHTML = '<button id="pause">Ⅱ</button><button id="move"><i></i>Steer</button><button id="aim"><i></i>Cast</button><button id="boost">Boost</button><button id="special">Burst</button>';
		root.dataset['input'] = helm.device;
		touch.querySelector('#pause')?.addEventListener('click', pause, options);
		panel.addEventListener('click', () => audio.play('confirm'), options);
		window.addEventListener('blur', pause, options);
		window.addEventListener('pagehide', () => { pause(); audio.scene('silent'); }, options);
		const checkLog = function () {
			if (log.changed()) { pause(); conflict(); }
		};
		window.addEventListener('storage', checkLog, options);
		window.addEventListener('pageshow', () => { checkLog(); audio.scene(scene()); }, options);
		document.addEventListener('visibilitychange', () => {
			if (document.hidden) pause();
			else checkLog();
			audio.scene(scene());
		}, options);
		document.addEventListener('fullscreenchange', () => menu.draw(), options);
		ocean.addEventListener('webglcontextlost', e => {
			e.preventDefault();
			lost = true; pause();
			message.textContent = 'Reconnecting graphics…';
		}, options);
		ocean.addEventListener('webglcontextrestored', () => {
			lost = false;
			if (view) view.width = 0;
			toast('Graphics restored');
		}, options);
		volume();
		game.open('title');
		if (!log.available) toast('Could not read saved progress. Playing without saving.');
		try { view = new View(ocean); }
		catch { toast('WebGL 2 is required. Enable graphics acceleration and reload.'); }
		frame = requestAnimationFrame(loop);
		return stop;
	} catch (error) {
		stop();
		throw error;
	}
};

const unmount = await mountGame('game', start);
if (import.meta.hot) import.meta.hot.dispose(() => { void unmount(); });
