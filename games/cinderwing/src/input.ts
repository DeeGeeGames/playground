export type Device = 'keys' | 'touch' | 'pad' | 'mouse';
type Direction = 'up' | 'down' | 'left' | 'right';
export type Action = Direction | 'confirm' | 'back' | 'pause' | 'full' | 'mute';

interface Callbacks {
	action(key: Action): void;
	wake(): void;
	device(value: Device): void;
	blur(): void;
	flying(): boolean;
}

const bindings = new Map<string, Action>([
	['ArrowLeft', 'left'], ['KeyA', 'left'], ['ArrowRight', 'right'], ['KeyD', 'right'],
	['ArrowUp', 'up'], ['KeyW', 'up'], ['ArrowDown', 'down'], ['KeyS', 'down'],
	['Enter', 'confirm'], ['Space', 'confirm'], ['KeyZ', 'confirm'], ['Escape', 'back'],
	['KeyP', 'pause'], ['KeyF', 'full'], ['KeyM', 'mute'],
]);

const neutral = { x: 0, y: 0 };
const vector = function (x: number, y: number, deadzone = 0) {
	const length = Math.hypot(x, y);
	if (length <= deadzone) return neutral;
	const scale = Math.min(1, (length - deadzone) / (1 - deadzone)) / length;
	return { x: x * scale, y: y * scale };
};

const samplePad = function (pad: Gamepad) {
	const down = function (button: number) { return pad.buttons[button]?.pressed ?? false; };
	const dx = Number(down(15)) - Number(down(14));
	const dy = Number(down(13)) - Number(down(12));
	const move = dx || dy ? vector(dx, dy) : vector(pad.axes[0] ?? 0, pad.axes[1] ?? 0, 0.19);
	const { x, y } = move;
	const direction: Direction | null = Math.max(Math.abs(x), Math.abs(y)) < 0.48 ? null
		: Math.abs(x) > Math.abs(y) ? x > 0 ? 'right' : 'left' : y > 0 ? 'down' : 'up';
	const confirm = down(0);
	const shield = confirm || down(7) || (pad.buttons[7]?.value ?? 0) > 0.4;
	return { index: pad.index, move, direction, confirm, shield, back: down(1), pause: down(9) };
};

const controllers = function () {
	try {
		return (navigator.getGamepads?.() ?? []).flatMap(pad => pad?.connected ? [samplePad(pad)] : []);
	} catch {
		// A host can disallow the Gamepad API when the page is embedded.
		return [];
	}
};

