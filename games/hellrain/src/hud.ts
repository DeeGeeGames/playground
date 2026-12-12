import { Vector2 } from 'three';
import { pass, route } from './flight';
import { element, type Mode } from './input';
import { delay, duration, recharge, traceLength, type Game } from './simulation';

const timeLeft = function (time: number) {
	const left = Math.max(0, Math.ceil(duration - time));
	return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
};

const drawMap = function (ctx: CanvasRenderingContext2D, game: Game) {
	const { ship, target, sweep, bursts, time } = game.battle;
	ctx.setTransform(2.5, 0, 0, 1.34, 168, 151);
	ctx.clearRect(-68, -120, 136, 200);
	ctx.fillStyle = '#70729644';
	ctx.beginPath();
	for (const s of [-1, 1]) {
		ctx.lineTo(54 * s, s * 79 + pass);
		ctx.lineTo(19 * s, pass);
		ctx.lineTo(54 * s, -s * 79 + pass);
	}
	ctx.fill();
	ctx.fillStyle = '#6af9ff';
	ctx.fillRect(-60, route, 120, 2);
	ctx.fillStyle = '#fa5637';
	for (const { components: { runner } } of game.enemies()) ctx.fillRect(runner.x, runner.z, 1.42, 2.17);
	ctx.fillStyle = '#f0adff';
	if (sweep) for (const p of sweep.points) ctx.fillRect(p.x - 1, p.z - 1, 2.4, 3.2);
	for (const b of bursts) if (b.kind === 'barrage' && time - b.time < 0.3) ctx.fillRect(b.x - 3, b.z - 4, 6, 8);
	ctx.fillStyle = '#fffce9';
	ctx.fillRect(target.x - 1.6, target.z - 2, 3.2, 4);
	ctx.fillStyle = '#7fffff';
	const z = ship.z;
	ctx.beginPath();
	ctx.moveTo(ship.x, z - 8);
	ctx.lineTo(ship.x - 5, z + 5);
	ctx.lineTo(ship.x, z + 2);
	ctx.lineTo(ship.x + 5, z + 5);
	ctx.fill();
};

const bindings = {
	mouse: ['WASD', 'Mouse', 'Shift', 'Hold click', 'Enter', 'R', 'Q', 'E', 'Hold LMB'],
	keyboard: ['WASD', 'Arrows', 'Shift', 'Hold space', 'Enter', 'R', 'Q', 'E', 'Space'],
	gamepad: ['LS', 'RS', 'LT', 'Hold RT', 'A', 'Y', 'RB', 'LB', 'Hold RT'],
	touch: ['Stick', 'Drag', 'Full tilt', 'Tap + drag', 'Tap', 'Tap', 'Tap', 'Tap', 'Tap'],
};
export const createHud = function (game: Game) {
	const { battle, sight, world } = game;
	const aim = new Vector2();
	const radar = element('map');
	if (!(radar instanceof HTMLCanvasElement)) throw new Error('Missing radar');
	const ctx = radar.getContext('2d');
	if (!ctx) throw new Error('Missing radar context');
	const reticle = element('reticle');
	const abilities = (['missile', 'bomb', 'barrage'] as const).map(function (id, index) {
		const key = element(id).querySelector('kbd');
		const meter = element(id).querySelector('i');
		if (!key || !meter) throw new Error('Missing weapon readout');
		return { id, key, meter, index };
	});
	let mode: Mode = 'mouse';
	const write = function (node: HTMLElement, value: string) {
		if (node.textContent !== value) node.textContent = value;
	};
	const select = function (input: Mode) {
		mode = input;
		element('app').dataset['input'] = mode;
		['fly', 'aim', 'boost', 'record', 'confirm', 'retry-key'].forEach(function (id, i) {
			write(element(id), bindings[mode][i] ?? '');
		});
	};
	const show = function () {
		const screen = world.getCurrentScreen() ?? 'ready';
		const playing = screen === 'playing';
		const result = screen === 'result';
		const paused = screen === 'paused';
		element('app').dataset['screen'] = screen;
		for (const id of ['menu', 'back']) element(id).hidden = playing;
		for (const id of ['hud', 'pause']) element(id).hidden = !playing;
		element('retry').hidden = !paused;
		element('logo').hidden = screen !== 'ready';
		write(element('title'), paused ? 'Paused' : result ? battle.outcome === 'won' ? 'Convoy clear' : 'Route lost' : '');
		write(element('action'), paused ? 'Resume' : result ? 'Fly again' : 'Launch');
		const stats = `${battle.kills.toLocaleString()} kills · ${Math.ceil(battle.integrity)}% route integrity`;
		write(element('summary'), result ? stats : paused ? `${timeLeft(battle.time)} to evac · ${stats}`
			: 'Cover the convoy for two minutes. Trace a path with your aim. Two seconds later, the barrage follows it.');
	};
	const update = function () {
		const { time, integrity, kills, target, sweep, danger, ship } = battle;
		write(element('clock'), timeLeft(time));
		write(element('kills'), kills.toLocaleString());
		write(element('health'), `${Math.ceil(integrity)}%`);
		element('integrity').style.width = `${integrity}%`;
		element('status').classList.toggle('damaged', time - battle.lastBreach < 0.45 || integrity < 30);
		sight.project(target, aim);
		reticle.style.left = `${50 + aim.x * 50}%`;
		reticle.style.top = `${50 - aim.y * 50}%`;
		reticle.classList.toggle('paint', sweep?.armed === Infinity);
		reticle.classList.toggle('hit', time - battle.lastKill < 0.12);
		write(element('alert'), danger > ship.z - 3 ? '↓ Fall back to the route'
			: time - battle.lastBreach < 0.72 ? 'Route under attack' : danger > route - 13 ? 'Breakthrough' : '');
		let message = '';
		if (sweep) {
			const seconds = sweep.armed + delay - time;
			message = sweep.armed === Infinity ? `Tracing · ${(traceLength + sweep.start - time).toFixed(1)}s`
				: seconds > 0 ? `Barrage in ${seconds.toFixed(1)}s` : 'Barrage striking';
		} else if (time < 6 && !battle.ready.barrage) {
			message = mode === 'touch' ? 'Tap Barrage, then drag to trace' : `${bindings[mode][3]} and sweep to trace`;
		}
		write(element('prompt'), message);
		for (const { id, key, meter, index } of abilities) {
			const remaining = Math.max(0, battle.ready[id] - time);
			meter.style.height = `${remaining / recharge[id] * 100}%`;
			write(key, remaining ? `${remaining.toFixed(1)}s` : bindings[mode][index + 6] ?? '');
		}
		drawMap(ctx, game);
	};
	return { show, select, update };
};
