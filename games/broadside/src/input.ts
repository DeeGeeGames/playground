import { fromPointer } from './field';
import { aimAt, type Point } from './simulation';

export type Mode = 'desktop' | 'touch' | 'pad';
export type Command = 'confirm' | 'broadside' | 'start' | 'pause' | 'restart' | 'mute' | 'fullscreen' | 'away';

const keys = new Map<string, Command>([
	['Enter', 'confirm'], ['Space', 'broadside'], ['KeyP', 'pause'], ['Escape', 'pause'],
	['KeyR', 'restart'], ['KeyM', 'mute'], ['KeyF', 'fullscreen'],
]);
const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);

export const bindInput = function (
	field: HTMLElement, signal: AbortSignal, command: (action: Command) => void,
	changeMode: (mode: Mode) => void, unlock: () => void,
) {
	let mode: Mode = matchMedia('(pointer: coarse)').matches ? 'touch' : 'desktop';
	changeMode(mode);
	const select = function (next: Mode) {
		if (mode === next) return;
		mode = next;
		changeMode(mode);
	};
	const down = new Set<string>();
	let aim: Point = { x: 0.55, y: 0.59 };
	let drag: number | undefined;
	const move = function (event: MouseEvent) {
		const rect = field.getBoundingClientRect();
		aim = fromPointer((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
	};
	window.addEventListener('pointerdown', function (event) {
		unlock();
		select(event.pointerType === 'touch' ? 'touch' : 'desktop');
	}, { signal });
	// A second mouse button during a drag emits mousedown but no pointerdown.
	field.addEventListener('mousedown', function (event) {
		if (event.button === 2) {
			move(event);
			command('broadside');
		}
	}, { signal });
	field.addEventListener('pointerdown', function (event) {
		if (drag === undefined && event.button === 0) {
			drag = event.pointerId;
			field.setPointerCapture(drag);
			move(event);
		}
	}, { signal });
	field.addEventListener('pointermove', function (event) {
		if (event.pointerId !== drag && event.pointerType !== 'mouse') return;
		select(event.pointerType === 'touch' ? 'touch' : 'desktop');
		move(event);
	}, { signal });
	field.addEventListener('lostpointercapture', function (event) {
		if (drag === event.pointerId) drag = undefined;
	}, { signal });
	field.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
	window.addEventListener('keydown', function (event) {
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		const action = keys.get(event.code);
		if (!action && !movement.has(event.code)) return;
		event.preventDefault();
		if (event.repeat) return;
		select('desktop');
		unlock();
		down.add(event.code);
		if (action) command(action);
	}, { signal });
	window.addEventListener('keyup', (event) => down.delete(event.code), { signal });
	const away = function () {
		down.clear();
		drag = undefined;
		command('away');
	};
	window.addEventListener('blur', away, { signal });
	window.addEventListener('pagehide', away, { signal });
	document.addEventListener('visibilitychange', function () {
		if (document.hidden) away();
	}, { signal });

	let held = new Set<number>();
	let connected = false;
	let padAllowed = true;
	const controller = function () {
		if (!padAllowed) return;
		try {
			return navigator.getGamepads?.().find((pad) => pad?.connected && pad.mapping === 'standard');
		} catch {
			// An embedding page may disable the Gamepad API through Permissions Policy.
			padAllowed = false;
			return;
		}
	};
	const poll = function (dt: number) {
		const pad = controller();
		if (!pad && connected && mode === 'pad') away();
		connected = Boolean(pad);
		const buttons = new Set<number>();
		pad?.buttons.forEach(function (button, index) {
			if (button.pressed) buttons.add(index);
		});
		const pressed = function (i: number) { return buttons.has(i) && !held.has(i); };
		const axis = function (i: number) {
			const v = pad?.axes[i] ?? 0;
			return Math.abs(v) < 0.18 ? 0 : Math.sign(v) * (Math.abs(v) - 0.18) / 0.82;
		};
		const padX = axis(0) || axis(2) || Number(buttons.has(15)) - Number(buttons.has(14));
		const padY = axis(1) || axis(3) || Number(buttons.has(13)) - Number(buttons.has(12));
		if (padX || padY || buttons.size) select('pad');
		if (buttons.size && [...buttons].some(pressed)) unlock();
		if (pressed(9)) command('start');
		else if (pressed(1)) command('pause');
		else if (pressed(0)) command('confirm');
		else if (pressed(7)) command('broadside');
		else if (pressed(3)) command('restart');
		else if (pressed(2)) command('mute');
		held = buttons;
		const key = function (letter: string, arrow: string) { return Number(down.has(letter) || down.has(arrow)); };
		const x = padX || key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft');
		const y = padY || key('KeyS', 'ArrowDown') - key('KeyW', 'ArrowUp');
		if (x || y) aim = aimAt(aim.x + x * 0.82 * dt, aim.y + y * 1.48 * dt);
		return aim;
	};
	return {
		poll,
		reset: function (point: Point) {
			down.clear();
			aim = point;
			drag = undefined;
		},
	};
};
