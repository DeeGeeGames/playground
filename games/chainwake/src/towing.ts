import type { Battle, Body, Circle, Effect, Foe, Orders, Point, Shot } from './rules';

export const distance = function (a: Point, b: Point) { return Math.hypot(a.x - b.x, a.y - b.y); };
export const bearing = function (a: Point, b: Point) { return Math.atan2(b.y - a.y, b.x - a.x); };
export const wrap = function (angle: number) { return Math.atan2(Math.sin(angle), Math.cos(angle)); };
export const clamp = function (v: number, limit = 1) { return Math.min(limit, Math.max(-limit, v)); };

export const effect = function (b: Battle, kind: Effect['kind'], at: Point, size = 1) {
	b.events.push({ x: at.x, y: at.y, kind, size });
};

export const signal = function (b: Battle, text: string) {
	b.message = text;
	b.messageTime = 2;
};

export const body = function (x: number, y: number, radius: number, hp: number, angle: number): Body {
	return { x, y, vx: 0, vy: 0, radius, hp, maxHp: hp, flash: 0, angle };
};

// Strip only the inward velocity so a hull can keep sliding along the waterline.
const slide = function (hull: Body, obstacle: Circle) {
	const overlap = obstacle.radius + hull.radius - distance(hull, obstacle);
	if (overlap <= 0) return;
	const angle = bearing(obstacle, hull);
	const nx = Math.cos(angle);
	const ny = Math.sin(angle);
	const inward = Math.min(0, hull.vx * nx + hull.vy * ny);
	hull.x += nx * overlap;
	hull.y += ny * overlap;
	hull.vx -= nx * inward;
	hull.vy -= ny * inward;
};

export const navigate = function (b: Battle, hull: Body, dt: number) {
	hull.flash = Math.max(0, hull.flash - dt * 5);
	hull.x += hull.vx * dt;
	hull.y += hull.vy * dt;
	if (hull === b.ship && !b.dashing) {
		if (b.convoy) slide(hull, b.convoy);
		for (const foe of b.foes) {
			if (foe.kind === 'tower') slide(hull, foe);
		}
	}
	for (const island of b.islands) slide(hull, island);
	const factor = Math.hypot(hull.x, hull.y) / (b.radius - hull.radius);
	if (factor > 1) {
		hull.x /= factor;
		hull.y /= factor;
	}
};

export const hurt = function (b: Battle, victim: Body, damage: number) {
	const tug = victim === b.ship;
	if (b.result !== 'playing' || (tug ? b.invincible : b.convoyGrace) > 0 || victim.hp <= 0) return;
	const difficulty = b.loadout.difficulty;
	if (tug) {
		b.invincible = difficulty === 'deckhand' ? 1.1 : 0.75;
		b.combo = 0;
		b.comboTime = 0;
	} else {
		b.convoyGrace = 0.8;
	}
	const scale = difficulty === 'admiral' ? 1.35 : difficulty === 'deckhand' ? 0.48 : 1;
	victim.hp = Math.max(0, victim.hp - Math.round(damage * scale));
	victim.flash = 1;
	effect(b, 'hurt', victim, victim.radius);
	if (victim.hp <= 0) {
		effect(b, 'sink', victim, victim.radius);
		b.result = 'lost';
		b.reason = tug ? 'Hull breached' : 'Freighter lost';
	}
};

const charge = function (b: Battle, amount: number) {
	b.special = Math.min(1, b.special + amount);
};

const hit = function (b: Battle, foe: Foe, damage: number, gain: number) {
	if (foe.hp <= 0) return;
	foe.hp = Math.max(0, foe.hp - Math.round(damage * (1 + b.loadout.winch * 0.15)));
	foe.flash = 1;
	charge(b, gain);
	b.combo++;
	b.comboTime = 1;
	const sunk = foe.hp === 0;
	b.score += (sunk ? foe.boss ? 500 : 50 : 10) * Math.min(10, b.combo);
	effect(b, sunk ? 'sink' : 'hit', foe, foe.radius);
	if (!sunk) return;
	b.kills++;
	// Long Haul patrols are considerably larger. Supply drops have to last the whole voyage.
	if (!b.chart.waters || b.kills % 4 === 0 || foe.boss) b.loot.push({ x: foe.x, y: foe.y, kind: 'scrap' });
	if (b.kills % (b.chart.waters ? 6 : 5) === 0 || foe.boss) b.loot.push({ x: foe.x, y: foe.y, kind: 'repair' });
	// A carrier can keep launching escorts forever. Retire old debris in long fights.
	while (b.loot.length > 80) {
		const index = b.loot.findIndex(item => item.kind !== 'cargo');
		if (index < 0) break;
		b.loot.splice(index, 1);
	}
};

