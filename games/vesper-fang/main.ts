import { mountGame } from '../../shared/lifecycle';
import { Soundtrack } from './audio';
import { Bells } from './bells';
import { feats, Dojo } from './mastery';
import { createBattle, step } from './combat';
import { Effects } from './effects';
import { heal } from './impact';
import { Input } from './input';
import { accept, finishRoom, newRun, utc, type Run } from './journey';
import { Menu } from './menus';
import { openProfile } from './save';
import { checkTrial, prepare, trials } from './trials';
import { Scene } from './scene';
import { equip, train } from './training';
import type { Route } from './techniques';

const fullscreen = async function(warn: (text: string) => void) {
	try {
		if (document.fullscreenElement) await document.exitFullscreen();
		else await document.documentElement.requestFullscreen();
	} catch {
		warn('Press F or use your browser’s fullscreen control');
	}
};
const start = async function(root: HTMLElement) {
	const c = root.querySelector('canvas')?.getContext('2d', { alpha: false });
	const surface = root.querySelector<HTMLElement>('#menu');
	const touch = root.querySelector<HTMLElement>('#pad');
	const pauseButton = root.querySelector<HTMLElement>('#pause');
	const notice = root.querySelector<HTMLElement>('#notice');
	const lesson = root.querySelector<HTMLElement>('#lesson');
	if (!c || !surface || !touch || !pauseButton || !notice || !lesson) throw new Error('Missing game surface');
	const toast = document.createElement('div');
	toast.id = 'toast';
	root.append(toast);
	let hintUntil = 0;
	const hint = function(message: string) {
		toast.textContent = message;
		hintUntil = performance.now() + 3500;
	};
	const abort = new AbortController();
	const { signal } = abort;
	// Use the same public images for the menu, launcher and canvas HUD.
	for (const key of ['cover', 'logo', 'relics']) {
		root.style.setProperty('--' + key, 'url("./' + key + '.webp")');
	}
	const scene = new Scene(lesson);
	const audio = new Soundtrack();
	const { data, save, warning } = openProfile();
	let battle: ReturnType<typeof createBattle> | null = null;
	let elapsed = 0;
	let delay = 0;
	let frameId = 0;
	let last = performance.now();
	let clock = 0;
	const status = function(message: string) {
		audio.set(data.music / 10, data.sfx / 10);
		notice.textContent = message;
		notice.hidden = !message;
	};
	const persist = function() { status(save()); };
	const playing = function(): boolean { return menu.page === 'play'; };
	const update = function(reset = true) {
		touch.hidden = !playing() || input.device !== 'touch';
		pauseButton.hidden = !playing();
		lesson.hidden = !playing();
		surface.hidden = playing();
		root.dataset['device'] = input.device;
		if (reset) input.reset();
	};
	const checkpoint = function(r: Run) {
		if (r.mode === 'dojo' || r.trial) return;
		data.checkpoint = structuredClone(r);
		persist();
	};
	const landed = new Set<Route>();
	const enter = function(r: Run) {
		equip(data, r);
		landed.clear();
		menu.gains = '';
		menu.run = r;
		menu.earned = [];
		checkpoint(r);
		audio.scene(r.stage, r.room === 4);
		battle = createBattle(r);
		if (r.trial) prepare(battle, r.trial);
		scene.bells = new Bells(battle);
		scene.dojo = new Dojo();
		delay = elapsed = 0;
		scene.fx = new Effects();
		menu.show(r.step === 'fight' ? 'play' : 'reward');
		if (r.room === 4 && r.step === 'fight') audio.cue('boss');
		scene.draw(c, battle, r, data, input.device, clock);
	};
	const menu: Menu = new Menu(surface, data, {
		trial(t) {
			const r = newRun('story', t.art, 0, data.perks);
			enter({
				...r, trial: t, mode: 'story', stage: t.stage, room: t.room,
				path: t.goal === 'clear' && t.room !== 4 ? 'elite' : 'hunt',
				seed: 128 + trials.indexOf(t), hp: t.life, maxHp: t.life,
				focus: 100, flask: false, relics: { ...t.kit },
			});
		},
		begin(mode, art, threat, weapon) {
			const r = newRun(mode, art, threat, data.perks);
			r.weapon = weapon;
			if (mode !== 'dojo') data.attempts++;
			if (mode === 'story' && data.starter) {
				r.relics[data.starter] = 1;
				if (!data.collected.includes(data.starter)) data.collected = [...data.collected, data.starter];
			}
			enter(r);
		},
		continue() { menu.show('play'); },
		resume(r) { enter(structuredClone(r)); },
		take(offer) {
			const r = menu.run;
			if (!r) return;
			if (!data.collected.includes(offer.id)) data.collected = [...data.collected, offer.id];
			accept(r, offer);
			audio.cue('reward');
			enter(r);
		},
		leave() {
			battle = menu.run = null;
			audio.scene(-1, false);
		},
		refresh: update,
		persist() {
			if (menu.page === 'reward' && menu.run) checkpoint(menu.run);
			else persist();
		},
		sound(name) { audio.cue(name); },
		full: () => void fullscreen(hint),
	});
	const pause = function() {
		if (playing() && battle?.result === 'active') menu.show('pause');
	};
	const input: Input = new Input(signal, playing, function(key) {
		if (key === 'full') {
			void fullscreen(hint);
			return true;
		}
		if (!playing()) {
			menu.handle(key);
			return true;
		}
		if (key === 'pause' || key === 'back') pause();
		const r = menu.run;
		if (key === 'flask' && battle?.result === 'active' && r?.flask && battle.hero.hp < battle.hero.maxHp) {
			heal(battle, r.medicine);
			r.flask = false;
		}
		return false;
	}, () => audio.unlock(), pause);

	const complete = function(r: Run, b: ReturnType<typeof createBattle>) {
		const won = b.result === 'clear';
		if (r.trial) {
			const index = trials.indexOf(r.trial);
			r.elapsed = b.time;
			r.best = b.best;
			if (won) {
				const previous = data.times[index] ?? 0;
				data.times[index] = Math.min(previous || Infinity, b.time);
				if (!previous) {
					r.ash = 15;
					data.ash += r.ash;
				}
				persist();
			}
			audio.cue(won ? 'win' : 'defeat');
			delay = .8;
			return;
		}
		menu.gains = train(data, r, b, landed);
		const finished = !won || (r.stage === 3 && r.room === 4);
		if (won) {
			const unlocked = feats.filter(f => !data.unlocked.includes(f.id) && f.won(r, b, scene.bells?.count ?? 0));
			data.unlocked = [...data.unlocked, ...unlocked.map(f => f.id)];
			menu.earned = unlocked.map(f => f.id);
		}
		data.ash += finishRoom(r, b);
		data.best = Math.max(data.best, r.best);
		data.kills += b.kills;
		if (r.daily) {
			if (data.day !== utc()) {
				data.day = utc();
				data.daily = 0;
			}
			if (r.daily === data.day) data.daily = Math.max(r.score, data.daily);
		} else if (r.mode === 'story') data.highScore = Math.max(data.highScore, r.score);
		if (finished) {
			if (won) {
				data.wins++;
				if (r.mode === 'rush') data.rushTime = Math.min(data.rushTime || Infinity, r.elapsed);
				else if (!r.daily) data.highest = Math.min(5, Math.max(data.highest, r.threat + 1));
			}
			data.checkpoint = null;
			persist();
		} else checkpoint(r);
		audio.cue(won ? finished ? 'win' : 'clear' : 'defeat');
		delay = r.room === 4 || !won ? 1.12 : .65;
	};

	const simulate = function(dt: number, b: ReturnType<typeof createBattle>, r: Run) {
		if (b.result !== 'active') {
			delay -= dt;
			if (delay <= 0) {
				const finished = r.trial || (r.room === 4 && r.stage === 3);
				menu.show(b.result === 'dead' ? 'loss' : finished ? 'win' : 'reward');
			}
			return;
		}
		elapsed += dt;
		while (elapsed >= 1 / 120 && b.result === 'active') {
			step(b, input.controls(), 1 / 120);
			scene.bells?.tick(b, 1 / 120);
			if (r.trial) checkTrial(b, r.trial, scene.bells?.count ?? 0);
			elapsed -= 1 / 120;
			if (b.hero.hp <= 0 && r.relics.heart) {
				r.relics.heart--;
				b.result = 'active';
				b.hero.guard = 2;
				heal(b, Math.ceil(r.maxHp / 2));
				b.events.push({ cue: 'ready', label: 'Second dawn', x: b.hero.x, y: b.hero.y - 83 });
			}
		}
		if (r.mode === 'dojo') scene.dojo.observe(b);
		let haptic = 0;
		for (const event of b.events) {
			if (event.route) {
				const seen = data.landed[r.weapon ?? 'katana'];
				landed.add(event.route);
				if (!seen.includes(event.route)) {
					seen.push(event.route);
					if (r.mode === 'dojo') persist();
				}
			}
			scene.fx.add(event);
			audio.cue(event.cue);
			if (event.cue === 'hit') haptic = Math.max(haptic, .18);
			if (event.cue === 'parry' || event.cue === 'hurt' || event.cue === 'burst') haptic = .85;
		}
		b.events.length = 0;
		if (data.rumble && haptic) input.rumble(haptic);
		if (b.result !== 'active') complete(r, b);
	};

	const frame = function(now: number) {
		const dt = Math.max(0, Math.min((now - last) / 1000, .067));
		last = now;
		input.poll(dt);
		if (audio.blocked && (data.music || data.sfx) && now > hintUntil) {
			toast.textContent = 'Click or press a key to enable browser audio';
			hintUntil = now + 300;
		}
		toast.hidden = now > hintUntil;
		if (menu.device !== input.device) {
			menu.device = input.device;
			menu.draw();
			update(false);
		}
		menu.animate(now / 1000);
		if (playing() && battle && menu.run) {
			clock += dt;
			scene.fx.tick(dt);
			simulate(dt, battle, menu.run);
			scene.draw(c, battle, menu.run, data, input.device, clock);
		}
		frameId = requestAnimationFrame(frame);
	};
	document.addEventListener('visibilitychange', () => {
		if (document.hidden) {
			pause();
			audio.suspend();
		} else audio.unlock();
	}, { signal });
	const size = function() {
		const portrait = innerHeight > innerWidth * 1.1;
		root.classList.toggle('portrait', portrait);
		const w = portrait ? 720 : 1280;
		const h = portrait ? 1280 : 720;
		root.style.setProperty('--scale', String(Math.min(innerWidth / w, innerHeight / h)));
	};
	window.addEventListener('resize', size, { signal });
	size();
	status(warning);
	menu.device = input.device;
	menu.show('title');
	frameId = requestAnimationFrame(frame);
	return function() {
		cancelAnimationFrame(frameId);
		abort.abort();
		audio.destroy();
	};
};

void mountGame('game', start);
