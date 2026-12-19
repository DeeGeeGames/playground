import type { Action, Controls, Point } from './contract';
import type { Fight } from './impact';
import { technique, type Route } from './techniques';

interface Press extends Point {
	ttl: number;
	face: number;
}

interface Attack extends Press {
	button: 'light' | 'heavy';
	roll: 'inward' | 'outward' | null;
}

export interface Commands {
	keys: Map<Action, Press>;
	attacks: Attack[];
	roll: { face: number; side: number; remaining: number } | null;
	down: boolean;
}

export const commands = function(): Commands {
	return { keys: new Map(), attacks: [], roll: null, down: false };
};

const direction = function(p: Point) {
	return {
		x: Math.abs(p.x) > .32 ? Math.sign(p.x) : 0,
		y: p.y > .52 ? 1 : p.y < -.5 ? -1 : 0,
	};
};

// Store the facing at the *start* of the roll. In particular, walking
// backwards during the last part of a reverse roll can turn the actor.
const sample = function(b: Fight, p: Point, dt: number) {
	const q = b.input;
	const { x, y } = direction(p);
	if (!q.down && y > 0 && !x && b.hero.grounded) {
		q.roll = { face: b.hero.face, side: 0, remaining: .34 };
	}
	q.down = y > 0;
	const r = q.roll;
	if (!r) return;
	r.remaining -= dt;
	if (r.remaining <= 0 || !b.hero.grounded || y < 0 || (r.side && x && r.side !== x)) {
		q.roll = null;
	} else if (x) {
		// A diagonal is optional for keyboards. The final direction must
		// be horizontal, so an ordinary down-heavy can never become a roll.
		r.side = x;
		if (!y) r.remaining = Math.min(.125, r.remaining);
	}
};

export const capture = function(b: Fight, input: Controls, dt: number) {
	const q = b.input;
	const button = input.pressed.has('heavy') ? 'heavy' : input.pressed.has('light') ? 'light' : null;
	const point = button ? input.pressDirections?.get(button) ?? input : input;
	sample(b, point, dt);
	for (const key of input.pressed) {
		if (key === 'light' || key === 'heavy') continue;
		q.roll = null;
		// Keep an early jump through both contacts of Scissor Lift.
		const chase = key === 'jump' && b.confirm && technique(b.hero.weapon ?? 'katana', b.hero.move)?.effect === 'launch';
		q.keys.set(key, { ...direction(input.pressDirections?.get(key) ?? input), face: b.hero.face, ttl: chase ? .19 : .153 });
	}
	if (!button) return;
	const { x, y } = direction(point);
	const facing = q.roll?.face ?? b.hero.face;
	const roll = !q.roll || y || !x ? null
		: x === facing && button === 'light' ? 'inward'
		: x !== facing && button === 'heavy' ? 'outward' : null;
	q.roll = null;
	// Keep a second deliberate tap in order during hitstop. Two inputs
	// with the same button are distinct even if their directions differ.
	if (q.attacks.length >= 2) q.attacks.shift();
	// A flurry's first hit can open a branch before its final swing.
	const extension = b.confirm && (b.hero.move === 'xy' || b.hero.move === 'xxy');
	const ttl = extension || q.attacks.length ? .32 : .19;
	q.attacks.push({ x, y, face: roll ? facing : b.hero.face, button, roll, ttl });
};

export const ageCommands = function(q: Commands, dt: number) {
	for (const [key, press] of q.keys) {
		press.ttl -= dt;
		if (press.ttl <= 0) q.keys.delete(key);
	}
	for (const attack of q.attacks) attack.ttl -= dt;
	while (q.attacks[0] && q.attacks[0].ttl <= 0) q.attacks.shift();
};

const followups: Record<string, readonly Route[]> = {
	light1: ['xy'], light2: ['xxy'], light3: ['xxxy'],
	xy: ['xyy'], xxy: ['xxyy'], sweep: ['sweepX', 'sweepY'],
	thrust: ['driveX', 'driveY'], air2: ['airY'],
};

const learned = function(b: Fight, route: Route) {
	const move = technique(b.options.weapon ?? 'katana', route);
	return move && move.rank <= (b.options.rank ?? 0) ? move : undefined;
};

export const possibleRoutes = function(b: Fight): Route[] {
	const h = b.hero;
	if (b.result !== 'active' || b.special || h.move === 'hurt') return [];
	const dash = h.move === 'dash' || (h.move === 'idle' && b.time < b.dashLink);
	const choices: readonly Route[] = dash ? ['dashY']
		: b.riposte > 0 ? ['counter']
		: b.validPrefix && b.confirm && b.confirm.expires >= b.time ? followups[b.confirm.move] ?? [] : [];
	return choices.filter(route => (route === 'dashY' || route === 'counter' || h.grounded !== (route === 'airY'))
		&& learned(b, route));
};

export const branch = function(b: Fight, press: Attack) {
	if (press.roll && b.hero.grounded) return learned(b, press.roll);
	if (press.y > 0) return;
	const heavy = press.button === 'heavy';
	const route = possibleRoutes(b).find(id => {
		if (id === 'airY') return heavy && press.y < 0;
		if (press.y < 0) return false;
		if (id === 'sweepX' || id === 'driveX') return !heavy;
		return heavy && (!press.x || id === 'dashY' || id === 'counter');
	});
	return route && learned(b, route);
};
