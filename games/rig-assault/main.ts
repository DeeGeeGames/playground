import { createAudio } from './audio';
import { Command } from './command';
import { createHud } from './hud';
import { createInput } from './input';
import { createMenu, options } from './menu';
import { musicCue } from './score';
import { createBattle } from './sim';
import { createView, type View } from './view';
import type { Setup } from './types';

const canvas = document.querySelector('#field');
const overlay = document.querySelector('#hud');
const panel = document.querySelector('#menu');
if (!(canvas instanceof HTMLCanvasElement && overlay instanceof HTMLCanvasElement && panel instanceof HTMLElement)) {
	throw new Error('Missing game surfaces');
}
const field = canvas;
const overlayCanvas = overlay;
const hud = createHud(overlay);
const audio = createAudio();
let command: Command | undefined;
let view: View | undefined;
const leave = function() {
	if (document.pointerLockElement) document.exitPointerLock();
	void command?.world.dispose();
	command = undefined;
	input.reset();
};
const resume = function() {
	input.reset();
	menu.hide();
	if (command?.pilot && input.device === 'keys') void overlayCanvas.requestPointerLock?.()?.catch(() => {});
};
const start = async function(setup: Setup) {
	leave();
	await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
	try {
		view ??= createView(field);
		const world = await createBattle(setup);
		command = new Command(world, audio.click);
		view.draw(command);
		menu.hide();
		input.reset();
		if (audio.locked && (options.volume || options.music) && input.device === 'pad') {
			command.say('Press a key or click for audio');
		}
	} catch (error) {
		console.error(error);
		leave();
		menu.open('failure');
	}
};
const menu = createMenu(panel, start, resume, leave, audio.click);
const input = createInput(overlay, menu, () => command, audio.unlock);
menu.open('title');

let last = performance.now();
const frame = function(now: number) {
	const dt = Math.max(0, Math.min(.15, (now - last) / 1000));
	last = now;
	input.update(dt);
	const c = command;
	const volume = options.volume / 10;
	if (c && view && !menu.active) {
		c.width = innerWidth;
		c.height = innerHeight;
		const b = c.battle;
		c.world.step(dt * c.rate);
		for (const e of b.effects) {
			if (e.type === 'capture') {
				const s = b.sectors.find(s => s.x === e.x && s.z === e.z);
				const next = b.sectors[b.stage];
				if (b.mode === 'Breakthrough' && e.team === 0 && next) c.say('+90s   /   Take ' + next.name);
				else if (s) c.say(s.name + (e.team ? ' lost' : ' secured'));
			}
			if (e.unit !== b.pilot) continue;
			if (e.type === 'impact' && e.target !== undefined) c.hitTime = b.time;
			if (e.type === 'kill') { c.kills++; c.say('Hostile destroyed'); }
		}
		const prior = b.pilot;
		c.reconcile(dt);
		if (prior !== b.pilot) input.reset();
		audio.update(b, c.paused ? 0 : volume, dt);
		view.draw(c);
		hud(c, input, view);
		b.effects.length = 0;
		if (b.winner !== null) {
			menu.result(b, c.kills, c.orders);
			leave();
		}
	} else audio.update(undefined, volume, dt);
	const intensity = !command ? 1 : menu.active ? .35 : command.paused && !command.planning ? .5 : .78;
	audio.music(musicCue(command, menu.outcome), options.music / 10 * .72 * intensity);
	requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
