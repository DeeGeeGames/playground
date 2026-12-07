import { mountGame } from '../../../shared/lifecycle';
import type { StopGame } from '../../../shared/lifecycle';
import { burrowPhase } from './burrows';
import { createSound } from './audio';
import { ARSENAL, BURROW, CLOCK, DEFAULT_SETUP, FIELD, WALL_OPTIONS, PRESSURE_OPTIONS, clamp, inFireRange } from './field';
import { createInput } from './input';
import type { InputMode, WeaponPress } from './input';
import { createGame } from './simulation';
import { createView } from './view';
import { drawOverview } from './overview';
import { nextUnlockCost } from './salvage';
import { wallOpenings } from './wall';

type Phase = 'ready' | 'active' | 'paused' | 'saved' | 'lost' | 'loading' | 'invalid';

const need = function <T extends HTMLElement>(id: string, kind: { new(): T }): T {
	const match = document.getElementById(id);
	if (match instanceof kind) return match;
	throw new Error(`Missing #${id}`);
};

const html = function (id: string) { return need(id, HTMLElement); };
const button = function (id: string) { return need(id, HTMLButtonElement); };
const canvas = need('view', HTMLCanvasElement);
const elements = {
	app: html('app'), field: html('field'), menu: html('menu'), menuKicker: html('menu-kicker'),
	menuTitle: html('menu-title'), menuCopy: html('menu-copy'), setup: html('setup'), menuKeys: html('menu-keys'),
	play: button('confirm'), restart: button('redeploy'), pause: button('pause'), audio: button('audio'),
	fullscreen: button('fullscreen'),
	wall: button('wall'), pressure: button('pressure'), wallValue: html('wall-value'), crowdValue: html('pressure-value'),
	wallKey: html('wall-key'), pressureKey: html('pressure-key'),
	hull: html('hull'), integrity: document.querySelector<HTMLElement>('.integrity'), time: html('clock'),
	hullMeter: html('hull-meter'), timeMeter: html('time-meter'), stage: html('stage'), contacts: html('contacts'),
	rocket: button('rocket'), bomb: button('bomb'), rocketKey: html('rocket-key'), bombKey: html('bomb-key'),
	fireButton: button('focus-fire'),
	fireMode: html('fire-mode'),
	burrowStatus: html('burrow-status'),
	salvage: html('salvage'), salvageCount: html('salvage-count'), salvageHint: html('salvage-hint'),
	rocketState: html('rocket-state'), bombState: html('bomb-state'),
	rocketMeter: html('rocket-meter'), bombMeter: html('bomb-meter'),
	legend: html('legend'), callout: html('combat-callout'),
	approachLabel: html('approach-label'), chokeLabel: html('choke-label'), liftLabel: html('lift-label'),
	overview: need('overview', HTMLCanvasElement), wallState: html('wall-state'),
};

const setText = function (element: HTMLElement, text: string) {
	if (element.textContent !== text) element.textContent = text;
};

const noView = function (message: string) {
	elements.app.dataset['phase'] = 'invalid';
	elements.menu.hidden = false;
	elements.setup.hidden = true;
	elements.play.hidden = true;
	elements.restart.hidden = true;
	elements.menuKeys.hidden = true;
	elements.pause.disabled = true;
	elements.rocket.disabled = true;
	elements.bomb.disabled = true;
	elements.fireButton.disabled = true;
	elements.fireMode.hidden = true;
	elements.burrowStatus.hidden = true;
	elements.salvage.hidden = true;
	elements.callout.hidden = true;
	setText(elements.menuKicker, 'UNABLE TO DEPLOY');
	setText(elements.menuTitle, 'Field unavailable');
	setText(elements.menuCopy, message);
};

