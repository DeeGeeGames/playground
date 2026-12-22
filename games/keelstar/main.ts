import ECSpresso from 'ecspresso';
import { chart, stars } from './chart';
import { bind } from './controls';
import { field } from './field';
import { Game } from './game';

const boot = async function () {
	const canvas = document.querySelector<HTMLCanvasElement>('#board');
	const root = document.querySelector<HTMLElement>('#ui');
	const container = document.querySelector('main');
	const ctx = canvas?.getContext('2d');
	if (!canvas || !ctx || !root || !container) throw Error('Unable to initialize chart');
	const game = new Game();
	const controls = bind(game, canvas, root);
	const world = ECSpresso.create().withResource('game', game).withResource('controls', controls).build();
	world
		.addSystem('Helm')
		.inPhase('preUpdate')
		.withResources(['controls'])
		.setProcess(({ resources, dt }) => resources.controls.poll(dt));
	world
		.addSystem('Campaign and tactics')
		.withResources(['game'])
		.setProcess(({ resources, dt }) => resources.game.update(dt));
	world
		.addSystem('Star chart')
		.inPhase('render')
		.withResources(['game', 'controls'])
		.setProcess(({ resources }) => {
			const { game, controls } = resources;
			const { s } = game;
			game.sound.update(s);
			if (s.dirty) controls.redraw();
			if (controls.layoutChanged) {
				controls.layoutChanged = false;
				container.classList.toggle('ground', s.battle?.theater === 'ground');
				const view = root.querySelector<HTMLElement>('#view');
				if (view) game.box = { x: view.offsetLeft, y: view.offsetTop, w: view.offsetWidth, h: view.offsetHeight };
			}
			const ratio = Math.min(devicePixelRatio, 2);
			const w = canvas.width / ratio,
				h = canvas.height / ratio;
			ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
			ctx.clearRect(0, 0, w, h);
			stars(ctx, s.time, w, h);
			if (s.battle) field(ctx, game.box, s);
			else chart(ctx, game.box, s);
		});
	const resize = function () {
		const ratio = Math.min(devicePixelRatio, 2);
		canvas.width = Math.floor(canvas.clientWidth * ratio);
		canvas.height = Math.floor(canvas.clientHeight * ratio);
		game.s.dirty = true;
		game.s.camera = { x: 0, y: 0, zoom: 1 };
		controls.clear();
	};
	new ResizeObserver(resize).observe(container);
	resize();
	await world.initialize();
	let previous = performance.now();
	const loop = function (now: number) {
		world.update(Math.max(0, Math.min(0.08, (now - previous) / 1000)));
		previous = now;
		requestAnimationFrame(loop);
	};
	requestAnimationFrame(loop);
};
void boot();
