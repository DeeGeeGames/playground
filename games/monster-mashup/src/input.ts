import { createGamepadReader } from '../../../shared/input';
import type { Action, Command, Side } from './fight';

export type Device = 'keyboard' | 'pad' | 'touch';
type Button = Action | 'guard';
type Key = Button | 'left' | 'right' | 'up' | 'down';
export type Route = 'confirm' | 'back' | 'pause' | 'up' | 'down' | 'left' | 'right';
export const mapping = [
	['jab', 'Jab', 'J', 'X', '1'],
	['hook', 'Hook', 'K', 'Y', '2'],
	['kick', 'Lift kick', 'U', 'A', '4'],
	['slam', 'Slam', 'I', 'B', '5'],
	['grab', 'Throw', 'H', 'LS', '0'],
	['guard', 'Guard', 'Shift', 'LT', '7'],
	['dash', 'Dash', 'E', 'LB', '8'],
	['flight', 'Fly', 'Space', 'RT', '9'],
	['special', 'Signature', 'L', 'RB', '3'],
	['ultimate', 'Ultimate', 'O', 'RS', '6'],
] as const;

const keyboard: Record<string, Key> = {
	KeyW: 'up', KeyA: 'left', KeyS: 'down', KeyD: 'right', ShiftLeft: 'guard', ShiftRight: 'guard',
	KeyJ: 'jab', KeyK: 'hook', KeyU: 'kick', KeyI: 'slam', KeyH: 'grab', KeyE: 'dash', Space: 'flight',
	KeyL: 'special', KeyO: 'ultimate',
};
const secondary: Record<string, Key> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
for (const [button, , , , number] of mapping) {
	secondary['Digit' + number] = button;
	secondary['Numpad' + number] = button;
}
const navigation: Record<string, Route> = {
	ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyW: 'up', KeyA: 'left',
	KeyS: 'down', KeyD: 'right', Enter: 'confirm', NumpadEnter: 'confirm', Space: 'confirm', Escape: 'back', KeyP: 'pause',
};
const padKeys: readonly (Key | undefined)[] = ['kick', 'slam', 'jab', 'hook', 'dash', 'special', 'guard', 'flight', undefined, undefined, 'grab', 'ultimate', 'up', 'down', 'left', 'right'];
const padNavigation: Record<number, Route> = { 0: 'confirm', 1: 'back', 8: 'back', 9: 'pause', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

const player = function() {
	const held = new Map<string, Key>();
	const taps = new Set<Button>();
	let stick = { x: 0, z: 0 };
	const press = function(source: string, key: Key) {
		if (!held.has(source) && key !== 'up' && key !== 'down' && key !== 'left' && key !== 'right') taps.add(key);
		held.set(source, key);
	};
	const command = function(): Command {
		const keys = new Set(held.values());
		const x = Number(keys.has('right')) - Number(keys.has('left')) + stick.x;
		const z = Number(keys.has('down')) - Number(keys.has('up')) + stick.z;
		const guard = taps.has('guard') || keys.has('guard');
		const action = (['ultimate', 'special', 'dash', 'flight', 'grab', 'slam', 'kick', 'hook', 'jab'] as const).find(key => taps.has(key));
		taps.clear();
		return action ? { x, z, guard, action } : { x, z, guard };
	};
	const clear = function() {
		stick = { x: 0, z: 0 };
		held.clear();
		taps.clear();
	};
	return { command, press, clear, release: (source: string) => held.delete(source),
		axis(x: number, z: number) { stick = { x, z }; } };
};

export const inputs = function(signal: AbortSignal, unlock: () => void, navigate: (route: Route) => void, lost: () => void) {
	const players = [player(), player()] as const;
	const pads = new Map<number, Set<number>>();
	let device: Device = matchMedia('(pointer:coarse)').matches ? 'touch' : 'keyboard';
	let playing = false;
	let local = false;
	let padPartner = false;
	let count = 0;
	let stickId: number | undefined;
	let slab: HTMLElement | undefined;
	let repeat = 0;
	let direction: Route | undefined;
	const clear = function() {
		players.forEach(p => p.clear());
		slab?.removeAttribute('style');
		slab = undefined;
		stickId = undefined;
		direction = undefined;
	};
	const mode = function(active: boolean, two: boolean, partner: boolean) {
		playing = active;
		local = two;
		padPartner = partner;
		clear();
	};
	window.addEventListener('keydown', function(e) {
		if (e.ctrlKey || e.altKey || e.metaKey) return;
		const nav = navigation[e.code];
		const key = keyboard[e.code] ?? secondary[e.code];
		if (!key && !nav) return;
		e.preventDefault();
		if (e.repeat && (!nav || playing || nav === 'confirm' || nav === 'back' || nav === 'pause')) return;
		device = 'keyboard';
		unlock();
		if (nav && (!playing || nav === 'pause' || nav === 'back')) navigate(nav);
		else if (playing && key) players[local && secondary[e.code] ? 1 : 0].press(e.code, key);
	}, { signal });
	window.addEventListener('keyup', function(e) { players.forEach(p => p.release(e.code)); }, { signal });
	window.addEventListener('contextmenu', function(e) { if (playing) e.preventDefault(); }, { signal });
	window.addEventListener('pointerdown', function(e) {
		device = e.pointerType === 'touch' ? 'touch' : 'keyboard';
		unlock();
		if (!playing || !(e.target instanceof Element)) return;
		const target = e.target.closest('button, [data-stick], canvas');
		if (!(target instanceof HTMLElement)) return;
		const source = 'p' + e.pointerId;
		if (target.hasAttribute('data-stick') && stickId === undefined) {
			stickId = e.pointerId;
			slab = target;
			setStick(e);
		} else if (target instanceof HTMLCanvasElement && e.pointerType === 'mouse') {
			players[0].press(source, e.button === 2 ? 'hook' : e.button === 1 ? 'guard' : 'jab');
		} else {
			const action = mapping.find(([key]) => key === target.dataset['attack']);
			if (!action) return;
			players[0].press(source, action[0]);
		}
		target.setPointerCapture(e.pointerId);
		e.preventDefault();
	}, { signal });
	const setStick = function(e: PointerEvent) {
		if (e.pointerId !== stickId || !slab) return;
		const box = slab.getBoundingClientRect();
		const dx = e.clientX - box.left - box.width / 2;
		const dz = e.clientY - box.top - box.height / 2;
		const distance = Math.hypot(dx, dz);
		const scale = Math.max(distance, box.width * .33);
		const x = distance > 5 ? dx / scale : 0;
		const z = distance > 5 ? dz / scale : 0;
		slab.style.setProperty('--x', x * 30 + '%');
		slab.style.setProperty('--z', z * 30 + '%');
		players[0].axis(x, z);
	};
	window.addEventListener('pointermove', setStick, { signal });
	const release = function(e: PointerEvent) {
		if (e.type === 'pointerup') unlock();
		players[0].release('p' + e.pointerId);
		if (e.pointerId !== stickId) return;
		stickId = undefined;
		slab?.removeAttribute('style');
		slab = undefined;
		players[0].axis(0, 0);
	};
	for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) window.addEventListener(name, release, { signal });
	const focusLost = function() {
		clear();
		if (playing) lost();
	};
	window.addEventListener('blur', focusLost, { signal });
	window.addEventListener('gamepaddisconnected', function(e) {
		if (pads.delete(e.gamepad.index)) focusLost();
	}, { signal });
	document.addEventListener('visibilitychange', function() { if (document.hidden) focusLost(); }, { signal });

	const readGamepads = createGamepadReader(signal);
	const poll = function(now: number) {
		const connections = readGamepads();
		count = connections.filter(pad => pad?.connected).length;
		let slot = 0;
		let repeatDirection: Route | undefined;
		for (const pad of connections) {
			if (!pad?.connected) continue;
			const previous = pads.get(pad.index) ?? new Set<number>();
			const current = new Set<number>();
			const side: Side = local && (padPartner || slot > 0) ? 1 : 0;
			slot++;
			const p = players[side];
			const x = pad.axes[0] ?? 0;
			const z = pad.axes[1] ?? 0;
			if (!playing) {
				if (Math.abs(x) > .5) current.add(x > 0 ? 15 : 14);
				else if (Math.abs(z) > .5) current.add(z > 0 ? 13 : 12);
			} else if (Math.hypot(x, z) > .2 || previous.has(16)) {
				// Reserve 16 as the virtual left-stick source.
				if (Math.hypot(x, z) > .2) {
					current.add(16);
					device = 'pad';
					p.axis(x, z);
				} else p.axis(0, 0);
			}
			pad.buttons.slice(0, 16).forEach(function(button, index) {
				if (button.pressed || button.value > .45) current.add(index);
			});
			for (const i of previous) if (!current.has(i)) p.release('pad' + pad.index + '/' + i);
			for (const i of current) {
				const nav = padNavigation[i];
				if (nav && !playing && i >= 12) repeatDirection = nav;
				if (previous.has(i)) continue;
				device = 'pad';
				unlock();
				if (nav && (!playing || i === 9 || i === 8)) navigate(nav);
				else if (playing) {
					const key = padKeys[i];
					if (key) p.press('pad' + pad.index + '/' + i, key);
				}
			}
			pads.set(pad.index, current);
			if (!local || padPartner || slot === 2) break;
		}
		if (direction !== repeatDirection) repeat = now + 375;
		else if (direction && now >= repeat) {
			navigate(direction);
			repeat = now + 145;
		}
		direction = repeatDirection;
	};
	return { mode, clear, poll, padCount: () => count, command: (side: Side) => players[side].command(), device: () => device };
};
