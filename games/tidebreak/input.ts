import type { Command, Move } from './fight';

type Key = Move | 'left' | 'right' | 'guard' | 'up' | 'down' | 'back' | 'ok' | 'pause';
export type Device = 'keys' | 'pad' | 'pointer';
export const controls: readonly Key[] = ['left', 'right', 'guard', 'dash', 'jab', 'heavy', 'special', 'super'];
export const padNames = ['◀', '▶', 'LT', 'A', 'X', 'Y', 'B', 'RT'];
export const keyNames = ['A', 'D', 'S', 'Space', 'J', 'K', 'L', 'I'];
export const actions = ['Left', 'Right', 'Guard', 'Dash', 'Jab', 'Heavy', 'Skill', 'Surge'];
const bindings: Record<string, Key> = {
	KeyA: 'left', KeyD: 'right', KeyS: 'guard', KeyW: 'up', Space: 'dash', KeyJ: 'jab', KeyK: 'heavy', KeyL: 'special', KeyI: 'super',
	ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Escape: 'back', Enter: 'ok', KeyP: 'pause',
};
const secondary: Record<string, Key> = {
	ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'guard', ArrowUp: 'dash', Numpad1: 'jab', Numpad2: 'heavy', Numpad3: 'special', Numpad5: 'super',
	Digit1: 'jab', Digit2: 'heavy', Digit3: 'special', Digit4: 'super',
};
const gamepad: readonly Key[] = ['dash', 'special', 'jab', 'heavy', 'guard', 'super', 'guard', 'super', 'back', 'pause', 'ok', 'ok', 'up', 'down', 'left', 'right'];

const pads = function(): Gamepad[] {
	try {
		return Array.from(navigator.getGamepads?.() ?? []).filter(function(pad): pad is Gamepad { return !!pad?.connected; });
	} catch {
		return [];
	}
};

const read = function(pad: Gamepad) {
	const held = new Set<Key>();
	gamepad.forEach(function(key, i) {
		const button = pad.buttons[i];
		if (button?.pressed || (button?.value ?? 0) > .42) held.add(key);
	});
	const x = pad.axes[0] ?? 0;
	const y = pad.axes[1] ?? 0;
	if (Math.abs(x) > .43) held.add(x > 0 ? 'right' : 'left');
	if (Math.abs(y) > .55 && Math.abs(y) > Math.abs(x)) held.add(y > 0 ? 'down' : 'up');
	return held;
};

const player = function() {
	const held = new Set<Key>();
	const taps = new Set<Key>();
	const press = function(key: Key) {
		held.add(key);
		taps.add(key);
	};
	const command = function(): Command {
		const dir = Number(held.has('right')) - Number(held.has('left'));
		const guard = held.has('guard') || taps.has('guard');
		const move = (['super', 'special', 'heavy', 'jab', 'dash'] as const).find(function(key) { return taps.has(key); });
		taps.clear();
		return move ? { dir, guard, move } : { dir, guard };
	};
	return { held, taps, press, command };
};
export type Navigation = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'pause';

