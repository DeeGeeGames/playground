import { createGamepadReader } from '../../shared/input';

export type Device = 'pad' | 'keys' | 'touch';
export type Action = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'pause' | 'disconnect';
export interface Controls {
	moveX: number;
	moveY: number;
	aimX: number;
	aimY: number;
	fire: boolean;
	focus: boolean;
	boost: boolean;
	cycle: number;
	system: boolean;
	board: boolean;
	turn: boolean;
}

const neutral: Controls = {
	moveX: 0, moveY: 0, aimX: 0, aimY: 0, fire: false, focus: false,
	boost: false, cycle: 0, system: false, board: false, turn: false,
};
const menu = new Map<string, Action>([
	['KeyW', 'up'], ['KeyA', 'left'], ['KeyS', 'down'], ['KeyD', 'right'],
	['ArrowUp', 'up'], ['ArrowLeft', 'left'], ['ArrowDown', 'down'], ['ArrowRight', 'right'],
	['Enter', 'ok'], ['NumpadEnter', 'ok'], ['Space', 'ok'], ['Escape', 'back'], ['Backspace', 'back'],
]);
const combat = new Set([
	'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
	'KeyJ', 'KeyK', 'KeyQ', 'KeyE', 'KeyF', 'Space', 'ShiftLeft', 'ShiftRight', 'Escape', 'KeyP',
]);
const directions = ['up', 'down', 'left', 'right'] as const;
const stick = function (pad: Gamepad | null | undefined, offset: number) {
	const x = pad?.axes[offset] ?? 0, y = -(pad?.axes[offset + 1] ?? 0);
	const length = Math.hypot(x, y);
	if (length < .18) return { x: 0, y: 0 };
	const magnitude = (Math.min(length, 1) - .18) / .82;
	// Keep fine aim near center without sacrificing maximum turn speed.
	const scale = magnitude / length * (offset === 2 ? .42 + .58 * magnitude : 1);
	return { x: x * scale, y: y * scale };
};
const pressed = function (button: GamepadButton, i: number) {
	return button.pressed || ((i === 6 || i === 7) && button.value > .22);
};
const engaged = function (pad: Gamepad | null) {
	return pad?.connected && (pad.buttons.some(pressed) || pad.axes.slice(0, 4).some(v => Math.abs(v) > .23));
};

const touchPanel = function (root: HTMLElement) {
	const panel = document.createElement('div');
	panel.id = 'touch';
	panel.hidden = true;
	panel.innerHTML = `
		<div data-touch="pause"><svg viewBox="0 0 24 24"><path d="M8 4v16m8-16v16"/></svg></div>
		<div class="port">
			<div data-touch="system">System</div>
			<div data-touch="board">Eject</div>
			<div data-touch="move"><i></i></div>
		</div>
		<div class="starboard">
			<div data-touch="boost">Jets</div>
			<div data-touch="cycle">Swap</div>
			<div data-touch="turn"><svg viewBox="0 0 24 24"><path d="M19 20v-8a7 7 0 0 0-14 0v5m-4-5 4 5 5-5"/></svg></div>
			<div data-touch="fire"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 0v7m0 10v7M0 12h7m10 0h7"/></svg>Fire</div>
		</div>`;
	root.append(panel);
	return panel;
};

interface Finger {
	x: number;
	y: number;
	role: string;
	element: HTMLElement | null;
}

