import { readGamepads } from '../../../shared/input';
import { jump } from './travel';
import { locked, sectorOf, sectors, type Sector } from './sectors';
import { brand } from './brand';
import { journal, orders, radio } from './bridge';
import { alternative, beat, chapter, dispatch, ending, sign, lead, reveal, log, sweep } from './story';
import { activeFavor } from './livelihood';
import { html, render, svg } from 'lit-html';
import { WebGLRenderer } from 'three';
import { mountGame } from '../../../shared/lifecycle';
import { createAudio } from './audio';
import { createAway, briefing, gearOptions, type Mission } from './away';
import { brace, canBoard, defeat, enemies, enemy, fault, fire, shunt } from './combat';
import {
	dock,
	nested,
	leaveDockPage,
	type DockState,
	manifest,
	person,
	portrait,
	range,
	roster,
	tabs,
	type Choice,
	type Tab,
} from './dock';
import { boot, course, stop, type Screen } from './flight';
import { buildWorld, deed, dollars, flagship, hail, heading, logbook, settle, tow, train } from './frontier';
import { deckHud, helmHud, key, localSite, sightedSite } from './hud';
import { bind, preferences, type Command, type Device } from './input';
import { clamp, distance, faces, tell, type World, type Crew, type Ship, type Site } from './model';
import { openLogs } from './save';
import { view } from './view';

