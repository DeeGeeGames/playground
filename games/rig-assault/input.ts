import { createGamepadReader } from '../../shared/input';
import { actionFor, bindings, keyToken, padButtons, type Action, type Column } from './bindings';
import { specs } from './armory';
import { distance, screen, type Command, type Screen } from './command';
import { options, type Device, type createMenu } from './menu';
import { angle, clamp, minPitch, maxPitch } from './sim-space';

const nav: Record<string, string> = {
	ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
	KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Enter: 'accept', Space: 'accept', Escape: 'back',
};
// Held-only controls are sampled each frame. Only these presses issue
// a command (with its associated audio cue).
const commands = new Set<Action>([
	'toggle', 'pause', 'slow', 'optics', 'view', 'align', 'center', 'clear', 'group', 'prev', 'next',
	'secure', 'hold', 'auto', 'in', 'out', 'left', 'right', 'one', 'two', 'three',
]);
const padMenu = ['accept', 'back', '', '', '', '', '', '', '', 'menu', '', '', 'up', 'down', 'left', 'right'];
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
	const readPads = createGamepadReader(new AbortController().signal);
	const gamepad = function() { return readPads().find(p => p?.connected); };
	let leftNeutral = true, rightNeutral = true;
	let orderStart: Screen | undefined;
	let selection: { from: Screen; source: Column } | undefined;
	const held = { keys: new Set<Action>(), pad: new Set<Action>() };
	const down = function(action: Action) { return held.keys.has(action) || held.pad.has(action); };
	const pointers = new Map<number, Pointer>();
	const aim = screen(0, 0);
	let locked = false;
	let wheelDelta = 0, wheelTime = 0;
	// A short click or tap can begin and end between fixed steps. Snapshot
	// the weapon and sights before a subsequent swap or release can cancel it.
	const pressTrigger = function(cmd: Command) {
		if (cmd.pilot?.kind !== 'soldier' || cmd.paused) return;
		const input = cmd.battle.control;
		const sights = cmd.combatZoom > 0 || down('secondary');
		input.triggerPress ??= { weapon: input.weapon, sights };
	};
	const reset = function() {
		aim.x = aim.y = 0;
		wheelDelta = 0;
		held.keys.clear();
		held.pad.clear();
		pointers.clear();
		orderStart = undefined;
		selection = undefined;
		const pad = gamepad();
		leftNeutral = !(axis(pad?.axes[0]) || axis(pad?.axes[1]));
		rightNeutral = !(axis(pad?.axes[2]) || axis(pad?.axes[3]));
		const cmd = current();
		if (cmd) {
			cmd.box = null;
			cmd.battle.control.triggerPress = null;
		}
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
		if (key === 'pick') { cmd.click(false, false); return; }
		cmd.action(key);
		if (key === 'toggle') {
			reset();
			if (cmd.pilot && device === 'keys') void canvas.requestPointerLock?.()?.catch(() => {});
			else if (document.pointerLockElement) document.exitPointerLock();
		}
	};
	// A press belongs to its original mode. A reset clears held actions, so
	// the key/button used to take over cannot also fire in the new mode.
	const change = function(source: Column, token: string, pressed: boolean) {
		const cmd = current();
		if (menu.active || !cmd) return;
		const action = actionFor(bindings, cmd.pilot ? 'pilot' : 'command', source, token);
		if (!action) return;
		if (pressed && cmd.inFlight && !cmd.pilot && action !== 'pause' && action !== 'slow' && action !== 'toggle') return;
		if (pressed) {
			if (held[source].has(action)) return;
			held[source].add(action);
			if (action === 'primary') pressTrigger(cmd);
			else if (action === 'pick') selection = { from: { ...cmd.cursor }, source };
			else if (action === 'order') orderStart = { ...cmd.cursor };
			else if (commands.has(action)) dispatch(action);
			return;
		}
		if (!held[source].delete(action)) return;
		if (action === 'order' && orderStart) {
			if (distance(orderStart, cmd.cursor) <= 6) cmd.click(false, true);
			orderStart = undefined;
		}
		if (action === 'pick' && selection?.source === source) {
			if (cmd.box || distance(selection.from, cmd.cursor) > 6) cmd.selectBox(selection.from, cmd.cursor, down('add'));
			else cmd.click(down('add'), false);
			selection = undefined;
			cmd.box = null;
		}
	};
	window.addEventListener('blur', function() {
		menu.controls?.cancelCapture();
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
		const token = keyToken(e.code);
		const mode = current()?.pilot ? 'pilot' : 'command';
		const mapped = menu.active ? nav[e.code] : token && actionFor(bindings, mode, 'keys', token);
		if (menu.controls || mapped || e.code === 'Escape' || (!menu.active && e.code === 'Tab')) e.preventDefault();
		if (e.repeat) return;
		unlock();
		setDevice('keys');
		if (menu.controls?.captureKey(e.code)) return;
		if (menu.active) dispatch(nav[e.code] ?? '');
		else if (e.code === 'Escape') dispatch('menu');
		else if (token) change('keys', token, true);
	});
	window.addEventListener('keyup', function(e) {
		const token = keyToken(e.code);
		if (token && !(token === 'Shift' && e.shiftKey)) change('keys', token, false);
	});
	window.addEventListener('pointerdown', function(e) {
		unlock();
		setDevice(e.pointerType === 'touch' ? 'touch' : 'keys', false);
	}, true);
	canvas.oncontextmenu = e => e.preventDefault();
	canvas.onwheel = function(e) {
		const cmd = current();
		if (!cmd || menu.active || cmd.inFlight || !e.deltaY) return;
		e.preventDefault();
		setDevice('keys');
		if (cmd.pilot) {
			// Smooth wheels can emit many tiny pixel deltas for a single notch.
			if (e.timeStamp - wheelTime > 180 || wheelDelta * e.deltaY < 0) wheelDelta = 0;
			wheelTime = e.timeStamp;
			wheelDelta += e.deltaY;
			if (e.deltaMode === WheelEvent.DOM_DELTA_PIXEL && Math.abs(wheelDelta) < 40) return;
			wheelDelta = 0;
			cmd.combatZoom = clamp(cmd.combatZoom - Math.sign(e.deltaY), 0, 2);
		} else {
			cmd.magnify(Math.exp(-clamp(e.deltaY * .002, -.45, .45)), screen(e.clientX, e.clientY));
		}
	};
	canvas.onpointerdown = function(e) {
		const cmd = current();
		if (!cmd || menu.active || cmd.inFlight) return;
		const from = screen(e.clientX, e.clientY);
		const touch = e.pointerType === 'touch';
		if (!touch) {
			if (!locked) canvas.setPointerCapture(e.pointerId);
			const action = actionFor(bindings, 'command', 'keys', 'Mouse' + e.button);
			if (!cmd.pilot && (action === 'order' || (e.button === 1 && !action))) {
				pointers.set(e.pointerId, { from, last: from, moved: false, key: 'pan' });
			}
			return;
		}
		// Suppress compatibility mouse events after a touch.
		e.preventDefault();
		const hit = cmd.hits.find(b => from.x >= b.x && from.x <= b.x + b.w && from.y >= b.y && from.y <= b.y + b.h);
		let key = '';
		if (hit) {
			key = hit.key;
			if (key === 'primary') pressTrigger(cmd);
			if (!['primary', 'secondary', 'rise', 'dive', 'brake'].includes(key)) { dispatch(key); return; }
		} else if (cmd.pilot) {
			key = from.x < cmd.width * .45 ? 'drive' : 'aim';
		} else {
			const fingers = [...pointers.values()].filter(p => p.key === 'finger');
			if (fingers.length >= 2) return;
			const first = fingers[0];
			if (first) first.moved = true;
			cmd.cursor = from;
			key = 'finger';
		}
		canvas.setPointerCapture(e.pointerId);
		pointers.set(e.pointerId, { from, last: from, moved: key === 'finger' && pointers.size > 0, key });
	};
	// Mouse events, unlike pointerdown, report a second button while the
	// first is still held (for example, firing both weapons together).
	canvas.addEventListener('mousedown', function(e) {
		const cmd = current();
		if (!cmd || menu.active || cmd.inFlight) return;
		e.preventDefault();
		const hit = !locked && cmd.hits.find(b => e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h);
		if (hit) { dispatch(hit.key); return; }
		if (!cmd.pilot) cmd.cursor = screen(e.clientX, e.clientY);
		else if (!locked && actionFor(bindings, 'pilot', 'keys', 'Mouse' + e.button) !== 'toggle') {
			void canvas.requestPointerLock?.()?.catch(() => {});
		}
		change('keys', 'Mouse' + e.button, true);
	});
	window.addEventListener('mouseup', function(e) {
		// Back and forward are browser actions on release, even when the
		// press was consumed or switched between the two layouts.
		if (e.button >= 3 && (!menu.active || menu.controls)) e.preventDefault();
		change('keys', 'Mouse' + e.button, false);
	});
	canvas.onpointermove = function(e) {
		const cmd = current();
		if (!cmd || menu.active) return;
		const p = pointers.get(e.pointerId);
		const next = screen(e.clientX, e.clientY);
		if (e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 0) setDevice('keys');
		if (!cmd.pilot) {
			cmd.cursor = next;
			if (orderStart && distance(next, orderStart) > 6) orderStart = undefined;
			if (p && distance(next, p.from) > 6) p.moved = true;
			if (p?.moved && (p.key === 'finger' || p.key === 'pan')) {
				const other = p.key === 'finger' && [...pointers.values()].find(q => q !== p && q.key === 'finger');
				if (other) {
					// Keep the world point under the old midpoint at the new midpoint.
					const before = distance(p.last, other.last);
					const after = distance(next, other.last);
					const midpoint = screen((p.last.x + other.last.x) / 2, (p.last.y + other.last.y) / 2);
					if (before > 0 && after > 0) cmd.magnify(after / before, midpoint);
					cmd.pan((p.last.x - next.x) / 2, (p.last.y - next.y) / 2);
				} else cmd.pan(p.last.x - next.x, p.last.y - next.y);
			}
			if (selection && distance(next, selection.from) > 6) cmd.box = selection.from;
		} else if (p?.key === 'aim') {
			aim.x += (next.x - p.last.x) * .005;
			aim.y += (next.y - p.last.y) * .005;
		} else if (e.pointerType === 'mouse' && (locked || device === 'keys')) {
			aim.x += e.movementX * .0026;
			aim.y += e.movementY * .0026;
		}
		if (p) p.last = next;
	};
	window.addEventListener('pointerup', function(e) {
		const cmd = current();
		const p = pointers.get(e.pointerId);
		pointers.delete(e.pointerId);
		if (cmd && !cmd.pilot && !menu.active && p?.key === 'finger' && !p.moved) cmd.click(false, false);
	});
	canvas.onpointercancel = function(e) {
		pointers.delete(e.pointerId);
		if (e.pointerType === 'mouse') reset();
	};
	const update = function(dt: number) {
		const pad = gamepad();
		if (padPresent && !pad) {
			held.pad.clear();
			if (selection?.source === 'pad') {
				selection = undefined;
				const cmd = current();
				if (cmd) cmd.box = null;
			}
			if (device === 'pad') {
				menu.controls?.cancelCapture();
				if (!menu.active) dispatch('menu');
				setDevice(navigator.maxTouchPoints ? 'touch' : 'keys');
			}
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
		for (const [i, token] of padButtons.entries()) {
			if (oldButtons[i] && !buttons[i] && pad) change('pad', token, false);
		}
		oldButtons = buttons;
		const stick = Math.abs(ly) > .5 ? ly > 0 ? 'down' : 'up' : Math.abs(lx) > .55 ? lx > 0 ? 'right' : 'left' : '';
		const cmd = current();
		if (activePad) {
			unlock();
			if (pressed[9]) dispatch('menu');
			else if (menu.active) {
				const index = pressed.findIndex(Boolean);
				if (!menu.controls?.captureButton(index)) dispatch(padMenu[index] ?? '');
			} else {
				const mode = cmd?.pilot ? 'pilot' : 'command';
				const tokens = padButtons.filter((token, i) => token && pressed[i]);
				if (tokens.some(token => actionFor(bindings, mode, 'pad', token) === 'toggle')) dispatch('toggle');
				else for (const token of tokens) change('pad', token, true);
			}
		} else if (menu.active && stick && stick !== stickNav) dispatch(stick);
		// A stick used for cursor travel or menu navigation must recenter
		// before it can steer a vehicle in the same frame as takeover.
		if (!leftNeutral) lx = ly = 0;
		if (!rightNeutral) rx = ry = 0;
		stickNav = stick;
		if (!cmd || menu.active) return;
		const u = cmd.pilot;
		const x = Number(down(u ? 'turnRight' : 'panRight')) - Number(down(u ? 'turnLeft' : 'panLeft'));
		const y = Number(down(u ? 'reverse' : 'panDown')) - Number(down(u ? 'forward' : 'panUp'));
		if (!u) {
			if (locked) document.exitPointerLock();
			if (cmd.inFlight) return;
			const speed = dt * Math.max(360, cmd.height * .78);
			if (lx || ly) {
				const cx = cmd.cursor.x + lx * speed, cy = cmd.cursor.y + ly * speed;
				cmd.cursor = screen(clamp(cx, 18, cmd.width - 18), clamp(cy, 35, cmd.height - 48));
				cmd.pan(cx - cmd.cursor.x, cy - cmd.cursor.y);
			}
			if (x || y || rx || ry) cmd.pan((x + rx) * speed, (y + ry) * speed);
			if (selection && distance(cmd.cursor, selection.from) > 6) cmd.box = selection.from;
			aim.x = aim.y = 0;
			return;
		}
		const active = [...pointers.values()];
		const drive = active.find(p => p.key === 'drive');
		const touching = function(key: string) { return active.some(p => p.key === key); };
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
		input.lift = Number(down('align') || touching('rise')) - Number(down('center') || touching('dive'));
		input.brake = down('brake') || touching('brake');
		if (cmd.paused) input.triggerPress = null;
		const fire = down('primary') || touching('primary');
		const secondary = down('secondary') || touching('secondary');
		const onFoot = u.kind === 'soldier';
		input.sights = onFoot && (cmd.combatZoom > 0 || secondary);
		input.fire = onFoot ? [fire && input.weapon === 0, fire && input.weapon === 1] : [fire, secondary];
		const zoom = onFoot && !cmd.chase
			? (1 - u.sights * (u.equipped ? .55 : .35)) / (1 + (cmd.combatZoom === 2 ? u.sights : 0))
			: cmd.opticsScale;
		const scale = (.6 + options.sensitivity * .1) * zoom;
		const horizontal = rx * Math.abs(rx) + Number(down('aimRight')) - Number(down('aimLeft'));
		const vertical = ry * Math.abs(ry) + Number(down('aimDown')) - Number(down('aimUp'));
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
