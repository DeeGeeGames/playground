interface Point { x: number; y: number }
type Shift = (dx: number, dy: number, factor: number, x: number, y: number) => void;

const distance = function (a: Point, b: Point) { return Math.hypot(b.x - a.x, b.y - a.y); };

// Operate in CSS pixels. Translate the old midpoint to the new midpoint,
// then scale around that new point, even when just one finger is moving.
export const gestures = function (shift: Shift, tap?: (e: PointerEvent) => void) {
	const fingers = new Map<number, Point>();
	let dragged = false;
	const down = function (e: PointerEvent) {
		if (!(e.target instanceof Element) || e.button > 1 || fingers.size >= 2) return;
		dragged = fingers.size > 0 || e.button !== 0;
		fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		// Capture at the actual button or canvas so taps keep their native target.
		e.target.setPointerCapture(e.pointerId);
	};
	const move = function (e: PointerEvent) {
		const old = fingers.get(e.pointerId);
		if (!old || !(e.currentTarget instanceof Element)) return;
		const point = { x: e.clientX, y: e.clientY };
		if (!dragged && distance(old, point) < (e.pointerType === 'touch' ? 8 : 4)) return;
		dragged = true;
		const other = Array.from(fingers.values()).find(p => p !== old);
		const bounds = e.currentTarget.getBoundingClientRect();
		const dx = point.x - old.x, dy = point.y - old.y;
		fingers.set(e.pointerId, point);
		if (other) {
			const factor = Math.max(12, distance(point, other)) / Math.max(12, distance(old, other));
			shift(dx / 2, dy / 2, factor, (point.x + other.x) / 2 - bounds.left, (point.y + other.y) / 2 - bounds.top);
		} else shift(dx, dy, 1, point.x - bounds.left, point.y - bounds.top);
	};
	const up = function (e: PointerEvent) {
		if (!fingers.has(e.pointerId)) return;
		move(e);
		fingers.delete(e.pointerId);
		if (!dragged) tap?.(e);
	};
	const cancel = function (e: PointerEvent) {
		if (fingers.delete(e.pointerId)) dragged = true;
	};
	const click = Object.assign(function (e: MouseEvent) {
		if (!dragged || !e.detail) return;
		e.preventDefault();
		e.stopPropagation();
	}, { capture: true });
	const wheel = function (e: WheelEvent) {
		if (!(e.currentTarget instanceof Element)) return;
		e.preventDefault();
		const bounds = e.currentTarget.getBoundingClientRect();
		const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? bounds.height : 1);
		// Browsers deliver trackpad pinches as smaller Ctrl+wheel deltas.
		const factor = Math.exp(Math.max(-.42, Math.min(.42, -pixels * (e.ctrlKey ? .01 : .0025))));
		shift(0, 0, factor, e.clientX - bounds.left, e.clientY - bounds.top);
	};
	return { down, move, up, cancel, click, wheel };
};