const run = async function (): Promise<StopGame> {
	let view: ReturnType<typeof createView>;
	try {
		view = createView(canvas);
	} catch (error) {
		console.error(error);
		noView('This prototype needs WebGL 2. Try opening it in a current browser with graphics acceleration enabled.');
		return function () { /* No game resources were mounted. */ };
	}

	let game: Awaited<ReturnType<typeof createGame>>;
	try {
		game = await createGame(DEFAULT_SETUP);
	} catch (error) {
		view.dispose();
		throw error;
	}
	let frame = game.read();
	let selectedSetup = DEFAULT_SETUP;
	let runSetup = DEFAULT_SETUP;
	let phase: Phase = 'ready';
	let inputMode: InputMode = 'mouse';
	let dirty = true;
	let dead = false;
	let contextLost = false;
	let pauseReason = '';
	let liftTime = 0;
	let lastTime = 0;
	let loopId = 0;
	const lifecycle = new AbortController();
	const { signal } = lifecycle;
	const sound = createSound();
	let resizeObserver: ResizeObserver | undefined;
	let clearInput: (() => void) | undefined;
	let pendingLaunch: Promise<void> | undefined;
	const dispose = async function () {
		dead = true;
		lifecycle.abort();
		clearInput?.();
		cancelAnimationFrame(loopId);
		resizeObserver?.disconnect();
		view.dispose();
		await Promise.all([sound.dispose(), game.dispose(), pendingLaunch]);
	};
	try {
		const coarse = matchMedia('(pointer: coarse)');
		const { app, fullscreen } = elements;
		const syncFullscreen = function () {
			const label = document.fullscreenElement === app ? 'Exit fullscreen' : 'Enter fullscreen';
			fullscreen.title = label;
			fullscreen.setAttribute('aria-label', label);
			fullscreen.hidden = !document.fullscreenEnabled || typeof app.requestFullscreen !== 'function';
		};
		syncFullscreen();
		document.addEventListener('fullscreenchange', syncFullscreen, { signal });
		fullscreen.addEventListener('click', async function (event) {
			if (event.detail !== 0) fullscreen.blur();
			fullscreen.disabled = true;
			try {
				if (document.fullscreenElement === app) await document.exitFullscreen();
				else await app.requestFullscreen();
			} catch (error) {
				console.warn('Could not change fullscreen mode.', error);
			} finally {
				fullscreen.disabled = false;
			}
		}, { signal });
		app.addEventListener('contextmenu', function (event) {
			if (event instanceof PointerEvent && event.pointerType === 'touch') event.preventDefault();
		}, { signal });

		const setMenu = function () {
			const menuOpen = phase !== 'active';
			elements.app.dataset['phase'] = phase;
			elements.menu.hidden = !menuOpen;
			elements.setup.hidden = phase === 'loading' || phase === 'invalid';
			elements.play.hidden = phase === 'loading' || phase === 'invalid';
			elements.restart.hidden = phase !== 'paused';
			elements.pause.disabled = phase !== 'active' && phase !== 'paused';
			elements.pause.textContent = phase === 'paused' ? '▶' : 'Ⅱ';
			if (menuOpen) {
				elements.rocket.disabled = true;
				elements.bomb.disabled = true;
				elements.salvage.hidden = true;
			}
			elements.fireButton.disabled = phase !== 'active' || !frame.session.focus;
			elements.fireMode.hidden = phase !== 'active';
			elements.menuKeys.hidden = phase === 'loading' || phase === 'invalid';
			setText(elements.wallValue, selectedSetup.wall.label);
			setText(elements.crowdValue, selectedSetup.pressure.label);
			setText(elements.wallKey, inputMode === 'gamepad' ? 'D-PAD ←' : '↻');
			setText(elements.pressureKey, inputMode === 'gamepad' ? 'D-PAD →' : '↻');
			if (!menuOpen) return;
			if (phase === 'paused') {
				setText(elements.menuKicker, 'FIELD TRIAL // PAUSED');
				setText(elements.menuTitle, 'On hold');
				setText(elements.menuCopy, pauseReason || 'Resume this run, or redeploy to try a different wall strength or swarm pressure.');
				setText(elements.play, 'Resume');
				setText(elements.menuKeys, inputMode === 'gamepad' ? 'A / START RESUME   ·   Y REDEPLOY' : inputMode === 'mouse' ? 'ENTER RESUME   ·   R REDEPLOY' : 'FIELD CHANGES APPLY ON REDEPLOY');
			} else if (phase === 'saved' || phase === 'lost') {
				setText(elements.menuKicker, phase === 'saved' ? 'EVAC LIFT // CLEAR' : 'EVAC LIFT // LOST');
				setText(elements.menuTitle, phase === 'saved' ? 'Lift away' : 'Defense overrun');
				const { neutralized, leaked, bestPass } = frame.session;
				setText(elements.menuCopy, `${neutralized} stopped  ·  ${leaked} reached the lift  ·  ${bestPass} best bomb run`);
				setText(elements.play, 'Run it again');
				setText(elements.menuKeys, inputMode === 'gamepad' ? 'A / START REDEPLOY' : inputMode === 'mouse' ? 'ENTER / R REDEPLOY' : 'SAME FIELD SETTINGS REPLAY THE SAME SWARM');
			} else if (phase === 'loading') {
				setText(elements.menuKicker, 'FLOODGATE // SETUP');
				setText(elements.menuTitle, 'Deploying');
				setText(elements.menuCopy, 'Resetting the field.');
			} else if (phase === 'ready') {
				setText(elements.menuKicker, 'FLOODGATE // FIELD TRIAL');
				setText(elements.menuTitle, 'Hold the wall');
				setText(elements.menuCopy, 'Hold the floodgate until the lift departs. Focus your cannons on open burrows to collapse them, or let them feed the swarm. Fly over gold salvage caches from downed enemies to install rockets or a bomb run.');
				setText(elements.play, 'Deploy');
				setText(elements.menuKeys, inputMode === 'gamepad' ? 'A / START TO DEPLOY' : inputMode === 'mouse' ? 'ENTER TO DEPLOY   ·   PRESS A TO JOIN ON CONTROLLER' : 'LEFT PAD TO FLY   ·   TAP FIELD TO FOCUS');
			}
		};

		const renderLegend = function () {
			const bindings = inputMode === 'gamepad'
				? [['L STICK', 'fly'], ['R STICK', 'aim focus'], ['RT', 'select / clear'], ['START', 'pause']]
				: [['WASD / RMB', 'fly'], ['LMB', 'select / clear focus'], ['ESC', 'pause']];
			setText(elements.rocketKey, inputMode === 'gamepad' ? 'RB' : inputMode === 'mouse' ? 'Q' : '');
			setText(elements.bombKey, inputMode === 'gamepad' ? 'LB' : inputMode === 'mouse' ? 'SPACE' : '');
			elements.legend.replaceChildren(...bindings.map(([key, action]) => {
				const item = document.createElement('span');
				const badge = document.createElement('b');
				badge.textContent = key ?? '';
				item.append(badge, action ?? '');
				return item;
			}));
		};

		const modeChanged = function (mode: InputMode) {
			inputMode = mode;
			elements.app.dataset['input'] = inputMode;
			elements.app.classList.toggle('touch-ready', coarse.matches || inputMode === 'touch');
			dirty = true;
			renderLegend();
			setMenu();
		};

		const input = createInput({ canvas, movePad: html('move-pad') }, signal, modeChanged);
		clearInput = input.clear;
		coarse.addEventListener('change', () => modeChanged(inputMode), { signal });

		const setPhase = function (value: Phase) {
			phase = value;
			input.clear();
			game.discardPresses();
			dirty = true;
			setMenu();
		};

		const resume = function () {
			if (phase !== 'paused' || contextLost) return;
			pauseReason = '';
			setPhase('active');
		};

		const pause = function (reason = '') {
			if (phase !== 'active') return;
			pauseReason = reason;
			setPhase('paused');
		};

		const launch = async function () {
			if (phase === 'loading' || phase === 'invalid' || contextLost) return;
			sound.unlock();
			const reuse = phase === 'ready' && selectedSetup === runSetup;
			const chosen = selectedSetup;
			setPhase('loading');
			try {
				if (!reuse) {
					const previous = game;
					const next = await createGame(chosen);
					if (dead) {
						await next.dispose();
						return;
					}
					game = next;
					await previous.dispose();
				}
				if (dead) return;
				runSetup = chosen;
				frame = game.read();
				liftTime = 0;
				sound.reset();
				input.reset();
				pauseReason = '';
				updateHud();
				if (contextLost || document.hidden) {
					pauseReason = contextLost ? 'Graphics paused. Resume once your browser restores the view.' : 'The field paused while the browser was away.';
					setPhase('paused');
				} else setPhase('active');
			} catch (error) {
				console.error(error);
				setPhase('invalid');
				noView('Reload the page to reset the field.');
			}
		};

		const cycleWall = function () {
			if (phase === 'active' || phase === 'loading' || phase === 'invalid') return;
			const index = WALL_OPTIONS.indexOf(selectedSetup.wall);
			selectedSetup = { ...selectedSetup, wall: WALL_OPTIONS[(index + 1) % WALL_OPTIONS.length] ?? WALL_OPTIONS[0] };
			dirty = true;
			setMenu();
		};
		const cyclePressure = function () {
			if (phase === 'active' || phase === 'loading' || phase === 'invalid') return;
			const index = PRESSURE_OPTIONS.indexOf(selectedSetup.pressure);
			selectedSetup = { ...selectedSetup, pressure: PRESSURE_OPTIONS[(index + 1) % PRESSURE_OPTIONS.length] ?? PRESSURE_OPTIONS[0] };
			dirty = true;
			setMenu();
		};
		const redeploy = function () {
			pendingLaunch ??= launch().finally(() => { pendingLaunch = undefined; });
		};
		const confirm = function () {
			if (phase === 'paused') resume();
			else if (phase === 'ready' || phase === 'lost' || phase === 'saved') redeploy();
		};

		elements.play.addEventListener('click', () => { elements.play.blur(); confirm(); }, { signal });
		elements.restart.addEventListener('click', () => { elements.restart.blur(); redeploy(); }, { signal });
		elements.pause.addEventListener('click', () => { elements.pause.blur(); if (phase === 'paused') resume(); else pause(); }, { signal });
		elements.audio.addEventListener('click', () => {
			elements.audio.blur();
			elements.audio.dataset['off'] = String(sound.toggle());
		}, { signal });
		elements.wall.addEventListener('click', cycleWall, { signal });
		elements.pressure.addEventListener('click', cyclePressure, { signal });
		const weaponButton = function (element: HTMLButtonElement, kind: WeaponPress) {
			let pointer = '';
			element.addEventListener('pointerdown', (event) => { pointer = event.pointerType; }, { signal });
			element.addEventListener('click', () => {
				element.blur();
				if (phase === 'active' && !element.disabled) input.fire(kind, pointer);
				pointer = '';
			}, { signal });
		};
		weaponButton(elements.rocket, 'rocket');
		weaponButton(elements.bomb, 'bomb');
		elements.fireButton.addEventListener('click', function () {
			elements.fireButton.blur();
			input.clearFocus();
		}, { signal });

		window.addEventListener('pointerdown', sound.unlock, { signal, passive: true });
		window.addEventListener('keydown', sound.unlock, { signal });
		document.addEventListener('visibilitychange', () => {
			if (document.hidden) pause('The field paused while the browser was away.');
			lastTime = 0;
		}, { signal });
		canvas.addEventListener('webglcontextlost', (event) => {
			event.preventDefault();
			contextLost = true;
			pause('Graphics paused. Resume once your browser restores the view.');
		}, { signal });
		canvas.addEventListener('webglcontextrestored', () => { contextLost = false; dirty = true; }, { signal });
		resizeObserver = new ResizeObserver(() => { dirty = true; });
		resizeObserver.observe(elements.field);

		const clockLabel = function (seconds: number) {
			const display = Math.ceil(seconds);
			return `${Math.floor(display / 60)}:${String(display % 60).padStart(2, '0')}`;
		};
		const refreshWeapon = function (
			element: HTMLButtonElement, label: HTMLElement, meter: HTMLElement, kind: WeaponPress, busy: boolean,
		) {
			const { salvage, elapsed, rig } = frame.session;
			const unlocked = salvage.unlocked[kind];
			const cost = nextUnlockCost(salvage);
			const install = !unlocked && cost !== undefined && salvage.balance >= cost;
			const remaining = (kind === 'rocket' ? rig.rocketReady : rig.bombReady) - elapsed;
			element.disabled = phase !== 'active' || (!install && (!unlocked || remaining > 0));
			element.dataset['ready'] = String(unlocked && remaining <= 0);
			element.dataset['install'] = String(install);
			element.dataset['busy'] = String(busy);
			setText(label, install ? 'INSTALL' : !unlocked ? 'LOCKED'
				: busy ? 'PASS ACTIVE' : remaining > 0 ? `${remaining.toFixed(1)} s` : 'READY');
			meter.style.transform = `scaleX(${install ? 1 : unlocked ? clamp(1 - remaining / ARSENAL[kind].cooldown, 0, 1) : 0})`;
		};
		const updateHud = function () {
			const { session, enemies } = frame;
			const { elapsed, hull, focus, rig, burrows, salvage } = session;
			const focusActive = focus !== undefined && inFireRange(rig, focus);
			elements.fireButton.disabled = phase !== 'active' || !focus;
			elements.fireMode.dataset['focused'] = String(focusActive);
			setText(elements.fireMode, focusActive ? 'FOCUS FIRE' : focus ? 'AUTO / FOCUS OUT OF RANGE' : `AUTO FIRE / ${ARSENAL.fireRange} M`);
			setText(elements.time, clockLabel(CLOCK.duration - elapsed));
			setText(elements.hull, `${Math.ceil(hull)}%`);
			if (elements.integrity) elements.integrity.dataset['low'] = String(hull < 26);
			elements.timeMeter.style.transform = `scaleX(${elapsed / CLOCK.duration})`;
			elements.hullMeter.style.transform = `scaleX(${hull / CLOCK.baseHull})`;
			const warning = burrows.find((burrow) => burrowPhase(burrow, elapsed) === 'warning');
			const openBurrows = burrows.filter((burrow) => burrowPhase(burrow, elapsed) === 'open').length;
			const collapsed = burrows.find((burrow) => burrow.collapsedAt !== undefined && elapsed - burrow.collapsedAt < BURROW.collapseNotice);
			elements.burrowStatus.hidden = phase !== 'active' || (!warning && !collapsed && openBurrows === 0);
			elements.burrowStatus.dataset['state'] = collapsed ? 'collapsed' : warning ? 'warning' : 'open';
			const sector = warning && (warning.point.x < -25 ? 'WEST' : warning.point.x > 25 ? 'EAST' : 'CENTER');
			if (collapsed) setText(elements.burrowStatus, `BURROW ${collapsed.id} COLLAPSED`);
			else if (warning) setText(elements.burrowStatus, `BURROW ${warning.id} · ${sector} · ${Math.ceil(warning.opensAt - elapsed)} s`);
			else setText(elements.burrowStatus, openBurrows === 1 ? '1 BURROW OPEN' : `${openBurrows} BURROWS OPEN`);
			setText(elements.stage, warning ? 'SEISMIC ALERT' : openBurrows ? 'BURROWS OPEN' : 'SCANNING');
			setText(elements.contacts, String(enemies.length));
			const breaches = wallOpenings(session.wall).length;
			setText(elements.wallState, breaches ? `${breaches} BREACH${breaches === 1 ? '' : 'ES'}`
				: session.wall.sections.some(({ integrity }) => integrity < 1) ? 'WALL UNDER ATTACK' : 'WALL INTACT');
			const pass = session.rig.passEnd > elapsed;
			elements.callout.hidden = !pass || phase !== 'active';
			if (pass) setText(elements.callout, 'BOMB RUN / STEER');
			const cost = nextUnlockCost(salvage);
			elements.salvage.hidden = phase !== 'active' || cost === undefined;
			if (cost !== undefined) {
				const affordable = salvage.balance >= cost;
				elements.salvage.dataset['ready'] = String(affordable);
				setText(elements.salvageCount, `${salvage.balance} / ${cost}`);
				setText(elements.salvageHint, affordable ? 'INSTALL A WEAPON'
					: elapsed - salvage.collectedAt < 0.75 ? 'CACHE RECOVERED' : 'FLY OVER CACHES');
			}
			refreshWeapon(elements.rocket, elements.rocketState, elements.rocketMeter, 'rocket', false);
			refreshWeapon(elements.bomb, elements.bombState, elements.bombMeter, 'bomb', pass);
		};

		const positionNote = function (note: HTMLElement, x: number, y: number, z: number) {
			const point = view.project(x, y, z);
			note.hidden = point.left < 0 || point.left > elements.field.clientWidth || point.top < 0 || point.top > elements.field.clientHeight;
			if (note.hidden) return;
			const left = clamp(point.left, 4, Math.max(4, elements.field.clientWidth - note.offsetWidth - 4));
			const top = clamp(point.top, 4, Math.max(4, elements.field.clientHeight - note.offsetHeight - 4));
			note.style.translate = `${left.toFixed(1)}px ${top.toFixed(1)}px`;
		};
		const labels = function () {
			positionNote(elements.approachLabel, -10, 0, FIELD.far + 3);
			positionNote(elements.chokeLabel, -10, 5.1, 0);
			positionNote(elements.liftLabel, 11.7, 0, FIELD.liftZ);
		};

		const tick = function (now: number) {
			if (dead) return;
			const dt = lastTime ? clamp((now - lastTime) / 1000, 0, 0.1) : 0;
			lastTime = now;
			if (dirty && !contextLost) view.resize();
			const controls = input.sample(frame.session.rig, frame.session.focus, view.pointAt);
			const action = controls.menu;
			const live = phase === 'active' && !contextLost;
			if (action.disconnected && live) pause('Controller disconnected. Reconnect, or resume with mouse and keyboard or touch.');
			else if (action.pause) {
				if (live) pause();
				else confirm();
			} else if (action.redeploy && !live) {
				redeploy();
			} else if (action.confirm && !live) {
				confirm();
			} else {
				if (action.wall) cycleWall();
				if (action.pressure) cyclePressure();
				if (live && phase === 'active') {
					game.step(dt, controls.flight);
					frame = game.read();
					sound.consume(frame.session.effects);
					if (frame.session.outcome !== 'active') setPhase(frame.session.outcome);
				}
			}
			if (phase === 'active' || phase === 'saved' && liftTime < 3.7 || dirty) {
				if (phase === 'saved') liftTime += dt;
				if (!contextLost) {
					view.draw(frame, controls.waypoint, controls.cursor, phase === 'active', liftTime);
					drawOverview(elements.overview, frame, view.footprint());
					labels();
				}
				updateHud();
				dirty = false;
			}
			loopId = requestAnimationFrame(tick);
		};

		setMenu();
		loopId = requestAnimationFrame(tick);
	} catch (error) {
		await dispose();
		throw error;
	}
	return dispose;
};

const shutdown = await mountGame('app', async function () {
	try {
		return await run();
	} catch (error) {
		noView('Reload the page to reset the field.');
		throw error;
	}
});
if (import.meta.hot) import.meta.hot.dispose(shutdown);
