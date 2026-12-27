import { createGamepadReader } from '../../shared/input';
import { actions, type Action, type Controls, type Point } from './contract';
export type Device = 'pad' | 'keys' | 'touch';
export type Button = Action | 'flask' | 'pause' | 'ok' | 'back' | 'left' | 'up' | 'right' | 'down' | 'full';
const keys: Record<string, Button> = {
	KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
	ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
	KeyJ: 'light', KeyK: 'heavy', Space: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash', KeyL: 'dash',
	KeyU: 'parry', KeyI: 'burst', KeyO: 'flask', Escape: 'pause', KeyP: 'pause', Enter: 'ok',
	Backspace: 'back', KeyF: 'full',
};
const buttons: readonly Button[] = [
	'jump', 'dash', 'light', 'heavy', 'parry', 'dash', 'flask', 'burst', 'back', 'pause', 'ok', 'ok',
	'up', 'down', 'left', 'right',
];
export const prompts = {
	pad: { light: 'X', heavy: 'Y', jump: 'A', dash: 'B', burst: 'RT', parry: 'LB', flask: 'LT', pause: '☰' },
	keys: { light: 'J', heavy: 'K', jump: 'Space', dash: 'Shift', burst: 'I', parry: 'U', flask: 'O', pause: 'Esc' },
	touch: { light: 'Cut', heavy: 'Heavy', jump: 'Jump', dash: 'Dash', burst: 'Burst', parry: 'Parry', flask: 'Heal', pause: 'Ⅱ' },
} as const;
export class Input {
	device: Device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
	private sources = new Map<string, Button | null>();
	private stick = { x: 0, y: 0, id: -1 };
	private pressed = new Set<Action>();
	private directions = new Map<Action, Point>();
	private readonly readGamepads: ReturnType<typeof createGamepadReader>;
	private pad: Gamepad | undefined;
	private axis = { x: 0, y: 0 };
	private repeat = 0;
	private readonly handle: (key: Button) => boolean;
	private readonly playing: () => boolean;
	private readonly wake: () => void;

	constructor(signal: AbortSignal, playing: () => boolean, handle: (key: Button) => boolean, wake: () => void, pause: () => void) {
		this.readGamepads = createGamepadReader(signal);
		this.handle = handle;
		this.playing = playing;
		this.wake = wake;
		window.addEventListener('keydown', e => {
			const b = keys[e.code];
			if (!b || e.altKey || e.metaKey || e.ctrlKey) return;
			e.preventDefault();
			if (!e.repeat) this.press(e.code, b, 'keys');
		}, { signal });
		window.addEventListener('keyup', e => this.sources.delete(e.code), { signal });
		window.addEventListener('contextmenu', e => e.preventDefault(), { signal });
		window.addEventListener('pointerdown', e => {
			this.wake();
			const touch = e.pointerType !== 'mouse';
			this.device = touch ? 'touch' : 'keys';
			if (!playing() || !(e.target instanceof Element)) return;
			const pad = e.target.closest<HTMLElement>('[data-pad]');
			const name = pad?.dataset['pad'];
			const b = buttons.find(key => key === name);
			if (pad) pad.setPointerCapture(e.pointerId);
			if (name === 'stick') {
				this.stick.id = e.pointerId;
				this.drag(e);
			} else if (b) this.press('pointer' + e.pointerId, b, this.device);
			else if (!touch) this.press('pointer' + e.pointerId, e.button === 2 ? 'heavy' : e.button === 1 ? 'parry' : 'light', 'keys');
		}, { signal });
		window.addEventListener('pointermove', e => this.drag(e), { signal });
		const release = (e: PointerEvent) => {
			this.sources.delete('pointer' + e.pointerId);
			if (e.pointerId === this.stick.id) this.center();
		};
		for (const name of ['pointercancel', 'pointerup', 'lostpointercapture'] as const) {
			window.addEventListener(name, release, { signal });
		}
		const interrupt = () => {
			this.sources.clear();
			this.reset();
			pause();
		};
		window.addEventListener('blur', interrupt, { signal });
		window.addEventListener('gamepaddisconnected', e => {
			if (e.gamepad.index === this.pad?.index) interrupt();
		}, { signal });
	}

	private center() {
		this.stick = { x: 0, y: 0, id: -1 };
		document.querySelector<HTMLElement>('#stick i')?.style.removeProperty('transform');
	}

