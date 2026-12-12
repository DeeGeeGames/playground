import { mountGame } from '../../../shared/lifecycle';
import { createGame } from './simulation';
import { createView } from './view';
import { createAudio } from './audio';
import { bindInput, element } from './input';
import { createHud } from './hud';

const start = async function (app: HTMLElement) {
	const canvas = element('view');
	const play = element('play');
	if (!(canvas instanceof HTMLCanvasElement && play instanceof HTMLButtonElement)) throw new Error('Missing game controls');
	const sound = createAudio();
	const game = await createGame(sound.cue);
	const { world, battle } = game;
	const events = new AbortController();
	const { signal } = events;
	let view: ReturnType<typeof createView> | undefined;
	let observer: ResizeObserver | undefined;
	let frame = 0;
	let transition: Promise<void> | undefined;
	let muted = false;
	let contextLost = false;
	let last = 0;
	let dirty = true;
	const dispose = async function () {
		events.abort();
		observer?.disconnect();
		cancelAnimationFrame(frame);
		sound.dispose();
		view?.dispose();
		try {
			await transition;
		} finally {
			await world.dispose();
		}
	};
	try {
		view = createView(canvas, game);
		const hud = createHud(game);
		const active = function () { return world.getCurrentScreen() === 'playing'; };
		const audio = function () {
			const { vx, vz } = battle.ship;
			sound.update(active() && !contextLost && !document.hidden, muted, Math.hypot(vx, vz) / 52);
		};
		const change = function (next: 'playing' | 'paused' | 'resume' | 'result') {
			if (signal.aborted || transition || contextLost && next !== 'paused') return;
			input.clear();
			transition = (async function () {
				if (next === 'resume') await world.popScreen();
				else if (next === 'playing') await world.setScreen('playing', {});
				else await world.pushScreen(next, {});
				if (signal.aborted) return;
				hud.show();
				audio();
				last = 0;
				dirty = true;
			})().finally(function () { transition = undefined; });
		};
		const confirm = function () {
			if (active()) return;
			change(world.getCurrentScreen() === 'paused' ? 'resume' : 'playing');
		};
		const pause = function () {
			if (active()) change('paused');
			else if (world.getCurrentScreen() === 'paused') confirm();
		};
		const retry = function () {
			if (world.getCurrentScreen() === 'paused' || world.getCurrentScreen() === 'result') change('playing');
		};
		const mute = function () {
			muted = !muted;
			element('sound').classList.toggle('active', muted);
			element('sound').title = muted ? 'Unmute (M)' : 'Mute (M)';
			audio();
		};
		const full = element('full');
		full.hidden = !document.fullscreenEnabled || typeof app.requestFullscreen !== 'function';
		const fullscreen = function () {
			if (full.hidden) return;
			const action = document.fullscreenElement ? document.exitFullscreen() : app.requestFullscreen();
			void action.catch(error => console.warn('Fullscreen unavailable', error));
		};
		document.addEventListener('fullscreenchange', function () {
			full.classList.toggle('active', document.fullscreenElement === app);
			dirty = true;
		}, { signal });
		const input = bindInput(game, { confirm, pause, retry, mute, fullscreen, unlock: sound.unlock, select: hud.select }, signal);
		play.addEventListener('click', confirm, { signal });
		element('pause').addEventListener('click', pause, { signal });
		element('retry').addEventListener('click', retry, { signal });
		element('sound').addEventListener('click', mute, { signal });
		full.addEventListener('click', fullscreen, { signal });
		const suspend = function () {
			input.clear();
			if (active()) change('paused');
			last = 0;
		};
		window.addEventListener('blur', suspend, { signal });
		document.addEventListener('visibilitychange', function () {
			if (document.hidden) suspend();
		}, { signal });
		canvas.addEventListener('webglcontextlost', function (event) {
			event.preventDefault();
			contextLost = true;
			suspend();
			element('error').textContent = 'Restoring graphics…';
			element('error').hidden = false;
		}, { signal });
		canvas.addEventListener('webglcontextrestored', function () {
			contextLost = false;
			element('error').hidden = true;
			dirty = true;
		}, { signal });
		observer = new ResizeObserver(function () {
			view?.resize();
			dirty = true;
		});
		observer.observe(canvas);
		hud.show();
		play.disabled = false;
		const tick = function (now: number) {
			const dt = last ? Math.min((now - last) / 1000, 0.15) : 0;
			last = now;
			if (!contextLost && !document.hidden && !transition) {
				input.sample();
				if (active() && !transition) {
					world.update(dt);
					hud.update();
					audio();
					dirty = true;
					if (battle.outcome) change('result');
				}
				if (dirty || world.getCurrentScreen() === 'ready') {
					view?.draw(now / 1000);
					dirty = false;
				}
			}
			frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
		return dispose;
	} catch (error) {
		await dispose();
		throw error;
	}
};

void mountGame('app', start);
