import { weapons, type Weapon, type Battle } from './contract';
import { prompts, type Device } from './input';
import type { Run } from './journey';
import { techniques, type Route } from './techniques';

export const armory = {
	katana: { name: 'Katana', gate: 0, style: 'Balanced reach and speed. Control a crowd or chase a launch.' },
	twins: { name: 'Twin blades', gate: 16, style: 'Fast, light cuts. Stay close to build focus and finish weak foes.' },
	glaive: { name: 'Glaive', gate: 45, style: 'Heavy blows and long reach. Commit early to keep foes at bay.' },
};
export const thresholds = [0, 4, 16, 35, 65, 105, 160] as const;
export const cap = thresholds[6];
export const rankOf = function(points: number) {
	return thresholds.filter(t => t <= points).length - 1;
};
export interface Training {
	points: Record<Weapon, number>;
	pinned: Partial<Record<Weapon, Route>>;
	landed: Record<Weapon, Route[]>;
}
export const total = function(t: Training) {
	return weapons.reduce((sum, w) => sum + t.points[w], 0);
};
export const fixedKit = function(r: Run) { return !!r.daily || !!r.trial; };

// Both old saves and fixed challenges can always use the basic katana kit.
// Derive rank on entry so a resumed checkpoint never supplies its own unlocks.
export const equip = function(t: Training, r: Run, weapon: Weapon = r.weapon ?? 'katana') {
	r.weapon = fixedKit(r) || total(t) < armory[weapon].gate ? 'katana' : weapon;
	r.rank = fixedKit(r) ? 0 : rankOf(t.points[r.weapon]);
};

export const train = function(t: Training, r: Run, battle: Battle, landed: ReadonlySet<Route>) {
	if (fixedKit(r) || r.mode === 'dojo') return '';
	const w = r.weapon ?? 'katana';
	const before = total(t);
	const old = t.points[w];
	const clear = battle.result === 'clear';
	const base = clear ? r.room === 4 ? 9 : 4 : 0;
	const variety = clear || battle.kills ? Math.min(3, landed.size) : 0;
	const gain = Math.min(cap - old, base + Math.floor(battle.kills / 3) + variety);
	t.points[w] += gain;
	equip(t, r);
	const unlocked = weapons.filter(id => before < armory[id].gate && total(t) >= armory[id].gate);
	const moves = techniques[w].filter(m => m.rank > rankOf(old) && m.rank <= (r.rank ?? 0));
	const progress = gain ? '+' + gain + ' ' + armory[w].name + ' mastery' : old === cap ? armory[w].name + ' mastered' : '';
	const notes = [progress, ...unlocked.map(id => armory[id].name + ' unlocked'), moves.length ? 'Learned ' + moves.map(m => m.name).join(', ') : ''];
	if (gain && !moves.length && !unlocked.length) {
		const next = thresholds[rankOf(t.points[w]) + 1];
		if (next) notes.push(t.points[w] + ' / ' + next + ' to next rank');
	}
	return notes.filter(Boolean).join('  ·  ');
};

export const inputs = function(device: Device, route: Route, facing = 1) {
	const forward = facing < 0 ? '←' : '→';
	const back = facing < 0 ? '→' : '←';
	const { light: x, heavy: y, parry, dash } = prompts[device];
	const chains: Record<Route, string[]> = {
		xy: [x, y], xxy: [x, x, y], xxxy: [x, x, x, y], xyy: [x, y, y], xxyy: [x, x, y, y],
		sweepX: ['↓ + ' + x, x], sweepY: ['↓ + ' + x, y],
		driveX: [forward + ' + ' + y, x], driveY: [forward + ' + ' + y, y],
		dashY: [dash, y], counter: [parry, y], airY: ['Air  ' + x, x, '↑ + ' + y],
		inward: [(facing < 0 ? '↓ ↙ ' : '↓ ↘ ') + forward + ' + ' + x], outward: [(facing < 0 ? '↓ ↘ ' : '↓ ↙ ') + back + ' + ' + y],
	};
	return chains[route];
};
export const command = function(device: Device, route: Route, facing = 1) {
	return inputs(device, route, facing).join('  ›  ');
};
