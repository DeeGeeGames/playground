import { mountGame } from '../../../shared/lifecycle';
import { createDeck } from './deck';
import { project } from './field';
import { bindInput, type Command, type Mode } from './input';
import { clamp, createGame, FOCUSED, RECHARGE, RIPPLE, SHIELD, type Game, type Run } from './simulation';
import { createSky } from './sky';
import { createSound } from './sound';

const element = function (id: string) {
	const node = document.getElementById(id);
	if (!node) throw new Error('Missing element ' + id);
	return node;
};

const canvas = function (id: string) {
	const node = element(id);
	if (!(node instanceof HTMLCanvasElement)) throw new Error('Missing canvas ' + id);
	return node;
};

const button = function (id: string) {
	const node = element(id);
	if (!(node instanceof HTMLButtonElement)) throw new Error('Missing button ' + id);
	return node;
};

const clock = function (time: number) {
	return [Math.floor(time / 60), Math.floor(time % 60)].map((n) => String(n).padStart(2, '0')).join(':');
};

const display = function (node: HTMLElement, text: string) {
	if (node.textContent !== text) node.textContent = text;
};

const updateControls = function (mode: Mode) {
	const pad = mode === 'pad';
	const touch = mode === 'touch';
	display(element('play-key'), pad ? 'A' : 'Enter');
	display(element('restart-key'), pad ? 'Y' : 'R');
	display(element('salvo-key'), pad ? 'RT' : 'Space');
	display(element('steer'), pad ? 'Stick to aim' : touch ? 'Drag to aim' : 'Mouse or WASD to aim');
	display(element('volley'), pad ? 'RT for broadside' : touch ? 'Tap Broadside to fire' : 'Space for broadside');
};

const createHud = function () {
	const time = element('time');
	const kills = element('kills');
	const shield = element('shield');
	const health = element('health');
	const defense = element('defense');
	const salvo = button('salvo');
	const cooldown = element('cooldown');
	const charge = element('charge');
	const damage = element('damage');
	const aim = element('aim');
	const brackets = document.querySelector('#brackets');
	const format = new Intl.NumberFormat('en-US');
	return function (run: Run) {
		display(time, clock(run.time));
		display(kills, format.format(run.kills));
		display(shield, Math.ceil(run.shield / SHIELD * 100) + '%');
		health.style.transform = 'scaleX(' + run.shield / SHIELD + ')';
		defense.classList.toggle('low', run.shield < SHIELD * 0.3);
		damage.style.opacity = String(clamp(1 - (run.time - run.lastBreach) * 4));
		const elapsed = run.time - run.firedAt;
		const ready = elapsed >= RECHARGE;
		salvo.disabled = !ready;
		display(cooldown, ready ? 'Ready' : elapsed < RIPPLE ? 'Firing' : 'Charging ' + (RECHARGE - elapsed).toFixed(1) + 's');
		charge.style.transform = 'scaleX(' + clamp(elapsed / RECHARGE) + ')';
		const point = project(run.aim);
		aim.style.left = point.x * 100 + '%';
		aim.style.top = point.y * 100 + '%';
		aim.classList.toggle('locked', run.focus > FOCUSED);
		brackets?.setAttribute('transform', 'scale(' + (1.27 - run.focus * 0.76) + ')');
	};
};

