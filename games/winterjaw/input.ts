import { clamp } from './world';
import type { Input } from './game';

export type Device = 'pad' | 'keys' | 'touch';
export type Command = 'up' | 'down' | 'left' | 'right' | 'accept' | 'back' | 'pause' | 'map' | 'growth' | 'guide' | 'erase' | 'finish';
const keys = new Map<string, Command>([
	['ArrowUp', 'up'], ['ArrowDown', 'down'], ['ArrowLeft', 'left'], ['ArrowRight', 'right'],
	['KeyW', 'up'], ['KeyS', 'down'], ['KeyA', 'left'], ['KeyD', 'right'], ['Enter', 'accept'], ['Space', 'accept'],
	['Escape', 'back'], ['Tab', 'map'], ['KeyM', 'map'], ['KeyG', 'growth'], ['KeyP', 'pause'], ['Backspace', 'erase'], ['F1', 'guide'],
]);
const bindings = {
	bite: ['KeyJ', 'Mouse0'], leap: ['KeyQ', 'KeyK'], dodge: ['Space', 'Mouse2'], howl: ['KeyR'], use: ['KeyE', 'Enter'],
	lock: ['KeyF', 'Mouse1'], sprint: ['ShiftLeft', 'ShiftRight'], scent: ['KeyC', 'ControlLeft'],
};
const action = ['use', 'dodge', 'bite', 'leap', 'lock', 'howl', 'scent', 'sprint'] as const;
type Action = typeof action[number];
const menu: (Command | undefined)[] = ['accept', 'back', 'erase', 'finish', undefined, undefined, undefined, undefined,
	'map', 'pause', undefined, undefined, 'up', 'down', 'left', 'right'];
