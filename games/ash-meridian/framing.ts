import { screen, worldHeight, worldWidth } from './terrain';
import { tileAt } from './combat-map';
import type { Battle, Hex } from './combat-types';

interface Point { x: number; y: number }
export interface Framing extends Point { zoom: number }
export const overview: Framing = { x: worldWidth / 2, y: worldHeight / 2, zoom: 1 };
export const maxZoom = 5;
export const position = function (battle: Battle, h: Hex) { return screen(h, tileAt(battle, h)?.height); };
const clamp = function (value: number, min: number, max: number) {
	return Math.min(max, Math.max(min, value));
};
const fit = function (width: number, height: number) { return Math.min(width / worldWidth, height / worldHeight); };

// Store the view in terrain coordinates so the same subject stays in frame
// through window resizes, board rotation and resolution changes.
const constrain = function (width: number, height: number, frame: Framing): Framing {
	const scale = fit(width, height) * frame.zoom;
	const axis = function (center: number, size: number, span: number) {
		// Some overscan lets the camera pull a mech away from the edge at 1×.
		const margin = Math.min(span * .5, Math.max(0, (size / scale) * .5 - 110));
		return clamp(center, margin, span - margin);
	};
	return { x: axis(frame.x, width, worldWidth), y: axis(frame.y, height, worldHeight), zoom: frame.zoom };
};

export const projection = function (width: number, height: number, frame: Framing) {
	const scale = fit(width, height) * frame.zoom;
	const center = constrain(width, height, frame);
	return { scale, left: width / 2 - center.x * scale, top: height / 2 - center.y * scale };
};

export const fieldCamera = function (battle: Battle) {
	let frame = overview;
	let tracking = true;
	const reset = function () { frame = overview; };
	const toggle = function () {
		tracking = !tracking;
		if (tracking) reset();
	};
	const shift = function (canvas: HTMLCanvasElement, dx: number, dy: number, factor: number, x: number, y: number) {
		const width = canvas.clientWidth, height = canvas.clientHeight;
		if (!width || !height) return;
		const view = projection(width, height, frame);
		const zoom = clamp(frame.zoom * factor, 1, maxZoom);
		const scale = fit(width, height) * zoom;
		if (!dx && !dy && frame.zoom === zoom) return;
		tracking = false;
		frame = constrain(width, height, {
			x: (x - dx - view.left) / view.scale - (x - width / 2) / scale,
			y: (y - dy - view.top) / view.scale - (y - height / 2) / scale, zoom,
		});
	};
	const reveal = function (canvas: HTMLCanvasElement, h: Hex, center: boolean) {
		const focus = position(battle, h);
		const width = canvas.clientWidth, height = canvas.clientHeight;
		const scale = fit(width, height) * frame.zoom;
		if (!scale || tracking) return;
		const move = function (at: number, target: number, size: number) {
			const reach = center ? 0 : Math.max(0, size / (2 * scale) - 95);
			return clamp(at, target - reach, target + reach);
		};
		frame = constrain(width, height, {
			x: move(frame.x, focus.x, width), y: move(frame.y, focus.y, height), zoom: frame.zoom,
		});
	};
	// Compose fire with both ends of the shot in view. The same calculation
	// tightens to a single moving subject, leaving room for labels and plumes.
	const follow = function (canvas: HTMLCanvasElement, dt: number, subject?: Point, target = subject) {
		if (!tracking || !dt) return;
		const width = canvas.clientWidth, height = canvas.clientHeight;
		if (!width || !height) return;
		let goal = overview;
		if (subject && target) {
			const scale = Math.min(width / (Math.abs(subject.x - target.x) + 230),
				height / (Math.abs(subject.y - target.y) + 200));
			const zoom = clamp(scale / fit(width, height), 1, width < 650 ? 2.85 : 2.15);
			goal = constrain(width, height, { x: (subject.x + target.x) / 2, y: (subject.y + target.y) / 2 - 18, zoom });
		}
		const ease = 1 - Math.exp(-dt / (subject ? 75 : 60));
		frame = {
			x: frame.x + (goal.x - frame.x) * ease,
			y: frame.y + (goal.y - frame.y) * ease,
			zoom: frame.zoom + (goal.zoom - frame.zoom) * ease,
		};
	};
	return { get frame() { return frame; }, get tracking() { return tracking; }, reset, toggle, reveal, shift, follow };
};
