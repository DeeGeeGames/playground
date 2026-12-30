import type { Battle, Setup, Team } from './types';

export type Device = 'pad' | 'keys' | 'touch';
type Page = 'title' | 'brief' | 'guide' | 'settings' | 'pause' | 'abandon' | 'result' | 'loading' | 'failure';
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
	let index = 0;
	let rows: Item[] = [];
	let difficulty: Setup['difficulty'] = 'Regular';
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
		start({ difficulty, formation, seed: Math.floor(Math.random() * 1000000) });
	};
	const render = function() {
		const pad = device === 'pad';
		const touch = device === 'touch';
		const bind = function(gamepad: string, keyboard: string, mobile: string) {
			return '<strong>' + (pad ? gamepad : touch ? mobile : keyboard) + '</strong>';
		};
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
				heading('Instant action   /   Sector control', 'Kestrel Pass',
					'Hold the refinery, relay and depot. Each sector earns one point per second. First to <strong>500</strong> wins.<br><br>Start paused. ' +
					bind('D-pad ← →', '1 / 2 / 3', 'Squad') + ' selects a squad. ' +
					bind('Move LS and press A', 'Right-click', 'Tap') + ' on a sector to secure it. ' +
					bind('Y', 'Tab', 'Pilot') + ' puts you in the lead unit.');
				button('Deploy', launch, '30 vs 30');
				choice('Task force', formation, function(d) { formation = rotate(formations, formation, d); });
				choice('Enemy', difficulty, function(d) { difficulty = rotate(difficulties, difficulty, d); });
				button('Back', back);
				note = formation === 'Balanced' ? 'Each squad brings four different Rigs, a tank, a gunship and infantry.'
					: formation === 'Siege' ? 'A second Lancer replaces each scout. Spot targets for long-range missile volleys.'
					: 'A second Hound replaces each Bastion. Reach the flanks early at the cost of armor.';
				break;
			case 'pause':
				heading('Kestrel Pass', 'Battle paused');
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
				const chapters = [
					['Orders', bind('LS cursor · RS pan · ↑ ↓ zoom', 'Drag to select · WASD pan · Wheel zoom', 'Drag to pan · + / − zoom'),
						bind('A selects · Hold A and drag LS for a group · LB / RB cycle', 'Click to select · [ ] cycle · Shift adds · 1–3 squads', 'Tap to select · Next cycles · Squad selects group') +
						'. Pick a unit, then ' + bind('press A', 'right-click', 'tap') + ' on ground to advance, red to attack or A/B/C to capture. In a crowd, ' + bind('View', 'C', 'the top sector buttons') + ' orders capture. ' + bind('LS click holds · RS click delegates', 'H holds · R delegates', 'Hold stops · Auto delegates') + '.'],
					['Handoff', bind('Y pilot / command · Map LT pause / RT slow · Pilot ↑ pause / ↓ slow', 'Tab pilot / command · Space pause · T slow', 'Pilot / Map · Pause · ¼ speed'),
						'Your orders stay on the visor. Returning to command hands the controls back to the crew. Keep mobile units inside the ring to take a sector. Losses return in waves. Fixed turrets are gone for good.'],
					['Fire control', bind('RS aim · RT / LT fire · RB optics · X camera', 'Mouse aim · Left / right fire · Shift optics · V camera', 'Drag right to aim · 1 / 2 fire · Zoom · View'),
						'Fire through the gun reticle. Lead moving targets and wait for guided lock. Lancers can loft missiles over cover using allied spotters. At maximum heat both weapons shut down until heat falls to 40%.'],
					['Movement', bind('LS drive · LB brake · A align · B recenter', 'WASD drive · F brake · E align · Q recenter', 'Left stick drives · Align turns chassis'),
						'Rigs and tanks turn under an independent sight. Align to walk where you aim. Hit their thinner rear armor. Soldiers and gunships strafe. Gunships climb or dive with ' + bind('A / B', 'E / Q', '↑ / ↓') + '. Turrets only rotate.'],
				];
				const info = chapters[chapter];
				if (info) heading('Field manual   /   0' + (chapter + 1) + ' of 04', info[0] ?? '', info[1] + '<br><br>' + info[2]);
				choice('Page', String(chapter + 1) + ' / 4', function(d) { chapter = (chapter + d + 4) % 4; });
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
				heading('Kestrel Pass', 'Deploying…', 'Establishing tactical link');
				break;
			case 'failure':
				heading('Deployment failed', 'Link offline', 'The battlefield could not load. Check that WebGL 2 and hardware acceleration are available, then reload.');
				button('Reload', function() { location.reload(); });
				button('Back', back);
				break;
		}
		const home = page === 'title';
		const overlay = page === 'pause' || page === 'abandon' || (page === 'settings' || page === 'guide') && returnTo === 'pause';
		element.className = overlay ? 'overlay' : home ? '' : 'sub';
		const prompts = touch || !rows.length ? '' : '<kbd>' + (pad ? 'D-pad' : '↑ ↓') + '</kbd> Navigate <kbd>' +
			(pad ? 'A' : 'Enter') + '</kbd> Select' + (home ? '' : '<kbd>' + (pad ? 'B' : 'Esc') + '</kbd> Back');
		element.innerHTML = '<header><i class="insignia"></i> 7th Armored Division</header><article class="' +
			(home ? 'title' : '') + '">' + text + '<nav></nav>' + (note ? '<p class="note">' + note + '</p>' : '') +
			'</article><footer>' + prompts + '</footer>';
		const nav = element.querySelector('nav');
		rows.forEach(function([label, run, value, change], i) {
			const item = document.createElement('button');
			item.innerHTML = label + '<span>' + value + '</span>';
			item.onpointermove = function(e) { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) focus(i, false); };
			item.onclick = function(e) {
				focus(i, false);
				if (change && e.clientX < item.getBoundingClientRect().left + item.offsetWidth * .52) change(-1);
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
		get active() { return !element.hidden; },
		get outcome() { return page === 'result' ? winner : null; },
		hide() { element.hidden = true; },
		device(next: Device, repaint: boolean) {
			if (device === next) return;
			device = next;
			if (!element.hidden && repaint) render();
		},
		action(key: string) {
			if (key === 'up' || key === 'down') focus(index + (key === 'up' ? -1 : 1));
			else if (key === 'back' || key === 'menu') back();
			else if (key === 'left' || key === 'right') rows[index]?.[3]?.(key === 'left' ? -1 : 1);
			else if (key === 'accept') rows[index]?.[1]();
			else return;
			tick();
		},
		result(b: Battle, kills: number, orders: number) {
			winner = b.winner;
			report = '<div class="tag">Kestrel Pass   /   After action</div><h2>' + (b.winner === 0 ? 'Victory' : 'Defeat') +
				'</h2><p>Sector points   <strong>' + b.scores.map(Math.floor).join(' — ') + '</strong><br>Friendly losses   ' + b.losses[0] +
				'   /   Enemy losses   ' + b.losses[1] + '<br>Orders issued   ' + orders + '   /   Personal kills   ' + kills + '</p>';
			open('result');
		},
	};
};
