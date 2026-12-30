import { specs } from './armory';
import { distance, screen, type Command, type Screen } from './command';
import { options, type Device, type createMenu } from './menu';
import { angle, clamp, minPitch, maxPitch } from './sim-space';

const keymap: Record<string, string> = {
	Escape: 'menu', Space: 'pause', KeyT: 'slow', Tab: 'toggle', KeyH: 'hold', KeyR: 'auto',
	KeyC: 'secure', KeyV: 'view', KeyE: 'align', KeyQ: 'center', BracketLeft: 'prev', BracketRight: 'next',
	Digit1: 'one', Digit2: 'two', Digit3: 'three', Equal: 'in', Minus: 'out', KeyX: 'group', Backspace: 'clear',
};
const nav: Record<string, string> = {
	ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
	KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Enter: 'accept', Space: 'accept', Escape: 'back',
};
const padMenu = ['accept', 'back', '', '', '', '', '', '', '', 'menu', '', '', 'up', 'down', 'left', 'right'];
const padMap = ['pick', 'clear', 'group', 'toggle', 'prev', 'next', 'pause', 'slow', 'secure', 'menu', 'hold', 'auto', 'in', 'out', 'left', 'right'];
const padPilot = ['align', 'center', 'view', 'toggle', '', '', '', '', '', 'menu', '', '', 'pause', 'slow'];
const gamepad = function() { return Array.from(navigator.getGamepads?.() ?? []).find(p => p?.connected); };
const axis = function(input = 0) {
	return Math.sign(input) * Math.max(0, (Math.abs(input) - .16) / .84);
};

