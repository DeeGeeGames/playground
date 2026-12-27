import { readGamepads } from '../../shared/input';
import { mountGame, type StopGame } from '../../shared/lifecycle';
import { controls, type Action } from './controls';
import { createAudio } from './audio';
import { createView } from './view';
import { boss, choose, deploy, newRun, reroll, step } from './combat';
import { hud, menu, titleOrder, type Interface, type Page } from './ui';
import { radar } from './radar';
import { openProfile, record } from './profile';

const start = function (host: HTMLElement): Promise<StopGame> {
	const layer = function <K extends keyof HTMLElementTagNameMap>(tag: K, name: string) {
		const node = document.createElement(tag);
		node.className = name;
		host.append(node);
		return node;
	};
	const screen = layer('canvas','world'), scope = layer('canvas','scope');
	const panel = layer('div','panel'), stick = layer('div','stick'), overlay = layer('div','menu');
	stick.hidden = true;
	const view = createView(screen);
	const audio = createAudio();
	const { profile, save, available } = openProfile();
	audio.volume(profile.music / 10, profile.fx / 10);
	const ui: Interface = {
		page: 'title', cursor: 0, model: 'lancer', paused: false, hard: false, muted: true,
		device: matchMedia('(pointer: coarse)').matches ? 'touch' : readGamepads().some(p => p?.connected) ? 'pad' : 'keys',
		message: '', stored: available,
	};
	let run = newRun();
	let raf = 0, then = performance.now(), outro = 0, lock = 0, returnTo = 0;
	const cam = {yaw: 0, pitch: .34};
	const playing = function () {return ui.page === 'play';};
	const show = function () {
		menu(overlay, ui, run, profile, action, hover);
		panel.hidden = scope.hidden = !playing();
	};
	const hover = function (i: number) {
		if (ui.cursor === i) return;
		ui.cursor = i;
		audio.play('move');
		show();
	};
	const go = function (page: Page, cursor = 0, message = '') {
		input.clear();
		ui.page = page;
		ui.cursor = cursor;
		ui.message = message;
		lock = page === 'draft' ? .24 : 0;
		if (page === 'title') {
			run = newRun();
			ui.paused = false;
			outro = 0;
			audio.mode('title');
		} else if (page === 'pause') {
			ui.paused = true;
			audio.mode('pause');
		} else if (page === 'draft') audio.mode('draft');
		else if (page === 'play') {
			ui.paused = false;
			audio.mode(run.foes.some(boss) ? 'boss' : 'combat');
		}
		show();
	};
	const begin = function (hard: boolean) {
		ui.hard = hard;
		run = newRun(hard);
		deploy(run);
		cam.yaw = 0;
		cam.pitch = .34;
		outro = 0;
		audio.play('deploy');
		go('play');
	};
	const options = function (dir: number) {
		const field = (['music', 'fx', 'sensitivity'] as const)[ui.cursor];
		if (field) {
			profile[field] = Math.min(10, Math.max(0, profile[field] + dir));
			ui.stored = save();
			audio.volume(profile.music / 10, profile.fx / 10);
			audio.play('move');
		} else if (ui.cursor === 3) {
			const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
			const failed = function () {ui.message = 'Use a tap or click to enter fullscreen in this browser.'; show();};
			if (!request) failed();
			else void request.then(show, failed);
		} else go(ui.paused ? 'pause' : 'title', returnTo);
		show();
	};
	const action = function (a: Action) {
		const {page, cursor} = ui;
		if (page === 'outro') return;
		if (a === 'disconnect') {
			if (playing()) go('pause', 0, 'Controller disconnected');
			return;
		}
		if (playing()) {
			if (a === 'pause' || a === 'back') go('pause');
			return;
		}
		if (page === 'title' && ['prev','next','left','right'].includes(a)) {
			const i = titleOrder.indexOf(ui.model);
			ui.model = titleOrder[(i + (a === 'prev' || a === 'left' ? 3 : 1)) % 4] ?? 'lancer';
			audio.play('move');
			show();
			return;
		}
		if (page === 'options' && (a === 'left' || a === 'right')) {
			if (cursor < 3) options(a === 'right' ? 1 : -1);
			return;
		}
		if (a === 'up' || a === 'down' || (page === 'draft' && (a === 'left' || a === 'right'))) {
			const count = page === 'draft' ? run.offers.length : overlay.querySelectorAll('.row').length;
			if (count) hover((cursor + count + (a === 'up' || a === 'left' ? -1 : 1)) % count);
			return;
		}
		if (page === 'draft') {
			if (a === 'reroll' && run.rig.rerolls && run.level !== 3) {
				reroll(run);
				audio.play('select');
				go('draft');
			}
			const pick = run.offers[cursor];
			if (a === 'ok' && pick && lock <= 0) {
				choose(run, pick);
				audio.play('install');
				go('play');
			}
			return;
		}
		if (a !== 'back' && a !== 'ok' && a !== 'pause') return;
		const back = a === 'back' || a === 'pause';
		audio.play(back ? 'back' : 'select');
		switch (page) {
			case 'title':
				if (back) return;
				if (cursor === 0 || (profile.wins && cursor === 1)) begin(cursor === 1);
				else {
					returnTo = cursor;
					go(cursor === (profile.wins ? 2 : 1) ? 'manual' : 'options');
				}
				break;
			case 'pause':
				if (back || cursor === 0) go('play');
				else {
					returnTo = cursor;
					go(cursor === 1 ? 'manual' : cursor === 2 ? 'options' : 'confirm');
				}
				break;
			case 'manual': go(ui.paused ? 'pause' : 'title', returnTo); break;
			case 'options':
				if (back) go(ui.paused ? 'pause' : 'title', returnTo);
				else options(1);
				break;
			case 'confirm':
				if (back) go('pause', 3);
				else go(cursor === 0 ? 'play' : 'title');
				break;
			case 'result':
				if (back || cursor) go('title');
				else begin(ui.hard);
				break;
		}
	};
	const input = controls(host, stick, cam, playing, action, function (mode) {
		if (ui.device === mode) return;
		ui.device = mode;
		show();
	}, audio.unlock, () => .4 + profile.sensitivity * .12);
	const blur = function () {
		input.clear();
		if (playing()) go('pause');
	};
	const visibility = function () { if (document.hidden) blur(); };
	window.addEventListener('blur', blur);
	document.addEventListener('visibilitychange', visibility);
	document.addEventListener('fullscreenchange', show);
	const tick = function (now: number) {
		const dt = Math.max(0, Math.min(.1, (now - then) * .001));
		then = now;
		lock -= dt;
		const command = input.poll(dt);
		if (ui.muted === audio.running()) {
			ui.muted = !ui.muted;
			show();
		}
		if (playing()) {
			let left = dt;
			while (left > 0 && !run.offers.length && run.result === 'live') {
				const t = Math.min(left, 1 / 60);
				step(run, command, t);
				command.boost = false;
				left -= t;
			}
			for (const cue of run.sounds) audio.play(cue);
			run.sounds.length = 0;
			if (run.result !== 'live') {
				record(run, profile);
				ui.stored = save();
				audio.mode(run.result);
				go('outro');
			} else if (run.offers.length) go('draft');
			else audio.mode(run.foes.some(boss) ? 'boss' : 'combat');
		} else if (ui.page === 'outro') {
			outro += dt;
			if (outro >= 1.3) go('result');
		}
		const title = ui.page === 'title' || (!ui.paused && (ui.page === 'options' || ui.page === 'manual'));
		view.render(run, title || playing() || ui.page === 'outro' ? dt : 0, cam, title ? ui.model : null, outro);
		if (playing()) {
			radar(scope, run, cam.yaw, view.camera);
			hud(panel, ui, run, () => action('pause'), command.focus);
		}
		raf = requestAnimationFrame(tick);
	};
	show();
	raf = requestAnimationFrame(tick);
	return Promise.resolve(function () {
		cancelAnimationFrame(raf);
		window.removeEventListener('blur', blur);
		document.removeEventListener('visibilitychange', visibility);
		document.removeEventListener('fullscreenchange', show);
		input.dispose();
		audio.dispose();
		view.dispose();
		host.replaceChildren();
	});
};
void mountGame('game', start);
