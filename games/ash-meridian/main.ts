import { html, render } from 'lit-html';
import { mountGame } from '../../shared/lifecycle';
import { soundtrack } from './audio';
import { command } from './battle';
import { careerView, finishContract, startCareer } from './career';
import { createBattle, isBattle, outcomes, type Battle } from './combat';
import { animate, focusControl, input } from './controls';
import { world } from './career-data';
import { chartControls } from './career-sector';
import { drill } from './drill';
import { guide } from './guide';
import { icon, insignia } from './icons';
import { instant } from './instant';
import { condition, journal, personnel, type Dialog } from './records';
import { isPreferences, isProfile, slot } from './saves';

type Screen = 'title' | 'career' | 'instant' | 'battle' | 'report';
const start = async function (root: HTMLElement) {
	const lifecycle = new AbortController();
	const {signal} = lifecycle;
	const profile = slot('career', isProfile);
	const skirmish = slot('skirmish', isBattle);
	const settings = slot('options', isPreferences);
	const mix = settings.value ?? {music: 50, effects: 70, speed: 1};
	const audio = soundtrack(mix);
	let screen: Screen = 'title';
	let tactical: ReturnType<typeof command> | undefined;
	let contracted = false;
	let exercise: Battle | undefined;
	let returnToCompany = false;
	let device = navigator.maxTouchPoints ? 'touch' : 'mouse';
	let fullscreenError = '';
	const dialogs: Dialog[] = [];
	const battle = function () { return exercise ?? (contracted ? profile.value?.sortie : skirmish.value); };
	const refresh = function (preferred?: string) {
		const top = dialogs.at(-1);
		const errors = [profile.error, skirmish.error, settings.error].filter(Boolean);
		render(html`<div class="sound-tip" hidden>Tap or press a key once to enable browser audio</div>
			<div class="screen" ?inert=${!!top}>${current()}</div>
			${top ? html`<div class="veil"><div class=${top.wide ? 'sheet wide-sheet' : 'sheet'}>
				<header><h2>${top.title}</h2><button @click=${close}>${icon('back')} Back</button></header>
				<div class="sheet-body">${top.view()}</div>
			</div></div>` : ''}
			${errors.length ? html`<div class="warning">${errors.join(' · ')}</div>` : ''}`, root);
		if (preferred !== undefined || !root.contains(document.activeElement)) focusControl(root, preferred);
	};
	const open = function (dialog: Dialog) {
		dialogs.push(dialog);
		refresh('');
		root.querySelector('.sheet-body')?.scrollTo(0, 0);
	};
	const close = function () {
		dialogs.pop();
		refresh('');
	};
	const show = function (where: Screen) {
		dialogs.length = 0;
		screen = where;
		root.dataset['screen'] = where;
		if (where !== 'battle') tactical = undefined;
		refresh('');
	};
	const home = function () { exercise = undefined; show('title'); };
	const train = function () {
		returnToCompany = screen === 'career';
		exercise = drill();
		deploy(exercise, false);
	};
	const finishDrill = function () {
		exercise = undefined;
		show(returnToCompany ? 'career' : 'title');
	};
	const help = function () {
		let chapter = 0;
		open({ title: 'Field guide', wide: true, view() {
			return html`${(screen === 'title' || screen === 'career') && !chapter ? html`<button class="primary training" data-default @click=${train}>Play training drill · Take the beacon</button>` : ''}
				${guide(chapter, i => { chapter = i; refresh(); })}`;
		}});
	};
	const fullscreen = async function () {
		try {
			if (document.fullscreenElement) await document.exitFullscreen();
			else await document.documentElement.requestFullscreen();
		} catch { fullscreenError = 'Fullscreen unavailable here. Open the game in a separate tab.'; }
		refresh();
	};
	const options = function () {
		const set = function (key: keyof typeof mix, value: number) {
			return function () { mix[key] = value; audio.volumes(); settings.write(mix); refresh(); };
		};
		const volume = function (name: 'music' | 'effects') {
			return html`<div class="volume"><b>${name}</b>
				<button ?disabled=${mix[name] === 0} @click=${set(name, Math.max(0, mix[name] - 10))}>−</button>
				<span>${mix[name]}%</span>
				<button ?disabled=${mix[name] === 100} @click=${set(name, Math.min(100, mix[name] + 10))}>+</button></div>`;
		};
		open({title: 'Options', view() {
			return html`${volume('music')}${volume('effects')}
				<div class="eyebrow">Battle playback</div>
				<div class="choices">${[1,2,4].map(speed => html`<button class=${speed === mix.speed ? 'chosen' : ''}
					@click=${set('speed', speed)}>${speed}×</button>`)}</div>
				${document.fullscreenEnabled ? html`<button class="wide" @click=${fullscreen}>${icon('full')}
					${document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen'}</button>` : ''}
				<p>${fullscreenError}</p>
				<div class="eyebrow">Ash Meridian / DeeGee Games</div>
				<p>Original score and stacked mech sprites. Title and pilot illustrations created with OpenAI image generation.</p>
				<small>Russo One, Chakra Petch and Barlow · SIL Open Font License</small>`;
		}});
	};
	const save = function () {
		if (exercise) return;
		if (contracted) profile.write(profile.value);
		else skirmish.write(skirmish.value);
	};
	const deploy = function (b: Battle, career: boolean) {
		contracted = career;
		tactical = command(b, {
			training: !!exercise, update: refresh, open, save, help, menu: pause, impact: audio.impact, speed: () => mix.speed,
			debrief() { audio.resolve(b.result === 'win'); show('report'); },
		});
		show(b.result ? 'report' : 'battle');
	};
	const settle = function (b: Battle, retreat: boolean) {
		if (exercise) return finishDrill();
		if (contracted && profile.value) {
			const career = finishContract(profile.value.career, {
				rounds: b.round, won: b.result === 'win', units: outcomes(b), retreat,
			});
			profile.write({career, sortie:null});
			show('career');
		} else {
			skirmish.write(null);
			show(retreat ? 'title' : 'instant');
		}
	};
	const confirm = function (title: string, text: string, label: string, action: () => void) {
		open({title, view() {
			return html`<p>${text}</p><div class="choices"><button data-default @click=${close}>Cancel</button>
				<button class="destructive" @click=${action}>${label}</button></div>`;
		}});
	};
	const pause = function () {
		const b = battle();
		open({title:'Paused', view() {
			const saveError = (screen === 'career' || contracted) ? profile.error : skirmish.error;
			return html`<div class="action-list">
				<button data-default class="primary" @click=${close}>Resume</button>
				<button @click=${help}>Field guide</button><button @click=${options}>Options</button>
				${exercise && returnToCompany ? html`<button @click=${finishDrill}>Return to company</button>` : ''}
				<button @click=${home}>Return to title</button>
				${!exercise && b && !b.result && screen === 'battle' ? html`<button class="destructive"
					@click=${() => confirm('Withdraw?', contracted ?
						'Concede the contract and the field. Current damage and injuries will carry over.' :
						'End this skirmish and remove its save.', 'Withdraw', () => settle(b, true))}>Withdraw</button>` : ''}
			</div><p>${exercise ? 'Training leaves both save slots untouched.' : saveError || 'Orders save automatically on this device.'}</p>`;
		}});
	};
	const setup = instant(refresh, config => {
		const launch = function () {
			const b = createBattle(config);
			skirmish.write(b);
			deploy(b, false);
		};
		if (skirmish.value || skirmish.error) confirm('Replace battle?', 'This will overwrite your Instant Action save.', 'Deploy', launch);
		else launch();
	}, home);
	const newCareer = function () {
		const begin = function () {
			profile.write({career: startCareer(), sortie: null});
			show('career');
		};
		if (profile.value || profile.error) confirm('New career?', 'This will overwrite your company and its current mission.', 'Start over', begin);
		else begin();
	};
	const resume = function () {
		if (profile.value?.sortie) deploy(profile.value.sortie, true);
		else show('career');
	};
	const title = function () {
		const c = profile.value?.career;
		const quick = skirmish.value;
		return html`<div class="title">
			<div class="embers">${Array.from({length: 26}, (_, i) => html`<i style=${`left:${(i*71)%100}%;animation-delay:-${i * 1.63}s;animation-duration:${7+i%8}s`}></i>`)}</div>
			<div class="title-main">
				<div class="wordmark"><h1><span>${insignia}ASH</span>MERIDIAN</h1>
					<div class="subtitle">Mercenary tactics</div></div>
				<nav class="main-menu">
					${c ? html`<button @click=${resume} data-default>${icon('play')} Continue
						<small>${world(c.location).name} · Day ${c.day}</small></button>` : ''}
					<button ?data-default=${!c} @click=${newCareer}>${icon('career')} ${c ? 'New career' : 'Career'}</button>
					${quick ? html`<button @click=${() => deploy(quick, false)}>${icon('play')} Resume battle
						<small>Round ${quick.round}</small></button>` : ''}
					<button @click=${() => show('instant')}>${icon('combat')} Instant action</button>
					<button disabled>${icon('lock')} Campaign <small>Reserved</small></button>
					<button @click=${help}>${icon('guide')} Field guide <small>Training</small></button>
					<button @click=${options}>${icon('options')} Options</button>
				</nav>
			</div>
			<footer><a href="../../">${icon('exit')} Playground</a>
				<div class="key-hints">${device === 'pad' ? 'D-pad  Navigate    A  Select    B  Back' :
					device === 'touch' ? 'Tap to select' : '↑ ↓  Navigate    Enter  Select    Esc  Back'}</div>
				<span>DeeGee Games</span></footer>
		</div>`;
	};
	const current = function () {
		switch (screen) {
			case 'battle': return tactical?.view();
			case 'instant': return setup.view();
			case 'career': {
				const profileData = profile.value;
				if (!profileData) return title();
				return careerView(profileData.career, {
					menu: home, help, options, train,
					update(c) {
						const last = profileData.career;
						const changed = c.panel !== last.panel || c.status !== last.status || !!c.report !== !!last.report || c.dispatch !== last.dispatch;
						profile.write({career: c, sortie:null});
						refresh(changed ? '' : undefined);
						if (changed) root.querySelector('.am-career')?.scrollTo(0, 0);
					},
					launch(c, config) {
						const b = createBattle(config);
						profile.write({career:c, sortie:b});
						deploy(b, true);
					},
				});
			}
			case 'report': {
				const b = battle();
				if (!b) return title();
				return html`<section class="results"><div class="sheet wide-sheet">
					<div class="eyebrow">After action / Round ${b.round}</div>
					<h2>${b.result === 'win' ? 'Victory' : 'Defeat'}</h2>
					<p>${b.reason}</p>
					<div class="recap">${b.units.map(u => html`<div class=${'pilot ' + u.side}>
						${personnel(u)}<span>${condition(u)}<small>${u.kills} kills · ${u.injuries} hits to pilot</small></span></div>`)}</div>
					<div class="choices">
						<button @click=${() => open(journal(b))}>Combat log</button>
						<button class="primary" data-default @click=${() => settle(b, false)}>${exercise ? 'Finish drill' : contracted ? 'Settle contract' : 'New battle'}</button>
					</div>
				</div></section>`;
			}
			case 'title': return title();
		}
	};
	const back = function () {
		if (dialogs.length) close();
		else if (screen === 'battle' && document.activeElement instanceof HTMLCanvasElement) focusControl(root, '.orders button');
		else if (screen === 'battle') pause();
		else if (screen === 'report' && exercise) finishDrill();
		else if (screen !== 'title') home();
	};
	const poll = input(root, {
		back, menu() { if (dialogs.length) close(); else if (screen === 'battle' || screen === 'career') pause(); else options(); },
		board(dx, dy) { return !dialogs.length && !!tactical?.board(dx, dy); },
		select() { if (!dialogs.length) tactical?.select(); },
		inspect() { if (!dialogs.length) tactical?.inspect(); },
		map() { return dialogs.length ? undefined : tactical ?? chartControls(root); },
		device(value) {
			if (device === value) return;
			device = root.dataset['device'] = value;
			if (screen === 'title') refresh();
		},
		sound(strong) {
			audio.unlock();
			if (strong) audio.click(true);
			const tip = root.querySelector('.sound-tip');
			tip?.toggleAttribute('hidden', !audio.blocked || device !== 'pad' || (!mix.music && !mix.effects));
		},
	}, signal);
	const background = function () {
		if (document.hidden) {
			audio.pause();
			if (screen === 'battle' && !dialogs.length) pause();
		} else if (navigator.userActivation?.hasBeenActive) audio.unlock();
	};
	document.addEventListener('visibilitychange', background, {signal});
	document.addEventListener('fullscreenchange', () => refresh(), {signal});
	root.dataset['device'] = device;
	home();
	const stop = animate(now => {
		if (document.hidden) return;
		poll(now);
		if (screen === 'instant') setup.preview(root);
		audio.tick(screen === 'battle' ? 'combat' : screen === 'title' ? 'title' : 'orbit');
		tactical?.tick(root, now, !!dialogs.length);
	});
	return async function () {
		lifecycle.abort();
		await stop();
		await audio.dispose();
		root.replaceChildren();
	};
};

void mountGame('game', start);