type Pointer = { key: string; from: Screen; last: Screen; moved: boolean };
export const createInput = function(
	canvas: HTMLCanvasElement, menu: ReturnType<typeof createMenu>, current: () => Command | undefined, unlock: () => void,
) {
	let device: Device = navigator.maxTouchPoints ? 'touch' : 'keys';
	let oldButtons: boolean[] = [];
	let padPresent = false;
	let stickNav = '';
	let blocked: boolean[] = [];
	let mouse = 0;
	let leftNeutral = true, rightNeutral = true;
	let padBox: Screen | undefined;
	const keys = new Set<string>();
	const pointers = new Map<number, Pointer>();
	const aim = screen(0, 0);
	let locked = false;
	const reset = function() {
		aim.x = aim.y = 0;
		keys.clear();
		pointers.clear();
		mouse = 0;
		blocked = [...oldButtons];
		padBox = undefined;
		const pad = gamepad();
		leftNeutral = !(axis(pad?.axes[0]) || axis(pad?.axes[1]));
		rightNeutral = !(axis(pad?.axes[2]) || axis(pad?.axes[3]));
		const cmd = current();
		if (cmd) cmd.box = null;
	};
	const setDevice = function(next: Device, repaint = true) {
		if (next === device) return;
		device = next;
		if (next !== 'keys' && document.pointerLockElement) document.exitPointerLock();
		menu.device(device, repaint);
	};
	const dispatch = function(key: string) {
		if (!key) return;
		const cmd = current();
		if (menu.active) { menu.action(key); return; }
		if (!cmd) return;
		if (key === 'menu') {
			reset();
			if (document.pointerLockElement) document.exitPointerLock();
			menu.open('pause');
			return;
		}
		if (cmd.inFlight && !cmd.pilot && key !== 'pause' && key !== 'slow' && key !== 'toggle') return;
		if (key === 'pick') { cmd.click(false, false); return; }
		cmd.action(key);
		if (key === 'toggle') {
			reset();
			if (cmd.pilot && device === 'keys') void canvas.requestPointerLock?.()?.catch(() => {});
			else if (document.pointerLockElement) document.exitPointerLock();
		}
	};
	window.addEventListener('blur', function() {
		reset();
		if (!menu.active) dispatch('menu');
	});
	document.addEventListener('pointerlockchange', function() {
		const wasLocked = locked;
		locked = document.pointerLockElement === canvas;
		if (wasLocked && !locked && current()?.pilot && !menu.active && device === 'keys') dispatch('menu');
	});
	window.addEventListener('keydown', function(e) {
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		const action = menu.active ? nav[e.code] : keymap[e.code];
		if (action || e.code.startsWith('Arrow')) e.preventDefault();
		if (e.repeat) return;
		unlock();
		setDevice('keys');
		keys.add(e.code);
		if (action) dispatch(action);
	});
	window.addEventListener('keyup', function(e) { keys.delete(e.code); });
	window.addEventListener('pointerdown', function(e) {
		unlock();
		setDevice(e.pointerType === 'touch' ? 'touch' : 'keys', false);
	}, true);
	canvas.oncontextmenu = e => e.preventDefault();
	canvas.onwheel = function(e) {
		const cmd = current();
		if (cmd && !cmd.pilot && !cmd.inFlight) cmd.magnify(Math.exp(-clamp(e.deltaY * .002, -.45, .45)), screen(e.clientX, e.clientY));
	};
	canvas.onpointerdown = function(e) {
		const cmd = current();
		if (!cmd || menu.active || cmd.inFlight) return;
		const from = screen(e.clientX, e.clientY);
		const touch = e.pointerType === 'touch';
		const hit = !locked && cmd.hits.find(b => from.x >= b.x && from.x <= b.x + b.w && from.y >= b.y && from.y <= b.y + b.h);
		let key = '';
		if (hit) {
			key = hit.key;
			if (!['primary', 'secondary', 'rise', 'dive', 'brake'].includes(key)) { dispatch(key); return; }
		} else if (cmd.pilot) {
			if (touch) key = from.x < cmd.width * .45 ? 'drive' : 'aim';
			else {
				if (!locked) void canvas.requestPointerLock?.()?.catch(() => {});
				key = 'gun';
			}
		} else {
			cmd.cursor = from;
			key = touch || e.button === 1 ? 'pan' : e.button === 2 ? 'order' : 'select';
		}
		if (!locked) canvas.setPointerCapture(e.pointerId);
		pointers.set(e.pointerId, { from, last: from, moved: false, key });
	};
	canvas.addEventListener('mousedown', function(e) {
		if (!menu.active && current()?.pilot && [...pointers.values()].some(p => p.key === 'gun')) mouse = e.buttons;
	});
	window.addEventListener('mouseup', function(e) { mouse = e.buttons; });
	canvas.onpointermove = function(e) {
		const cmd = current();
		if (!cmd || menu.active) return;
		const p = pointers.get(e.pointerId);
		const next = screen(e.clientX, e.clientY);
		if (e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 0) setDevice('keys');
		if (!cmd.pilot) {
			cmd.cursor = next;
			if (p && distance(next, p.from) > 6) p.moved = true;
			if (p?.key === 'pan' && p.moved) cmd.pan(p.last.x - next.x, p.last.y - next.y);
			if (p?.key === 'select' && p.moved) cmd.box = p.from;
		} else if (p?.key === 'aim') {
			aim.x += (next.x - p.last.x) * .005;
			aim.y += (next.y - p.last.y) * .005;
		} else if (e.pointerType === 'mouse' && (locked || p?.key === 'gun' || device === 'keys')) {
			aim.x += e.movementX * .0026;
			aim.y += e.movementY * .0026;
		}
		if (p) p.last = next;
	};
	window.addEventListener('pointerup', function(e) {
		const cmd = current();
		const p = pointers.get(e.pointerId);
		pointers.delete(e.pointerId);
		if (!p || !cmd || cmd.pilot || menu.active || !['pan', 'select', 'order'].includes(p.key)) return;
		cmd.box = null;
		if (p.key === 'select' && p.moved) cmd.selectBox(p.from, p.last, e.shiftKey);
		else if (!p.moved && (p.key !== 'pan' || e.pointerType === 'touch')) cmd.click(e.shiftKey, p.key === 'order');
	});
	canvas.onpointercancel = function(e) { pointers.delete(e.pointerId); const c = current(); if (c) c.box = null; };
	const update = function(dt: number) {
		const pad = gamepad();
		if (padPresent && !pad && device === 'pad') {
			if (!menu.active) dispatch('menu');
			setDevice(navigator.maxTouchPoints ? 'touch' : 'keys');
		}
		padPresent = Boolean(pad);
		const buttons = pad?.buttons.map(button => button.pressed) ?? [];
		if (!axis(pad?.axes[0]) && !axis(pad?.axes[1])) leftNeutral = true;
		if (!axis(pad?.axes[2]) && !axis(pad?.axes[3])) rightNeutral = true;
		let lx = leftNeutral ? axis(pad?.axes[0]) : 0, ly = leftNeutral ? axis(pad?.axes[1]) : 0;
		let rx = rightNeutral ? axis(pad?.axes[2]) : 0, ry = rightNeutral ? axis(pad?.axes[3]) : 0;
		const pressed = buttons.map((held, i) => held && !oldButtons[i]);
		const activePad = pressed.some(Boolean);
		if (activePad || lx || ly || rx || ry) setDevice('pad');
		oldButtons = buttons;
		blocked = blocked.map((skip, i) => Boolean(skip && buttons[i]));
		const stick = Math.abs(ly) > .5 ? ly > 0 ? 'down' : 'up' : Math.abs(lx) > .55 ? lx > 0 ? 'right' : 'left' : '';
		const cmd = current();
		if (activePad) {
			unlock();
			const actions = menu.active ? padMenu : cmd?.pilot ? padPilot : padMap;
			if (pressed[9]) dispatch('menu');
			else if (!menu.active && pressed[3]) dispatch('toggle');
			else for (const [index, action] of actions.entries()) {
				if (!pressed[index] || !action) continue;
				if (action === 'pick' && cmd && !cmd.inFlight) padBox = { ...cmd.cursor };
				else dispatch(action);
				if (actions === padMenu) break;
			}
		} else if (menu.active && stick && stick !== stickNav) dispatch(stick);
		// A stick used for cursor travel or menu navigation must recenter
		// before it can steer a vehicle in the same frame as takeover.
		if (!leftNeutral) lx = ly = 0;
		if (!rightNeutral) rx = ry = 0;
		stickNav = stick;
		if (!cmd || menu.active) { mouse = 0; return; }
		const down = function(code: string) { return Number(keys.has(code)); };
		const x = down('KeyD') - down('KeyA');
		const y = down('KeyS') - down('KeyW');
		const u = cmd.pilot;
		if (!u) {
			if (locked) document.exitPointerLock();
			mouse = 0;
			if (cmd.inFlight) return;
			const speed = dt * Math.max(360, cmd.height * .78);
			if (lx || ly) {
				const cx = cmd.cursor.x + lx * speed, cy = cmd.cursor.y + ly * speed;
				cmd.cursor = screen(clamp(cx, 18, cmd.width - 18), clamp(cy, 35, cmd.height - 48));
				cmd.pan(cx - cmd.cursor.x, cy - cmd.cursor.y);
			}
			if (x || y || rx || ry) cmd.pan((x + rx) * speed, (y + ry) * speed);
			if (padBox) {
				if (distance(cmd.cursor, padBox) > 10) cmd.box = padBox;
				if (!buttons[0]) {
					if (cmd.box) cmd.selectBox(padBox, cmd.cursor, false);
					else cmd.click(false, false);
					padBox = undefined;
					cmd.box = null;
				}
			}
			aim.x = aim.y = 0;
			return;
		}
		const active = [...pointers.values()];
		const drive = active.find(p => p.key === 'drive');
		const held = function(key: string, button: number) { return Boolean(buttons[button] && !blocked[button] || active.some(p => p.key === key)); };
		const input = cmd.battle.control;
		const forward = drive ? (drive.from.y - drive.last.y) / 48 : -ly - y;
		const side = drive ? (drive.last.x - drive.from.x) / 48 : lx + x;
		input.throttle = clamp(forward, -1, 1);
		input.steer = clamp(side, -1, 1);
		if (Math.abs(side) > .05) cmd.align = false;
		if (cmd.align && u.kind !== 'heli' && u.kind !== 'soldier') {
			const gap = angle(input.yaw - u.hull);
			input.steer = clamp(gap * 3.4 - u.turnRate * .6, -1, 1);
			if (Math.abs(gap) < .012 && Math.abs(u.turnRate) < .04) cmd.align = false;
		}
		input.lift = clamp(Number(held('rise', 0)) - Number(held('dive', 1)) + down('KeyE') - down('KeyQ'), -1, 1);
		input.brake = held('brake', 4) || keys.has('KeyF');
		input.fire = [held('primary', 7) || Boolean(mouse & 1), held('secondary', 6) || Boolean(mouse & 2)];
		if (device !== 'touch') cmd.optics = Boolean(buttons[5] && !blocked[5] || keys.has('ShiftLeft') || keys.has('ShiftRight'));
		const scale = (.6 + options.sensitivity * .1) * (cmd.optics ? .4 : 1);
		const horizontal = rx * Math.abs(rx) + down('ArrowRight') - down('ArrowLeft');
		const vertical = ry * Math.abs(ry) + down('ArrowDown') - down('ArrowUp');
		const step = dt * cmd.rate * Math.min(3.4, specs[u.kind].slew * 1.18);
		if (!cmd.paused) {
			const yaw = angle(input.yaw + (aim.x + horizontal * step) * scale);
			input.yaw = horizontal ? angle(u.yaw + clamp(angle(yaw - u.yaw), -.32, .32)) : yaw;
			input.pitch = clamp(input.pitch + (aim.y + vertical * step * .74) * scale * (options.invert ? 1 : -1), minPitch, maxPitch);
		}
		aim.x = aim.y = 0;
	};
	return { update, reset, get device() { return device; }, get drive() { return [...pointers.values()].find(p => p.key === 'drive'); } };
};
export type Input = ReturnType<typeof createInput>;