const shutdown = await mountGame('app', async function (app) {
	const field = element('scene');
	const view = canvas('deck');
	const overlay = canvas('sky');
	const play = button('play');
	const restart = button('restart');
	const pause = button('pause');
	const salvo = button('salvo');
	const mute = button('mute');
	const fullscreen = button('fullscreen');
	const hud = createHud();
	let deck: ReturnType<typeof createDeck>;
	try {
		deck = createDeck(view);
	} catch (error) {
		console.error(error);
		display(element('objective'), 'Broadside needs WebGL 2.');
		display(element('guide'), 'Try a browser with graphics acceleration enabled.');
		play.hidden = mute.hidden = element('controls').hidden = true;
		return function () { /* No game resources were mounted. */ };
	}
	const sound = createSound();
	const events = new AbortController();
	const { signal } = events;
	let world: Game | undefined;
	let raf = 0;
	let dirty = true;
	let lost = false;
	let muted = false;
	let last = 0;
	let changing = false;
	const observer = new ResizeObserver(function () { dirty = true; });
	const dispose = async function () {
		events.abort();
		cancelAnimationFrame(raf);
		observer.disconnect();
		deck.dispose();
		await Promise.all([world?.dispose(), sound.dispose()]);
	};

	try {
		const sky = createSky(overlay, deck);
		const game = await createGame(sound);
		world = game;
		const show = function () {
			const screen = game.screen();
			const playing = screen === 'playing';
			const paused = screen === 'paused';
			const over = screen === 'over';
			app.dataset['screen'] = screen ?? 'ready';
			element('menu').hidden = playing;
			element('hud').hidden = !playing;
			element('damage').hidden = !playing;
			pause.hidden = !playing;
			restart.hidden = !paused;
			play.disabled = lost;
			element('title').hidden = paused || over;
			element('heading').hidden = !paused && !over;
			display(element('sector'), over ? 'City shield breached' : paused ? 'Deck 07  /  Standby' : 'Sky fleet  /  Deck 07');
			display(element('heading'), over ? 'Overrun' : 'Paused');
			display(element('action'), paused ? 'Resume' : over ? 'Try again' : 'Take command');
			const run = game.read().run;
			if (paused || over) display(element('objective'), clock(run.time) + ' held  ·  ' + run.kills.toLocaleString('en-US') + ' destroyed');
			sound.setActive(playing);
			dirty = true;
			last = 0;
		};
		const transition = async function (action: Command | 'end') {
			if (changing || signal.aborted) return;
			const screen = game.screen();
			const playing = screen === 'playing';
			if (action === 'mute') {
				muted = !muted;
				sound.setMuted(muted);
				mute.classList.toggle('muted', muted);
				mute.title = muted ? 'Enable sound (M)' : 'Mute (M)';
				return;
			}
			if (action === 'fullscreen') {
				if (!document.fullscreenEnabled) return;
				if (document.fullscreenElement === app) await document.exitFullscreen();
				else await app.requestFullscreen();
				return;
			}
			if (lost && action !== 'away') return;
			if (action === 'broadside' || (playing && action === 'confirm')) {
				game.broadside();
				return;
			}
			if (action === 'pause' && !playing && screen !== 'paused') return;
			if (action === 'restart' && screen !== 'paused' && screen !== 'over') return;
			if ((action === 'away' || action === 'end') && !playing) return;
			changing = true;
			try {
				if (action === 'end') await game.end();
				else if (playing) await game.pause();
				else if (screen === 'paused' && action !== 'restart') await game.resume();
				else await game.start();
				if (signal.aborted) return;
				input.reset(game.read().run.aim);
				show();
			} finally {
				changing = false;
			}
		};
		const command = function (action: Command | 'end') {
			void transition(action).catch(console.error);
		};
		const input = bindInput(field, signal, command, updateControls, sound.unlock);
		play.addEventListener('click', () => command('confirm'), { signal });
		restart.addEventListener('click', () => command('restart'), { signal });
		pause.addEventListener('click', () => command('pause'), { signal });
		// While the aiming finger is down, a second touch doesn't generate click.
		salvo.addEventListener('pointerdown', function (event) {
			if (event.pointerType === 'touch' && !event.isPrimary) command('broadside');
		}, { signal });
		salvo.addEventListener('click', () => command('broadside'), { signal });
		mute.addEventListener('click', () => command('mute'), { signal });
		fullscreen.hidden = !document.fullscreenEnabled;
		fullscreen.addEventListener('click', () => command('fullscreen'), { signal });
		document.addEventListener('fullscreenchange', function () {
			fullscreen.title = document.fullscreenElement ? 'Exit fullscreen (F)' : 'Fullscreen (F)';
		}, { signal });
		view.addEventListener('webglcontextlost', function (event) {
			event.preventDefault();
			lost = true;
			command('away');
			element('error').hidden = false;
			display(element('error'), 'Waiting for graphics to reconnect…');
		}, { signal });
		view.addEventListener('webglcontextrestored', function () {
			lost = false;
			element('error').hidden = true;
			show();
		}, { signal });
		observer.observe(app);
		const tick = function (now: number) {
			if (signal.aborted) return;
			raf = requestAnimationFrame(tick);
			const dt = last ? clamp((now - last) * 0.001, 0, 0.1) : 0;
			last = now;
			if (lost || changing || document.hidden) return;
			const point = input.poll(dt);
			const playing = game.screen() === 'playing';
			const active = playing || game.screen() === 'ready';
			if (changing || (!active && !dirty)) return;
			if (dirty) {
				const w = Math.max(1, app.clientWidth);
				const h = Math.max(1, app.clientHeight);
				const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(2600000 / (w * h)));
				deck.resize(w, h, ratio);
				sky.resize(w, h, ratio);
				dirty = false;
			}
			if (active) game.step(dt, point);
			const frame = game.read();
			const { run } = frame;
			deck.render(run);
			sky.render(frame);
			if (!playing) return;
			hud(run);
			const age = run.time - run.firedAt;
			const kick = clamp((RIPPLE + 0.6 - age) * 2);
			field.style.translate = kick ? Math.sin(age * 137) * kick * 2 + 'px ' + Math.sin(age * 97) * kick * 3 + 'px' : '';
			if (run.shield <= 0) command('end');
		};
		show();
		raf = requestAnimationFrame(tick);
	} catch (error) {
		await dispose();
		throw error;
	}
	return dispose;
});

if (import.meta.hot) import.meta.hot.dispose(shutdown);