const start = async function (root: HTMLElement) {
	const canvas = root.querySelector('canvas'),
		ui = root.querySelector<HTMLElement>('#ui');
	if (!canvas || !ui) throw new Error('No bridge');
	const life = new AbortController(),
		signal = life.signal;
	const logs = openLogs();
	let slots = logs.list();
	const latest = function () {
		return slots
			.map((f, i) => ({ i, t: f?.world ? f.date : -1 }))
			.sort((a, b) => b.t - a.t)
			.find(f => f.t >= 0)?.i;
	};
	let abandon = false;
	let slot = latest() ?? 0,
		opening = true,
		gear = 0,
		mode: 'load' | 'new' | 'delete' = 'load',
		candidate = 0,
		fromTitle = 0;
	let state: DockState = {};
	const prefs = preferences();
	const w = buildWorld();
	if (slots[slot]?.world) Object.assign(w, slots[slot]?.world);
	let p = w.player,
		c = w.captain;
	const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false });
	const audio = createAudio();
	const { ecs, helm } = await boot(w, audio.cue, 'title').catch(function (error: unknown) {
		audio.dispose();
		renderer.dispose();
		throw error;
	});
	const createView = function () {
		try {
			return view(renderer, w);
		} catch (e) {
			audio.dispose();
			void ecs.dispose();
			renderer.dispose();
			throw e;
		}
	};
	let camera = createView();
	let device: Device = matchMedia('(pointer:coarse)').matches ? 'touch' : readGamepads().some(p => p?.connected) ? 'pad' : 'keys';
	let screen: Screen = 'title',
		tab: Tab = 'Jobs',
		index = 0;
	let busy = false,
		raf = 0,
		then = 0,
		stopping = false,
		lastSave = 0,
		storage = !slots.every(s => s?.unavailable);
	let tipRow = 0,
		tip = '',
		until = 0,
		focus = '',
		volume = 0.65;
	const volumeKey = 'experiments:sundown:v1:volume';
	try {
		const stored = localStorage.getItem(volumeKey);
		if (stored && Number(stored) >= 0 && Number(stored) <= 1) volume = Number(stored);
	} catch {
		// Volume and career logs are stored independently.
	}
	audio.volume(volume);
	let mission: Mission = 'planet',
		team: Crew[] = [],
		site: Site | undefined,
		prize: Ship | undefined;
	let away: ReturnType<typeof createAway> | undefined,
		over = 0;
	const k = function (pad: string, keys: string) {
		return key(device, pad, keys);
	};
	const checkpoint = function () {
		if (opening) return;
		storage = logs.save(w, slot);
		lastSave = w.time;
	};
	const notify = function (message: string) {
		tipRow = index;
		tip = message;
		until = performance.now() + 2700;
	};
	let portReturn = -1,
		chartReturn = -1,
		radioReturn = 0;
	const go = function (next: Screen, at = 0) {
		if (busy || stopping) return;
		if (next === 'radio' && screen !== 'journal') {
			chartReturn = screen === 'nav' ? index : -1;
			portReturn = screen === 'port' ? index : -1;
		}
		if (next === 'wire') audio.whistle();
		if (next === 'journal') radioReturn = index;
		busy = true;
		input.clear();
		abandon = false;
		tip = '';
		screen = next;
		index = at;
		focus = '';
		void ecs.setScreen(next, {}).finally(() => {
			busy = false;
		});
	};
	const title = function () {
		opening = true;
		slots = logs.list();
		storage = !slots.every(s => s?.unavailable);
		camera.center();
		audio.cancelCharge();
		go('title');
	};
	const enter = function (next: World, id: number, fresh = false) {
		slot = id;
		camera.dispose();
		Object.assign(w, next);
		c = w.captain;
		p = w.player;
		camera = createView();
		opening = false;
		team = [];
		prize = undefined;
		site = undefined;
		gear = 0;
		lastSave = w.time;
		go(fresh ? 'wire' : 'helm');
	};
	const resume = function (i: number) {
		const data = logs.readSlot(i);
		slots[i] = data;
		if (!data?.world) return notify('No readable log in that slot');
		storage = true;
		enter(data.world, i);
	};
	const begin = function (danger: number) {
		const next = buildWorld(Math.floor(Math.random() * 1e8), danger);
		next.nav = 5;
		reveal(next, 5);
		log(next, dispatch(next));
		enter(next, candidate, true);
		checkpoint();
	};
	const startNew = function () {
		const free = slots.findIndex(s => !s);
		if (slots.every(s => s?.unavailable)) {
			candidate = 0;
			return go('intro');
		}
		if (free < 0) {
			mode = 'new';
			return go('files');
		}
		candidate = free;
		go('intro');
	};
	const savePrefs = function () {
		try {
			localStorage.setItem('experiments:sundown:v1:sticks', JSON.stringify(prefs));
		} catch {
			notify('Controller settings apply this session');
		}
	};
	const flight = function () {
		go('helm');
	};
	const cross = function (sector: Sector) {
		const reason = jump(w, sector);
		if (reason) {
			audio.cue('deny');
			notify(reason);
			return false;
		}
		camera.dispose();
		camera = createView();
		audio.cue('jump');
		return true;
	};
	const travel = function (sector: Sector) {
		if (!cross(sector)) return;
		checkpoint();
		flight();
	};
	const plot = function (id: number) {
		if (sectorOf(id) !== w.story.sector && !cross(sectorOf(id))) return;
		reveal(w, id);
		course(w, id);
		camera.center();
		checkpoint();
		if (screen !== 'helm') flight();
	};
	const launch = function (id?: number) {
		camera.center();
		if (id !== undefined) {
			plot(id);
			return;
		}
		checkpoint();
		flight();
	};
	const lose = function () {
		if (p.hp) audio.cue('explode');
		tow(w);
		camera.center();
		checkpoint();
		go('lost');
	};
	const gather = function (kind: Mission) {
		mission = kind;
		team = c.crew
			.filter(h => h.hp > 0)
			.sort((a, b) => b.hp - a.hp)
			.slice(0, 3);
		if (!team.length) return kind === 'defense' ? lose() : notify('No fit hands · Visit a port infirmary');
		go('team');
	};
	let boardingHealth: number[] = [];
	const deploy = function () {
		if (!team.length) return notify('Pick at least one hand');
		boardingHealth = team.map(hand => hand.hp);
		away = createAway(mission, team, (prize ? 1 + prize.hull : (site?.risk ?? 1)) + Number(w.story.danger > 0), audio.cue, {
			siteId: site?.id ?? prize?.id ?? -1,
			choice: w.story.choice,
			gear,
			seed: w.story.seed + c.visits.length + c.jobs + c.kills,
		});
		audio.cancelCharge();
		over = 0;
		go('away');
	};
	const conclude = function (won: boolean) {
		const before = beat(w);
		const report = away?.info();
		away?.dispose();
		away = undefined;
		w.invasion = false;
		// A failed deployment keeps wounds, without exporting temporary field medicine.
		if (!won) for (const [i, h] of team.entries()) h.hp = Math.min(h.hp, boardingHealth[i] ?? h.hp);
		if (!won && mission === 'defense') return lose();
		if (won && mission === 'boarding' && prize) {
			train(team, 45);
			defeat(w, prize, true, audio.cue);
		} else if (won && mission === 'defense') {
			tell(w, 'Boarders repelled' + train(team, 75));
			p.brace = 3;
		} else if (won && site) {
			const repeat = c.visits.includes(site.id);
			if (!repeat) c.visits.push(site.id);
			settle(
				w,
				site.id,
				repeat ? 70 : 135 + site.risk * 65,
				mission === 'planet' ? 'Survey filed' : 'Evidence aboard',
				team,
			);
		} else tell(w, 'Squad pulled out · Treat the wounded at port');
		if (won && report?.report) {
			c.cash += report.bonus;
			for (const hand of team) hand.loyalty = clamp(hand.loyalty + report.loyalty, 0, 100);
			const detail =
				report.report +
				(report.bonus ? ' · +' + dollars(report.bonus) : report.loyalty ? ' · +' + report.loyalty + ' loyalty' : '');
			log(w, detail);
			tell(w, w.notice + ' · ' + detail, 7);
		}
		checkpoint();
		if (won && before !== beat(w)) go('wire');
		else flight();
	};
	const interact = function () {
		const mark = enemy(w);
		if (mark && canBoard(w, mark)) {
			prize = mark;
			site = undefined;
			return gather('boarding');
		}
		site = localSite(w);
		prize = undefined;
		if (!site) {
			if (w.pilot) {
				w.pilot = w.boost = false;
				return;
			}
			const offer = hail(w);
			if (offer) {
				c.contract = offer.job;
				w.nav = offer.dest.id;
				tell(w, 'Post aboard · Deliver to ' + offer.dest.name);
				audio.cue('select');
				checkpoint();
				return;
			}
			const sighted = sightedSite(w, camera);
			if (sighted) return plot(sighted.id);
			if (heading(w)) return plot(w.nav);
			return go('nav');
		}
		stop(w);
		p.speed = p.turn = p.lift = 0;
		if (site.kind !== 'port') return gather(site.kind === 'planet' ? 'planet' : 'wreck');
		c.port = site.id;
		const delivery = c.contract?.target === site.id && c.contract.type === 'freight';
		if (delivery) {
			settle(w, site.id, 0, 'Freight paid');
			audio.cue('pay');
		}
		w.nav = site.id;
		p.charge = p.salvo = 0;
		if (w.quiet > 5) p.shields.fill(p.cap);
		audio.cancelCharge();
		tab = 'Jobs';
		state = {};
		checkpoint();
		go('port');
		if (delivery) notify(w.notice);
	};
	const full = function () {
		const op = document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.();
		if (!op) return notify('Fullscreen unavailable');
		void op.catch(() => notify('Tap Fullscreen or press Enter for browser permission'));
	};
	const menuBack = function () {
		switch (screen) {
			case 'title':
				return;
			case 'confirm':
				return go('files', candidate);
			case 'files':
			case 'intro':
				return go('title', fromTitle);
			case 'wire':
				return flight();
			case 'radio':
				if (portReturn >= 0) return go('port', portReturn);
				return chartReturn >= 0 ? go('nav', chartReturn) : go('pause');
			case 'orders':
				return go('pause');
			case 'journal':
				return go('radio', radioReturn);
			case 'credits':
				return opening ? go('title', fromTitle) : flight();
			case 'settings':
				return opening ? go('title', fromTitle) : go('pause');
			case 'guide':
				return go('settings', opening ? 0 : 1);
			case 'port':
				if (nested(state)) {
					index = leaveDockPage(state);
					focus = '';
					return;
				}
				return launch();
			case 'team':
				return mission === 'defense' ? notify('Choose defenders') : flight();
			case 'lost':
			case 'deed':
				return flight();
			default:
				return go(away ? 'away' : 'helm');
		}
	};
	const stations = function () {
		const marks: (Site | Ship)[] = [
			...w.localSites.filter(
				d => !d.taken && (w.story.known.includes(d.id) || d.id === c.contract?.target || d.id === w.nav || d.id === lead(w)),
			),
			...w.ships.filter(
				s =>
					s.faction === 'raider' &&
					(w.story.known.includes(s.id) || s.id === w.nav || s.id === c.contract?.target || s.id === lead(w)),
			),
		];
		const top = function (id: number) {
			return id === c.contract?.target ? -3 : id === w.nav ? -2 : id === lead(w) ? -1 : 0;
		};
		return marks.sort((a, b) => top(a.id) - top(b.id) || distance(a, p) - distance(b, p));
	};
	const saveExit = function () {
		checkpoint();
		if (!storage) return notify('Cannot save · Use Leave without saving to quit');
		title();
	};
	const menu = function (): { label: string; title: string; items: Choice[] } {
		const close = { title: 'Back', run: menuBack };
		const recent = latest();
		const file = function (i: number) {
			const f = slots[i],
				data = f?.world;
			return data
				? data.player.name + ' · ' + dollars(data.captain.cash) + ' · ' + Math.floor(data.time / 60) + 'm'
				: f
					? 'Unreadable log'
					: 'Empty berth';
		};
		switch (screen) {
			case 'title':
				return {
					label: 'A frontier western',
					title: 'Sundown Run',
					items: [
						...(recent === undefined
							? []
							: [
									{
										title: 'Continue',
										value: 'Log ' + (recent + 1),
										detail: file(recent) + ' · ' + (slots[recent]?.world?.captain.jobs ?? 0) + ' jobs',
										run: () => resume(recent),
									},
								]),
						{ title: 'New game', detail: 'Take command of a mortgaged corvette on the Sundown frontier.', run: startNew },
						{
							title: 'Captain’s logs',
							detail: 'Load or manage three local careers.',
							run() {
								mode = 'load';
								go('files', recent ?? 0);
							},
						},
						{ title: 'Settings', detail: 'Controller, sound, fullscreen and flight school.', run: () => go('settings') },
						{ title: 'Credits', detail: 'The making of Sundown Run.', run: () => go('credits') },
					],
				};
			case 'files':
				return {
					label:
						'Local saves · ' +
						(mode === 'load' ? 'Choose a log' : mode === 'new' ? 'Choose a berth' : 'Choose a log to erase'),
					title: 'Captain’s logs',
					items: [
						...slots.map((f, i) => ({
							title: 'Log ' + (i + 1),
							value: file(i),
							detail: f?.world
								? chapter(f.world) + ' · ' + logbook(f.world)
								: f
									? f.unavailable ? 'Cannot read this log. Return to the title to retry.' : 'Damaged save. Replace or delete to reuse this berth.'
									: 'Open a new career here.',
							run() {
								candidate = i;
								if (f?.unavailable) return notify('Cannot read log · Return to title to retry');
								if (!f && mode === 'delete') return notify('Already empty');
								if (!f) return go('intro');
								if (mode === 'load') return resume(i);
								go('confirm');
							},
						})),
						...(['load', 'new', 'delete'] as const)
							.filter(v => v !== mode)
							.map(v => ({
								title: v === 'load' ? 'Load a log' : v === 'new' ? 'Replace a log' : 'Delete a log',
								run() {
									mode = v;
									index = 0;
								},
							})),
						close,
					],
				};
			case 'confirm':
				return {
					label: 'Log ' + (candidate + 1) + ' · ' + file(candidate),
					title: mode === 'delete' ? 'Erase this career?' : 'Replace this career?',
					items: [
						{ title: 'Keep this log', run: menuBack },
						{
							title: mode === 'delete' ? 'Erase permanently' : 'Start a new career',
							detail: 'Your old progress in this berth will be lost.',
							run() {
								if (mode === 'new') return go('intro');
								if (!logs.erase(candidate)) return notify(logs.changed(candidate) ? 'Log changed · Return to title to reload' : 'Could not erase log');
								slots = logs.list();
								mode = 'load';
								go('files', candidate);
							},
						},
					],
				};
			case 'intro':
				return {
					label: 'Copperhead · Log ' + (candidate + 1),
					title: 'A dead line rings',
					items: [
						{
							title: 'Answer the call',
							value: 'Frontier',
							detail: 'Standard pressure. June and Abel will talk you through your first flight.',
							run: () => begin(0),
						},
						{
							title: 'Answer the call',
							value: 'Outlaw',
							detail: 'Faster, heavier enemy fire and reinforced away sites. Same lien, thinner margins.',
							run: () => begin(1),
						},
						close,
					],
				};
			case 'credits':
				return {
					label: 'DeeGee Games · Sundown Run',
					title: 'Keep flying',
					items: [
						{
							title: opening ? 'Main menu' : 'Return to the frontier',
							detail: opening
								? 'A space western from DeeGee Games.'
								: 'Take black star warrants on the radio or finish your crew’s business.',
							run: menuBack,
						},
						{
							title: 'At the helm',
							detail: 'DeeGee Games · Game direction and production. Built with Three.js, ECSpresso and Lit.',
							run: menuBack,
						},
						{
							title: 'Type & lettering',
							detail: 'Barlow and Barlow Condensed by Jeremy Tribby, released under the SIL Open Font License.',
							run: menuBack,
						},
						...(!opening ? [{ title: 'Save & return to title', run: saveExit }] : []),
					],
				};
			case 'wire':
			case 'radio':
				return radio(w, screen === 'wire', {
					plot, notify, save: checkpoint, journal: () => go('journal'), resume: flight, back: menuBack, travel,
					answer(choice) {
						sign(w, choice);
						checkpoint();
						audio.cue('level');
						go('wire');
					},
				});
			case 'journal':
				return journal(w, menuBack);
			case 'orders':
				return orders(w, notify, menuBack);
			case 'port':
				return {
					label: 'Moored · ' + dollars(c.cash),
					title: site?.name ?? 'Port',
					items: dock(w, tab, notify, launch, state),
				};
			case 'nav':
				return {
					label: w.story.sector + ' · ' + (activeFavor(w)?.title ?? chapter(w)),
					title: 'Set course',
					items: stations().map(function (s) {
						const type = 'kind' in s ? s.kind : 'outlaw';
						return {
							title: (c.contract?.target === s.id ? '★ ' : s.id === lead(w) ? '◆ ' : '') + s.name,
							value: range(distance(p, s)),
							detail:
								type +
								' · ' +
								('kind' in s
									? s.story
									: s.id === flagship
										? 'Company flagship. Break her hold on the title. Brace against boarding pods.'
										: 'Live contact · ' + Math.ceil(s.hp) + ' armor'),
							run: () => {
								reveal(w, s.id);
								plot(s.id);
							},
						};
					}),
				};
			case 'team':
				return {
					label: 'Choose up to three · ' + team.length + '/3',
					title:
						mission === 'defense'
							? 'Boarders inside'
							: mission === 'boarding'
								? 'Take the bridge'
								: (site?.name ?? 'Away team'),
					items: [
						{
							title: 'Deploy squad',
							value: team.length + ' ready',
							detail: briefing(mission, site?.id ?? prize?.id ?? -1, w.story.choice),
							run: deploy,
						},
						{
							title: 'Field pack',
							value: gearOptions[gear]?.name ?? '',
							detail: gearOptions[gear]?.detail ?? '',
							run() {
								gear = (gear + 1) % gearOptions.length;
							},
						},
						...c.crew.map(h => ({
							title: roster(h),
							value: team.includes(h) ? '◆' : '◇',
							portrait: h.id,
							detail: person(h.id).role + ' · ' + faces[h.station],
							run() {
								if (!h.hp) return notify('Needs treatment');
								if (team.includes(h)) team = team.filter(a => a !== h);
								else if (team.length < 3) team.push(h);
								else notify('Stand down another hand first');
							},
						})),
						...(mission === 'defense' ? [{ title: 'Surrender', run: lose }] : []),
					],
				};
			case 'lost':
				return {
					label: 'Rescue tug · ' + dollars(c.cash),
					title: 'Under tow',
					items: [
						{
							title: 'Back to the helm',
							detail: 'Tug paid. Freight lost. Cargo webbing protects private goods. Hull patched. Crew shaken but alive.',
							run: flight,
						},
					],
				};
			case 'deed':
				return {
					label: 'Deed recorded · +$1,500',
					title: 'She’s yours',
					items: [
						{
							title: 'Roll credits',
							detail: 'The title is yours. The crew voted to stay. You can keep flying after the credits.',
							run: () => go('credits'),
						},
						{ title: 'Keep flying', detail: 'Take black star warrants from the radio.', run: flight },
					],
				};
			case 'guide':
				return {
					label: 'Flight school',
					title: 'Field notes',
					items: [
						{
							title: 'Fly the sector',
							detail:
								device === 'touch'
									? 'Drag the helm to turn and set speed. Drag space to look. Use the arrows to climb and dive.'
									: device === 'pad'
										? 'Left stick steers and sets throttle. Right stick looks. LB dives, RB climbs. R3 centers, B stops, L3 cruises.'
										: 'W/S set throttle, A/D steer. Q/E dive and climb. Drag or IJKL to look, Home to center. X stops. Shift cruises.',
							run: close.run,
						},
						{
							title: 'Working a claim',
							detail:
								'Look at a beacon to set course. Steer to take over. Collect cargo, take mail or dock. Follow the radio to earn your deed.',
							run: close.run,
						},
						{
							title: 'Fire a broadside',
							detail:
								'Track an outlaw. Put it abeam and hold Fire. Stay side-on through the windup. Switch to Arc Light to cut shields from any angle. Guns reload independently.',
							run: close.run,
						},
						{
							title: 'Watch your flanks',
							detail:
								'The radar points up your bow. Blue arcs protect each section. Change speed after the salvo warning. Brace on impact against tracking rounds and pods.',
							run: close.run,
						},
						{
							title: 'Manage the reactor',
							detail:
								'Route one pip at a time from the strongest other bank. Guns charge, reload and hit harder. Shields regenerate and sustain brace. Drive speeds up thrust and turns.',
							run: close.run,
						},
						{
							title: 'Follow the train',
							detail: 'Choose Radio on the chart or at port. Survey a planet to open Frostline. Board the Nightjar and choose a side for Cinder Crown. Jump after five quiet seconds.',
							run: close.run,
						},
						{
							title: 'Search the rim',
							detail:
								'In quiet space, press R3, Home or tap radar. A sweep charts nearby contacts. Recover ten cargo bonds for a payday.',
							run: close.run,
						},
						{
							title: 'Swat incoming fire',
							detail: 'Fire Briar as a seeker reaches your broadside. Rocks and stations break a shot. Brace before impact.',
							run: close.run,
						},
						{
							title: 'Bridge orders',
							detail:
								device === 'pad'
									? 'Menu pauses. A opens orders. LB opens radio. View opens options. X cycles guns, Y tracks. LT braces, RT fires.'
									: 'Pause, then use Orders to aim, repair, surge or maneuver. Open Radio to manage your deed.',
							run: close.run,
						},
						{
							title: 'Work & wages',
							detail:
								'Three minutes under way costs a watch of pay and stores. Refill at Market. Saint Agnes treats crew free.',
							run: close.run,
						},
						{
							title: 'Squad controls',
							detail:
								device === 'pad'
									? 'LS move. RT fire, A use. Y formation, X lead, LB / RB focus. LT uses gear.'
									: device === 'keys'
										? 'WASD move. F fire, Enter use. T formation, C lead, Q / E focus. R uses gear.'
										: 'Move with the stick. Hold Fire or Use. Cycle your leader, formation, target and gear with squad controls.',
							run: close.run,
						},
						{
							title: 'Board and defend',
							detail:
								'Close to 470 m with the enemy below 38% hull, or 70% with drive out. Brace pods. Wounds follow you home.',
							run: close.run,
						},
						close,
					],
				};
			case 'settings':
				return {
					label: opening ? 'Sundown Run' : 'Time stopped',
					title: 'Settings',
					items: [
						...(opening
							? []
							: [
									{
										title: away ? 'Resume mission' : 'Resume flight',
										detail: logbook(w),
										run: () => go(away ? 'away' : 'helm'),
									},
								]),
						{ title: 'Controls & guide', detail: 'Piloting, combat, crew and squad commands.', run: () => go('guide') },
						...(!opening && !away
							? [
									{
										title: 'Save & return to title',
										value: 'Log ' + (slot + 1),
										detail: 'Resume this exact flight, including live salvos and crew injuries.',
										run: saveExit,
									},
								]
							: []),
						...(!opening && !away && !storage
							? [
									{
										title: abandon ? 'Confirm exit without saving' : 'Leave without saving',
										detail: 'Unsaved progress will be lost. Select twice to confirm.',
										run() {
											if (abandon) return title();
											abandon = true;
										},
									},
								]
							: []),
						{
							title: 'Look speed',
							value: Math.round(prefs.sensitivity * 100) + '%',
							detail: 'Right stick camera sensitivity.',
							run() {
								prefs.sensitivity = prefs.sensitivity >= 2 ? 0.5 : prefs.sensitivity + 0.25;
								savePrefs();
							},
						},
						{
							title: 'Invert vertical look',
							value: prefs.invert ? 'On' : 'Off',
							run() {
								prefs.invert = !prefs.invert;
								savePrefs();
							},
						},
						{
							title: 'Stick dead zone',
							value: Math.round(prefs.deadzone * 100) + '%',
							detail: 'Increase if your ship moves with both sticks at rest.',
							run() {
								prefs.deadzone = prefs.deadzone >= 0.35 ? 0.1 : Math.round((prefs.deadzone + 0.05) * 100) / 100;
								savePrefs();
							},
						},
						...(!opening && !away
							? [
									{
										title: 'Flight tips',
										value: w.story.training === 255 ? 'Off' : 'On',
										run() {
											w.story.training = w.story.training === 255 ? 0 : 255;
										},
									},
								]
							: []),
						{
							title: 'Sound',
							value: Math.round(volume * 100) + '%',
							run() {
								volume = volume >= 1 ? 0 : Math.min(1, Math.round(volume * 10 + 1) / 10);
								audio.volume(volume);
								try {
									localStorage.setItem(volumeKey, String(volume));
								} catch {
									notify('Sound setting applies this session');
								}
							},
						},
						{ title: document.fullscreenElement ? 'Windowed' : 'Fullscreen', run: full },
						...(away
							? [
									{
										title: mission === 'defense' ? 'Surrender' : 'Recall squad',
										detail: 'Wounds stay with the crew. Extract to keep field treatment and rewards.',
										run: () => conclude(false),
									},
								]
							: []),
					],
				};
			default:
				return {
					label: 'Away team',
					title: 'Paused',
					items: [
						{ title: 'Resume', run: menuBack },
						{ title: 'Settings', run: () => go('settings') },
					],
				};
		}
	};
	const choose = function (i: number) {
		if (busy) return;
		const item = menu().items[i];
		if (!item) return;
		index = i;
		if (screen === 'title') fromTitle = i;
		const wasNested = nested(state);
		audio.cue('select');
		item.run();
		if (screen === 'port') {
			if (!wasNested && nested(state)) {
				index = 0;
				focus = '';
			}
			checkpoint();
		}
	};
	const switchTab = function (name: Tab) {
		state = {};
		tab = name;
		index = 0;
		focus = '';
		audio.cue('move');
	};
	const piloting = function () {
		return screen === 'helm' || (screen === 'pause' && !away);
	};
	const send = function (cmd: Command) {
		if (busy || ui.inert || !p.hp) return;
		if (piloting()) {
			switch (cmd) {
				case 'pause':
					return screen === 'helm' ? go('pause') : flight();
				case 'nav':
					if (screen === 'helm') {
						w.story.training |= 8;
						return go('nav');
					}
					return go('settings');
				case 'left':
				case 'right':
				case 'up':
				case 'down':
					shunt(w, cmd === 'left' ? 0 : cmd === 'up' ? 1 : cmd === 'right' ? 2 : 3);
					w.story.training |= 4;
					audio.cue('power');
					return;
				case 'track': {
					if (p.charge || p.salvo) {
						if (camera.tracking()) camera.center();
						else camera.track();
						return;
					}
					const contacts = enemies(w);
					if (!contacts.length) return notify('No raider within 2.6 km');
					if (!enemy(w)) p.target = contacts[0]?.id ?? -1;
					if (camera.tracking()) {
						const next = contacts[contacts.findIndex(s => s.id === p.target) + 1];
						if (!next) {
							camera.center();
							p.target = contacts[0]?.id ?? -1;
							return;
						}
						p.target = next.id;
					}
					camera.track();
					return;
				}
				case 'center':
					if (screen === 'helm' && w.quiet >= 5 && !w.pinned) {
						sweep(w);
						audio.cue('power');
						checkpoint();
					}
					return camera.center();
				case 'switch': {
					if (p.charge || p.salvo) return notify('Battery committed');
					p.weapon = c.fitted[(c.fitted.indexOf(p.weapon) + 1) % c.fitted.length] ?? 0;
					audio.cue('move');
					return;
				}
				case 'brace':
					if (!p.systems.hp[2]) return notify('Shield disabled · Send repair team');
					if (!w.power[1]) return notify('Route power to Shield');
					return brace(w, audio.cue);
				case 'fire':
					if (fault(w)) return notify(fault(w));
					return fire(w, audio.cue);
				case 'back':
					return screen === 'pause' ? flight() : stop(w);
				case 'boost':
					if (!c.life.fuel) return notify('Dry tanks · Impulse available · Refill at Market');
					if (!w.power[2]) return notify('Route power to Drive');
					w.pilot = false;
					w.boost = !w.boost;
					w.throttle = w.boost ? 1 : w.throttle;
					return;
				case 'sink':
					if (screen === 'pause') go('radio');
					return;
				case 'ok':
					if (screen === 'helm') interact();
					else go('orders');
					return;
				default:
					return;
			}
		}
		if (screen === 'away') {
			if (away?.info().result) return;
			if (cmd === 'pause' || cmd === 'back') go('pause');
			else if (cmd === 'switch' || cmd === 'track' || cmd === 'brace' || cmd === 'rise' || cmd === 'sink')
				away?.command(cmd);
			return;
		}
		if (screen === 'title' && cmd === 'pause') return choose(index);
		if ((screen === 'nav' || screen === 'port') && cmd === 'track') return go('radio');
		if (cmd === 'back' || cmd === 'pause' || (cmd === 'nav' && screen === 'nav')) return menuBack();
		if (cmd === 'ok') return screen === 'guide' ? menuBack() : choose(index);
		const direction = cmd === 'up' || cmd === 'left' || cmd === 'sink' ? -1 : 1;
		if (screen === 'port' && (cmd === 'left' || cmd === 'right' || cmd === 'rise' || cmd === 'sink')) {
			return switchTab(tabs[(tabs.indexOf(tab) + direction + tabs.length) % tabs.length] ?? 'Jobs');
		}
		if (cmd === 'down' || cmd === 'up' || cmd === 'left' || cmd === 'right') {
			abandon = false;
			const n = menu().items.length;
			index = (index + direction + n) % n;
			audio.cue('move');
		}
	};
	const interrupt = function () {
		if (p.hp && (screen === 'helm' || screen === 'away')) go('pause');
	};
	const input = bind(
		signal,
		() => (screen === 'helm' || screen === 'away' ? 'play' : piloting() ? 'orders' : 'menu'),
		send,
		d => {
			device = d;
		},
		(x, y) => {
			if (!away) camera.orbit(x, y);
		},
		audio.unlock,
		interrupt,
		prefs,
	);
	window.addEventListener(
		'pointermove',
		function (e) {
			if (e.pointerType === 'mouse' && screen === 'away') away?.aim(e.clientX / innerWidth, e.clientY / innerHeight);
		},
		{ signal },
	);
	const chart = function () {
		const list = stations();
		const x = function (n: number) {
			return 50 + n / 240;
		};
		return html`<div class="map">
			<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#070c18ae" stroke="#f3d29c66" stroke-width=".4"/>
				${[12, 24, 36].map(r => svg`<circle cx="50" cy="50" r=${r} fill="none" stroke="#d4bfa749" stroke-width=".25"/>`)}
				<path stroke="#eecc8366" stroke-width=".2" d="M4 50H96M50 4V96"/>
				<line x1=${x(p.x)} y1=${x(p.z)} x2=${x(list[index]?.x ?? p.x)} y2=${x(list[index]?.z ?? p.z)} stroke="#ffce73" stroke-width=".35" stroke-dasharray="1 1"/>
				<path transform="translate(${x(p.x)} ${x(p.z)}) rotate(${(p.yaw * 180) / Math.PI})" d="M0 -2.4 L1.6 1.5 L0 1 L-1.6 1.5Z" fill="#58ffef"/></svg>
			${list.map(
				(
					s,
					i,
				) => html`<button style="left:${x(s.x)}%;top:${x(s.z)}%" class="${'kind' in s ? s.kind : 'outlaw'} ${index === i ? 'lit' : ''}" @click=${() => choose(i)}
				@pointerenter=${(e: PointerEvent) => {
					if (e.pointerType === 'mouse') index = i;
				}}>${'kind' in s ? (s.kind === 'port' ? '✦' : s.kind === 'planet' ? '●' : s.kind === 'cache' ? '•' : '◇') : '▴'}</button>`,
			)}
		</div>`;
	};
	const telegram = function () {
		const line = dispatch(w);
		const speaker = line.startsWith('June · ') ? 0 : line.startsWith('Abel · ') ? 1 : undefined;
		return html`<div class="telegram">
			<div class="line">${sectors.map(s => html`<span class="${s === w.story.sector ? 'here' : locked(w, s) ? 'sealed' : 'open'}">${s}<b>${s === w.story.sector ? 'Here' : locked(w, s) ? 'Locked' : 'Open'}</b></span>`) }</div>
			<div class="speech">${speaker !== undefined ? portrait(speaker) : ''}<div>${line}</div></div>
			${alternative(w) ? html`<div class="other">${alternative(w)}</div>` : ''}
		</div>`;
	};
	const panelWarning = function () {
		if (!storage) return logs.changed(slot) ? 'Session only · Log changed elsewhere' : 'Session only · Save unavailable';
		return audio.locked() ? 'Tap or press a key for audio' : '';
	};
	const inlineTip = function () {
		return screen === 'radio' || screen === 'wire' || screen === 'settings' || screen === 'files' || screen === 'confirm';
	};
	const panel = function () {
		const page = menu(),
			list = page.items;
		const transmission = screen === 'radio' || screen === 'wire';
		index = Math.max(0, Math.min(index, list.length - 1));
		return html`<div class="overlay ${screen === 'orders' ? 'bridge' : screen}">
			${screen === 'nav' ? chart() : ''}
			${transmission ? html`<aside class="call"><small>Freight 09 &nbsp; / &nbsp; ${w.story.sector}</small>
				<strong>${page.label}</strong>${telegram()}</aside>` : ''}
			<section>${screen === 'title' ? html`${brand()}<small class="kicker"><i></i> A frontier western <i></i></small>` : html`<small>${page.label}${panelWarning() ? ' · ' + panelWarning() : ''}</small><h1>${page.title}</h1>`}
				${screen === 'intro' ? html`<div class="intro-copy">“June, it’s Ma. They cut the radio so I wired the whistle to the rail. Get the survey key at Red Bluff. Three towns’ worth of water on this train and I can’t stop it.”</div>` : ''}
				${screen === 'deed' ? html`<div class="intro-copy">${ending(w)}<br>${c.jobs} ${c.jobs === 1 ? 'job' : 'jobs'} · ${c.kills} ${c.kills === 1 ? 'ship' : 'ships'} taken · ${w.story.rescues} ${w.story.rescues === 1 ? 'freighter' : 'freighters'} saved</div>` : ''}
				${screen === 'credits' ? html`<div class="intro-copy">For the ones who keep the engines running long after the last train leaves.</div>` : ''}
				${screen === 'port' ? html`<nav>${k('LB', 'Q')}${tabs.map(t => html`<button class=${tab === t ? 'chosen' : ''} @click=${() => switchTab(t)}>${t}</button>`)}${k('RB', 'E')}</nav>` : ''}
				${screen === 'port' || screen === 'nav' ? manifest(w) : ''}
				<div class="list">${list.map(
					(row, i) => html`<button class="row ${i === index ? 'chosen' : ''}"
					@pointermove=${(e: PointerEvent) => {
						if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) index = i;
					}}
					@click=${() => {
						if (
							device === 'touch' &&
							index !== i &&
							(screen === 'port' ||
								screen === 'guide' ||
								screen === 'nav' ||
								screen === 'journal' ||
								screen === 'radio' ||
								screen === 'wire' ||
								screen === 'team' ||
								screen === 'orders')
						) {
							index = i;
							audio.cue('move');
						} else if (screen !== 'guide' || i === list.length - 1) choose(i);
						else index = i;
					}}>${row.portrait !== undefined ? portrait(row.portrait) : ''}<span>${row.title}</span><b>${row.value}</b></button>`,
				)}</div>
				<div class="detail">${inlineTip() && tip && index === tipRow ? html`<b class="gold">${tip}</b>` : list[index]?.detail}</div>
				<footer>${screen === 'nav' || screen === 'port' ? html`<button @click=${() => go('radio')}>${k('Y', 'T')}Radio</button>` : ''}${screen === 'guide' ? '' : html`<button @click=${() => choose(index)}>${k('A', 'Enter')}Select</button>`} ${screen === 'title' ? '' : html`<button @click=${menuBack}>${k('B', 'Esc')}${screen === 'wire' ? 'Fly' : screen === 'port' && !nested(state) ? 'Launch' : screen === 'team' && mission === 'defense' ? 'Defend' : 'Back'}</button>`}</footer>
			</section></div>`;
	};
	const paint = function () {
		root.dataset['device'] = device;
		root.dataset['screen'] = screen;
		const page = !p.hp
			? html`<div class="status danger">Hull breached · Abandon ship</div>`
			: piloting()
				? helmHud(w, camera, device, send, plot, screen === 'pause')
				: screen === 'away' && away
					? deckHud(away, team, device, send)
					: panel();
		render(
			html`${page}${tip && !inlineTip() ? html`<div class="toast">${tip}</div>` : ''}
			${(piloting() || screen === 'away' || screen === 'title') && panelWarning() ? html`<span class="warning">${panelWarning()}</span>` : ''}`,
			ui,
		);
		const id = screen + '-' + tab + index;
		if (focus !== id) {
			if (device !== 'touch' || index === 0 || !focus) ui.querySelector('.row.chosen')?.scrollIntoView({ block: 'nearest' });
			focus = id;
		}
	};
	window.addEventListener('resize', function () {
		focus = '';
	}, { signal });
	canvas.addEventListener(
		'webglcontextlost',
		function (e) {
			e.preventDefault();
			interrupt();
			ui.inert = true;
			camera.dispose();
			away?.dispose();
			notify('Signal lost · Waiting for graphics');
			paint();
		},
		{ signal },
	);
	canvas.addEventListener(
		'webglcontextrestored',
		function () {
			camera = createView();
			ui.inert = false;
			input.clear();
			notify('Signal restored');
		},
		{ signal },
	);
	let breakup = 0;
	let slow = 0,
		budget = 1570000;
	const update = function (now: number) {
		raf = requestAnimationFrame(update);
		if (ui.inert || document.hidden) return;
		const elapsed = (now - then) / 1000,
			dt = Math.min(0.12, elapsed);
		then = now;
		if (now > until) tip = '';
		const axes = input.poll(dt, now);
		Object.assign(helm, { yaw: axes.x, thrust: -axes.y, lift: axes.lift, fire: axes.firing });
		if (busy) return;
		if (screen === 'helm') {
			if (helm.thrust || w.pilot) w.story.training |= 1;
			if (helm.lift) w.story.training |= 2;
			if (helm.fire && p.charge) w.story.training |= 16;
		}
		const before = c.kills;
		const money = c.cash;
		ecs.update(dt);
		if (screen === 'helm') {
			if (!p.hp) {
				if (!breakup) {
					audio.cue('explode');
					w.pinned = false;
					w.shots = [];
					w.bursts = [{ x: p.x, y: p.y, z: p.z, size: p.size, age: 0, kind: 'kill' }];
				}
				breakup += dt;
				for (const b of w.bursts) b.age = breakup;
				if (breakup >= 1.55) {
					breakup = 0;
					w.bursts = [];
					lose();
				}
			} else if (w.invasion) {
				prize = w.ships.find(v => v.target === p.id);
				site = undefined;
				gather('defense');
			} else if (deed(w)) {
				checkpoint();
				go('deed');
			} else if (money !== c.cash || before !== c.kills || (w.quiet > 5 && w.time - lastSave >= 12)) checkpoint();
		}
		if (screen === 'away' && away) {
			const n = Math.ceil(dt * 60);
			for (let i = 0; i < n; i++) away.step(dt / n, axes.x, axes.y, axes.firing, axes.using);
			const result = away.info().result;
			if (result && (over += dt) > 1) conclude(result === 'won');
		}
		audio.drive(screen === 'helm' ? p.speed : 0, screen === 'helm' ? w.spool : 0);
		audio.scene(
			opening
				? 'title'
				: screen === 'pause' ||
					  screen === 'settings' ||
					  screen === 'guide' ||
					  screen === 'nav' ||
					  screen === 'radio' ||
					  screen === 'wire' ||
					  screen === 'orders' ||
					  screen === 'journal'
					? 'pause'
					: away
						? 'away'
						: screen === 'lost'
							? 'loss'
							: screen === 'deed'
								? 'win'
								: screen === 'helm' && w.quiet < 5
									? 'battle'
									: 'chart',
		);
		const width = root.clientWidth,
			height = root.clientHeight;
		if (!width || !height) return;
		slow = elapsed > 0.049 ? slow + 1 : Math.max(0, slow - 1);
		if (slow > 12) {
			budget = Math.max(415000, budget * 0.7);
			slow = 0;
		}
		const dpr = Math.min(devicePixelRatio, Math.sqrt(budget / (width * height)), 1.8);
		const x = Math.round(width * dpr),
			y = Math.round(height * dpr);
		if (x !== canvas.width || y !== canvas.height) renderer.setSize(x, y, false);
		if (away) away.draw(renderer);
		else
			camera.draw(
				dt,
				screen === 'port' || opening || screen === 'deed' || screen === 'credits',
				opening || screen === 'deed' || screen === 'credits',
				screen === 'wire' || screen === 'radio',
			);
		paint();
	};
	ui.replaceChildren();
	raf = requestAnimationFrame(update);
	return async function () {
		stopping = true;
		cancelAnimationFrame(raf);
		life.abort();
		away?.dispose();
		camera.dispose();
		renderer.dispose();
		audio.dispose();
		render(null, ui);
		await ecs.dispose();
	};
};
void mountGame('game', start);
