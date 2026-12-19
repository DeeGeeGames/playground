export type Command = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back' | 'pause' | 'hint' | 'undo' | 'reset';
export type Device = 'keys' | 'pad' | 'pointer';

const keys = new Map<string, Command>([
	['ArrowUp', 'up'], ['ArrowDown', 'down'], ['ArrowLeft', 'left'], ['ArrowRight', 'right'],
	['KeyW', 'up'], ['KeyS', 'down'], ['KeyA', 'left'], ['KeyD', 'right'],
	['Enter', 'confirm'], ['Space', 'confirm'], ['Escape', 'back'], ['KeyP', 'pause'],
	['KeyH', 'hint'], ['KeyZ', 'undo'], ['KeyR', 'reset'],
]);
const repeatable = (key: Command) => ['up', 'down', 'left', 'right'].includes(key);

const readPad = function (pad: Gamepad): Command | undefined {
	const held = (i: number) => pad.buttons[i]?.pressed;
	if (held(9)) return 'pause';
	if (held(0)) return 'confirm';
	if (held(1)) return 'back';
	if (held(2)) return 'undo';
	if (held(3)) return 'hint';
	if (held(4)) return 'reset';
	const x = pad.axes[0] ?? 0;
	const y = pad.axes[1] ?? 0;
	if (held(12) || (y < -0.55 && Math.abs(y) >= Math.abs(x))) return 'up';
	if (held(13) || (y > 0.55 && Math.abs(y) >= Math.abs(x))) return 'down';
	if (held(14) || x < -0.55) return 'left';
	if (held(15) || x > 0.55) return 'right';
	return undefined;
};

export const listen = function (dispatch: (key: Command, device: Device) => void, unlock: () => void) {
	const abort = new AbortController();
	const { signal } = abort;
	window.addEventListener('pointerdown', unlock, { signal, capture: true });
	window.addEventListener('keydown', function (event) {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		unlock();
		const key = keys.get(event.code);
		if (!key) return;
		event.preventDefault();
		if (!event.repeat || repeatable(key)) dispatch(key, 'keys');
	}, { signal });
	let previous: Command | undefined;
	let repeat = 0;
	let frame: number;
	const poll = function (time: number) {
		frame = requestAnimationFrame(poll);
		if (document.hidden || !document.hasFocus()) return;
		let pressed: Command | undefined;
		try {
			for (const pad of navigator.getGamepads?.() ?? []) {
				if (pad && (pressed = readPad(pad))) break;
			}
		} catch { return; } // Embedded pages may restrict gamepad access.
		if (pressed && (pressed !== previous || (repeatable(pressed) && time >= repeat))) {
			repeat = time + (pressed === previous ? 146 : 370);
			unlock();
			dispatch(pressed, 'pad');
		}
		previous = pressed;
	};
	frame = requestAnimationFrame(poll);
	return function () {
		abort.abort();
		cancelAnimationFrame(frame);
	};
};
