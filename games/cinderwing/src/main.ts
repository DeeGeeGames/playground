import { render } from 'lit-html';
import { mountGame } from '../../../shared/lifecycle';
import { createAudio } from './audio';
import { missionAt, missions, type Mode } from './campaign';
import { launch, step, type Flight } from './flight';
import { bindInputs, type Action } from './input';
import { loadArt, painter } from './paint';
import { createPortrait } from './portraits';
import { cleared, fit, loadProfile, parse, record, storeProfile } from './profile';
import { actionBar, endLines, menu, type Command, type Screen, type View } from './ui';

const tick = 1 / 60;
const cycle = function (n: number, last: number, delta: number): Mode {
	const next = (n + delta + last + 1) % (last + 1);
	return next === 1 || next === 2 ? next : 0;
};

const backdropFor = function ({ page, profile, level, beat }: View, paused: boolean) {
	if (page === 'credits') return cleared(profile) === missions.length ? 'home' : 'cover';
	if (page === 'ending') return beat >= 2 ? 'home' : 'dawn';
	if (page === 'title' || page === 'options' || page === 'manual' && !paused) return 'cover';
	return 'sky-' + level;
};

const mount = async function (root: HTMLElement) {
	const element = function (id: string) {
		const node = root.querySelector<HTMLElement>('#' + id);
		if (!node) throw new Error('Missing ' + id);
		return node;
	};
	const canvas = root.querySelector<HTMLCanvasElement>('#arena > canvas');
	if (!canvas) throw new Error('Missing game surface');
	const surface = canvas;
	const screen = element('menu');
	const speaker = createPortrait();
	const tools = element('tools');
	const backdrop = element('backdrop');
	const message = element('notice');
	const audio = createAudio();
	const loaded = loadProfile();
	const profile = loaded ?? parse(null);
	const view: View = {
		page: 'title', device: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys',
		level: 0, beat: 0, profile, flight: undefined, unlocks: [], rush: false, total: 0, writable: !!loaded,
	};
	const events = new AbortController();
	const { signal } = events;
	let selection = 0;
	let previous: Screen = 'title';
	let paused = false;
	let art: Awaited<ReturnType<typeof loadArt>> | undefined;
	let draw: ReturnType<typeof painter> | undefined;
	let last = performance.now();
	let elapsed = 0;
	let outro = 0;
	let frame = 0;
	let timeout = 0;

	const notify = function (text: string) {
		window.clearTimeout(timeout);
		message.textContent = text;
		timeout = window.setTimeout(function () { message.textContent = ''; }, 2700);
	};
	const persist = function () {
		view.writable = !!loaded && storeProfile(profile);
		if (!view.writable) notify('Storage unavailable · Progress lasts for this session');
	};
	const levels = function () {
		audio.levels(profile.muted ? 0 : profile.music / 10, profile.muted ? 0 : profile.sound / 10);
	};
	const options = function () { return screen.querySelectorAll<HTMLButtonElement>('[data-nav]'); };
	const highlight = function (i: number, scroll = true) {
		const buttons = options();
		if (!buttons.length) return;
		selection = (i + buttons.length) % buttons.length;
		buttons.forEach((node, index) => node.classList.toggle('chosen', index === selection));
		if (scroll) buttons[selection]?.scrollIntoView({ block: 'nearest' });
	};
	const refresh = function () {
		const page = view.page;
		root.dataset['device'] = view.device;
		root.dataset['screen'] = page;
		root.classList.toggle('inflight', page === 'flying' || paused);
		const image = backdropFor(view, paused);
		root.dataset['art'] = image;
		backdrop.style.backgroundImage = 'url(./' + image + '.webp)';
		render(menu(view, go, speaker), screen);
		render(actionBar(go, profile.muted), tools);
		highlight(selection, false);
	};
	const show = function (page: Screen) {
		input.reset();
		view.page = page;
		selection = 0;
		screen.scrollTop = 0;
		paused = page === 'paused' || page === 'retire' || (page === 'manual' && paused);
		audio.suspend(paused);
		if (page !== 'flying' && !paused && page !== 'loading') {
			const track = page === 'title' || page === 'options' || page === 'manual' ? 'title'
				: page === 'ending' || page === 'credits' ? 'ending' : page === 'results' ? 'silent' : 'briefing';
			audio.music(track, view.level);
		}
		last = performance.now();
		elapsed = 0;
		refresh();
	};
	const toggleFull = async function () {
		try {
			if (document.fullscreenElement) await document.exitFullscreen();
			else await root.requestFullscreen();
		} catch { notify('Fullscreen unavailable'); }
	};

	const start = async function (checkpoint = false, remaining?: number) {
		show('loading');
		try {
			art ??= await loadArt();
			const sky = await art.sky(view.level);
			if (signal.aborted) return;
			const f = launch(view.level, fit(profile), view.rush, checkpoint ? view.flight?.checkpoint : null);
			if (remaining !== undefined) f.armor = Math.min(f.maxArmor, remaining + 1);
			draw = painter(surface, element('instruments'), art, sky);
			view.flight = f;
			view.unlocks = [];
			outro = 0;
			audio.play('launch');
			audio.music(view.rush || checkpoint ? 'boss' : 'flight', view.level);
			show('flying');
			draw(f, 0, view.device);
			if (document.hidden || !document.hasFocus()) show('paused');
		} catch (error) {
			console.error(error);
			if (view.rush) view.level = 0;
			show(view.rush ? 'rush' : 'ready');
			notify('Could not load flight artwork. Launch again to retry.');
		}
	};

	const command = function (key: Command, delta: number) {
		const done = cleared(profile);
		switch (key) {
			case 'gun':
				if (done < 1) notify('Clear Bell Harbor to unlock Fan');
				profile.gun = cycle(profile.gun, Math.min(2, done), delta);
				break;
			case 'kit':
				if (done < 2) notify('Clear Ochre Pass to unlock Dynamo');
				profile.kit = cycle(profile.kit, Math.min(2, Math.floor(done / 2)), delta);
				break;
			case 'mode': profile.mode = cycle(profile.mode, 2, delta); break;
			case 'music': profile.music = (profile.music + delta + 11) % 11; break;
			case 'sound': profile.sound = (profile.sound + delta + 11) % 11; break;
			case 'mute': profile.muted = !profile.muted; break;
			default: return false;
		}
		if (key === 'music' || key === 'sound') profile.muted = false;
		levels();
		audio.play('select');
		persist();
		refresh();
		return true;
	};

	const go = function (key: Command, chapter = 0) {
		if (command(key, 1)) return;
		if (key === 'full') { void toggleFull(); return; }
		audio.play('menu');
		switch (key) {
			case 'campaign':
				view.level = Math.min(cleared(profile), missions.length - 1);
				view.beat = 0;
				show(cleared(profile) ? 'chart' : 'story');
				break;
			case 'chapter': view.level = chapter; refresh(); break;
			case 'chart': view.rush = false; show('chart'); break;
			case 'title': view.rush = false; view.flight = undefined; show('title'); break;
			case 'hangar': case 'manual': previous = view.page; show(key); break;
			case 'back':
				if (view.page === 'manual' || view.page === 'hangar') show(previous);
				else if (view.page === 'paused' || view.page === 'retire') show('flying');
				else if (view.page === 'story' || view.page === 'ready' || view.page === 'results' && !view.rush) show('chart');
				else if (view.page !== 'title' && view.page !== 'loading') go('title');
				break;
			case 'resume': show('flying'); break;
			case 'line':
				view.beat++;
				if (view.page === 'ending' && view.beat === 2) audio.play('clear');
				if (view.page === 'ending' && view.beat >= endLines(profile).length) show('credits');
				else if (view.page === 'story' && view.beat >= missionAt(view.level).opening.length) show('ready');
				else show(view.page);
				break;
			case 'ready': case 'retire': case 'options': case 'credits': show(key); break;
			case 'story': case 'ending': view.beat = 0; show(key); break;
			case 'next':
				if (view.level + 1 === missions.length) go('ending');
				else { view.level++; go('story'); }
				break;
			case 'rush': view.level = 0; view.rush = true; show('rush'); break;
			case 'again': view.level = 0; view.total = 0; void start(); break;
			case 'takeoff':
				if (view.rush) view.level = 0;
				view.total = 0;
				void start();
				break;
			case 'continue': void start(true); break;
			case 'retry': void start(); break;
			case 'playground': location.href = '../../'; break;
		}
	};

	const pause = function () {
		if (view.page === 'flying' && view.flight?.state === 'flying') show('paused');
		else if (view.page === 'paused') show('flying');
	};
	const action = function (key: Action) {
		if (key === 'mute' || key === 'full') return go(key);
		if (key === 'pause') return pause();
		if (view.page === 'flying' || view.page === 'loading') return;
		if (key === 'back') return go('back');
		const current = options()[selection];
		if (key === 'confirm') return current?.click();
		const delta = key === 'up' || key === 'left' ? -1 : 1;
		if (key === 'left' || key === 'right') {
			if (view.page === 'chart') {
				const count = Math.min(missions.length, cleared(profile) + 1);
				return go('chapter', (view.level + delta + count) % count);
			}
			const button = current?.dataset['nav'];
			if (button === 'gun' || button === 'kit' || button === 'mode' || button === 'music' || button === 'sound') {
				command(button, delta);
				return;
			}
		}
		audio.play('select');
		highlight(selection + delta);
	};

	const input = bindInputs(root, surface, {
		action, wake: audio.unlock, flying: () => view.page === 'flying',
		blur: pause,
		device(value) {
			if (view.device === value) return;
			view.device = value;
			refresh();
		},
	});
	screen.addEventListener('pointermove', function (event) {
		if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
		const target = event.target.closest('button[data-nav]');
		if (!target) return;
		const index = [...options()].findIndex(node => node === target);
		if (index !== selection && index >= 0) { audio.play('select'); highlight(index, false); }
	}, { signal });
	element('pause').addEventListener('click', pause, { signal });
	document.addEventListener('fullscreenchange', refresh, { signal });
	document.addEventListener('visibilitychange', function () {
		audio.suspend(document.hidden || paused);
	}, { signal });

	const finish = function (f: Flight) {
		if (f.rush) {
			view.total += f.score;
			if (f.state === 'clear' && f.level + 1 < missions.length) {
				view.level++;
				void start(false, f.armor);
				return;
			}
			profile.bestRush = Math.max(profile.bestRush, view.total);
		} else view.unlocks = record(profile, f);
		persist();
		show('results');
		audio.play(f.state === 'clear' ? 'clear' : 'fail');
	};

	const loop = function (now: number) {
		input.poll();
		const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
		last = now;
		const f = view.flight;
		if (speaker.face.isConnected) speaker.advance(dt);
		if (view.page === 'flying' && f && draw) {
			elapsed += dt;
			const controls = input.read();
			const boss = f.boss;
			while (elapsed >= tick) {
				step(f, controls, tick);
				elapsed -= tick;
			}
			if (!boss && f.boss) audio.music('boss', f.level);
			for (const sound of f.sounds) audio.play(sound);
			f.sounds.length = 0;
			draw(f, dt, view.device);
			if (f.state !== 'flying') {
				outro += dt;
				if (outro > (f.state === 'clear' ? 1.6 : 0.86)) finish(f);
			}
		}
		frame = requestAnimationFrame(loop);
	};
	levels();
	show('title');
	frame = requestAnimationFrame(loop);
	return function () {
		events.abort();
		cancelAnimationFrame(frame);
		window.clearTimeout(timeout);
		input.dispose();
		audio.dispose();
	};
};
void mountGame('game', mount);
