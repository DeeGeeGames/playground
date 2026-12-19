import { Game } from './game';
import { update } from './ui';

const canvas = document.querySelector('canvas');
const ui = document.getElementById('ui');
const backdrop = document.getElementById('backdrop');
const home = document.getElementById('home');
if (!(home instanceof HTMLImageElement)) throw new Error('Missing gate');
home.src = './art/home.webp';
home.hidden = false;
if (!canvas || !ui || !(backdrop instanceof HTMLImageElement)) throw new Error('Missing Moonforge stage');

const game = new Game(canvas);
let last = performance.now();
let elapsed = 0;
let scene = '';
const frame = function(now: number) {
	const dt = Math.min(.08, (now - last) / 1000);
	last = now;
	game.input.poll(now);
	elapsed += dt;
	while (elapsed >= 1 / 120) {
		game.step(1 / 120);
		elapsed -= 1 / 120;
	}
	const next = game.battle?.stage ?? (game.workshop ? 'forge' : 'cover');
	if (scene !== next) {
		scene = next;
		document.body.className = scene === 'cover' || scene === 'forge' ? scene : 'arena';
		backdrop.src = './art/' + scene + '.webp';
	}
	document.body.classList.toggle('home', scene === 'castle' && Boolean(game.battle?.clear));
	if (document.body.dataset['page'] !== game.page) document.body.dataset['page'] = game.page;
	game.draw(dt);
	update(game, ui);
	requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
for (const file of ['logo', 'forge', 'training', 'woods', 'bridge', 'castle']) {
	const image = new Image();
	image.src = './art/' + file + '.webp';
}
