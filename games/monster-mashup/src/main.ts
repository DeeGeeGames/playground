import { nothing, render } from 'lit-html';
import { mountGame } from '../../../shared/lifecycle';
import { createArena } from './arena';
import { createAudio } from './audio';
import { load, type Mode } from './career';
import { lessons, training } from './drills';
import { figure, idle, step, type Fight } from './fight';
import { controls, display } from './hud';
import { inputs, type Route } from './input';
import { menu, type Page } from './menus';
import { monster } from './roster';
import { bout, checkpoint, finish, opponent, persist, resume, session, startRun } from './session';

const initialise = function(root: HTMLElement) {
	const canvas = root.querySelector('canvas');
	const hud = root.querySelector('#hud');
	const menus = root.querySelector('#menu');
	const touch = root.querySelector('#touch');
	const warning = root.querySelector('#error');
	if (!canvas || !(menus instanceof HTMLElement) || !(hud instanceof HTMLElement) || !(touch instanceof HTMLElement)
		|| !(warning instanceof HTMLElement)) throw new Error('Incomplete game shell');
	const life = new AbortController();
	const { signal } = life;
	const audio = createAudio();
	const storage = load();
	const s = session(storage.profile, 'story', storage);
	const p = s.profile;
	let page: Page = 'home';
	let history: Page[] = [];
	let battle: ReturnType<typeof bout> | undefined;
	let arena: ReturnType<typeof createArena> | undefined;
	let intro = 0;
	let outro = 0;
	let pass = 0;
	let elapsed = 0;
	let request = 0;
	let previous = performance.now();
	let debt = 0;
	let paused = false;
	let playingTouch = false;
	const input = inputs(signal, audio.unlock, route => navigate(route), () => pause());

	const stopArena = function() {
		arena?.dispose();
		arena = undefined;
		canvas.hidden = true;
		render(nothing, hud);
		render(nothing, touch);
		playingTouch = false;
	};
	const dispose = function() {
		life.abort();
		cancelAnimationFrame(request);
		audio.dispose();
		stopArena();
		render(nothing, menus);
	};
	const mix = function() {
		audio.mix(p.mute ? 0 : p.music / 10, p.mute ? 0 : p.effects / 10);
		root.classList.toggle('reduced', p.reduced);
	};
	const refresh = function() {
		warning.hidden = s.saved || page === 'match';
		warning.textContent = s.saved ? '' : storage.slot.changed ? 'Save changed in another tab. Reload to sync.'
			: storage.readable ? 'Save failed. Progress lasts for this visit only.' : 'Save unreadable. Playing without saving.';
		render(menu({
			page, data: s, device: input.device(), fight: battle?.fight, paused, go, back, play, refresh, next, start, resume: continueGame,
			retry: start, pick, mutate,
			commit() { mix(); persist(s); refresh(); },
			fullscreen() {
				const change = document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen();
				void change.catch(function() { /* Fullscreen may be denied by an embedding page. */ });
			},
		}), menus);
	};
	const focus = function(button: HTMLElement | undefined) {
		if (!button) return;
		button.focus({ preventScroll: true });
		button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	};
	const show = function(to: Page) {
		page = to;
		if (to === 'home' || to === 'result' || to === 'failure') {
			paused = false;
			audio.pause(false);
			stopArena();
			history = [];
			if (to !== 'result') {
				battle = undefined;
				s.skin = 0;
				s.hero = p.hero;
				audio.track('menu');
			}
		}
		input.mode(to === 'match', s.mode === 'local', s.partner);
		touch.hidden = hud.hidden = to !== 'match';
		refresh();
		menus.scrollTop = 0;
		menus.querySelector('.screen')?.scrollTo(0, 0);
		const initial = menus.querySelector<HTMLElement>(to === 'pause' ? '.back' : '.chosen, .primary, .entry, .mode');
		focus(initial ?? menus.querySelector('button') ?? undefined);
	};
	const go = function(to: Page) {
		history.push(page);
		show(to);
	};
	const play = function(mode: Mode) {
		s.mode = mode;
		s.rule = 0;
		s.partner = input.padCount() < 2;
		s.level = p.level;
		s.hero = p.hero;
		s.skin = s.otherSkin = 0;
		s.enemy = (s.hero + 1) % 10;
		s.lesson = s.dummy = 0;
		s.stage = 0;
		history = mode === 'story' || mode === 'training' ? ['home'] : ['home', 'battle'];
		show(mode === 'story' && p.run ? 'checkpoint' : 'pick');
	};
	const pick = function(id: number) {
		if (page === 'rival') {
			s.enemy = id;
			s.otherSkin = 0;
		} else {
			s.hero = id;
			s.skin = 0;
		}
		audio.fx('roar', id);
		refresh();
	};
	const back = function() {
		if (page === 'home') return;
		if (page === 'match') return pause();
		if (page === 'pause') return continueGame();
		show(history.pop() ?? 'home');
	};
	const continueGame = function() {
		if (page === 'checkpoint' && p.run) {
			resume(s, p.run);
			history = ['home'];
			show(p.run.choosing ? 'mutation' : 'brief');
			return;
		}
		if (!battle || !arena) return show('home');
		paused = false;
		audio.pause(false);
		history = [];
		previous = performance.now();
		show('match');
	};
	const pause = function() {
		if (page !== 'match' || outro || !battle) return;
		paused = true;
		audio.pause(true);
		show('pause');
	};
	const next = function() {
		if (page === 'pick' && (s.mode === 'versus' || s.mode === 'local')) {
			if (s.enemy === s.hero) s.enemy = (s.hero + 1) % 10;
			return go('rival');
		}
		if (page === 'rival') return go('stage');
		if (page === 'pick' && s.mode === 'story' && p.run) return go('replace');
		if (page === 'result' && battle) {
			const win = battle.fight.winner === 0;
			if (s.mode === 'story' && win) {
				audio.track('menu');
				return show(s.complete ? 'ending' : 'mutation');
			}
			if (s.mode === 'endless' || s.mode === 'daily') {
				if (!win || s.complete) {
					audio.track('menu');
					return play(s.mode);
				}
				s.index++;
				opponent(s);
				audio.track('menu');
				return show('brief');
			}
			return start();
		}
		startRun(s);
		if (s.mode === 'story') {
			history = ['home'];
			show('brief');
		} else go('brief');
	};
	const mutate = function(id: number) {
		s.picks.push(id);
		s.index++;
		opponent(s);
		checkpoint(s, false);
		audio.fx('reward');
		show('brief');
	};
	const practice = function(fight: Fight) {
		if (!fight.practice) return;
		if (s.lesson > 0 && s.lesson < 9) {
			fight.pair[0].x = -1.9;
			fight.pair[1].x = 1.9;
		}
		if (s.lesson >= 7) fight.pair[0].charge = 100;
	};
	const figures = function(fight: Fight) {
		const collapse = Math.min(1, outro / 40);
		const pose = function(side: 0 | 1) {
			const f = figure(fight.pair[side], fight.winner === 1 - side ? collapse : 0);
			if (!outro) return f;
			const y = Math.max(0, f.y - outro * outro / 180);
			return { ...f, y, air: Math.min(1, y / 3), hit: Math.max(0, f.hit - outro / 12),
				guard: false, move: 0, phase: Math.min(1, f.phase + outro / 22) };
		};
		return [pose(0), pose(1)] as const;
	};
	const start = function() {
		stopArena();
		history = [];
		paused = false;
		audio.pause(false);
		battle = bout(s);
		practice(battle.fight);
		intro = battle.fight.practice ? 0 : 85;
		pass = outro = elapsed = debt = 0;
		canvas.hidden = false;
		try {
			arena = createArena(canvas, s.stage, figures(battle.fight));
			arena.draw(0, figures(battle.fight), [], p.reduced);
		} catch (error) {
			console.error(error);
			return show('failure');
		}
		audio.track(battle.boss ? 'finale' : 'battle', s.stage);
		if (intro) audio.fx('ready');
		show('match');
		previous = performance.now();
	};
	const navigate = function(route: Route) {
		if (page === 'match') {
			if (route === 'back' || route === 'pause') pause();
			return;
		}
		if (route === 'back' || route === 'pause') {
			audio.fx('back');
			if (route === 'pause' && paused) continueGame();
			else back();
			return;
		}
		if ((route === 'up' || route === 'down') && (page === 'guide' || page === 'credits')) {
			const screen = menus.querySelector('.screen');
			if (screen) screen.scrollBy(0, (route === 'up' ? -1 : 1) * screen.clientHeight * .65);
			return;
		}
		const all = [...menus.querySelectorAll('button')];
		const current = all.find(btn => btn === document.activeElement) ?? all[0];
		if (!current) return;
		if (route === 'confirm') {
			if ((page === 'pick' || page === 'rival') && current.matches('.tiles button')) {
				if (!current.classList.contains('chosen')) current.click();
				return focus(menus.querySelector<HTMLElement>('.select .bar .primary') ?? undefined);
			}
			return current.click();
		}
		const rect = current.getBoundingClientRect();
		const vertical = route === 'up' || route === 'down';
		const sign = route === 'up' || route === 'left' ? -1 : 1;
		let best = Infinity;
		let candidate: HTMLButtonElement | undefined;
		for (const option of all) {
			const box = option.getBoundingClientRect();
			const x = box.left + box.width / 2 - rect.left - rect.width / 2;
			const y = box.top + box.height / 2 - rect.top - rect.height / 2;
			const along = sign * (vertical ? y : x);
			const across = Math.abs(vertical ? x : y);
			if (along < 7 || (across > along * 3 && across > 80)) continue;
			const score = along + across * 1.55;
			if (score < best) {
				best = score;
				candidate = option;
			}
		}
		if (!candidate) candidate = all[(all.indexOf(current) + sign + all.length) % all.length];
		focus(candidate);
		if (page === 'home') refresh();
		audio.fx('move');
	};
	const tick = function() {
		if (!battle || !arena) return;
		const { fight, brain } = battle;
		elapsed += 1 / 60;
		if (intro > 0) {
			if (--intro === 24) audio.fx('fight');
			if (intro > 12) {
				input.command(0);
				input.command(1);
			}
			return;
		}
		if (fight.winner !== undefined) {
			if (++outro === 78) {
				finish(s, fight);
				audio.track(fight.winner === 0 || s.mode === 'local' ? 'victory' : 'defeat');
				show('result');
			}
			return;
		}
		if (pass) {
			if (--pass === 0) {
				s.lesson++;
				p.drills = Math.max(s.lesson, p.drills);
				persist(s);
				battle = bout(s);
				practice(battle.fight);
				input.clear();
			}
			return;
		}
		const other = function() {
			if (s.mode === 'local') return input.command(1);
			if (fight.practice) {
				if (s.lesson < 9) return training(fight, s.lesson);
				if (s.dummy === 0) return idle;
				if (s.dummy < 3) return training(fight, s.dummy === 1 ? 5 : 6);
			}
			return brain(fight);
		};
		step(fight, input.command(0), other());
		for (const e of fight.events) {
			audio.fx(e.kind, e.id, e.x);
			arena.effect(e.kind, e.x, e.y, e.z, monster(e.id).color);
		}
		if (fight.practice && lessons[s.lesson]?.[2](fight)) {
			audio.fx('reward');
			pass = s.lesson === lessons.length - 1 ? 135 : 58;
		}
		if (fight.practice && s.lesson >= 7 && s.dummy !== 3) fight.pair[0].charge = 100;
	};
	const frame = function(now: number) {
		request = requestAnimationFrame(frame);
		const delta = Math.max(0, Math.min(.15, (now - previous) / 1000));
		previous = now;
		input.poll(now);
		if (page !== 'match' || !battle || !arena) return;
		debt += delta;
		while (debt >= 1 / 60 && page === 'match') {
			debt -= 1 / 60;
			tick();
		}
		if (page !== 'match') return;
		const device = input.device();
		const hasTouch = p.touch === 1 || (p.touch === 0 && (device === 'touch' || matchMedia('(pointer:coarse)').matches));
		if (playingTouch !== hasTouch) {
			playingTouch = hasTouch;
			render(hasTouch ? controls() : nothing, touch);
		}
		const fight = battle.fight;
		arena.draw(elapsed, figures(fight), fight.shots, p.reduced);
		render(display(s, fight, intro, pass, hasTouch ? 'touch' : device === 'pad' ? 'pad' : 'keyboard', pause), hud);
	};
	try {
		canvas.addEventListener('webglcontextlost', function(e) {
			e.preventDefault();
			show('failure');
		}, { signal });
		menus.addEventListener('click', function(e) {
			if (e.target instanceof Element && e.target.closest('button')) audio.fx('choose');
		}, { capture: true, signal });
		menus.addEventListener('pointermove', function(e) {
			if (e.pointerType === 'mouse' && e.target instanceof Element) e.target.closest('button')?.focus({ preventScroll: true });
		}, { signal });
		mix();
		show('home');
		request = requestAnimationFrame(frame);
		return dispose;
	} catch (error) {
		dispose();
		throw error;
	}
};

void mountGame('game', async function(root) { return initialise(root); });
