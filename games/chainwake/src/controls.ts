import type { Orders, Point } from './rules';
import type { View } from './view';

export type Device = 'pad' | 'keys' | 'touch';
export type Command = 'up' | 'down' | 'left' | 'right' | 'accept' | 'cancel' | 'start' | 'prev' | 'next' | 'yard' | 'book';
const keys = new Map<string, Command>([
	['KeyW', 'up'], ['KeyS', 'down'], ['KeyA', 'left'], ['KeyD', 'right'],
	['ArrowUp', 'up'], ['ArrowDown', 'down'], ['ArrowLeft', 'left'], ['ArrowRight', 'right'],
	['KeyQ', 'prev'], ['KeyE', 'next'], ['Enter', 'accept'], ['Space', 'accept'],
	['Escape', 'cancel'], ['KeyP', 'start'], ['KeyX', 'yard'], ['KeyY', 'book'],
]);
const axis = function (x = 0, y = 0, deadzone = .18): Point {
	const len = Math.hypot(x, y);
	if (len <= deadzone) return { x: 0, y: 0 };
	const strength = Math.min(1, (len - deadzone) / (1 - deadzone)) / len;
	return { x: x * strength, y: y * strength };
};
const empty = function (): Orders { return { move: axis(), aim: axis(), cast: false, boost: false, special: false }; };
const used = function (stick: Point) { return stick.x !== 0 || stick.y !== 0; };
const down = function (pad: Gamepad, i: number) {
	const b = pad.buttons[i];
	return Boolean(b?.pressed || (b && b.value > .25));
};
const active = function (pad: Gamepad | null): pad is Gamepad {
	return !!pad && pad.connected && (pad.buttons.some(b => b.pressed) || down(pad, 6) || down(pad, 7) || pad.axes.slice(0, 4).some(a => Math.abs(a) > .32));
};

const controllers = function (): readonly (Gamepad | null)[] {
	try { return navigator.getGamepads?.() ?? []; }
	catch { return []; } // An embedding page can disable Gamepad API access.
};

