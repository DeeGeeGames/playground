import type { Settings } from './career';
import { clamp } from './field';
import type { Input } from './types';

type Device = Input['device'];
export type Action = 'up' | 'down' | 'left' | 'right' | 'select' | 'back' | 'pause' | 'map';
export const controls = function (
	root: HTMLElement,
	settings: Settings,
	live: () => boolean,
	action: (a: Action) => void,
	unlock: () => void,
	refresh: () => void,
	signal: AbortSignal
) {
	let device: Device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
	root.dataset['device'] = device;
	const options = { signal };
	const keys = new Set<string>();
	const fingers = new Map<number, string>();
	let dx = 0,
		dy = 0,
		buttons = 0,
		click = 0,
		edge = 0,
		x = 0,
		y = 0;
	// Presses shorter than a frame still need one simulation sample.
	const tapped = new Set<string>();
	let pad: Gamepad | undefined,
		previous = new Set<number>(),
		held = '',
		repeat = 0;
	const blocked = new Set<number>();
	const set = function (next: Device) {
		if (device === next) return;
		device = next;
		root.dataset['device'] = next;
		if (!live()) refresh();
	};
	const stick = root.querySelector<HTMLElement>('#stick i');
	const clear = function () {
		// Returning from the menu with B or A must not brake or realign
		// the rig. Wait for a new press before issuing any held command.
		blocked.clear();
		for (const button of previous) blocked.add(button);
		keys.clear();
		fingers.clear();
		tapped.clear();
		dx = dy = buttons = click = edge = x = y = 0;
		if (stick) stick.style.transform = '';
		for (const el of root.querySelectorAll('#touch .active')) el.classList.remove('active');
	};
	const lock = function () {
		if (device === 'mouse' && !document.pointerLockElement && root.requestPointerLock && navigator.userActivation?.isActive) {
			try {
				void root.requestPointerLock()?.catch(() => {});
			} catch {
				/* Drag or edge-turn in embedded views. */
			}
		}
	};
	const lose = function () {
		clear();
		if (live()) action('pause');
	};
	// A pad can also be driving the newly focused window. Ignore its held
	// buttons on return, especially A on the pause screen.
	let waitForRelease = false;
	const interrupt = function () {
		waitForRelease = true;
		lose();
	};
	window.addEventListener('blur', interrupt, options);
	document.addEventListener(
		'visibilitychange',
		function () {
			if (document.hidden) interrupt();
		},
		options
	);
	document.addEventListener(
		'pointerlockchange',
		function () {
			if (!document.pointerLockElement && live() && device === 'mouse') lose();
		},
		options
	);
	window.addEventListener(
		'keydown',
		function (e) {
			if (e.ctrlKey || e.altKey || e.metaKey) return;
			const map: Record<string, Action> = {
				ArrowUp: 'up',
				KeyW: 'up',
				KeyA: 'left',
				ArrowLeft: 'left',
				KeyS: 'down',
				ArrowDown: 'down',
				ArrowRight: 'right',
				KeyD: 'right',
				Tab: e.shiftKey ? 'up' : 'down',
				Enter: 'select',
				Space: 'select',
				Escape: 'back',
				KeyP: 'pause',
				KeyM: 'map',
			};
			const a = map[e.code];
			if (!live() && (e.code === 'PageUp' || e.code === 'PageDown')) {
				e.preventDefault();
				const detail = root.querySelector('article');
				if (detail) detail.scrollTop += (e.code === 'PageUp' ? -1 : 1) * detail.clientHeight * .8;
				return;
			}
			if (a || live()) e.preventDefault();
			if (e.repeat) return;
			unlock();
			set('mouse');
			keys.add(e.code);
			if (live()) tapped.add(e.code);
			if (a && (!live() || a === 'back' || a === 'pause' || a === 'map')) action(a);
		},
		options
	);
	window.addEventListener('keyup', (e) => keys.delete(e.code), options);
	root.addEventListener('contextmenu', (e) => e.preventDefault(), options);
	const moveStick = function (e: PointerEvent) {
		const b = root.querySelector('#stick')?.getBoundingClientRect();
		if (!b || !stick) return;
		x = clamp(((e.clientX - b.x) / b.width - 0.5) * 2.7, -1, 1);
		y = clamp(((e.clientY - b.y) / b.height - 0.5) * 2.7, -1, 1);
		stick.style.transform = 'translate(' + x * 62 + '%, ' + y * 62 + '%)';
	};
	root.addEventListener(
		'pointerdown',
		function (e) {
			unlock();
			const touch = e.pointerType !== 'mouse';
			set(touch ? 'touch' : 'mouse');
			if (!live()) return;
			if (!touch) {
				buttons = e.buttons;
				lock();
				return;
			}
			e.preventDefault();
			const el = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('[data-bind]') : null;
			const bind = el?.dataset['bind'] ?? 'look';
			if (bind === 'pause') {
				lose();
				return;
			}
			tapped.add(bind);
			if (bind === 'stick') moveStick(e);
			el?.classList.add('active');
			fingers.set(e.pointerId, bind);
			root.setPointerCapture(e.pointerId);
		},
		options
	);
	// Pointer events only dispatch down/up on the first and last mouse button.
	window.addEventListener(
		'mousedown',
		function (e) {
			if (live() && device === 'mouse') {
				buttons = e.buttons;
				click |= buttons;
			}
		},
		options
	);
	window.addEventListener(
		'mouseup',
		function (e) {
			buttons = e.buttons;
		},
		options
	);
	window.addEventListener(
		'pointermove',
		function (e) {
			if (!live()) return;
			if (e.pointerType === 'mouse') {
				if (Math.abs(e.movementX) + Math.abs(e.movementY) < 1) return;
				set('mouse');
				const rel = e.clientX / innerWidth;
				edge = document.pointerLockElement ? 0 : rel < 0.02 ? -1 : rel > 0.98 ? 1 : 0;
				dx += e.movementX * 0.0027;
				dy -= e.movementY * 0.0027;
			} else if (fingers.get(e.pointerId) === 'stick') moveStick(e);
			else if (fingers.get(e.pointerId) === 'look') {
				dx += (e.movementX * 4) / innerWidth;
				dy -= (e.movementY * 2.1) / innerHeight;
			}
		},
		options
	);
	const release = function (e: PointerEvent) {
		if (e.pointerType === 'mouse') {
			buttons = e.buttons;
			return;
		}
		const bind = fingers.get(e.pointerId);
		fingers.delete(e.pointerId);
		if (bind === 'stick') {
			x = y = 0;
			if (stick) stick.style.transform = '';
		}
		if (bind) root.querySelector('[data-bind="' + bind + '"]')?.classList.remove('active');
	};
	window.addEventListener('pointerup', release, options);
	window.addEventListener('pointercancel', release, options);
	const pressed = function (i: number) {
		return !!pad?.buttons[i]?.pressed;
	};
	const axis = function (i: number) {
		const v = pad?.axes[i] ?? 0;
		return Math.sign(v) * Math.max(0, (Math.abs(v) - 0.16) / 0.84);
	};
	let lastPoll = 0;
	const poll = function (now: number) {
		const dt = Math.min(0.08, (now - lastPoll) / 1000);
		lastPoll = now;
		if (!navigator.getGamepads || document.hidden || !document.hasFocus()) return;
		let list;
		try {
			list = Array.from(navigator.getGamepads()).filter((p): p is Gamepad => p !== null && p.connected);
		} catch {
			return;
		}
		const active = list.find((p) => p.buttons.some((b) => b.pressed) || p.axes.slice(0, 4).some((v) => Math.abs(v) > 0.32));
		if (waitForRelease) {
			pad = undefined;
			previous.clear();
			held = '';
			if (active) return;
			waitForRelease = false;
		}
		if (pad && !list.some((p) => p.index === pad?.index)) {
			if (device === 'pad') lose();
			previous.clear();
		}
		pad = active ?? list.find((p) => p.index === pad?.index) ?? list[0];
		for (const button of blocked) if (!pressed(button)) blocked.delete(button);
		if (!pad) return;
		const rising = function (i: number) {
			return pressed(i) && !previous.has(i);
		};
		const select = rising(0),
			back = rising(1),
			start = rising(9),
			map = rising(8);
		previous = new Set(pad.buttons.flatMap((b, i) => (b.pressed ? [i] : [])));
		if (active) {
			if (select || back || start || device !== 'pad') unlock();
			set('pad');
		}
		if (start || map) {
			action(start ? 'pause' : 'map');
			return;
		}
		if (live() || device !== 'pad') return;
		const scroll = axis(3);
		if (scroll) {
			const detail = root.querySelector('article');
			if (detail) detail.scrollTop += scroll * innerHeight * dt;
		}
		if (select || back) {
			action(select ? 'select' : 'back');
			return;
		}
		const dir =
			pressed(12) || axis(1) < -0.5
				? 'up'
				: pressed(13) || axis(1) > 0.5
					? 'down'
					: pressed(14) || axis(0) < -0.55
						? 'left'
						: pressed(15) || axis(0) > 0.55
							? 'right'
							: '';
		if (dir && (dir !== held || now >= repeat)) {
			repeat = now + (held === dir ? 175 : 380);
			action(dir);
		}
		held = dir;
	};
	const read = function (): Input {
		const touch = [...fingers.values(), ...tapped];
		const down = function (name: string) {
			return keys.has(name) || tapped.has(name);
		};
		const mouse = buttons | click;
		const usePad = device === 'pad';
		const axisPad = function (i: number) {
			return usePad ? axis(i) : 0;
		};
		const btn = function (i: number) {
			return usePad && !blocked.has(i) && pressed(i);
		};
		const k = function (id: string) {
			return Number(keys.has(id));
		};
		const sensitivity = settings.look / 100,
			vertical = (settings.invert ? -1 : 1) * sensitivity;
		const fine = function (v: number) {
			return v * (0.36 + 0.64 * Math.abs(v));
		};
		const value: Input = {
			device,
			holdThrottle: !!settings.holdThrottle,
			lockArms: !!settings.lockArms,
			dx: dx * sensitivity,
			dy: dy * vertical,
			steer: clamp(k('KeyD') - k('KeyA') + axisPad(0) + x, -1, 1),
			throttle: clamp(k('KeyW') - k('KeyS') - axisPad(1) - y, -1, 1),
			lookX:
				(fine(axisPad(2)) + k('ArrowRight') - k('ArrowLeft') + (device === 'mouse' && !document.pointerLockElement ? edge * 0.64 : 0)) *
				sensitivity,
			lookY: (-fine(axisPad(3)) + k('ArrowUp') - k('ArrowDown')) * vertical,
			primary: btn(7) || !!(mouse & 1) || down('KeyJ') || touch.includes('primary'),
			secondary: btn(6) || !!(mouse & 2) || down('KeyK') || touch.includes('secondary'),
			center: btn(10) || down('KeyR') || touch.includes('center'),
			mark: btn(11) || down('KeyE') || touch.includes('mark'),
			group: btn(15) || down('KeyG') || touch.includes('group'),
			align: btn(0) || down('KeyF') || touch.includes('align'),
			vent: btn(2) || down('KeyV') || touch.includes('vent'),
			missiles: btn(5) || !!(mouse & 4) || down('KeyQ') || touch.includes('missiles'),
			zoom: btn(4) || down('ShiftLeft') || down('ShiftRight') || touch.includes('zoom'),
			brake: btn(1) || down('Space') || touch.includes('brake'),
			command: btn(3) || down('KeyC') || touch.includes('command'),
		};
		dx = dy = click = 0;
		tapped.clear();
		return value;
	};
	const rumble = function (strength: number, duration: number) {
		if (device !== 'pad' || !settings.rumble || !pad?.vibrationActuator?.playEffect) return;
		void pad.vibrationActuator
			.playEffect('dual-rumble', { duration, strongMagnitude: strength, weakMagnitude: strength * 0.65 })
			.catch(() => {});
	};
	return { poll, read, lock, clear, rumble, device: () => device };
};
