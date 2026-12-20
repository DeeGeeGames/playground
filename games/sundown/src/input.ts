import { clamp } from './model';

export type Device = 'pad' | 'keys' | 'touch';
export type Command =
	| 'ok'
	| 'back'
	| 'switch'
	| 'track'
	| 'rise'
	| 'sink'
	| 'brace'
	| 'fire'
	| 'nav'
	| 'pause'
	| 'boost'
	| 'center'
	| 'up'
	| 'down'
	| 'left'
	| 'right';
const padKeys: Command[] = [
	'ok',
	'back',
	'switch',
	'track',
	'sink',
	'rise',
	'brace',
	'fire',
	'nav',
	'pause',
	'boost',
	'center',
	'up',
	'down',
	'left',
	'right',
];
const keys = new Map<string, Command>([
	['KeyW', 'up'],
	['KeyS', 'down'],
	['KeyA', 'left'],
	['KeyD', 'right'],
	['KeyF', 'fire'],
	['KeyR', 'brace'],
	['ArrowLeft', 'left'],
	['ArrowUp', 'up'],
	['ArrowRight', 'right'],
	['ArrowDown', 'down'],
	['KeyE', 'rise'],
	['KeyQ', 'sink'],
	['KeyC', 'switch'],
	['KeyT', 'track'],
	['KeyM', 'nav'],
	['Tab', 'nav'],
	['Enter', 'ok'],
	['Escape', 'back'],
	['KeyX', 'back'],
	['Space', 'pause'],
	['ShiftLeft', 'boost'],
	['Home', 'center'],
	['Digit1', 'left'],
	['Digit2', 'up'],
	['Digit3', 'right'],
	['Digit4', 'down'],
]);
export type Axes = { x: number; y: number; lift: number; firing: boolean; using: boolean };
const axis = function (x: number) {
	return (Math.sign(x) * Math.max(0, Math.abs(x) - 0.2)) / 0.8;
};
type Scene = 'play' | 'menu' | 'orders';
export const bind = function (
	signal: AbortSignal,
	scene: () => Scene,
	send: (key: Command) => void,
	change: (mode: Device) => void,
	orbit: (x: number, y: number) => void,
	unlock: () => void,
	interrupt: () => void,
) {
	const held = new Set<string>();
	const pointers = new Map<number, Command>();
	let drag: { id: number; x: number; y: number } | undefined;
	let stick: { id: number; x: number; y: number; u: number; v: number } | undefined;
	let owner = -1,
		waiting = false;
	let last = new Set<number>();
	let nav = '',
		repeat = 0;
	const clear = function () {
		held.clear();
		pointers.clear();
		drag = stick = undefined;
		nav = '';
		waiting = owner >= 0;
	};
	const blur = function () {
		clear();
		interrupt();
	};
	window.addEventListener('blur', blur, { signal });
	document.addEventListener(
		'visibilitychange',
		() => {
			if (document.hidden) blur();
		},
		{ signal },
	);
	window.addEventListener(
		'keydown',
		function (e) {
			if (e.ctrlKey || e.metaKey || e.altKey) return;
			const k = keys.get(e.code);
			if (!k && !['KeyI', 'KeyJ', 'KeyK', 'KeyL'].includes(e.code)) return;
			e.preventDefault();
			if (e.repeat) return;
			unlock();
			change('keys');
			held.add(e.code);
			if (!k || (scene() === 'play' && (/^Key[WASD]$/.test(e.code) || e.code.startsWith('Arrow')))) return;
			if (scene() === 'play' && e.code === 'Escape') send('pause');
			else send(k);
		},
		{ signal },
	);
	window.addEventListener('keyup', e => held.delete(e.code), { signal });
	window.addEventListener('contextmenu', e => e.preventDefault(), { signal });
	window.addEventListener(
		'pointerdown',
		function (e) {
			unlock();
			change(e.pointerType === 'touch' ? 'touch' : 'keys');
			if (!(e.target instanceof Element) || scene() === 'menu') return;
			const target = e.target.closest('button');
			const cmd = padKeys.find(k => k === target?.dataset['hold']);
			if (target && cmd) {
				target.setPointerCapture(e.pointerId);
				pointers.set(e.pointerId, cmd);
				send(cmd);
				return;
			}
			if (target) return;
			e.target.setPointerCapture(e.pointerId);
			if (e.target.closest('.stick')) {
				const box = e.target.getBoundingClientRect();
				stick = { id: e.pointerId, x: box.left + box.width / 2, y: box.top + box.height / 2, u: 0, v: 0 };
				stick.u = clamp((e.clientX - stick.x) / 35, -1, 1);
				stick.v = clamp((e.clientY - stick.y) / 35, -1, 1);
			} else if (e.button === 2) {
				pointers.set(e.pointerId, 'fire');
				send('fire');
			} else if (!drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
		},
		{ signal, capture: true },
	);
	window.addEventListener(
		'pointermove',
		function (e) {
			if (stick?.id === e.pointerId) {
				stick.u = clamp((e.clientX - stick.x) / 35, -1, 1);
				stick.v = clamp((e.clientY - stick.y) / 35, -1, 1);
			}
			if (drag?.id === e.pointerId) {
				orbit((drag.x - e.clientX) * 0.006, (drag.y - e.clientY) * 0.004);
				drag.x = e.clientX;
				drag.y = e.clientY;
			}
		},
		{ signal },
	);
	const release = function (e: PointerEvent) {
		pointers.delete(e.pointerId);
		if (drag?.id === e.pointerId) drag = undefined;
		if (stick?.id === e.pointerId) stick = undefined;
	};
	for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
		window.addEventListener(name, release, { signal });
	const poll = function (dt: number, now: number): Axes {
		const pads = navigator.getGamepads?.() ?? [];
		if (owner >= 0 && !pads[owner]) {
			owner = -1;
			last.clear();
			blur();
		}
		const pad = pads[owner] ?? pads.find(p => p && (p.buttons.some(v => v.pressed) || p.axes.some(v => Math.abs(v) > 0.45)));
		const pressed = new Set<number>();
		let x = 0,
			y = 0;
		const on = function (code: string) {
			return Number(held.has(code));
		};
		if (pad) {
			owner = pad.index;
			const axes = pad.axes.slice(0, 4).map(axis);
			x = axes[0] ?? 0;
			y = axes[1] ?? 0;
			for (let i = 0; i < padKeys.length; i++) if (pad.buttons[i]?.pressed) pressed.add(i);
			if (waiting) {
				if (!pressed.size && axes.every(v => Math.abs(v) < 0.16)) waiting = false;
				x = y = 0;
			} else if (!document.hidden) {
				const rx = axes[2] ?? 0,
					ry = axes[3] ?? 0;
				const direction =
					Math.max(Math.abs(x), Math.abs(y)) < 0.48
						? ''
						: Math.abs(x) > Math.abs(y)
							? x > 0
								? 'right'
								: 'left'
							: y > 0
								? 'down'
								: 'up';
				const edges = [...pressed].filter(i => !last.has(i));
				if (edges.length || x || y || rx || ry) change('pad');
				if (edges.length) unlock();
				if (scene() !== 'menu' && (rx || ry)) orbit(rx * dt * 2.25, ry * dt * 1.35);
				for (const i of edges) {
					const k = padKeys[i];
					if (k) send(k);
					if (waiting || scene() === 'menu') break;
				}
				if (!waiting && !edges.length && direction && scene() === 'menu' && (nav !== direction || now > repeat)) {
					send(direction);
					repeat = now + (nav === direction ? 165 : 390);
				}
				nav = direction;
			}
			last = pressed;
		}
		const active = function (k: Command) {
			return (!waiting && pressed.has(padKeys.indexOf(k))) || [...pointers.values()].includes(k);
		};
		const dx = on('KeyL') - on('KeyJ'),
			dy = on('KeyK') - on('KeyI');
		if (scene() !== 'menu' && (dx || dy)) orbit(dx * dt * 2, dy * dt);
		return {
			x: on('KeyD') - on('KeyA') || on('ArrowRight') - on('ArrowLeft') || axis(stick?.u ?? 0) || (waiting ? 0 : x),
			y: on('KeyS') - on('KeyW') || on('ArrowDown') - on('ArrowUp') || axis(stick?.v ?? 0) || (waiting ? 0 : y),
			lift: Number(active('rise') || held.has('KeyE')) - Number(active('sink') || held.has('KeyQ')),
			firing: active('fire') || held.has('KeyF'),
			using: active('ok') || held.has('Enter'),
		};
	};
	return { clear, poll };
};
