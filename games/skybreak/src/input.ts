export interface FlightInput {
	moveX: number;
	moveY: number;
	thrust: number;
	ascend: boolean;
	descend: boolean;
	charge: boolean;
	dash: boolean;
}

type Device = 'pad' | 'keys' | 'touch';
type TouchAction = 'move' | 'fly' | 'ascend' | 'descend' | 'charge' | 'dash' | 'look';

const stick = function (x: number, y: number, deadZone = 0.15) {
	const length = Math.hypot(x, y);
	const scale = length <= deadZone ? 0 : Math.min(1, (length - deadZone) / (1 - deadZone)) / length;
	return { x: x * scale, y: y * scale };
};

const keyboard = new Set([
	'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
	'ShiftLeft', 'ShiftRight', 'Space', 'KeyC', 'KeyQ', 'KeyE', 'KeyR', 'KeyH',
]);

export const createInput = function (canvas: HTMLCanvasElement) {
	const touch = document.getElementById('touch');
	if (!touch) throw new Error('Missing #touch');
	const controller = new AbortController();
	const { signal } = controller;
	const fallback = function (): Device { return matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'; };
	let device = fallback();
	const select = function (next: Device) {
		device = next;
		touch.hidden = device !== 'touch';
	};
	select(device);

	const held = new Set<string>();
	let dash = false;
	let reset = false;
	let help = false;
	window.addEventListener('keydown', function (event) {
		if (event.metaKey || event.altKey || event.ctrlKey || !keyboard.has(event.code)) return;
		event.preventDefault();
		if (event.repeat) return;
		select('keys');
		held.add(event.code);
		if (event.code === 'KeyE') dash = true;
		if (event.code === 'KeyR') reset = true;
		if (event.code === 'KeyH') help = true;
	}, { signal });
	window.addEventListener('keyup', function (event) { held.delete(event.code); }, { signal });

	let move = stick(0, 0);
	let dragX = 0;
	let dragY = 0;
	const pointers = new Map<TouchAction, { id: number; x: number; y: number }>();
	const bind = function (element: HTMLElement, action: TouchAction) {
		const release = function () {
			pointers.delete(action);
			element.classList.remove('held');
			if (action === 'move') {
				move = stick(0, 0);
				element.style.removeProperty('--x');
				element.style.removeProperty('--y');
			}
		};
		const updateStick = function (event: PointerEvent) {
			const box = element.getBoundingClientRect();
			const radius = box.width * 0.34;
			move = stick((event.clientX - box.left - box.width / 2) / radius,
				(box.top + box.height / 2 - event.clientY) / radius, 0.08);
			element.style.setProperty('--x', move.x * radius + 'px');
			element.style.setProperty('--y', -move.y * radius + 'px');
		};
		element.addEventListener('pointerdown', function (event) {
			if (event.button !== 0 || pointers.has(action)) return;
			event.preventDefault();
			select(event.pointerType === 'mouse' && action === 'look' ? 'keys' : 'touch');
			element.setPointerCapture(event.pointerId);
			pointers.set(action, { id: event.pointerId, x: event.clientX, y: event.clientY });
			element.classList.add('held');
			if (action === 'move') updateStick(event);
			if (action === 'dash') dash = true;
		}, { signal });
		element.addEventListener('pointermove', function (event) {
			const pointer = pointers.get(action);
			if (pointer?.id !== event.pointerId) return;
			if (action === 'move') updateStick(event);
			if (action !== 'look' && action !== 'fly') return;
			const sensitivity = event.pointerType === 'mouse' ? 0.005 : 0.009;
			dragX += (event.clientX - pointer.x) * sensitivity;
			dragY -= (event.clientY - pointer.y) * sensitivity;
			pointer.x = event.clientX;
			pointer.y = event.clientY;
		}, { signal });
		for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
			element.addEventListener(type, function (event) {
				if (pointers.get(action)?.id === event.pointerId) release();
			}, { signal });
		}
		element.addEventListener('contextmenu', event => event.preventDefault(), { signal });
		return release;
	};

	const releases = [bind(canvas, 'look')];
	for (const [action, label] of [
		['move', ''], ['charge', 'Charge'], ['fly', 'Fly'], ['dash', 'Boost'], ['ascend', '↑'], ['descend', '↓'],
	] as const) {
		const button = document.createElement('button');
		button.className = action;
		button.textContent = label;
		touch.append(button);
		releases.push(bind(button, action));
	}

	let gamepadsAllowed = true;
	const getPad = function () {
		if (!gamepadsAllowed) return;
		try {
			return navigator.getGamepads?.().find(p => p?.connected && p.mapping === 'standard');
		} catch {
			// The host page may disallow gamepad access in an iframe.
			gamepadsAllowed = false;
			return;
		}
	};
	let previous = new Set<number>();
	const clear = function () {
		held.clear();
		releases.forEach(release => release());
		dragX = dragY = 0;
		help = reset = dash = false;
	};
	window.addEventListener('blur', clear, { signal });
	document.addEventListener('visibilitychange', clear, { signal });

	const read = function (dt: number) {
		const pad = getPad();
		const axis = function (i: number) { return pad?.axes[i] ?? 0; };
		const left = stick(axis(0), -axis(1));
		const right = stick(axis(2), -axis(3));
		const buttons = new Set<number>();
		pad?.buttons.forEach(function (button, i) { if (button.pressed) buttons.add(i); });
		const edge = function (i: number) { return buttons.has(i) && !previous.has(i); };
		const trigger = function (i: number) {
			const value = pad?.buttons[i]?.value ?? 0;
			return value > 0.06 ? value : 0;
		};
		if (left.x || left.y || right.x || right.y || trigger(6) || trigger(7) || buttons.size) {
			if (device !== 'pad') select('pad');
		} else if (!pad && device === 'pad') select(fallback());

		const key = function (code: string) { return Number(held.has(code)); };
		const movement = stick(left.x + move.x + key('KeyD') - key('KeyA'),
			left.y + move.y + key('KeyW') - key('KeyS'), 0);
		const result = {
			moveX: movement.x,
			moveY: movement.y,
			lookX: dragX + (right.x + key('ArrowRight') - key('ArrowLeft')) * dt * 3.6,
			lookY: dragY + (right.y + key('ArrowUp') - key('ArrowDown')) * dt * 2.5,
			thrust: held.has('ShiftLeft') || held.has('ShiftRight') || pointers.has('fly') ? 1 : trigger(7),
			ascend: held.has('Space') || pointers.has('ascend') || buttons.has(5),
			descend: held.has('KeyC') || pointers.has('descend') || buttons.has(4),
			charge: held.has('KeyQ') || pointers.has('charge') || trigger(6) > 0,
			dash: dash || edge(0),
			reset: reset || edge(3),
			help: help || edge(9),
			device,
		};
		previous = buttons;
		dragX = dragY = 0;
		help = reset = dash = false;
		return result;
	};
	return { read, clear, dispose() { controller.abort(); touch.replaceChildren(); } };
};
