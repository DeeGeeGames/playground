import { emblem, keycap } from './art';
import type { Game } from './game';
import type { Command, Device } from './input';
import { abilities, chapters, colors, details, echoes, firstWolf, irises, modes, options, packs, ranks, traits, vows, type Identity } from './lore';
import { atlas, mapView } from './map';
import { level, maxBreath, maxLife, points, threshold, upgrade, validName, type Journey, type Settings } from './progress';
import type { Cue } from './sound';
import { clamp } from './world';

type Page = 'title' | 'confirm' | 'create' | 'name' | 'story' | 'play' | 'pause' | 'map' | 'growth' | 'guide' | 'journal' | 'settings' | 'claim' | 'fall' | 'memory' | 'ending' | 'credits' | 'vow' | 'trial' | 'watch';
type Row = { name: string; run: () => void; value?: string; adjust?: (n: number) => void };
type Actions = {
	game: () => Game; saved: () => Journey | undefined; settings: Settings; store: () => void;
	start: (identity: Identity, mode: number) => void; resume: () => void; change: (screen: Page) => void;
	sound: (cue: Cue) => void; device: () => Device; notice: (message: string) => void;
};
const wrap = function(value: number, n: number) { return (value % n + n) % n; };
const choices = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ -⌫✓';
const heading = function(top: string, title: string) { return '<small class="eyebrow">' + top + '</small><h2>' + title + '</h2>'; };
const group = function(title: string, rows: string[][]) {
	return heading('Field guide', title) + '<div class="reference">' + rows.map(row =>
		'<div><b>' + row[0] + '</b><span>' + row[1] + '</span></div>').join('') + '</div>';
};
const guide = function(page: number, device: Device) {
	const pad = device === 'pad', touch = device === 'touch';
	const control = function(button: string, key: string, gesture: string) { return pad ? button : touch ? gesture : key; };
	if (page === 0) return group('The hunt', [
		[control('Left / right stick', 'WASD / arrows', 'Drag left / right'), 'Move / turn the camera. Approach prey slowly.'],
		[control('LT / RT', 'C / Shift', 'Scent / sprint'), 'Hold for scent or sprint. Scent hides your approach and reveals trails.'],
		[control('X / LB', 'J or click / F', 'Bite / lock'), 'Hold for a bite chain. Toggle focus to follow nearby prey or a rival.'],
		[control('B', 'Space / right click', 'Dodge'), 'Dodge through a strike as the warning fills. A clean evade restores breath.'],
		[control('A', 'E', 'Use'), 'Eat and share prey, drink at springs, recover at refuges or recall a memory.'],
		[control('Y / RB', 'Q / R', 'Leap / howl'), 'Pounce at level 2. Rally howl at level 3.'],
		[control('View / ↑ / Menu', 'M / G / Esc', 'Map / wolf / Ⅱ'), 'Map, growth and pause. Remain still in menus.'],
	]);
	if (page === 1) return group('Living trails', [
		['Life & breath', 'Red is life. Gold is breath. Release sprint and bite to catch your breath.'],
		['Hunger & thirst', 'Green is food. Blue is water. Empty meters drain life. Stay fed and hydrated to heal outside combat.'],
		['Den stores', 'Share meat to stock the den. If stores run out, breath returns slowly and Fern stays home.'],
		['Refuges', 'Kill alphas to open travel. Rest restores life. Meals cost fewer stores per win, then become free at six. Water flows from the third win.'],
		['Family', 'Claim two territories and keep food in the den. Fern joins your hunt and bites rivals.'],
	]);
	return group('Borders & signs', [
		['The map', 'North is up. Choose a red number to track its alpha or a gold paw to travel. Travel is disabled in combat.'],
		['Scent', 'Gold leads to prey. Blue marks a spring. Find six blue diamonds to uncover your past and raise maximum life.'],
		['Take a border', 'Cross within 20 m. Defeat the guards in waves, then kill the alpha. Check the map for its attack pattern.'],
		['Break away', 'Run over 32 m from the cairn. Slain guards stay down. Surviving wolves regain life.'],
		['If you fall', 'Lose up to ten stores and wake at a refuge. Your rank, traits, memories and territories remain.'],
	]);
};
export const createMenus = function(root: HTMLElement, actions: Actions, signal: AbortSignal) {
	let page: Page = 'title', source: Page = 'title';
	let selection = 0, detail = 0, rows: Row[] = [];
	let draft = { ...firstWolf }, mode = 1, name = '';
	let mainIndex = 0;
	const s = function() { return actions.game().s; };
	const start = function() { show('create'); };
	const play = function() { show('play'); };
	const open = function(target: Page) {
		source = page;
		mainIndex = selection;
		show(target);
	};
	const back = function() {
		switch (page) {
			case 'title': case 'claim': case 'fall': case 'ending': case 'story': return;
			case 'create': case 'confirm': show('title'); break;
			case 'name': show('create', 1); break;
			case 'pause': case 'memory': case 'vow': case 'trial': play(); break;
			default: show(source, mainIndex, source === 'trial' ? actions.game().streak : 0);
		}
		actions.sound('back');
	};
	const finishName = function() {
		if (!validName(name.trim())) return;
		draft.name = name.trim();
		show('create', 1);
	};
	const type = function(char: string) {
		if (char === '⌫') name = name.slice(0, -1);
		else if (char === '✓') { finishName(); return; }
		else if (name.length < 14 && /^[a-zA-Z '-]$/.test(char)) {
			const next = name + (name && !name.endsWith(' ') ? char.toLowerCase() : char.toUpperCase());
			if (validName(next)) name = next;
		}
		render();
	};
	const naming = function(key: string) {
		if (page !== 'name') return false;
		if (key === 'Enter') finishName();
		else if (key === 'Backspace') type('⌫');
		else if (key.length === 1) type(key);
		else return false;
		return true;
	};
	let fullscreenFailed = false;
	const toggleFullscreen = async function() {
		try {
			if (document.fullscreenElement) await document.exitFullscreen();
			else await document.documentElement.requestFullscreen();
		} catch {
			fullscreenFailed = true;
			if (page === 'settings') render();
		}
	};
	document.addEventListener('fullscreenchange', function() {
		fullscreenFailed = false;
		if (page === 'settings') render();
	}, { signal });
	const settingsRows = function(): Row[] {
		const prefs = actions.settings;
		const toggles = [
			['invert', 'Invert camera Y'], ['shake', 'Camera shake'], ['rumble', 'Controller rumble'], ['hints', 'Move hints'], ['quality', 'High detail'],
		] as const;
		const sliders = [['music', 'Music'], ['effects', 'Effects'], ['sensitivity', 'Camera speed']] as const;
		const entries: Row[] = [...sliders.map(function([key, name]) {
			const adjust = function(n: number) { prefs[key] = clamp(prefs[key] + n, 0, 10); actions.store(); render(); };
			return { name, value: prefs[key] * 10 + '%', adjust, run: () => adjust(prefs[key] === 10 ? -10 : 1) };
		}), ...toggles.map(function([key, name]) {
			const run = function() { prefs[key] = !prefs[key]; actions.store(); render(); };
			return { name, value: prefs[key] ? 'On' : 'Off', run, adjust: run };
		})];
		if (document.fullscreenEnabled) {
			entries.push({
				name: 'Fullscreen', value: document.fullscreenElement ? 'On' : 'Off',
				run: toggleFullscreen, adjust: toggleFullscreen,
			});
		}
		return [...entries, { name: 'Back', run: back }];
	};
	const newWolf = function(): Row[] {
		const difficulty = function(n: number) { mode = wrap(mode + n, modes.length); render(); };
		return [
			{ name: 'Begin journey', run: function() { actions.start(draft, mode); show('story'); } },
			{ name: 'Name', value: draft.name, run: function() { name = ''; show('name'); } },
			...details.map(function([key, name]) {
				const adjust = function(n: number) { draft[key] = wrap(draft[key] + n, options[key].length); render(); };
				const color = key === 'eyes' ? irises[draft.eyes] : key === 'fur' || key === 'chest' ? colors[draft[key]] : undefined;
				const swatch = color ? '<i class="swatch" style="background:' + color[1] + '"></i>' : '';
				return { name, adjust, value: swatch + options[key][draft[key]], run: () => adjust(1) };
			}),
			{ name: 'Difficulty', value: modes[mode] ?? 'Wild', run: () => difficulty(1), adjust: difficulty },
		];
	};
	const progressPanel = function() {
		const j = s(), n = level(j);
		const skills = abilities.map(a => '<div class="' + (a.level <= n ? 'learned' : '') + '"><b>' + a.level + ' · ' + a.title + '</b><span>' + a.help + '</span></div>').join('');
		return heading('Level ' + n + '  ·  ' + j.xp + (n < 16 ? ' / ' + threshold(n + 1) : '') + ' XP', j.wolf.name + ' · ' + ranks[j.wins.length]) +
			'<p>' + points(j) + ' trait points &nbsp; · &nbsp; ' + maxLife(j) + ' life &nbsp; · &nbsp; ' + maxBreath(j) + ' breath</p>' +
			'<div class="skills">' + skills + '</div>';
	};
	const journalEntries = function() {
		const j = s();
		return [
			{ name: 'The Hollow pack', story: (j.stores === 0 ? 'Pip is going hungry. Hunt and share meat to bring Fern back.' : j.wins.length < 2 ?
				'Rowan leads the pack. Pip needs food. Your sister Fern will follow once you open two borders.' :
				'Fern runs beside you. At home, Pip is learning the names of the trails you opened.') +
				'  ·  ' + j.hunts + ' meals shared  ·  ' + j.dodges + ' evades  ·  ' + j.falls + ' falls' },
			...vows.map(function(v, i) {
				const done = [j.hunts, j.salt, j.thaw][i];
				return { name: done ? v.name : 'Pack vow', story: done ? v.story : v.goal + '. ' +
					(['Stalk a hare with Scent, then bite and share the meat.', 'Find fresh water on the Amber Coast. Look for blue dots on your map.', 'Learn Rally howl at level 3. Stand in a blue spring in the White Teeth and howl.'][i] ?? '') };
			}),
			...j.wins.flatMap(i => { const p = packs[i]; return p ? [{ name: p.name, story: p.tale }] : []; }),
			...j.memories.flatMap(i => { const e = echoes[i]; return e ? [{ name: e.name, story: e.story }] : []; }),
		];
	};
	const travel = function() {
		const index = atlas[selection] ?? -1;
		if (index < 0 || s().wins.includes(index)) {
			if (!actions.game().travel(index)) { actions.sound('back'); return; }
			actions.notice('Reached ' + (packs[index]?.name ?? 'Hollow den'));
		} else s().tracked = index;
		actions.store();
		play();
	};
	const chapter = function(top: string, title: string, body: string) {
		return emblem + heading(top, title) + '<p class="storytext">' + body + '</p>';
	};
	const layout = function() {
		const j = s(), saved = actions.saved();
		const single = function(name: string, run: () => void) { rows.push({ name, run }); };
		switch (page) {
			case 'title':
				if (saved) single('Continue', function() { actions.resume(); play(); });
				single('New journey', function() {
					draft = { ...firstWolf }; mode = 1;
					if (saved) show('confirm');
					else start();
				});
				single('Field guide', () => open('guide'));
				single('Settings', () => open('settings'));
				single('Credits', () => open('credits'));
				return '<header>' + emblem + '<h1>Winterjaw</h1><small>The Hollow Pack</small></header>' +
					(saved ? '<div class="saved">' + saved.wolf.name + ' · ' + ranks[saved.wins.length] + ' · ' + saved.wins.length + '/9 lands</div>' : '');
			case 'confirm':
				single('Keep my journey', back);
				single('Create a new wolf', start);
				return heading('One local save', 'A new trail') + '<p>Beginning a journey with a new wolf will replace your current save. You may return until you choose Begin journey.</p>';
			case 'create':
				rows = newWolf();
				return heading('The Hollow pack', 'Your wolf');
			case 'name':
				return heading('Name your wolf', name || '…') + '<div class="letters">' + Array.from(choices).map((ch, i) =>
					'<button data-pin="' + i + '" class="' + (selection === i ? 'selected' : '') + '">' + (ch === ' ' ? '␣' : ch) + '</button>').join('') +
					'</div><p>1–14 letters · ' + (actions.device() === 'pad' ? 'X erases · Y accepts' : actions.device() === 'keys' ? 'Backspace erases · Enter accepts' : '⌫ erases · ✓ accepts') + '</p>';
			case 'story': {
				const entry = chapters[detail];
				single(detail < 2 ? 'Continue' : 'Run with the pack', function() {
					if (detail >= 2) { play(); actions.notice('Follow the hare · Hold scent to stalk'); }
					else { detail++; render(); }
				});
				return chapter('Prologue  ·  ' + (detail + 1) + ' / 3', entry?.[0] ?? '', entry?.[1] ?? '');
			}
			case 'pause':
				single('Resume', play);
				if (actions.game().trial) {
					single('End watch', function() { actions.game().stopTrial(); play(); });
					return heading('Night watch · ' + actions.game().streak + ' / 9', 'Watch paused');
				}
				if (j.ended && actions.game().safe) single('Night watch', () => open('watch'));
				single('Territories', () => open('map'));
				single('Traits & abilities', () => open('growth'));
				single('Pack journal', () => open('journal'));
				single('Field guide', () => open('guide'));
				single('Settings', () => open('settings'));
				single('Save & return to title', function() { actions.store(); show('title'); });
				return heading(modes[j.mode] + ' · ' + j.wins.length + ' / 9 lands', 'Trail paused') +
					'<div class="vows">' + vows.map((v, i) => '<span>' + ([j.hunts, j.salt, j.thaw][i] ? '✓ ' : '◇ ') + v.goal + '</span>').join('') + '</div>';
			case 'settings':
				rows = settingsRows();
				return heading('Audio & play', 'Settings') +
					(fullscreenFailed ? '<small role="status">Try fullscreen with a click, tap or Enter.</small>' : '');
			case 'guide': case 'journal': {
				const entries = journalEntries();
				const count = page === 'guide' ? 3 : entries.length;
				const entry = entries[detail];
				const adjust = function(n: number) { detail = wrap(detail + n, count); render(); };
				rows = [{ name: page === 'guide' ? 'Guide' : 'Entry', value: detail + 1 + ' / ' + count, adjust, run: () => adjust(1) }, { name: 'Back', run: back }];
				return page === 'guide' ? guide(detail, actions.device()) : chapter(j.memories.length + ' / 6 memories  ·  ' + Math.ceil(j.stores) + '% stores', entry?.name ?? '', entry?.story ?? '');
			}
			case 'growth':
				rows = traits.map(function(trait) {
					return { name: trait.name + ' ' + j[trait.key] + '/5', value: trait.text, run: function() {
						if (upgrade(j, trait.key)) {
							actions.sound('level'); actions.store(); render();
						} else actions.sound('back');
					} };
				});
				single('Back', back);
				return progressPanel();
			case 'map': return heading('Nine territories', 'The valley') + mapView(actions.game(), selection);
			case 'watch':
				single('Take the watch', function() {
					actions.store();
					if (actions.game().beginTrial()) play();
					else actions.sound('back');
				});
				single('Back', back);
				return chapter('Best watch · ' + j.best + ' / 9', 'Night watch', 'In dreams, the nine alphas return. Face them alone with your traits and a single life. Each victory restores 24 extra life. Your lands stay safe if you fall.');
			case 'trial':
				single('Roam the valley', play);
				single('Try again', () => open('watch'));
				return chapter('Night watch · Best ' + j.best + '/9', detail === 9 ? 'Dawn breaks' : 'You awaken', detail + ' of 9 alphas defeated. ' + (detail === 9 ? 'There are no more voices in the dark. For the first time in many moons, the valley sleeps.' : 'The old rivals fade with the stars. A new night will come.'));
			case 'vow': {
				const v = vows[detail];
				single('Continue', play);
				return chapter('Pack vow · ' + [j.hunts, j.salt, j.thaw].filter(Boolean).length + ' / 3', v?.name ?? '', v?.story ?? '');
			}
			case 'memory': {
				const e = echoes[detail];
				single('Carry it home', play);
				return chapter('Memory ' + j.memories.length + ' / 6  ·  +3 life', e?.name ?? '', e?.story ?? '');
			}
			case 'claim': {
				const p = packs[detail];
				const last = j.wins.length === packs.length;
				single(last ? 'Return to the valley' : 'Continue', play);
				const learned = actions.game().unlocked;
				const reward = learned.length ? '<strong>Learned · ' + learned.join(' · ') + '</strong>' : '';
				return chapter('Border opened  ·  ' + j.wins.length + ' / 9', p?.name ?? '', p?.tale ?? '') +
					reward + '<strong>Rank · ' + ranks[j.wins.length] + '</strong><p>' + (j.wins.length === 2 ? 'Your sister Fern joins the hunt. ' : '') + 'Fast travel opened. ' + (actions.game().cost ? 'A meal costs ' + actions.game().cost + ' stores.' : 'Meals are free.') + (actions.game().waterSupply ? ' Water supply ' + actions.game().waterSupply + '%.' : ' Drink at springs.') + '</p>';
			}
			case 'fall':
				single('Wake at a refuge', function() { actions.game().recover(); actions.store(); play(); });
				return chapter('The trail goes cold', 'Fallen', (!j.hunger || !j.thirst ? 'You ran out of food or water.' : packs[detail]?.tactic ?? 'Even a wounded boar can turn on a hunter.') +
					' Your family carries you back. Lose up to ten stores and keep your victories.');
			case 'ending':
				single('Roam the valley', play);
				single('Night watch', () => open('watch'));
				single('Credits', () => open('credits'));
				return chapter('Epilogue · Alpha of the Hollow pack', 'The river sings', 'When Pip drinks from the old river, Rowan steps aside. She waits for you to eat first. You set the meal between you, ' +
					j.wolf.name + ', and nine trails fill with the sound of paws.' + (j.memories.length === 6 ? ' In the echo of your howl, your mother answers.' : ' Follow the blue stones to hear your mother’s voice again.')) +
					'<strong>' + j.hunts + (j.hunts === 1 ? ' hunt · ' : ' hunts · ') + j.memories.length + '/6 memories · ' + Math.floor(j.time / 60) + ' minutes</strong>';
			case 'credits':
				single('Back', back);
				return chapter('A DeeGee Games experiment', 'Winterjaw', 'For the ones who leave a trail home.') +
					'<p>Original world, creatures and music for The Hollow Pack<br>Three.js · Cinzel · Lora · Barlow</p>';
			case 'play': return '';
		}
	};
	const footer = function() {
		const pad = actions.device() === 'pad';
		const backButton = ['title', 'story', 'claim', 'fall', 'ending'].includes(page) ? '' :
			'<button data-go="back">' + keycap(pad ? 'B' : 'Esc') + 'Back</button>';
		return '<footer>' + (actions.device() === 'touch' ? '' : '<span>' + keycap(pad ? '✚' : '↑↓') + 'Navigate</span><span>' + keycap(pad ? 'A' : 'Enter') + 'Select</span>') + backButton +
			(page === 'create' ? '<button data-go="spin">' + keycap(pad ? 'RS' : '↻') + 'Rotate</button>' : '') + '</footer>';
	};
	const render = function() {
		rows = [];
		root.hidden = page === 'play';
		root.className = page;
		if (root.hidden) { root.replaceChildren(); return; }
		const body = layout();
		const list = rows.map(function(row, i) {
			const value = row.value ? '<span>' + row.value + '</span>' : '';
			const adjust = function(n: number) { return row.adjust ? '<button data-dir="' + n + '" data-row="' + i + '" aria-label="' +
				(n > 0 ? 'Next ' : 'Previous ') + row.name + '">' + (n > 0 ? '›' : '‹') + '</button>' : ''; };
			return '<div class="row ' + (selection === i ? 'selected' : '') + '">' + adjust(-1) + '<button class="pick" data-row="' + i + '">' +
				'<b>' + row.name + '</b>' + value + '</button>' + adjust(1) + '</div>';
		}).join('');
		const note = page === 'create' ? '<small class="mode">' + ['Gentle combat and slower hunger', 'Balanced hunts and rival packs', 'Fierce packs and a harsher winter'][mode] + '</small>' : '';
		root.innerHTML = '<div class="panel">' + body + '<nav>' + list + '</nav>' + note + '</div>' + footer();
		const selected = root.querySelector('.selected > .pick, .selected[data-pin]');
		if (selected instanceof HTMLElement) {
			selected.focus({ preventScroll: true });
			selected.scrollIntoView({ block: 'nearest' });
		}
	};
	const show = function(next: Page, index = 0, data = 0) {
		page = next;
		selection = next === 'map' ? Math.max(0, atlas.indexOf(s().tracked)) : index;
		detail = data;
		actions.change(page);
		render();
	};
	const command = function(cmd: Command) {
		if (page === 'play') {
			if (actions.game().hero.hp <= 0 || actions.game().celebration > 0) return;
			if (actions.game().trial && cmd !== 'pause' && cmd !== 'back') return;
			actions.sound('open');
			open(cmd === 'map' ? 'map' : cmd === 'growth' ? 'growth' : cmd === 'guide' ? 'guide' : 'pause');
			return;
		}
		if (cmd === 'back' || cmd === 'pause' && page === 'pause' || page === cmd) { back(); return; }
		const x = cmd === 'left' ? -1 : cmd === 'right' ? 1 : 0;
		const y = cmd === 'up' ? -1 : cmd === 'down' ? 1 : 0;
		if (x || y) actions.sound('move');
		if (cmd === 'accept') actions.sound('select');
		if (page === 'name') {
			if (cmd === 'erase') type('⌫');
			else if (cmd === 'finish' || cmd === 'pause') finishName();
			else if (cmd === 'accept') type(choices[selection] ?? '');
			else { selection = wrap(selection + x + y * 6, choices.length); render(); }
		} else if (page === 'map') {
			if (cmd === 'accept') travel();
			else {
				if (x) selection = wrap(selection + x, atlas.length);
				if (y) selection = selection === 9 ? y > 0 ? 1 : 7 : selection + y * 3 > 8 || selection + y * 3 < 0 ? 9 : selection + y * 3;
				render();
			}
		} else if (cmd === 'accept') rows[selection]?.run();
		else if (y) { selection = wrap(selection + y, rows.length); render(); }
		else if (x) rows[selection]?.adjust?.(x);
	};
	root.addEventListener('click', function(e) {
		const el = e.target instanceof Element ? e.target.closest('button') : null;
		if (!el) return;
		const d = el.dataset;
		if (d['go'] === 'back') back();
		else if (d['go'] === 'travel') travel();
		else if (d['pin']) {
			selection = Number(d['pin']);
			if (page === 'map') render();
			else command('accept');
		} else if (d['row']) {
			selection = Number(d['row']);
			command(d['dir'] ? d['dir'] === '1' ? 'right' : 'left' : 'accept');
		}
	}, { signal });
	return { show, render, command, naming, page: () => page, draft: () => draft,
		title: () => ['title', 'create', 'name', 'story', 'confirm'].includes(page) || source === 'title' && ['credits', 'settings', 'guide'].includes(page) };
};
