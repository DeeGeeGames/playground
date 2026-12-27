import { html, render } from 'lit-html';
import { mountGame } from '../../../shared/lifecycle';
import { createSaveSlot } from '../../../shared/save-slot';
import { createAudio } from './audio';
import { createAway, awayWidth, awayHeight, type Expedition } from './away';
import { battle, boardable, brace, cycle, fire, power, tick, type Battle } from './combat';
import { complete, frame, level, location, milestone, newRun, opponent, person, saveKey, sector, sectorReport, siteKind, skill, stepPort, travel, validRun, world, type Crew, type Run } from './frontier';
import { sectorName, sectorSize, type Universe } from './universe';
import { bind, type Command, type Device } from './input';
import { manual } from './manual';
import { drawStars } from './paint';
import { contract, credits, page, status, tabs, type Page, type Tab } from './port';
import { WebGLRenderer } from 'three';
import { createSpace } from './space';
import { choices, cockpit, crewCard, icon, key, portrait, type Choice, type Content } from './ui';

type Screen = 'title' | 'size' | 'reset' | 'intro' | 'guide' | 'settings' | 'port' | 'squad' | 'away' | 'fight' | 'menu' | 'report' | 'toll';
type Party = Crew & { name: string; color: string; level: number };
const start = async function (root: HTMLElement) {
	const ui = document.getElementById('ui');
	const toast = document.getElementById('toast');
	const canvas = document.getElementById('space');
	const arena = document.getElementById('arena');
	const sky = document.getElementById('sky');
	if (!arena || !ui || !toast || !sky || !(canvas instanceof HTMLCanvasElement)) throw new Error('Missing bridge');
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('No canvas');
	const surface = document.createElement('canvas');
	const context = surface.getContext('webgl2', { alpha: true, antialias: true });
	if (!context) {
		ui.textContent = 'Dustline needs WebGL 2. Enable hardware acceleration or try another browser.';
		return function () {};
	}
	const renderer = new WebGLRenderer({ canvas: surface, context, alpha: true, antialias: true });
	const space = createSpace(renderer);
	const life = new AbortController();
	const { signal } = life;
	const audio = createAudio();
	let volume = 8;
	let saved: Run | undefined;
	const voyage = createSaveSlot(saveKey);
	const soundLevel = createSaveSlot(saveKey + ':volume');
	let saveWarning = '';
	let volumeWarning = '';
	let damaged = false;
	let snapshot: string | null = null;
	try { snapshot = voyage.read(); }
	catch { saveWarning = 'Session only · Save unavailable'; }
	if (snapshot !== null) {
		try {
			const raw: unknown = JSON.parse(snapshot);
			if (validRun(raw)) saved = raw;
		} catch { /* Ask before replacing an unreadable voyage. */ }
		damaged = !saved;
		if (damaged) saveWarning = 'Unreadable voyage kept';
	}
	try {
		const vol = Number(soundLevel.read() ?? 8);
		if (Number.isInteger(vol) && vol >= 0 && vol <= 10) volume = vol;
	} catch { volumeWarning = 'Volume changes last this session'; }
	audio.volume(volume / 10);
	let r = newRun();
	const sizes = [
		{ name: 'Home range', size: 1, description: 'One sector · Classic campaign' },
		{ name: 'Open frontier', size: 3, description: 'Three sectors · Win two allies' },
		{ name: 'Far reaches', size: 6, description: 'Six sectors · Win three allies' },
	] as const;
	let size: Universe['size'] = 3;
	let screen: Screen = 'title';
	let returnTo: Screen = 'title';
	let returnFocus = 0, pausedFocus = 0;
	let pausedFrom: Screen = 'port';
	let device: Device = navigator.maxTouchPoints ? 'touch' : 'keys';
	let index = 0, tab: Tab = 'Chart', target = 0, guide = 0;
	let items: Choice[] = [];
	let report: Page = { label: '', title: '', info: '', items: [] };
	let victory = false, quick = false, freeze = false;
	let duel: Battle | undefined;
	let away: ReturnType<typeof createAway> | undefined;
	const leaveAway = function () { away?.dispose(); away = undefined; };
	let kind: Expedition = 'planet';
	let team: Party[] = [];
	let picks: number[] = [];
	let afterAway = 0, time = 0, messageUntil = 0;
	let lastPaint = 0, dirty = true;
	const k = function (pad: string, keys: string) { return key(device, pad, keys); };
	const tell = function (msg: string) {
		toast.textContent = msg; toast.hidden = false; messageUntil = performance.now() + 2550;
	};
	const save = function () {
		if (quick) return;
		saved = structuredClone(r);
		saveWarning = voyage.write(JSON.stringify(r)) ? '' : voyage.changed
			? 'Save changed · Reload to sync' : 'Session only · Save unavailable';
	};
	const go = function (to: Screen, position = 0) {
		input.clear();
		index = position;
		items = [];
		dirty = true;
		toast.hidden = true;
		screen = to;
		root.dataset['screen'] = screen;
		const bg = screen === 'title' || screen === 'size' || screen === 'reset' || screen === 'intro' || (screen === 'report' && victory) ||
			((screen === 'guide' || screen === 'settings') && returnTo === 'title') ? 'sky' : location(r).sky;
		sky.style.backgroundImage = 'url(./' + bg + '.webp)';
		audio.scene(screen === 'fight' ? freeze ? 'pause' : 'battle' : screen === 'away' ? 'away' :
			screen === 'menu' || ((screen === 'guide' || screen === 'settings') && returnTo === 'menu') ? 'pause' :
			screen === 'report' ? victory ? 'win' : 'loss' : bg === 'sky' ? 'title' : 'chart');
	};
	const title = function () { duel = undefined; leaveAway(); quick = false; go('title'); };
	const port = function (name: Tab = 'Chart') {
		duel = undefined; leaveAway();
		tab = name;
		if (r.ambush) go('toll');
		else go('port');
	};
	const select = function (n: number) { target = n; index = 0; dirty = true; };
	const newGame = function () {
		const seed = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
		damaged = false;
		r = newRun({ seed, size }); quick = false; target = 0; save(); go('intro');
	};
	const fight = function () {
		freeze = false;
		space.reset();
		duel = battle(r, audio.cue, r.ambush ? Math.min(2, location(r).threat) : location(r).threat);
		go('fight');
	};
	const practice = function () { quick = true; r = newRun(); fight(); };
	const summary = function (won: boolean, heading: string, message: Content) {
		victory = won;
		report = {
			title: heading, label: quick ? 'Practice duel' : 'Day ' + r.day + '  /  ' + location(r).name,
			info: message,
			items: quick ? [{ title: 'Fight again', run: practice }, { title: 'Title screen', run: title }] :
				[{ title: 'Keep flying', run: () => port() }, { title: 'Crew report', run: () => port('Crew') }],
		};
		target = r.port; duel = undefined; leaveAway(); save(); go('report');
	};
	const train = function (crew: Crew[], xp: number) {
		const names: string[] = [];
		for (const c of crew) {
			if (c.hp <= 0) continue;
			const previous = level(c);
			c.xp += xp;
			if (level(c) > previous) names.push(person(c.id).name);
		}
		if (names.length) audio.cue('level');
		return names.length ? names.join(' & ') + ' leveled up' : '+' + xp + ' XP per survivor';
	};
	const charter = function (previous: boolean) {
		if (previous || !sectorReport(r).allied) return '';
		return html`<p class="mint">${sectorName(sector(r.port))} allied · Half-price repairs and +$100 on inbound bulk freight.</p>`;
	};
	const finishFight = function (won: boolean, capture = false, teamXp = '') {
		if (!duel) return;
		if (!won) {
			const cost = Math.min(165, Math.floor(r.money / 4));
			r.money -= cost; r.hp = Math.ceil(frame(r).hp * .6);
			if (r.ambush) r.job = null;
			r.ambush = false;
			return summary(false, 'Under tow', quick ? 'Rotate a fresh shield into the line of fire. Brace just before a hit.' :
				'Salvagers patched the hull to 60% for ' + credits(cost) + '. Injured hands can heal on freight runs.');
		}
		r.hp = Math.max(1, Math.ceil(duel.player.hp));
		const toll = r.ambush;
		const defeated = opponent(r);
		r.ambush = false;
		const payout = complete(r, toll ? 'freight' : 'bounty');
		const allied = sectorReport(r).allied;
		const repeat = !toll && r.universe && r.hunted.includes(r.port);
		const fee = (repeat ? 45 + duel.threat * 45 : 90 + duel.threat * 85) + 35 * skill(r, 5);
		r.money += fee + (capture ? 210 : 0);
		r.wins++;
		if (!toll && !r.hunted.includes(r.port)) r.hunted.push(r.port);
		const final = !toll && r.port === 7 && !r.liberated;
		if (final) r.liberated = true;
		const xp = train(r.crew, repeat ? 20 : 50);
		summary(true, final ? 'The line is free' : capture ? 'Prize taken' : 'Clear skies', html`
			${final ? 'The toll relay goes dark. One by one the freighters light their drives. For the first time, every dollar stays on board. The frontier is yours.' :
				defeated + (capture ? ' surrendered the bridge.' : ' broke apart over ' + location(r).name + '.')}
			<p class="gold">${r.hp} hull · ${duel.time.toFixed(1)}s · ${duel.evaded} salvo${duel.evaded === 1 ? '' : 's'} evaded</p>
			${quick ? 'Practice leaves your voyage untouched.' : html`${credits(fee)} salvage${payout ? ' + ' + credits(payout) + ' contract' : ''} · ${xp}
				${capture ? html`<p>+$210 capture · Boarding party ${teamXp}</p>` : ''}
				${charter(allied)}`}`);
	};
	const deploy = function () {
		const bonus = Math.ceil(skill(r, 3) / 2);
		team = r.crew.filter(c => c.hp && picks.includes(c.id)).map(c => ({
			...c, name: person(c.id).name, color: person(c.id).color, level: level(c) + bonus,
		}));
		if (!team.length) return tell('Select at least one healthy hand');
		const terrain = r.universe && r.port > 0 ? r.universe.seed ^ Math.imul(r.port, 0x9e3779b1) : undefined;
		away = createAway(kind, team, duel?.threat ?? location(r).threat, r.day + r.port + r.wins + (r.universe?.seed ?? 0), terrain);
		afterAway = 0;
		go('away');
	};
	const squad = function (a: Expedition) {
		kind = a;
		picks = r.crew.filter(c => c.hp).sort((a,b) => b.hp - a.hp).slice(0,3).map(c => c.id);
		if (a === 'defense' && !picks.length) return finishFight(false);
		if (!picks.length) return tell('No crew fit for duty. Treat crew or jump.');
		go('squad');
	};
	const syncTeam = function () {
		for (const h of team) {
			const c = r.crew.find(v => v.id === h.id);
			if (c) c.hp = h.hp;
		}
	};
	const finishAway = function (won: boolean) {
		syncTeam();
		leaveAway();
		const crew = r.crew.filter(c => picks.includes(c.id));
		const repeat = !duel && r.universe && r.surveyed.includes(r.port);
		const xp = won ? train(crew, repeat ? 20 : 75) : '';
		if (duel) {
			if (kind === 'boarding' || !won) return finishFight(won, won, xp);
			duel.status = 'live';
			go('fight');
			if (duel.charging) audio.cue('charge', duel.charging);
			tell('Boarders repelled · ' + xp);
			return;
		}
		if (!won) return summary(false, 'Pulled out', 'No salvage this time. Treat the wounded or jump to let them rest.');
		const allied = sectorReport(r).allied;
		const fee = repeat ? 45 + 25 * location(r).threat : 100 + 55 * location(r).threat;
		const payout = complete(r, siteKind(r));
		r.money += fee;
		if (!r.surveyed.includes(r.port)) r.surveyed.push(r.port);
		summary(true, kind === 'planet' ? 'Cases recovered' : 'Black box safe',
			html`${credits(fee)} salvage${payout ? ' + ' + credits(payout) + ' contract' : ''} · ${xp}${charter(allied)}`);
	};
	const retreat = function () {
		if (away) syncTeam();
		if (quick) return title();
		if (r.ambush) r.job = null;
		r.ambush = false;
		if (duel) r.hp = Math.max(1, Math.ceil(duel.player.hp));
		target = r.port;
		save(); port(); tell('Withdrew to port');
	};
	const changeTab = function (dir: number) { port(tabs[(tabs.indexOf(tab) + dir + tabs.length) % tabs.length] ?? 'Chart'); };
	const dockPage = function () {
		return page(tab, {
			run: r, index, device, target, select, tell, tab: port, battle: fight, survey: () => squad(siteKind(r)),
			buy(price, msg, change) {
				if (r.money < price) { audio.cue('deny'); return tell('Need ' + credits(price - r.money) + ' more'); }
				r.money -= price; change(); save(); dirty = true;
				if (price) audio.cue('pay');
				tell(msg);
			},
			sign(job) {
				r.job = job;
				target = job?.target ?? r.port;
				save(); port();
				tell(job ? contract(r,job) + ' signed' : 'Contract dropped');
			},
			jump() {
				const payout = travel(r, target);
				save(); port(); audio.cue('jump');
				if (payout) { audio.cue('pay'); tell('Delivered · +' + credits(payout)); }
				else if (!r.ambush) tell('Arrived at ' + location(r).name);
			},
		});
	};
	const open = function (name: 'settings' | 'guide') {
		returnTo = screen; returnFocus = index; guide = 0; go(name);
	};
	const resume = function () { go(pausedFrom, pausedFocus); };
	const menu = function () { pausedFrom = screen; pausedFocus = index; go('menu'); };
	const back = function () {
		switch (screen) {
			case 'title': case 'toll': return;
			case 'size': return title();
			case 'reset': return go('size', sizes.findIndex(v => v.size === size));
			case 'menu': return resume();
			case 'report': return quick ? title() : port();
			case 'intro': return port();
			case 'settings': case 'guide': return go(returnTo, returnFocus);
			case 'squad':
				if (kind === 'defense') return tell('Choose a defense team');
				return duel ? go('fight') : port();
			case 'port':
				if (tab !== 'Chart') return port();
				if (target !== r.port) return select(r.port);
				return menu();
			case 'fight': case 'away': return menu();
		}
	};
	const full = function () {
		const op = document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.();
		if (!op) return tell('Fullscreen unavailable in this browser');
		void op.catch(() => tell('Tap Fullscreen or press Enter to enable')).finally(() => { dirty = true; });
	};
	const sound = function (delta: number) {
		volume = (volume + delta + 11) % 11;
		audio.volume(volume / 10);
		volumeWarning = soundLevel.write(String(volume)) ? '' : 'Volume changes last this session';
		dirty = true;
	};
	const explain: Choice = { title: 'Field manual', icon: 'book', run: () => open('guide') };
	const settings: Choice = { title: 'Settings', icon: 'settings', run: () => open('settings') };
	const close: Choice = { title: 'Back', icon: 'back', run: back };
	const panels = function (): Page {
		switch (screen) {
			case 'title': return {
				label: '', title: 'Dustline', info: '',
				items: [
					...(saved ? [{ title: 'Continue', icon: 'play', run() {
						if (saved) { r = structuredClone(saved); target = r.port; port(); }
					} } as const] : []),
					{ title: 'New voyage', icon: 'wheel', run: () => go('size',1) },
					{ title: 'Quick duel', icon: 'guns', run: practice }, explain, settings,
				],
			};
			case 'size': return {
				label: 'New voyage', title: 'Choose your frontier',
				info: html`Mercy is home. Each voyage brings new ports and outlaws beyond it. Complete a hunt and a site in the same sector to win an ally.`,
				items: [...sizes.map(v => ({
					title: html`<span class="grow">${v.name}<small>${v.description}</small></span><b>${v.size * sectorSize} ports</b>`,
					run() {
						size = v.size;
						if (saved || damaged) go('reset', 1);
						else newGame();
					},
				})), close],
			};
			case 'reset': return { label: 'New voyage', title: damaged ? 'Replace unreadable voyage?' : 'Leave the old ship?',
				info: damaged ? 'The old voyage could not be loaded. Start over to replace it, or go back to keep it untouched.' :
					'Starting a new ' + size * sectorSize + '-port frontier replaces your saved voyage.', items: [
				{ title: 'Start over', run: newGame }, close,
			] };
			case 'intro': return { label: 'Mercy   /   Day 1', title: 'The last well', art: portrait(0),
				info: html`“The company taxes every drop we drink. Tin Jack’s here to collect. Take him down and the co-op pays cash.” <p class="gold">Kit Rojas · Gunner</p>
				Switch ${k('RB','E')} to Bluejay for shields. Fire ${k('RT','F')} Long Tom side-on. Each shot pushes you back.
				<p>Thrust out of red to earn +50% counterfire. Brace ${k('LT','R')} against torpedoes. Pause ${k('☰','Space')} to issue orders.</p>`,
				items: [
					{ title: 'Take the bounty', hint: '$240', run() { r.job = { kind: 'bounty', pay: 240, target: 0, tons: 0 }; save(); fight(); } },
					{ title: 'Fly free', run: () => port() }, explain,
				],
			};
			case 'guide': {
				const pages = manual(device);
				const [name, body] = pages[guide] ?? pages[0];
				return { label: 'Field manual   /   ' + (guide + 1) + ' of ' + pages.length, title: name, info: body, items: [
					{ title: guide === pages.length - 1 ? 'First page' : 'Next page', run: () => { guide = (guide + 1) % pages.length; dirty = true; } }, close,
				] };
			}
			case 'settings': return { label: 'Ship systems', title: 'Settings', info: 'Use left and right to adjust the mix.',
				items: [
					{ title: 'Volume', hint: volume * 10 + '%', run: () => sound(1) },
					{ title: document.fullscreenElement ? 'Windowed' : 'Fullscreen', icon: 'full', run: full }, close,
				],
			};
			case 'port': return dockPage();
			case 'menu': return { label: quick ? 'Practice duel' : 'Command deck', title: 'Paused',
				info: quick ? 'Practice leaves your voyage untouched.' :
					pausedFrom === 'port' ? saveWarning || 'Progress saves automatically at port.' : 'Retreat keeps your wounds and forfeits intercepted cargo.',
				items: [{ title: 'Resume', icon: 'play', run: resume }, explain, settings,
					pausedFrom === 'port' ? { title: 'Title screen', run: title } : { title: quick ? 'End duel' : 'Retreat', run: retreat }],
			};
			case 'toll': return { label: 'Toll patrol', title: 'Hands on the freight', info: 'Company cutters have latched on. Win free of them or hand over the shipment and lose this contract.',
				items: [{ title: 'Run out the guns', run: fight }, { title: 'Surrender freight', run: retreat }] };
			case 'squad': return {
				label: kind === 'defense' ? 'Boarders inside' : 'Away team  /  ' + kind,
				title: 'Pick your hands',
				info: html`Deploy up to three. Select a hand to toggle duty. Wounds follow you home.
					<p>${kind === 'boarding' ? 'Capture pays +$210 and 75 extra XP. Lose the fight and lose your ship.' : kind === 'defense' ? 'Losing the deck fight costs the ship.' : 'Recover gold targets. Guard to return fire.'}</p>`,
				items: [{ title: 'Deploy', hint: picks.length + ' / 3', run: deploy }, ...r.crew.map(c => ({
					title: html`<b>${picks.includes(c.id) ? '◆' : '◇'}</b>${crewCard(c)}`,
					run() {
						if (!c.hp) return tell('Down · Needs treatment');
						if (picks.includes(c.id)) picks = picks.filter(i => i !== c.id);
						else if (picks.length === 3) tell('Stand a hand down first');
						else picks.push(c.id);
						dirty = true;
					},
				})), ...(kind === 'defense' ? [{ title: 'Surrender ship', run: () => finishFight(false) }] : [close])],
			};
			default: return report;
		}
	};
	const awayCues = function () {
		for (const cue of away?.sounds() ?? []) audio.cue(cue);
		dirty = true;
	};
	const choose = function (i: number) {
		const action = items[i];
		if (!action || screen === 'fight' || screen === 'away') return;
		index = i;
		items = [];
		audio.cue('select'); action.run(); dirty = true;
	};
	const hover = function (i: number) {
		if (index === i) return;
		index = i; dirty = true; audio.cue('move');
	};
	const send = function (cmd: Command) {
		if (ui.inert) return;
		dirty = true;
		if (screen === 'fight' && duel) {
			if (duel.status !== 'live') return;
			switch (cmd) {
				case 'back': return menu();
				case 'pause':
					input.clear(); freeze = !freeze; audio.scene(freeze ? 'pause' : 'battle'); return;
				case 'left': return power(duel, 0);
				case 'up': return power(duel, 1);
				case 'right': return power(duel, 2);
				case 'down': case 'balance': return power(duel, 3);
				case 'next': case 'prev': return cycle(duel, cmd === 'next' ? 1 : -1);
				case 'brace': return brace(duel);
				case 'ok': case 'fire': return fire(duel);
				case 'board':
					if (!boardable(duel)) return tell('Board below 40% hull within 440 m');
					return squad('boarding');
			}
			return;
		}
		if (screen === 'away' && away) {
			if (away.result()) return;
			if (cmd === 'back' || cmd === 'pause') return menu();
			if (cmd === 'ok' || cmd === 'fire') away.confirm();
			if (cmd === 'guard') away.actions()[1]?.run();
			if (cmd === 'next' || cmd === 'prev') away.actions()[0]?.run();
			if (cmd === 'left' || cmd === 'right') away.move(cmd === 'left' ? -1 : 1, 0);
			if (cmd === 'up' || cmd === 'down') away.move(0, cmd === 'up' ? -1 : 1);
			return awayCues();
		}
		if (cmd === 'back') { audio.cue('back'); return back(); }
		if (cmd === 'pause' && screen === 'menu') return resume();
		if (cmd === 'pause' && screen === 'port') return menu();
		if (cmd === 'ok') return choose(index);
		if (screen === 'port' && tab === 'Chart' && (cmd === 'brace' || cmd === 'fire') && (r.universe?.size ?? 1) > 1) {
			audio.cue('move');
			return select(stepPort(r, target, cmd === 'brace' ? -sectorSize : sectorSize));
		}
		const dir = cmd === 'prev' || cmd === 'left' || cmd === 'up' ? -1 : 1;
		if (screen === 'guide' && (cmd === 'next' || cmd === 'prev' || cmd === 'left' || cmd === 'right')) {
			const count = manual(device).length;
			guide = (guide + dir + count) % count;
			return;
		}
		if (cmd === 'next' || cmd === 'prev') {
			if (screen === 'port') return changeTab(dir);
			return;
		}
		if (cmd === 'left' || cmd === 'right') {
			if (screen === 'port' && tab === 'Chart') return select(stepPort(r, target, dir));
			if (screen === 'settings' && index === 0) return sound(dir);
		} else if (cmd !== 'up' && cmd !== 'down') return;
		if (items.length) hover((index + dir + items.length) % items.length);
	};
	const input = bind(signal, send, function (mode) {
		if (device !== mode) { device = mode; dirty = true; }
	}, audio.unlock, function () {
		if (screen === 'fight' && duel?.status === 'live' && !freeze) send('pause');
		if (!ui.inert && screen === 'away' && !away?.result()) menu();
	}, () => screen === 'fight', () => !ui.inert && (screen === 'fight' || (screen === 'port' && tab === 'Shipyard')),
	(dx, dy, reset) => space.orbit(dx,dy,screen === 'port',reset));
	surface.addEventListener('webglcontextlost', function () {
		input.clear();
		if (screen === 'fight' && duel?.status === 'live' && !freeze) send('pause');
		paint();
		ui.inert = true;
		// Detach resources from the lost context. Three re-uploads the model
		// and texture data on the first frame after restoration.
		space.release();
		away?.dispose();
		tell('Graphics interrupted · Waiting for recovery');
	}, { signal });
	surface.addEventListener('webglcontextrestored', function () {
		input.clear();
		ui.inert = false;
		tell('Graphics restored');
	}, { signal });

	const userInterface = function () {
		if (screen === 'fight' && duel) return cockpit(duel, device, freeze, send);
		if (screen === 'away' && away) {
			const info = away.info();
			const tap = function (e: MouseEvent) {
				if (!(e.currentTarget instanceof HTMLCanvasElement)) return;
				const bounds = e.currentTarget.getBoundingClientRect();
				away?.tap((e.clientX - bounds.left) * awayWidth / bounds.width, (e.clientY - bounds.top) * awayHeight / bounds.height);
				awayCues();
			};
			return html`<div class="expedition">
				<div class="landing"><canvas id="deck" width=${awayWidth} height=${awayHeight} @click=${tap}></canvas></div>
				<div class="orders"><small>Round ${info.turn} / ${kind}</small><h2>${info.title}</h2>
				<strong class="gold">${info.objective}</strong>
				<div class="team">${team.map((c,i) => html`<div class=${info.active === i ? 'acting' : ''}>
					${portrait(c.id)}<span>${c.id === 2 ? 'Nell' : c.name.split(' ')[0]} <b>${c.hp} HP</b></span></div>`)}</div>
				<p>${k('A','Enter')} ${info.hint}</p>
				<div class="row"><button @click=${() => send('next')}>${k('RB','E')}Next hand</button>
				<button @click=${() => send('guard')}>${k('X','G')}Guard</button>
				<button @click=${() => send('pause')}>${k('☰','Esc')}Menu</button></div></div>
			</div>`;
		}
		const panel = panels();
		items = panel.items;
		index = Math.min(items.length - 1, index);
		const list = choices(items, index, choose, hover);
		if (screen === 'title') return html`<div class="title">
			<h1><img src="./brand.svg" alt="Dustline"></h1>
			<div class="tag">Keep flying</div><div class="list">${list}</div>
			${saved ? html`<small>Day ${saved.day} · ${frame(saved).name} · ${location(saved).name} · ${world(saved).length} ports</small>` : ''}
		</div><div class="legend">${device === 'touch' ? 'Touch to select' :
			html`${k('✚','↑ ↓')} Navigate  ${k('A','Enter')} Select`}</div>`;
		if (screen === 'port') return html`<div class="bridge">
			<header><div>${icon('wheel')}<b>${location(r).name}</b> · Day ${r.day}</div>
				<div class="stats">${status(r)}</div>
				<button @click=${menu}>${k('☰','Esc')}Menu</button></header>
			<nav>${k('LB','Q')}${tabs.map(name => html`<button @click=${() => port(name)} class=${tab === name ? 'selected' : ''}>${name}</button>`)}${k('RB','E')}</nav>
			<div class="workspace ${tab.toLowerCase()}">
				<div class="visual">${panel.art}</div>
				<div class="detail"><small>${panel.label}</small><h2>${panel.title}</h2>${panel.info}</div>
				<div class="list">${list}</div>
			</div>
			<footer><span>${milestone(r)}</span><b>${r.job ? contract(r,r.job) : 'No contract'}</b></footer>
		</div>`;
		return html`<div class="overlay"><div class="paper">
			<div class="kicker">${icon('wheel')}${panel.label}</div>
			<h2>${panel.title}</h2><div class="copy">${panel.art}${panel.info}</div>
			<div class="list">${list}</div></div></div>`;
	};
	let focused = -1;
	let previousScreen: Screen | undefined;
	window.addEventListener('resize', function () {
		focused = -1;
		dirty = true;
	}, { signal });
	const paint = function () {
		const updated = previousScreen !== screen;
		root.dataset['mode'] = device;
		render(html`${userInterface()}
			${saveWarning || volumeWarning ? html`<small class="warning">${saveWarning || volumeWarning}</small>` :
				audio.locked() ? html`<small class="warning">Press a key or tap for sound</small>` : ''}`, ui);
		if (updated || (index !== focused && device !== 'touch')) {
			const el = ui.querySelector('.active');
			if (updated) ui.querySelector('.overlay')?.scrollTo(0,0);
			if (device !== 'touch') el?.scrollIntoView({block:'nearest'});
			focused = index;
			previousScreen = screen;
		}
		dirty = false;
	};
	let raf = 0, then = 0;
	const frameStep = function (now: number) {
		const dt = Math.min(.08, (now - then) / 1000);
		then = now;
		if (ui.inert || context.isContextLost()) {
			raf = requestAnimationFrame(frameStep);
			return;
		}
		time += dt;
		if (!toast.hidden && now >= messageUntil) toast.hidden = true;
		input.poll(now,dt);
		if (screen === 'fight' && duel && !freeze) {
			const steps = Math.ceil(dt * 60);
			for (let i = 0; i < steps; i++) tick(duel, dt / steps, input.yaw(), input.thrust());
			if (duel.status !== 'live') audio.cancelCharge();
			if (duel.status === 'defense') squad('defense');
			else if (duel.ending > 1.65) finishFight(duel.status === 'won');
		}
		if (screen === 'away' && away?.result()) {
			afterAway += dt;
			if (afterAway > 1.05) finishAway(away.result() === 'won');
		}
		if (dirty || now - lastPaint > (screen === 'fight' ? 66 : 800)) { paint(); lastPaint = now; }
		const width = root.clientWidth, height = root.clientHeight;
		const ratio = Math.min(2, window.devicePixelRatio);
		if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
			canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
		}
		ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
		ctx.clearRect(0, 0, width, height);
		const active = screen === 'fight' ? duel : undefined;
		if (width && height) drawStars(ctx, width, height, active?.time ?? time, active);
		if (active) {
			const top = Math.max(ui.querySelector('.topHud')?.getBoundingClientRect().bottom ?? 0,
				ui.querySelector('.threat')?.getBoundingClientRect().bottom ?? 0);
			const bottom = ui.querySelector('.callout')?.getBoundingClientRect().top ?? height;
			space.fight(arena,ctx,active,top,bottom);
		} else if (screen === 'away' && away) {
			const deck = ui.querySelector<HTMLCanvasElement>('#deck');
			const c = deck?.getContext('2d');
			if (deck?.parentElement && c) {
				space.mount(deck.parentElement);
				away.draw(renderer,time);
				c.clearRect(0,0,awayWidth,awayHeight);
				away.overlay(c);
			}
		} else if (screen === 'port' && tab === 'Shipyard') {
			const art = ui.querySelector<HTMLElement>('.shipArt');
			if (art) space.yard(art, Number(art.dataset['hull']), time);
		} else if (screen === 'port' && tab === 'Chart') {
			const chart = ui.querySelector<HTMLElement>('.globes');
			const marker = ui.querySelector('.planet i');
			if (chart && marker) space.chart(chart, marker.getBoundingClientRect().width, time, world(r), sector(target) * sectorSize);
		} else space.hide();
		raf = requestAnimationFrame(frameStep);
	};
	ui.replaceChildren();
	for (const name of ['mesa', 'ring', 'ice']) new Image().src = './' + name + '.webp';
	go('title');
	paint();
	raf = requestAnimationFrame(frameStep);
	return function () {
		cancelAnimationFrame(raf); life.abort(); leaveAway(); space.release();
		surface.remove(); renderer.dispose(); audio.dispose(); render(null, ui);
	};
};
void mountGame('game', start);
