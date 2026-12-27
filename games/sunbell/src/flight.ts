import type { Board, Kind, Peg } from './routes';

export type Point = { x: number, y: number };
export type Ball = Point & { id: number, vx: number, vy: number, r: number };
export type Perks = { radius?: number, width?: number, shots?: number, points?: number };
export type FlightEvent = Point & {
	type: 'launch' | 'bounce' | 'hit' | 'catch' | 'ring' | 'bomb' | 'split' | 'relay' | 'miss' | 'won' | 'lost' | 'scored',
	kind?: Kind,
	r: number,
	points: number,
	combo: number,
};

export type Flight = {
	board: Board,
	pegs: Peg[],
	balls: Ball[],
	spent: Set<number>,
	phase: 'aim' | 'flying' | 'won' | 'lost' | 'scored',
	catcher: Point & { width: number },
	shots: number,
	score: number,
	combo: number,
	bestCombo: number,
	remaining: number,
	canRing: boolean,
	radius: number,
	events: FlightEvent[],
	multiplier: number,
	refunded: boolean,
	nextId: number,
	ticks: number,
	airTime: number,
	accumulator: number,
};

export const LAUNCH = { x: 360, y: 45 } as const;
export const MAX_ANGLE = 1.49;
export const BALL_RADIUS = 12;
const SPEED = 620;
const GRAVITY = 520;
export const TICK = 1 / 120;
const MAX_BALLS = 9;

// Point and drag target the low arc through the chosen position. Solve for
// flight time first so the vertical shot needs no special case.
export const aimAt = function(point: Point): number {
	const x = point.x - LAUNCH.x;
	const y = Math.max(5, point.y - LAUNCH.y);
	const d2 = x * x + y * y;
	const energy = SPEED ** 2 + GRAVITY * y;
	const t2 = 2 * d2 / (energy + Math.sqrt(Math.max(0, energy ** 2 - GRAVITY ** 2 * d2)));
	const angle = Math.atan2(x, y - GRAVITY * t2 / 2);
	return Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, angle));
};

export const createFlight = function(board: Board, perks: Perks = {}): Flight {
	return {
		board,
		pegs: [...board.pegs],
		balls: [],
		spent: new Set<number>(),
		phase: 'aim',
		catcher: { x: 360, y: 769, width: 136 + 28 * (perks.width ?? 0) },
		shots: board.shots + (perks.shots ?? 0),
		score: 0,
		combo: 0,
		bestCombo: 0,
		remaining: board.pegs.filter(p => p.kind === 'bell').length,
		canRing: false,
		radius: 90 + 14 * (perks.radius ?? 0),
		events: [],
		multiplier: 1 + (perks.points ?? 0) / 5,
		refunded: false,
		nextId: 1,
		ticks: 0,
		airTime: 0,
		accumulator: 0,
	};
};

const emit = function(f: Flight, type: FlightEvent['type'], p: Point, r: number, value = 0, kind?: Kind) {
	const points = Math.round(value * f.multiplier);
	f.score += points;
	f.events.push({ type, x: p.x, y: p.y, r, combo: f.combo, points, ...(kind && { kind }) });
};

const addBall = function(f: Flight, p: Point, vx: number, vy: number) {
	if (f.balls.length < MAX_BALLS) {
		f.balls.push({ id: f.nextId++, x: p.x, y: p.y, vx, vy, r: BALL_RADIUS });
	}
};

export const launch = function(f: Flight, angle: number): boolean {
	if (f.phase !== 'aim' || !Number.isFinite(angle)) return false;
	const a = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, angle));
	f.phase = 'flying';
	f.shots--;
	f.airTime = 0;
	f.combo = 0;
	f.canRing = true;
	f.refunded = false;
	addBall(f, LAUNCH, SPEED * Math.sin(a), SPEED * Math.cos(a));
	emit(f, 'launch', LAUNCH, BALL_RADIUS);
	return true;
};