const dead = function(v: number) { return Math.sign(v) * Math.max(0, (Math.abs(v) - 0.16) / 0.84); };
const stick = function() { return { id: -1, x: 0, y: 0, startX: 0, startY: 0 }; };
export const controls = function(surface: HTMLElement, signal: AbortSignal, handlers: {
	playing: () => boolean; command: (command: Command) => void; gesture: () => void;
	naming: (key: string) => boolean; device: (mode: Device) => void; blur: () => void;
}) {
	const held = new Set<string>();
	const pending = new Set<string>();
	const left = stick(), right = stick();
	const fingers = new Map<number, string>();
	let device: Device = matchMedia('(pointer:coarse)').matches ? 'touch' : 'keys';
	let pad: Gamepad | undefined;
	let lastButtons: boolean[] = [];
	const suppressed = new Set<number>();
	let reconnecting = false;
	let looking = false;
	let repeat = '';
	let neutral = true;
	let hold = 0;
	let panX = 0, panY = 0;
	const set = function(mode: Device) {
		if (device === mode) return;
		device = mode;
		handlers.device(mode);
	};
	const press = function(code: string) {
		if (!held.has(code)) pending.add(code);
		held.add(code);
	};
	const clear = function() {
		neutral = true;
		lastButtons.forEach((down, i) => { if (down) suppressed.add(i); });
		looking = false;
		held.clear();
		pending.clear();
		fingers.clear();
		Object.assign(left, stick());
		Object.assign(right, stick());
		panX = panY = 0;
	};
	const blur = function() { clear(); handlers.blur(); };
	window.addEventListener('blur', blur, { signal });
	window.addEventListener('gamepaddisconnected', function(e) {
		if (pad?.index === e.gamepad.index) {
			pad = undefined;
			lastButtons = [];
			if (device === 'pad') {
				reconnecting = true;
				blur();
			}
		}
	}, { signal });
	window.addEventListener('keydown', function(e) {
		if (e.altKey || e.metaKey || e.ctrlKey && e.code !== 'ControlLeft') return;
		const cmd = keys.get(e.code);
		if (!cmd && !Object.values(bindings).flat().includes(e.code) && e.key.length > 1) return;
		e.preventDefault();
		if (e.repeat) return;
		set('keys');
		handlers.gesture();
		if (handlers.naming(e.key)) return;
		if (!handlers.playing()) {
			if (cmd) handlers.command(cmd);
		} else if (cmd === 'back' || cmd === 'pause' || cmd === 'map' || cmd === 'growth' || cmd === 'guide') handlers.command(cmd);
		else press(e.code);
	}, { signal });
	window.addEventListener('keyup', function(e) { held.delete(e.code); }, { signal });
	window.addEventListener('contextmenu', e => e.preventDefault(), { signal });
	// While one button is held, other presses and releases arrive as pointermove.
	const mouseButton = function(e: PointerEvent) {
		const mask = [1, 4, 2][e.button];
		if (!mask) return;
		const code = 'Mouse' + e.button;
		if (!(e.buttons & mask)) {
			if (e.button === 1 && held.has(code) && !looking) pending.add(code);
			held.delete(code);
			return;
		}
		if (e.target instanceof Element && e.target.closest('button')) return;
		if (e.button === 1) {
			e.preventDefault();
			looking = false;
			held.add(code);
		} else press(code);
	};
	window.addEventListener('pointerdown', function(e) {
		set(e.pointerType === 'mouse' ? 'keys' : 'touch');
		handlers.gesture();
		if (!handlers.playing()) return;
		if (e.pointerType === 'mouse') return mouseButton(e);
		const button = e.target instanceof Element ? e.target.closest('button') : null;
		const code = button?.dataset['act'];
		if (button && !code) return;
		if (code) {
			press(code);
			fingers.set(e.pointerId, code);
		} else {
			const use = e.clientX < innerWidth * 0.48 ? left : right;
			if (use.id >= 0) return;
			Object.assign(use, { id: e.pointerId, startX: e.clientX, startY: e.clientY });
		}
		if (e.target instanceof HTMLElement) e.target.setPointerCapture(e.pointerId);
	}, { signal });
	window.addEventListener('pointermove', function(e) {
		if (!handlers.playing()) return;
		if (e.pointerType === 'mouse') {
			if (e.button >= 0) mouseButton(e);
			if (held.has('Mouse1') && surface.contains(e.target instanceof Node ? e.target : null)) {
				if (e.movementX || e.movementY) looking = true;
				panX += e.movementX * 0.006;
				panY += e.movementY * 0.006;
			}
			return;
		}
		const use = left.id === e.pointerId ? left : right.id === e.pointerId ? right : undefined;
		if (use) {
			use.x = clamp((e.clientX - use.startX) / 45, -1, 1);
			use.y = clamp((e.clientY - use.startY) / 45, -1, 1);
		}
	}, { signal });
	const release = function(e: PointerEvent) {
		if (e.pointerType === 'mouse') {
			if (e.type === 'pointercancel') {
				for (const code of ['Mouse0', 'Mouse1', 'Mouse2']) held.delete(code);
			} else mouseButton(e);
			return;
		}
		const code = fingers.get(e.pointerId);
		if (code) held.delete(code);
		fingers.delete(e.pointerId);
		for (const axis of [left, right]) if (e.pointerId === axis.id) Object.assign(axis, stick());
	};
	window.addEventListener('pointerup', function(e) { release(e); handlers.gesture(); }, { signal });
	window.addEventListener('pointercancel', release, { signal });
	const key = function(code: string) { return held.has(code) ? 1 : 0; };
	let denied = false;
	const readPads = function() {
		if (denied) return [];
		try { return navigator.getGamepads?.() ?? []; }
		catch {
			denied = true;
			return [];
		}
	};
	const poll = function(dt: number) {
		const pads = readPads();
		const active = pads.find(p => p?.connected && (p.buttons.some(b => b.pressed) || p.axes.some(v => Math.abs(v) > 0.28)));
		pad = active ?? pads[pad?.index ?? 0] ?? pads.find(p => p?.connected) ?? undefined;
		// Reconnecting with Confirm held must not dismiss the disconnect pause.
		if (reconnecting && pad?.connected && !active) reconnecting = false;
		if (active && !reconnecting) set('pad');
		const buttons = reconnecting ? [] : pad?.buttons.map(b => b.pressed) ?? [];
		for (const i of suppressed) if (!buttons[i]) suppressed.delete(i);
		const axis = function(i: number) { return device === 'pad' && !reconnecting ? dead(pad?.axes[i] ?? 0) : 0; };
		const x = axis(0), y = axis(1);
		const wasPlaying = handlers.playing();
		const before = lastButtons;
		lastButtons = buttons;
		const edge = function(i: number) { return buttons[i] && !before[i]; };
		if (buttons.some((_, i) => edge(i))) handlers.gesture();
		if (wasPlaying) {
			if (edge(9)) handlers.command('pause');
			else if (edge(8) || edge(15)) handlers.command('map');
			else if (edge(12)) handlers.command('growth');
			else if (edge(13)) handlers.command('guide');
			repeat = '';
		} else {
			const dir = buttons[12] || y < -0.55 ? 'up' : buttons[13] || y > 0.55 ? 'down'
				: buttons[14] || x < -0.55 ? 'left' : buttons[15] || x > 0.55 ? 'right' : undefined;
			hold -= dt;
			if (!dir) neutral = false;
			if (!neutral && dir && (dir !== repeat || hold <= 0)) {
				handlers.command(dir);
				hold = dir !== repeat ? 0.36 : 0.15;
			} else {
				const i = buttons.findIndex((_, i) => i < 12 && edge(i));
				const c = menu[i];
				if (c) handlers.command(c);
			}
			repeat = dir ?? '';
		}
		const down = function(name: Action, continuous = false) {
			const i = action.indexOf(name);
			return Boolean((continuous ? buttons[i] && !suppressed.has(i) : edge(i)) || bindings[name].some(code => pending.has(code) || continuous && held.has(code)) ||
				pending.has(name) || continuous && held.has(name));
		};
		const state: Input = {
			dx: x + left.x + key('KeyD') - key('KeyA'), dz: -y - left.y + key('KeyW') - key('KeyS'),
			bite: down('bite', true), use: down('use'), dodge: down('dodge'), leap: down('leap'), howl: down('howl'), lock: down('lock'),
			sprint: down('sprint', true), scent: down('scent', true),
		};
		const yaw = panX + (axis(2) + right.x + key('ArrowRight') - key('ArrowLeft')) * dt * 2.65;
		const pitch = panY + (axis(3) + right.y + key('ArrowDown') - key('ArrowUp')) * dt * 1.35;
		panX = panY = 0;
		pending.clear();
		return { state, yaw, pitch, wasPlaying };
	};
	const rumble = function(strength: number) {
		if (device !== 'pad') return;
		void pad?.vibrationActuator?.playEffect?.('dual-rumble', {
			duration: 120, strongMagnitude: strength, weakMagnitude: strength * 0.65,
		}).catch(() => undefined);
	};
	return { poll, clear, rumble, device: () => device, left };
};
