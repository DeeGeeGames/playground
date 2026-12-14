export const element = function (id: string) {
	const el = document.getElementById(id);
	if (!el) throw new Error(`Missing #${id}`);
	return el;
};

type Move = 'charge' | 'push' | 'burn';
interface Commands {
	fighting(): boolean;
	confirm(): void;
	back(): void;
	restart(): void;
	guide(): void;
	sound(): void;
	fullscreen(): void;
	unlock(): void;
}

const moves: readonly Move[] = ['charge', 'push', 'burn'];
const keyboard = new Map<string, Move>([['KeyA', 'charge'], ['KeyS', 'push'], ['KeyD', 'burn']]);

export const bindInput = function (app: HTMLElement, actions: Commands, signal: AbortSignal) {
	const down = new Set<Move>();
	const pointers = new Map<number, Move>();
	const focused = new Map<string, Move>();
	let burn = false;
	let pad = new Set<number>();
	const suppressed = new Set<number>();

	const device = function (mode: 'touch' | 'pad' | 'keys') {
		if (app.dataset['input'] === mode) return;
		app.dataset['input'] = mode;
		const controller = mode === 'pad';
		element('confirm-key').textContent = controller ? 'A' : 'Enter';
		element('guide-key').textContent = controller ? 'Y' : 'H';
		element('restart-key').textContent = controller ? 'X' : 'R';
		const labels = controller ? ['X', 'A', 'B'] : ['A', 'S', 'D'];
		moves.forEach(function (move, i) {
			const hint = element(move).querySelector('kbd');
			if (hint) hint.textContent = labels[i] ?? '';
		});
	};
	if (matchMedia('(pointer: coarse)').matches) device('touch');
	window.addEventListener('pointerdown', function (event) {
		device(event.pointerType === 'touch' ? 'touch' : 'keys');
		actions.unlock();
	}, { signal, capture: true });

	for (const move of moves) {
		const button = element(move);
		button.addEventListener('pointerdown', function (event) {
			if (event.button !== 0 || !actions.fighting()) return;
			event.preventDefault();
			button.setPointerCapture(event.pointerId);
			pointers.set(event.pointerId, move);
			if (move === 'burn') burn = true;
		}, { signal });
		const release = function (event: PointerEvent) { pointers.delete(event.pointerId); };
		button.addEventListener('lostpointercapture', release, { signal });
		button.addEventListener('pointerup', release, { signal });
		button.addEventListener('pointercancel', release, { signal });
		button.addEventListener('contextmenu', event => event.preventDefault(), { signal });
	}

	const shortcuts = new Map<string, () => void>([
		['Escape', actions.back], ['KeyP', actions.back], ['KeyH', actions.guide],
		['KeyF', actions.fullscreen], ['KeyM', actions.sound], ['KeyR', actions.restart],
		['Enter', actions.confirm], ['Space', actions.confirm],
	]);
	window.addEventListener('keydown', function (event) {
		if (event.metaKey || event.altKey || event.ctrlKey) return;
		const move = keyboard.get(event.code);
		const command = shortcuts.get(event.code);
		if (!move && !command) return;
		if ((event.code === 'Enter' || event.code === 'Space') &&
			(event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement)) {
			const action = moves.find(move => element(move) === event.target);
			if (!action || !actions.fighting()) return;
			event.preventDefault();
			if (event.repeat) return;
			device('keys');
			actions.unlock();
			focused.set(event.code, action);
			if (action === 'burn') burn = true;
			return;
		}
		event.preventDefault();
		if (event.repeat) return;
		device('keys');
		actions.unlock();
		if (move && actions.fighting()) {
			down.add(move);
			if (move === 'burn') burn = true;
		}
		command?.();
	}, { signal });
	window.addEventListener('keyup', function (event) {
		focused.delete(event.code);
		const move = keyboard.get(event.code);
		if (move) down.delete(move);
	}, { signal });

	let padAllowed = true;
	const controller = function () {
		if (!padAllowed) return;
		try {
			return navigator.getGamepads?.().find(p => p?.connected && p.mapping === 'standard');
		} catch {
			// Embedding sites can deny gamepad access via Permissions Policy.
			padAllowed = false;
			return;
		}
	};
	const samplePad = function () {
		const player = controller();
		const previous = pad;
		pad = new Set<number>();
		if (!player && app.dataset['input'] === 'pad') {
			device('keys');
			if (actions.fighting()) actions.back();
		}
		player?.buttons.forEach(function (button, i) {
			if (button.pressed) pad.add(i);
		});
		for (const i of suppressed) if (!pad.has(i)) suppressed.delete(i);
		const pressed = function (i: number) { return pad.has(i) && !previous.has(i); };
		if (![0, 1, 2, 3, 9].some(pressed)) return;
		device('pad');
		actions.unlock();
		if (actions.fighting()) {
			if (pressed(9)) actions.back();
			else if (pressed(1)) burn = true;
		} else if (pressed(0) || pressed(9)) actions.confirm();
		else if (pressed(1)) actions.back();
		else if (pressed(2)) actions.restart();
		else if (pressed(3)) actions.guide();
	};

	return {
		samplePad,
		clear() {
			down.clear();
			pointers.clear();
			focused.clear();
			burn = false;
			for (const i of pad) suppressed.add(i);
		},
		read() {
			const held = function (move: Move, index: number) {
				return down.has(move) || (!suppressed.has(index) && pad.has(index)) ||
					Array.from(pointers.values()).includes(move) || Array.from(focused.values()).includes(move);
			};
			const intent = { charge: held('charge', 2), push: held('push', 0), burn };
			burn = false;
			return intent;
		},
	};
};