const inBurst = function(peg: Peg, center: Point, radius: number) {
	return peg.kind !== 'bumper' && (peg.x - center.x) ** 2 + (peg.y - center.y) ** 2 <= (radius + peg.r) ** 2;
};

export const inRing = function(f: Flight, peg: Peg) {
	return f.canRing && f.balls.some(ball => inBurst(peg, ball, f.radius));
};

const burst = function(f: Flight, p: Point, radius: number) {
	// Snapshot the wave. Each special may remove more targets recursively.
	for (const peg of [...f.pegs]) {
		if (inBurst(peg, p, radius)) hit(f, peg);
	}
};

const hit = function(f: Flight, peg: Peg) {
	const index = f.pegs.indexOf(peg);
	if (index < 0 || peg.kind === 'bumper') return;
	f.pegs.splice(index, 1);
	const base = peg.kind === 'bell' ? 400 : peg.kind === 'peg' ? 100 : 200;
	const points = base + Math.min(300, f.combo * 20);
	f.combo++;
	f.bestCombo = Math.max(f.bestCombo, f.combo);
	emit(f, 'hit', peg, peg.r, points, peg.kind);

	switch (peg.kind) {
		case 'bell':
			f.remaining--;
			break;
		case 'bomb':
			emit(f, 'bomb', peg, 115);
			burst(f, peg, 115);
			break;
		case 'split':
			emit(f, 'split', peg, 36);
			addBall(f, peg, -385, -245);
			addBall(f, peg, 385, -245);
			break;
		case 'relay':
			emit(f, 'relay', peg, 86);
			burst(f, peg, 86);
			for (const other of f.pegs.filter(p => p.kind === 'relay')) hit(f, other);
			break;
	}
};

export const ring = function(f: Flight): boolean {
	if (f.phase !== 'flying' || !f.canRing) return false;
	f.canRing = false;
	// A split created by a Ring doesn't get a second Ring of its own.
	for (const ball of [...f.balls]) {
		emit(f, 'ring', ball, f.radius);
		burst(f, ball, f.radius);
	}
	return true;
};

const reflect = function(ball: Ball, peg: Peg) {
	const dx = ball.x - peg.x;
	const dy = ball.y - peg.y;
	const distance = Math.hypot(dx, dy);
	const nx = distance ? dx / distance : 0;
	const ny = distance ? dy / distance : -1;
	const dot = ball.vx * nx + ball.vy * ny;
	const speed = Math.hypot(ball.vx, ball.vy);
	const restitution = peg.kind === 'bumper' ? 1.18 : 0.82;
	const target = Math.min(890, Math.max(peg.kind === 'bumper' ? 560 : 260, speed * restitution));

	ball.x = peg.x + nx * (ball.r + peg.r + 0.05);
	ball.y = peg.y + ny * (ball.r + peg.r + 0.05);
	if (dot < 0) {
		ball.vx = (ball.vx - 2 * nx * dot) * target / speed;
		ball.vy = (ball.vy - 2 * ny * dot) * target / speed;
	}
};

const advance = function(f: Flight, ball: Ball) {
	ball.vy = Math.min(950, ball.vy + GRAVITY * TICK);
	ball.x += ball.vx * TICK;
	ball.y += ball.vy * TICK;
	if (ball.x < ball.r || ball.x > 720 - ball.r) {
		ball.x = Math.min(720 - ball.r, Math.max(ball.r, ball.x));
		ball.vx *= -0.96;
		emit(f, 'bounce', ball, ball.r);
	}
	if (ball.y < ball.r) {
		ball.y = ball.r;
		ball.vy = -ball.vy * 0.84;
		emit(f, 'bounce', ball, ball.r);
	}
	for (const peg of f.pegs) {
		const distanceSquared = (ball.x - peg.x) ** 2 + (ball.y - peg.y) ** 2;
		if (distanceSquared > (peg.r + ball.r) ** 2 || f.spent.has(peg.id)) continue;
		reflect(ball, peg);
		// Long cascades lose lift. The ball still hits every target and can
		// reach the basket naturally, even after a late split.
		if (ball.vy < 0 && f.airTime > 2.5) {
			ball.vy *= Math.max(0.2, 1 - (f.airTime - 2.5) * 0.2);
		}
		if (peg.kind === 'bumper') {
			f.spent.add(peg.id);
			emit(f, 'bounce', peg, peg.r, 0, peg.kind);
		} else hit(f, peg);
		break;
	}
};

