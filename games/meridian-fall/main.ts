import ECSpresso from 'ecspresso';
import { render } from 'lit-html';
import { mountGame } from '../../shared/lifecycle';
import { createAudio } from './audio';
import { advance } from './campaign';
import { stepCombat } from './combat';
import { hud } from './hud';
import { bind } from './input';
import { createMenu } from './menu';
import { Game } from './state';
import { createView } from './view';

const start = async function (root: HTMLElement) {
	const canvas = root.querySelector('canvas');
	const ui = root.querySelector<HTMLElement>('#ui');
	if (!canvas || !ui) throw new Error('Missing display');
	const life = new AbortController();
	const view = createView(canvas);
	const audio = createAudio();
	const game = new Game();
	const menu = createMenu(game, audio, view.effects.clear);
	const controls = bind(game, root, life.signal, menu.action, audio.unlock);
	const world = ECSpresso.create().withResource('bridge', game).withFixedTimestep(1 / 60).build();
	world.addSystem('bridge controls').inPhase('preUpdate').setProcess(({ dt }) => controls.poll(dt));
	world.addSystem('fleet engagement').inPhase('fixedUpdate').withResources(['bridge']).setProcess(function ({ dt, resources: { bridge } }) {
		const sortie = bridge.sortie;
		if (!sortie || bridge.page !== 'battle') return;
		const b = sortie.battle;
		b.time += dt;
		if (sortie.ended !== null) {
			if (b.time - sortie.ended > 1.55) {
				audio.cue(sortie.outcome === 'victory' ? 'victory' : 'defeat');
				bridge.show('result');
			}
			return;
		}
		const id = b.player;
		stepCombat(b, bridge.input, dt);
		controls.consumed();
		bridge.input.ability = false;
		if (b.events.length) {
			for (const event of b.events) {
				if (event.kind !== 'disabled' || event.target !== bridge.target?.id || !bridge.target?.hp) continue;
				sortie.message = bridge.target.name + ' · ' + event.system + ' disabled';
				sortie.expires = b.time + 2;
			}
			view.effects.emit(b);
			audio.events(b);
			b.events.length = 0;
		}
		advance(sortie);
		if (b.player !== id) {
			sortie.message = 'Command transferred  /  ' + bridge.player?.name;
			sortie.expires = b.time + 4;
		}
		if (sortie.outcome === 'victory' && bridge.isStory) {
			bridge.recordVictory();
		} else if (sortie.mission.goal === 'survival' && bridge.prefs.record < sortie.wave) {
			bridge.prefs.record = sortie.wave;
			bridge.save();
		}
	});
	let previous = '';
	world.addSystem('bridge displays').inPhase('render').withResources(['bridge']).setProcess(function ({ dt, resources: { bridge } }) {
		audio.update(bridge);
		view.render(bridge, dt);
		const battle = bridge.page === 'battle';
		render(battle ? hud(bridge, view) : menu.menu(), ui);
		const focus = bridge.page + bridge.row;
		if (focus !== previous && !battle) {
			const section = ui.querySelector('section');
			if (section && !previous.startsWith(bridge.page)) section.scrollTop = 0;
			if (bridge.device !== 'touch') ui.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
		}
		previous = focus;
	});
	await world.initialize();
	ui.replaceChildren();
	let last = performance.now(), frame = 0;
	const tick = function (now: number) {
		world.update(Math.max(0, Math.min((now - last) / 1000, .12)));
		last = now;
		frame = requestAnimationFrame(tick);
	};
	frame = requestAnimationFrame(tick);
	return async function () {
		cancelAnimationFrame(frame);
		life.abort();
		audio.dispose();
		view.dispose();
		await world.dispose();
	};
};
void mountGame('game', start);
