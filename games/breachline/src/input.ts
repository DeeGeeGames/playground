import { FIELD, START_AIM, clamp, safeAim, unitVector } from './field';
import type { FlightActions, Point } from './field';

export type InputMode = 'mouse' | 'gamepad' | 'touch';
export type WeaponPress = 'rocket' | 'bomb';

interface MenuActions {
	confirm: boolean;
	pause: boolean;
	redeploy: boolean;
	gap: boolean;
	pressure: boolean;
	disconnected: boolean;
}

interface InputElements {
	canvas: HTMLCanvasElement;
	movePad: HTMLElement;
	aimPad: HTMLElement;
}

interface GamepadSample {
	index: number;
	move: Point;
	aim: Point;
	fire: boolean;
	keys: readonly boolean[];
}

const ZERO: Point = { x: 0, z: 0 };
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);
const controlKeys = new Set([...movementKeys, 'KeyQ', 'Space', 'Escape', 'KeyP', 'Enter', 'KeyR']);
const emptyMenu = function (): MenuActions {
	return { confirm: false, pause: false, redeploy: false, gap: false, pressure: false, disconnected: false };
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
		aim: analog(axis(pad, 2), axis(pad, 3), 0.18),
		fire: down(pad, 7),
		keys: [down(pad, 0), down(pad, 9), down(pad, 3), down(pad, 14), down(pad, 15), down(pad, 5), down(pad, 4)],
	};
};

const intent = function (current: GamepadSample, previous: GamepadSample | undefined): boolean {
	const moved = function (axis: Point, last = ZERO) {
		return Math.hypot(axis.x, axis.z) > 0.1 && Math.hypot(axis.x - last.x, axis.z - last.z) > 0.16;
	};
	return (current.fire && !previous?.fire)
		|| current.keys.some((held, index) => held && !previous?.keys[index])
		|| moved(current.aim, previous?.aim)
		|| moved(current.move, previous?.move);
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
	return { read: () => value, held: () => pointer !== undefined, clear };
};

