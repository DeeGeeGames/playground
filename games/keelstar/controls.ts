import { hitPlanet, pan, plotting, zoom, type Point } from './chart';
import { cells } from './combat';
import { grid } from './field';
import type { Game } from './game';
import { hud } from './hud';
import type { Mode } from './state';

const keys: Record<string, number> = {
	Enter: 0,
	Space: 0,
	Escape: 1,
	Backspace: 1,
	Tab: 2,
	KeyE: 3,
	KeyQ: 4,
	KeyR: 5,
	Minus: 6,
	Equal: 7,
	KeyL: 8,
	KeyP: 9,
	Home: 10,
	ArrowUp: 12,
	ArrowDown: 13,
	ArrowLeft: 14,
	ArrowRight: 15,
	KeyW: 12,
	KeyS: 13,
	KeyA: 14,
	KeyD: 15,
};
const gap = function (a: Point, b: Point) {
	return Math.hypot(a.x - b.x, a.y - b.y);
};

export const bind = function (game: Game, canvas: HTMLCanvasElement, root: HTMLElement) {
	const { s, sound } = game;
	const buttons = function () {
		const selector = s.modal ? 'section button' : 'aside button, header button, nav button';
		return Array.from(root.querySelectorAll<HTMLButtonElement>(selector)).filter(b => !b.disabled && b.offsetWidth);
	};
	const mode = function (next: Mode) {
		if (s.mode === next) return;
		s.mode = next;
		if (!s.usingPad) s.focus = '';
		s.dirty = true;
	};
	const redraw = function () {
		if (!s.dirty) return;
		hud(root, s);
		controls.layoutChanged = true;
		if (s.usingPad && (s.modal || s.focus)) {
			const options = buttons();
			const button =
				options.find(b => b.dataset['id'] === s.focus) ??
				options.find(b => b.dataset['id'] !== 'close' && s.modal === 'build') ??
				options[0];
			if (!button) return;
			if (button.dataset['id'] !== s.focus) {
				s.focus = button.dataset['id'] ?? '';
				hud(root, s);
			}
			button.scrollIntoView({ block: 'nearest' });
		}
	};
	const choose = function (id: string) {
		if (buttons().some(el => el.dataset['id'] === id)) game.command(id);
	};
	const actions = function () {
		const options = buttons();
		const ids = s.battle
			? [s.plan ? 'apply' : 'guard', 'auto', 'end']
			: ['deploy', 'route', 'attack', 'build', 'home', 'log'];
		s.focus = ids.find(id => options.some(el => el.dataset['id'] === id)) ?? 'menu';
		s.dirty = true;
	};
	const direction = function (dx: number, dy: number) {
		s.dirty = true;
		const step = dx + dy;
		if (s.modal || s.focus) {
			const section = root.querySelector('section');
			if (section && (s.modal === 'help' || s.modal === 'log') && dy) {
				section.scrollTop += step * section.clientHeight * 0.65;
				s.dirty = false;
				return;
			}
			const options = buttons();
			const i = options.findIndex(item => item.dataset['id'] === s.focus);
			s.focus = options[(i + options.length + step) % options.length]?.dataset['id'] ?? '';
			return;
		}
		if (s.battle) {
			const { q, r } = s.cursor;
			const desired = q + r * 0.5 + dx;
			const row = cells.filter(h => h.r === r + dy);
			const col = (q: number, r: number) => Math.abs(q + r * 0.5 - desired);
			row.sort((a, b) => col(a.q, a.r) - col(b.q, b.r) || Math.abs(a.q) - Math.abs(b.q));
			s.cursor = row[0] ?? s.cursor;
			return;
		}
		if (s.origin) return game.cycle(step);
		const pts = plotting(s, game.box);
		const start = pts[s.id];
		if (!start) return;
		let best = Infinity;
		for (const pt of pts) {
			const x = pt.x - start.x,
				y = pt.y - start.y;
			const forward = x * dx + y * dy;
			if (forward <= 0) continue;
			const score = (x * x + y * y) / forward;
			if (score < best) {
				best = score;
				s.id = pt.p.id;
			}
		}
		game.showSelected();
	};
	const input = function (key: number) {
		redraw();
		if (key === 9) {
			if (s.modal === 'menu') game.back();
			else if (!s.modal) game.open('menu');
			return;
		}
		if (key === 1) {
			if (!s.modal && s.focus && !s.plan) {
				s.focus = '';
				s.dirty = true;
			} else game.back();
			return;
		}
		if (key >= 12 && key <= 15) {
			direction(key === 14 ? -1 : key === 15 ? 1 : 0, key === 12 ? -1 : key === 13 ? 1 : 0);
			return;
		}
		if (key === 0) {
			if (s.focus) choose(s.focus);
			else if (s.battle) game.cell(s.cursor);
			else if (s.origin) choose('deploy');
			else actions();
			return;
		}
		if (s.modal) return;
		if (key === 2) {
			if (s.focus) {
				s.focus = '';
				s.dirty = true;
			} else actions();
		}
		if (key === 3) choose('end');
		if (key === 4 || key === 5) game.cycle(key === 4 ? -1 : 1);
		if (key === 6 || key === 7) choose(key === 6 ? 'minus' : 'plus');
		if (key === 8) choose(s.battle ? 'auto' : 'log');
		if (key === 10) choose('center');
	};
	const contacts = new Map<number, Point>();
	let down: Point | null = null;
	const point = function (e: MouseEvent) {
		const rect = canvas.getBoundingClientRect();
		return { x: e.clientX - rect.left, y: e.clientY - rect.top };
	};
	document.addEventListener('pointerdown', e => {
		sound.unlock(s);
		mode(e.pointerType === 'touch' ? 'touch' : 'pointer');
	});
	root.addEventListener('click', e => {
		const button = e.target instanceof Element ? e.target.closest('button') : null;
		const id = button?.dataset['id'];
		if (id) choose(id);
	});
	canvas.addEventListener('pointerdown', e => {
		if (s.modal || e.button !== 0) return;
		canvas.setPointerCapture(e.pointerId);
		contacts.set(e.pointerId, point(e));
		down = contacts.size === 1 ? point(e) : null;
	});
	canvas.addEventListener('pointermove', e => {
		const old = contacts.get(e.pointerId);
		if (!old || s.modal) return;
		const pt = point(e);
		const other = Array.from(contacts.values()).find(v => v !== old);
		contacts.set(e.pointerId, pt);
		if (down && gap(pt, down) < 6) return;
		down = null;
		if (s.battle) return;
		if (other) {
			zoom(s, game.box, gap(pt, other) / Math.max(1, gap(old, other)), other);
		} else pan(s, game.box, pt.x - old.x, pt.y - old.y);
	});
	canvas.addEventListener('pointerup', e => {
		const pt = point(e);
		if (!contacts.delete(e.pointerId) || s.modal || !down || gap(pt, down) > 8) return;
		down = null;
		if (s.battle) {
			const { at, step } = grid(game.box);
			const h = cells.filter(h => gap(at(h), pt) <= step * 0.58).sort((a, b) => gap(at(a), pt) - gap(at(b), pt))[0];
			if (h) game.cell(h);
			return;
		}
		const world = hitPlanet(s, game.box, pt);
		if (!world) return;
		if (s.origin && !s.origin.links.includes(world.id)) {
			if (s.origin === world) game.back();
			else game.reject('Select a world on a highlighted lane');
			return;
		}
		if (s.origin && s.planet === world) choose('deploy');
		else {
			s.id = world.id;
			s.dirty = true;
			sound.play('tap');
			game.showSelected();
		}
	});
	const clear = function () {
		contacts.clear();
		down = null;
	};
	canvas.addEventListener('pointercancel', clear);
	canvas.addEventListener('lostpointercapture', e => {
		if (contacts.has(e.pointerId)) clear();
	});
	canvas.addEventListener(
		'wheel',
		e => {
			e.preventDefault();
			if (s.modal || s.battle) return;
			mode('pointer');
			zoom(s, game.box, Math.exp(-e.deltaY * (e.deltaMode ? 0.04 : 0.0016)), point(e));
		},
		{ passive: false },
	);
	window.addEventListener('keydown', e => {
		const key = keys[e.code];
		if (key === undefined || e.ctrlKey || e.metaKey || e.altKey) return;
		e.preventDefault();
		if (e.repeat && key < 12) return;
		sound.unlock(s);
		mode('keys');
		input(key);
	});
	const gamepads = function () {
		try {
			return navigator.getGamepads?.() ?? [];
		} catch {
			// An embedding page can block access through Permissions Policy.
			return [];
		}
	};
	let held = gamepads().some(p => p?.connected) ? -2 : -1,
		repeat = 0,
		suspended = !document.hasFocus();
	let device: number | undefined;
	window.addEventListener('blur', () => {
		clear();
		suspended = true;
		if (!s.modal) game.open('menu');
	});
	window.addEventListener('focus', () => {
		suspended = false;
		held = -2;
	});
	document.addEventListener('fullscreenchange', () => {
		s.dirty = true;
	});
	const poll = function (dt: number) {
		if (suspended) return;
		const pads = gamepads();
		const pad = device === undefined ? pads.find(p => p?.connected) : pads[device];
		if (!pad) {
			if (device !== undefined && s.mode === 'pad') {
				if (!s.modal) game.open('menu');
				s.notice('Controller disconnected');
				held = -2;
			}
			device = undefined;
			return;
		}
		const axis = (i: number) => pad.axes[i] ?? 0;
		const x = axis(0),
			y = axis(1);
		let key = pad.buttons.findIndex((b, i) => i < 16 && b.pressed);
		if (key === -1 && Math.max(Math.abs(x), Math.abs(y)) > 0.55) {
			key = Math.abs(x) > Math.abs(y) ? (x < 0 ? 14 : 15) : y < 0 ? 12 : 13;
		}
		if (held === -2 && key !== -1) return;
		device = pad.index;
		if (key !== -1 && (key !== held || ((key >= 12 || key === 6 || key === 7) && (repeat -= dt) <= 0))) {
			sound.unlock(s);
			mode('pad');
			input(key);
			repeat = key !== held ? 0.32 : 0.145;
		}
		held = key;
		if (!s.modal && !s.battle && Math.hypot(axis(2), axis(3)) > 0.24) {
			mode('pad');
			pan(s, game.box, -axis(2) * dt * 520, -axis(3) * dt * 520);
		}
	};
	const controls = { poll, redraw, clear, layoutChanged: true };
	return controls;
};
