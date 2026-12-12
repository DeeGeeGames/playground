import { clamp } from './flight';
import type { Game } from './simulation';

export type Mode = 'mouse' | 'keyboard' | 'touch' | 'gamepad';
interface Actions {
	confirm(): void;
	pause(): void;
	retry(): void;
	mute(): void;
	fullscreen(): void;
	unlock(): void;
	select(mode: Mode): void;
}

export const element = function (id: string) {
	const node = document.getElementById(id);
	if (!node) throw new Error(`Missing #${id}`);
	return node;
};

export const bindInput = function (game: Game, actions: Actions, signal: AbortSignal) {
	const { battle, world } = game;
	const canvas = element('view');
	const stick = element('stick');
	const thumb = element('thumb');
	const keys = new Set<string>();
	const active = function () { return world.getCurrentScreen() === 'playing'; };
	let mode: Mode = navigator.maxTouchPoints ? 'touch' : 'mouse';
	actions.select(mode);
	const select = function (next: Mode) {
		if (next === mode) return;
		mode = next;
		actions.select(mode);
	};
	let drive: number | undefined;
	let aim: number | undefined;
	let hold: number | undefined;
	let x = 0;
	let y = 0;
	const center = function () {
		drive = undefined;
		x = y = 0;
		thumb.style.transform = '';
	};
	const clear = function () {
		center();
		aim = hold = undefined;
		keys.clear();
		battle.move.set(0, 0);
		battle.nudge.set(0, 0);
		game.endTrace();
		battle.boost = battle.missile = battle.bomb = false;
	};
	const point = function (event: PointerEvent) {
		const rect = canvas.getBoundingClientRect();
		battle.aim.set(clamp((event.clientX - rect.left) / rect.width * 2 - 1, -1, 1),
			clamp(1 - (event.clientY - rect.top) / rect.height * 2, -1, 1));
	};
	const steer = function (event: PointerEvent) {
		const rect = stick.getBoundingClientRect();
		const radius = rect.width * 0.4;
		x = (event.clientX - rect.left - rect.width / 2) / radius;
		y = (event.clientY - rect.top - rect.height / 2) / radius;
		const length = Math.max(1, Math.hypot(x, y));
		x /= length;
		y /= length;
		thumb.style.transform = `translate(${x * radius}px,${y * radius}px)`;
	};
	window.addEventListener('pointerdown', function (event) {
		actions.unlock();
		select(event.pointerType === 'touch' ? 'touch' : 'mouse');
	}, { signal, capture: true });
	stick.addEventListener('pointerdown', function (event) {
		if (drive !== undefined) return;
		drive = event.pointerId;
		stick.setPointerCapture(drive);
		steer(event);
	}, { signal });
	canvas.addEventListener('contextmenu', event => event.preventDefault(), { signal });
	canvas.addEventListener('pointerdown', function (event) {
		if (!active()) return;
		aim = event.pointerId;
		canvas.setPointerCapture(aim);
		point(event);
		if (event.pointerType === 'touch') return;
		if (event.button === 0) {
			hold = aim;
			game.beginTrace();
		}
		if (event.button === 2) battle.missile = true;
	}, { signal });
	window.addEventListener('pointermove', function (event) {
		if (event.pointerType === 'mouse' && (event.movementX || event.movementY)) select('mouse');
		if (!active()) return;
		if (event.pointerId === drive) steer(event);
		else if (event.pointerId === aim || (event.pointerType === 'mouse' && event.target === canvas)) point(event);
	}, { signal });
	const release = function (event: PointerEvent) {
		if (event.pointerId === drive) center();
		if (event.pointerId === aim) aim = undefined;
		if (event.pointerId === hold) {
			game.endTrace();
			hold = undefined;
		}
	};
	for (const key of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) window.addEventListener(key, release, { signal });
	for (const ability of ['missile', 'bomb', 'barrage'] as const) {
		element(ability).addEventListener('click', function () {
			if (!active()) return;
			if (ability !== 'barrage') battle[ability] = true;
			else if (battle.sweep?.armed === Infinity) game.endTrace();
			else game.beginTrace();
		}, { signal });
	}

	window.addEventListener('keydown', function (event) {
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		const key = event.code;
		if (!['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
			'ShiftLeft', 'ShiftRight', 'KeyQ', 'KeyE', 'Space', 'Enter', 'KeyR', 'Escape', 'KeyP', 'KeyF', 'KeyM'].includes(key)) return;
		event.preventDefault();
		if (event.repeat) return;
		if (mode !== 'mouse' || key.startsWith('Arrow') || key === 'Space') select('keyboard');
		actions.unlock();
		keys.add(key);
		switch (key) {
			case 'KeyP': case 'Escape': actions.pause(); break;
			case 'Enter': actions.confirm(); break;
			case 'KeyM': actions.mute(); break;
			case 'KeyF': actions.fullscreen(); break;
			case 'KeyR': actions.retry(); break;
			case 'KeyQ': if (active()) battle.missile = true; break;
			case 'KeyE': if (active()) battle.bomb = true; break;
			case 'Space': if (active()) game.beginTrace(); break;
		}
	}, { signal });
	window.addEventListener('keyup', function (event) {
		keys.delete(event.code);
		if (event.code === 'Space') game.endTrace();
	}, { signal });

	const axis = function (value = 0) {
		return Math.sign(value) * Math.max(0, (Math.abs(value) - 0.17) / 0.83);
	};
	let controller: number | undefined;
	let prior: boolean[] = [];
	const read = function () {
		try {
			const pads = navigator.getGamepads?.() ?? [];
			return pads.find(pad => pad?.connected && (pad.buttons.some(b => b.pressed) || pad.axes.some(v => axis(v))))
				?? pads.find(pad => pad?.connected && pad.index === controller);
		} catch { return undefined; }
	};
	const sample = function () {
		const pad = read();
		if (controller !== pad?.index) {
			if (!pad && mode === 'gamepad' && active()) actions.pause();
			prior = [];
			controller = pad?.index;
		}
		const pressed = pad?.buttons.map(b => b.pressed) ?? [];
		const edge = function (index: number) { return pressed[index] && !prior[index]; };
		const axisAt = function (i: number) { return axis(pad?.axes[i]); };
		if (pressed.some(Boolean) || pad?.axes.some(v => axis(v))) select('gamepad');
		if (edge(9) || (edge(0) && !active())) {
			actions.unlock();
			if (active()) actions.pause();
			else actions.confirm();
		} else if (edge(3)) actions.retry();
		if (edge(2)) actions.mute();
		if (active()) {
			if (edge(7)) game.beginTrace();
			if (prior[7] && !pressed[7]) game.endTrace();
			if (edge(5)) battle.missile = true;
			if (edge(4)) battle.bomb = true;
			const key = function (code: string) { return Number(keys.has(code)); };
			const dpad = function (i: number) { return pressed[i] ? 1 : 0; };
			battle.move.set(x + axisAt(0) + key('KeyD') - key('KeyA') + dpad(15) - dpad(14),
				y + axisAt(1) + key('KeyS') - key('KeyW') + dpad(13) - dpad(12));
			battle.boost = keys.has('ShiftLeft') || keys.has('ShiftRight') || Boolean(pressed[6]) || Math.hypot(x, y) > 0.95;
			battle.nudge.set(axisAt(2) + key('ArrowRight') - key('ArrowLeft'),
				-axisAt(3) + key('ArrowUp') - key('ArrowDown'));
		}
		prior = pressed;
	};
	return { clear, sample };
};
