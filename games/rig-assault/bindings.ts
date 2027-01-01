// The names here are also the tokens used by the two interactive diagrams.
// Empty cells have no equivalent on that device. Stick directions are fixed.
export const layouts = {
	pilot: [
		['primary', 'Primary fire', 'Mouse0', 'RT', 'fire', 'Fire the primary weapon or the weapon in your hands. Hold for sustained fire.'],
		['secondary', 'Secondary / sights', 'Mouse2', 'LT', 'salvo', 'Fire the secondary weapon. On foot, hold to aim down sights and acquire a launcher lock.'],
		['optics', 'Zoom optics', 'Shift', 'X', 'optics', 'Cycle through two zoom levels and normal vision. Scroll to zoom in or out. On foot, zoom also aims down sights.'],
		['view', 'Switch camera', 'V', 'RB', 'camera', 'Switch between cockpit and chase views.'],
		['brake', 'Brake', 'F', 'LB', 'brake', 'Hold to bring the vehicle to a stop.'],
		['align', 'Align chassis', 'E', 'A', 'align', 'Turn the chassis toward your aim. In a gunship, hold to climb.'],
		['center', 'Recenter / swap', 'Q', 'B', 'center', 'Face the front of the chassis. In a gunship, hold to descend. On foot, swap weapons.'],
		['toggle', 'Command map', 'Tab', 'Y', 'command', 'Return to the map and hand control back to the crew.'],
		['pause', 'Pause battle', 'Space', 'D↑', 'play', 'Pause or resume the battle without opening the menu.'],
		['slow', 'Slow time', 'T', 'D↓', 'time', 'Switch between quarter speed and normal speed.'],
		['forward', 'Forward', 'W', 'LS↑', 'up', 'Move forward.'],
		['reverse', 'Reverse', 'S', 'LS↓', 'down', 'Move backward.'],
		['turnLeft', 'Turn left', 'A', 'LS←', 'left', 'Turn left or strafe left as infantry or in a gunship.'],
		['turnRight', 'Turn right', 'D', 'LS→', 'right', 'Turn right or strafe right as infantry or in a gunship.'],
		['aimUp', 'Aim up', '↑', 'RS↑', 'up', 'Raise your aim. Vertical aim settings also apply.'],
		['aimDown', 'Aim down', '↓', 'RS↓', 'down', 'Lower your aim. Vertical aim settings also apply.'],
		['aimLeft', 'Aim left', '←', 'RS←', 'left', 'Aim to the left.'],
		['aimRight', 'Aim right', '→', 'RS→', 'right', 'Aim to the right.'],
	],
	command: [
		['pick', 'Select / order', 'Mouse0', 'A', 'pick', 'Select a unit or issue an order at the cursor. Drag to select a group.'],
		['clear', 'Clear selection', 'Backspace', 'B', 'x', 'Deselect all units.'],
		['group', 'Select squad', 'X', 'X', 'group', 'Select the squad of the unit under the cursor or the lead unit.'],
		['toggle', 'Pilot unit', 'Tab', 'Y', 'pilot', 'Take direct control of the lead unit.'],
		['prev', 'Previous unit', '[', 'LB', 'left', 'Cycle to the previous friendly unit.'],
		['next', 'Next unit', ']', 'RB', 'right', 'Cycle to the next friendly unit.'],
		['secure', 'Secure sector', 'C', 'View', 'order', 'Order the selection to capture the sector under the cursor.'],
		['hold', 'Hold position', 'H', 'L3', 'brake', 'Stop the selected units at their current positions.'],
		['auto', 'Free orders', 'R', 'R3', 'free', 'Let the crew choose its own orders.'],
		['pause', 'Pause battle', 'Space', 'LT', 'play', 'Pause the battle to plan and issue orders.'],
		['slow', 'Slow time', 'T', 'RT', 'time', 'Switch between quarter speed and normal speed.'],
		['in', 'Zoom in', '=', 'D↑', 'optics', 'Zoom in around the cursor. The mouse wheel also zooms.'],
		['out', 'Zoom out', '-', 'D↓', 'optics', 'Zoom out around the cursor. The mouse wheel also zooms.'],
		['left', 'Previous squad', '', 'D←', 'left', 'Select the previous squad.'],
		['right', 'Next squad', '', 'D→', 'right', 'Select the next squad.'],
		['order', 'Force order', 'Mouse2', '', 'order', 'Give an order without selecting a friendly unit. With a mouse button, drag to pan.'],
		['add', 'Add to group', 'Shift', '', 'group', 'Hold while selecting to add units to the group.'],
		['one', 'Select Alpha', '1', '', 'group', 'Select every available unit in Alpha squad.'],
		['two', 'Select Bravo', '2', '', 'group', 'Select every available unit in Bravo squad.'],
		['three', 'Select Charlie', '3', '', 'group', 'Select every available unit in Charlie squad.'],
		['panUp', 'Pan up', 'W', 'RS↑', 'up', 'Move the map up.'],
		['panDown', 'Pan down', 'S', 'RS↓', 'down', 'Move the map down.'],
		['panLeft', 'Pan left', 'A', 'RS←', 'left', 'Move the map left.'],
		['panRight', 'Pan right', 'D', 'RS→', 'right', 'Move the map right.'],
	],
} as const;

