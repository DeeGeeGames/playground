import { readGamepads } from '../../shared/input';
import { rooms, type Game } from './game';
import { clamp } from './ink';
import { keys, paintMenu, toggle } from './menu';

const center = function(button: Element) {
	const b = button.getBoundingClientRect();
	return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const moveFocus = function(root: HTMLElement, x: number, y: number) {
	const scope = root.querySelector('.options') ?? root;
	const buttons = scope.querySelectorAll<HTMLButtonElement>('button:enabled');
	const current = document.activeElement;
	if (!current || !scope.contains(current)) return buttons[0]?.focus();
	const a = center(current);
	let best: HTMLButtonElement | undefined;
	let score = Infinity;
	for (const button of buttons) {
		const b = center(button);
		const along = (b.x - a.x) * x + (b.y - a.y) * y;
		if (along < 4) continue;
		const across = Math.abs((b.x - a.x) * y - (b.y - a.y) * x);
		const cost = along + across * 2.8;
		if (cost >= score) continue;
		best = button;
		score = cost;
	}
	best?.focus();
};

export const bind = function(canvas: HTMLCanvasElement, root: HTMLElement, g: Game, signal: AbortSignal) {
	let capture: number | null = null;
	const down = new Set<string>();
	const redraw = function() { paintMenu(root, g); };
	document.addEventListener('fullscreenchange', function() {
		g.fullscreenFailed = false;
		g.change = true;
	}, { signal });
	const mode = function(input: Game['mode']) {
		if (g.mode === input) return;
		g.end();
		g.mode = input;
		if (input === 'pointer') g.guided = false;
		redraw();
	};
	const stop = function() {
		g.end();
		down.clear();
		capture = null;
		g.pointer = { x: -1, y: -1 };
		if (g.guided) g.guided = false;
		g.change = true;
	};
	window.addEventListener('blur', stop, { signal });
	window.addEventListener('resize', stop, { signal });
	window.addEventListener('pointerdown', function(e) {
		if (!e.isPrimary) return;
		g.touchInput = e.pointerType === 'touch';
		g.sound.enable();
		mode('pointer');
	}, { signal, capture: true });
	window.addEventListener('pointermove', function(e) {
		if (!e.isPrimary || (e.pointerType === 'touch' && !g.drag)) return;
		mode('pointer');
		if (e.target === canvas) g.touch({ x: e.clientX, y: e.clientY }, false);
		else g.pointer.x = -1;
	}, { signal });
	canvas.addEventListener('pointerdown', function(e) {
		if (e.button || !e.isPrimary) return;
		canvas.setPointerCapture(e.pointerId);
		capture = e.pointerId;
		g.touch({ x: e.clientX, y: e.clientY }, true);
	}, { signal });
	canvas.addEventListener('lostpointercapture', function(e) {
		if (capture !== e.pointerId) return;
		g.end();
		capture = null;
		if (e.pointerType === 'touch') g.pointer.x = -1;
	}, { signal });
	root.addEventListener('click', function(e) {
		if (!(e.target instanceof Element) || !e.target.closest('button')) return;
		g.sound.enable();
		g.play('pick');
		g.change = true;
	}, { signal });
	const turn = function(delta: number) {
		if (!g.active) return;
		const choices = keys(rooms);
		const i = choices.findIndex(function(r) { return r === g.scene; });
		const room = choices[(i + choices.length + delta) % choices.length];
		if (room) g.enter(room);
	};
	const action = function(key: string) {
		if (g.betweenMoves && key !== 'Escape') return;
		g.sound.enable();
		if (key === 'Escape' || key === 'KeyS' && g.guided) {
			if (!g.guided) toggle(g);
			else {
				g.end();
				g.guided = false;
				g.change = true;
			}
		} else if (key === 'KeyS' && g.active && g.scene === 'salon') {
			g.guided = true;
			g.pointer = g.at(-156, -80);
			g.change = true;
		} else if (key === 'KeyQ' || key === 'KeyE') turn(key === 'KeyQ' ? -1 : 1);
		else if (key === 'Enter' || key === 'Space') {
			if (g.guided) g.touch(g.pointer, true);
			else if (document.activeElement instanceof HTMLButtonElement) document.activeElement.click();
		} else if (!g.guided) {
			moveFocus(root, Number(key === 'ArrowRight') - Number(key === 'ArrowLeft'), Number(key === 'ArrowDown') - Number(key === 'ArrowUp'));
		}
		if (g.change) redraw();
	};
	window.addEventListener('keydown', function(e) {
		if (e.code === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
			e.preventDefault();
			mode('keys');
			if (g.guided || g.betweenMoves) return;
			const scope = root.querySelector('.options') ?? root;
			const buttons = Array.from(scope.querySelectorAll<HTMLButtonElement>('button:enabled'));
			const current = buttons.findIndex(function(b) { return b === document.activeElement; });
			buttons[(current + buttons.length + (e.shiftKey ? -1 : 1)) % buttons.length]?.focus();
			return;
		}
		if (e.ctrlKey || e.altKey || e.metaKey || !(e.code.startsWith('Arrow') || ['Space', 'Enter', 'KeyS', 'KeyQ', 'KeyE', 'Escape'].includes(e.code))) return;
		e.preventDefault();
		mode('keys');
		down.add(e.code);
		if (!e.repeat || e.code.startsWith('Arrow')) action(e.code);
	}, { signal });
	window.addEventListener('keyup', function(e) {
		down.delete(e.code);
		if (g.guided && (e.code === 'Space' || e.code === 'Enter')) g.end();
	}, { signal });
	let last = new Set<number>();
	let repeat = 0;
	let axis = '';
	const poll = function(dt: number) {
		const pad = readGamepads().find(function(p) { return p?.connected; });
		const held = new Set<number>();
		pad?.buttons.forEach(function(b, i) { if (b.pressed) held.add(i); });
		const x = (pad?.axes[0] ?? 0) + Number(held.has(15)) - Number(held.has(14));
		const y = (pad?.axes[1] ?? 0) + Number(held.has(13)) - Number(held.has(12));
		if (Math.abs(x) > .4 || Math.abs(y) > .4 || held.size) mode('pad');
		if (last.has(0) && !held.has(0) && g.guided) g.end();
		for (const [i, command] of ['Enter', 'Escape', 'KeyS', '', 'KeyQ', 'KeyE'].entries()) {
			if (command && held.has(i) && !last.has(i)) action(command);
		}
		last = held;
		if (g.guided) {
			const vx = (Math.abs(x) > .2 ? x : 0) + Number(down.has('ArrowRight')) - Number(down.has('ArrowLeft'));
			const vy = (Math.abs(y) > .2 ? y : 0) + Number(down.has('ArrowDown')) - Number(down.has('ArrowUp'));
			const speed = dt * 365 * g.layout.s;
			const a = g.at(-270, -267);
			const b = g.at(270, 246);
			g.touch({ x: clamp(g.pointer.x + vx * speed, a.x, b.x), y: clamp(g.pointer.y + vy * speed, a.y, b.y) }, false);
		} else {
			const next = Math.abs(x) > Math.abs(y) ? x > .4 ? 'ArrowRight' : x < -.4 ? 'ArrowLeft' : ''
				: y > .4 ? 'ArrowDown' : y < -.4 ? 'ArrowUp' : '';
			repeat -= dt;
			if (next && (next !== axis || repeat <= 0)) {
				action(next);
				repeat = next === axis ? .14 : .35;
			}
			axis = next;
		}
	};
	return poll;
};
