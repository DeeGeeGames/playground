import { FIELD, clamp, safeAim, unitVector } from './field';
import type { FlightActions, Point } from './field';

export type InputMode = 'mouse' | 'gamepad' | 'touch';

interface MenuActions {
	confirm: boolean;
	pause: boolean;
	redeploy: boolean;
	wall: boolean;
	pressure: boolean;
	disconnected: boolean;
	upgrade: number | undefined;
}

interface InputElements {
	canvas: HTMLCanvasElement;
	movePad: HTMLElement;
	facingPad: HTMLElement;
}

interface GamepadSample {
	index: number;
	move: Point;
	aim: Point;
	keys: readonly boolean[];
}

const ZERO: Point = { x: 0, z: 0 };
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);
const upgradeKeys = ['Digit1', 'Digit2', 'Digit3'];
const controlKeys = new Set([...movementKeys, ...upgradeKeys, 'Escape', 'KeyP', 'Enter', 'KeyR']);
const emptyMenu = function (): MenuActions {
	return { confirm: false, pause: false, redeploy: false, wall: false, pressure: false, disconnected: false, upgrade: undefined };
};

const analog = function (x: number, z: number, deadzone: number): Point {
	const radius = Math.hypot(x, z);
	if (radius <= deadzone) return ZERO;
	const magnitude = (Math.min(radius, 1) - deadzone) / (1 - deadzone);
	return { x: x / radius * magnitude, z: z / radius * magnitude };
};

const axis = function (pad: Gamepad, index: number): number {
	const value = pad.axes[index];
	return value !== undefined && Number.isFinite(value) ? clamp(value, -1, 1) : 0;
};

const down = function (pad: Gamepad, index: number): boolean {
	const button = pad.buttons[index];
	return button !== undefined && (button.pressed || button.value > 0.45);
};

const readPad = function (pad: Gamepad): GamepadSample {
	return {
		index: pad.index,
		move: analog(axis(pad, 0), axis(pad, 1), 0.18),
		aim: analog(axis(pad, 2), axis(pad, 3), 0.2),
		keys: [down(pad, 0), down(pad, 9), down(pad, 3), down(pad, 14), down(pad, 15), down(pad, 11) || down(pad, 7)],
	};
};

const intent = function (current: GamepadSample, previous: GamepadSample | undefined): boolean {
	const moved = function (axis: Point, last = ZERO) {
		return Math.hypot(axis.x, axis.z) > 0.1 && Math.hypot(axis.x - last.x, axis.z - last.z) > 0.16;
	};
	return current.keys.some((held, index) => held && !previous?.keys[index])
		|| moved(current.move, previous?.move) || moved(current.aim, previous?.aim);
};

const bindStick = function (element: HTMLElement, signal: AbortSignal, onTouch: () => void) {
	let pointer: number | undefined;
	let startX = 0;
	let startY = 0;
	let value: Point = ZERO;
	let radius = 36;
	const thumb = element.querySelector<HTMLElement>('.stick-thumb');
	const place = function (x: number, z: number) {
		thumb?.style.setProperty('translate', `${x * radius}px ${z * radius}px`);
	};
	const clear = function () {
		const id = pointer;
		pointer = undefined;
		value = ZERO;
		place(0, 0);
		element.classList.remove('engaged');
		if (id !== undefined && element.hasPointerCapture(id)) element.releasePointerCapture(id);
	};
	element.addEventListener('pointerdown', (event) => {
		if (pointer !== undefined || (event.pointerType !== 'touch' && event.pointerType !== 'pen')) return;
		event.preventDefault();
		onTouch();
		pointer = event.pointerId;
		startX = event.clientX;
		startY = event.clientY;
		radius = Math.min(38, element.getBoundingClientRect().width * 0.34);
		element.setPointerCapture(event.pointerId);
		element.classList.add('engaged');
	}, { signal });
	element.addEventListener('pointermove', (event) => {
		if (event.pointerId !== pointer) return;
		const position = unitVector((event.clientX - startX) / radius, (event.clientY - startY) / radius);
		value = analog(position.x, position.z, 0.12);
		if (value !== ZERO) onTouch();
		place(position.x, position.z);
	}, { signal });
	for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
		element.addEventListener(name, (event) => {
			if (event.pointerId === pointer) clear();
		}, { signal });
	}
	return { read: () => value, clear };
};

