import { createGamepadReader } from '../../../shared/input';
import { intent, type Intent } from './flight';
export type Device = 'pad' | 'keys' | 'touch';
export type Action = Exclude<keyof Intent, 'x' | 'y'>;
export type Command = 'up' | 'down' | 'left' | 'right' | 'accept' | 'back' | 'pause' | 'full';
interface Hooks {
	active(): boolean;
	command(c: Command): void;
	unlock(): void;
}
export const bindings: Record<Action, [string, string, string]> = {
	rise: ['A', 'Space', 'Rise'], quick: ['X', 'Shift', 'Dodge'], assault: ['LB', 'E', 'Assault'],
	strike: ['RB', 'Q', 'Strike'], beam: ['RT', 'LMB', 'Beam'], focus: ['LT', 'RMB', 'Focus'], burn: ['B', 'R', 'Burn'],
};
const keys = new Map<string, Action>([
	['Space', 'rise'], ['ShiftLeft', 'quick'], ['ShiftRight', 'quick'], ['KeyE', 'assault'], ['KeyQ', 'strike'],
	['KeyR', 'burn'], ['KeyJ', 'beam'], ['KeyK', 'focus'], ['Mouse0', 'beam'], ['Mouse2', 'focus'],
]);
const menu = new Map<string, Command>([
	['ArrowUp', 'up'], ['ArrowDown', 'down'], ['ArrowLeft', 'left'], ['ArrowRight', 'right'],
	['KeyW', 'up'], ['KeyS', 'down'], ['KeyA', 'left'], ['KeyD', 'right'], ['Escape', 'back'],
	['Space', 'accept'], ['Enter', 'accept'], ['KeyP', 'pause'], ['KeyF', 'full'],
]);
const buttons = new Map<number, Action>([
	[0, 'rise'], [1, 'burn'], [2, 'quick'], [4, 'assault'], [5, 'strike'], [6, 'focus'], [7, 'beam'], [10, 'assault'],
]);
const gamepad = function (list: readonly (Gamepad | null)[], current: Gamepad | undefined, active: boolean) {
	const pads = list.filter((p): p is Gamepad => !!p?.connected && p.mapping === 'standard');
	const owner = pads.find(p => p.index === current?.index);
	if (active && current) return owner;
	const used = function (p: Gamepad) { return p.buttons.some(b => b.pressed) || p.axes.some(a => Math.abs(a) > 0.6); };
	return owner && used(owner) ? owner : pads.find(used) ?? owner ?? pads[0];
};
const axis = function (v: number) {
	return Math.abs(v) < 0.18 ? 0 : Math.sign(v) * (Math.abs(v) - 0.18) / 0.82;
};
export const controls = function (app: HTMLElement, hooks: Hooks, signal: AbortSignal) {
	const held = new Map<string, Action>();
	const edge = new Set<Action>();
	const pressed = new Set<string>();
	const touch = new Map<number, string>();
	const fallback = function (): Device { return matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'; };
	let device = fallback();
	let x = 0, y = 0;
	let previous = new Set<number>();
	let pad: Gamepad | undefined;
	const select = function (mode: Device) {
		app.dataset['device'] = device = mode;
	};
	select(device);
	const press = function (code: string, action: Action) {
		held.set(code, action);
		edge.add(action);
	};
	const reset = function () {
		pressed.clear();
		edge.clear();
		held.clear();
		touch.clear();
		x = y = 0;
		app.querySelectorAll('.held').forEach(el => el.classList.remove('held'));
	};
	window.addEventListener('keydown', function (e) {
		if (e.metaKey || e.altKey || e.ctrlKey) return;
		const action = keys.get(e.code);
		const command = menu.get(e.code);
		if (!action && !command) return;
		e.preventDefault();
		if (e.repeat) return;
		hooks.unlock();
		select('keys');
		pressed.add(e.code);
		if (hooks.active() && action) press(e.code, action);
		else if (command) hooks.command(command);
	}, { signal });
	window.addEventListener('keyup', function (e) {
		pressed.delete(e.code);
		held.delete(e.code);
	}, { signal });
	const stick = app.querySelector<HTMLElement>('#stick');
	const setStick = function (e: PointerEvent) {
		if (!stick) return;
		const r = stick.getBoundingClientRect();
		const u = e.clientX - r.left - r.width / 2;
		const v = r.top + r.height / 2 - e.clientY;
		const scale = Math.max(Math.hypot(u, v), r.width * 0.33);
		x = u / scale;
		y = v / scale;
		stick.style.setProperty('--x', x * 32 + '%');
		stick.style.setProperty('--y', -y * 32 + '%');
	};
	window.addEventListener('pointerdown', function (e) {
		hooks.unlock();
		const target = e.target;
		if (!(target instanceof HTMLElement)) return;
		const button = target.closest('button');
		select(e.pointerType === 'touch' || button?.dataset['touch'] ? 'touch' : 'keys');
		if (!hooks.active()) return;
		const id = button?.dataset['touch'];
		if (button && !id) return;
		if (id && button) {
			e.preventDefault();
			button.setPointerCapture(e.pointerId);
			button.classList.add('held');
			touch.set(e.pointerId, id);
			if (id === 'stick') setStick(e);
			for (const action of buttons.values()) if (action === id) press('t' + e.pointerId, action);
		}
	}, { signal });
	// Pointer events only report the first and last button in a mouse chord.
	window.addEventListener('mousedown', function (e) {
		if (!hooks.active() || !(e.target instanceof HTMLElement) || e.target.closest('button')) return;
		const code = 'Mouse' + e.button;
		const action = keys.get(code);
		if (action) press(code, action);
	}, { signal });
	window.addEventListener('mouseup', e => held.delete('Mouse' + e.button), { signal });
	window.addEventListener('pointermove', function (e) {
		if (touch.get(e.pointerId) === 'stick') setStick(e);
	}, { signal });
	const release = function (e: PointerEvent) {
		const id = touch.get(e.pointerId);
		if (id) {
			if (id === 'stick') x = y = 0;
			app.querySelector('[data-touch="' + id + '"]')?.classList.remove('held');
			held.delete('t' + e.pointerId);
			touch.delete(e.pointerId);
		}
	};
	for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) window.addEventListener(event, release, { signal });
	app.addEventListener('contextmenu', e => e.preventDefault(), { signal });
	const readGamepads = createGamepadReader(signal);
	const poll = function () {
		const last = pad;
		pad = gamepad(readGamepads(), last, device === 'pad' && hooks.active());
		if (pad?.index !== last?.index) previous.clear();
		if (last && last.index !== pad?.index && device === 'pad') {
			reset();
			select(fallback());
			if (hooks.active()) hooks.command('pause');
		}
		const down = new Set<number>();
		pad?.buttons.forEach(function (button, i) { if (button.pressed || button.value > 0.45) down.add(i); });
		const u = pad?.axes[0] ?? 0;
		const v = pad?.axes[1] ?? 0;
		if (v < -0.55) down.add(12);
		if (v > 0.55) down.add(13);
		if (u < -0.55) down.add(14);
		if (u > 0.55) down.add(15);
		const hit = function (n: number) { return down.has(n) && !previous.has(n); };
		if (Array.from(down).some(hit)) {
			select('pad');
			hooks.unlock();
		}
		for (const n of buttons.keys()) if (!down.has(n)) held.delete('pad' + n);
		if (hit(9)) hooks.command('pause');
		else if (hooks.active()) {
			for (const [n, action] of buttons) if (hit(n)) press('pad' + n, action);
		} else if (hit(0)) hooks.command('accept');
		else if (hit(1)) hooks.command('back');
		else if (hit(12)) hooks.command('up');
		else if (hit(13)) hooks.command('down');
		else if (hit(14)) hooks.command('left');
		else if (hit(15)) hooks.command('right');
		previous = down;
	};
	const read = function () {
		const input = intent();
		const key = function (k: string, dir: string) { return Number(pressed.has('Key' + k) || pressed.has('Arrow' + dir)); };
		input.x = x + axis(pad?.axes[0] ?? 0) + key('D', 'Right') - key('A', 'Left');
		input.y = y - axis(pad?.axes[1] ?? 0) + key('W', 'Up') - key('S', 'Down');
		for (const a of held.values()) if (a !== 'quick' && a !== 'assault' && a !== 'burn') input[a] = true;
		for (const a of edge) input[a] = true;
		edge.clear();
		return input;
	};
	const vibrate = function (strength: number) {
		if (device !== 'pad' || !pad?.vibrationActuator?.playEffect) return;
		void pad.vibrationActuator.playEffect('dual-rumble', {
			duration: 50 + 145 * strength, weakMagnitude: 0.5, strongMagnitude: strength,
		}).catch(() => {});
	};
	return { poll, reset, read, vibrate, get device() { return device; } };
};