export const bindInputs = function (root: HTMLElement, canvas: HTMLCanvasElement, callbacks: Callbacks) {
	const events = new AbortController();
	const { signal } = events;
	const stick = root.querySelector<HTMLElement>('#stick');
	const thumb = stick?.querySelector('i');
	const shield = root.querySelector<HTMLElement>('#shield');
	if (!stick || !thumb || !shield) throw new Error('Missing flight controls');

	let device: Device | undefined;
	const select = function (value: Device) {
		if (device === value) return;
		device = value;
		callbacks.device(value);
	};
	const emit = function (action: Action) {
		callbacks.action(action === 'back' && callbacks.flying() ? 'pause' : action);
	};

	const keys = new Set<string>();
	let target: { x: number; y: number } | null = null;
	let drag: { id: number; x: number; y: number; radius: number } | undefined;
	let steer = neutral;
	const shields = new Set<number>();
	let pad: ReturnType<typeof samplePad> | undefined;
	let blockShield = false;
	let blockMove = false;
	let refocusing = false;
	let repeat = Infinity;
	const center = function () {
		drag = undefined;
		steer = neutral;
		thumb.style.transform = '';
	};
	const blockHeldPad = function () {
		// Require release of the controls that opened this screen.
		blockShield = Boolean(pad?.shield);
		blockMove = pad !== undefined && pad.move !== neutral;
		repeat = Infinity;
	};
	const reset = function () {
		keys.clear();
		target = null;
		shields.clear();
		center();
		blockHeldPad();
	};

	window.addEventListener('keydown', function (event) {
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		const action = bindings.get(event.code);
		if (!action) return;
		event.preventDefault();
		const move = action === 'left' || action === 'right' || action === 'up' || action === 'down';
		if (event.repeat && (!move || !keys.has(event.code) || callbacks.flying())) return;
		if (!event.repeat) callbacks.wake();
		select('keys');
		keys.add(event.code);
		if (move) target = null;
		if (!callbacks.flying() || (!move && action !== 'confirm')) emit(action);
	}, { signal });
	window.addEventListener('keyup', event => keys.delete(event.code), { signal });

	const aim = function (event: PointerEvent) {
		const rect = canvas.getBoundingClientRect();
		if (!rect.width || !rect.height) return;
		target = {
			x: 960 * Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
			y: 540 * Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
		};
	};
	const drive = function (event: PointerEvent) {
		if (!drag) return;
		const dx = event.clientX - drag.x;
		const dy = event.clientY - drag.y;
		const { radius } = drag;
		const distance = Math.hypot(dx, dy);
		// Follow the finger past the edge for immediate reversals on long drags.
		if (distance > radius) {
			drag.x += dx * (1 - radius / distance);
			drag.y += dy * (1 - radius / distance);
		}
		steer = vector(dx / radius, dy / radius, 0.1);
		thumb.style.transform = `translate(${steer.x * radius}px,${steer.y * radius}px)`;
	};
	root.addEventListener('pointerdown', function (event) {
		callbacks.wake();
		const mouse = event.pointerType === 'mouse';
		select(mouse ? 'mouse' : 'touch');
		if (!callbacks.flying() || event.button !== 0 || !(event.target instanceof Element)) return;
		const id = event.pointerId;
		if (shield.contains(event.target) || (mouse && event.target === canvas)) {
			event.preventDefault();
			event.target.setPointerCapture(id);
			if (event.target === canvas) aim(event);
			shields.add(id);
		} else if (drag === undefined && (event.target === canvas || stick.contains(event.target))) {
			event.preventDefault();
			event.target.setPointerCapture(id);
			target = null;
			const rect = stick.getBoundingClientRect();
			drag = event.target === canvas ? { id, x: event.clientX, y: event.clientY, radius: 40 }
				: { id, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, radius: Math.max(1, rect.width * 0.35) };
			drive(event);
		}
	}, { signal, capture: true });
	root.addEventListener('pointermove', function (event) {
		if (!callbacks.flying()) return;
		if (drag?.id === event.pointerId) drive(event);
		else if (event.pointerType === 'mouse' && event.target === canvas) {
			select('mouse');
			aim(event);
		}
	}, { signal });
	const release = function (event: PointerEvent) {
		if (event.pointerId === drag?.id) center();
		shields.delete(event.pointerId);
		// Touch and pen gestures grant transient user activation on release.
		if (event.type === 'pointerup' && event.pointerType !== 'mouse') callbacks.wake();
	};
	for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
		window.addEventListener(name, release, { signal });
	}

	const blur = function () {
		refocusing = true;
		reset();
		if (callbacks.flying()) callbacks.blur();
	};
	window.addEventListener('blur', blur, { signal });
	document.addEventListener('visibilitychange', function () { if (document.hidden) blur(); }, { signal });
	const poll = function () {
		if (document.hidden || !document.hasFocus()) return;
		const pads = controllers();
		const previous = pad;
		const current = pads.find(p => p.index === previous?.index);
		const active = function (p: ReturnType<typeof samplePad>) {
			return p.move !== neutral || p.shield || p.back || p.pause;
		};
		pad = current && active(current) ? current : pads.find(active) ?? current;
		if (refocusing) {
			// A button pressed in another window must not resume a paused run.
			refocusing = false;
			blockHeldPad();
			return;
		}
		if (previous && !current && device === 'pad') {
			blur();
			return;
		}
		if (!pad) return;
		if (!pad.shield) blockShield = false;
		if (pad.move === neutral) blockMove = false;
		if (!active(pad)) return;
		select('pad');
		if (pad.move !== neutral && !blockMove) target = null;
		const now = performance.now();
		const changed = pad.direction !== previous?.direction;
		let action: Action | undefined;
		if (pad.pause && !previous?.pause) action = 'pause';
		else if (pad.back && !previous?.back) action = 'back';
		else if (!callbacks.flying()) {
			if (pad.confirm && !previous?.confirm) action = 'confirm';
			else if (pad.direction && !blockMove && (changed || now >= repeat)) {
				repeat = now + (changed ? 360 : 155);
				action = pad.direction;
			}
		}
		if (action) {
			callbacks.wake();
			emit(action);
		}
	};

	const read = function () {
		const held = function (code: string, alternate: string) { return Number(keys.has(code) || keys.has(alternate)); };
		const move = blockMove ? neutral : pad?.move ?? neutral;
		const x = held('ArrowRight', 'KeyD') - held('ArrowLeft', 'KeyA') + steer.x + move.x;
		const y = held('ArrowDown', 'KeyS') - held('ArrowUp', 'KeyW') + steer.y + move.y;
		return {
			...vector(x, y),
			shield: keys.has('Space') || keys.has('KeyZ') || shields.size > 0 || (!blockShield && Boolean(pad?.shield)),
			target: x || y ? null : target,
		};
	};

	return { poll, read, reset, dispose() { events.abort(); reset(); } };
};