export class Helm {
	device: Device = navigator.maxTouchPoints > 0 ? 'touch' : 'keys';
	private readonly held = new Set<string>();
	private readonly taps = new Set<string>();
	private pointer: Point | null = null;
	private owner: number | null = null;
	private last = new Set<Command>();
	private repeat = 0;
	private padOrders = empty();
	private readonly touchOrders = empty();
	private aimAt = 0;
	private readonly fingers = new Map<number, string>();
	private readonly blocked = new Set<string>();
	private readonly signal = new AbortController();
	constructor(private readonly command: (c: Command) => void, private readonly switchTo: () => void,
		private readonly playing: () => boolean, private readonly disconnect: () => void, touch: HTMLElement, gesture: () => void) {
		const options = { signal: this.signal.signal };
		window.addEventListener('keydown', e => {
			if (e.ctrlKey || e.altKey || e.metaKey) return;
			const cmd = keys.get(e.code);
			if (!cmd && !['ShiftLeft', 'ShiftRight', 'KeyF'].includes(e.code)) return;
			e.preventDefault();
			if (e.repeat) return;
			gesture();
			this.use('keys');
			this.held.add(e.code);
			if (this.playing()) this.taps.add(e.code);
			if (cmd) this.command(cmd);
		}, options);
		window.addEventListener('keyup', e => { this.held.delete(e.code); }, options);
		window.addEventListener('contextmenu', e => e.preventDefault(), options);
		window.addEventListener('pointerdown', e => {
			gesture();
			this.use(e.pointerType === 'touch' ? 'touch' : 'keys');
		}, options);
		window.addEventListener('mousedown', e => {
			if (!this.playing() || !(e.target instanceof HTMLElement) || e.target.closest('button')) return;
			if (this.device === 'touch') return;
			this.pointer = { x: e.clientX, y: e.clientY };
			const code = e.button === 2 ? 'MouseBoost' : 'Mouse';
			this.held.add(code);
			this.taps.add(code);
		}, options);
		window.addEventListener('mouseup', e => {
			this.held.delete(e.button === 2 ? 'MouseBoost' : 'Mouse');
		}, options);
		window.addEventListener('pointermove', e => {
			if (e.pointerType === 'touch' || !this.playing()) return;
			if (Math.abs(e.movementX) + Math.abs(e.movementY) < 2) return;
			this.use('keys');
			this.pointer = { x: e.clientX, y: e.clientY };
		}, options);
		const release = (e: PointerEvent) => {
			if (e.type === 'pointercancel') {
				this.held.delete('MouseBoost');
				this.held.delete('Mouse');
			}
			const action = this.fingers.get(e.pointerId);
			this.fingers.delete(e.pointerId);
			if (action === 'move') this.touchOrders.move = axis();
			if (action === 'aim') {
				if (!this.touchOrders.cast && e.type === 'pointerup') this.taps.add('cast');
				this.touchOrders.cast = false;
				if (!this.taps.has('cast')) this.touchOrders.aim = axis();
			}
			if (action === 'boost' || action === 'special') this.touchOrders[action] = false;
			if (action) touch.querySelector<HTMLElement>('#' + action + ' i')?.style.removeProperty('transform');
		};
		window.addEventListener('pointerup', release, options);
		window.addEventListener('pointercancel', release, options);
		const track = (e: PointerEvent) => {
			const action = this.fingers.get(e.pointerId);
			if (action !== 'aim' && action !== 'move') return;
			const pad = document.getElementById(action);
			if (!pad) return;
			const box = pad.getBoundingClientRect();
			const v = axis((e.clientX - box.left - box.width / 2) / (box.width * .38), (e.clientY - box.top - box.height / 2) / (box.height * .38));
			this.touchOrders[action] = v;
			const stick = pad.querySelector('i');
			if (stick) stick.style.transform = 'translate(' + v.x * 76 + '%, ' + v.y * 76 + '%)';
		};
		touch.addEventListener('pointerdown', e => {
			if (!(e.target instanceof HTMLElement) || !this.playing()) return;
			const button = e.target.closest('button');
			if (!button) return;
			this.use('touch');
			const action = button.id;
			if (action === 'pause') return this.command('start');
			if ([...this.fingers.values()].includes(action)) return;
			button.setPointerCapture(e.pointerId);
			this.fingers.set(e.pointerId, action);
			if (action === 'aim') {
				// A short grace period lets the thumb leave center before firing.
				this.aimAt = performance.now() + 105;
			}
			if (action === 'boost' || action === 'special') {
				this.touchOrders[action] = true;
				this.taps.add(action);
			}
			track(e);
		}, options);
		touch.addEventListener('pointermove', track, options);
	}
	use(d: Device) {
		if (d === this.device) return;
		this.device = d;
		this.switchTo();
	}

	clear() {
		this.held.clear();
		this.taps.clear();
		this.pointer = null;
		this.fingers.clear();
		Object.assign(this.touchOrders, empty());
		document.querySelectorAll<HTMLElement>('#touch i').forEach(node => node.style.removeProperty('transform'));
		for (const key of ['cast', 'boost', 'special'] as const) {
			if (this.padOrders[key]) this.blocked.add(key);
		}
		this.padOrders = empty();
	}

