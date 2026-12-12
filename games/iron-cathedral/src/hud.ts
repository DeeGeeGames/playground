import { MathUtils, Vector3 } from 'three';
import { armor, duration, focusRadius, spreadHeight, spreadOffset, spreadRadius, type Game } from './simulation';
import { railLimit } from './sight';
import type { Input } from './input';

export const element = function (id: string) {
	const node = document.getElementById(id);
	if (!node) throw new Error('Missing #' + id);
	return node;
};
const text = function (node: HTMLElement, value: string) {
	if (node.textContent !== value) node.textContent = value;
};
const clock = function (seconds: number) {
	const left = Math.ceil(seconds);
	return Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
};
const hints = {
	mouse: ['Enter', 'R', 'Mouse to aim', 'Hold click to spread', 'A / D to move'],
	keyboard: ['Enter', 'R', 'Arrows to aim', 'Hold space to spread', 'A / D to move'],
	gamepad: ['A', 'Y', 'Right stick to aim', 'Hold RT to spread', 'Left stick to move'],
	touch: ['', '', 'Drag to aim', 'Tap mode to spread', 'Arrows to move'],
} as const;

export const createHud = function (game: Game) {
	const { battle, world, sight } = game;
	const app = element('app');
	const meter = element('meter');
	const health = element('health');
	const count = element('rigs');
	const kills = element('kills');
	const rigLabel = element('rig-label');
	const rail = element('location');
	const timer = element('clock');
	const warning = element('alert');
	const mode = element('mode');
	const pattern = element('pattern');
	const toggle = element('switch');
	const reticle = element('reticle');
	const markers = element('markers');
	const pips = battle.allies.map(function () {
		const marker = document.createElement('div');
		const fill = document.createElement('i');
		marker.className = 'marker';
		marker.append(fill);
		return { marker, fill };
	});
	markers.replaceChildren(...pips.map(pip => pip.marker));
	const showInput = function (input: Input) {
		app.dataset['input'] = input;
		const [confirm, restart, aim, spread, move] = hints[input];
		text(element('confirm'), confirm);
		text(element('restart-key'), restart);
		text(element('aim-hint'), aim);
		text(element('spread-hint'), spread);
		text(element('move-hint'), move);
	};
	const showScreen = function () {
		const screen = world.getCurrentScreen();
		const active = screen === 'playing';
		app.dataset['screen'] = screen ?? '';
		element('hud').hidden = !active;
		element('pause').hidden = !active;
		element('menu').hidden = active;
		element('back').hidden = active;
		element('retry').hidden = screen !== 'paused';
		element('logo').hidden = screen !== 'ready';
		if (active) return;
		const paused = screen === 'paused';
		if (!paused && screen !== 'result') return;
		const won = battle.outcome === 'won';
		text(element('headline'), paused ? 'Paused' : won ? 'Evacuation complete' : 'Reactor lost');
		text(element('mission'), paused ? 'Hold the breach' : won ? 'Breach held' : 'Overrun');
		const time = clock(duration - battle.time);
		const rigs = battle.rigs.filter(rig => rig.hull).length;
		text(element('copy'), paused
			? time + ' to evacuation. Cover rigs marked in red or catch the swarm as it turns toward the reactor.'
			: battle.kills.toLocaleString() + ' kills · ' + (won ? rigs + (rigs === 1 ? ' rig' : ' rigs') + ' standing · ' + Math.ceil(battle.integrity) + '% reactor' : time + ' short of evacuation'));
		text(element('action'), paused ? 'Resume' : 'Retry');
	};
	const point = new Vector3();
	const update = function () {
		const { time, integrity, spread, aim } = battle;
		const { camera } = sight;
		const left = duration - time;
		const live = battle.rigs.filter(rig => rig.hull).length;
		text(timer, clock(left));
		text(health, Math.ceil(integrity) + '%');
		text(count, String(live));
		text(rigLabel, live === 1 ? 'Rig' : 'Rigs');
		text(kills, battle.kills.toLocaleString());
		meter.style.transform = 'scaleX(' + integrity / 100 + ')';
		rail.style.marginLeft = (battle.angle / railLimit + 1) * 50 + '%';
		app.classList.toggle('critical', integrity < 25);
		timer.parentElement?.classList.toggle('urgent', left < 30);
		mode.classList.toggle('active', spread);
		text(pattern, spread ? 'Spread' : 'Focus');
		const input = app.dataset['input'];
		text(toggle, input === 'touch' ? 'Tap to switch' : input === 'gamepad' ? 'RT to spread' : 'Click or space');
		const scale = 50 / Math.tan(MathUtils.degToRad(camera.fov / 2));
		reticle.style.width = 'max(24px, ' + 2 * (spread ? spreadOffset + spreadRadius : focusRadius) * scale + 'vh)';
		reticle.style.height = 'max(24px, ' + 2 * scale * (spread ? spreadHeight : focusRadius) + 'vh)';
		reticle.style.left = (1 + aim.x) * 50 + '%';
		reticle.style.top = (1 - aim.y) * 50 + '%';
		reticle.classList.toggle('split', spread);
		reticle.classList.toggle('hit', time - battle.lastKill < 0.09);
		let alert = '';
		battle.allies.forEach(function (rig, index) {
			const pip = pips[index];
			if (!pip) return;
			const { fill, marker } = pip;
			const danger = rig.incoming >= 12 || time - rig.struck < 1.4;
			point.copy(rig.base);
			point.y += 5.85;
			point.project(camera);
			marker.hidden = !rig.hull || (!danger && rig.hull === armor) || Math.abs(point.x) > 1;
			if (!marker.hidden) {
				marker.style.left = (1 + point.x) * 50 + '%';
				marker.style.top = (1 - point.y) * 50 + '%';
				marker.classList.toggle('danger', danger);
				fill.style.transform = 'scaleX(' + rig.hull / armor + ')';
			}
			if (time - rig.fell < 2.1) {
				const sector = point.x < -0.19 ? 'Left' : point.x > 0.19 ? 'Right' : 'Center';
				alert = live === 1 ? 'Last rig standing' : sector + ' · Rig ' + String(index + 2).padStart(2, '0') + ' lost';
			}
		});
		text(warning, alert);
	};
	return { showScreen, showInput, update };
};