export const createInput = function (
	elements: InputElements, signal: AbortSignal, onMode: (mode: InputMode) => void,
) {
	let mode: InputMode = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
	const initialAim: Point = { x: 0, z: -0.62 };
	let controllerAim = initialAim;
	let mousePosition: { x: number; y: number } | undefined;
	let fieldPress: { x: number; y: number } | undefined;
	let focusPressed = false;
	let clearFocus = false;
	let waypoint: Point | undefined;
	let waypointPress: { x: number; y: number } | undefined;
	let menu = emptyMenu();
	let padIndex: number | undefined;
	let lastPads = new Map<number, GamepadSample>();
	const keys = new Set<string>();

	const setMode = function (next: InputMode) {
		if (mode === next) return;
		mode = next;
		if (next !== 'mouse') {
			mousePosition = undefined;
			fieldPress = undefined;
			waypoint = undefined;
			waypointPress = undefined;
			keys.clear();
		}
		onMode(next);
	};
	const touch = function () { setMode('touch'); };
	const moveStick = bindStick(elements.movePad, signal, touch);
	const facingStick = bindStick(elements.facingPad, signal, touch);
	onMode(mode);

	const clear = function () {
		keys.clear();
		moveStick.clear();
		facingStick.clear();
		mousePosition = undefined;
		waypoint = undefined;
		waypointPress = undefined;
		fieldPress = undefined;
		menu = emptyMenu();
		focusPressed = false;
		clearFocus = false;
	};

	window.addEventListener('keydown', (event) => {
		if (!controlKeys.has(event.code) || event.altKey || event.ctrlKey || event.metaKey) return;
		const target = event.target;
		if (event.code === 'Enter' && target instanceof HTMLAnchorElement) return;
		if (target instanceof HTMLButtonElement && event.code === 'Enter') return;
		event.preventDefault();
		setMode('mouse');
		keys.add(event.code);
		if (movementKeys.has(event.code)) waypoint = undefined;
		if (event.repeat) return;
		const upgrade = upgradeKeys.indexOf(event.code);
		if (upgrade >= 0) menu.upgrade = upgrade;
		if (event.code === 'Escape' || event.code === 'KeyP') menu.pause = true;
		if (event.code === 'Enter') menu.confirm = true;
		if (event.code === 'KeyR') menu.redeploy = true;
	}, { signal });
	window.addEventListener('keyup', (event) => keys.delete(event.code), { signal });
	const { canvas } = elements;
	const trackMouse = function (event: PointerEvent) {
		setMode('mouse');
		mousePosition = { x: event.clientX, y: event.clientY };
	};
	canvas.addEventListener('pointermove', (event) => {
		if (event.pointerType === 'mouse') trackMouse(event);
	}, { signal });
	canvas.addEventListener('pointerleave', (event) => {
		if (event.pointerType === 'mouse') mousePosition = undefined;
	}, { signal });
	canvas.addEventListener('pointerdown', (event) => {
		if (event.pointerType === 'touch' || event.pointerType === 'pen') {
			event.preventDefault();
			touch();
			fieldPress = { x: event.clientX, y: event.clientY };
			return;
		}
		trackMouse(event);
		if (event.button === 2) {
			event.preventDefault();
			waypointPress = { x: event.clientX, y: event.clientY };
			return;
		}
		if (event.button !== 0) return;
		event.preventDefault();
		fieldPress = { x: event.clientX, y: event.clientY };
	}, { signal });
	canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
	window.addEventListener('blur', clear, { signal });

	const pollPad = function (): GamepadSample | undefined {
		const current = new Map<number, GamepadSample>();
		let candidate: GamepadSample | undefined;
		try {
			for (const pad of navigator.getGamepads?.() ?? []) {
				if (!pad?.connected) continue;
				const sample = readPad(pad);
				current.set(sample.index, sample);
				if (!candidate && intent(sample, lastPads.get(sample.index))) candidate = sample;
			}
		} catch {
			// Some browsers disable Gamepad outside a secure top-level context. Other inputs remain usable.
		}
		if (candidate) {
			padIndex = candidate.index;
			setMode('gamepad');
		}
		const pad = padIndex === undefined ? undefined : current.get(padIndex);
		if (!pad && padIndex !== undefined) {
			menu.disconnected = mode === 'gamepad';
			padIndex = undefined;
		}
		if (pad && mode === 'gamepad') {
			const previous = lastPads.get(pad.index);
			const justPressed = function (index: number) { return pad.keys[index] && !previous?.keys[index]; };
			menu.confirm ||= !!justPressed(0);
			menu.pause ||= !!justPressed(1);
			menu.redeploy ||= !!justPressed(2);
			menu.wall ||= !!justPressed(3);
			menu.pressure ||= !!justPressed(4);
			focusPressed ||= !!justPressed(5);
		}
		lastPads = current;
		return pad;
	};

	return {
		sample: function (
			rig: Point, focus: Point | undefined, range: number, rigHeight: number,
			project: (x: number, y: number, height?: number) => Point | undefined,
		): { flight: FlightActions; menu: MenuActions; waypoint: Point | undefined; cursor: Point | undefined } {
			const controller = pollPad();
			const screenPoint = function (client: { x: number; y: number } | undefined, height?: number) {
				return client ? project(client.x, client.y, height) : undefined;
			};
			const point = screenPoint(waypointPress);
			let selection = screenPoint(fieldPress);
			waypointPress = undefined;
			fieldPress = undefined;
			let move = ZERO;
			let facing = ZERO;
			let cursor: Point | undefined;
			if (mode === 'mouse') {
				if (point) {
					waypoint = {
						x: clamp(point.x, -FIELD.halfWidth + 2.5, FIELD.halfWidth - 2.5),
						z: clamp(point.z, FIELD.flightFar, FIELD.flightNear),
					};
				}
				const x = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
				const z = Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'));
				if (x || z) move = unitVector(x, z);
				else if (waypoint) {
					const dx = waypoint.x - rig.x;
					const dz = waypoint.z - rig.z;
					if (Math.hypot(dx, dz) < 0.54) waypoint = undefined;
					else move = unitVector(dx / 2.6, dz / 2.6);
				}
				// Project at hull height so the on-screen nose tracks the pointer, not the ground below it.
				const aim = screenPoint(mousePosition, rigHeight);
				if (aim) {
					const dx = aim.x - rig.x;
					const dz = aim.z - rig.z;
					if (Math.hypot(dx, dz) > 0.65) facing = { x: dx, z: dz };
				}
			} else if (mode === 'touch') {
				move = moveStick.read();
				facing = facingStick.read();
			} else {
				move = controller?.move ?? ZERO;
				facing = move;
				const stick = controller?.aim ?? ZERO;
				const reach = range - 0.25;
				if (stick !== ZERO) controllerAim = stick;
				cursor = stick === ZERO && focus ? focus : safeAim({ x: rig.x + controllerAim.x * reach, z: rig.z + controllerAim.z * reach });
				if (focusPressed) selection = cursor;
			}
			const focusOrder = clearFocus ? 'clear' : selection;
			const flight: FlightActions = focusOrder === undefined
				? { move, facing } : { move, facing, focus: focusOrder };
			clearFocus = false;
			focusPressed = false;
			const pressed = menu;
			menu = emptyMenu();
			return { flight, menu: pressed, waypoint, cursor };
		},
		clearFocus: function () { touch(); clearFocus = true; },
		reset: function () {
			clear();
			controllerAim = initialAim;
		},
		clear,
	};
};
