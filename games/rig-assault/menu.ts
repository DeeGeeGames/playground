import { battlefields, redMesa } from './battlefields';
import { createControls } from './controls';
import { briefing, chapters, objectives } from './guide';
import { drawSurvey } from './survey';
import { modes, type Mode, type Battle, type Setup, type Team } from './types';

export type Device = 'pad' | 'keys' | 'touch';
type Page = 'controls' | 'title' | 'brief' | 'guide' | 'settings' | 'pause' | 'abandon' | 'result' | 'loading' | 'failure';
type Item = [string, () => void, string, ((direction: number) => void) | undefined];
const storageKey = 'rig-assault.preferences.v1';
const read = function(key: string, fallback: number, max: number): number {
	try {
		const value = Number.parseInt(localStorage.getItem(storageKey + key) ?? '', 10);
		return value >= 0 && value <= max ? value : fallback;
	} catch { return fallback; }
};

const volume = read('volume', 6, 10);
export const options = {
	volume,
	music: read('music', volume ? 5 : 0, 10),
	sensitivity: read('sensitivity', 4, 8),
	invert: read('invert', 0, 1),
	detail: read('detail', 1, 1),
};
const save = function() {
	try {
		for (const [key, value] of Object.entries(options)) localStorage.setItem(storageKey + key, String(value));
	} catch { /* Storage can be unavailable in a private session. */ }
};

const outcomeSummary = function(b: Battle) {
	if (b.mode === 'Breakthrough') return 'Lines secured   <strong>' + b.stage + ' / 3</strong>';
	const score = '   <strong>' + b.scores.map(Math.floor).join(' — ') + '</strong>';
	if (b.mode === 'Conquest') return 'Sector points' + score;
	if (!b.units.some(u => u.team !== b.winner && u.hp > 0 && u.kind !== 'turret')) {
		return b.winner === 0 ? 'Enemy surrendered' : 'Your battalion surrendered';
	}
	const tie = b.scores[0] === b.scores[1] ? '<br>Tiebreak · Mobile HP, then fewest losses' : '';
	return 'Final strength' + score + tie;
};

const formations = ['Balanced', 'Siege', 'Rapid'] as const;
const difficulties = ['Recruit', 'Regular', 'Veteran'] as const;
const rotate = function<T>(values: readonly T[], value: T, step: number): T {
	return values[(values.indexOf(value) + values.length + step) % values.length] ?? value;
};

