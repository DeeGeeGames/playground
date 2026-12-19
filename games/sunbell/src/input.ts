export type Device = 'pad' | 'keys' | 'pointer' | 'touch';
type Direction = 'left' | 'right' | 'up' | 'down';
export type Command = 'accept' | 'back' | 'pause' | Direction | 'prev' | 'next' | 'full';
type Handlers = {
	command: (command: Command) => void,
	change: (device: Device) => void,
	unlock: () => void,
	suspend: () => void,
	playing: () => boolean,
};
const commands = new Map<string, Command>([
	['Enter', 'accept'], ['NumpadEnter', 'accept'], ['Space', 'accept'], ['Escape', 'back'], ['Backspace', 'back'],
	['KeyP', 'pause'], ['ArrowLeft', 'left'], ['ArrowRight', 'right'], ['ArrowUp', 'up'], ['ArrowDown', 'down'],
	['KeyA', 'left'], ['KeyD', 'right'], ['KeyW', 'up'], ['KeyS', 'down'], ['KeyQ', 'prev'], ['KeyE', 'next'],
	['KeyF', 'full'], ['F11', 'full'],
]);

const gamepads = function() {
	try { return navigator.getGamepads?.() ?? []; }
	catch { return []; } // A host page may restrict the Gamepad API.
};
const stick = function(pad: Gamepad, axis: number) {
	const value = pad.axes[axis] ?? 0;
	return Math.sign(value) * Math.max(0, (Math.abs(value) - .21) / .79);
};

const sample = function(pad: Gamepad) {
	const down = function(i: number) { return pad.buttons[i]?.pressed || (pad.buttons[i]?.value ?? 0) > .5; };
	const dx = Number(down(15)) - Number(down(14));
	const dy = Number(down(13)) - Number(down(12));
	const x = dx || dy ? dx : stick(pad, 0);
	const y = dx || dy ? dy : stick(pad, 1);
	let direction: Direction | undefined;
	if (Math.abs(x) > .5 || Math.abs(y) > .5) {
		direction = Math.abs(x) > Math.abs(y) ? x < 0 ? 'left' : 'right' : y < 0 ? 'up' : 'down';
	}
	const buttons = new Set<Command>();
	if (down(9)) buttons.add('pause');
	if (down(1)) buttons.add('back');
	if (down(0) || down(7)) buttons.add('accept');
	if (down(4)) buttons.add('prev');
	if (down(5)) buttons.add('next');
	return { index: pad.index, direction, buttons, confirm: down(0), trigger: down(7), focus: down(6) || down(2), aim: x * Math.abs(x) };
};
const fallback = function(): Device { return navigator.maxTouchPoints ? 'touch' : 'keys'; };

export class Controls {
	device: Device = gamepads().some(p => p?.connected) ? 'pad' : fallback();
	private events = new AbortController();
	private held = new Set<string>();
	private repeatKey: string | undefined;
	private padIndex = -1;
	private occupied = new Set<number>();
	private last: ReturnType<typeof sample> | undefined;
	private refocusing = false;
	private repeatAt = Infinity;
	private actions: Handlers;
	aim = 0;
	focus = false;

	get accelerate(): boolean {
		if (!this.actions.playing()) return false;
		return this.held.has('Space') || this.held.has('Enter') || this.held.has('NumpadEnter') ||
			(this.device === 'pad' && Boolean(this.last?.buttons.has('accept')));
	}