export const createInput = function (
	elements: InputElements, signal: AbortSignal, onMode: (mode: InputMode) => void,
) {
	let mode: InputMode = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
	let aim = START_AIM;
	let mousePoint: { x: number; y: number } | undefined;
	let aimedClick: { x: number; y: number } | undefined;
	let waypoint: Point | undefined;
	let waypointButton = false;
	let mouseFire = false;
	let mouseCapture: number | undefined;
	let triggerNeedsRelease = false;
	let rocket = false;
	let bomb = false;
	let armed: WeaponPress | undefined;
	let menu = emptyMenu();
	let padIndex: number | undefined;
	let lastPads = new Map<number, GamepadSample>();
	const keys = new Set<string>();

	const setMode = function (next: InputMode) {
		if (mode === next) return;
		mode = next;
		if (next !== 'mouse') {
			armed = undefined;
			aimedClick = undefined;
			mousePoint = undefined;
			waypoint = undefined;
			waypointButton = false;
			mouseFire = false;
			keys.clear();
		}
		onMode(next);
	};
	const touch = function () { setMode('touch'); };
	const moveStick = bindStick(elements.movePad, signal, touch);
	const aimStick = bindStick(elements.aimPad, signal, touch);
	onMode(mode);

	const releaseMouse = function () {
		const id = mouseCapture;
		mouseCapture = undefined;
		mouseFire = false;
		if (id !== undefined && elements.canvas.hasPointerCapture(id)) elements.canvas.releasePointerCapture(id);
	};
	const clear = function () {
		keys.clear();
		releaseMouse();
		moveStick.clear();
		aimStick.clear();
		waypoint = undefined;
		waypointButton = false;
		rocket = false;
		bomb = false;
		armed = undefined;
		aimedClick = undefined;
		menu = emptyMenu();
		triggerNeedsRelease = true;
	};

	window.addEventListener('keydown', (event) => {
		if (!controlKeys.has(event.code) || event.altKey || event.ctrlKey || event.metaKey) return;
		const target = event.target;
		if (event.code === 'Enter' && target instanceof HTMLAnchorElement) return;
		if (target instanceof HTMLButtonElement && (event.code === 'Enter' || event.code === 'Space')) return;
		event.preventDefault();
		setMode('mouse');
		keys.add(event.code);
		if (movementKeys.has(event.code)) waypoint = undefined;
		if (event.repeat) return;
		if (event.code === 'KeyQ' || event.code === 'Space') {
			armed = undefined;
			if (event.code === 'KeyQ') rocket = true;
			else bomb = true;
		}
		if (event.code === 'Escape' || event.code === 'KeyP') menu.pause = true;
		if (event.code === 'Enter') menu.confirm = true;
		if (event.code === 'KeyR') menu.redeploy = true;
	}, { signal });
	window.addEventListener('keyup', (event) => keys.delete(event.code), { signal });
	const { canvas } = elements;
	const trackMouse = function (event: PointerEvent) {
		setMode('mouse');
		mousePoint = { x: event.clientX, y: event.clientY };
	};
	canvas.addEventListener('pointermove', (event) => {
		if (event.pointerType === 'mouse') {
			trackMouse(event);
			if (mouseFire && (event.buttons & 1) === 0) releaseMouse();
		}
	}, { signal });
	canvas.addEventListener('pointerdown', (event) => {
		if (event.pointerType === 'touch' || event.pointerType === 'pen') {
			event.preventDefault();
			touch();
			mousePoint = { x: event.clientX, y: event.clientY };
			return;
		}
		trackMouse(event);
		if (event.button === 2) {
			event.preventDefault();
			waypointButton = true;
			return;
		}
		if (event.button !== 0) return;
		event.preventDefault();
		if (armed) {
			if (armed === 'rocket') rocket = true;
			else bomb = true;
			aimedClick = mousePoint;
			armed = undefined;
			return;
		}
		mouseFire = true;
		mouseCapture = event.pointerId;
		canvas.setPointerCapture(event.pointerId);
	}, { signal });
	canvas.addEventListener('pointerleave', (event) => {
		if (event.pointerType === 'mouse' && !mouseFire) mousePoint = undefined;
	}, { signal });
	window.addEventListener('pointerup', (event) => {
		if (event.pointerId === mouseCapture && (event.buttons & 1) === 0) releaseMouse();
	}, { signal });
	for (const name of ['pointercancel', 'lostpointercapture'] as const) {
		canvas.addEventListener(name, (event) => {
			if (event.pointerId === mouseCapture) releaseMouse();
		}, { signal });
	}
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
			menu.gap ||= !!justPressed(3);
			menu.pressure ||= !!justPressed(4);
			rocket ||= !!justPressed(5);
			bomb ||= !!justPressed(6);
			// Ignore a trigger carried through a phase change, but accept a fresh press
			// even if that press also switches input from mouse or touch to this controller.
			if (!pad.fire || !previous?.fire) triggerNeedsRelease = false;
		}
		lastPads = current;
		return pad;
	};

	return {
		sample: function (
			dt: number, rig: Point, project: (x: number, y: number) => Point | undefined,
		): { flight: FlightActions; menu: MenuActions; waypoint: Point | undefined; armed: WeaponPress | undefined } {
			const controller = pollPad();
			const clientPoint = aimedClick ?? mousePoint;
			const point = clientPoint === undefined ? undefined : project(clientPoint.x, clientPoint.y);
			aimedClick = undefined;
			let move = ZERO;
			let focusFire = false;
			if (mode === 'mouse') {
				if (point) aim = safeAim(point);
				if (waypointButton && point) {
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
				focusFire = mouseFire;
			} else {
				const steer = mode === 'touch' ? moveStick.read() : controller?.move ?? ZERO;
				const aimInput = mode === 'touch' ? aimStick.read() : controller?.aim ?? ZERO;
				const magnitude = Math.hypot(aimInput.x, aimInput.z);
				const scale = 75 * dt * Math.pow(magnitude, 0.45);
				if (mode === 'touch' && point) {
					aim = safeAim(point);
					mousePoint = undefined;
				}
				aim = safeAim({ x: aim.x + aimInput.x * scale, z: aim.z + aimInput.z * scale });
				move = steer;
				focusFire = mode === 'touch' ? aimStick.held() : !!controller?.fire && !triggerNeedsRelease;
			}
			waypointButton = false;
			const flight = { move, aim, focusFire, rocket, bomb };
			rocket = false;
			bomb = false;
			const pressed = menu;
			menu = emptyMenu();
			return { flight, menu: pressed, waypoint, armed };
		},
		fire: function (kind: WeaponPress, pointer: string) {
			if (pointer === 'touch' || pointer === 'pen') touch();
			else if (pointer === 'mouse') {
				setMode('mouse');
				armed = armed === kind ? undefined : kind;
				return;
			}
			if (kind === 'rocket') rocket = true;
			else bomb = true;
		},
		reset: function () {
			clear();
			aim = START_AIM;
			mousePoint = undefined;
		},
		clear,
	};
};