export const inputs = function(signal: AbortSignal, unlock: () => void, lost: () => void) {
	const first = player();
	const second = player();
	const keys = new Set<string>();
	const pointers = new Map<number, Key>();
	const current = new Map<number, Set<Key>>();
	let primary: number | undefined;
	let partner: number | undefined;
	let device: Device = navigator.maxTouchPoints && !pads().length ? 'pointer' : 'pad';
	let repeat = 0;
	let nav: Navigation | undefined;
	let local = false;
	let playing = false;
	let refocusing = false;

	const edge = function(key: Key, p: typeof first) {
		if (key === 'pause' || key === 'back') nav = key;
		else if (playing) p.press(key);
		else if (key === 'dash' || key === 'ok') nav = 'ok';
		else if (key === 'special') nav = 'back';
		else if (key === 'guard') nav = 'down';
		else if (key === 'up' || key === 'down' || key === 'left' || key === 'right') {
			nav = key;
			repeat = performance.now() + 360;
		}
	};
	const clear = function() {
		keys.clear();
		pointers.clear();
		for (const p of [first, second]) {
			p.held.clear();
			p.taps.clear();
		}
		nav = undefined;
		repeat = 0;
	};
	const mapping = function(code: string) {
		if (playing && local && secondary[code]) return { key: secondary[code], p: second };
		return { key: bindings[code], p: first };
	};
	window.addEventListener('keydown', function(e) {
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		const { key, p } = mapping(e.code);
		if (!key) return;
		e.preventDefault();
		if (e.repeat || keys.has(e.code)) return;
		unlock();
		device = 'keys';
		keys.add(e.code);
		edge(key, p);
	}, { signal });
	window.addEventListener('keyup', function(e) { keys.delete(e.code); }, { signal });
	window.addEventListener('pointerdown', function(e) {
		unlock();
		device = 'pointer';
		if (!playing || !(e.target instanceof Element)) return;
		const name = e.target.closest('[data-key]')?.getAttribute('data-key');
		const key = controls.find(action => action === name);
		if (key) {
			e.preventDefault();
			e.target.setPointerCapture(e.pointerId);
			pointers.set(e.pointerId, key);
			edge(key, first);
		}
	}, { signal });
	window.addEventListener('pointerup', function(e) {
		pointers.delete(e.pointerId);
		unlock();
	}, { signal });
	const cancel = function(e: PointerEvent) { pointers.delete(e.pointerId); };
	window.addEventListener('pointercancel', cancel, { signal });
	window.addEventListener('lostpointercapture', cancel, { signal });
	const blur = function() {
		clear();
		refocusing = true;
	};
	window.addEventListener('blur', blur, { signal });
	document.addEventListener('visibilitychange', function() { if (document.hidden) blur(); }, { signal });
	const poll = function(now: number) {
		if (document.hidden || !document.hasFocus()) return;
		for (const p of [first, second]) p.held.clear();
		for (const key of pointers.values()) first.held.add(key);
		for (const code of keys) {
			const { p, key } = mapping(code);
			if (key) p.held.add(key);
		}
		const connected = pads();
		for (const id of current.keys()) {
			if (connected.some(function(pad) { return pad.index === id; })) continue;
			current.delete(id);
			if (primary === id || local && partner === id) lost();
			if (primary === id) primary = undefined;
			if (partner === id) partner = undefined;
		}
		for (const pad of connected) {
			const id = pad.index;
			const before = current.get(id);
			const held = read(pad);
			current.set(id, held);
			// A press in another tab must not resume a fight when focus returns.
			const fresh = refocusing ? [] : [...held].filter(function(key) { return !before?.has(key); });
			if (fresh.length) {
				unlock();
				device = 'pad';
				if ((!local && !playing) || (primary === undefined && id !== partner)) primary = id;
				else if (local && primary !== id && partner === undefined) partner = id;
			}
			const p = id === primary ? first : id === partner && local ? second : undefined;
			if (!p) continue;
			for (const key of held) p.held.add(key);
			for (const key of fresh) edge(key, p);
		}
		refocusing = false;
		if (!playing && repeat && now > repeat && !nav) {
			nav = (['up', 'down', 'left', 'right'] as const).find(function(key) { return first.held.has(key) || second.held.has(key); });
			repeat = nav ? now + 133 : 0;
		}
		const action = nav;
		nav = undefined;
		return action;
	};
	return {
		poll, first, second, clear,
		get device() { return device; },
		mode(active: boolean, vs: boolean) {
			clear();
			playing = active;
			local = vs;
			if (!vs) partner = undefined;
		},
		rumble(strength: number) {
			for (const pad of pads()) {
				if (pad.index !== primary && pad.index !== partner) continue;
				void pad.vibrationActuator?.playEffect?.('dual-rumble', {
					duration: 55 + strength * 80, weakMagnitude: .65, strongMagnitude: strength,
				}).catch(function() { /* Optional on some devices. */ });
			}
		},
	};
};