const steer = function (b: Battle, orders: Orders, dt: number) {
	const { ship } = b;
	const throttle = Math.max(1, Math.hypot(orders.move.x, orders.move.y));
	const x = orders.move.x / throttle;
	const y = orders.move.y / throttle;
	const active = Math.hypot(x, y) > 0.05;
	const heading = active ? Math.atan2(y, x) : ship.angle;
	b.dashTime = Math.max(0, b.dashTime - dt);
	b.boost = Math.min(1, b.boost + dt / 3);
	if (orders.boost && b.boost === 1) {
		b.dashTime = 0.3;
		b.dashHits.clear();
		b.boost = 0;
		b.invincible = 0.48;
		ship.vx = Math.cos(heading) * 27;
		ship.vy = Math.sin(heading) * 27;
		effect(b, 'boost', ship, 2);
	}
	b.dashing = b.dashTime > 0;
	if (!b.dashing) {
		const speed = 10 + b.loadout.engine;
		const response = 1 - Math.exp(-dt * 6);
		ship.vx += (x * speed - ship.vx) * response;
		ship.vy += (y * speed - ship.vy) * response;
	}
	if (active || b.dashing) {
		const direction = b.dashing ? Math.atan2(ship.vy, ship.vx) : heading;
		ship.angle += clamp(wrap(direction - ship.angle), dt * 8);
	}
	navigate(b, ship, dt);
};

const aim = function (b: Battle, stick: Point) {
	const manual = Math.hypot(stick.x, stick.y) > 0.1;
	const direction = manual ? Math.atan2(stick.y, stick.x) : b.aim;
	let best = Infinity;
	b.aim = direction;
	for (const foe of b.foes) {
		const range = distance(foe, b.ship);
		if (range > b.range + 4 + foe.radius) continue;
		const target = bearing(b.ship, foe);
		const angle = Math.abs(wrap(direction - target));
		if (manual && angle > Math.PI / 15) continue;
		const weight = manual ? angle * 100 + range * 0.2 : range - foe.radius;
		if (weight >= best) continue;
		best = weight;
		b.aim = target;
	}
	if (manual || best < Infinity) return;
	const cargo = b.loot.find(item => item.kind === 'cargo');
	if (cargo) b.aim = bearing(b.ship, cargo);
};

// The chain can intercept fire throughout the cast. At full tension it also
// cuts through ships along its length the instant the winch reverses.
const onLine = function ({ ball, ship }: Battle, target: Circle, width: number) {
	const x = ball.x - ship.x;
	const y = ball.y - ship.y;
	const length = x * x + y * y;
	if (!length) return false;
	const t = ((target.x - ship.x) * x + (target.y - ship.y) * y) / length;
	return t > 0 && t < 1 && Math.hypot(target.x - ship.x - t * x, target.y - ship.y - t * y) < target.radius + width;
};

// Use the same line test for a captain's release cue and the actual strike.
export const inStrikeLine = function (b: Battle, foe: Foe) {
	return onLine(b, foe, .8);
};

const strike = function (b: Battle, foe: Foe) {
	const { ball } = b;
	if (foe.hp <= 0 || ball.hits.has(foe.id) || distance(foe, ball) > foe.radius + ball.radius) return;
	ball.hits.add(foe.id);
	const head = b.loadout.head;
	const damage = (ball.state === 'reel' ? 48 * (1 + ball.charge * 0.75) : 32) *
		(head === 'iron' ? 1 : head === 'shock' ? 0.85 : 0.75);
	hit(b, foe, damage, 0.075);
	if (head !== 'shock') return;
	effect(b, 'splash', ball, 4.5);
	for (const neighbor of b.foes) {
		if (neighbor !== foe && distance(neighbor, ball) <= neighbor.radius + 4.5) hit(b, neighbor, damage * 0.65, 0.025);
	}
};

// A tap always completes the outbound stroke. A second press while the line is out
// queues the next cast so a press in the last few frames of a reel isn't lost.
const winch = function (b: Battle, cast: boolean, dt: number) {
	const { ship, ball } = b;
	if (cast && !ball.held) ball.queued = true;
	ball.held = cast;
	if (ball.state === 'ready') {
		ball.x = ship.x;
		ball.y = ship.y;
		if (!ball.queued) return;
		ball.queued = false;
		ball.released = false;
		ball.state = 'cast';
		ball.direction = b.aim;
		ball.distance = 0;
		ball.hits.clear();
		effect(b, 'cast', ship);
	}
	if (!cast) ball.released = true;
	if (ball.state === 'cast') {
		ball.distance = Math.min(b.range, ball.distance + dt * 43);
		ball.x = ship.x + Math.cos(ball.direction) * ball.distance;
		ball.y = ship.y + Math.sin(ball.direction) * ball.distance;
		if (ball.distance >= b.range) ball.state = 'tow';
	} else if (ball.state === 'tow') {
		const length = distance(ball, ship);
		if (length > b.range) {
			ball.x = ship.x + (ball.x - ship.x) * b.range / length;
			ball.y = ship.y + (ball.y - ship.y) * b.range / length;
		}
		if (ball.released) {
			ball.state = 'reel';
			ball.hits.clear();
			effect(b, 'reel', ball, 1 + ball.charge);
			if (ball.charge === 1) {
				for (const foe of b.foes) {
					if (inStrikeLine(b, foe)) hit(b, foe, 68, 0.05);
				}
			}
		} else {
			ball.charge = Math.min(1, ball.charge + dt / 1.2);
		}
	} else {
		const length = distance(ball, ship);
		const travel = dt * (b.loadout.head === 'razor' ? 70 : 50);
		if (length <= travel) {
			ball.state = 'ready';
			ball.x = ship.x;
			ball.y = ship.y;
			ball.charge = 0;
			effect(b, 'dock', ship, 0.6);
			return;
		}
		ball.x += (ship.x - ball.x) * travel / length;
		ball.y += (ship.y - ball.y) * travel / length;
	}
	for (const foe of b.foes) strike(b, foe);
};

