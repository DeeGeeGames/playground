import type { Actor } from './contract';
import type { Enemy } from './encounters';
import { cue, focus, stacks, stagger, strike, wound, type Fight } from './impact';
import { technique, wallPositions, type Technique } from './techniques';

export const confirm = function(b: Fight) {
	const h = b.hero;
	// Leave a short link window after recovery for players who wait to
	// see the hit. Starting any other move consumes this confirmation.
	b.confirm = { move: h.move, face: h.face, expires: b.time + (1 - h.progress) * b.duration + .16 };
};

const carry = function(b: Fight, e: Enemy, side: number) {
	const posts = wallPositions(b.width);
	if (side < 0) posts.reverse();
	const wall = posts.find(x => (x - e.x) * side > 0 || (x === e.x && (x === 31 || x === b.width - 31)));
	const rebound = wall !== undefined && Math.abs(wall - e.x) <= 400;
	// Siege Arc keeps an opponent in Far Horizon range on open ground.
	const distance = b.hero.move === 'xxy' ? 248 : 400;
	e.wall = { rebound, end: rebound ? wall : e.x + side * distance };
	e.vx = side * 1450;
	e.vy = -373;
	e.grounded = false;
};

// The posts only catch a live knockback. Normal movement passes through,
// and another hit or a rebound consumes the carry before it can bounce again.
export const finishCarry = function(b: Fight, e: Enemy) {
	const wall = e.wall;
	if (!wall || (wall.end - e.x) * e.vx > 0) return;
	const side = Math.sign(e.vx);
	e.wall = null;
	e.x = wall.end;
	e.vx = 0;
	if (!wall.rebound) return;
	stagger(e, .6);
	// Give close corner carries less recoil. A committed follow-up should
	// catch the rebound instead of pushing the victim through the player.
	const separation = Math.abs(e.x - b.hero.x);
	e.vx = -side * Math.min(1430, Math.max(140, (separation - 86) * 6));
	e.vy = -644;
	e.grounded = false;
	b.juggle.set(e, 'lift');
	b.hitstop = Math.max(b.hitstop, .067);
	cue(b, e, 'heavy', 'Wall bounce');
	wound(b, e, 20);
};

export const deflectRadius = function(h: Actor) {
	const move = technique(h.weapon ?? 'katana', h.move);
	return move?.effect === 'deflect' && h.progress <= .88 ? move.reach : 0;
};

export const deflect = function(b: Fight, s: Fight['shots'][number]) {
	const h = b.hero;
	const radius = deflectRadius(h);
	if (!s.source || !radius || Math.hypot(s.x - h.x, s.y - h.y + 58) > radius) return false;
	const angle = Math.atan2(s.source.y - 58 - s.y, s.source.x - s.x);
	s.friendly = true;
	s.vx = Math.cos(angle) * 817;
	s.vy = Math.sin(angle) * 817;
	s.damage *= 2;
	// One mastery credit for the move, even if a whole volley and a
	// melee target meet the blade in the same swing.
	const move = technique(h.weapon ?? 'katana', h.move);
	if (move && !b.confirm) {
		confirm(b);
		b.events.push({ cue: 'light', x: s.x, y: s.y, label: move.name, route: move.route });
	}
	return true;
};

const displace = function(b: Fight, e: Enemy, move: Technique) {
	const h = b.hero;
	const side = move.around ? Math.sign(e.x - h.x) || h.face : h.face;
	e.bounce = false;
	stagger(e, .39);
	switch (move.effect) {
		case 'launch':
			e.duration = .6;
			e.grounded = false;
			e.vy = -956;
			e.vx = side * 88;
			b.juggle.set(e, 'lift');
			break;
		case 'wall':
			carry(b, e, side);
			break;
		case 'pull':
			// Hurt movement damps exponentially. Set velocity to close
			// the gap to just outside the hero's body over the stagger.
			e.duration = .51;
			e.vx = (h.x + side * 65 - e.x) * 5.8;
			if (!e.grounded) e.vy = -175;
			break;
		case 'stun':
			e.duration = .7;
			break;
		case 'bounce':
			e.duration = .52;
			e.bounce = !e.grounded;
			e.vy = e.grounded ? -714 : 1580;
			e.grounded = false;
			break;
		default:
			e.vx = side * 172;
	}
};

export const techniqueHit = function(b: Fight, e: Enemy, move: Technique, last: boolean) {
	const h = b.hero;
	const dx = (e.x - h.x) * h.face;
	const dy = h.y - e.y;
	const radius = e.boss ? 42 : 19;
	const air = move.route === 'airY';
	const high = move.route === 'xyy' ? 230 : move.effect === 'launch' ? 186 : 125;
	if (dy > high || dy < -(e.boss ? 160 : air ? 138 : 92)) return;
	if (Math.abs(dx) > move.reach + radius || (!move.around && dx < -radius - 12)) return;
	b.struck.add(e);
	const light = move.effect === 'drain' || move.effect === 'retreat';
	const pierce = move.effect === 'pierce';
	let damage = move.damage * (1 + (light ? stacks(b, 'fang') * .18 : stacks(b, 'tiger') * .2));
	if (air) damage *= 1 + (b.options.art === 'gale' ? .35 : 0) + stacks(b, 'sky') * .25;
	if (move.effect === 'execute' && e.hp < e.maxHp * .35) damage *= 1.7;
	if (pierce && (e.elite || e.kind === 'guard' || e.kind === 'brute')) damage *= 1.3;
	const label = b.confirm ? '' : move.name;
	const kind = move.cost ? 'meter' : light ? 'light' : 'heavy';
	const result = strike(b, e, damage, label, kind, pierce ? 2 : 1, label ? move.route : undefined);
	if (result === 'blocked') return;
	confirm(b);
	b.hitstop = Math.max(b.hitstop, last ? .05 : .019);
	if (last && !b.finalHit) {
		b.finalHit = true;
		if (move.effect === 'drain') focus(b, 15);
		if (move.effect === 'retreat') h.vy = -272;
	}
	if (result !== 'stagger' || e.hp <= 0) return;
	if (air && b.juggle.has(e)) b.juggle.set(e, 'air');
	if (last) displace(b, e, move);
	else {
		stagger(e, move.duration / move.hits + .08);
		if (!e.grounded) e.vy = -183;
	}
};
