import ECSpresso from 'ecspresso';
import { mountGame } from '../../shared/lifecycle';
import { Game } from './game';
import { heart, star, type Point } from './ink';
import { bind } from './input';
import { paintMenu } from './menu';
import { drawStage } from './stage';

interface Particle extends Point {
	vx: number; vy: number; life: number; size: number; heart: boolean;
}

void mountGame('menu', async function(root) {
	const canvas = document.querySelector('canvas');
	const c = canvas?.getContext('2d');
	if (!canvas || !c) throw new Error('Canvas unavailable');
	const controller = new AbortController();
	const game = new Game(function(p, count, hearts = false) {
		for (let i = 0; i < count; i++) {
			const a = Math.random() * Math.PI * 2;
			const speed = (50 + Math.random() * 360) * Math.min(1.4, game.layout.s);
			ecs.commands.spawn({ particle: {
				...p, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 110,
				life: .45 + Math.random() * .55, size: 4 + Math.random() * 14, heart: hearts,
			} });
		}
	});
	const poll = bind(canvas, root, game, controller.signal);
	const ecs = ECSpresso.create().withResource('game', game).withComponentTypes<{ particle: Particle }>().build();
	ecs.addSystem('input').inPhase('preUpdate').setProcess(function({ dt }) { poll(dt); });
	ecs.addSystem('activities').withResources(['game']).setProcess(function({ dt, resources }) {
		resources.game.tick(dt);
	});
	ecs.addSystem('confetti').withResources(['game']).setProcessEach(
		{ with: ['particle'], mutates: ['particle'] },
		function({ ecs, entity, dt, resources }) {
			if (resources.game.settings) return;
			const p = entity.components.particle;
			p.x += p.vx * dt;
			p.y += p.vy * dt;
			p.vy += 315 * dt;
			p.life -= dt;
			if (p.life <= 0) ecs.commands.removeEntity(entity.id);
		},
	);
	ecs.addSystem('show').inPhase('render').withResources(['game'])
		.addQuery('sparks', { with: ['particle'] }).runWhenEmpty()
		.setProcess(function({ resources: { game }, queries }) {
			const ratio = Math.min(2, devicePixelRatio);
			const width = Math.round(innerWidth * ratio);
			const height = Math.round(innerHeight * ratio);
			if (canvas.width !== width || canvas.height !== height) {
				canvas.width = width;
				canvas.height = height;
				game.change = true;
			}
			if (game.change) paintMenu(root, game);
			c.setTransform(ratio, 0, 0, ratio, 0, 0);
			c.clearRect(0, 0, innerWidth, innerHeight);
			drawStage(c, game);
			for (const { components: { particle: p } } of queries.sparks) {
				c.globalAlpha = Math.min(1, p.life * 2.6);
				if (p.heart) heart(c, p.x, p.y, p.size);
				else star(c, p.x, p.y, p.size, '#fff571', 1.2);
			}
			c.globalAlpha = 1;
		});
	await ecs.initialize();
	let previous = performance.now();
	let frame = 0;
	const animate = function(now: number) {
		ecs.update(Math.min(.05, Math.max(0, (now - previous) / 1000)));
		previous = now;
		frame = requestAnimationFrame(animate);
	};
	frame = requestAnimationFrame(animate);
	return function() {
		cancelAnimationFrame(frame);
		controller.abort();
		game.sound.dispose();
		return ecs.dispose();
	};
});