const blocked = function (b: Battle, shot: Shot) {
	const { ball } = b;
	if (ball.state === 'ready') return false;
	if (distance(shot, ball) <= shot.radius + ball.radius) return true;
	if (shot.kind === 'mine') return false;
	return onLine(b, shot, shot.kind === 'torpedo' ? 0.7 : 0.55);
};

const hazards = function (b: Battle, dt: number) {
	const targets = b.convoy ? [b.ship, b.convoy] : [b.ship];
	b.shots = b.shots.filter(function (shot) {
		shot.x += shot.vx * dt;
		shot.y += shot.vy * dt;
		if (Math.hypot(shot.x, shot.y) > b.radius + 1) return false;
		if (blocked(b, shot)) {
			charge(b, 0.05);
			b.score += 15;
			effect(b, 'splash', shot, 0.85);
			return false;
		}
		if (b.islands.some(island => distance(island, shot) < island.radius)) {
			effect(b, 'splash', shot, 0.5);
			return false;
		}
		for (const target of targets) {
			if (distance(shot, target) > shot.radius + target.radius) continue;
			hurt(b, target, shot.kind === 'mine' ? 26 : shot.kind === 'torpedo' ? 19 : 12);
			effect(b, 'splash', shot, 1.2);
			return false;
		}
		return true;
	});
	b.warnings = b.warnings.filter(function (warning) {
		warning.progress += dt / 1.7;
		if (warning.progress < 1) return true;
		effect(b, 'splash', warning, warning.radius);
		for (const target of targets) {
			if (distance(target, warning) < warning.radius + target.radius * 0.45) hurt(b, target, 25);
		}
		return false;
	});
};

const collect = function (b: Battle, dt: number) {
	const { ship, ball } = b;
	b.loot = b.loot.filter(function (item) {
		const range = distance(ship, item);
		const hooked = ball.state !== 'ready' && distance(ball, item) < ball.radius + 1.2;
		if (!hooked && range > ship.radius + 1.2) {
			if (item.kind === 'scrap' && range < 7) {
				item.x += (ship.x - item.x) * dt * 7;
				item.y += (ship.y - item.y) * dt * 7;
			}
			return true;
		}
		if (item.kind === 'repair') {
			if (ship.hp === ship.maxHp) return true;
			ship.hp = Math.min(ship.maxHp, ship.hp + 23);
			effect(b, 'repair', item);
		} else {
			if (item.kind === 'scrap') b.scrap++;
			else {
				b.score += 250;
				b.cases++;
				const waters = b.chart.waters;
				if (waters?.trapped) {
					for (let i = -waters.region; i <= waters.region; i++) {
						b.warnings.push({ x: item.x + i * 5, y: item.y, radius: 3.5, progress: 0 });
					}
					effect(b, 'alarm', item);
				}
			}
			effect(b, 'collect', item);
		}
		return false;
	});
};

export const sail = function (b: Battle, orders: Orders, dt: number) {
	b.comboTime = Math.max(0, b.comboTime - dt / 3);
	if (!b.comboTime) b.combo = 0;
	b.invincible = Math.max(0, b.invincible - dt);
	b.convoyGrace = Math.max(0, b.convoyGrace - dt);
	steer(b, orders, dt);
	aim(b, orders.aim);
	winch(b, orders.cast, dt);
	for (const foe of b.foes) {
		if (!b.dashing || b.dashHits.has(foe.id) || distance(foe, b.ship) > b.ship.radius + foe.radius) continue;
		b.dashHits.add(foe.id);
		hit(b, foe, 52, 0.1);
	}
	if (orders.special && b.special >= 1) {
		b.special = 0;
		b.invincible = 1;
		effect(b, 'special', b.ship, 12);
		for (const foe of b.foes) {
			if (distance(b.ship, foe) < 12 + foe.radius) hit(b, foe, 142, 0);
		}
		b.shots = b.shots.filter(shot => distance(shot, b.ship) > 12);
	}
	collect(b, dt);
	hazards(b, dt);
};