export const createMenu = function(
	element: HTMLElement, start: (setup: Setup) => void, resume: () => void, leave: () => void, tick: () => void,
) {
	let page: Page = 'title';
	let returnTo: Page = 'title';
	let device: Device = navigator.maxTouchPoints ? 'touch' : 'keys';
	let controls: ReturnType<typeof createControls> | undefined;
	let index = 0;
	let rows: Item[] = [];
	let difficulty: Setup['difficulty'] = 'Regular';
	let map = redMesa;
	let mode: Mode = 'Conquest';
	let formation: Setup['formation'] = 'Balanced';
	let report = '';
	let winner: Team | null = null;
	let chapter = 0;
	const focus = function(next: number, scroll = true) {
		if (!rows.length) return;
		index = (next + rows.length) % rows.length;
		element.querySelectorAll('button').forEach(function(button, i) {
			button.classList.toggle('focus', i === index);
			if (i === index && scroll) button.scrollIntoView({ block: 'nearest' });
		});
	};
	const open = function(next: Page, row = 0) {
		controls = undefined;
		page = next;
		element.hidden = false;
		element.scrollTop = 0;
		index = row;
		render();
	};
	const back = function() {
		if (page === 'pause') resume();
		else if (page === 'guide' || page === 'settings') open(returnTo, (page === 'guide' ? 1 : 2));
		else if (page === 'abandon') open('pause', 3);
		else if (page === 'brief' || page === 'result' || page === 'failure') open('title');
	};
	const more = function(next: 'guide' | 'settings') {
		returnTo = page;
		chapter = 0;
		open(next);
	};
	const launch = function() {
		open('loading');
		start({ map, mode, difficulty, formation, seed: Math.floor(Math.random() * 1000000) });
	};
	const render = function() {
		if (page === 'controls') {
			if (!controls) controls = createControls(element, device, returnTo === 'pause', () => open('settings'), tick);
			return;
		}
		const pad = device === 'pad';
		const touch = device === 'touch';
		let text = '';
		let note = '';
		rows = [];
		const button = function(label: string, run: () => void, value = '') {
			rows.push([label, run, value, undefined]);
		};
		const choice = function(label: string, value: string, change: (step: number) => void) {
			const set = function(d: number) { change(d); save(); render(); };
			rows.push([label, function() { set(1); }, '‹  ' + value + '  ›', set]);
		};
		const heading = function(small: string, title: string, body = '') {
			text = '<div class="tag">' + small + '</div><h2>' + title + '</h2><p>' + body + '</p>';
		};
		switch (page) {
			case 'title':
				text = '<h1>Rig Assault</h1><div class="strap">Combined Arms</div>';
				button('Instant action', function() { open('brief'); }, '▶');
				button('Field manual', function() { more('guide'); });
				button('Settings', function() { more('settings'); });
				button('Experiments', function() { location.href = '../../'; }, '↗');
				break;
			case 'brief':
				heading('Instant action   /   ' + mode, map.name,
					'<canvas class="survey" width="384" height="384"></canvas>' +
					'<span class="terrain">' + (map.boundary / 500).toFixed(1) + ' km across   /   ' + map.description + '</span>' + briefing(device, mode));
				button('Deploy', launch, '30 vs 30');
				choice('Mode', mode, function(d) { mode = rotate(modes, mode, d); });
				choice('Map', map.name, function(d) { map = rotate(battlefields, map, d); });
				choice('Task force', formation, function(d) { formation = rotate(formations, formation, d); });
				choice('Enemy', difficulty, function(d) { difficulty = rotate(difficulties, difficulty, d); });
				button('Back', back);
				note = formation === 'Balanced' ? 'Each squad brings four different Rigs, a tank, a gunship and infantry.'
					: formation === 'Siege' ? 'A second Lancer replaces each scout. Spot targets for long-range missile volleys.'
					: 'A second Hound replaces each Bastion. Reach the flanks early at the cost of armor.';
				break;
			case 'pause':
				heading(map.name + '   /   ' + mode, 'Battle paused', objectives[mode]);
				button('Resume', resume);
				button('Field manual', function() { more('guide'); });
				button('Settings', function() { more('settings'); });
				button('Withdraw', function() { open('abandon'); });
				break;
			case 'abandon':
				heading('Confirm withdrawal', 'Leave battle?', 'This will end the current match.');
				button('Keep fighting', resume);
				button('End match', function() { leave(); open('title'); });
				break;
			case 'settings': {
				heading('Systems', 'Settings');
				button('Controls', function() { open('controls'); }, '›');
				const setting = function(key: keyof typeof options, label: string, value: string, size: number) {
					choice(label, value, function(d) { options[key] = (options[key] + d + size) % size; });
				};
				setting('volume', 'Battle audio', options.volume * 10 + '%', 11);
				setting('music', 'Music', options.music * 10 + '%', 11);
				setting('sensitivity', 'Aim speed', (60 + 10 * options.sensitivity) + '%', 9);
				setting('invert', 'Vertical aim', options.invert ? 'Inverted' : 'Normal', 2);
				setting('detail', 'Graphics', options.detail ? 'High' : 'Performance', 2);
				if (document.fullscreenEnabled) button('Fullscreen', function() {
					const task = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
					void task.catch(function() { open('settings', index); });
				}, document.fullscreenElement ? 'On' : 'Off');
				button('Back', back);
				note = 'DeeGee Games   /   Barlow type by Jeremy Tribby, SIL Open Font License.';
				break;
			}
			case 'guide': {
				const pages = chapters(device);
				const info = pages[chapter];
				if (info) heading('Field manual   /   0' + (chapter + 1) + ' of 0' + pages.length, info[0], info[1]);
				choice('Page', String(chapter + 1) + ' / ' + pages.length, function(d) { chapter = (chapter + d + pages.length) % pages.length; });
				button('Back', back);
				break;
			}
			case 'result':
				text = report;
				button('Fight again', launch);
				button('Change setup', function() { open('brief'); });
				button('Main menu', back);
				break;
			case 'loading':
				heading(map.name, 'Deploying…', 'Establishing tactical link');
				break;
			case 'failure':
				heading('Deployment failed', 'Link offline', 'The battlefield could not load. Check that WebGL 2 and hardware acceleration are available, then reload.');
				button('Reload', function() { location.reload(); });
				button('Back', back);
				break;
		}
		const home = page === 'title';
		const brief = page === 'brief';
		const overlay = page === 'pause' || page === 'abandon' || (page === 'settings' || page === 'guide') && returnTo === 'pause';
		element.className = overlay ? 'overlay' : home ? '' : 'sub';
		const prompts = touch || !rows.length ? '' : '<kbd>' + (pad ? 'D-pad' : '↑ ↓') + '</kbd> Navigate <kbd>' +
			(pad ? 'A' : 'Enter') + '</kbd> Select' + (home ? '' : '<kbd>' + (pad ? 'B' : 'Esc') + '</kbd> Back');
		element.innerHTML = '<header><i class="insignia"></i> 7th Armored Division</header><article class="' +
			(home ? 'title' : brief ? 'brief' : '') + '">' + text + '<nav></nav>' + (note ? '<p class="note">' + note + '</p>' : '') +
			'</article><footer>' + prompts + '</footer>';
		const survey = element.querySelector('canvas.survey');
		if (survey instanceof HTMLCanvasElement) drawSurvey(survey, map);
		const nav = element.querySelector('nav');
		rows.forEach(function([label, run, value, change], i) {
			const item = document.createElement('button');
			item.innerHTML = label + '<span>' + value + '</span>';
			item.onpointermove = function(e) { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) focus(i, false); };
			item.onclick = function(e) {
				focus(i, false);
				const bounds = item.lastElementChild?.getBoundingClientRect();
				const split = bounds && e.clientX >= bounds.left ? bounds.left + bounds.width / 2
					: item.getBoundingClientRect().left + item.offsetWidth * .52;
				if (change && e.clientX < split) change(-1);
				else run();
				tick();
			};
			nav?.append(item);
		});
		focus(index);
	};
	document.addEventListener('fullscreenchange', function() { if (page === 'settings' && !element.hidden) render(); });
	return {
		open,
		get controls() { return controls; },
		get active() { return !element.hidden; },
		get outcome() { return page === 'result' ? winner : null; },
		hide() { element.hidden = true; },
		device(next: Device, repaint: boolean) {
			if (device === next) return;
			device = next;
			controls?.device(next);
			if (!element.hidden && repaint) render();
		},
		action(key: string) {
			if (controls) { controls.navigate(key); return; }
			if (key === 'up' || key === 'down') focus(index + (key === 'up' ? -1 : 1));
			else if (key === 'back' || key === 'menu') back();
			else if (key === 'left' || key === 'right') rows[index]?.[3]?.(key === 'left' ? -1 : 1);
			else if (key === 'accept') rows[index]?.[1]();
			else return;
			tick();
		},
		result(b: Battle, kills: number, orders: number) {
			winner = b.winner;
			report = '<div class="tag">' + b.terrain.map.name + '   /   ' + b.mode + '   /   After action</div><h2>' + (b.winner === 0 ? 'Victory' : 'Defeat') +
				'</h2><p>' + outcomeSummary(b) + '<br>Friendly losses   ' + b.losses[0] +
				'   /   Enemy losses   ' + b.losses[1] + '<br>Orders issued   ' + orders + '   /   Personal kills   ' + kills + '</p>';
			open('result');
		},
	};
};
