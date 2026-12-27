import { mountGame } from '../../../shared/lifecycle';
import { battle } from './action';
import { createAudio } from './audio';
import { settle, tick } from './encounter';
import { loadFoes } from './foes';
import { loadHero } from './hero';
import { compactHud, hud } from './hud';
import { controls, type Nav } from './input';
import { menuItems, openProfile, record, show, type Screen, type View } from './menu';
import { advance, createRun, dt, output, selectSkill } from './model';
import { embers, imageSet } from './paint';
import { loadPlasma } from './plasma';

const start = async function (root: HTMLElement) {
	const canvas = root.querySelector('canvas');
	const c = canvas?.getContext('2d', { alpha: false });
	const panel = document.getElementById('menu');
	const pause = document.getElementById('pause');
	const touch = document.getElementById('touch');
	const portrait = document.getElementById('portrait');
	const narrow = matchMedia('(max-aspect-ratio: 1/1)');
	const hint = document.getElementById('sound');
	if (!canvas || !c || !panel || !pause || !touch || !portrait || !hint) throw new Error('Missing arena');
	const [art, fx] = await Promise.all([
		imageSet(),
		loadPlasma(),
		loadHero(),
		loadFoes(),
		document.fonts.load('700 25px Head'),
		document.fonts.load('600 18px Body'),
	]);
	const audio = createAudio();
	const life = new AbortController();
	const { signal } = life;
	const { profile, save, available } = openProfile();
	let stored = available;
	const v: View = {
		screen: 'home',
		device: navigator.maxTouchPoints ? 'touch' : 'keys',
		focus: 0,
		profile,
		run: createRun(1),
		paused: false,
		high: false,
	};
	panel.replaceChildren();
	let raf = 0;
	let prev = 0;
	let accumulator = 0;
	let entered = 0;
	let fade = 0;
	let outro = 0;
	let fullscreenHintUntil = 0;
	const playing = function () {
		return v.screen === 'fight' && !outro;
	};
	const present = function () {
		pause.hidden = !playing();
		touch.hidden = !playing() || v.device !== 'touch';
		root.classList.toggle('touch', !touch.hidden);
		show(panel, v, activate, highlight);
		if (!panel.hidden && v.device !== 'touch')
			panel.querySelector<HTMLButtonElement>('button.active')?.focus({ preventScroll: true });
	};
	const go = function (next: Screen, focus = 0) {
		input.clear();
		v.screen = next;
		v.focus = focus;
		if (next === 'fight' || next === 'home') v.paused = false;
		if (next === 'pause') v.paused = true;
		entered = performance.now();
		accumulator = 0;
		present();
	};
	const highlight = function (index: number) {
		if (v.focus === index) return;
		v.focus = index;
		audio.play('select');
		present();
	};
	const back = function () {
		if (v.screen === 'home' || v.screen === 'choose' || v.screen === 'clear') return;
		audio.play('back');
		if (playing()) go('pause');
		else if (v.screen === 'pause') go('fight');
		else if (v.screen === 'quit') go('pause', 3);
		else if (v.screen === 'lost' || v.screen === 'won') go('home');
		else go(v.paused ? 'pause' : 'home', v.screen === 'settings' ? 2 : 1);
	};
	const setting = function (index: number, delta: number) {
		if (index === 0 || index === 1) {
			const key = index === 0 ? 'music' : 'effects';
			profile[key] = Math.min(100, Math.max(0, profile[key] + delta * 10));
		} else if (index === 2) profile.reduced = !profile.reduced;
		else if (index === 3 && !v.paused) profile.hard = !profile.hard;
		else if (index === menuItems(v).length - 1) return back();
		else {
			const change = document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen();
			void change.catch(function () {
				fullscreenHintUntil = performance.now() + 4000;
			});
		}
		stored = save();
		v.focus = index;
		present();
	};
	const begin = function () {
		v.run = createRun(Math.floor(Math.random() * 4294967296), profile.hard);
		fade = 0.31;
		go('fight');
	};
	const activate = function (index: number, delta = 1) {
		if (outro || playing() || (v.screen === 'choose' && performance.now() - entered < 250)) return;
		audio.play('accept');
		switch (v.screen) {
			case 'home':
			case 'pause':
				if (index === 0) return v.paused ? go('fight') : begin();
				if (index === 1) return go('guide');
				if (index === 2) return go('settings');
				if (v.paused) return go('quit');
				window.location.assign('../../');
				break;
			case 'settings':
				return setting(index, delta);
			case 'rules':
			case 'guide':
				return index === 0 ? go(v.screen === 'rules' ? 'guide' : 'rules') : back();
			case 'quit':
				return go(index === 0 ? 'fight' : 'home');
			case 'choose':
				selectSkill(v.run, index);
				return go('fight');
			case 'clear':
				advance(v.run);
				fade = 0.32;
				return go('fight');
			case 'lost':
			case 'won':
				return index === 0 ? begin() : go('home');
		}
	};
	const navigate = function (cmd: Nav) {
		if (outro) return;
		if (cmd === 'back' || (cmd === 'pause' && (playing() || v.screen === 'pause'))) return back();
		if (playing()) return;
		if (cmd === 'pause' && v.screen === 'home') return begin();
		if (cmd === 'accept') return activate(v.focus);
		if (cmd === 'pause') return;
		const delta = cmd === 'prev' || cmd === 'left' ? -1 : 1;
		const items = menuItems(v);
		if (v.screen === 'settings' && (cmd === 'left' || cmd === 'right') && items[v.focus]?.detail)
			return activate(v.focus, delta);
		highlight((v.focus + items.length + delta) % items.length);
	};
	const input = controls(
		canvas,
		{
			playing,
			navigate,
			unlock: audio.unlock,
			device(value) {
				if (v.device === value) return;
				v.device = value;
				present();
			},
		},
		signal,
	);
	const interrupt = function () {
		input.clear();
		if (playing()) go('pause');
	};
	window.addEventListener('blur', interrupt, { signal });
	document.addEventListener(
		'visibilitychange',
		function () {
			if (document.hidden) interrupt();
		},
		{ signal },
	);
	document.addEventListener('fullscreenchange', present, { signal });
	pause.addEventListener('click', interrupt, { signal });
	const frame = function (now: number) {
		const delta = prev ? Math.min(0.1, (now - prev) / 1000) : 0;
		prev = now;
		input.poll();
		const s = v.run;
		if (outro) {
			outro = Math.max(0, outro - delta);
			settle(s, delta);
			if (!outro) go(s.state);
		} else if (playing()) {
			accumulator += delta;
			while (accumulator >= dt) {
				accumulator -= dt;
				tick(s, input.sample(s));
				if (s.state === 'fight') continue;
				if (s.state === 'won' || s.state === 'lost') {
					v.high = s.score > record(profile, s.hard);
					if (v.high) profile[s.hard ? 'bestHard' : 'best'] = s.score;
					if (s.state === 'won') profile.clears++;
					stored = save();
				}
				if (s.state === 'choose') go('choose');
				else {
					outro = 0.76;
					input.clear();
					present();
				}
				break;
			}
		}
		const home = !v.paused && ['home', 'settings', 'guide', 'rules'].includes(v.screen);
		audio.mix(profile.music / 100, profile.effects / 100);
		audio.scene(
			home
				? 'title'
				: v.paused || v.screen === 'choose'
					? 'pause'
					: s.state === 'lost'
						? 'defeat'
						: !playing()
							? 'clear'
							: s.boss
								? 'boss'
								: 'fight',
			s.stage,
		);
		const p = s.p;
		audio.sustain(
			!playing()
				? 'none'
				: p.beam && p.cast === 1
					? 'beam'
					: p.charge
						? 'charge'
						: p.shield
							? 'shield'
							: p.burn
								? 'burn'
								: 'none',
			output(s) / 3,
		);
		if (!home) s.cues.forEach(audio.play);
		s.cues.length = 0;
		const blocked = v.screen === 'settings' && now < fullscreenHintUntil;
		hint.hidden = playing() || (!blocked && stored && !audio.locked());
		if (!hint.hidden)
			hint.textContent = blocked ? 'Click Fullscreen or press Enter to try again'
				: !stored ? 'Progress not saved · This session only' : 'Press a key or tap for sound';
		portrait.hidden = !playing() || v.device !== 'touch' || !narrow.matches;
		c.setTransform(canvas.width / 1280, 0, 0, canvas.height / 720, 0, 0);
		if (home) {
			c.drawImage(art.cover, 0, 0, 1280, 720);
			if (!profile.reduced) embers(c, now / 1000, 1.4, '#ffb249');
		} else {
			battle(c, art, fx, s, profile.reduced);
			if (playing() && portrait.hidden) hud(c, art, s, v.device);
			else if (!portrait.hidden) compactHud(portrait, s);
			if (fade > 0) {
				c.fillStyle = 'rgba(8,6,25,' + Math.min(1, fade * 3.2) + ')';
				c.fillRect(0, 0, 1280, 720);
				fade = Math.max(0, fade - delta);
			}
		}
		raf = requestAnimationFrame(frame);
	};
	present();
	raf = requestAnimationFrame(frame);
	return function () {
		life.abort();
		cancelAnimationFrame(raf);
		fx.aura.close();
		audio.dispose();
	};
};
void mountGame('game', start);