	private drag(e: PointerEvent) {
		if (this.stick.id !== e.pointerId) return;
		const box = document.getElementById('stick')?.getBoundingClientRect();
		if (!box || !box.width) return;
		const dx = (e.clientX - box.left) / box.width - .5;
		const dy = (e.clientY - box.top) / box.height - .5;
		const scale = Math.max(.29, Math.hypot(dx, dy));
		this.stick.x = dx / scale;
		this.stick.y = dy / scale;
		const dot = document.querySelector<HTMLElement>('#stick i');
		if (dot) dot.style.transform = 'translate(' + this.stick.x * 65 + '%, ' + this.stick.y * 65 + '%)';
	}

	private press(source: string, b: Button, device: Device) {
		if (this.sources.has(source)) return;
		this.device = device;
		this.sources.set(source, b);
		this.wake();
		if (this.handle(b)) return;
		if (this.playing()) for (const key of actions) if (b === key) {
			this.pressed.add(key);
			this.directions.set(key, this.point());
		}
	}

	private held(b: Button) {
		for (const input of this.sources.values()) if (input === b) return true;
		return false;
	}

	poll(dt: number) {
		if (document.hidden || !document.hasFocus()) return;
		const pads = this.readGamepads();
		let active = this.pad && pads[this.pad.index];
		for (const pad of pads) {
			if (pad && (pad.buttons.some(b => b.pressed) || pad.axes.some(a => Math.abs(a) > .55))) {
				active = pad;
				break;
			}
		}
		this.pad = active ?? undefined;
		const axis = function(v = 0) { return Math.abs(v) < .22 ? 0 : v; };
		this.axis.x = axis(active?.axes[0]);
		this.axis.y = axis(active?.axes[1]);
		if (Math.abs(this.axis.x) > .4 || Math.abs(this.axis.y) > .4) this.device = 'pad';
		// Menus take the dominant axis so a diagonal never skips a choice.
		const sideways = Math.abs(this.axis.x) >= Math.abs(this.axis.y);
		const x = sideways ? this.axis.x : 0;
		const y = sideways ? 0 : this.axis.y;
		// Sample the d-pad before the face buttons, including simultaneous presses.
		const inCombat = this.playing();
		const pollButton = (b: Button, i: number) => {
			const source = 'pad' + i;
			const stick = !this.playing() && ((b === 'left' && x < -.55) || (b === 'right' && x > .55)
				|| (b === 'up' && y < -.55) || (b === 'down' && y > .55));
			if (active?.buttons[i]?.pressed || stick) this.press(source, b, 'pad');
			else this.sources.delete(source);
		};
		// In menus, commit the highlighted item before interpreting a new
		// direction. A player may already be leaning into the next room.
		if (inCombat) {
			buttons.forEach((button, i) => { if (i >= 12) pollButton(button, i); });
			buttons.forEach((button, i) => { if (i < 12) pollButton(button, i); });
		} else buttons.forEach(pollButton);
		if (this.playing()) return;
		const dir = (['up', 'down', 'left', 'right'] as const).find(b => this.held(b));
		if (!dir) this.repeat = 0;
		else {
			const previous = this.repeat;
			this.repeat += dt;
			if (previous > .33 && Math.floor(previous * 8) !== Math.floor(this.repeat * 8)) this.handle(dir);
		}
	}

	private point() {
		const horizontal = Number(this.held('right')) - Number(this.held('left'));
		const vertical = Number(this.held('down')) - Number(this.held('up'));
		return { x: horizontal || this.stick.x || this.axis.x, y: vertical || this.stick.y || this.axis.y };
	}

	controls(): Controls {
		const pressed = this.pressed;
		const pressDirections = this.directions;
		if (pressed.size) {
			this.pressed = new Set();
			this.directions = new Map();
		}
		return {
			...this.point(), pressDirections,
			held: new Set(actions.filter(b => this.held(b))), pressed,
		};
	}

	reset() {
		// A held confirm (X / J) must not start a cut in the next room.
		// Keep the source occupied until release, just like a consumed press.
		for (const [source, button] of this.sources) {
			if (actions.some(action => action === button)) this.sources.set(source, null);
		}
		this.pressed.clear();
		this.directions.clear();
		this.center();
	}

	rumble(strength: number) {
		if (this.device !== 'pad') return;
		void this.pad?.vibrationActuator?.playEffect?.('dual-rumble', {
			duration: strength > .5 ? 95 : 36, strongMagnitude: strength * .68, weakMagnitude: strength,
		}).catch(() => {});
	}
}
