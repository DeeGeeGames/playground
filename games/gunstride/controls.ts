import { createGamepadReader } from '../../shared/input';
import type { Camera } from './view';

export type Device = 'pad' | 'keys' | 'touch';
export type Action = 'ok' | 'back' | 'pause' | 'left' | 'right' | 'up' | 'down' | 'prev' | 'next' | 'reroll' | 'disconnect';
const bindings = new Map<string, Action>([
	['Enter', 'ok'], ['Space', 'ok'], ['Escape', 'back'], ['KeyP', 'pause'],
	['KeyW', 'up'], ['KeyS', 'down'], ['KeyA', 'left'], ['KeyD', 'right'],
	['ArrowLeft', 'left'], ['ArrowRight', 'right'], ['ArrowUp', 'up'], ['ArrowDown', 'down'],
	['KeyQ', 'prev'], ['KeyE', 'next'], ['KeyR', 'reroll'],
]);
const padKeys: [number, Action][] = [
	[0,'ok'], [1,'back'], [2,'reroll'], [4,'prev'], [5,'next'], [9,'pause'],
	[12,'up'], [13,'down'], [14,'left'], [15,'right'],
];
export const controls = function (host: HTMLElement, stick: HTMLElement, cam: Camera, playing: () => boolean,
	act: (a: Action) => void, device: (mode: Device) => void, unlock: () => void, sensitivity: () => number) {
	const events = new AbortController();
	const readGamepads = createGamepadReader(events.signal);
	const options = {signal: events.signal};
	const keys = new Set<string>();
	let boost = false, focus = false, waitForCenter = false, reconnect = false;
	let move: {id: number, x: number, y: number, dx: number, dy: number} | undefined;
	let look: {id: number, x: number, y: number} | undefined;
	const clear = function () {
		boost = false;
		focus = false;
		waitForCenter = true;
		keys.clear();
		move = look = undefined;
		stick.hidden = true;
	};
	window.addEventListener('keydown', function (e) {
		if (e.altKey || e.ctrlKey || e.metaKey) return;
		const action = bindings.get(e.code);
		if (action) e.preventDefault();
		if (e.repeat) return;
		device('keys');
		unlock();
		keys.add(e.code);
		if (playing() && ['Space','ShiftLeft','ShiftRight'].includes(e.code)) boost = true;
		else if (action) act(action);
	}, options);
	window.addEventListener('keyup', e => keys.delete(e.code), options);
	host.addEventListener('contextmenu', e => e.preventDefault(), options);
	host.addEventListener('pointerdown', function (e) {
		unlock();
		const touch = e.pointerType !== 'mouse';
		device(touch ? 'touch' : 'keys');
		if (!playing()) return;
		const target = e.target instanceof Element ? e.target.closest('button') : null;
		if (target) {
			if (target.dataset['boost']) boost = true;
			return;
		}
		host.setPointerCapture(e.pointerId);
		if (touch && e.clientX < innerWidth * .49 && !move) {
			move = {id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0};
			stick.style.left = e.clientX + 'px';
			stick.style.top = e.clientY + 'px';
			stick.style.setProperty('--x', '0px');
			stick.style.setProperty('--y', '0px');
			stick.hidden = false;
		} else if (!look) look = {id: e.pointerId, x: e.clientX, y: e.clientY};
	}, options);
	const mouseButtons = function (e: MouseEvent) {
		if (playing()) focus = Boolean(e.buttons & 2);
	};
	host.addEventListener('mousedown', mouseButtons, options);
	window.addEventListener('mouseup', mouseButtons, options);
	host.addEventListener('pointermove', function (e) {
		if (move?.id === e.pointerId) {
			const dx = e.clientX - move.x, dy = e.clientY - move.y;
			const d = Math.max(35, Math.hypot(dx, dy));
			move.dx = dx / d;
			move.dy = dy / d;
			stick.style.setProperty('--x', move.dx * 35 + 'px');
			stick.style.setProperty('--y', move.dy * 35 + 'px');
		}
		if (look?.id === e.pointerId) {
			cam.yaw += (e.clientX - look.x) * .006 * sensitivity();
			cam.pitch += (e.clientY - look.y) * .003 * sensitivity();
			look.x = e.clientX;
			look.y = e.clientY;
		}
	}, options);
	const release = function (e: PointerEvent) {
		if (e.pointerType === 'mouse') focus = false;
		if (move?.id === e.pointerId) {
			move = undefined;
			stick.hidden = true;
		}
		if (look?.id === e.pointerId) look = undefined;
	};
	for (const name of ['pointerup', 'pointercancel','lostpointercapture'] as const) host.addEventListener(name, release, options);
	let index = -1, previous = new Set<number>(), repeat = 0;
	let lastAxis: Action | undefined;
	const readySlots = new Set<number>();
	const disconnected = function () {
		index = -1;
		previous.clear();
		reconnect = true;
		readySlots.clear();
		clear();
		act('disconnect');
	};
	window.addEventListener('gamepaddisconnected', function (e) {
		readySlots.delete(e.gamepad.index);
		if (e.gamepad.index === index) disconnected();
	}, options);
	const poll = function (dt: number) {
		const pads = readGamepads();
		if (index >= 0 && !pads[index]) disconnected();
		if (reconnect) {
			// A different idle pad cannot release a button held across reconnection.
			for (const i of readySlots) if (!pads[i]?.connected) readySlots.delete(i);
			for (const p of pads) {
				if (p?.connected && p.buttons.every(b => !b.pressed) && p.axes.every(a => Math.abs(a) < .23)) readySlots.add(p.index);
			}
		}
		const pad = pads[index] ?? pads.find(p => p?.connected && (!reconnect || readySlots.has(p.index)) &&
			(p.buttons.some(b => b.pressed) || p.axes.some(a => Math.abs(a) > .23)));
		const axis = function (n: number) {
			const v = pad?.axes[n] ?? 0;
			return Math.sign(v) * Math.max(0, Math.abs(v) - .19) / .81;
		};
		const lx = axis(0), ly = axis(1), rx = axis(2), ry = axis(3);
		const down = new Set<number>();
		const wasPlaying = playing();
		if (pad) {
			index = pad.index;
			reconnect = false;
			pad.buttons.forEach((b, i) => { if (b.pressed) down.add(i); });
			const fresh = Array.from(down).some(i => !previous.has(i));
			if (fresh || Math.hypot(lx, ly, rx, ry) > .08) device('pad');
			if (fresh) unlock();
			if (wasPlaying && [0, 5, 6].some(i => down.has(i) && !previous.has(i))) boost = true;
			for (const [id, action] of padKeys) {
				if (down.has(id) && !previous.has(id) && (!wasPlaying || id === 9 || id === 1)) {
					act(action);
					break;
				}
			}
			const dir = Math.abs(lx) > Math.abs(ly) ? lx > .48 ? 'right' : lx < -.48 ? 'left' : undefined :
				ly > .48 ? 'down' : ly < -.48 ? 'up' : undefined;
			repeat -= dt;
			if (!dir) waitForCenter = false;
			if (!waitForCenter && !wasPlaying && !playing() && dir && (dir !== lastAxis || repeat < 0) && !fresh) {
				act(dir);
				repeat = dir !== lastAxis ? .17 : .3;
			}
			lastAxis = dir;
		}
		previous = down;
		const key = function (code: string) { return Number(keys.has(code)); };
		const x = key('KeyD') - key('KeyA') + lx + (move?.dx ?? 0);
		const z = key('KeyS') - key('KeyW') + ly + (move?.dy ?? 0);
		const length = Math.max(1, Math.hypot(x, z));
		if (wasPlaying && playing()) {
			cam.yaw += (key('ArrowRight') - key('ArrowLeft') + rx) * dt * 3.3 * sensitivity();
			cam.pitch += (key('ArrowDown') - key('ArrowUp') + ry) * dt * 1.4 * sensitivity();
			cam.pitch = Math.max(.12, Math.min(.66, cam.pitch));
		}
		const cos = Math.cos(cam.yaw), sin = Math.sin(cam.yaw);
		const command = {x: (x * cos - z * sin) / length, z: (x * sin + z * cos) / length,
			yaw: cam.yaw, focus: focus || down.has(7) || keys.has('KeyF'), boost};
		boost = false;
		return command;
	};
	return {poll, clear, dispose() { events.abort(); }};
};