	constructor(actions: Handlers) {
		this.actions = actions;
		const { signal } = this.events;
		window.addEventListener('keydown', e => {
			if (e.ctrlKey || e.metaKey || e.altKey) return;
			const command = commands.get(e.code);
			if (!command && !e.code.startsWith('Shift')) {
				if (!e.repeat) actions.unlock();
				return;
			}
			e.preventDefault();
			if (e.repeat) {
				if (this.repeatKey === e.code && command && this.device === 'keys') actions.command(command);
				return;
			}
			this.held.add(e.code);
			this.use('keys');
			if (!command) return;
			const move = command === 'left' || command === 'right' || command === 'up' || command === 'down';
			this.repeatKey = move && !actions.playing() ? e.code : undefined;
			actions.command(command);
		}, { signal });
		window.addEventListener('keyup', e => {
			this.held.delete(e.code);
			if (this.repeatKey === e.code) this.repeatKey = undefined;
		}, { signal });
		window.addEventListener('pointerdown', e => this.use(e.pointerType === 'touch' ? 'touch' : 'pointer'), { capture: true, signal });
		// Touch and pen can grant audio activation only on release.
		window.addEventListener('pointerup', () => actions.unlock(), { capture: true, signal });
		window.addEventListener('pointermove', e => {
			if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) this.change('pointer');
		}, { signal });
		window.addEventListener('blur', () => this.suspend(), { signal });
		document.addEventListener('visibilitychange', () => { if (document.hidden) this.suspend(); }, { signal });
		window.addEventListener('gamepaddisconnected', e => this.disconnect(e.gamepad.index), { signal });
	}
	dispose() {
		this.events.abort();
		this.reset();
	}
	private reset() {
		this.held.clear();
		this.repeatKey = undefined;
		this.last = undefined;
		this.repeatAt = Infinity;
		this.aim = 0;
		this.focus = false;
	}
	private suspend() {
		this.reset();
		this.refocusing = true;
		this.actions.suspend();
	}
	private disconnect(index: number) {
		this.occupied.delete(index);
		if (index !== this.padIndex) return;
		this.padIndex = -1;
		this.last = undefined;
		if (this.device === 'pad') {
			this.change(fallback());
			this.suspend();
		}
	}
	private change(device: Device) {
		if (device !== this.device) {
			this.device = device;
			this.repeatKey = undefined;
			this.repeatAt = Infinity;
			this.actions.change(device);
		}
	}
	private use(device: Device) {
		this.change(device);
		this.actions.unlock();
	}
	buzz(duration: number, strength: number) {
		if (this.device !== 'pad') return;
		const motor = gamepads()[this.padIndex]?.vibrationActuator;
		void motor?.playEffect?.('dual-rumble', {
			duration, strongMagnitude: strength * .6, weakMagnitude: strength,
		}).catch(() => {});
	}
	poll(now: number) {
		if (this.events.signal.aborted || document.hidden || !document.hasFocus()) return;
		const key = (code: string, alternate: string) => Number(this.held.has(code) || this.held.has(alternate));
		this.aim = key('ArrowRight', 'KeyD') - key('ArrowLeft', 'KeyA');
		this.focus = Boolean(key('ShiftLeft', 'ShiftRight'));
		const pads = gamepads();
		if (this.padIndex >= 0 && !pads[this.padIndex]?.connected) this.disconnect(this.padIndex);

		// Retain the active pad until neutral. A second pad already held down
		// cannot claim control, even across a disconnect or return to the tab.
		const occupied = new Set<number>();
		let current: ReturnType<typeof sample> | undefined;
		let next: ReturnType<typeof sample> | undefined;
		const playing = this.actions.playing();
		for (const p of pads) {
			if (!p?.connected) continue;
			const pad = sample(p);
			if (!pad.buttons.size && !pad.direction && !(playing && (pad.focus || pad.aim))) continue;
			occupied.add(pad.index);
			if (pad.index === this.last?.index) current = pad;
			else if (!this.occupied.has(pad.index)) next ??= pad;
		}
		this.occupied = occupied;
		const pad = this.refocusing ? undefined : current ?? next;
		this.refocusing = false;
		const previous = current ? this.last : undefined;
		this.last = pad;
		if (!pad) return;
		this.padIndex = pad.index;
		const action = [...pad.buttons].find(command => !previous?.buttons.has(command));
		// A second physical press may Ring while the launch trigger is held.
		// Keep both buttons a single confirm in menus.
		const extraPress = playing && previous && ((pad.confirm && !previous.confirm) || (pad.trigger && !previous.trigger));
		const moved = pad.direction !== previous?.direction;
		if (!previous || action || extraPress || moved || (pad.focus && !previous.focus)) this.use('pad');
		if (this.device !== 'pad') return;
		this.aim = pad.aim;
		this.focus = pad.focus;
		// Pause, accept and back take priority over motion. An aim held at
		// the end of a shot must not scroll the result menu.
		if (action || playing) {
			this.repeatAt = Infinity;
			if (action) this.actions.command(action);
			else if (extraPress) this.actions.command('accept');
		} else if (pad.direction && (moved || now >= this.repeatAt)) {
			this.repeatAt = now + (moved ? 360 : 135);
			this.actions.command(pad.direction);
		}
	}
}