const settle = function(f: Flight, last: Ball) {
	f.canRing = false;
	f.spent.clear();
	if (!f.refunded) emit(f, 'miss', last, last.r);
	if (f.board.rally) {
		f.phase = 'scored';
		emit(f, 'scored', last, 0);
	} else if (f.remaining === 0) {
		f.phase = 'won';
		emit(f, 'won', last, 0, f.shots * 550);
	} else if (f.shots === 0) {
		f.phase = 'lost';
		emit(f, 'lost', last, 0);
	} else {
		f.phase = 'aim';
	}
};

export const syncCatcher = function(f: Flight) {
	f.catcher.x = 360 + (350 - f.catcher.width / 2) * Math.sin(f.ticks * TICK * 0.93);
};

const tick = function(f: Flight) {
	f.ticks++;
	syncCatcher(f);
	if (f.phase !== 'flying') return;
	f.airTime += TICK;
	// Reverse traversal lets split balls start moving on the next tick.
	for (let i = f.balls.length - 1; i >= 0; i--) {
		const ball = f.balls[i];
		if (!ball) continue;
		advance(f, ball);
		const atBottom = ball.y >= f.catcher.y;
		if (atBottom && !f.refunded && Math.abs(ball.x - f.catcher.x) <= f.catcher.width / 2) {
			f.refunded = true;
			if (!f.board.rally) f.shots++;
			emit(f, 'catch', ball, ball.r, f.board.rally ? 550 : 0);
		}
		if (atBottom) {
			f.balls.splice(i, 1);
			if (f.balls.length === 0) settle(f, ball);
		}
	}
};

export const step = function(f: Flight, dt: number) {
	if (!Number.isFinite(dt) || dt <= 0) return;
	f.accumulator += dt;
	const ticks = Math.floor((f.accumulator + 1e-10) / TICK);
	f.accumulator -= ticks * TICK;
	for (let i = 0; i < ticks; i++) {
		if (f.phase !== 'aim' && f.phase !== 'flying') break;
		if (f.phase === 'aim') {
			f.ticks += ticks - i - 1;
			tick(f);
			break;
		}
		tick(f);
	}
};

// Predict the launch ball using the exact same collisions, removals and gravity.
// Show the first bank, stopping at a second surface, a split or the catch line.
export const guide = function(f: Flight, angle: number): Point[] {
	if (f.phase !== 'aim') return [];
	const copy: Flight = { ...f, pegs: [...f.pegs], balls: [], events: [], spent: new Set<number>() };
	if (!launch(copy, angle)) return [];
	const ball = copy.balls.at(0);
	if (!ball) return [];
	const points: Point[] = [LAUNCH];
	let banks = 0;
	for (let i = 1; i <= 360; i++) {
		copy.events.length = 0;
		copy.airTime += TICK;
		advance(copy, ball);
		if (copy.events.length) banks++;
		const end = ball.y >= copy.catcher.y || banks === 2 || copy.balls.length > 1;
		if (end || i % 2 === 0 || copy.events.length) points.push({ x: ball.x, y: ball.y });
		if (end) break;
	}
	return points;
};

export const stars = function(f: Flight): number {
	if (f.phase !== 'won') return 0;
	return f.score >= f.board.thresholds[1] ? 3 : f.score >= f.board.thresholds[0] ? 2 : 1;
};
