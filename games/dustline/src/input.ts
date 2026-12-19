export type Device = 'pad' | 'keys' | 'touch';
export type Command = 'up' | 'down' | 'left' | 'right' | 'next' | 'prev' | 'ok' | 'back' | 'pause' | 'fire' | 'brace' | 'board' | 'guard' | 'balance';
const keys = new Map<string, Command>([
	['KeyW','up'], ['ArrowUp','up'], ['KeyS','down'], ['ArrowDown','down'], ['KeyA','left'], ['ArrowLeft','left'],
	['KeyD','right'], ['ArrowRight','right'], ['KeyQ','prev'], ['KeyE','next'], ['Enter','ok'], ['Escape','back'],
	['Space','pause'], ['KeyF','fire'], ['KeyB','board'], ['KeyR','brace'], ['KeyG','guard'],
	['Digit1','left'], ['Digit2','up'], ['Digit3','right'], ['Digit4','balance'],
]);
const buttons = new Map<number, Command>([
	[0,'ok'], [1,'back'], [2,'guard'], [3,'board'], [4,'prev'], [5,'next'], [6,'brace'], [7,'fire'], [9,'pause'],
	[12,'up'], [13,'down'], [14,'left'], [15,'right'],
]);
export const bind = function (signal: AbortSignal, send: (cmd: Command) => void, change: (d: Device) => void,
	unlock: () => void, interrupt: () => void, atHelm: () => boolean) {
	const held = new Set<string>();
	const pointers = new Map<number, string>();
	let padX = 0, padY = 0;
	let last = new Set<number>();
	let active = -1;
	let waiting = false;
	let direction = '';
	let repeat = 0;
	const clear = function () {
		held.clear(); pointers.clear();
		padX = padY = 0;
		waiting = true;
	};
	const blur = function () { clear(); interrupt(); };
	window.addEventListener('blur', blur, { signal });
	document.addEventListener('visibilitychange', function () { if (document.hidden) blur(); }, { signal });
	window.addEventListener('keydown', function (e) {
		const cmd = keys.get(e.code);
		if (!cmd || e.metaKey || e.ctrlKey || e.altKey) return;
		e.preventDefault();
		if (e.repeat) return;
		unlock(); change('keys');
		if (atHelm() && (e.code.startsWith('Arrow') || /^Key[ASDW]$/.test(e.code))) held.add(cmd);
		else send(cmd);
	}, { signal });
	window.addEventListener('keyup', function (e) { held.delete(keys.get(e.code) ?? ''); }, { signal });
	window.addEventListener('pointerdown', function (e) {
		unlock();
		change(e.pointerType === 'touch' ? 'touch' : 'keys');
		if (!(e.target instanceof Element)) return;
		const target = e.target.closest('[data-steer]');
		const key = target?.getAttribute('data-steer');
		if (target && key) {
			e.preventDefault();
			target.setPointerCapture(e.pointerId);
			pointers.set(e.pointerId, key);
		}
	}, { signal, capture: true });
	const release = function (e: PointerEvent) { pointers.delete(e.pointerId); };
	window.addEventListener('pointerup', release, { signal });
	window.addEventListener('pointercancel', release, { signal });
	window.addEventListener('lostpointercapture', release, { signal });
	const poll = function (now: number) {
		const pads = navigator.getGamepads?.() ?? [];
		if (active !== -1 && !pads[active]) {
			active = -1; last.clear(); blur();
		}
		const pad = pads[active] ?? pads.find(p => p && (p.buttons.some(v => v.pressed) || p.axes.some(v => Math.abs(v) > .52)));
		if (!pad) { waiting = false; return; }
		active = pad.index;
		const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0;
		const pressed = new Set([...buttons.keys()].filter(i => pad.buttons[i]?.pressed));
		if (document.hidden || waiting) {
			last = pressed;
			if (!document.hidden && !pressed.size && Math.hypot(x, y) < .32) waiting = false;
			return;
		}
		const helm = atHelm();
		const axis = function (v: number) { return Math.abs(v) < .22 ? 0 : Math.sign(v) * (Math.abs(v) - .22) / .78; };
		padX = helm ? axis(x) : 0;
		padY = helm ? -axis(y) : 0;
		const nav: Command | undefined = helm || Math.max(Math.abs(x), Math.abs(y)) < .52 ? undefined :
			Math.abs(x) > Math.abs(y) ? x > 0 ? 'right' : 'left' : y > 0 ? 'down' : 'up';
		if (padX || padY) change('pad');
		const edges = [...pressed].filter(i => !last.has(i));
		const cmd = edges.length > 0;
		if (cmd || (nav && (nav !== direction || now > repeat))) {
			unlock(); change('pad');
			for (const i of edges) {
				const action = buttons.get(i);
				if (action) send(action);
				if (!helm || waiting) break;
			}
			if (!cmd && nav) send(nav);
			repeat = now + (nav === direction ? 150 : 370);
		}
		direction = nav ?? '';
		last = pressed;
	};
	const on = function (key: string) { return Number(held.has(key) || [...pointers.values()].includes(key)); };
	return {
		clear, poll,
		yaw() { return on('right') - on('left') || padX; },
		thrust() { return on('up') - on('down') || padY; },
	};
};
