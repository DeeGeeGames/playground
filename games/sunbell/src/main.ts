import { mountGame } from '../../../shared/lifecycle';
import { Soundtrack } from './audio';
import { drawPeg } from './board-art';
import { createFlight, stars, type Flight } from './flight';
import { Controls, type Command } from './input';
import { daySeed, letters, openJournal, journalKey, nextStop, regions, restoreStop, saveStop, totalStars, upgrades, type Run } from './journal';
import { Menu, backButton, btn, notify, scene, startWind, clearScene, turns } from './menu';
import { player, rallyBoard, round, type Rally } from './rally';
import { rallyMenus } from './rally-menu';
import { Pilot } from './pilot';
import { icon, logo, plate, pretty, rating, two } from './print';
import { campaign, daily, endless, type Kind } from './routes';

const mount = async function(stage: HTMLElement) {
	const audio = new Soundtrack();
	const menu = new Menu(audio);
	const journal = openJournal();
	const { book } = journal;
	const save = function() {
		if (journal.write()) return;
		if (journal.stale()) queueMicrotask(checkSession);
		else notify('Storage unavailable. Progress lasts until you close the game.');
	};
	const checkSession = function() {
		if (!journal.stale()) return;
		audio.pause(true);
		pilot = undefined;
		menu.open('panel', plate('Newer save found', 'Sunbell Express',
			'<p>Your progress changed in another tab. Reload to continue from the latest save.</p>' +
			btn('Reload', 'retry', 'gold')), [() => location.reload()]);
	};
	const changed = function(e: StorageEvent) {
		if (e.key === journalKey || e.key === null) checkSession();
	};
	const volume = function() { audio.volume(book.music / 10, book.effects / 10); };
	const fullscreen = function() {
		if (!document.fullscreenEnabled) return notify('Fullscreen unavailable in this browser.');
		const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
		void request.catch(() => notify('Use the browser’s fullscreen control.'));
	};
	const command = function(action: Command) {
		if (action === 'full') return fullscreen();
		if (menu.active) return menu.command(action);
		if (action === 'accept') pilot?.act();
		if (action === 'back' || action === 'pause') pause();
	};
	let audioHint: number | undefined;
	const unlock = function() {
		audio.unlock();
		if (audioHint === undefined && controls.device === 'pad' && audio.blocked && (book.music || book.effects)) {
			audioHint = window.setTimeout(function() {
				if (audio.blocked) notify('Tap or press a key to let this browser play sound.');
			}, 500);
		}
	};
	const controls = new Controls({
		command, playing: () => !menu.active, change: device => menu.change(device), unlock,
		suspend: () => { if (!menu.active) pause(); },
	});
	menu.change(controls.device);
	let pilot: Pilot | undefined;
	let flight: Flight;
	type Journey =
		| { mode: 'story', index: number }
		| { mode: 'daily', day: number }
		| { mode: 'endless', run: Run }
		| { mode: 'rally', match: Rally };
	let journey: Journey;
	let record = false;
	let newLetter = false;
	let postmasterUnlocked = false;
	let resultsScore = 0;
	type Action = () => void;
	const cycle = function(n: number, max: number) { return (n + max) % max; };
	const regionName = function(region: number) { return regions[region] ?? ''; };
	const stopCount = function(n: number) { return n + (n === 1 ? ' stop' : ' stops'); };
	const stopName = function(i: number) { return (Math.floor(i / 8) + 1) + '–' + (i % 8 + 1); };

	const home = function(selected = 0) {
		pilot = undefined;
		audio.pause(false);
		audio.play('title');
		scene(0);
		const exit = function() {
			menu.open('panel', plate('Leave the skies?', 'Sunbell Express',
				`<p>Return to the game launcher?</p>${btn('Stay', 'play', 'gold')}<button id="leave" class="btn">${icon('back')}Playground</button>`),
			[() => home(5), () => location.assign('../../')], { back: () => home(5) });
		};
		menu.open('title', `<section class="title">${logo}
			<nav>${btn('Story route', 'route', 'gold')}${btn('Arcade', 'arcade')}${btn('Postcards', 'mail')}
				<div class="tools">${btn('How to play', 'help')}${btn('Settings', 'settings')}
					<button id="exit" class="btn" title="Exit">${icon('quit')}</button></div>
			</nav></section>`,
		[() => route(nextStop(book)), () => arcade(), () => album(), () => guide(() => home(3)),
			() => settings(() => home(4)), exit],
		{ selected, back: exit });
	};

	const route = function(index: number) {
		pilot = undefined;
		const region = Math.floor(index / 8);
		const board = campaign(index);
		const best = book.levels[index];
		const open = nextStop(book);
		const locked = index > open;
		scene(region + 1);
		audio.pause(false);
		audio.play(region);
		const page = function(step: number) { route(cycle(region + step, 6) * 8); };
		const choose = function(i: number) {
			if (index !== i) route(i);
			else if (locked) notify('Complete stop ' + stopName(open) + ' first.');
			else if (!book.intro && index === 0) intro();
			else begin({ mode: 'story', index });
		};
		const heights = [58, 32, 49, 66, 44, 25, 44, 56];
		const stops = heights.map((y, i) => {
			const n = region * 8 + i;
			const rank = book.levels[n]?.stars ?? 0;
			return `<button data-aux class="station ${n === index ? 'current' : ''} ${rank ? 'cleared' : n > open ? 'locked' : ''}"
				style="--y:${y}%;--x:${(i + .5) * 12.5}%"><b>${n > open ? icon('lock') : i + 1}</b>${rating(rank)}</button>`;
		}).join('');
		menu.open('map', `
			<div class="star-bank">${icon('star')} ${totalStars(book)} / 144</div>
			<header><small>Region ${two(region + 1)}</small><h2>${regions[region]}</h2>${turns(region, 6)}</header>
			<section class="path">
				<svg viewBox="0 0 800 100" preserveAspectRatio="none"><polyline points="${heights.map((y,i) => [i * 100 + 50, y].join(',')).join(' ')}"/></svg>
				${stops}
			</section>
			<section class="ticket"><span><small>${locked ? 'Locked' : best?.score ? 'Best · ' + pretty(best.score) : 'Stop ' + stopName(index)}</small>
				<h3>${board.name}</h3></span>${btn(locked ? 'Locked' : 'Play', locked ? 'lock' : 'play', locked ? 'dim' : 'gold')}</section>
			${backButton}`, [() => choose(index), () => home()], {
			back: () => home(), page, prompt: 'Stop', horizontal: step => { audio.cue('move'); route(cycle(index + step, 48)); },
		});
		stage.querySelectorAll<HTMLButtonElement>('.station').forEach((button, n) => {
			button.onclick = () => { audio.cue('move'); choose(region * 8 + n); };
		});
	};

	const intro = function() {
		menu.open('panel', plate('First day on the job', 'A note for Pip',
			`<p>The sunbells have fallen silent. Without them, morning can’t find its way home. Take my mailbag, Pip. Ring every gold bell on the way to Dawn Spire.</p>
			<p class="signature">With love, Gran</p><hr><p><b>Aim and launch.</b> Press again near a bell to burst. You get one Ring per shot.</p>
			<p>The basket moves on its own. Time a catch to get your shot back.</p>${btn('Take flight', 'play', 'gold')}${backButton}`, 'letter'),
		[() => { book.intro = true; save(); begin({ mode: 'story', index: 0 }); }, () => route(0)], { back: () => route(0) });
	};

	const postmaster = function(region: number) {
		audio.cue('finale');
		const back = function() { album(region); };
		menu.open('panel', plate('Postmaster Pip', '144 stars · A letter from Sunny',
			`<div class="photo" style="background-image:url(./art/7.webp)"></div>
			<p>Pip, I found one last star under my saucer this morning. I’ve sewn it into your cap with the other 143. Try it on. It’s a bit brighter than it used to be.</p>
			<p>I think it fits you better than it ever fit me.</p><p class="signature">With love, Sunny</p>
			${btn('Postcards', 'mail', 'gold')}`, 'letter'), [back], { back });
	};

	const album = function(region = Math.max(0, Math.floor(book.levels.filter(c => c.stars).length / 8) - 1)) {
		const unlocked = book.levels[region * 8 + 7]?.stars;
		const count = book.levels.filter(c => c.stars).length;
		const total = totalStars(book);
		const stamps = book.levels.slice(region * 8, region * 8 + 8).reduce((sum, level) => sum + level.stars, 0);
		scene(region + 1);
		audio.play(unlocked ? region : 'title');
		menu.open('panel', plate(regionName(region), `Postcards · ${Math.floor(count / 8)} / 6`,
			`<div class="photo ${unlocked ? '' : 'muted'}" style="background-image:url(./art/${region + 1}.webp)">${unlocked ? '' : icon('lock')}
				<span class="postmark ${stamps === 24 ? 'sealed' : ''}">${icon('star')}${stamps}/24</span>
			</div>
			${turns(region, 6)}
			<p class="stats">${count} / 48 stops &nbsp; · &nbsp; ${total} / 144 stars<br>${book.bestCombo} best combo &nbsp; · &nbsp; ${pretty(book.catches)} catches</p>
			${btn(unlocked ? 'Read postcard' : 'Visit region', unlocked ? 'mail' : 'route', 'gold')}
				${total === 144 ? btn('Sunny’s letter', 'star') : '<small>Earn 144 stars for Sunny’s letter</small>'}${backButton}`, 'album'),
		[() => unlocked ? postcard(region, () => album(region), true) : route(Math.min(region * 8, nextStop(book))),
			...(total === 144 ? [() => postmaster(region)] : []), () => home(2)],
		{ back: () => home(2), page: step => album(cycle(region + step, 6)), horizontal: step => album(cycle(region + step, 6)) });
	};

	const postcard = function(region: number, done: Action, replay = false) {
		const letter = letters[region];
		if (!letter) return;
		if (!replay) audio.cue('unlock');
		scene(region + 1);
		menu.open('panel', plate(letter[0], 'Postmarked · ' + regionName(region),
			`<div class="photo" style="background-image:url(./art/${region + 1}.webp)"></div>
			<p>${letter[1]}</p><p class="signature">— ${letter[2]}</p>
			${btn(region === 5 ? 'Breakfast' : replay ? 'Postcards' : 'Next region', 'next', 'gold')}
				${replay && region === 5 ? backButton : ''}`, 'letter'),
		replay && region === 5 ? [ending, done] : [done], { back: done });
	};

	const ending = function() {
		audio.cue('finale');
		scene(7);
		audio.play('title');
		menu.open('ending', plate('Morning off', 'The end',
			`<p>At seven sharp the bells rang all the way from Buttercup Vale to the Spire. For the first time in thirty years, Sunny slept through sunrise.</p>
			<p>Pip handed her the little apple and signed the delivery slip.</p><p class="signature">Received by family.</p>
			<hr><p>48 stops · ${totalStars(book)} of 144 stars</p>${btn('Credits', 'star', 'gold')}${btn('Home', 'mail')}`, 'letter'),
		[() => credits(() => home()), () => home()], { back: () => home() });
	};

	const rally = rallyMenus({
		menu, exit: () => arcade(2), play: match => begin({ mode: 'rally', match }),
		celebrate: () => audio.cue('finale'),
	});
	const arcade = function(selected = 0) {
		pilot = undefined;
		scene(5);
		audio.pause(false);
		audio.play('endless');
		const day = daySeed();
		const best = book.day === day ? book.daily.score : 0;
		const date = String(day).replace(/(....)(..)(..)/, '$1–$2–$3');
		menu.open('panel', plate('Arcade', 'Special deliveries',
			`<p>New board at midnight UTC.<br>${date} · Best ${pretty(best)}</p>
			${btn('Daily dispatch', 'calendar', 'gold')}<hr>
			<p>Pick upgrades. One loss ends your run.<br>Best ${pretty(book.bestRun)} · ${stopCount(book.longest)}</p>
			${btn(book.run ? 'Resume · Stop ' + (book.run.depth + 1) : 'Endless route', 'infinity')}
			<hr>${btn('Postal rally · 2–4P', 'arcade')}
				${book.run ? btn('Abandon run', 'retry', 'plain') : ''}${backButton}`, 'arcade'),
		[() => begin({ mode: 'daily', day }), endlessStart, rally.setup, ...(book.run ? [abandon] : []), () => home(1)],
		{ back: () => home(1), selected });
	};

	const abandon = function() {
		const cancel = function() { arcade(1); };
		menu.open('panel', plate('End this run?', 'Endless route',
			'<p>You’ll lose your current upgrades. Your records will stay.</p>' + btn('Keep playing', 'play', 'gold') + btn('End run', 'quit')),
		[cancel, () => { delete book.run; save(); arcade(1); }], { back: cancel });
	};
	const endlessStart = function() {
		book.run ??= { depth: 0, seed: Math.floor(Math.random() * 0x100000000), bank: 0, perks: {}, choosing: false };
		const run = book.run;
		save();
		if (!run.choosing) return begin({ mode: 'endless', run });
		const choices = upgrades.filter(u => (run.perks[u.key] ?? 0) < u.cap);
		const start = (run.seed + run.depth) % Math.max(1, choices.length);
		const offers = choices.slice(start).concat(choices.slice(0, start)).slice(0, 3);
		const proceed = function() {
			run.choosing = false;
			save();
			begin({ mode: 'endless', run });
		};
		menu.open('panel', plate(offers.length ? 'Pick an upgrade' : 'Fully outfitted', 'Endless · ' + pretty(run.bank),
			(offers.length ? offers.map(u => btn(`<span>${u.name} · ${(run.perks[u.key] ?? 0) + 1}<small>${u.detail}</small></span>`, u.icon, 'upgrade')).join('')
				: btn('Next stop', 'next', 'gold')) + backButton),
		[...(offers.length ? offers.map(u => () => { run.perks[u.key] = (run.perks[u.key] ?? 0) + 1; audio.cue('unlock'); proceed(); }) : [proceed]),
			() => arcade(1)], { back: () => arcade(1) });
	};

	const guide = function(back: Action, page = 0) {
		const entries: [Kind, string][] = [
			['bell', 'Ring every gold bell to finish.'],
			['peg', 'Letters bounce you and build combos.'],
			['bomb', 'Bombs burst in a wide circle.'],
			['split', 'Split into three. Ring them all at once.'],
			['bumper', 'Each bumper kicks once per shot.'],
			['relay', 'Hit one to burst every relay.'],
		];
		const pages: [string, string][] = [
			['Ring the bells', `<p>Aim along the dots and launch. Clear every gold bell before your shots run out.</p>
				<p>Press launch again in flight to <b>Ring</b>. Every ball bursts through the mail in its circle. You get one Ring per shot.</p>
				<p>The basket moves on its own. Catch a ball to get your shot back or earn 550 in Postal rally. Hold Focus to slow time. Once you Ring, hold Launch to speed up.</p>`],
			['Controls', `<p><b>Controller</b><br>Left stick or D-pad to aim. A or RT to launch and Ring. LT for fine aim and slow flight. Menu to pause. B to go back.</p>
				<p><b>Keyboard & mouse</b><br>Point or use ← →. Click or Space to launch and Ring. Shift for focus. Esc to pause.</p>
				<p><b>Touch</b><br>Drag to aim, release to fire. Tap to Ring. Hold Focus with another finger.</p>`],
			['Field guide', entries.map(([,text]) => `<div class="entry"><canvas width="92" height="92"></canvas>${text}</div>`).join('')],
			['Star mail', `<p>Clear all bells for one star. Beat the score targets for two or three.</p>
				<p>Letters are worth 100, specials 200 and bells 400. Each extra hit in the same shot earns another 20 bonus points, up to 300 per hit.</p>
				<p>Every shot left at the end is worth 550. A last-second catch counts!</p>`],
		];
		const [title, body] = pages[page] ?? ['', ''];
		const turn = function(delta: number) { guide(back, cycle(page + delta, pages.length)); };
		menu.open('panel', plate(title, 'How to play', body + turns(page, pages.length) +
			btn(page === pages.length - 1 ? 'Done' : 'Next', 'next', 'gold') + backButton, 'manual'),
		[() => page === pages.length - 1 ? back() : turn(1), back], { back, page: turn, horizontal: turn });
		stage.querySelectorAll('canvas').forEach((canvas, i) => {
			const ctx = canvas.getContext('2d');
			const kind = entries[i]?.[0];
			if (ctx && kind) drawPeg(ctx, kind, 46, 46, 34);
		});
	};

	const credits = function(back: Action) {
		menu.open('panel', plate('Sunbell Express', 'DeeGee Games',
			`<p>Thank you for flying with Pip.</p>
			<p>Original design, illustration, music and programming created with OpenAI Codex and image generation.</p>
			<p>Type set in Lilita One, Titan One and Nunito. SIL Open Font License.</p>
			<small>Version 1.0.0</small>${btn('Back', 'back', 'gold')}`),
		[back], { back });
	};

	const settings = function(back: Action, selected = 0) {
		const options = [
			{ name: 'Music', key: 'music', max: 10 },
			{ name: 'Effects', key: 'effects', max: 10 },
			{ name: 'Aim speed', key: 'speed', max: 4 },
		] as const;
		const value = function(i: number) {
			const item = options[i];
			return item ? item.key === 'speed' ? ['Slowest', 'Slow', 'Normal', 'Fast', 'Fastest'][book.speed] : book[item.key] * 10 + '%' : book.rumble ? 'On' : 'Off';
		};
		const adjust = function(i: number, step: number, wrap = false) {
			const item = options[i];
			if (item) {
				const next = book[item.key] + step;
				book[item.key] = wrap ? cycle(next, item.max + 1) : Math.max(0, Math.min(next, item.max));
			} else if (i === options.length) book.rumble = !book.rumble;
			else return;
			volume();
			audio.cue('move');
			save();
			const field = stage.querySelectorAll('.option b')[i];
			if (field) field.textContent = value(i) ?? '';
		};
		const labels = [...options.map(o => o.name), 'Vibration'];
		menu.open('panel', plate('Settings', 'Flight desk', labels.map((label, i) =>
			btn(`<span>${label}</span>${icon('prev')}<b>${value(i)}</b>${icon('next')}`, undefined, 'option')).join('') +
			btn('Toggle fullscreen', 'full') + btn('Credits', 'star') + backButton),
		[...labels.map((_, i) => () => adjust(i, 1, true)), fullscreen, () => credits(() => settings(back, 5)), back],
		{ selected, back, prompt: 'Adjust', horizontal: step => adjust(menu.index, step) });
		stage.querySelectorAll('.option .icon').forEach(node => {
			node.addEventListener('click', e => {
				e.stopPropagation();
				const i = [...stage.querySelectorAll('.option')].indexOf(node.closest('button') ?? node);
				adjust(i, node.classList.contains('prev') ? -1 : 1);
			});
		});
	};

	const begin = function(request: Journey) {
		const trip = request.mode === 'daily' ? { mode: 'daily', day: daySeed() } as const : request;
		journey = trip;
		const board = trip.mode === 'story' ? campaign(trip.index)
			: trip.mode === 'daily' ? daily(trip.day)
			: trip.mode === 'rally' ? rallyBoard(trip.match)
			: endless(trip.run.seed, trip.run.depth);
		flight = createFlight(board, trip.mode === 'endless' ? trip.run.perks : {});
		const aim = trip.mode === 'endless' ? restoreStop(trip.run, flight) : 0;
		const title = trip.mode === 'story' ? stopName(trip.index) + ' · ' + regionName(board.region)
			: trip.mode === 'daily' ? 'Daily dispatch'
			: trip.mode === 'rally' ? `Player ${player(trip.match) + 1} · Round ${round(trip.match) + 1}`
			: 'Endless · Stop ' + (trip.run.depth + 1);
		pilot = new Pilot(flight, title, trip.mode === 'endless' ? trip.run.bank : undefined, book, controls, audio, { pause, checkpoint, finish, results }, aim);
		audio.play(trip.mode === 'endless' ? 'endless' : board.region);
		scene(board.region + 1);
		resume();
	};

	const resume = function() {
		audio.pause(false);
		menu.close();
		pilot?.mount(stage);
	};
	const leave = function() {
		if (journey.mode === 'story') route(journey.index);
		else arcade(journey.mode === 'daily' ? 0 : 1);
	};
	const pause = function() {
		if (!pilot || (flight.phase !== 'aim' && flight.phase !== 'flying')) return;
		pilot.suspend();
		audio.pause(true);
		const run = journey.mode === 'endless' ? journey.run : null;
		const match = journey.mode === 'rally';
		const restart = !run && !match;
		const details = run ? `<p>Banked ${pretty(run.bank)} · ${stopCount(run.depth)}<br>Resumes from here.</p>` :
			`<p>${flight.board.hint}</p>`;
		menu.open('panel', plate('Paused', flight.board.name, details + btn('Resume', 'play', 'gold') +
			(restart ? btn('Restart', 'retry') : '') + btn('How to play', 'help') + btn('Settings', 'settings') +
			btn(run ? 'Save & exit' : match ? 'End match' : 'Leave stop', 'back')),
		[resume, ...(restart ? [() => begin(journey)] : []), () => guide(pause), () => settings(pause),
			match ? () => rally.quit(pause) : leave], { back: resume });
	};

	const checkpoint = function(angle: number, launching = false) {
		if (journey.mode === 'rally') return;
		if (journey.mode === 'endless') saveStop(journey.run, flight, angle, launching);
		else if (launching || flight.phase !== 'aim') return;
		book.bestCombo = Math.max(book.bestCombo, flight.bestCombo);
		save();
	};

	const finish = function() {
		if (journey.mode === 'rally') return;
		const won = flight.phase === 'won';
		record = false;
		newLetter = false;
		postmasterUnlocked = false;
		resultsScore = flight.score;
		book.bestCombo = Math.max(book.bestCombo, flight.bestCombo);
		if (journey.mode === 'endless') {
			const run = journey.run;
			if (won) {
				run.depth++;
				run.bank += flight.score;
				run.choosing = true;
				delete run.checkpoint;
				book.longest = Math.max(book.longest, run.depth);
			} else delete book.run;
			resultsScore = run.bank;
			record = run.bank > book.bestRun;
			book.bestRun = Math.max(book.bestRun, run.bank);
		} else if (won) {
			if (journey.mode === 'daily' && book.day !== journey.day) {
				book.day = journey.day;
				book.daily = { score: 0, stars: 0 };
			}
			const card = journey.mode === 'story' ? book.levels[journey.index] : book.daily;
			if (card) {
				newLetter = journey.mode === 'story' && journey.index % 8 === 7 && !card.stars;
				record = flight.score > card.score;
				card.score = Math.max(card.score, flight.score);
				const previous = card.stars;
				card.stars = Math.max(previous, stars(flight));
				postmasterUnlocked = journey.mode === 'story' && previous < 3 && totalStars(book) === 144;
			}
		}
		save();
	};

	const results = function() {
		const trip = journey;
		if (trip.mode === 'rally') return rally.result(trip.match, flight.score);
		const won = flight.phase === 'won';
		const rank = stars(flight);
		const goal = rank < 3 ? flight.board.thresholds[Math.max(0, rank - 1)] : undefined;
		const run = trip.mode === 'endless';
		const next = function() {
			if (trip.mode === 'endless') return endlessStart();
			if (trip.mode === 'daily' || !won) return begin(trip);
			const forward = function() {
				if (trip.index === 47) ending();
				else begin({ mode: 'story', index: trip.index + 1 });
			};
			if (newLetter) postcard(flight.board.region, forward);
			else forward();
		};
		const proceed = run ? won ? 'Continue' : 'New run' : !won || trip.mode === 'daily' ? 'Try again'
			: newLetter ? 'Open postcard' : trip.index === 47 ? 'Final delivery' : 'Next stop';
		const showReplay = won && trip.mode === 'story';
		const score = `<div class="total">${pretty(resultsScore)}<small>${run ? 'Banked' : 'Points'}${record ? ' · New best' : ''}</small></div>`;
		const summary = function() {
			if (postmasterUnlocked) return 'Sunny’s letter awaits in Postcards!';
			if (run) return `${stopCount(trip.run.depth)} cleared${won ? ' · +' + pretty(flight.score) : ''}`;
			if (won) return goal ? `${rank + 1} stars at ${pretty(goal)}` : 'All three stars!';
			return `${flight.remaining} bell${flight.remaining > 1 ? 's' : ''} left · Try holding Focus to time your Ring.`;
		};
		menu.open('panel', plate(won ? 'Delivered!' : run ? 'Route ended' : 'Out of shots', flight.board.name,
			(won && !run ? rating(rank) : '') + score + `<p>${summary()}<br>Best combo ×${flight.bestCombo}</p>` +
			btn(proceed, won ? 'next' : 'retry', 'gold') + (showReplay ? btn('Replay', 'retry') : '') +
			btn(trip.mode === 'story' ? 'Route map' : 'Arcade', 'back'), 'result'),
		[next, ...(showReplay ? [() => begin(trip)] : []), leave], { back: leave });
		stage.querySelectorAll('.lit').forEach(node => node.addEventListener('animationstart', () => audio.cue('star'), { once: true }));
	};

	let frameId = 0;
	let last = performance.now();
	const frame = function(now: number) {
		const dt = Math.max(0, Math.min((now - last) / 1000, .08));
		last = now;
		controls.poll(now);
		if (!menu.active) pilot?.tick(dt);
		frameId = requestAnimationFrame(frame);
	};
	const dispose = function() {
		window.removeEventListener('storage', changed);
		window.removeEventListener('pageshow', checkSession);
		window.clearTimeout(audioHint);
		cancelAnimationFrame(frameId);
		controls.dispose();
		audio.dispose();
		clearScene();
		pilot = undefined;
	};
	try {
		window.addEventListener('storage', changed);
		window.addEventListener('pageshow', checkSession);
		startWind();
		volume();
		home();
		if (!journal.readable) notify('Journal unavailable. Playing without saving.');
		frameId = requestAnimationFrame(frame);
		return dispose;
	} catch (error) {
		dispose();
		throw error;
	}
};

void mountGame('game', mount);
