import { createGamepadReader } from '../../../shared/input';
import { isCountry, type Country } from './geography';
import type { Point } from './map';
import type { Device } from './panel';

const keys = new Map(Object.entries({
	ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
	KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', KeyQ: 'previous', KeyE: 'next',
	KeyM: 'move', KeyF: 'build', KeyU: 'undo', KeyH: 'help', KeyL: 'history', KeyI: 'index',
	Space: 'end', Enter: 'confirm', Escape: 'back', Equal: 'in', Minus: 'out', Digit0: 'center',
}));
const buttons = [
	'confirm', 'cancel', 'move', 'end', 'previous', 'next', 'out', 'in',
	'history', 'orders', 'center', 'help', 'up', 'down', 'left', 'right',
];

interface Controls {
	action: (action: string) => void;
	select: (id: Country) => void;
	device: (device: Device) => void;
	pan: (x: number, y: number) => void;
	zoom: (amount: number, anchor: Point) => void;
}

export const bindInputs = function (root: HTMLElement, surface: HTMLElement, controls: Controls) {
	const events = new AbortController();
	const { signal } = events;
	const readGamepads = createGamepadReader(signal);
	const pointers = new Map<number, Point>();
	let tap: { start: Point; id: Country } | undefined;
	let tabbing = false;
	const release = function () {
		pointers.clear();
		tap = undefined;
	};
	const leaveTabNavigation = function () {
		tabbing = false;
		const active = document.activeElement;
		if (active instanceof HTMLElement && root.contains(active) && active.closest('aside, .overlay')) active.blur();
	};
	const point = function (event: MouseEvent) {
		const rect = surface.getBoundingClientRect();
		return { x: event.clientX - rect.left, y: event.clientY - rect.top };
	};

	root.addEventListener('pointerdown', event => {
		tabbing = false;
		if (event.target instanceof Node && !surface.contains(event.target)) release();
		controls.device(event.pointerType === 'touch' ? 'touch' : 'keys');
	}, { capture: true, signal });
	// A touch becomes a browser activation on release, after pointerdown.
	root.addEventListener('pointerup', event => {
		if (event.pointerType === 'touch') controls.device('touch');
	}, { capture: true, signal });
	root.addEventListener('click', event => {
		if (!(event.target instanceof Element)) return;
		const button = event.target.closest('button');
		const id = button?.dataset['country'];
		const action = button?.dataset['action'];
		if (id && isCountry(id)) controls.select(id);
		if (action) controls.action(action);
	}, { signal });

	surface.addEventListener('pointerdown', event => {
		if (event.button !== 0 || !(event.target instanceof Element)) return;
		surface.setPointerCapture(event.pointerId);
		const start = point(event);
		pointers.set(event.pointerId, start);
		const id = event.target.closest('[data-id]')?.getAttribute('data-id');
		tap = pointers.size === 1 && id && isCountry(id) ? { start, id } : undefined;
	}, { signal });

	surface.addEventListener('pointermove', event => {
		const old = pointers.get(event.pointerId);
		if (!old) return;
		const pos = point(event);
		if (tap && Math.hypot(pos.x - tap.start.x, pos.y - tap.start.y) < 6) return;
		tap = undefined;
		pointers.set(event.pointerId, pos);
		const other = Array.from(pointers.values()).find(p => p !== pos);
		if (!other) {
			controls.pan(old.x - pos.x, old.y - pos.y);
			return;
		}
		const distance = Math.hypot(old.x - other.x, old.y - other.y);
		if (distance > 4) controls.zoom(Math.hypot(pos.x - other.x, pos.y - other.y) / distance, other);
	}, { signal });
	surface.addEventListener('pointerup', event => {
		if (pointers.delete(event.pointerId) && tap) controls.select(tap.id);
		tap = undefined;
	}, { signal });
	const cancel = function (event: PointerEvent) {
		if (pointers.delete(event.pointerId)) tap = undefined;
	};
	surface.addEventListener('lostpointercapture', cancel, { signal });
	surface.addEventListener('pointercancel', cancel, { signal });
	surface.addEventListener('wheel', event => {
		event.preventDefault();
		controls.zoom(Math.exp(-Math.sign(event.deltaY) * 0.2), point(event));
	}, { passive: false, signal });

	window.addEventListener('keydown', event => {
		if (event.altKey || event.ctrlKey || event.metaKey) return;
		if (event.code === 'Tab') {
			tabbing = true;
			controls.device('keys');
			return;
		}
		const action = keys.get(event.code);
		if (!action) return;
		if (tabbing && (action === 'confirm' || action === 'end') && event.target instanceof HTMLElement
			&& event.target.matches('button, a')) {
			event.preventDefault();
			if (!event.repeat) event.target.click();
			return;
		}
		leaveTabNavigation();
		event.preventDefault();
		if (event.repeat && !['up', 'down', 'left', 'right'].includes(action)) return;
		release();
		controls.device('keys');
		controls.action(action);
	}, { signal });

	const held = new Map<string, number>();
	let frame = 0;
	let owner: number | undefined;
	let neutralRequired = false;
	const interrupt = function () {
		release();
		held.clear();
		neutralRequired ||= owner !== undefined;
	};
	window.addEventListener('blur', interrupt, { signal });
	window.addEventListener('gamepaddisconnected', event => {
		if (event.gamepad.index === owner) {
			interrupt();
			owner = undefined;
		}
	}, { signal });
	document.addEventListener('visibilitychange', interrupt, { signal });
	const readPad = function (now: number) {
		frame = requestAnimationFrame(readPad);
		if (document.hidden || !document.hasFocus()) return;
		const pads = readGamepads();
		const pad = owner === undefined ? pads.find(p => p?.connected && (
			p.buttons.some(b => b.pressed) || p.axes.slice(0, 2).some(axis => Math.abs(axis) >= 0.55)
		)) ?? pads.find(p => p?.connected) : pads[owner];
		if (!pad?.connected) {
			if (owner !== undefined) interrupt();
			owner = undefined;
			return;
		}
		const x = pad.axes[0] ?? 0;
		const y = pad.axes[1] ?? 0;
		const stick = Math.max(Math.abs(x), Math.abs(y)) < 0.55 ? '' :
			Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
		if (neutralRequired) {
			if (!stick && !pad.buttons.some(button => button.pressed)) neutralRequired = false;
			return;
		}
		// Only dispatch one new action per frame. A chord must not confirm
		// one screen and issue orders on the next.
		let pressed: string | undefined;
		buttons.forEach(function (action, index) {
			const repeat = held.get(action);
			if (!pad.buttons[index]?.pressed && stick !== action) held.delete(action);
			else if (repeat === undefined || now >= repeat) {
				held.set(action, index >= 12 ? now + (repeat ? 160 : 360) : Infinity);
				pressed ??= action;
			}
		});
		if (!pressed) return;
		owner = pad.index;
		leaveTabNavigation();
		release();
		controls.device('pad');
		controls.action(pressed);
	};
	frame = requestAnimationFrame(readPad);

	return function () {
		events.abort();
		cancelAnimationFrame(frame);
	};
};
