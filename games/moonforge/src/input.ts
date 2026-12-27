import { readGamepads } from '../../../shared/input';
import type { Controls } from './combat';

export type Device = 'pad' | 'keys' | 'touch';
export type Command = 'up' | 'down' | 'left' | 'right' | 'accept' | 'back' | 'pause' | 'attack' | 'guard' | 'full';
const keys: Record<string, Command> = {
	KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
	ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
	KeyJ: 'attack', Space: 'attack', KeyK: 'guard', ShiftLeft: 'guard', ShiftRight: 'guard',
	Escape: 'back', KeyP: 'pause', Enter: 'accept', KeyF: 'full',
};
const padCommands: readonly Command[] = ['accept', 'back', 'attack', 'guard', 'pause', 'up', 'down', 'left', 'right'];
const normalize = function(v: number) {
	return Math.abs(v) < .24 ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - .24) / .62);
};

export class Input {
	device: Device = matchMedia('(pointer:coarse)').matches ? 'touch' : 'keys';
	private keyboard = new Map<string, Command>();
	private fingers = new Map<number, Command>();
	private held = new Set<Command>();
	private taps = new Set<Command>();
	private pad: number | undefined;
	private axis = 0;
	private neutralRequired = !document.hasFocus();
	private ignored = new Set<Command>();
	private staleAxis = 0;
	private repeat = 0;
	private deadline = 0;
	private mouseTarget: number | undefined;
	private mouseButtons = 0;

	constructor(
		private command: (action: Command) => void,
		private unlock: () => void,
		private interrupt: () => void,
		private playing: () => boolean,
	) {
		window.addEventListener('keydown', e => {
			const action = keys[e.code];
			if (!action || e.ctrlKey || e.metaKey || e.altKey) return;
			e.preventDefault();
			if (e.repeat) return;
			this.activate('keys');
			this.keyboard.set(e.code, action);
			this.press(action);
		});
		window.addEventListener('keyup', e => this.keyboard.delete(e.code));
		window.addEventListener('contextmenu', e => e.preventDefault());
		window.addEventListener('pointerdown', e => {
			this.activate(e.pointerType === 'mouse' ? 'keys' : 'touch');
			if (!this.playing()) return;
			const control = e.target instanceof Element ? e.target.closest('button') : null;
			const key = control?.dataset['pad'];
			if (key === 'left' || key === 'right' || key === 'attack' || key === 'guard') {
				this.fingers.set(e.pointerId, key);
				this.taps.add(key);
				control?.setPointerCapture(e.pointerId);
			} else if (!control && e.pointerType === 'mouse') {
				this.mouse(e);
				if (e.target instanceof Element) e.target.setPointerCapture(e.pointerId);
			}
		});
		window.addEventListener('pointermove', e => {
			const direction = this.fingers.get(e.pointerId);
			if (direction === 'left' || direction === 'right') {
				const key = document.elementFromPoint(e.clientX, e.clientY)?.closest('button')?.dataset['pad'];
				if (key === 'left' || key === 'right') this.fingers.set(e.pointerId, key);
			}
			if (this.mouseButtons && e.pointerType === 'mouse') this.mouse(e);
		});
		const release = (e: PointerEvent) => {
			this.fingers.delete(e.pointerId);
			if (e.pointerType === 'mouse') this.resetMouse();
		};
		window.addEventListener('pointerup', release);
		window.addEventListener('pointercancel', release);
		window.addEventListener('blur', () => this.lost());
		document.addEventListener('visibilitychange', () => { if (document.hidden) this.lost(); });
	}

	private resetMouse() {
		this.mouseButtons = 0;
		this.mouseTarget = undefined;
	}

	private mouse(e: PointerEvent) {
		const pressed = e.buttons & ~this.mouseButtons;
		if (pressed & 1) this.taps.add('attack');
		if (pressed & 2) this.taps.add('guard');
		this.mouseButtons = e.buttons;
		this.mouseTarget = e.buttons & 4 ? this.target(e) : undefined;
	}

	private target(e: PointerEvent) {
		const rect = document.querySelector('canvas')?.getBoundingClientRect();
		return rect ? (e.clientX - rect.left) * 480 / rect.width : 240;
	}

	private press(action: Command) {
		this.taps.add(action);
		this.command(action);
	}

	private lost() {
		this.clear();
		this.neutralRequired = true;
		this.interrupt();
	}

	private activate(device: Device) {
		this.device = device;
		this.unlock();
	}

	clear() {
		this.fingers.clear();
		this.keyboard.clear();
		this.taps.clear();
		this.resetMouse();
		this.ignored = new Set(this.held);
		this.staleAxis = Math.sign(this.axis);
	}

	poll(now: number) {
		if (document.hidden || !document.hasFocus()) return;
		const pads = readGamepads();
		if (this.pad !== undefined && !pads[this.pad]?.connected) {
			this.pad = undefined;
			this.held.clear();
			this.axis = 0;
			if (this.device === 'pad') this.lost();
		}
		for (const pad of pads) {
			if (!pad?.connected || (this.pad !== undefined && this.pad !== pad.index)) continue;
			const down = function(i: number) { return Boolean(pad.buttons[i]?.pressed); };
			const x = normalize(pad.axes[0] ?? 0);
			const y = normalize(pad.axes[1] ?? 0);
			const buttons = [down(0), down(1), down(2) || down(7), down(4) || down(6), down(9),
				down(12) || y < -.54, down(13) || y > .54, down(14) || x < -.54, down(15) || x > .54];
			const next = new Set(padCommands.filter((_, i) => buttons[i]));
			if (this.pad === undefined && !this.neutralRequired && !next.size && !x) continue;
			this.pad = pad.index;
			const prev = this.held;
			this.held = next;
			this.axis = down(14) || down(15) ? Number(down(15)) - Number(down(14)) : x;
			for (const key of this.ignored) if (!next.has(key)) this.ignored.delete(key);
			if (this.staleAxis !== Math.sign(this.axis)) this.staleAxis = 0;
			if (this.neutralRequired) {
				if (!next.size && !this.axis) this.neutralRequired = false;
				return;
			}
			const fresh = padCommands.find(k => next.has(k) && !prev.has(k));
			const nav = padCommands.slice(5).find(k => next.has(k) && !this.ignored.has(k));
			if (fresh || (this.axis && !this.staleAxis && this.playing() && this.device !== 'pad')) this.activate('pad');
			if (fresh) {
				this.deadline = now + 410;
				this.press(fresh);
			} else if (!this.playing() && nav && now >= this.deadline && now >= this.repeat) {
				this.repeat = now + 165;
				this.command(nav);
			}
			return;
		}
	}

	controls(x: number, frozen: boolean): Controls {
		const active = new Set([...this.keyboard.values(), ...this.fingers.values(), ...this.taps]);
		if (!frozen) this.taps.clear();
		const pointer = this.mouseTarget === undefined || Math.abs(this.mouseTarget - x) < 4 ? 0 : Math.sign(this.mouseTarget - x);
		const pad = (k: Command) => !this.neutralRequired && !this.ignored.has(k) && this.held.has(k);
		return {
			move: pointer || Number(active.has('right')) - Number(active.has('left')) || (this.neutralRequired || this.staleAxis ? 0 : this.axis),
			attack: Boolean(this.mouseButtons & 1) || active.has('attack') || pad('attack') || pad('accept'),
			guard: Boolean(this.mouseButtons & 2) || active.has('guard') || pad('guard') || pad('back'),
		};
	}
}
