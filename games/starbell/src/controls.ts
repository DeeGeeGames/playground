import type { Combat, Input } from './combat';

export type Device = 'keys' | 'pad' | 'touch' | 'mouse';
export const bindings = {
	keys: ['Arrows / WASD', 'Space / Z', 'Shift / X', 'C / Enter', 'Esc / P'],
	pad: ['Stick / D-pad', 'A / RT', 'B / RB', 'X / Y', 'Menu'],
	touch: ['Slide anywhere', 'While dragging', 'Twirl', 'Burst', 'Ⅱ'],
	mouse: ['Drag', 'Left hold', 'Right click', 'Middle click', 'Ⅱ'],
} as const;
const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS',
	'Space', 'Enter', 'KeyZ', 'KeyX', 'KeyC', 'ShiftLeft', 'ShiftRight', 'KeyP', 'Escape', 'Tab'];
type Command = 'next' | 'previous' | 'confirm' | 'back' | 'pause';
interface Actions {
	playing: () => boolean;
	command: (command: Command) => void;
	unlock: () => void;
	device: (d: Device) => void;
}
const empty = function (): Input {
	return { dx: 0, dy: 0, cast: false, twirl: false, burst: false };
};

export const controls = function (root: HTMLElement, canvas: HTMLCanvasElement, actions: Actions, signal: AbortSignal) {
	const down = new Set<string>();
	const pressed = new Map<number, string>();
	let finger: { id: number; x: number; y: number; tx: number; ty: number; mouse: boolean } | null = null;
	let device: Device = navigator.maxTouchPoints > 0 ? 'touch' : 'keys';
	let pad = empty();
	let canPoll = true;
	const gamepad = function () {
		if (!canPoll) return;
		try {
			return navigator.getGamepads?.().find(g => g?.connected);
		} catch {
			// An embedding page can disallow the Gamepad API.
			canPoll = false;
			return undefined;
		}
	};
	const stick = function (x: number, y: number) {
		const knob = root.querySelector<HTMLElement>('.stick i');
		if (knob) knob.style.transform = 'translate(' + x * 73 + '%, ' + y * 73 + '%)';
	};
	let lastButtons: boolean[] = [];
	let previousDir = 0;
	let twirl = false;
	let burst = false;
	const select = function (value: Device) {
		if (device === value) return;
		device = value;
		actions.device(value);
	};
	const clear = function () {
		down.clear();
		pressed.clear();
		finger = null;
		twirl = false;
		burst = false;
	};
	window.addEventListener('keydown', function (e) {
		if (e.metaKey || e.ctrlKey || e.altKey || !keys.includes(e.code)) return;
		e.preventDefault();
		if (e.repeat) return;
		actions.unlock();
		select('keys');
		down.add(e.code);
		if (e.code === 'KeyP' || e.code === 'Escape') {
			actions.command(e.code === 'Escape' ? 'back' : 'pause');
		} else if (!actions.playing()) {
			if (['Space', 'Enter', 'KeyZ'].includes(e.code)) actions.command('confirm');
			else if (e.code === 'KeyX') actions.command('back');
			else if (['ArrowUp', 'ArrowLeft', 'KeyW', 'KeyA'].includes(e.code) || (e.code === 'Tab' && e.shiftKey)) actions.command('previous');
			else if (['ArrowDown', 'ArrowRight', 'KeyS', 'KeyD', 'Tab'].includes(e.code)) actions.command('next');
		} else if (['ShiftLeft', 'ShiftRight', 'KeyX'].includes(e.code)) twirl = true;
		else if (['Enter', 'KeyC'].includes(e.code)) burst = true;
	}, { signal });
	window.addEventListener('keyup', e => down.delete(e.code), { signal });
	root.addEventListener('contextmenu', e => e.preventDefault(), { signal });
	root.addEventListener('pointerdown', function (e) {
		actions.unlock();
		const mouse = e.pointerType === 'mouse';
		select(mouse ? 'mouse' : 'touch');
		if (!actions.playing() || !(e.target instanceof Element)) return;
		const action = e.target.closest('button')?.dataset['action'];
		if (action === 'pause') return;
		if (action === 'twirl' || e.button === 2) {
			twirl = true;
			pressed.set(e.pointerId, 'twirl');
		} else if (action === 'burst' || e.button === 1) {
			burst = true;
			pressed.set(e.pointerId, 'burst');
		} else if (!finger) {
			finger = { id: e.pointerId, x: e.clientX, y: e.clientY, tx: e.clientX, ty: e.clientY, mouse };
		}
		root.setPointerCapture(e.pointerId);
		e.preventDefault();
	}, { signal });
	root.addEventListener('pointermove', function (e) {
		if (e.pointerType === 'mouse' && finger && !pressed.has(e.pointerId)) {
			if ((e.buttons & 1) === 0) finger = null;
			if ((e.buttons & 2) !== 0) twirl = true;
			if ((e.buttons & 4) !== 0) burst = true;
		}
		if (finger && e.pointerId === finger.id) {
			finger.tx = e.clientX;
			finger.ty = e.clientY;
		}
	}, { signal });
	const lift = function (e: PointerEvent) {
		pressed.delete(e.pointerId);
		if (e.pointerId === finger?.id) {
			finger = null;
			stick(0, 0);
		}
	};
	root.addEventListener('pointerup', lift, { signal });
	root.addEventListener('pointercancel', lift, { signal });
	root.addEventListener('lostpointercapture', lift, { signal });
	window.addEventListener('blur', clear, { signal });
	const poll = function () {
		const source = gamepad();
		if (!source) {
			if (lastButtons.length && actions.playing() && device === 'pad') actions.command('pause');
			lastButtons = [];
			previousDir = 0;
			pad = empty();
			return;
		}
		const held = source.buttons.map(b => b.pressed || b.value > 0.5);
		const edge = function (index: number) { return held[index] && !lastButtons[index]; };
		const axis = function (index: number, neg: number, pos: number) {
			const value = source.axes[index] ?? 0;
			if (held[neg] || held[pos]) return held[neg] ? -1 : 1;
			return Math.abs(value) > 0.2 ? value : 0;
		};
		const dx = axis(0, 14, 15);
		const dy = axis(1, 12, 13);
		const d = Math.abs(dx) > Math.abs(dy) ? dx : dy;
		const dir = Math.abs(d) >= 0.56 ? Math.sign(d) : 0;
		const moved = dir && previousDir !== dir;
		if (moved || held.some((_, i) => edge(i))) {
			actions.unlock();
			select('pad');
		}
		pad = { dx, dy, cast: !!(held[0] || held[7]), twirl: !!(held[1] || held[5]), burst: !!(held[2] || held[3]) };
		if (edge(9)) actions.command('pause');
		else if (!actions.playing()) {
			if (edge(1)) actions.command('back');
			else if (edge(0)) actions.command('confirm');
			else if (moved) actions.command(dir > 0 ? 'next' : 'previous');
		}
		previousDir = dir;
		lastButtons = held;
	};
	const sample = function (c: Combat, auto: boolean): Input {
		const key = function (first: string, second: string) { return Number(down.has(first) || down.has(second)); };
		let dx = key('ArrowRight', 'KeyD') - key('ArrowLeft', 'KeyA') || pad.dx;
		let dy = key('ArrowDown', 'KeyS') - key('ArrowUp', 'KeyW') || pad.dy;
		if (finger) {
			if (finger.mouse) {
				const box = canvas.getBoundingClientRect();
				dx = ((finger.tx - box.left) * 960 / box.width - c.hero.x) / 21;
				dy = ((finger.ty - box.top) * 540 / box.height - c.hero.y) / 21;
			} else {
				dx = (finger.tx - finger.x) / 32;
				dy = (finger.ty - finger.y) / 32;
				const dist = Math.max(1, Math.hypot(dx, dy));
				stick(dx / dist, dy / dist);
				finger.x = finger.tx - dx / dist * 32;
				finger.y = finger.ty - dy / dist * 32;
			}
		}
		const input = {
			dx, dy, cast: auto || !!finger || !!key('Space', 'KeyZ') || pad.cast,
			twirl: twirl || pad.twirl || down.has('KeyX') || !!key('ShiftLeft', 'ShiftRight'),
			burst: burst || pad.burst || !!key('KeyC', 'Enter'),
		};
		twirl = false;
		burst = false;
		return input;
	};
	return { sample, poll, clear, device: function () { return device; } };
};
