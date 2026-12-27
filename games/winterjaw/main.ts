import { mountGame } from '../../shared/lifecycle';
import { Game, type Input } from './game';
import { createHud } from './hud';
import { controls } from './input';
import { firstWolf } from './lore';
import { createMenus } from './menus';
import { fresh, load } from './progress';
import { createScene } from './scene';
import { createSound, type Theme } from './sound';
import { clamp, region } from './world';

void mountGame('winter', async function(root) {
	const element = function(id: string) {
		const result = document.getElementById(id);
		if (!result) throw new Error('Missing ' + id);
		return result;
	};
	const canvas = element('world'), effects = element('effects');
	if (!(canvas instanceof HTMLCanvasElement) || !(effects instanceof HTMLCanvasElement)) throw new Error('Missing canvas');
	await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
	const controller = new AbortController();
	const { signal } = controller;
	const scene = createScene(canvas);
	const sound = createSound();
	const trail = element('trail'), menu = element('menu'), warning = element('warning');
	const hud = createHud(trail, effects, scene);
	const state = load(), settings = state.settings;
	if (!state.journey && matchMedia('(prefers-reduced-motion: reduce)').matches) settings.shake = false;
	let game = new Game(fresh());
	let playing = false, active = false, failed = state.unavailable;
	let sinceSave = 0;
	let instant = 0, lastTheme: Theme | undefined;
	const volume = function() { sound.volume(settings.music / 10, settings.effects / 10); };
	volume();
	const store = function() {
		volume();
		if (state.unreadable && !active) return;
		if (active && game.trial && state.journey) state.journey.best = game.s.best;
		else if (active && game.s.health > 0) state.journey = structuredClone(game.s);
		failed = !state.slot.write(JSON.stringify({ settings, journey: state.journey }));
		sinceSave = 0;
	};
	const start = function(next: Game) {
		game = next;
		active = true;
		state.unreadable = false;
		scene.camera.yaw = Math.PI;
		scene.camera.pitch = 0;
		hud.clear();
	};
	const input = controls(root, signal, {
		playing: () => playing,
		command: function(cmd) { if (game.celebration === 0) menus.command(cmd); },
		gesture: sound.unlock,
		naming: function(key): boolean { return menus.naming(key); },
		device: function(mode) {
			root.dataset['device'] = mode;
			if (!playing && mode === 'pad') menus.render();
		},
		blur: function() {
			if (playing && game.celebration === 0 && game.s.health > 0) menus.command('pause');
			if (active) store();
		},
	});
	root.dataset['device'] = input.device();
	const menus = createMenus(menu, {
		game: () => game, saved: () => state.journey, unreadable: () => state.unreadable, settings, store, device: input.device, notice: hud.show,
		face: function(yaw) { scene.camera.yaw = yaw; scene.camera.pitch = 0; },
		start: function(identity, mode) { start(new Game(fresh(identity, mode))); store(); },
		resume: function() { if (state.journey) start(new Game(structuredClone(state.journey))); },
		change: function(page) {
			input.clear();
			if (playing) game.clearInput();
			playing = page === 'play';
			root.classList.toggle('playing', playing);
			trail.hidden = effects.hidden = !playing;
			if (page !== 'create') scene.camera.spin = 0;
			if (page === 'title') active = false;
			if (page === 'trial') {
				scene.camera.yaw = Math.PI;
				scene.camera.pitch = 0;
			}
			if (page === 'story' && menus.vision() === 'mother') sound.play('call');
			if (['pause', 'song', 'cache', 'claim', 'memory', 'vow', 'ending', 'trial'].includes(page)) store();
			root.classList.remove('arrive');
			void root.offsetHeight;
			root.classList.add('arrive');
		},
		sound: sound.play,
	}, signal);
	menus.show('title');
	root.addEventListener('click', function(e) {
		if (!(e.target instanceof Element)) return;
		const el = e.target.closest('button');
		if (el?.dataset['go'] === 'spin') scene.camera.spin += Math.PI * 0.5;
		const cmd = el?.dataset['ui'];
		if (playing && game.celebration === 0 && (cmd === 'growth' || cmd === 'map' || cmd === 'pause')) menus.command(cmd);
	}, { signal });
	document.addEventListener('visibilitychange', function() {
		sound.pause(document.hidden);
		if (!document.hidden) return;
		if (playing && game.s.health > 0 && game.celebration === 0) menus.command('pause');
		if (active) store();
	}, { signal });
	const theme = function(): Theme {
		const page = menus.page();
		if (menus.title()) return 'title';
		const vision = menus.vision();
		if (vision === 'river') return 'victory';
		if (vision) return vision === 'pack' || vision === 'share' ? 'forest' : vision === 'fen' || vision === 'answer' ? 'fen' : 'gorge';
		if (page === 'fall') return 'defeat';
		if (page === 'claim' || page === 'ending' || game.celebration > 0) return 'victory';
		if (game.site >= 0) return game.enemies.some(a => a.kind === 'alpha') ? 'alpha' : 'battle';
		return region(game.hero);
	};
	const tick = function(cmd: Input, dt: number) {
		game.step(cmd, dt);
		for (const e of game.events.splice(0)) {
			switch (e.type) {
				case 'sound':
					sound.play(e.cue);
					if (e.cue === 'hurt' || e.cue === 'hit' || e.cue === 'claim') {
						scene.camera.shake = e.cue === 'hit' ? 0.05 : 0.14;
						if (settings.rumble) input.rumble(e.cue === 'hit' ? 0.22 : 0.8);
					}
					break;
				case 'notice': hud.show(e.text, e.text.length > 45 ? 4.8 : 2.5); break;
				case 'fx': hud.fx(e); break;
				case 'battle': case 'level': store(); break;
				case 'song': case 'cache': case 'memory': case 'fall': case 'claim': case 'vow': case 'ending': case 'trial':
					menus.show(e.type, 0, e.index);
					break;
			}
		}
		sinceSave += dt;
		if (sinceSave > 8) store();
	};
	let last = performance.now(), frame = 0;
	const draw = function(now: number) {
		const dt = Math.min(0.1, (now - last) / 1000);
		last = now;
		if (!document.hidden) {
			const { state: controls, yaw, pitch, wasPlaying } = input.poll(dt);
			const page = menus.page();
			if (page === 'create') scene.camera.spin -= yaw;
			if (playing && wasPlaying) {
				const camera = scene.camera;
				const scale = 0.3 + settings.sensitivity * 0.14;
				if (!game.locked) camera.yaw -= yaw * scale;
				camera.pitch = clamp(camera.pitch + pitch * scale * (settings.invert ? -1 : 1), -0.58, 1.45);
				const { dx, dz } = controls;
				const c = Math.cos(camera.yaw), sn = Math.sin(camera.yaw);
				controls.dx = dz * sn - dx * c;
				controls.dz = dz * c + dx * sn;
				const steps = Math.max(1, Math.ceil(dt * 60));
				for (let i = 0; i < steps && playing; i++) {
					tick(controls, dt / steps);
					controls.dodge = controls.use = controls.leap = controls.howl = controls.lock = false;
				}
			}
			const music = theme();
			if (music !== lastTheme) {
				sound.theme(music, region(game.hero));
				lastTheme = music;
			}
			const title = menus.title();
			if (playing || title || menus.vision() || menus.page() === 'ending' || menus.page() === 'trial') instant += dt;
			const identity = page === 'create' || page === 'name' ? menus.draft() : active ? game.s.wolf : state.journey?.wolf ?? firstWolf;
			scene.draw(game, title, page === 'create' || page === 'name', identity, settings, instant, dt, menus.page() === 'ending' || menus.page() === 'trial', menus.vision());
			if (playing) hud.render(game, settings, input.device(), dt);
			const hint = state.slot.changed ? 'Save changed in another tab · Reload to sync' :
				state.unreadable ? 'Cannot read local save · Only Begin journey will replace it' :
				failed ? 'Storage unavailable · This journey lasts until the tab closes' :
				sound.blocked() ? 'Tap or press a key to enable browser audio' : '';
			if (warning.textContent !== hint) warning.textContent = hint;
		}
		frame = requestAnimationFrame(draw);
	};
	frame = requestAnimationFrame(draw);
	window.addEventListener('pagehide', function() { if (active) store(); }, { signal });
	return function() {
		if (active) store();
		controller.abort();
		cancelAnimationFrame(frame);
		sound.dispose();
		scene.dispose();
	};
});
