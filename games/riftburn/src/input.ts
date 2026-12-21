import { direction, viewOffset, type Input, type Point, type Run } from './model';

export type Device = 'pad' | 'keys' | 'touch';
export type Nav = 'next' | 'prev' | 'left' | 'right' | 'accept' | 'back' | 'pause';
export const bindings = {
	jump: ['A', 'Space', 'Jump'],
	dash: ['B', 'Shift', 'Dash'],
	melee: ['X', 'J', 'Fist'],
	fly: ['Y', 'F', 'Fly'],
	shield: ['LB', 'I', 'Guard'],
	burn: ['RB', 'Q', 'Burn'],
	charge: ['LT', 'L', 'Charge'],
	beam: ['RT', 'K', 'Beam'],
} as const;
export type Action = keyof typeof bindings;
export const label = function (device: Device, action: Action) {
	return bindings[action][device === 'pad' ? 0 : device === 'keys' ? 1 : 2];
};
const buttons: Action[] = ['jump', 'dash', 'melee', 'fly', 'shield', 'burn', 'charge', 'beam'];
const keys = new Map<string, Action>([
	['Space', 'jump'],
	['ShiftLeft', 'dash'],
	['ShiftRight', 'dash'],
	['KeyJ', 'melee'],
	['KeyF', 'fly'],
	['KeyI', 'shield'],
	['KeyQ', 'burn'],
	['KeyL', 'charge'],
	['KeyK', 'beam'],
]);
const nav = new Map<string, Nav>([
	['ArrowDown', 'next'],
	['KeyS', 'next'],
	['ArrowUp', 'prev'],
	['KeyW', 'prev'],
	['ArrowLeft', 'left'],
	['KeyA', 'left'],
	['ArrowRight', 'right'],
	['KeyD', 'right'],
	['Space', 'accept'],
	['Enter', 'accept'],
	['Escape', 'back'],
	['KeyP', 'pause'],
]);
const axis = function (value = 0) {
	return Math.abs(value) < 0.23 ? 0 : value;
};
const stick = function (x: number, y: number) {
	const size = Math.max(1, Math.hypot(x, y));
	return { x: x / size, y: y / size };
};
interface Host {
	playing(): boolean;
	navigate(cmd: Nav): void;
	device(value: Device): void;
	unlock(): void;
}
export const controls = function (canvas: HTMLCanvasElement, host: Host, signal: AbortSignal) {
	const down = new Set<string>();
	const edges = new Set<Action>();
	const touched = new Map<number, Action>();
	const padHeld = new Set<Action>();
	const padLast = new Set<number>();
	let padDir: Point = { x: 0, y: 0 };
	let padAim: Point | null = null;
	let pointer: Point | null = null;
	let touchDir = { x: 0, y: 0 };
	let tracking: number | null = null;
	const blocked = new Set<number>();
	let owner: number | null = null;
	const joystick = document.getElementById('stick');
	const puck = joystick?.firstElementChild;
	const clear = function () {
		down.clear();
		edges.clear();
		touched.clear();
		padHeld.clear();
		padDir = touchDir = { x: 0, y: 0 };
		padAim = pointer = tracking = null;
		// Only suppress actions carried through a screen change. Other
		// buttons still work while the player holds a trigger.
		padLast.forEach(function (n) {
			blocked.add(n);
		});
		if (puck instanceof HTMLElement) puck.style.transform = '';
	};
	const point = function (ev: PointerEvent) {
		const rect = canvas.getBoundingClientRect();
		return { x: ((ev.clientX - rect.left) / rect.width) * 1280, y: ((ev.clientY - rect.top) / rect.height) * 720 };
	};
	const drag = function (ev: PointerEvent) {
		if (!joystick || !(puck instanceof HTMLElement)) return;
		const box = joystick.getBoundingClientRect();
		const r = box.width * 0.37;
		touchDir = stick(
			axis((ev.clientX - box.left - box.width / 2) / r),
			axis((ev.clientY - box.top - box.height / 2) / r),
		);
		puck.style.transform = 'translate(' + touchDir.x * r + 'px,' + touchDir.y * r + 'px)';
	};
	window.addEventListener(
		'keydown',
		function (e) {
			if (e.ctrlKey || e.metaKey || e.altKey) return;
			host.unlock();
			const action = keys.get(e.code);
			const command = nav.get(e.code);
			if (!action && !command) return;
			e.preventDefault();
			if (e.repeat) return;
			host.device('keys');
			if (command && (!host.playing() || command === 'pause' || command === 'back')) {
				host.navigate(command);
				return;
			}
			down.add(e.code);
			if (action) edges.add(action);
		},
		{ signal },
	);
	window.addEventListener(
		'keyup',
		function (e) {
			down.delete(e.code);
		},
		{ signal },
	);
	// Chord changes arrive as pointermove, including the intermediate release.
	const mouse = function (e: PointerEvent) {
		pointer = point(e);
		for (const [action, mask] of [
			['melee', 1],
			['beam', 2],
		] as const) {
			if (!(e.buttons & mask)) down.delete(action);
			else if (!down.has(action)) {
				down.add(action);
				edges.add(action);
			}
		}
	};
	window.addEventListener(
		'pointerdown',
		function (e) {
			host.unlock();
			const touch = e.pointerType !== 'mouse';
			host.device(touch ? 'touch' : 'keys');
			if (!host.playing() || !(e.target instanceof HTMLElement)) return;
			if (joystick?.contains(e.target)) {
				tracking = e.pointerId;
				joystick.setPointerCapture(tracking);
				drag(e);
				return;
			}
			const action = buttons.find(function (key) {
				return key === (e.target instanceof HTMLElement && e.target.dataset['action']);
			});
			if (action) {
				e.target.setPointerCapture(e.pointerId);
				touched.set(e.pointerId, action);
				edges.add(action);
			} else if (e.target === canvas && !touch) {
				canvas.setPointerCapture(e.pointerId);
				mouse(e);
			}
		},
		{ signal },
	);
	window.addEventListener(
		'pointermove',
		function (e) {
			if (tracking === e.pointerId) drag(e);
			if (e.pointerType === 'mouse' && pointer) mouse(e);
		},
		{ signal },
	);
	const release = function (e: PointerEvent) {
		touched.delete(e.pointerId);
		if (e.pointerId === tracking) {
			tracking = null;
			touchDir = { x: 0, y: 0 };
			if (puck instanceof HTMLElement) puck.style.transform = '';
		}
		if (e.pointerType === 'mouse') {
			down.delete('beam');
			down.delete('melee');
			pointer = null;
		}
	};
	window.addEventListener('pointerup', release, { signal });
	window.addEventListener('pointercancel', release, { signal });
	canvas.addEventListener(
		'contextmenu',
		function (e) {
			e.preventDefault();
		},
		{ signal },
	);

	let gamepads = true;
	const poll = function () {
		if (document.hidden || !gamepads || !navigator.getGamepads) return;
		let pads: (Gamepad | null)[] = [];
		try {
			pads = Array.from(navigator.getGamepads());
		} catch {
			gamepads = false;
		}
		const pad =
			pads.find(function (v) {
				return v?.index === owner;
			}) ??
			pads.find(function (v) {
				return (
					v &&
					(v.buttons.some(function (b) {
						return b.pressed;
					}) ||
						v.axes.slice(0, 2).some(function (a) {
							return Math.abs(a) > 0.55;
						}))
				);
			});
		if (!pad || (owner !== null && pad.index !== owner)) {
			if (owner !== null && host.playing()) host.navigate('pause');
			owner = null;
			padLast.clear();
			padHeld.clear();
			padDir = { x: 0, y: 0 };
			padAim = null;
			blocked.clear();
			return;
		}
		owner = pad.index;
		const now = new Set<number>();
		pad.buttons.forEach(function (b, n) {
			if (b.pressed || b.value > 0.4) now.add(n);
		});
		const x = axis(pad.axes[0]);
		const y = axis(pad.axes[1]);
		const ax = pad.axes[2] ?? 0;
		const ay = pad.axes[3] ?? 0;
		padAim = Math.hypot(ax, ay) >= 0.23 ? direction({ x: 0, y: 0 }, { x: ax, y: ay }) : null;
		padDir = stick(Number(now.has(15)) - Number(now.has(14)) || x, Number(now.has(13)) - Number(now.has(12)) || y);
		if (x < -0.55) now.add(14);
		if (x > 0.55) now.add(15);
		if (y < -0.55) now.add(12);
		if (y > 0.55) now.add(13);
		const fresh = [...now].filter(function (n) {
			return !padLast.has(n);
		});
		padLast.clear();
		now.forEach(function (n) {
			padLast.add(n);
		});
		if (fresh.length) {
			host.unlock();
			host.device('pad');
		}
		padHeld.clear();
		for (const n of blocked) if (!now.has(n)) blocked.delete(n);
		const playing = host.playing();
		if (playing) {
			buttons.forEach(function (action, n) {
				if (now.has(n) && !blocked.has(n)) padHeld.add(action);
				if (fresh.includes(n)) edges.add(action);
			});
			if (fresh.includes(9)) host.navigate('pause');
		} else {
			const commands: Partial<Record<number, Nav>> = {
				0: 'accept',
				1: 'back',
				9: 'pause',
				12: 'prev',
				13: 'next',
				14: 'left',
				15: 'right',
			};
			for (const n of fresh) {
				const cmd = commands[n];
				if (cmd) {
					host.navigate(cmd);
					break;
				}
			}
		}
	};
	const sample = function (s: Run): Input {
		const active = function (a: Action) {
			if (edges.has(a) || padHeld.has(a) || down.has(a)) return true;
			for (const code of down) if (keys.get(code) === a) return true;
			for (const touch of touched.values()) if (touch === a) return true;
			return false;
		};
		const dx = Number(down.has('KeyD') || down.has('ArrowRight')) - Number(down.has('KeyA') || down.has('ArrowLeft'));
		const dy = Number(down.has('KeyS') || down.has('ArrowDown')) - Number(down.has('KeyW') || down.has('ArrowUp'));
		const offset = viewOffset(s);
		const input = {
			...stick(dx || touchDir.x || padDir.x, dy || touchDir.y || padDir.y),
			aim: pointer && down.has('beam') ? direction({ x: s.p.x + offset.x, y: s.p.y + offset.y - 19 }, pointer) : padAim,
			jump: edges.has('jump'),
			fly: edges.has('fly'),
			burn: edges.has('burn'),
			dash: edges.has('dash'),
			melee: active('melee'),
			beam: active('beam'),
			shield: active('shield'),
			charge: active('charge'),
		};
		if (!s.freeze) edges.clear();
		return input;
	};
	return { poll, sample, clear };
};
