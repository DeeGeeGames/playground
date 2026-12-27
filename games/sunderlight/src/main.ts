import { html, render, nothing, type TemplateResult } from 'lit-html';
import { mountGame } from '../../../shared/lifecycle';
import { createAudio, type SoundFrame, type Cue } from './audio';
import { chapter, chapters, timeText, gifts, difficulties, endings, numerals } from './chronicle';
import { duel, power, step, trialCompleted, type Mode } from './duel';
import { STEP } from './flight';
import { binding, guide, hud, touchPanel } from './hud';
import { controls, type Command } from './input';
import { openProfile } from './save';
import { createScene, type Shot } from './scene';

type Page = 'title' | 'story' | 'battle' | 'pause' | 'options' | 'guide' | 'victory' | 'defeat' | 'fall' |
	'archive' | 'gifts' | 'choice' | 'ending' | 'credits' | 'reset' | 'recover';
interface Row {
	label: string;
	act: () => void;
	value?: string;
	adjust?: (direction: number) => void;
}
const element = function (id: string) {
	const node = document.getElementById(id);
	if (!node) throw new Error('Missing ' + id);
	return node;
};
const canvas = function (id: string) {
	const node = element(id);
	if (!(node instanceof HTMLCanvasElement)) throw new Error('Missing canvas');
	return node;
};
const start = async function (app: HTMLElement) {
	const screen = canvas('world');
	const ui = element('ui');
	const status = element('status');
	const controller = new AbortController();
	const { signal } = controller;
	const storage = openProfile();
	const { profile, save } = storage;
	const p = profile.data;
	const scene = createScene(screen, canvas('sparks'));
	const audio = createAudio();
	let page: Page = 'title', parent: Page = 'title';
	let d = duel(p.stage, 'story', p.path, p.difficulty);
	let selected = 0, ending = 0, total = 0, clock = 0, accumulator = 0, fall = 0;
	let items: Row[] = [];
	let lost = false, notice = storage.notice;
	render(touchPanel, element('touch'));
	const input = controls(app, { active: () => page === 'battle', command, unlock: audio.unlock }, signal);
	const persist = function () { notice = save(); };
	const resize = function () { scene.resize(p.detail); };
	const open = function (next: Page) {
		if (next === 'options' || next === 'guide') parent = page;
		page = next;
		selected = 0;
		accumulator = 0;
		app.dataset['page'] = page;
		input.reset();
		drawMenu();
	};
	const sound = function (cue: Cue) {
		audio.play(cue);
		if (!p.rumble) return;
		if (cue === 'hurt' || cue === 'impact' || cue === 'break') input.vibrate(0.85);
		else if (cue === 'quick' || cue === 'hit' || cue === 'boost' || cue === 'surge') input.vibrate(0.31);
	};
	const full = function () {
		const action = document.fullscreenElement ? document.exitFullscreen() : app.requestFullscreen?.();
		void action?.catch(function () { notice = 'Use the browser fullscreen control on this device.'; });
	};
	const title = function () { open('title'); };
	const begin = function () {
		if (d.mode === 'story') {
			p.started = true;
			persist();
		}
		sound('start');
		open('battle');
	};
	const prepare = function (stage: number, mode: Mode, life = 100) {
		const path = mode === 'story' ? p.path : [];
		d = duel(stage, mode, path, p.difficulty);
		d.life = life;
		if (mode === 'story' && p.reward) open(stage === chapters.length - 1 ? 'choice' : 'gifts');
		else if (mode === 'training') begin();
		else open('story');
	};
	const retry = function () {
		if (d.mode === 'ascent') {
			total = 0;
			prepare(0, 'ascent');
			return;
		}
		d = duel(d.stage, d.mode, d.gifts, d.difficulty);
		begin();
	};
	const record = function (list: number[] | undefined, t: number) {
		if (list && (!list[d.difficulty] || t < (list[d.difficulty] ?? Infinity))) list[d.difficulty] = t;
	};
	const result = function () {
		sound('impact');
		if (d.life) {
			if (d.mode === 'rematch') {
				record(p.records[d.stage], d.time);
				if (trialCompleted(d)) p.memories[d.stage] = true;
			}
			if (d.mode === 'story') {
				p.reward = true;
				p.unlocked = Math.max(p.unlocked, d.stage + 1);
			}
			if (d.mode === 'ascent') {
				total += d.time;
				if (d.stage === chapters.length - 1) record(p.ascent, total);
			}
			persist();
		}
		fall = 1;
		open('fall');
	};
	const back = function () {
		if (page === 'options' || page === 'guide') open(parent);
		else if (page === 'battle') open('pause');
		else if (page === 'pause') open('battle');
		else if (page === 'story' && d.mode === 'rematch') open('archive');
		else if ((page === 'choice' || page === 'gifts') && !d.hp) open('victory');
		else if (page !== 'title') title();
	};
	const select = function (i: number) {
		if (selected === i) return;
		selected = i;
		sound('move');
		drawMenu();
	};
	function command(c: Command) {
		if (lost || page === 'fall') return;
		if (c === 'full') return full();
		if (c === 'back' || (c === 'pause' && (page === 'battle' || page === 'pause'))) {
			sound('back');
			return back();
		}
		if (page === 'battle' || !items.length) return;
		const item = items[selected];
		if (!item) return;
		if (c === 'accept' || c === 'pause') {
			sound('accept');
			item.act();
		} else if ((c === 'left' || c === 'right') && item.adjust) {
			item.adjust(c === 'left' ? -1 : 1);
			sound('move');
		} else select((selected + items.length + (c === 'up' || c === 'left' ? -1 : 1)) % items.length);
	}
	const options = function () {
		const entries: Row[] = [];
		const option = function (label: string, value: string, change: (dir: number) => void) {
			const adjust = function (dir: number) {
				change(dir);
				persist();
				drawMenu();
			};
			entries.push({ label, value, adjust, act: () => adjust(1) });
		};
		if (parent !== 'pause') option('Difficulty', difficulties[p.difficulty] ?? '', dir => { p.difficulty = (p.difficulty + dir + 3) % 3; });
		for (const k of ['music', 'sfx'] as const) option(k === 'music' ? 'Music' : 'Effects', p[k] * 10 + '%',
			dir => { p[k] = (p[k] + dir + 11) % 11; });
		option('Vibration', p.rumble ? 'On' : 'Off', () => { p.rumble = !p.rumble; });
		option('Resolution', p.detail ? 'High' : 'Low', () => { p.detail = !p.detail; resize(); });
		if (document.fullscreenEnabled) entries.push({ label: document.fullscreenElement ? 'Windowed' : 'Fullscreen', act: full });
		entries.push({ label: 'Back', act: back });
		return entries;
	};
	const archive = function () {
		const rows: Row[] = [];
		const best = function (times: number[] | undefined) {
			const t = times?.[p.difficulty];
			return t ? timeText(t) : '—';
		};
		chapters.forEach(function (c, i) {
			if (i < p.unlocked) rows.push({ label: c.name + (p.memories[i] ? '  ◆' : ''), value: best(p.records[i]), act: () => prepare(i, 'rematch') });
		});
		if (p.endings.some(Boolean)) rows.push({ label: 'Ascent', value: best(p.ascent), act() { total = 0; prepare(0, 'ascent'); } });
		return [...rows, { label: 'Back', act: title }];
	};
	const intro = function () {
		const launch = p.cleared ? 'New journey' : p.started ? 'Continue' : 'Begin journey';
		const rows: Row[] = [
			{ label: launch, act: () => p.cleared ? open('reset') : prepare(p.stage, 'story') },
			{ label: 'Training', act: () => prepare(0, 'training') },
		];
		if (p.unlocked) rows.push({ label: 'Challenges', act: () => open('archive') });
		rows.push({ label: 'How to play', act: () => open('guide') }, { label: 'Options', act: () => open('options') });
		if (profile.damaged) rows.push({ label: 'Restore saving', act: () => open('recover') });
		rows.push({ label: 'Credits', act() { ending = -1; open('credits'); } });
		return rows;
	};
	function drawMenu() {
		const device = input.device;
		if (page === 'fall') {
			render(nothing, ui);
			return;
		}
		if (page === 'battle') {
			render(hud(d, device, back), ui);
			return;
		}
		const c = chapter(d.stage);
		const challenge = d.mode === 'ascent';
		const training = d.mode === 'training';
		const end = d.stage === chapters.length - 1;
		const diff = difficulties[p.difficulty];
		const exit = { label: 'Title screen', act: title };
		const again = { label: challenge ? 'Restart ascent' : 'Retry duel', act: retry };
		const nr = numerals[d.stage];
		const key = binding(device);
		const pad = device === 'pad';
		const isTitle = page === 'title';
		let info: TemplateResult | typeof nothing = nothing;
		let kicker = 'Sunderlight', heading = '';
		switch (page) {
			case 'title':
				items = intro();
				break;
			case 'story':
				kicker = (challenge ? 'Ascent' : d.mode === 'rematch' ? 'Rematch' : 'Chapter') + ' ' + nr + '  /  ' + c.court;
				heading = c.name;
				info = html`<h3>${c.title}</h3><p>${d.mode === 'story' ? c.story : c.tip}</p>
					<blockquote>“${d.mode === 'rematch' && p.memories[d.stage] ? c.memory : c.challenge}”</blockquote>
					${d.mode === 'rematch' ? html`<p>${p.memories[d.stage] ? '◆ Memory earned' : 'Optional memory'} · ${c.trial}</p>` : nothing}
					<p class="tip">${challenge ? Math.ceil(d.life) + ' life  ·  ' + timeText(total) : 'Win a beam clash to break the chain. Defeat ' + c.name + '.'}</p>`;
				items = [{ label: 'Fight', value: diff ?? '', act: begin }, { label: 'How to play', act: () => open('guide') }];
				break;
			case 'pause':
				kicker = c.court + '  /  ' + diff;
				heading = 'Paused';
				info = html`<p>${training ? 'Practice without taking fatal damage.' : c.tip}</p>
					<div class="tip">${d.gifts.map(g => gifts[g][0]).join('  ·  ')}</div>`;
				items = [{ label: 'Resume', act: back }, again, { label: 'How to play', act: () => open('guide') },
					{ label: 'Options', act: () => open('options') }, exit];
				break;
			case 'guide':
				heading = 'Combat arts';
				kicker = 'Field guide';
				info = guide(device);
				items = [{ label: 'Back', act: back }];
				break;
			case 'options':
				heading = 'Options';
				items = options();
				info = html`<p class="tip">${parent === 'pause' ? 'Change difficulty at the title screen.' :
					p.difficulty === 0 ? 'Gentler attacks and shorter duels.' : p.difficulty === 1 ? 'The standard campaign challenge.' : 'Faster attacks. Every hit counts.'}</p>`;
				break;
			case 'victory': {
				kicker = training ? 'Training' : c.court + '  /  ' + diff;
				heading = training ? 'Ready to fly' : challenge && end ? 'Summit reached' : 'Chain broken';
				const memory = d.mode === 'rematch' && trialCompleted(d);
				info = html`${memory ? html`<h3>◆ Memory of ${c.name}</h3>` : nothing}
					<blockquote>${training ? 'Watch for Sunfire. Meet it with your beam, then push until the tide turns.' : '“' + (memory ? c.memory : c.last) + '”'}</blockquote>
					<div class="stats"><span>${challenge ? 'Total time' : 'Duel time'}<b>${timeText(challenge ? total : d.time)}</b></span>
					<span>Peak<b>${Math.round(d.peak * 100)}%</b></span><span>Clashes won<b>${d.clashes}</b></span><span>Dodges<b>${d.dodges}</b></span></div>`;
				if (training) items = [exit, { label: 'Train again', act: retry }];
				else if (challenge && !end) items = [{ label: 'Climb  ·  +25 life', act: () => prepare(d.stage + 1, 'ascent', Math.min(100, d.life + 25)) }, exit];
				else if (d.mode === 'story') items = [{ label: end ? 'Take the fire' : 'Choose a gift', act: () => open(end ? 'choice' : 'gifts') }];
				else items = [{ label: 'Challenges', act: () => open('archive') }, again, exit];
				break;
			}
			case 'gifts':
				kicker = 'Gift of ' + c.name;
				heading = 'Carry one';
				info = html`<p>Your choice lasts for the rest of this journey.</p><blockquote>${c.gifts.map(g => html`<p><strong>${gifts[g][0]}</strong> · ${gifts[g][1]}</p>`)}</blockquote>`;
				items = c.gifts.map(g => ({ label: gifts[g][0], act() {
					p.reward = false;
					p.path = [...p.path, g];
					p.stage++;
					persist();
					prepare(p.stage, 'story');
				} }));
				break;
			case 'defeat':
				kicker = c.name + '  /  ' + timeText(d.time);
				heading = 'Light spent';
				info = html`<p>${c.tip}</p><blockquote>${d.excess > 0.5 ? 'Release ' + key('focus') + ' when the clash turns. Overburn keeps draining life as your power falls.' :
					'Hold ' + key('focus') + ' to fill your light. Fire into Sunfire, then hold ' + key('focus') + ' again to push.'}</blockquote>`;
				items = [again, { label: 'How to play', act: () => open('guide') }, exit];
				break;
			case 'archive':
				kicker = 'Best times  /  ' + diff + '  ·  ' + p.memories.filter(Boolean).length + ' of 5 memories';
				heading = 'Challenges';
				info = html`<p>Win rematches without gifts. Meet each guardian’s extra goal to unlock a memory. ${p.endings.some(Boolean) ? 'In Ascent, recover 25 life between duels.' : 'Finish the journey to unlock Ascent.'}</p>`;
				items = archive();
				break;
			case 'recover':
				heading = 'Restore saving?';
				info = html`<p>Replace the damaged save with this session’s progress and records? Unreadable progress will be lost.</p>`;
				items = [{ label: 'Keep original', act: title }, { label: 'Replace save', act() {
					profile.damaged = false;
					persist();
					title();
				} }];
				break;
			case 'reset':
				heading = 'Begin again?';
				info = html`<p>Return to the first temple and choose new gifts. Your records and unlocked challenges stay with you.</p>`;
				items = [{ label: 'Cancel', act: title }, { label: 'New journey', act() {
					p.stage = 0; p.path = []; p.started = true; p.cleared = false;
					persist(); prepare(0, 'story');
				} }];
				break;
			case 'choice':
				heading = 'The last fire';
				kicker = 'Crown of Noon';
				info = html`<p>I could bring the fire home in a thousand pieces. Or I could take my mother’s place and keep the sun burning for as long as I have left.</p>`;
				items = endings.map((e, i) => ({ label: e.choice, act() {
					p.reward = false; p.cleared = true; p.endings[i] = true; ending = i;
					persist(); open('ending');
				} }));
				break;
			case 'ending':
				heading = endings[ending]?.title ?? '';
				kicker = 'Epilogue';
				info = html`<blockquote>${endings[ending]?.story}</blockquote><p class="tip">Ascent unlocked  ·  ${p.endings.filter(Boolean).length} of 2 endings</p>`;
				items = [{ label: 'Credits', act: () => open('credits') }];
				break;
			case 'credits':
				heading = 'Sunderlight';
				kicker = 'DeeGee Games';
				info = html`<p>Built from Skybreak and Overburn.</p><p>Original score and illustration for Sunderlight<br>Three.js · lit-html · Barlow by Jeremy Tribby</p>
					<blockquote>For everyone who stayed up to see the sun.</blockquote>`;
				items = [exit];
				break;
		}
		const pick = function (i: number) { selected = i; command('accept'); };
		const action = function (i: number, row: Row) {
			return html`<button class=${selected === i ? 'chosen' : ''} @pointermove=${(e: PointerEvent) => { if (e.pointerType === 'mouse') select(i); }}
					@click=${() => pick(i)}>
				<svg viewBox="0 0 30 30"><path d="M15 0l4 10 11 5-11 5-4 10-4-10-11-5 11-5z"/><circle cx="15" cy="15" r="11"/></svg>
				<span>${row.label}</span>${row.value ? html`<b>${row.adjust ? '‹  ' : ''}${row.value}${row.adjust ? '  ›' : ''}</b>` : nothing}
			</button>`;
		};
		render(html`
			${isTitle ? html`<header><a href="../../"><span>‹</span> Playground</a>
				${document.fullscreenEnabled ? html`<button @click=${full} title="Fullscreen (F)"><svg viewBox="0 0 24 24"><path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/></svg></button>` : nothing}</header>` : nothing}
			<section class=${isTitle ? 'title' : 'panel'}>
				${isTitle ? html`<h1><img src="./wordmark.svg" alt="Sunderlight"></h1>` :
					html`<div class="kicker">${kicker}</div><h2>${heading}</h2>${info}`}
				<nav>${items.map((row, i) => action(i, row))}</nav>
			</section>
			<footer>${device === 'touch' ? nothing : html`<span><kbd>${pad ? '✚' : '↑ ↓'}</kbd> Move</span>
				<span><kbd>${pad ? 'A' : 'Enter'}</kbd> Select</span>`}
				${!isTitle ? html`<button @click=${back}><kbd>${pad ? 'B' : device === 'touch' ? '‹' : 'Esc'}</kbd> Back</button>` : nothing}
			</footer>`, ui);
	}
	const stop = function () { input.reset(); if (page === 'battle') open('pause'); };
	window.addEventListener('blur', stop, { signal });
	window.addEventListener('resize', resize, { signal });
	document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); }, { signal });
	document.addEventListener('fullscreenchange', drawMenu, { signal });
	screen.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; stop(); }, { signal });
	screen.addEventListener('webglcontextrestored', function () { lost = false; resize(); }, { signal });
	resize();
	open('title');
	let previous = performance.now(), handle = 0;
	let seen = input.device;
	let shown = '';
	const frame = function (now: number) {
		const dt = Math.min(0.1, Math.max(0, (now - previous) / 1000));
		previous = now;
		input.poll();
		if (seen !== input.device) {
			seen = input.device;
			drawMenu();
		}
		const paused = page === 'pause' || ((page === 'guide' || page === 'options') && parent === 'pause');
		if (!paused) clock += dt;
		if (page === 'fall' && !lost) {
			fall -= dt;
			if (fall <= 0) {
				sound(d.life ? 'win' : 'loss');
				open(d.life ? 'victory' : 'defeat');
			}
		}
		if (page === 'battle') {
			accumulator += dt;
			while (accumulator >= STEP) {
				const controls = d.freeze > 0 ? null : input.read();
				if (controls) step(d, controls, sound);
				else d.freeze -= STEP;
				accumulator -= STEP;
				if ((!d.life || !d.hp) && d.phase !== 'impact') {
					result();
					break;
				}
			}
			if (page === 'battle') drawMenu();
		}
		const active = page === 'battle';
		const shot: Shot = paused || active ? 'battle' : page === 'fall' ? 'fall' : page === 'story' ? 'rival' :
			page === 'victory' || page === 'gifts' || page === 'choice' ? 'victory' : page === 'defeat' ? 'defeat' : 'title';
		const track: SoundFrame['scene'] = paused ? 'pause' : active ? d.phase === 'clash' ? 'clash' : 'battle' :
			page === 'credits' || page === 'ending' ? 'credits' : page === 'victory' || page === 'defeat' ? page :
			page === 'fall' ? 'pause' : shot !== 'title' ? 'story' : 'title';
		audio.update({ scene: track, stage: d.stage, life: d.life, energy: d.hero.energy, speed: d.hero.velocity.length(),
			charging: d.charging, beam: d.firing ? power(d) : 0, pushing: d.excess > 0, music: p.music / 10, sfx: p.sfx / 10 });
		const info = lost ? 'Graphics interrupted. Waiting for recovery…' : notice ||
			(input.device === 'pad' && audio.locked() ? 'Click or press a key to enable browser audio' : '');
		if (status.textContent !== info) status.textContent = info;
		const epilogue = page === 'ending' || (page === 'credits' && ending >= 0);
		const background = epilogue ? 'ending' + ending : shot === 'title' ? 'dawn' : '';
		if (shown !== background) {
			shown = background;
			element('art').style.backgroundImage = shown ? 'url(./' + shown + '.webp)' : 'none';
		}
		if (!lost) scene.draw(d, clock, paused ? 0 : dt, shot, fall);
		handle = requestAnimationFrame(frame);
	};
	handle = requestAnimationFrame(frame);
	return function () {
		cancelAnimationFrame(handle);
		controller.abort();
		scene.dispose();
		audio.dispose();
	};
};
void mountGame('game', start);
