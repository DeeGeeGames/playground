import { WebGLRenderer } from 'three';
import { html } from 'lit-html';
import { mountGame } from '../../shared/lifecycle';
import { chapter, chapterCount, choices, crew, dispatch, drill, epilogue, rangeCourse } from './campaign';
import { meetsBonus, operatorFit, ports, settleJob, staff, type Posting } from './company';
import { createCompanyConsole, cr, dropLine, jobLine, recoveryLine } from './company-console';
import { checkpoint, condition, grounded, startDrop } from './operations';
import { armChoices, fitArm, formatShares } from './trade';
import { modes } from './systems';
import { bayPlate } from './bay';
import { gunReport } from './gunnery';
import { available, chassis, decide, levels, logbook, names, newCareer, payout, pending, reward, upgrades } from './career';
import { chart } from './chart';
import { createAudio } from './audio';
import { controls, type Action } from './controls';
import { createConsole, instructions, line, person, type Display, type Page, type Row } from './console';
import { angle, bearing, distance } from './field';
import { createSim, frames, stepSim } from './sim';
import type { Livery, Sim, SimEvent } from './types';
import { showroom, sizeView, sortieView } from './view';
import { hud } from './hud';

const cycle = function <T>(list: readonly T[], current: T, dir: number) {
	return list[(list.indexOf(current) + list.length + dir) % list.length] ?? current;
};
const number = function (n: number) {
	return String(n).padStart(2, '0');
};
const clock = function (t: number) {
	const seconds = Math.floor(t + 1e-8);
	return Math.floor(seconds / 60) + ':' + number(seconds % 60);
};