export type Mode = keyof typeof layouts;
export type Action = (typeof layouts)[Mode][number][0];
export type Column = 'keys' | 'pad';
type Pair = Readonly<Record<Column, string>>;
export type Bindings = Readonly<Record<Mode, ReadonlyMap<Action, Pair>>>;
const modes = ['pilot', 'command'] as const;
const columns = ['keys', 'pad'] as const;
export const padButtons = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', '', 'L3', 'R3', 'D↑', 'D↓', 'D←', 'D→'];
const keyboard = new Map<string, string>(Object.entries({
	ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Shift', ShiftRight: 'Shift',
	Space: 'Space', Tab: 'Tab', CapsLock: 'Caps', Enter: 'Enter', Backspace: 'Backspace', Delete: 'Delete',
	BracketLeft: '[', BracketRight: ']', Equal: '=', Minus: '-', Comma: ',', Period: '.', Slash: '/',
	Semicolon: ';', Backslash: '\\', Backquote: '`', Quote: "'", Home: 'Home', End: 'End', Insert: 'Insert',
	PageUp: 'PgUp', PageDown: 'PgDn', NumpadAdd: 'Num+', NumpadSubtract: 'Num-', NumpadEnter: 'NumEnt',
	NumpadDecimal: 'Num.', NumpadMultiply: 'Num*', NumpadDivide: 'Num/',
}));
for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') keyboard.set('Key' + letter, letter);
for (const digit of '0123456789') {
	keyboard.set('Digit' + digit, digit);
	keyboard.set('Numpad' + digit, 'Num' + digit);
}
for (let n = 1; n <= 12; n++) keyboard.set('F' + n, 'F' + n);
const allowed = {
	keys: new Set([...keyboard.values(), 'Mouse0', 'Mouse1', 'Mouse2', 'Mouse3', 'Mouse4']),
	pad: new Set(padButtons.filter(Boolean)),
};
export const keyToken = function(code: string) { return keyboard.get(code); };
export const isBindable = function(column: Column, token: string) { return allowed[column].has(token); };
export const labelFor = function(token: string) {
	switch (token) {
		case 'Mouse0': return 'LMB';
		case 'Mouse1': return 'MMB';
		case 'Mouse2': return 'RMB';
		case 'Mouse3': return 'Mouse 4';
		case 'Mouse4': return 'Mouse 5';
		case 'L3': return 'LS click';
		case 'R3': return 'RS click';
		case 'Backspace': return 'Bksp';
		default: return token;
	}
};

