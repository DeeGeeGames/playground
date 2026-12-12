import { MathUtils } from 'three';
import type { Game } from './simulation';

export type Input = 'mouse' | 'keyboard' | 'touch' | 'gamepad';

interface Controls {
	confirm(): void;
	pause(): void;
	retry(): void;
	mute(): void;
	fullscreen(): void;
	unlock(): void;
	showInput(input: Input): void;
}

export const bindInput = function (canvas: HTMLCanvasElement, game: Game, controls: Controls, signal: AbortSignal) {
	const { world, battle } = game;
	const keys = new Set<string>();
	const directions = new Map<number, number>();
	const held = new Set<number>();
	let toggled = false;
	let aiming: number | undefined;
	let input: Input = navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
	controls.showInput(input);
	const select = function (mode: Input) {
		if (mode === input) return;
		input = mode;
		controls.showInput(mode);
	};
	const clear = function () {
		directions.clear();
		held.clear();
		keys.clear();
		aiming = undefined;
		toggled = false;
		battle.move = 0;
		battle.spread = false;
	};

	const point = function (event: PointerEvent) {
		if (world.getCurrentScreen() !== 'playing') return;
		const rect = canvas.getBoundingClientRect();
		battle.aim.set(
			MathUtils.clamp((event.clientX - rect.left) * 2 / rect.width - 1, -1, 1),
			MathUtils.clamp(1 - (event.clientY - rect.top) * 2 / rect.height, -1, 1),
		);
	};
	window.addEventListener('pointerdown', function (event) {
		select(event.pointerType === 'touch' ? 'touch' : 'mouse');
		controls.unlock();
	}, { signal, capture: true });
	canvas.addEventListener('pointerdown', function (event) {
		if (world.getCurrentScreen() !== 'playing') return;
		canvas.setPointerCapture(event.pointerId);
		aiming = event.pointerId;
		if (event.pointerType === 'mouse') held.add(event.pointerId);
		point(event);
	}, { signal });
	canvas.addEventListener('pointermove', function (event) {
		if (event.pointerType === 'mouse' && (event.movementX || event.movementY)) select('mouse');
		if (event.pointerType === 'mouse' || aiming === event.pointerId) point(event);
	}, { signal });
	canvas.addEventListener('contextmenu', event => event.preventDefault(), { signal });
	for (const direction of [-1, 1]) {
		const button = document.getElementById(direction < 0 ? 'left' : 'right');
		button?.addEventListener('pointerdown', function (event) {
			button.setPointerCapture(event.pointerId);
			directions.set(event.pointerId, direction);
		}, { signal });
	}
	document.getElementById('mode')?.addEventListener('click', function () { toggled = !toggled; }, { signal });
	const release = function (event: PointerEvent) {
		if (aiming === event.pointerId) aiming = undefined;
		held.delete(event.pointerId);
		directions.delete(event.pointerId);
	};
	window.addEventListener('pointerup', release, { signal });
	window.addEventListener('pointercancel', release, { signal });
	window.addEventListener('lostpointercapture', release, { signal });

	window.addEventListener('keydown', function (event) {
		if (event.metaKey || event.altKey || event.ctrlKey) return;
		const key = event.code;
		if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyA', 'KeyD',
			'Enter', 'Escape', 'KeyP', 'KeyR', 'KeyF', 'KeyM'].includes(key)) return;
		event.preventDefault();
		if (event.repeat) return;
		select('keyboard');
		controls.unlock();
		keys.add(key);
		switch (key) {
			case 'Escape': case 'KeyP': controls.pause(); break;
			case 'KeyR': controls.retry(); break;
			case 'Enter': controls.confirm(); break;
			case 'KeyM': controls.mute(); break;
			case 'KeyF': controls.fullscreen(); break;
		}
	}, { signal });
	window.addEventListener('keyup', event => keys.delete(event.code), { signal });

	const deadZone = function (axis = 0) {
		return Math.sign(axis) * Math.max(0, (Math.abs(axis) - 0.16) / 0.84);
	};
	let currentPad: number | undefined;
	const readPad = function () {
		try {
			const pads = navigator.getGamepads?.() ?? [];
			return pads.find(pad => pad?.connected && (pad.buttons.some(b => b.pressed)
				|| [0, 2, 3].some(i => deadZone(pad.axes[i]) !== 0)))
				?? pads.find(pad => pad?.connected && pad.index === currentPad);
		} catch {
			// Some iframe policies deny gamepad access.
			return undefined;
		}
	};
	const buttons = new Set<number>();
	const sample = function (dt: number) {
		const pad = readPad();
		if (currentPad !== pad?.index) {
			if (!pad && input === 'gamepad' && world.getCurrentScreen() === 'playing') controls.pause();
			buttons.clear();
			currentPad = pad?.index;
		}
		const pressed = function (i: number) { return pad?.buttons[i]?.pressed === true; };
		const edge = function (i: number) {
			const previous = buttons.has(i);
			if (pressed(i)) buttons.add(i);
			else buttons.delete(i);
			return buttons.has(i) && !previous;
		};
		const stickX = deadZone(pad?.axes[2]);
		const stickY = deadZone(pad?.axes[3]);
		const drive = deadZone(pad?.axes[0]) + Number(pressed(15)) - Number(pressed(14));
		if (pad && (drive || stickX || stickY || pad.buttons.some(b => b.pressed))) select('gamepad');
		const start = edge(9);
		const accept = edge(0);
		if (start || accept) {
			controls.unlock();
			if (world.getCurrentScreen() === 'playing') controls.pause();
			else controls.confirm();
		}
		if (edge(3)) controls.retry();
		if (edge(2)) controls.mute();
		if (world.getCurrentScreen() !== 'playing') return;
		const x = stickX + Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
		const y = -stickY + Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'));
		const camera = game.sight.camera;
		const distance = dt * 1.4 / Math.tan(MathUtils.degToRad(camera.fov / 2));
		battle.aim.x = MathUtils.clamp(battle.aim.x + x * distance / camera.aspect, -1, 1);
		battle.aim.y = MathUtils.clamp(battle.aim.y + y * distance, -1, 1);
		let move = drive + Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
		for (const value of directions.values()) move += value;
		battle.move = MathUtils.clamp(move, -1, 1);
		battle.spread = toggled || held.size > 0 || keys.has('Space') || pressed(7);
	};
	return { sample, clear };
};