const start = async function (root: HTMLElement) {
	const world = root.querySelector('#world'),
		overlay = root.querySelector('#hud'),
		space = root.querySelector('#orbit'),
		menu = root.querySelector('#menu');
	if (!(
		world instanceof HTMLCanvasElement &&
		overlay instanceof HTMLCanvasElement &&
		space instanceof HTMLCanvasElement &&
		menu instanceof HTMLElement
	))
		throw new Error('Missing flight deck');
	const renderer = new WebGLRenderer({ canvas: world, antialias: false, alpha: true });
	const life = new AbortController();
	const { signal } = life;
	const log = logbook(),
		audio = createAudio(),
		{ settings } = log.data;
	const volume = function () {
		audio.setVolume(settings.music / 100, settings.sound / 100);
	};
	volume();
	const deck = createConsole(menu, (cue) => audio.play(cue));
	let fullscreenNotice = '';
	let page: Page = 'title',
		origin: Page = 'title';
	let save = log.data.campaign ?? newCareer();
	let mode: 'story' | 'patrol' | 'training' | 'replay' | 'company' = 'story';
	let crossing = false;
	let bayFrom: Page = 'brief';
	let job: Posting | undefined;
	let receipt: ReturnType<typeof settleJob>;
	const employer = function () {
		return mode === 'company' ? log.data.company : undefined;
	};
	let seed = 0,
		score = 0,
		leg = 0,
		replayIndex = 0;
	const replays = Array.from({ length: chapterCount }, (_, index) => index).flatMap((index) =>
		choices.has(index)
			? [
					{ index, first: true },
					{ index, first: false },
				]
			: [{ index, first: true }]
	);
	const selectReplay = function () {
		const operation = replays[replayIndex];
		if (!operation) return;
		save.index = operation.index;
		save.fit.ally = save.index >= 2;
		site = chapter(operation.index, [operation.first, operation.first, operation.first]);
	};
	let site = chapter(0),
		report: Sim | undefined,
		sim: Sim | undefined;
	let view: ReturnType<typeof sortieView> | undefined, model: ReturnType<typeof showroom> | undefined;
	let previewFrame = -1;
	let previewPaint: Livery | undefined;
	let panel = hud(overlay);
	let drop = 0,
		finish = 0,
		ending = 0,
		last = performance.now(),
		raf = 0,
		contextLost = false;
	const live = function () {
		return page === 'battle';
	};
	const change = function (a: Action) {
		if (page === 'jump') return;
		if (a === 'map') {
			if (page === 'map') open(origin);
			else if ((live() && sim?.status === 'active') || page === 'pause' || page === 'brief') open('map');
			return;
		}
		if (live()) {
			if ((a === 'back' || a === 'pause') && sim?.status === 'active') open('pause');
		} else deck.action(a);
	};
	const input = controls(root, settings, live, change, audio.unlock, () => refresh(), signal);
	const refresh = function (focus?: number) {
		if (live()) return;
		const notice =
			log.warning() || fullscreenNotice || (input.device() === 'pad' && audio.locked() ? 'Press a key or click for sound' : '');
		deck.draw(page, input.device(), display, notice, focus);
	};
	const resize = function () {
		if (live() || page === 'bay' || page === 'shipyard') sizeView(renderer);
	};
	const release = function () {
		view?.dispose();
		view = undefined;
		sim = undefined;
	};
	const sceneArt = function () {
		const scene = page === 'ending' ? 3 : mode === 'patrol' ? leg % 4 : save.index < 2 ? 0 : save.index < 5 ? 1 : save.index < 8 ? 2 : 3;
		root.style.setProperty('--scene', (scene % 2 ? '100%' : '0%') + ' ' + (scene >= 2 ? '100%' : '0%'));
	};
	const open = function (next: Page) {
		const focus = office.focus(page, next, deck.index());
		fullscreenNotice = '';
		if (next === 'guide' || next === 'settings' || next === 'map') origin = page;
		if (next === 'title') mode = 'story';
		if (next === 'title' || next === 'brief' || next === 'report') release();
		if (next === 'ending') ending = 0;
		const fit = (employer() ?? save).fit;
		model?.dispose();
		model = undefined;
		previewFrame = -1;
		if (next === 'bay') {
			bayFrom = page;
			model = showroom(renderer, fit.frame, fit.guns, fit.livery);
		}
		page = next;
		root.dataset['page'] = page;
		root.dataset['wing'] = (sim?.loadout.ally ?? fit.ally) ? 'ren' : 'solo';
		space.hidden = mode !== 'company' || !!sim || page === 'bay' || page === 'shipyard';
		root.dataset['space'] = space.hidden ? 'off' : 'on';
		sceneArt();
		audio.pause(!!sim && !live());
		input.clear();
		if (live()) input.lock();
		else if (document.pointerLockElement === root) document.exitPointerLock();
		if (!sim)
			audio.setScene(
				(page === 'report' || page === 'gunnery')
					? report?.status === 'won'
						? 'win'
						: 'loss'
					: page === 'ending' || page === 'lantern'
						? 'ending'
						: mode === 'company'
							? 'orbit'
							: 'menu'
			);
		resize();
		refresh(focus);
	};
	const office = createCompanyConsole(space, {
		profile: log.data,
		persist: log.save,
		go: open,
		refresh,
		brief(contract, offer) {
			site = contract;
			job = offer;
			open('brief');
		},
		feedback(cue) {
			if (cue === 'jump') {
				audio.jump();
				input.rumble(0.55, 490);
			} else audio.play(cue);
		},
	});
	const load = function () {
		if (mode === 'company') {
			open('brief');
			return;
		}
		if (mode === 'replay') {
			selectReplay();
			open('brief');
			return;
		}
		if (mode === 'training') {
			site = crossing ? rangeCourse() : drill();
			open('brief');
			return;
		}
		if (mode === 'story' && pending(save)) {
			open('choice');
			return;
		}
		if (mode === 'story' && save.index === chapterCount) {
			open('ending');
			return;
		}
		site = mode === 'patrol' ? dispatch(seed, leg) : chapter(save.index, save.path);
		open('brief');
	};
	const launch = function () {
		release();
		receipt = undefined;
		const difficulty = mode === 'patrol' ? 1 + leg * 0.12 : ([0.56, 1, 1.55][settings.difficulty] ?? 1);
		const company = employer();
		sim = createSim(site, { ...(company ? operatorFit(company) : save.fit), difficulty });
		if (company) {
			if (!startDrop(company, sim)) {
				release();
				open('maintenance');
				return;
			}
			log.save();
		}
		const rack = root.querySelector('[data-bind="missiles"]');
		if (rack) rack.textContent = sim.loadout.rack === 'rockets' ? 'Pod' : 'Lock';
		view = sortieView(renderer, site, sim);
		panel = hud(overlay, company ? job : undefined);
		drop = 1;
		finish = 0;
		open('battle');
		audio.setScene('sortie', company ? (job?.job === 'finale' ? 9 : undefined) : mode === 'patrol' ? undefined : save.index);
		audio.play('deploy');
	};
	const home = function () {
		open('title');
	};
	const back = function (run: () => void, name = 'Back'): Row {
		return { name, run };
	};
	const to = function (name: string, p: Page): Row {
		return { name, run: () => open(p) };
	};
	const dial = function (name: string, value: string, step: (dir: number) => void): Row {
		return {
			name,
			value,
			dial: true,
			run(dir) {
				step(dir);
				log.save();
				refresh();
			},
		};
	};
	const normal = function (reset = false) {
		mode = 'story';
		save = reset ? newCareer() : (log.data.campaign ?? newCareer());
		log.data.campaign = save;
		log.save();
		load();
	};
	const changeRig = function () {
		model?.dispose();
		const fit = (employer() ?? save).fit;
		model = showroom(renderer, fit.frame, fit.guns, fit.livery);
	};
	const stageLabel = function () {
		if (mode === 'company' && job) return ports[job.planet].name + '   /   ' + ports[job.planet].employer;
		return mode === 'replay'
			? 'Replay   /   Free port'
			: mode === 'training'
				? 'Practice   /   No return fire'
				: mode === 'patrol'
					? 'Patrol  /  ' + number(leg + 1) + '   ·   ' + score + ' pts'
					: 'Operation ' + number(save.index + 1) + ' / 10';
	};
	const display = function (): Display {
		const company = employer();
		const pilot = company ?? save;
		const fit = pilot.fit;
		const patrol = mode === 'patrol',
			training = mode === 'training',
			replay = mode === 'replay';
		const selection = deck.index();
		const guide = to('Pilot manual', 'guide'),
			options = to('Settings', 'settings');
		const resume = function () {
			open('battle');
		};
		const previous = function () {
			open(origin);
		};
		switch (page) {
			case 'title': {
				const campaign = log.data.campaign;
				const rows: Row[] = [
					{ name: campaign ? (campaign.index === chapterCount ? 'Epilogue' : 'Continue') : 'Campaign', run: () => normal() },
				];
				rows.push(
					{
						name: log.data.company ? 'Company' : 'Found company',
						run() {
							mode = 'company';
							office.start();
						},
					},
					{
						name: 'Endless patrol',
						run() {
							mode = 'patrol';
							seed = Math.floor(Math.random() * 100000);
							score = leg = 0;
							save = newCareer();
							save.fit = { ...save.fit, armor: 3, cooling: 3, power: 3, ally: true };
							load();
						},
					},
					{
						name: 'Sea trials',
						run() {
							mode = 'training';
							crossing = false;
							save = newCareer();
							load();
						},
					},
					guide,
					options
				);
				if (campaign) rows.push(to('New campaign', 'reset'));
				if (campaign?.index === chapterCount)
					rows.push({
						name: 'Replay operations',
						run() {
							mode = 'replay';
							save = structuredClone(campaign);
							load();
						},
					});
				return { tag: 'Lock Nine   /   Salvage division', title: 'Saltbound', rows };
			}
			case 'reset':
				return {
					tag: 'Campaign',
					title: 'Replace log?',
					rows: [back(home, 'Keep campaign'), { name: 'Start over', run: () => normal(true) }],
					back: home,
					detail: html`<h3>This erases your campaign</h3><p>Your choices, upgrades and mission progress will be replaced. Settings and patrol record stay on this device.</p>`,
				};
			case 'brief': {
				const leave = company
					? function () {
							open('board');
						}
					: home;
				const rows: Row[] = [
					company && grounded(company) ? to('Grounded · Maintenance', 'maintenance') : { name: 'Deploy', run: launch },
					{ name: 'Rig bay', value: names[fit.frame], run: () => open('bay') },
					to('Tactical map', 'map'),
					guide,
					options,
					back(leave, company ? 'Contracts' : patrol && leg ? 'End patrol' : 'Main menu'),
				];
				if (training) rows.splice(1, 0, dial('Course', crossing ? 'Gunnery' : 'Basic', () => {
					crossing = !crossing;
					site = crossing ? rangeCourse() : drill();
				}));
				if (replay)
					rows.splice(
						1,
						0,
						dial('Operation', number(replayIndex + 1) + ' / ' + replays.length, (d) => {
							replayIndex = (replayIndex + d + replays.length) % replays.length;
							selectReplay();
							sceneArt();
						})
					);
				return {
					tag: stageLabel(),
					title: site.title,
					rows,
					back: leave,
					detail: html`
					${company && job ? html`${dropLine(company)}${line(ports[company.planet].season, ports[company.planet].effect)}${jobLine(job, company)}` : ''}
					${person(site.voice, site.brief)}
					<h3>${site.location}  /  ${training ? 'Training' : patrol ? 'Survival' : levels[settings.difficulty]}</h3>
					${site.stages.map((s, i) => line(number(i + 1) + '   ' + s.label, s.kind))}
					${mode === 'story' && !save.index ? html`<p><em>${fit.rack === 'rockets' ? 'Aim the pod with your torso.' : 'Hold your aim for a missile lock.'} Stop in the gold rings to complete objectives.</em></p>` : ''}
					${patrol ? line('Personal best', log.data.best) : ''}
				`,
				};
			}
			case 'bay': {
				const guns = available(mode === 'story' ? save.index : 10);
				const heavy = mode !== 'story' || save.index >= 4 || save.path[0] === false;
				const rows: Row[] = [
					dial('Frame', names[fit.frame], (dir) => {
						fit.frame = cycle(company?.fleet ?? (heavy ? chassis : chassis.slice(0, 2)), fit.frame, dir);
						changeRig();
					}),
					...fit.guns.map((gun, i) =>
						dial(i ? 'Right arm' : 'Left arm', gun, (dir) => {
							const next = cycle(company ? armChoices(company, i) : guns, gun, dir);
							if (company) fitArm(company, i, next);
							else fit.guns = i ? [fit.guns[0], next] : [next, fit.guns[1]];
							changeRig();
						})
					),
				];
				if (!training && !replay)
					for (const key of upgrades) {
						const n = fit[key],
							cost = 4 + 2 * n;
						rows.push({
							name: key + '   ' + n + '/3',
							value: n === 3 ? 'Max' : cost + ' scrap',
							run() {
								if (n < 3 && pilot.scrap >= cost) {
									pilot.scrap -= cost;
									fit[key]++;
									log.save();
									refresh();
								} else audio.play('back');
							},
						});
					}
				const rackRow = rows.length;
				rows.push(dial('Shoulder', fit.rack ?? 'seekers', () => {
					fit.rack = fit.rack === 'rockets' ? 'seekers' : 'rockets';
				}));
				rows.push(dial('Trigger mode', fit.fireMode ?? 'split', (dir) => {
					fit.fireMode = cycle(modes, fit.fireMode ?? 'split', dir);
				}));
				const go = function () {
					open(bayFrom);
				};
				rows.push(back(go, bayFrom === 'brief' ? 'Return to briefing' : bayFrom === 'shipyard' ? 'Fleet yard' : 'Bridge'));
				return {
					tag: replay
						? 'Replay   /   Full arsenal'
						: training
							? 'Practice   /   Full arsenal'
							: patrol
								? 'Patrol   /   Full arsenal'
								: pilot.scrap + ' scrap available',
					title: 'Rig bay',
					rows,
					back: go,
					detail: bayPlate(fit, selection, rackRow, pilot.scrap, input.device(), company),
				};
			}
			case 'settings': {
				const rows: Row[] = [];
				if ((!sim && !patrol && !training) || origin === 'title')
					rows.push(
						dial('Difficulty', levels[settings.difficulty] ?? 'Pilot', (d) => {
							settings.difficulty = (settings.difficulty + 3 + d) % 3;
						})
					);
				for (const k of ['music', 'sound', 'look'] as const) {
					const min = k === 'look' ? 20 : 0,
						max = k === 'look' ? 200 : 100;
					rows.push(
						dial(k === 'look' ? 'Aim speed' : k === 'sound' ? 'Effects' : k, settings[k] + '%', (d) => {
							const value = settings[k] + (k === 'music' ? 5 : 10) * d;
							settings[k] = value < min ? max : value > max ? min : value;
							volume();
						})
					);
				}
				rows.push(
					dial('Throttle', settings.holdThrottle ? 'Hold' : 'Cruise', () => {
						settings.holdThrottle = !settings.holdThrottle;
					}),
					dial('Arm aim', settings.lockArms ? 'Fixed' : 'Free', () => {
						settings.lockArms = !settings.lockArms;
					}),
					dial('Invert pitch', settings.invert ? 'On' : 'Off', () => {
						settings.invert = !settings.invert;
					}),
					dial('Vibration', settings.rumble ? 'On' : 'Off', () => {
						settings.rumble = !settings.rumble;
					})
				);
				if (document.fullscreenEnabled)
					rows.push({
						name: document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen',
						run() {
							void (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen()).catch(() => {
								fullscreenNotice = 'Click or press Enter for fullscreen';
								refresh();
							});
						},
					});
				rows.push(back(previous));
				return {
					tag: 'Cockpit systems',
					title: 'Settings',
					rows,
					back: previous,
					detail: html`<h3>Pilot controls</h3>
					<p>Cruise keeps your throttle setting. Hold slows to a stop when you release the controls. Braking stops you faster in either mode.</p>
					<p>Free lets your guns lead a turn. Fixed keeps them aligned with the cockpit and the rocket pod.</p>
					<h3>Field conditions</h3>
					<p>Story reduces incoming damage. Pilot is the standard fight. Veteran increases incoming damage by 55%.</p>
					<p>Difficulty changes between operations. Patrol has its own escalating difficulty.</p>
					${line('Control link', input.device() === 'pad' ? 'Gamepad' : input.device() === 'touch' ? 'Touch' : 'Keyboard + mouse')}`,
				};
			}
			case 'guide': {
				const rows: Row[] = ['Movement', 'Fire control', 'Armory', 'Tactics', 'Wing & salvage'].map((name) => ({ name, run: () => refresh() }));
				rows.push(back(previous));
				return {
					tag: 'Field reference',
					title: 'Pilot manual',
					rows,
					back: previous,
					detail: instructions(Math.min(4, selection), input.device(), !!company),
				};
			}
			case 'map': {
				return {
					tag: site.location,
					title: 'Tactical map',
					rows: [back(previous, origin === 'battle' ? 'Resume' : 'Back')],
					back: previous,
					detail: chart(site, sim),
				};
			}
			case 'pause': {
				const rows: Row[] = [back(resume, 'Resume'), to('Tactical map', 'map'), guide, options, to('Withdraw', 'abort')];
				return {
					tag: site.title,
					title: 'Paused',
					rows,
					back: resume,
					detail: html`<h3>${site.location}</h3>
					${site.stages.map((s, i) => line(s.label, i === (sim?.index ?? 0) ? 'Active' : i < (sim?.index ?? 0) ? 'Done' : number(i + 1)))}
					${company && job && sim ? html`${line('Time', clock(sim.time))}${line(job.bonus, meetsBonus(job.job, sim) ? 'Bonus active' : 'Missed')}` : ''}
					<p>${sim?.stage.radio}</p>`,
				};
			}
			case 'abort': {
				const stay = function () {
					open('pause');
				};
				return {
					tag: site.title,
					title: 'Withdraw?',
					rows: [back(stay, 'Stay'), back(company ? function () {
						if (!sim) return;
						sim.status = 'lost';
						sim.reason = 'Withdrawn';
						settle(sim);
						open('report');
					} : patrol ? home : load, 'Withdraw')],
					back: stay,
					detail: html`<p>${company ? 'Return to port without pay or salvage. The days spent, damage taken and crew injuries stay on the company log.' : patrol ? 'This ends the patrol. Your best score is saved.' : 'Return to the briefing. You can try the operation again with a different fit.'}</p>`,
				};
			}
			case 'gunnery': {
				if (!report) throw new Error('Missing gun report');
				const done = function () { open('report'); };
				return {
					tag: site.title,
					title: 'Gunnery',
					rows: [back(done, 'Return to report')],
					back: done,
					detail: gunReport(report),
				};
			}
			case 'report': {
				if (!report) throw new Error('Missing pilot report');
				const won = report.status === 'won';
				if (company && job) {
					const done = function () {
						open(job?.job === 'finale' && won ? 'lantern' : 'bridge');
					};
					const rows: Row[] = [];
					if (won && job.job === 'finale') rows.push(back(done, 'The Lantern Line'));
					if (receipt) rows.push(to('Salvage', 'salvage'));
					if (!won) rows.push(back(load, 'Review contract'));
					if (condition(company).core < 1 || grounded(company)) rows.push(to('Maintenance', 'maintenance'));
					rows.push(to('Gunnery', 'gunnery'), to('Bridge', 'bridge'));
					return {
						tag: site.title,
						title: report.reason,
						rows,
						back: done,
						detail: html`
						${receipt ? person(site.voice, site.result) : html`<p>The tow crew brought you back to port. The contract is still open.</p>`}
						${line('Time   /   hostiles down', clock(report.time) + '   /   ' + report.kills)}
						${
							receipt
								? html`${line('Gross payout', cr(receipt.credits) + '   /   ' + receipt.scrap + ' scrap')}
							${line(job.bonus, receipt.earned ? 'Bonus paid' : 'Missed')}
							${line('Crew & stations included', cr(receipt.income.credits) + ' / ' + receipt.income.scrap + ' scrap')}
							${job.job === 'charter' ? line('Station permit', ports[company.planet].name) : ''}
							${job.job === 'mayday' && company.rescues[company.planet] === 1 ? line('Fleet yard', ports[company.planet].name + ' colors unlocked') : ''}
							${line('Salvage recovered', receipt.salvage.wrecks + (receipt.salvage.wrecks === 1 ? ' part   /   ' : ' parts   /   ') + formatShares(job.shares))}
							${line(ports[company.planet].employer, 'Standing ' + receipt.salvage.standing + ' / 5')}
							${receipt.promoted.map((id) => line(crew[staff[id].id] ?? id, 'Veteran'))}`
								: ''
						}
						${recoveryLine(company, receipt?.withheld)}
						${line('Balance', cr(company.credits))}`,
					};
				}
				const rows: Row[] =
					training || replay
						? [{ name: 'Run again', run: load }]
						: won
							? [{ name: patrol ? 'Next patrol' : save.index === chapterCount ? 'Epilogue' : 'Continue', run: load }]
							: patrol
								? []
								: [
										{ name: 'Retry', run: launch },
										{ name: 'Change loadout', run: load },
									];
				rows.push(to('Gunnery', 'gunnery'));
				rows.push(back(home, patrol && won ? 'End patrol' : 'Main menu'));
				return {
					tag: site.title,
					title: report.reason,
					rows,
					back: home,
					detail: html`
					${won ? person(site.voice === 3 ? 0 : site.voice, site.result) : html`<p>Use cover while your guns cool. The warning above a hostile turns white just before it fires.</p>`}
					${line('Time', clock(report.time))}${line('Hostiles down', report.kills)}
					${line('Accuracy', Math.round((report.hits / Math.max(1, report.shots)) * 100) + '%')}
					${line('Core remaining', Math.ceil((report.player.hp / report.player.maxHp) * 100) + '%')}
					${training || replay ? '' : patrol ? line('Score   /   best', score + '   /   ' + log.data.best) : won ? line('Salvage', '+' + payout(report) + ' scrap') : ''}
					${mode === 'story' && won ? line('Rig bay', save.index === 1 ? 'Railgun unlocked' : save.index === 2 ? 'Ren joins' : save.index === 3 ? 'Plasma unlocked' : save.index === 4 ? 'Heavy frame' : 'Repairs complete') : ''}
				`,
				};
			}
			case 'choice': {
				const dilemma = pending(save);
				if (!dilemma) throw new Error('Missing decision');
				return {
					tag: 'Captain’s channel',
					title: 'Your call',
					rows: dilemma.options.map((name, i) => ({
						name,
						run() {
							decide(save, i === 0);
							log.save();
							load();
						},
					})),
					back: home,
					detail: html`${person(0, dilemma.question)}
					${dilemma.options.map((name, i) => html`<p><em>${name}</em><br>${dilemma.details[i]}</p>`)}`,
				};
			}
			case 'ending': {
				const pages = epilogue(save.path);
				const next = function () {
					if (ending === pages.length - 1) home();
					else {
						ending++;
						refresh();
					}
				};
				return {
					tag: 'Epilogue   /   ' + number(ending + 1),
					title: 'Free port',
					rows: [back(next, ending === pages.length - 1 ? 'Main menu' : 'Continue')],
					back: home,
					detail: html`<h3>Lock Nine   /   Low tide</h3><p>${pages[ending]}</p>
						${ending === pages.length - 1 ? html`${line('Operations', 10)}${line('Hostiles down', save.kills)}<p>Saltbound   ·   DeeGee Games</p>` : ''}`,
				};
			}
			case 'battle':
				throw new Error('No console in battle');
			default:
				return office.display(page, selection);
		}
	};
	const settle = function (s: Sim) {
		// The final hit and the contract payout belong to one save. The
		// extraction animation can be interrupted by leaving the page.
		const company = employer();
		if (company && job) {
			const changed = checkpoint(company, s);
			if (s.status !== 'active') receipt = settleJob(company, job, s);
			if (changed || receipt) log.save();
		}
		if (s.status === 'active') return;
		report = s;
		if (s.status === 'won' && (mode === 'story' || mode === 'patrol')) {
			if (mode === 'patrol') {
				score += Math.round(500 + s.kills * 80 + (300 * s.player.hp) / s.player.maxHp + Math.max(0, 200 - s.time));
				log.data.best = Math.max(score, log.data.best);
				leg++;
			} else reward(save, s);
			log.save();
		}
	};
	const react = function (e: SimEvent, s: Sim) {
		panel.effect(e, s);
		view?.effect(e);
		const pan = function (p: { x: number; z: number }) {
			return Math.sin(angle(bearing(s.player, p) - s.torsoYaw));
		};
		switch (e.kind) {
			case 'repair': {
				audio.play('objective');
				break;
			}
			case 'fire': {
				const own = e.source === s.player;
				const rackSound = own && s.loadout.rack === 'rockets' ? 'rocket' : 'missile';
				audio.play(e.weapon === 'missiles' ? rackSound : e.weapon, own ? (e.mount ? 0.26 : -0.26) : pan(e.source), own ? 1 : 0.33);
				if (own) input.rumble(e.weapon === 'rotary' ? 0.16 : 0.4, 80);
				break;
			}
			case 'hit':
				if (e.unit === s.player) {
					audio.play('damage', pan(e.source));
					input.rumble(0.84, 210);
				} else if (e.source === s.player) audio.play('hit', pan(e.unit), 0.71);
				break;
			case 'kill':
				audio.play('explosion', pan(e.unit));
				break;
			case 'impact':
				audio.play('impact', pan(e.at), 0.4);
				break;
			case 'vent':
				audio.play('cooling');
				break;
			case 'overheat':
				audio.play('alarm');
				break;
			case 'objective':
				audio.play('objective');
				if (s.status === 'won') audio.play('deploy', 0, 0.62);
				break;
			case 'step':
				input.rumble(0.19, 90);
				audio.play('step');
				break;
			default:
				audio.play(e.kind);
		}
	};
	const tick = function (now: number) {
		const dt = Math.min(0.12, (now - last) * 0.001);
		last = now;
		if (!contextLost && !document.hidden) {
			input.poll(now);
			office.draw(page, deck.index(), now / 1000, dt);
			if (page === 'shipyard' && (previewFrame !== deck.index() || previewPaint !== employer()?.fit.livery)) {
				const company = employer();
				if (company) {
					model?.dispose();
					previewFrame = deck.index();
					previewPaint = company.fit.livery;
					model = showroom(renderer, chassis[previewFrame] ?? company.fit.frame, company.fit.guns, previewPaint);
				}
			}
			model?.draw(now / 1000);
			if (live() && sim && view) {
				if (drop > 0) {
					drop = Math.max(0, drop - dt * 0.72);
					input.read();
					if (!drop) {
						audio.play('radio');
						input.rumble(0.9, 225);
					}
				} else if (sim.status === 'active') {
					stepSim(sim, input.read(), dt);
					settle(sim);
					for (const e of sim.events) react(e, sim);
					const player = sim.player;
					const threats = sim.units.filter((u) => u.team === 'hostile' && u.hp > 0 && distance(u, player) < 235);
					audio.update(Math.min(1, threats.length * 0.25 + sim.heat / 200), Math.abs(sim.player.speed) / frames[sim.loadout.frame].speed, sim);
				} else finish += dt;
				view.draw(dt, drop, finish);
				panel.draw(
					sim,
					view.camera,
					input.device(),
					dt,
					drop,
					mode === 'training' || (mode === 'story' && save.index === 0) || employer()?.wins === 0,
					site.sky === 'storm',
					finish
				);
				if (finish > 0.98) open('report');
			}
		}
		raf = requestAnimationFrame(tick);
	};
	for (let i = 0; i < 54; i++) {
		const spark = document.createElement('b');
		spark.style.cssText =
			'width:' +
			(2 + (i % 4)) +
			'px;height:2px;left:' +
			((i * 37) % 100) +
			'%;top:' +
			((i * 83) % 118) +
			'%;animation-delay:-' +
			i * 0.77 +
			's';
		root.querySelector('#embers')?.append(spark);
	}
	window.addEventListener('resize', resize, { signal });
	document.addEventListener(
		'fullscreenchange',
		() => {
			fullscreenNotice = '';
			resize();
			refresh();
		},
		{ signal }
	);
	const error = root.querySelector('#error');
	world.addEventListener(
		'webglcontextlost',
		function (e) {
			e.preventDefault();
			contextLost = true;
			if (live()) change('pause');
			if (error instanceof HTMLElement) {
				error.hidden = false;
				error.textContent = 'Graphics interrupted. Waiting for restore…';
			}
		},
		{ signal }
	);
	world.addEventListener(
		'webglcontextrestored',
		function () {
			contextLost = false;
			if (error instanceof HTMLElement) error.hidden = true;
			resize();
			refresh();
		},
		{ signal }
	);
	open('title');
	raf = requestAnimationFrame(tick);
	return function () {
		cancelAnimationFrame(raf);
		life.abort();
		audio.dispose();
		office.dispose();
		release();
		model?.dispose();
		renderer.dispose();
		if (document.pointerLockElement === root) document.exitPointerLock();
	};
};
void mountGame('game', start);
