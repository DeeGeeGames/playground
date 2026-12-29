import ECSpresso from 'ecspresso';
import { render } from 'lit-html';
import { mountGame } from '../../shared/lifecycle';
import { createAudio } from './audio';
import { step } from './combat';
import { hud } from './hud';
import { bind } from './input';
import { createMenu } from './menu';
import { profile } from './profile';
import { createView } from './view';

void mountGame('game', async function (root) {
	const canvas = root.querySelector('canvas'), ui = root.querySelector<HTMLElement>('#ui');
	if (!canvas || !ui) throw Error('Missing game display');
	const life = new AbortController();
	const view = createView(canvas), sound = createAudio(), pilot = profile();
	const { settings, setup } = pilot;
	const menu = createMenu(pilot, nav => sound.ui(nav ? 'nav' : 'select'), () => controls.clear());
	const controls = bind(root, life.signal, () => menu.page === 'battle', menu.action, sound.unlock);
	const board = root.querySelector<HTMLElement>('[data-touch="board"]');
	const world = ECSpresso.create().withResource('session', menu).withFixedTimestep(1 / 60).build();
	let lastFocus = '', lastScreen = '';
	world.addSystem('pilot input').inPhase('preUpdate').setProcess(({ dt }) => controls.poll(dt));
	world.addSystem('arena').inPhase('fixedUpdate').withResources(['session']).setProcess(function ({ dt, resources: { session } }) {
		const battle = session.battle;
		if (!battle || session.page !== 'battle') return;
		const live = !battle.outcome;
		step(battle, controls.input, dt, .4 + settings.sensitivity * .12, settings.invert);
		if (live && battle.outcome) session.record(battle);
		controls.consumed();
		for (const e of battle.events) {
			view.add(e);
			sound.event(e, battle);
		}
		battle.events.length = 0;
		if (battle.outcome && battle.finish > 1.25) {
			session.result();
			sound.ui(battle.outcome);
		}
	});
	world.addSystem('presentation').inPhase('render').withResources(['session']).setProcess(function ({ dt, resources: { session } }) {
		const { page, battle, row } = session;
		const live = page === 'battle' && battle;
		sound.update(page, settings.volume, settings.music);
		view.render(dt, battle, setup.frame, setup.map, page === 'setup', !!battle && !live);
		if (live && board) {
			const name = battle.player.suit ? 'Board' : 'Eject';
			if (board.textContent !== name) board.textContent = name;
		}
		render(live ? hud(battle, view, controls.device, settings.hints) : session.menu(controls.device, sound.suspended), ui);
		const focus = page + row;
		if (!live && focus !== lastFocus) {
			if (page !== lastScreen) {
				const section = ui.querySelector('section');
				if (section) section.scrollTop = 0;
			}
			if (controls.device !== 'touch') ui.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
		}
		lastFocus = focus;
		lastScreen = page;
	});
	canvas.addEventListener('webglcontextlost', function (e) {
		e.preventDefault();
		menu.action('pause');
		root.classList.add('lost');
	}, { signal: life.signal });
	canvas.addEventListener('webglcontextrestored', () => root.classList.remove('lost'), { signal: life.signal });
	await world.initialize();
	ui.replaceChildren();
	let last = performance.now(), handle = 0;
	const loop = function (time: number) {
		world.update(Math.max(0, Math.min(.1, (time - last) / 1000)));
		last = time;
		handle = requestAnimationFrame(loop);
	};
	handle = requestAnimationFrame(loop);
	return async function () {
		cancelAnimationFrame(handle);
		life.abort();
		sound.dispose();
		view.dispose();
		await world.dispose();
	};
});