const defaults = function(mode: Mode) {
	return new Map<Action, Pair>(layouts[mode].map(([id, , keys, pad]) => [id, { keys, pad }]));
};
export const defaultBindings: Bindings = { pilot: defaults('pilot'), command: defaults('command') };
export const tokenFor = function(bindings: Bindings, mode: Mode, action: Action, column: Column) {
	return bindings[mode].get(action)?.[column] ?? '';
};
export const actionFor = function(bindings: Bindings, mode: Mode, column: Column, token: string) {
	if (!token) return;
	for (const [id, pair] of bindings[mode]) if (pair[column] === token) return id;
	return undefined;
};
export const rebind = function(bindings: Bindings, mode: Mode, action: Action, column: Column, token: string): Bindings {
	const pair = bindings[mode].get(action);
	if (!pair || !isBindable(column, pair[column]) || !isBindable(column, token) || pair[column] === token) return bindings;
	const next = new Map(bindings[mode]);
	for (const [id, other] of next) {
		if (other[column] === token) next.set(id, { ...other, [column]: pair[column] });
	}
	next.set(action, { ...pair, [column]: token });
	return { ...bindings, [mode]: next };
};
export const sameBindings = function(a: Bindings, b: Bindings) {
	return modes.every(mode => layouts[mode].every(([id]) => columns.every(column =>
		tokenFor(a, mode, id, column) === tokenFor(b, mode, id, column))));
};

const storageKey = 'rig-assault.controls.v1';
const record = function(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
};
export const parseBindings = function(data: unknown): Bindings {
	if (!record(data)) return defaultBindings;
	const readMode = function(mode: Mode) {
		const saved = data[mode];
		const base = defaultBindings[mode];
		if (!record(saved)) return base;
		const result = new Map(base);
		// Reject a broken device map as a unit. Restoring individual keys could create conflicts.
		for (const column of columns) {
			const used = new Set<string>();
			const valid = new Map<Action, string>();
			for (const [id, pair] of base) {
				if (!isBindable(column, pair[column])) continue;
				const item = saved[id];
				const token = record(item) ? item[column] : undefined;
				if (typeof token !== 'string' || !isBindable(column, token) || used.has(token)) {
					valid.clear();
					break;
				}
				used.add(token);
				valid.set(id, token);
			}
			for (const [id, pair] of result) {
				const token = valid.get(id);
				if (token) result.set(id, { ...pair, [column]: token });
			}
		}
		return result;
	};
	return { pilot: readMode('pilot'), command: readMode('command') };
};
const load = function() {
	try { return parseBindings(JSON.parse(localStorage.getItem(storageKey) ?? 'null')); }
	catch { return defaultBindings; }
};
export let bindings = load();
export const applyBindings = function(next: Bindings) {
	bindings = next;
	try {
		localStorage.setItem(storageKey, JSON.stringify({
			pilot: Object.fromEntries(next.pilot), command: Object.fromEntries(next.command),
		}));
		return true;
	} catch { return false; }
};

export const bindingLabel = function(mode: Mode, action: Action, pad: boolean) {
	return labelFor(tokenFor(bindings, mode, action, pad ? 'pad' : 'keys'));
};
export const movementKeys = function(mode: Mode) {
	const ids: Action[] = mode === 'pilot' ? ['forward', 'turnLeft', 'reverse', 'turnRight'] : ['panUp', 'panLeft', 'panDown', 'panRight'];
	const names = ids.map(id => bindingLabel(mode, id, false));
	return names.join(names.every(name => name.length === 1) ? '' : ' ');
};

export const mapPanLabel = function() {
	const order = tokenFor(bindings, 'command', 'order', 'keys');
	const drag = order.startsWith('Mouse') ? labelFor(order) :
		actionFor(bindings, 'command', 'keys', 'Mouse1') ? '' : 'MMB';
	return movementKeys('command') + (drag ? ' / ' + drag + ' drag' : '');
};
