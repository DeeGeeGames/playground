import { expect, test } from 'bun:test';
import { actionFor, defaultBindings, parseBindings, rebind } from './bindings';

test('swapping fire with handoff preserves both actions without changing the other mode or the applied layout', function() {
	const draft = rebind(defaultBindings, 'pilot', 'primary', 'pad', 'Y');
	expect(actionFor(draft, 'pilot', 'pad', 'Y')).toBe('primary');
	expect(actionFor(draft, 'pilot', 'pad', 'RT')).toBe('toggle');
	expect(actionFor(draft, 'command', 'pad', 'Y')).toBe('toggle');
	expect(actionFor(draft, 'command', 'pad', 'RT')).toBe('slow');
	expect(actionFor(defaultBindings, 'pilot', 'pad', 'Y')).toBe('toggle');
});

test('a duplicate saved button cannot strand the pilot or erase valid edits to other controls', function() {
	const first = rebind(defaultBindings, 'pilot', 'primary', 'pad', 'Y');
	const second = rebind(first, 'pilot', 'optics', 'keys', 'Z');
	const draft = rebind(second, 'command', 'pick', 'pad', 'B');
	const saved = { pilot: Object.fromEntries(draft.pilot), command: Object.fromEntries(draft.command) };
	saved.pilot['toggle'] = { pad: 'Y', keys: 'Tab' };
	const loaded = parseBindings(saved);
	expect(actionFor(loaded, 'pilot', 'pad', 'Y')).toBe('toggle');
	expect(actionFor(loaded, 'pilot', 'pad', 'RT')).toBe('primary');
	expect(actionFor(loaded, 'pilot', 'keys', 'Z')).toBe('optics');
	expect(actionFor(loaded, 'command', 'pad', 'B')).toBe('pick');
	expect(actionFor(loaded, 'command', 'pad', 'A')).toBe('clear');
});