export const bind = function (
	root: HTMLElement, signal: AbortSignal, playing: () => boolean, action: (a: Action) => void, unlock: () => void,
) {
	const readPads = createGamepadReader(signal);
	const panel = touchPanel(root);
	const knob = panel.querySelector('i');
	const input = { ...neutral };
	const keys = new Set<string>();
	const fingers = new Map<number, Finger>();
	const taps = new Set<string>();
	let device: Device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
	let movementX = 0, movementY = 0, aimTime = 0, mouse = 0;
	let touchX = 0, touchY = 0, radius = 1;
	let owner = -1, reconnect = false;
	const ready = new Set<number>();
	let lastButtons: boolean[] = [];
	let muted: boolean[] = [];
	let leftActive = false, rightActive = false, centerLeft = false, centerRight = false;
	let direction: Action | undefined, repeat = 0;
	let locked = false;

	const show = function () {
		const hide = !playing() || device !== 'touch';
		if (panel.hidden !== hide) panel.hidden = hide;
	};
	const switchTo = function (next: Device) {
		device = next;
		root.dataset['device'] = next;
		show();
	};
	switchTo(device);
	// A render frame can precede the next fixed step. Keep taps and deltas until sampled.
	const consumed = function () {
		input.cycle = 0;
		input.turn = input.system = false;
		taps.clear();
		movementX = movementY = aimTime = 0;
	};
	const releaseLock = function () {
		locked = false;
		if (document.pointerLockElement === root) document.exitPointerLock();
	};
	const clear = function () {
		consumed();
		Object.assign(input, neutral);
		keys.clear();
		mouse = touchX = touchY = 0;
		for (const finger of fingers.values()) finger.element?.classList.remove('pressed');
		fingers.clear();
		if (knob) knob.style.transform = '';
		// A held control must return to neutral before acting on another screen.
		muted = lastButtons.slice();
		centerLeft = leftActive;
		centerRight = rightActive;
		direction = undefined;
		releaseLock();
		show();
	};
	const interrupt = function () {
		clear();
		if (playing()) action('pause');
	};
	window.addEventListener('blur', interrupt, { signal });
	document.addEventListener('visibilitychange', function () {
		if (document.hidden) interrupt();
	}, { signal });
	signal.addEventListener('abort', function () {
		clear();
		panel.remove();
	}, { once: true });

	window.addEventListener('keydown', function (e) {
		if (e.altKey || e.ctrlKey || e.metaKey) return;
		const code = e.code, nav = menu.get(code);
		if (playing() ? !combat.has(code) : !nav) return;
		e.preventDefault();
		if (e.repeat && (!keys.has(code) || playing() || nav === 'ok' || nav === 'back')) return;
		switchTo('keys');
		unlock();
		keys.add(code);
		if (!playing() && nav) return action(nav);
		switch (code) {
			case 'Escape': case 'KeyP': return action('pause');
			case 'KeyQ': input.cycle = 1; break;
			case 'KeyE': input.system = true; break;
			case 'ShiftLeft': case 'ShiftRight': input.turn = true; break;
			case 'KeyJ': taps.add('fire'); break;
			case 'Space': taps.add('boost'); break;
		}
	}, { signal });
	window.addEventListener('keyup', e => keys.delete(e.code), { signal });

	const moveStick = function (e: PointerEvent, finger: Finger) {
		const dx = e.clientX - finger.x, dy = finger.y - e.clientY;
		const length = Math.max(radius, Math.hypot(dx, dy));
		touchX = dx / length;
		touchY = dy / length;
		if (knob) knob.style.transform = 'translate(' + touchX * radius + 'px,' + -touchY * radius + 'px)';
	};
	const touching = function (role: string) {
		for (const finger of fingers.values()) if (finger.role === role) return true;
		return false;
	};
	root.addEventListener('pointerdown', function (e) {
		switchTo(e.pointerType === 'mouse' ? 'keys' : 'touch');
		unlock();
		if (!playing() || !(e.target instanceof Element) || e.target.closest('button, a')) return;
		if (e.pointerType === 'mouse') {
			if (!document.pointerLockElement) {
				root.setPointerCapture(e.pointerId);
				// Embedded hosts can deny lock. Keep drag aiming available in that case.
				try { void root.requestPointerLock?.()?.catch(() => {}); } catch { /* Drag instead. */ }
			}
			mouse = e.buttons;
			if (mouse & 1) taps.add('fire');
			return;
		}
		e.preventDefault();
		const element = e.target.closest<HTMLElement>('[data-touch]');
		const zone = root.getBoundingClientRect();
		const role = element?.dataset['touch'] ?? (e.clientX < zone.left + zone.width * .47 ? 'move' : 'aim');
		if (role === 'pause') return action('pause');
		if (touching(role)) return;
		const finger = { role, element, x: e.clientX, y: e.clientY };
		fingers.set(e.pointerId, finger);
		root.setPointerCapture(e.pointerId);
		element?.classList.add('pressed');
		if (role === 'move') {
			const box = element?.getBoundingClientRect();
			if (box) {
				finger.x = box.left + box.width / 2;
				finger.y = box.top + box.height / 2;
			}
			radius = (box?.width ?? 100) * .33;
			moveStick(e, finger);
		} else if (role === 'cycle') input.cycle = 1;
		else if (role === 'system') input.system = true;
		else if (role === 'turn') input.turn = true;
		else taps.add(role);
	}, { signal, capture: true });
	window.addEventListener('pointermove', function (e) {
		const finger = fingers.get(e.pointerId);
		if (!finger) return;
		if (finger.role === 'move') return moveStick(e, finger);
		if (finger.role !== 'aim' && finger.role !== 'fire') return;
		movementX += (e.clientX - finger.x) * 3;
		movementY += (finger.y - e.clientY) * 3;
		finger.x = e.clientX;
		finger.y = e.clientY;
	}, { signal });
	const release = function (e: PointerEvent) {
		if (e.type === 'pointercancel' && e.pointerType === 'mouse') mouse = 0;
		if (e.type === 'pointerup' && e.pointerType !== 'mouse') unlock();
		const finger = fingers.get(e.pointerId);
		if (!finger) return;
		if (finger.role === 'move') {
			touchX = touchY = 0;
			if (knob) knob.style.transform = '';
		}
		finger.element?.classList.remove('pressed');
		fingers.delete(e.pointerId);
		if (e.type === 'pointercancel') taps.delete(finger.role);
	};
	for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
		window.addEventListener(event, release, { signal });

	// Mouse events also report the second button while aiming and firing together.
	window.addEventListener('mousedown', function (e) {
		if (!mouse) return;
		mouse = e.buttons;
		if (mouse & 1) taps.add('fire');
	}, { signal });
	window.addEventListener('mouseup', function (e) { if (mouse) mouse = e.buttons; }, { signal });
	window.addEventListener('mousemove', function (e) {
		if (!playing() || (!mouse && !locked) || (!e.movementX && !e.movementY)) return;
		// Some browsers recenter the cursor before delivering pointerlockchange.
		if (!locked && document.pointerLockElement === root) return;
		if (device !== 'keys') switchTo('keys');
		movementX += e.movementX;
		movementY -= e.movementY;
	}, { signal });
	root.addEventListener('contextmenu', e => e.preventDefault(), { signal });
	root.addEventListener('wheel', function (e) {
		if (!playing() || !e.deltaY) return;
		e.preventDefault();
		switchTo('keys');
		input.cycle = Math.sign(e.deltaY);
	}, { signal, passive: false });
	document.addEventListener('pointerlockchange', function () {
		if (document.pointerLockElement === root) {
			if (playing()) locked = true;
			else releaseLock();
		} else if (locked) interrupt();
	}, { signal });

	const disconnect = function () {
		const inUse = device === 'pad' || lastButtons.some(Boolean) || leftActive || rightActive;
		owner = -1;
		reconnect = true;
		ready.clear();
		lastButtons = muted = [];
		leftActive = rightActive = centerLeft = centerRight = false;
		if (inUse) {
			clear();
			if (playing()) action('disconnect');
		}
	};
	window.addEventListener('gamepaddisconnected', function (e) {
		ready.delete(e.gamepad.index);
		if (e.gamepad.index === owner) disconnect();
	}, { signal });
	const key = function (code: string) { return Number(keys.has(code)); };
	const poll = function (dt: number) {
		show();
		const pads = readPads();
		if (document.hidden || !document.hasFocus()) return;
		if (owner !== -1 && !pads[owner]?.connected) disconnect();
		// An idle second pad cannot release a held confirm on the reconnecting one.
		if (reconnect) {
			for (const index of ready) if (!pads[index]?.connected) ready.delete(index);
			for (const pad of pads) if (pad?.connected && !engaged(pad)) ready.add(pad.index);
		}
		const pad = pads[owner] ?? pads.find(p => p && (!reconnect || ready.has(p.index)) && engaged(p));
		if (pad) {
			owner = pad.index;
			reconnect = false;
		}
		const left = stick(pad, 0), right = stick(pad, 2);
		leftActive = !!(left.x || left.y);
		rightActive = !!(right.x || right.y);
		const previous = lastButtons;
		lastButtons = pad?.buttons.map(pressed) ?? [];
		if (!leftActive) centerLeft = false;
		if (!rightActive) centerRight = false;
		if (centerLeft) left.x = left.y = 0;
		if (centerRight) right.x = right.y = 0;
		const held = lastButtons.map(function (down, i) {
			if (!down) muted[i] = false;
			return down && !muted[i];
		});
		const edge = function (i: number) { return held[i] && !previous[i]; };
		const fresh = held.some((_, i) => edge(i));
		if (fresh) unlock();
		if (device !== 'pad' && (fresh || Math.hypot(left.x, left.y, right.x, right.y) > .08)) switchTo('pad');
		if (!playing()) {
			if (edge(0) || edge(9)) return action('ok');
			if (edge(1)) return action('back');
			const nav = directions.find((_, i) => held[i + 12]) ??
				(Math.max(Math.abs(left.x), Math.abs(left.y)) < .46 ? undefined :
					Math.abs(left.x) > Math.abs(left.y) ? left.x > 0 ? 'right' : 'left' : left.y > 0 ? 'up' : 'down');
			repeat -= dt;
			if (nav && (nav !== direction || repeat <= 0)) {
				repeat = nav === direction ? .14 : .36;
				direction = nav;
				action(nav);
			} else direction = nav;
			return;
		}
		if (edge(9)) return action('pause');
		if (edge(1)) input.turn = true;
		if (edge(2)) input.system = true;
		if (edge(5)) input.cycle = 1;
		if (edge(7)) taps.add('fire');
		if (edge(4)) taps.add('boost');
		const x = key('KeyD') - key('KeyA') + left.x + touchX;
		const y = key('KeyW') - key('KeyS') + left.y + touchY;
		const length = Math.max(1, Math.hypot(x, y));
		input.moveX = x / length;
		input.moveY = y / length;
		aimTime += dt;
		const pixels = 700 * Math.max(aimTime, .001);
		input.aimX = (key('ArrowRight') - key('ArrowLeft') || right.x) + movementX / pixels;
		input.aimY = (key('ArrowUp') - key('ArrowDown') || right.y) + movementY / pixels;
		input.fire = !!held[7] || !!(mouse & 1) || keys.has('KeyJ') || touching('fire') || taps.has('fire');
		input.focus = !!held[6] || !!(mouse & 2) || keys.has('KeyK') || device === 'touch';
		input.boost = !!held[4] || keys.has('Space') || touching('boost') || taps.has('boost');
		input.board = !!held[3] || keys.has('KeyF') || touching('board');
	};
	return { poll, consumed, clear, input, get device() { return device; } };
};
