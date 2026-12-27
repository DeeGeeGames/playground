import { render } from 'lit-html';
import { mountGame } from '../../../shared/lifecycle';
import { createAudio } from './audio';
import { createCombat, createDuel, medals, pairs, tick } from './combat';
import { bindings, controls, type Device } from './controls';
import { createEffects } from './effects';
import { menus, mobileHud, type Dispatch, type Screen, type View } from './menus';
import { loadArt } from './paint';
import { episodeAt, levels, loadSeason, pendingCharm, record, soundtrack } from './season';
import { ending, endingLines, opening, openingLines, sceneLength } from './show';
import { drawGame } from './stage';
import { createMotion } from './motion';

const start = async function (root: HTMLElement) {
	const canvas = root.querySelector('canvas');
	const menu = document.getElementById('menu');
	const p = canvas?.getContext('2d', { alpha: false });
	if (!canvas || !p || !menu) throw new Error('Missing stage');
	const art = await loadArt();
	menu.replaceChildren();
	const soundHint = document.createElement('div');
	soundHint.className = 'notice';
	soundHint.textContent = 'Tap or press a key for sound';
	soundHint.hidden = true;
	root.append(soundHint);
	const lifetime = new AbortController();
	const { signal } = lifetime;
	const storage = loadSeason();
	const { season } = storage;
	const audio = createAudio();
	const v: View = {
		season, screen: 'title', episode: 0, time: 0, combat: createCombat(0, season.difficulty),
		device: navigator.maxTouchPoints ? 'touch' : 'keys', guide: 'keys', rush: null,
		saveIssue: storage.warning, fromPause: false, track: 0,
	};
	let fx = createEffects();
	let motion = createMotion();
	let raf = 0;
	let last = performance.now();
	let accumulator = 0;
	let finish = 0;
	let firstVolley = 0, firstReflection = 0, burstTipUntil = 0;
	let selection = 0;
	let returnTo: Screen = 'title';
	let input: ReturnType<typeof controls>;
	const buttons = function () { return Array.from(menu.querySelectorAll<HTMLButtonElement>('button:enabled')); };
	const select = function (index: number, focus = false) {
		const entries = buttons();
		selection = (index + entries.length) % entries.length || 0;
		entries.forEach(function (el, i) {
			el.classList.toggle('selected', i === selection);
			if (i === selection && focus) el.focus({ preventScroll: true });
		});
	};
	const applySettings = function () {
		audio.levels(season.music, season.sound);
		root.classList.toggle('reduced', season.reduced);
	};
	const save = function () {
		applySettings();
		v.saveIssue = storage.save();
	};
	const present = function () {
		root.dataset['screen'] = v.screen;
		root.dataset['device'] = v.device;
		root.style.setProperty('--scene', 'url("./scene' + v.episode + '.webp")');
		render(menus(v, send), menu);
		if (v.screen !== 'flight') select(selection);
	};
	const go = function (screen: Screen, index = 0) {
		// Held fire and steering carry into the next Crown Rush duel.
		if (screen !== 'flight' || v.screen !== 'flight') input.clear();
		v.screen = screen;
		v.time = 0;
		selection = index;
		if (screen === 'title') {
			v.rush = null;
			v.fromPause = false;
		}
		if (screen === 'pause') v.fromPause = true;
		if (screen === 'flight') v.fromPause = false;
		if (screen === 'opening') audio.music('story', 4);
		else if (screen === 'ending' || screen === 'curtain') audio.music('ending', v.episode);
		else if (screen === 'flight') audio.music(v.combat.boss || v.rush !== null ? 'boss' : 'flight', v.episode);
		else if (v.fromPause) audio.music('pause', v.episode);
		else if (screen === 'lost') audio.music('off', v.episode);
		else audio.music('title', v.episode);
		present();
	};
	const play = function () {
		const upgrades = v.rush === null ? season.choices.slice(0, v.episode) : season.choices;
		const create = v.rush === null ? createCombat : createDuel;
		v.combat = create(v.episode, season.difficulty, [...upgrades]);
		fx = createEffects();
		motion = createMotion();
		finish = 0;
		firstVolley = firstReflection = burstTipUntil = 0;
		accumulator = 0;
		go('flight');
	};
	const back = function () {
		switch (v.screen) {
			case 'flight': if (!finish) go('pause'); break;
			case 'pause': go('flight'); break;
			case 'quit': go('pause'); break;
			case 'guide': case 'options': go(returnTo); break;
			case 'music': case 'credits': go('options'); break;
			case 'wardrobe': go('episodes'); break;
			case 'opening': go('brief'); break;
			case 'ending': go('curtain'); break;
			case 'won': case 'upgrade': go('episodes'); break;
			case 'title': break;
			default: go('title');
		}
	};
	const send: Dispatch = function (action, i = 0) {
		audio.unlock();
		audio.play(action === 'back' || action === 'title' ? 'back' : action === 'pick' || action === 'swap' ? 'upgrade' : 'select');
		switch (action) {
			case 'back': return back();
			case 'fullscreen':
				if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
				else void root.requestFullscreen().catch(() => {});
				return;
			case 'pause':
				if (v.screen === 'flight' && !finish) go('pause');
				return;
			case 'guide': case 'options':
				returnTo = v.screen;
				v.guide = v.device;
				return go(action);
			case 'music': v.track = 0; return go('music', 1);
			case 'song': {
				const songs = soundtrack(season);
				v.track = (v.track + songs.length + i) % songs.length;
				const track = songs[v.track];
				if (track) audio.music(track.theme, track.stage);
				break;
			}
			case 'read': {
				const devices: Device[] = ['keys', 'pad', 'mouse', 'touch'];
				v.guide = devices[(devices.indexOf(v.guide) + 1) % devices.length] ?? 'keys';
				break;
			}
			case 'levels': return go('levels', levels.findIndex(l => l.id === season.difficulty));
			case 'begin':
				season.difficulty = levels[i]?.id ?? 'normal';
				save();
				v.episode = 0;
				return go('opening');
			case 'difficulty':
				season.difficulty = levels[(levels.findIndex(l => l.id === season.difficulty) + 1) % levels.length]?.id ?? 'normal';
				save();
				break;
			case 'continue':
				v.episode = season.choices.length;
				return go(pendingCharm(season) ? 'upgrade' : 'brief');
			case 'replay':
				v.episode = i;
				return go(i === 0 ? 'opening' : 'brief');
			case 'swap': case 'pick': {
				const slot = action === 'pick' ? v.episode : i;
				const set = pairs[slot];
				const choice = action === 'pick' ? set?.[i] : set?.find(item => item.id !== season.choices[slot]);
				if (!choice) return;
				season.choices[slot] = choice.id;
				save();
				if (action === 'swap') break;
				v.episode++;
				return go('brief');
			}
			case 'option': {
				const step = function (x: number) { return x >= 1 ? 0 : Math.min(1, Math.round(5 * x + 1) / 5); };
				if (i === 0) season.music = step(season.music);
				if (i === 1) season.sound = step(season.sound);
				if (i === 2) season.cast = !season.cast;
				if (i === 3) season.reduced = !season.reduced;
				save();
				break;
			}
			case 'next':
				if (v.screen === 'opening') return go('brief');
				if (v.screen === 'ending') return go('curtain');
				return go(v.episode === 4 ? 'ending' : 'upgrade');
			case 'startRush':
				v.rush = 0;
				v.episode = 0;
				return play();
			case 'flight': case 'retry':
				if (v.fromPause) return go('flight');
				if (v.rush !== null) {
					v.episode = 0;
					v.rush = 0;
				}
				return play();
			default: return go(action);
		}
		present();
	};
	const complete = function () {
		const c = v.combat;
		if (c.status === 'lost') return go('lost');
		if (v.rush === null) {
			record(season, v.episode, c.score, medals(c), c.notes);
			save();
			return go('won');
		}
		v.rush += c.time;
		if (v.episode < 4) {
			v.episode++;
			return play();
		}
		const ms = Math.round(v.rush * 1000);
		season.rush[season.difficulty] = Math.min(season.rush[season.difficulty] || ms, ms);
		save();
		go('record');
	};
	const film = function (dt: number) {
		const prev = v.time;
		v.time += dt;
		const passed = function (n: number) { return prev < n && v.time >= n; };
		if (v.screen === 'opening') {
			if (passed(2.31)) audio.play('roar');
			if (passed(4.77)) audio.play('tongue');
			if (passed(9.64)) audio.play('dash');
			opening(p, art, v.time, season.reduced);
		} else {
			if (passed(1.22)) audio.play('heal');
			ending(p, art, v.time, season.reduced);
		}
		if (v.time >= sceneLength) go(v.screen === 'opening' ? 'brief' : 'curtain');
		else if ((v.screen === 'opening' ? openingLines : endingLines).some(([cue]) => passed(cue))) present();
	};
	const portrait = matchMedia('(max-aspect-ratio: 1/1)');
	const flightTip = function () {
		const c = v.combat;
		if (c.status !== 'playing') return '';
		const t = c.time;
		if (portrait.matches && c.boss && c.boss.age < 2.2) return episodeAt(v.episode).warning;
		const keys = bindings[v.device];
		if (v.episode === 0 && v.rush === null) {
			if (t < 4.5) {
				if (v.device === 'touch') return 'Slide to fly & cast';
				if (v.device === 'mouse') return 'Drag to fly & cast';
				return season.cast ? 'Fly level with foes' : 'Fly level with foes · Hold ' + keys[1];
			}
			// A player who shoots down the first bees may see no red shots until a later wave.
			if (!firstVolley && c.bullets.some(b => !b.friendly)) firstVolley = t;
			if (!firstReflection && c.reflections) firstReflection = t;
			if (firstReflection && t - firstReflection < 3) return 'Reflected! Three reflections mend a heart';
			if (!firstReflection && firstVolley && t - firstVolley < 4.5) {
				return (v.device === 'touch' ? 'Twirl' : keys[2]) + ' · Reflect red shots as they reach you';
			}
			if (t > 13 && t < 18 && !c.notes) return 'Catch Pip’s blue notes for the Music Box';
			if (t > 28 && t < 32 && c.hero.charge < 100 && !c.bursts) return 'Collect stars to charge Burst';
		}
		if (c.hero.charge < 100 || c.bursts) return '';
		if (!burstTipUntil) burstTipUntil = t + 5;
		return t < burstTipUntil ? 'Burst ready · ' + keys[3] : '';
	};
	const flight = function (dt: number) {
		const c = v.combat;
		accumulator += dt;
		while (accumulator >= 1 / 60) {
			accumulator -= 1 / 60;
			fx.advance(1 / 60);
			if (finish) {
				if (--finish === 0) return complete();
				continue;
			}
			const boss = c.boss;
			motion.beforeTick(c);
			tick(c, input.sample(c, season.cast));
			motion.afterTick(c);
			if (!boss && c.boss) audio.music('boss', v.episode);
			for (const event of c.events) {
				fx.apply(event, season.reduced);
				audio.play(event.kind);
			}
			if (c.status !== 'playing') {
				finish = c.status === 'won' ? 80 : 58;
				audio.music('off', v.episode);
			}
		}
		const rushTime = v.rush === null ? null : v.rush + c.time;
		drawGame(p, art, c, fx, motion.sample(c, accumulator * 60), season.reduced, rushTime, portrait.matches);
		const gauges = menu.querySelector<HTMLElement>('.mobile-hud');
		if (portrait.matches && gauges) render(mobileHud(c, rushTime), gauges);
		root.classList.toggle('charged', c.hero.charge >= 100);
		root.classList.toggle('tired', c.hero.cooldown > 0.001);
		const hint = menu.querySelector('.flight-tip');
		if (hint) {
			const text = flightTip();
			if (hint.textContent !== text) hint.textContent = text;
		}
	};
	const resize = function () {
		const scale = Math.min(2, Math.max(1, canvas.clientWidth * devicePixelRatio / 960));
		canvas.width = Math.round(960 * scale);
		canvas.height = Math.round(540 * scale);
		p.setTransform(canvas.width / 960, 0, 0, canvas.height / 540, 0, 0);
		if (v.fromPause) drawGame(p, art, v.combat, fx, motion.sample(v.combat, accumulator * 60), season.reduced, v.rush, portrait.matches);
	};
	const frame = function (now: number) {
		const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
		last = now;
		if (!document.hidden) {
			input.poll();
			soundHint.hidden = !audio.blocked() || v.device !== 'pad' || v.screen === 'flight' || (v.screen === 'title' && !!v.saveIssue);
			if (v.screen === 'flight') flight(dt);
			else if (v.screen === 'opening' || v.screen === 'ending') film(dt);
		}
		raf = requestAnimationFrame(frame);
	};
	const dispose = function () {
		cancelAnimationFrame(raf);
		lifetime.abort();
		audio.dispose();
		render(null, menu);
		soundHint.remove();
	};
	try {
		input = controls(root, canvas, {
			unlock: audio.unlock,
			playing: function () { return v.screen === 'flight'; },
			device: function (device) {
				v.device = device;
				root.dataset['device'] = device;
				if (v.screen === 'brief') present();
				if (v.screen === 'flight') resize();
			},
			command: function (key) {
				if (key === 'pause' || key === 'back') {
					if (key === 'back' || v.screen === 'pause' || v.screen === 'flight') send('back');
				} else if (v.screen !== 'flight') {
					if (key === 'confirm') buttons()[selection]?.click();
					else {
						audio.play('move');
						select(selection + (key === 'next' ? 1 : -1), true);
					}
				}
			},
		}, signal);
		menu.addEventListener('pointermove', function (event) {
			if (!event.movementX && !event.movementY) return;
			if (v.screen === 'flight' || event.pointerType === 'touch' || !(event.target instanceof Element)) return;
			const button = event.target.closest('button');
			const i = button ? buttons().indexOf(button) : -1;
			if (i >= 0 && i !== selection) {
				audio.play('move');
				select(i, true);
			}
		}, { signal });
		const pause = function () {
			input.clear();
			if (v.screen === 'flight' && !finish) go('pause');
		};
		window.addEventListener('blur', pause, { signal });
		document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); }, { signal });
		window.addEventListener('resize', resize, { signal });
		applySettings();
		resize();
		go('title');
		raf = requestAnimationFrame(frame);
		return dispose;
	} catch (error: unknown) {
		dispose();
		throw error;
	}
};
void mountGame('game', start);
