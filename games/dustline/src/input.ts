import { createGamepadReader } from '../../../shared/input';

export type Device = 'pad' | 'keys' | 'touch';
export type Command = 'up' | 'down' | 'left' | 'right' | 'next' | 'prev' | 'ok' | 'back' | 'pause' | 'fire' | 'brace' | 'board' | 'guard' | 'balance';
const keys = new Map<string, Command>([
	['KeyW','up'], ['ArrowUp','up'], ['KeyS','down'], ['ArrowDown','down'], ['KeyA','left'], ['ArrowLeft','left'],
	['KeyD','right'], ['ArrowRight','right'], ['KeyQ','prev'], ['KeyE','next'], ['Enter','ok'], ['Escape','back'],
	['Space','pause'], ['KeyF','fire'], ['KeyB','board'], ['KeyR','brace'], ['KeyG','guard'],
	['BracketLeft','brace'], ['BracketRight','fire'], ['Digit1','left'], ['Digit2','up'], ['Digit3','right'], ['Digit4','balance'],
]);
const viewKeys = new Set(['KeyJ','KeyL','KeyI','KeyK','Home']);
const buttons = new Map<number, Command>([
	[0,'ok'], [1,'back'], [2,'guard'], [3,'board'], [4,'prev'], [5,'next'], [6,'brace'], [7,'fire'], [9,'pause'],
	[12,'up'], [13,'down'], [14,'left'], [15,'right'],
]);
export const bind = function (signal: AbortSignal, send: (cmd: Command) => void, change: (d: Device) => void,
	unlock: () => void, interrupt: () => void, atHelm: () => boolean,
	canOrbit: () => boolean, orbit: (x: number, y: number, reset: boolean) => void) {
	const readGamepads = createGamepadReader(signal);
	let drag: { id: number; x: number; y: number } | undefined;
	const held = new Set<string>();
	const pointers = new Map<number, string>();
	let padX = 0, padY = 0;
	let last = new Set<number>();
	let active = -1;
	let waiting = false;
	let waitForStick = false;
	let direction = '';
	let repeat = 0;
	const clear = function () {
		held.clear(); pointers.clear(); drag = undefined;
		padX = padY = 0;
		waiting = true;
		waitForStick = active !== -1;
	};
	const blur = function () { clear(); interrupt(); };
	window.addEventListener('blur', blur, { signal });
	document.addEventListener('visibilitychange', function () { if (document.hidden) blur(); }, { signal });
	window.addEventListener('keydown', function (e) {
		const cmd = keys.get(e.code);
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		if (canOrbit() && viewKeys.has(e.code)) {
			e.preventDefault();
			if (e.code === 'Home') orbit(0, 0, true);
			else held.add(e.code);
			change('keys');
			return;
		}
		if (!cmd) return;
		e.preventDefault();
		if (e.repeat) return;
		unlock(); change('keys');
		if (atHelm() && (e.code.startsWith('Arrow') || /^Key[ASDW]$/.test(e.code))) held.add(cmd);
		else send(cmd);
	}, { signal });
	window.addEventListener('keyup', function (e) { held.delete(keys.get(e.code) ?? e.code); }, { signal });
	window.addEventListener('pointerdown', function (e) {
		unlock();
		change(e.pointerType === 'touch' ? 'touch' : 'keys');
		if (!(e.target instanceof Element)) return;
		if (canOrbit() && !drag && e.button === 0 && !e.target.closest('button') && (atHelm() || e.target.closest('.shipArt'))) {
			e.target.setPointerCapture(e.pointerId);
			drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
		}
		const target = e.target.closest('[data-steer]');
		const key = target?.getAttribute('data-steer');
		if (target && key) {
			e.preventDefault();
			target.setPointerCapture(e.pointerId);
			pointers.set(e.pointerId, key);
		}
	}, { signal, capture: true });
	window.addEventListener('pointermove', function (e) {
		if (drag?.id !== e.pointerId || !canOrbit()) return;
		orbit((drag.x - e.clientX) * .008, (e.clientY - drag.y) * .006, false);
		drag.x = e.clientX; drag.y = e.clientY;
	}, { signal });
	const release = function (e: PointerEvent) {
		pointers.delete(e.pointerId);
		if (drag?.id === e.pointerId) drag = undefined;
	};
	window.addEventListener('pointerup', release, { signal });
	window.addEventListener('pointercancel', release, { signal });
	window.addEventListener('lostpointercapture', release, { signal });
	const poll = function (now: number, dt: number) {
		if (canOrbit()) {
			const dx = Number(held.has('KeyL')) - Number(held.has('KeyJ'));
			const dy = Number(held.has('KeyI')) - Number(held.has('KeyK'));
			if (dx || dy) orbit(dx*dt*1.7,dy*dt,false);
		}
		const pads = readGamepads();
		if (active !== -1 && !pads[active]) {
			active = -1; last.clear(); blur();
		}
		const pad = pads[active] ?? pads.find(p => p && (p.buttons.some(v => v.pressed) || p.axes.some(v => Math.abs(v) > .52)));
		if (!pad) { waiting = false; return; }
		active = pad.index;
		const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0;
		const rx = pad.axes[2] ?? 0, ry = pad.axes[3] ?? 0;
		// A held camera stick should neither spin the paused view after
		// interruption nor prevent a new order on the other controls.
		if (Math.max(Math.abs(rx), Math.abs(ry)) < .22) waitForStick = false;
		const pressed = new Set([...buttons.keys()].filter(i => pad.buttons[i]?.pressed));
		if (canOrbit() && pad.buttons[11]?.pressed) pressed.add(11);
		if (document.hidden || waiting) {
			last = pressed;
			if (!document.hidden && !pressed.size && Math.hypot(x, y) < .32) waiting = false;
			return;
		}
		const helm = atHelm();
		const axis = function (v: number) { return Math.abs(v) < .22 ? 0 : Math.sign(v) * (Math.abs(v) - .22) / .78; };
		if (canOrbit() && !waitForStick) {
			const lookX = axis(rx), lookY = axis(ry);
			const reset = pressed.has(11) && !last.has(11);
			if (lookX || lookY || reset) {
				change('pad');
				orbit(lookX*dt*1.8, -lookY*dt*1.18, reset);
			}
		}
		padX = helm ? axis(x) : 0;
		padY = helm ? -axis(y) : 0;
		const nav: Command | undefined = helm || Math.max(Math.abs(x), Math.abs(y)) < .52 ? undefined :
			Math.abs(x) > Math.abs(y) ? x > 0 ? 'right' : 'left' : y > 0 ? 'down' : 'up';
		if (padX || padY) change('pad');
		const edges = [...pressed].filter(i => !last.has(i));
		const cmd = edges.length > 0;
		if (cmd || (nav && (nav !== direction || now > repeat))) {
			unlock(); change('pad');
			for (const i of edges) {
				const action = buttons.get(i);
				if (action) send(action);
				if (!helm || waiting) break;
			}
			if (!cmd && nav) send(nav);
			repeat = now + (nav === direction ? 150 : 370);
		}
		direction = nav ?? '';
		last = pressed;
	};
	const on = function (key: string) { return Number(held.has(key) || [...pointers.values()].includes(key)); };
	return {
		clear, poll,
		yaw() { return on('right') - on('left') || padX; },
		thrust() { return on('up') - on('down') || padY; },
	};
};
