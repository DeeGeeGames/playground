// A host can expose the Gamepad API but deny it to the embedded game.
// Keyboard and touch still need the frame loop in that case.
let denied = false;
export const readGamepads = function () {
	if (denied) return [];
	try { return navigator.getGamepads?.() ?? []; }
	catch (error) {
		if (error instanceof DOMException && error.name === 'SecurityError') denied = true;
		return [];
	}
};

// The browser can deliver the same controller input to the host and its
// visible iframes. An input held across a focus change belongs to the host.
export const createGamepadReader = function (signal: AbortSignal) {
	let interrupted = !document.hasFocus();
	const held = new Set<number>();
	const suspend = function () { interrupted = true; };
	window.addEventListener('blur', suspend, { signal });
	document.addEventListener('visibilitychange', function () {
		if (document.hidden) suspend();
	}, { signal });

	return function () {
		if (document.hidden || !document.hasFocus()) {
			suspend();
			return [];
		}
		const pads = readGamepads();
		if (!interrupted && !held.size) return pads;
		const resumed = interrupted;
		interrupted = false;
		return pads.map(function (pad, index) {
			if (!resumed && !held.has(index)) return pad;
			if (pad?.connected && (pad.buttons.some(b => b.pressed || b.value > .22)
				|| pad.axes.slice(0, 4).some(v => Math.abs(v) > .3))) {
				held.add(index);
				return null;
			}
			held.delete(index);
			return pad;
		});
	};
};
