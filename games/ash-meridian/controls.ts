import type { StopGame } from '../../shared/lifecycle';

export interface Actions {
	back(): void;
	menu(): void;
	board(dx: number, dy: number): boolean;
	select(): void;
	inspect(): void;
	map(): { pan(dx: number, dy: number): void; zoom(dir: number): void; reset(): void } | undefined;
	device(kind: 'pad' | 'keys' | 'touch' | 'mouse'): void;
	sound(strong: boolean): void;
}

const controls = function (root: HTMLElement) {
	const surface = root.querySelector('.veil') ?? root;
	return Array.from(surface.querySelectorAll<HTMLElement>('button:enabled, a[href], canvas[tabindex]'))
		.filter(node => node.offsetWidth && node.offsetHeight && !node.closest('[inert]'));
};

export const focusControl = function (root: HTMLElement, preferred?: string) {
	const options = controls(root);
	const target = (preferred ? options.find(el => el.matches(preferred)) : undefined)
		?? options.find(el => el.hasAttribute('data-default')) ?? options[0];
	target?.focus({ preventScroll: true });
	target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
};

export const input = function (root: HTMLElement, actions: Actions, signal: AbortSignal) {
	const own = function () {
		const options = controls(root);
		const current = options.find(el => el === document.activeElement);
		return { options, current };
	};
	const focus = function (el: HTMLElement) {
		el.focus({ preventScroll: true });
		el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	};
	const tab = function (dir: number) {
		const { options, current } = own();
		if (!current) return focusControl(root);
		const target = options[(options.indexOf(current) + options.length + dir) % options.length];
		if (target) focus(target);
	};
	const scroll = function (amount: number) {
		const sheet = root.querySelector('.veil .sheet-body');
		if (sheet) { sheet.scrollBy(0, amount); return; }
		let target = document.activeElement;
		while (target && target !== root && target.scrollHeight <= target.clientHeight) target = target.parentElement;
		if (target && root.contains(target)) target.scrollBy(0, amount);
	};
	const move = function (dx: number, dy: number) {
		const { options, current } = own();
		if (!current) return focusControl(root);
		if (dy && root.querySelector('.veil') && options.length === 1) {
			scroll(dy * 110);
			return;
		}
		if (current instanceof HTMLCanvasElement && actions.board(dx, dy)) return;
		const box = current.getBoundingClientRect();
		let best = Infinity;
		let next: HTMLElement | undefined;
		for (const node of options) {
			if (current === node) continue;
			const rect = node.getBoundingClientRect();
			const x = (rect.left + rect.right - box.left - box.right) / 2;
			const y = (rect.top + rect.bottom - box.top - box.bottom) / 2;
			const forward = dx * x + dy * y;
			if (forward < 3) continue;
			const side = Math.abs(dx * y - dy * x);
			const gap = side - (dx ? box.height + rect.height : box.width + rect.width) / 2;
			const score = forward + side * .4 + Math.max(gap, 0) * 4;
			if (score < best) { best = score; next = node; }
		}
		if (next) focus(next);
		else tab(dx + dy);
	};
	const press = function (key: string) {
		switch (key) {
			case 'left': move(-1, 0); break;
			case 'right': move(1, 0); break;
			case 'up': move(0, -1); break;
			case 'down': move(0, 1); break;
			case 'pageup': scroll(-window.innerHeight * .5); break;
			case 'pagedown': scroll(window.innerHeight * .5); break;
			case 'prev': tab(-1); break;
			case 'next': tab(1); break;
			case 'ok': {
				const { current } = own();
				if (!current) focusControl(root);
				else if (current instanceof HTMLCanvasElement) actions.select();
				else current.click();
				break;
			}
			case 'back': actions.back(); break;
			case 'menu': actions.menu(); break;
			case 'map': actions.board(0, 0); break;
			case 'inspect': actions.inspect(); break;
			case 'in': actions.map()?.zoom(1); break;
			case 'out': actions.map()?.zoom(-1); break;
			case 'fit': actions.map()?.reset(); break;
		}
	};
	const bindings = new Map(Object.entries({
		ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
		PageUp: 'pageup', PageDown: 'pagedown', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', KeyM: 'map', KeyI: 'inspect',
		Enter: 'ok', Space: 'ok', Escape: 'back', KeyP: 'menu', Equal: 'in', Minus: 'out', Home: 'fit', NumpadAdd: 'in', NumpadSubtract: 'out',
	}));
	const panning = new Set<string>();
	window.addEventListener('blur', () => panning.clear(), {signal});
	window.addEventListener('keyup', e => panning.delete(e.code), {signal});
	window.addEventListener('keydown', e => {
		if (e.ctrlKey || e.altKey || e.metaKey) return;
		const key = e.code === 'Tab' ? e.shiftKey ? 'prev' : 'next' : bindings.get(e.code);
		if (!key || (key === 'fit' && !actions.map())) return;
		e.preventDefault();
		if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code) && actions.map()) {
			if (!e.repeat) {
				panning.add(e.code);
				actions.device('keys');
				actions.sound(false);
			}
			return;
		}
		if (e.repeat && !['left', 'right', 'up', 'down'].includes(key)) return;
		actions.device('keys');
		actions.sound(false);
		press(key);
	}, { signal });
	root.addEventListener('pointerdown', e => {
		actions.device(e.pointerType === 'touch' ? 'touch' : 'mouse');
		actions.sound(false);
	}, { signal });
	root.addEventListener('click', e => {
		if (e.target instanceof Element && e.target.closest('button')) actions.sound(true);
	}, { signal, capture: true });

	const buttons = ['ok', 'back', 'map', 'inspect', 'prev', 'next', 'out', 'in', 'back', 'menu', '', 'fit', 'up', 'down', 'left', 'right'];
	let held = new Set<string>();
	let repeat = 0;
	let padBlocked = false;
	let previous = performance.now();
	const poll = function (now: number) {
		const dt = Math.min(50, Math.max(0, now - previous));
		previous = now;
		if (panning.size) {
			const map = actions.map();
			if (!map) panning.clear();
			else {
				const dx = Number(panning.has('KeyA')) - Number(panning.has('KeyD'));
				const dy = Number(panning.has('KeyW')) - Number(panning.has('KeyS'));
				if (dx || dy) map.pan(dx * dt * .62, dy * dt * .62);
			}
		}
		if (padBlocked || !navigator.getGamepads || document.hidden || !document.hasFocus()) return;
		let pads: (Gamepad | null)[];
		try {
			pads = navigator.getGamepads();
		} catch {
			// An embedding host may disallow gamepad access. Keep rendering
			// and accepting the other input devices in that frame.
			padBlocked = true;
			return;
		}
		const down = new Set<string>();
		for (const pad of pads) {
			if (!pad?.connected) continue;
			buttons.forEach((key, i) => { if (key && pad.buttons[i]?.pressed) down.add(key); });
			const x = pad.axes[0] ?? 0;
			const y = pad.axes[1] ?? 0;
			if (Math.abs(x) > .55 && Math.abs(x) > Math.abs(y)) down.add(x < 0 ? 'left' : 'right');
			else if (Math.abs(y) > .55) down.add(y < 0 ? 'up' : 'down');
			const sx = pad.axes[2] ?? 0, sy = pad.axes[3] ?? 0;
			const length = Math.hypot(sx, sy);
			if (length > .25) {
				const map = actions.map();
				if (map) {
					actions.device('pad');
					const travel = dt * .7 * (Math.min(1, length) - .25) / (.75 * length);
					map.pan(-sx * travel, -sy * travel);
				} else if (Math.abs(sy) > .35) scroll(sy * dt * .6);
			}
		}
		for (const key of down) {
			const fresh = !held.has(key);
			if (!fresh && (now < repeat || !['up', 'down', 'left', 'right', 'prev', 'next'].includes(key))) continue;
			repeat = now + (fresh ? 350 : 125);
			actions.device('pad');
			actions.sound(false);
			press(key);
		}
		held = down;
	};
	return poll;
};

export const animate = function (tick: (now: number) => void): StopGame {
	let handle = 0;
	const loop = function (now: number) { tick(now); handle = requestAnimationFrame(loop); };
	handle = requestAnimationFrame(loop);
	return function () { cancelAnimationFrame(handle); };
};