	poll(now: number) {
		const pads = controllers();
		const prior = this.owner === null ? null : pads[this.owner];
		if (this.owner !== null && !prior?.connected) {
			this.owner = null;
			this.last.clear();
			this.blocked.clear();
			this.padOrders = empty();
			if (this.device === 'pad') this.disconnect();
		}
		const pad = active(prior ?? null) ? prior : pads.find(active) ?? prior;
		if (!pad) return;
		this.owner = pad.index;
		const move = axis(pad.axes[0], pad.axes[1]);
		const aim = axis(pad.axes[2], pad.axes[3]);
		const next = new Set<Command>();
		if (down(pad, 12) || move.y < -.54) next.add('up');
		if (down(pad, 13) || move.y > .54) next.add('down');
		if (down(pad, 14) || move.x < -.54) next.add('left');
		if (down(pad, 15) || move.x > .54) next.add('right');
		if (down(pad, 0)) next.add('accept');
		if (down(pad, 1)) next.add('cancel');
		if (down(pad, 2)) next.add('yard');
		if (down(pad, 3)) next.add('book');
		if (down(pad, 4)) next.add('prev');
		if (down(pad, 5)) next.add('next');
		if (down(pad, 9)) next.add('start');
		if (next.size || active(pad)) this.use('pad');
		const cast = down(pad, 7);
		const boost = down(pad, 6);
		const special = down(pad, 4);
		const inBattle = this.playing();
		const orders = { move, aim, cast, boost, special };
		for (const action of ['cast', 'boost', 'special'] as const) {
			if (!orders[action]) this.blocked.delete(action);
			if (this.blocked.has(action)) orders[action] = false;
			if (inBattle && orders[action] && !this.padOrders[action]) this.taps.add(action);
		}
		this.padOrders = orders;
		// A fresh button press must win over held directions on the same frame.
		const commands = [...next].sort((a, b) => Number(this.last.has(a)) - Number(this.last.has(b)));
		for (const key of commands) {
			const repeatable = ['up', 'down', 'left', 'right'].includes(key);
			if (!this.last.has(key) || (repeatable && now > this.repeat)) {
				if (repeatable) this.repeat = now + (this.last.has(key) ? 165 : 410);
				if (inBattle && key !== 'start') continue;
				this.command(key);
				break;
			}
		}
		this.last = next;
	}

	read(v: View, ship: Point): Orders {
		const taps = new Set(this.taps);
		this.taps.clear();
		if (this.device !== 'keys') {
			if (this.device === 'touch') {
				if ([...this.fingers.values()].includes('aim')) {
					if (used(this.touchOrders.aim) || performance.now() >= this.aimAt) this.touchOrders.cast = true;
				} else if (!taps.has('cast')) this.touchOrders.aim = axis();
			}
			const orders = this.device === 'pad' ? this.padOrders : this.touchOrders;
			return {
				...orders,
				cast: orders.cast || taps.has('cast'),
				boost: orders.boost || taps.has('boost'),
				special: orders.special || taps.has('special'),
			};
		}
		const held = (code: string) => this.held.has(code) || taps.has(code);
		const dir = (a: string, b: string) => Number(held(a)) - Number(held(b));
		const stick = axis(dir('ArrowRight', 'ArrowLeft'), dir('ArrowDown', 'ArrowUp'));
		if (used(stick)) this.pointer = null;
		const aim = this.pointer && v.unit ? axis((this.pointer.x - v.width / 2) / v.unit + v.x - ship.x,
			(this.pointer.y - v.height / 2) / (v.unit * v.tilt) + v.y - ship.y) : stick;
		return {
			move: axis(dir('KeyD', 'KeyA'), dir('KeyS', 'KeyW')),
			aim, cast: held('Space') || held('Mouse'),
			boost: held('ShiftLeft') || held('ShiftRight') || held('MouseBoost'), special: held('KeyF'),
		};
	}

	rumble(intensity: number, ms: number) {
		if (this.device !== 'pad' || this.owner === null) return;
		try {
			const actuator = controllers()[this.owner]?.vibrationActuator;
			void actuator?.playEffect?.('dual-rumble', {
				duration: ms, strongMagnitude: intensity, weakMagnitude: intensity * .65,
			}).catch(() => {});
		} catch { /* Some controllers report vibration without supporting it. */ }
	}

	dispose() { this.signal.abort(); }
}
