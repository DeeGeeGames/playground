import { MathUtils } from 'three';
import type { Game } from './state';

const menuKeys = new Map([
	['ArrowUp', 'up'], ['KeyW', 'up'], ['ArrowDown', 'down'], ['KeyS', 'down'],
	['ArrowLeft', 'left'], ['KeyA', 'left'], ['ArrowRight', 'right'], ['KeyD', 'right'],
	['Enter', 'accept'], ['NumpadEnter', 'accept'], ['Space', 'accept'], ['Escape', 'back'],
]);
const bridgeKeys = new Map([
	['KeyW', 'faster'], ['KeyS', 'slower'], ['ArrowUp', 'up'], ['ArrowDown', 'down'],
	['ArrowLeft', 'left'], ['KeyA', 'left'], ['ArrowRight', 'right'], ['KeyD', 'right'],
	['Space', 'fire'], ['KeyE', 'torpedo'], ['ShiftLeft', 'boost'], ['ShiftRight', 'boost'],
	['Tab', 'target'], ['KeyX', 'ability'], ['KeyF', 'transfer'], ['KeyQ', 'system'],
	['KeyR', 'order'], ['KeyZ', 'power'], ['KeyC', 'repair'], ['KeyT', 'auto'],
	['KeyV', 'camera'], ['KeyM', 'tactics'], ['Escape', 'pause'],
]);
const bridgeButtons = [
	'target', 'boost', 'ability', 'transfer', 'system', 'order', 'torpedo', 'fire',
	'tactics', 'pause', 'auto', 'camera', 'faster', 'slower', 'power', 'repair',
];
const directions = ['up', 'down', 'left', 'right'];
const continuous = new Set([...directions, 'fire', 'torpedo', 'boost', 'faster', 'slower']);
const accept = 1 << 0, back = 1 << 1, view = 1 << 8, start = 1 << 9;

const axis = function (v = 0) {
	return Math.sign(v) * MathUtils.clamp((Math.abs(v) - .18) / .82, 0, 1);
};
const getPads = function () {
	try { return navigator.getGamepads?.() ?? []; }
	catch { return []; } // Gamepad API can be disabled in an embedding page.
};
const pressed = function (pad: Gamepad, i: number) {
	const button = pad.buttons[i];
	return button?.pressed || ((i === 6 || i === 7) && (button?.value ?? 0) > .22);
};
const buttons = function (pad: Gamepad) {
	let mask = 0;
	for (let i = 0; i < bridgeButtons.length; i++) if (pressed(pad, i)) mask |= 1 << i;
	return mask;
};
const menuDirection = function (x: number, y: number, mask: number) {
	const dpad = directions.find((_, i) => mask & (1 << (12 + i)));
	if (dpad) return dpad;
	if (Math.max(Math.abs(x), Math.abs(y)) < .47) return '';
	if (Math.abs(x) > Math.abs(y)) return x > 0 ? 'right' : 'left';
	return y > 0 ? 'down' : 'up';
};

interface Contact {
	id: number;
	x: number;
	y: number;
}

