import { html, nothing, render } from 'lit-html';
import { mountGame, type StartGame } from '../../shared/lifecycle';
import { arena } from './arena';
import { Game } from './game';
import { inputs } from './input';
import { buttons, gaugesView, menu } from './view';

const element = function(id: string) {
	const el = document.getElementById(id);
	if (!el) throw new Error('Missing ' + id);
	return el;
};

const mount: StartGame = async function(root) {
	const canvas = root.querySelector('canvas');
	if (!canvas) throw new Error('Missing viewport');
	const stage = arena(canvas);
	const game = new Game();
	const events = new AbortController();
	const { signal } = events;
	const input = inputs(signal, game.audio.unlock, function() { game.pause('Controller disconnected. Reconnect or use the keyboard.'); });
	const frame = element('frame');
	const menus = element('menu');
	const hud = element('hud');
	const touch = element('touch');
	const tools = element('tools');
	let revision = -1;
	let last = performance.now();
	let carry = 0;
	let handle = 0;
	let previous = game.duel;
	let key = '';
	let warning = '';

	game.impact = function(e) {
		stage.impact(e);
		if (e.cue === 'dash' || e.cue === 'smash') game.audio.play('splash');
		if (game.data.rumble && (e.damage || e.cue === 'parry' || e.cue === 'block')) {
			input.rumble(e.damage >= 40 ? 1 : e.cue === 'block' ? .18 : .46);
		}
	};
	const full = async function() {
		try {
			if (document.fullscreenElement) await document.exitFullscreen();
			else await document.documentElement.requestFullscreen();
		} catch {
			warning = 'Fullscreen unavailable';
		}
	};

	const sync = function() {
		const playing = game.screen === 'fight';
		const next = [game.revision, game.cursor, game.local, game.stage, game.left, game.right, game.drill, game.dummy,
			game.data.music, game.data.effects, game.data.rumble, game.data.level, input.device, game.audio.locked(), !!document.fullscreenElement, warning].join('/');
		if (key === next) return;
		key = next;
		if (revision !== game.revision) {
			revision = game.revision;
			input.mode(playing, game.local);
			frame.dataset['screen'] = game.screen;
			carry = 0;
		}
		const pointer = playing && input.device === 'pointer';
		frame.classList.toggle('pointer', pointer);
		tools.classList.toggle('play', playing);
		render(playing ? nothing : menu(game, input.device), menus);
		render(pointer ? buttons : nothing, touch);
		if (!playing) render(nothing, hud);
		const fullscreen = !!document.fullscreenElement;
		render(html`
			${game.audio.locked() && !playing ? html`<button>Click for audio</button>` : nothing}
			${playing ? html`<button title="Pause" data-nav="pause"><svg viewBox="0 0 24 24"><path d="M5 3h5v18H5zm9 0h5v18h-5z"/></svg></button>` :
				document.fullscreenEnabled ? html`<button title="${fullscreen ? 'Exit fullscreen' : 'Fullscreen'}" @click=${full}>
					${warning || html`<svg viewBox="0 0 24 24"><path d="${fullscreen ? 'M8 1v7H1V5h4V1zm8 0h3v4h4v3h-7zM1 16h7v7H5v-4H1zm15 0h7v3h-4v4h-3z' : 'M2 2h8v3H5v5H2zm12 0h8v8h-3V5h-5zM2 14h3v5h5v3H2zm17 0h3v8h-8v-3h5z'}"/></svg>`}
				</button>` : nothing}
		`, tools);
	};
	menus.addEventListener('pointermove', function(e) {
		if (e.pointerType !== 'mouse' || !(e.target instanceof Element) || !e.movementX && !e.movementY) return;
		const i = e.target.closest('button')?.dataset['index'];
		if (i !== undefined && game.cursor !== Number(i)) {
			game.cursor = Number(i);
			game.audio.play('move');
			sync();
		}
	}, { signal });
	root.addEventListener('click', function(e) {
		if (!(e.target instanceof Element)) return;
		const button = e.target.closest('button');
		if (!button) return;
		const action = button.dataset['nav'];
		const i = button.dataset['index'];
		if (action === 'ok' || action === 'pause' || action === 'back') game.navigate(action);
		else if (i !== undefined) {
			game.cursor = Number(i);
			const dir = e.target.getAttribute('data-dir');
			game.navigate(dir === 'left' || dir === 'right' ? dir : 'ok');
		}
		sync();
	}, { signal });
	window.addEventListener('blur', function() { game.pause(); sync(); }, { signal });
	document.addEventListener('visibilitychange', function() {
		if (document.hidden) { game.pause(); input.clear(); }
		game.audio.pause(document.hidden || game.paused);
		last = performance.now();
	}, { signal });
	window.addEventListener('keydown', function(e) {
		if (e.code === 'KeyF' && !e.ctrlKey && !e.metaKey && !e.repeat) void full();
	}, { signal });
	const loop = function(now: number) {
		const action = input.poll(now);
		if (action && !document.hidden) game.navigate(action);
		sync();
		carry += Math.max(0, Math.min(100, now - last));
		last = now;
		if (game.screen === 'fight') {
			// Slow the telegraph during the parry lesson so a new pilot has time to react.
			const lesson = game.training && game.drill === 3 && game.duel.q.action === 'heavy';
			const interval = 1000 / (lesson ? 34 : 60);
			while (carry >= interval && game.screen === 'fight') {
				carry -= interval;
				game.tick(input.first.command(), input.second.command());
				if (game.duel !== previous) {
					stage.reset();
					previous = game.duel;
				}
				stage.tick(game);
			}
			stage.draw(game);
			render(gaugesView(game, input.device), hud);
			sync();
		} else if (game.screen === 'chapters' || game.screen === 'setup' || game.screen === 'brief' || game.screen === 'result') {
			stage.menu(game, now * .001);
		}
		handle = requestAnimationFrame(loop);
	};
	sync();
	handle = requestAnimationFrame(loop);
	return function() {
		events.abort();
		cancelAnimationFrame(handle);
		game.audio.stop();
	};
};

void mountGame('game', mount);