export const bind = function (
	game: Game, root: HTMLElement, signal: AbortSignal, action: (command: string) => void, unlock: () => void,
) {
	const keys = new Map<string, string>();
	const pointers = new Map<number, string>();
	const taps = new Set<string>();
	let stick: Contact & { element: HTMLElement; radius: number; turn: number; pitch: number } | undefined;
	let drag: Contact | undefined;
	let mouse = 0;
	let page = game.page;
	let owner = -1;
	let last = 0, muted = 0;
	let muteHelm = false, muteCamera = false, activePad = false;
	let direction = '', repeat = 0;
	let reconnect = false;
	let inactive = false;
	const clearStick = function () {
		stick?.element.style.removeProperty('--x');
		stick?.element.style.removeProperty('--y');
		stick = undefined;
	};
	// A held button or stick must return to neutral before it can act on a new screen.
	const latch = function (pad: Gamepad | undefined | null) {
		activePad = false;
		muted = last = pad ? buttons(pad) : 0;
		muteHelm = !!pad && !!(axis(pad.axes[0]) || axis(pad.axes[1]));
		muteCamera = !!pad && !!(axis(pad.axes[2]) || axis(pad.axes[3]));
		direction = '';
	};
	const reset = function () {
		page = game.page;
		keys.clear();
		pointers.clear();
		taps.clear();
		clearStick();
		drag = undefined;
		mouse = 0;
		latch(getPads()[owner]);
		Object.assign(game.input, { turn: 0, pitch: 0, throttle: 0, fire: false, torpedo: false, boost: false });
	};
	const sync = function () { if (page !== game.page) reset(); };
	const send = function (command: string) {
		action(command);
		sync();
	};
	const interrupt = function () {
		reset();
		if (game.page === 'battle') send('pause');
	};
	const losePad = function () {
		owner = -1;
		reconnect = true;
		if (game.device === 'pad' || activePad) interrupt();
	};
	window.addEventListener('gamepaddisconnected', e => { if (owner === e.gamepad.index) losePad(); }, { signal });
	window.addEventListener('blur', function () { inactive = true; interrupt(); }, { signal });
	window.addEventListener('focus', function () { inactive = false; reset(); }, { signal });
	document.addEventListener('visibilitychange', function () {
		if (document.hidden) interrupt();
		else reset();
	}, { signal });
	signal.addEventListener('abort', reset, { once: true });

	window.addEventListener('keydown', function (e) {
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		sync();
		const battling = page === 'battle';
		const command = page === 'tactics' && e.code === 'KeyM' ? 'back'
			: (battling ? bridgeKeys : menuKeys).get(e.code);
		if (!command) return;
		e.preventDefault();
		if (e.repeat) return;
		unlock();
		game.device = 'keys';
		if (battling && continuous.has(command)) {
			keys.set(e.code, command);
			taps.add(command);
		} else send(command);
	}, { signal });
	window.addEventListener('keyup', e => keys.delete(e.code), { signal });

	const steer = function (e: PointerEvent) {
		if (!stick) return;
		const dx = e.clientX - stick.x, dy = e.clientY - stick.y;
		const length = Math.max(stick.radius, Math.hypot(dx, dy));
		stick.turn = dx / length;
		stick.pitch = -dy / length;
		stick.element.style.setProperty('--x', stick.turn * stick.radius + 'px');
		stick.element.style.setProperty('--y', -stick.pitch * stick.radius + 'px');
	};
	const orbit = function (x: number, y: number) {
		const gain = .5 + game.prefs.sensitivity * .1;
		game.orbit.yaw = MathUtils.clamp(game.orbit.yaw - x * gain, -Math.PI, Math.PI);
		game.orbit.pitch = MathUtils.clamp(game.orbit.pitch - y * gain, -1.15, 1.15);
	};
	root.addEventListener('contextmenu', e => e.preventDefault(), { signal });
	root.addEventListener('pointerdown', function (e) {
		unlock();
		sync();
		game.device = e.pointerType === 'touch' ? 'touch' : 'keys';
		if (page !== 'battle' || !(e.target instanceof Element)) return;
		const button = e.target.closest<HTMLElement>('[data-cmd]');
		const command = button?.dataset['cmd'];
		if (button && command) {
			e.preventDefault();
			if (command === 'steer' && !stick) {
				const box = button.getBoundingClientRect();
				stick = {
					id: e.pointerId, element: button, x: box.left + box.width / 2, y: box.top + box.height / 2,
					radius: Math.max(1, Math.min(box.width, box.height) * .36), turn: 0, pitch: 0,
				};
				steer(e);
			} else if (continuous.has(command)) {
				pointers.set(e.pointerId, command);
				taps.add(command);
			} else if (command !== 'steer') {
				send(command);
				return;
			}
			button.setPointerCapture(e.pointerId);
			return;
		}
		const targeting = e.pointerType === 'mouse' && e.target.closest('.contact.enemy');
		if (drag || (!targeting && e.target.closest('button, a, [data-ship]'))) return;
		root.setPointerCapture(e.pointerId);
		drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
		if (e.pointerType === 'mouse') {
			mouse = e.buttons;
			if (mouse & 1) taps.add('fire');
			if (mouse & 2) taps.add('torpedo');
		}
	}, { signal });
	window.addEventListener('pointermove', function (e) {
		if (stick?.id === e.pointerId) steer(e);
		if (drag?.id !== e.pointerId) return;
		if (e.pointerType === 'mouse') mouse = e.buttons;
		orbit((e.clientX - drag.x) * .006, (e.clientY - drag.y) * .005);
		drag.x = e.clientX;
		drag.y = e.clientY;
	}, { signal });
	const release = function (e: PointerEvent) {
		pointers.delete(e.pointerId);
		if (stick?.id === e.pointerId) clearStick();
		if (drag?.id === e.pointerId) { drag = undefined; mouse = 0; }
	};
	for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
		window.addEventListener(name, release, { signal });

	const poll = function (dt: number) {
		sync();
		if (inactive || document.hidden) return;
		const pads = getPads();
		if (owner !== -1 && !pads[owner]?.connected) losePad();
		// An idle controller should not take the helm from another device.
		const pad = pads.find(p => p?.connected && (buttons(p) !== 0 || p.axes.slice(0, 4).some(v => axis(v))))
			?? pads[owner] ?? (reconnect ? pads.find(p => p?.connected) : undefined);
		let x = 0, y = 0, rx = 0, ry = 0;
		let mask = 0;
		if (pad) {
			if (owner !== pad.index) {
				owner = pad.index;
				latch(reconnect ? pad : undefined);
				reconnect = false;
			}
			const held = buttons(pad);
			muted &= held;
			mask = held & ~muted;
			const edges = mask & ~last;
			last = held;
			x = axis(pad.axes[0]); y = axis(pad.axes[1]);
			rx = axis(pad.axes[2]); ry = axis(pad.axes[3]);
			if (!x && !y) muteHelm = false;
			if (!rx && !ry) muteCamera = false;
			if (muteHelm) x = y = 0;
			if (muteCamera) rx = ry = 0;
			activePad = !!(mask || x || y || rx || ry);
			if (edges || x || y || rx || ry) game.device = 'pad';
			if (edges) unlock();
			if (page !== 'battle') {
				if (edges & accept) return send('accept');
				if ((edges & back) || (page === 'tactics' && (edges & view)) || (page === 'pause' && (edges & start)))
					return send('back');
				const nav = menuDirection(x, y, mask);
				repeat -= dt;
				if (nav && (nav !== direction || repeat <= 0)) {
					repeat = nav === direction ? .145 : .38;
					direction = nav;
					send(nav);
				} else direction = nav;
				return;
			}
			for (const [i, command] of bridgeButtons.entries()) {
				if (!(edges & (1 << i))) continue;
				if (continuous.has(command)) taps.add(command);
				else send(command);
				if (game.page !== 'battle') return;
			}
		}
		if (page !== 'battle') return;
		if (rx || ry) orbit(rx * dt * 2.7, ry * dt * 1.9);
		else if (!drag) {
			game.orbit.yaw *= Math.exp(-5 * dt);
			game.orbit.pitch *= Math.exp(-5 * dt);
		}
		const held = new Set([...keys.values(), ...pointers.values(), ...taps]);
		for (const [i, command] of bridgeButtons.entries()) if (mask & (1 << i)) held.add(command);
		const on = function (key: string) { return Number(held.has(key)); };
		game.input.turn = on('right') - on('left') || axis(stick?.turn) || x;
		game.input.pitch = (on('up') - on('down') || axis(stick?.pitch) || -y) * (game.prefs.invert ? -1 : 1);
		game.input.throttle = on('faster') - on('slower');
		game.input.boost = held.has('boost');
		game.input.fire = held.has('fire') || !!(mouse & 1);
		game.input.torpedo = held.has('torpedo') || !!(mouse & 2);
	};
	// At high refresh rates a render may run without a combat step.
	return { poll, consumed() { taps.clear(); } };
};
