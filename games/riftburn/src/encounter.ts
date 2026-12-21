import { damage, injure, player, support } from './fight';
import {
	ceiling,
	clamp,
	cue,
	direction,
	distance,
	district,
	dt,
	duration,
	floor,
	stand,
	shieldRadius,
	nearest,
	need,
	offer,
	output,
	random,
	spark,
	viewOffset,
	type Foe,
	type Input,
	type Point,
	type Ray,
	type Run,
} from './model';
import { autoTarget, casting, split, steer, track, turnFoe } from './motion';
import type { Kind } from './foes';

const stats = {
	hound: [34, 24, 153],
	ray: [31, 20, 130],
	archer: [35, 38, 103],
	brute: [52, 83, 94],
	oni: [75, 1100, 115],
	seraph: [72, 1850, 146],
	eclipse: [83, 2800, 170],
} as const;

// Shift the usual flight paths with the fighter, leaving room for the full
// spread of incoming enemies even when she is at the top of the arena.
const airShift = function (s: Run) {
	return clamp(s.p.y - 300, ceiling - 160, 0);
};
const onBridge = function (kind: Kind) {
	return kind === 'hound' || kind === 'brute';
};

export const spawn = function (s: Run, kind: Kind, x: number): Foe {
	const boss = kind === 'oni' || kind === 'seraph' || kind === 'eclipse';
	const [r, hp] = stats[kind];
	const level = 1 + 2 * s.stage + (kind === 'brute' ? 2 : kind === 'archer' ? 1 : boss ? 3 : 0);
	const max = hp * (s.hard ? 1.25 : 1) * (boss ? 1 : 1 + 0.25 * (level - 1));
	const y = onBridge(kind) ? floor - r : airShift(s) + (boss ? 295 : 180 + random(s) * 310);
	const f: Foe = {
		id: ++s.serial,
		kind,
		boss,
		level,
		hp: max,
		max,
		r,
		x,
		y,
		vx: 0,
		vy: 0,
		timer: boss ? 2.6 : 0.4 + random(s),
		stun: 0,
		hurt: 0,
		tell: 0,
		attack: 0,
		direction: { x: 1, y: 0 },
		turn: Math.sign(s.p.x - x) || 1,
		tilt: 0,
		volley: 0,
	};
	s.foes.push(f);
	return f;
};
const waveKind = function (s: Run, high: boolean): Kind {
	const roll = random(s);
	if (!high && roll < 0.12 && s.time > 23) return 'brute';
	if (roll < 0.26 && s.time > 10) return 'archer';
	return high || roll < 0.57 ? 'ray' : 'hound';
};
const waves = function (s: Run) {
	if (!s.boss && s.time >= duration) {
		s.boss = spawn(s, district(s).boss, s.p.x + 540);
		s.spawn = 2.5;
		cue(s, 'boss');
	}
	s.spawn -= dt;
	if (s.spawn > 0) return;
	const tier = Math.floor(Math.min(59, s.time) / 20);
	s.spawn = (s.boss ? 3.6 : 1.35 - tier * 0.14 - s.stage * 0.12) * (s.hard ? 0.8 : 1);
	const side = s.serial === 0 ? 1 : random(s) > 0.5 ? 1 : -1;
	const count = s.boss ? 2 : 2 + tier + s.stage + (s.hard ? 1 : 0);
	const first = s.serial === 0;
	// Above a double jump the bridge slips below the action.
	const high = stand - s.p.y > 300;
	for (let n = 0; n < count; n++) {
		if (s.foes.length >= 48) {
			// A packed bridge before takeoff must not block airborne waves.
			// Retire only as many offscreen ground troops as this wave needs.
			if (!high) break;
			const lift = viewOffset(s).y;
			const index = s.foes.findIndex(function (f) {
				return onBridge(f.kind) && (f.y + lift > 800 || Math.abs(f.x - s.camera) > 798);
			});
			if (index < 0) break;
			s.foes.splice(index, 1);
		}
		const kind = waveKind(s, high);
		const offset = first ? 340 + 136 * n : 720 + n * 48;
		spawn(s, first ? (n === 0 ? 'hound' : 'ray') : kind, s.p.x + side * (n % 3 === 1 ? -1 : 1) * offset);
	}
};

const volley = function (s: Run, f: Foe) {
	// The Iron Maw fires a narrow fan. Sora covers a semicircle in pairs,
	// while Eclipse throws a complete ring with gaps to dash through.
	const spread = f.kind === 'oni' ? 2 : f.kind === 'seraph' ? 4 : f.kind === 'eclipse' ? 8 : 0;
	const step = f.kind === 'eclipse' ? (2 * Math.PI) / 17 : f.kind === 'seraph' ? 0.36 : 0.24;
	for (let n = -spread; n <= spread; n++) {
		const a = Math.atan2(f.direction.y, f.direction.x) + n * step;
		const speed = f.kind === 'oni' ? 380 : f.boss ? 290 : 253;
		if (f.kind === 'seraph' && n % 2 === 0) {
			s.shots.push({
				x: f.x,
				y: f.y,
				power: 9,
				enemy: true,
				life: 4.5,
				target: null,
				vx: Math.cos(a + 0.17) * 190,
				vy: Math.sin(a + 0.17) * 190,
			});
		}
		s.shots.push({
			x: f.x,
			y: f.y,
			power: f.boss ? 10 : 7,
			enemy: true,
			life: 3.6,
			target: null,
			vx: Math.cos(a) * speed,
			vy: Math.sin(a) * speed,
		});
	}
	cue(s, 'enemy');
};

const chase = function (s: Run, f: Foe) {
	const p = s.p;
	const dist = distance(f, p);
	const axis = direction(f, p);
	const speed = stats[f.kind][2] * (s.hard ? 1.2 : 1);
	const sign = Math.sign(p.x - f.x);
	if (f.boss) {
		f.x += clamp(Math.abs(p.x - f.x) - 380, -speed, speed) * sign * dt;
		f.y += (airShift(s) + 295 + 98 * Math.sin(s.time * 1.6) - f.y) * dt * 3;
	} else if (f.kind === 'archer') {
		f.x += axis.x * speed * clamp((dist - 340) / 48, -1, 1) * dt;
		f.y += (airShift(s) + 310 + Math.sin(s.elapsed * 2 + f.id) * 118 - f.y) * dt * 1.2;
	} else if (f.kind === 'ray') {
		f.x += axis.x * speed * dt;
		f.y += (axis.y * speed + 58 * Math.sin(f.id + s.elapsed * 4)) * dt;
	} else f.x += sign * speed * dt;
	f.direction = axis;
	const range = f.boss ? 675 : f.kind === 'archer' ? 530 : f.kind === 'ray' ? 205 : 152;
	if (!f.timer && dist < range) {
		f.tell = dt;
		if (f.boss) cue(s, 'warning');
	}
};

export const bossBeam = function (f: Foe) {
	return f.boss && f.volley % 2 === 0;
};
const actors = function (s: Run) {
	const p = s.p;
	for (const f of s.foes) {
		if (f.hp <= 0) continue;
		f.hurt = Math.max(0, f.hurt - dt);
		f.timer = Math.max(0, f.timer - dt);
		if (Math.abs(f.x - p.x) > 1080) {
			f.x = p.x + Math.sign(p.vx || 1) * 820;
			f.attack = f.tell = 0;
			f.timer = 0.6;
		}
		const ground = onBridge(f.kind);
		const ranged = f.boss || f.kind === 'archer';
		if (f.stun) {
			f.stun = Math.max(0, f.stun - dt);
			f.x += f.vx * dt;
			f.vx *= 0.9;
		} else if (f.attack) {
			f.attack = Math.max(0, f.attack - dt);
			if (!ranged) {
				f.x += (ground ? Math.sign(f.direction.x) : f.direction.x) * 630 * dt;
				if (!ground) f.y += f.direction.y * 630 * dt;
				if (distance(f, p) < f.r + 36) {
					if (p.shield) damage(s, f, 15 * output(s) * 2 ** s.skills.guard, 650);
					else injure(s, f, f.kind === 'brute' ? 15 : 8);
				}
			}
			if (f.attack === 0) {
				f.volley++;
				f.timer = f.boss ? 1.9 : ranged ? 2.15 : 0.65;
				f.tell = 0;
			}
		} else if (f.tell) {
			f.tell = Math.min(1, f.tell + dt / (bossBeam(f) ? 1.28 : ranged || f.kind === 'brute' ? 0.72 : 0.38));
			if (f.tell < 0.65) f.direction = track(f.direction, direction(f, p));
			if (f.tell === 1) {
				f.attack = bossBeam(f) ? 2.55 : ranged ? 0.2 : f.kind === 'ray' ? 0.34 : 0.26;
				if (ranged && !bossBeam(f)) volley(s, f);
			}
		} else chase(s, f);
		if (!ground) f.y = clamp(f.y, ceiling + f.r * 0.4, floor - f.r);
		turnFoe(f, p.x);
	}
	// Separate nearby bodies without disturbing committed lunges or boss aim.
	for (const [index, a] of s.foes.entries()) {
		if (a.boss || a.attack) continue;
		for (let k = index + 1; k < s.foes.length; k++) {
			const b = s.foes[k];
			if (!b || b.boss || b.attack || Math.abs(a.y - b.y) > 48) continue;
			const overlap = (a.r + b.r) * 0.83 - Math.abs(a.x - b.x);
			if (overlap < 0) continue;
			const dx = (Math.sign(a.x - b.x) || 1) * overlap * 0.25;
			a.x += dx;
			b.x -= dx;
		}
	}
};

const shots = function (s: Run) {
	const p = s.p;
	for (const b of s.shots) {
		b.life -= dt;
		if (b.target && b.target.hp > 0) {
			const d = direction(b, b.target);
			b.vx += (d.x * 805 - b.vx) * dt * 9;
			b.vy += (d.y * 805 - b.vy) * dt * 9;
		}
		b.x += b.vx * dt;
		b.y += b.vy * dt;
		if (b.enemy) {
			if (p.shield && distance(b, p) < 87) {
				b.enemy = false;
				b.heat = !!p.burn;
				b.target = nearest(s, p);
				b.power = 32 * output(s) * 2 ** s.skills.guard;
				b.vx *= -1.5;
				b.vy *= -1.5;
				b.life = 1.7;
				spark(s, b, 'hit', 32);
				cue(s, 'shield');
			} else if (distance(b, p) < 39) {
				injure(s, b, b.power);
				b.life = 0;
			}
		} else {
			for (const f of s.foes) {
				if (f.hp <= 0 || distance(f, b) > f.r + 10) continue;
				damage(s, f, b.power);
				b.life = 0;
				break;
			}
		}
	}
	s.shots = s.shots.filter(function (b) {
		return b.life > 0;
	});
};

export const inRay = function (origin: Point, axis: Point, reach: number, target: Point, radius: number) {
	const dx = target.x - origin.x;
	const dy = target.y - origin.y;
	const along = clamp(dx * axis.x + dy * axis.y, 0, reach);
	return Math.hypot(dx - along * axis.x, dy - along * axis.y) <= radius;
};
const along = function (a: Point, axis: Point, d: number) {
	return { x: a.x + axis.x * d, y: a.y + axis.y * d };
};
const projection = function (origin: Point, axis: Point, target: Point) {
	return (target.x - origin.x) * axis.x + (target.y - origin.y) * axis.y;
};
const beams = function (s: Run, i: Input) {
	const p = s.p;
	const boss = s.boss;
	const danger = boss && bossBeam(boss) && boss.tell && boss.hp > 0 ? boss : null;
	const firing = danger && danger.attack > 0 ? danger : null;
	const target = danger ?? autoTarget(s);
	p.aimId = p.beam && !i.aim && target ? target.id : 0;
	const shoulder = { x: p.x, y: p.y - 19 };
	const axis = steer(p, i.aim ?? (target ? direction(shoulder, target) : null));
	const fire = p.beam > 0.055 && p.cast === 1;
	const start = fire ? casting(p).palm : shoulder;
	if (!fire) p.forkReach = 0;
	const power = output(s);
	const width = 10 + power * 6;
	let length = 1350;
	let clash = false;
	if (firing) {
		const muzzle = along(firing, firing.direction, 65);
		const reach = projection(start, axis, muzzle);
		const enemyReach = projection(muzzle, firing.direction, start);
		clash =
			fire &&
			reach > 0 &&
			enemyReach > 0 &&
			inRay(start, axis, length, muzzle, 68) &&
			inRay(muzzle, firing.direction, 1500, start, 68) &&
			inRay(firing, firing.direction, 1500, p, 68);
		let end = along(firing, firing.direction, 1500);
		if (clash) {
			p.forkReach = 0;
			if (!s.clash) {
				s.clash = 0.5;
				cue(s, 'clash');
			}
			s.clash += dt * (power - 2.17 - s.stage * 0.41) * 0.62;
			// Advance the contact zone along both original headings. The two
			// tips stay inside its halo without pulling either beam off aim.
			const progress = clamp(s.clash, 0, 1);
			length = reach * progress;
			end = along(muzzle, firing.direction, enemyReach * (1 - progress));
			if (s.clash >= 1 || s.clash <= 0 || firing.attack <= dt) {
				if (s.clash >= 0.5) damage(s, firing, firing.max * 0.38);
				else injure(s, firing, 19);
				spark(s, end, 'break', 160);
				s.shake = 11;
				s.freeze = 0.1;
				firing.attack = dt;
				cue(s, 'break');
			}
		} else if (inRay(firing, firing.direction, 1500, p, p.shield ? shieldRadius : 53)) {
			if (p.shield) {
				const depth = projection(muzzle, firing.direction, p);
				const offset = distance(p, along(muzzle, firing.direction, depth));
				const entry = depth - Math.sqrt(Math.max(0, shieldRadius ** 2 - offset ** 2));
				end = along(muzzle, firing.direction, Math.max(0, entry));
			} else injure(s, firing, 14);
		}
		s.rays.push({ ...muzzle, end, width: 24, enemy: true });
	}
	if (!clash) s.clash = 0;
	if (!fire) return;
	s.rays.push({ ...start, end: along(start, axis, length), width, enemy: false });
	let primary: Foe | null = null;
	const reach = distance(shoulder, start);
	const arm = direction(shoulder, start);
	for (const f of s.foes) {
		if (f.hp <= 0 || (f === firing && clash)) continue;
		const forward = projection(shoulder, axis, f);
		// Preserve point-blank hits in the short span from shoulder to palm.
		if (forward >= 0 && (inRay(start, axis, length, f, f.r + width) || inRay(shoulder, arm, reach, f, f.r + width))) {
			if (!primary || distance(f, shoulder) < distance(primary, shoulder)) primary = f;
			damage(s, f, 58 * power * dt);
		}
	}
	const exclude = i.aim ? (primary ?? target) : target;
	const fork = s.skills.prism && !clash && exclude ? nearest(s, p, exclude) : null;
	if (!fork) p.forkReach = 0;
	else {
		const branch = split(p, start, fork);
		if (!branch) return;
		const spread = width * 0.55;
		s.rays.push({ ...start, end: along(start, branch, p.forkReach), width: spread, enemy: false, fork: true });
		if (inRay(start, branch, p.forkReach, fork, fork.r + spread)) damage(s, fork, 32 * power * dt);
	}
};

// The last visible segment dissipates where it stopped. Its afterglow is
// visual only and never participates in damage or a clash.
const fadeRays = function (s: Run, previous: Ray[], delta: number) {
	s.trails = s.trails.filter(function (trail) {
		trail.life -= delta * 12;
		return trail.life > 0;
	});
	for (const ray of previous) {
		const next = s.rays.find(function (v) {
			return v.enemy === ray.enemy && v.fork === ray.fork;
		});
		if (next) {
			next.intensity = Math.min(1, (ray.intensity ?? 0.54) + 0.23);
			const width = ray.visualWidth ?? ray.width;
			next.visualWidth = width + (next.width - width) * 0.36;
		} else s.trails.push({ ray, heat: s.p.heat, life: 0.8 });
	}
};

const collect = function (s: Run) {
	s.drops = s.drops.filter(function (drop) {
		const d = distance(drop, s.p);
		if (d < 38) {
			s.xp += drop.value;
			cue(s, 'pickup');
			return false;
		}
		const speed = d < 230 || s.p.charge ? 900 : 490;
		const dir = direction(drop, s.p);
		drop.x += dir.x * speed * dt;
		drop.y += dir.y * speed * dt;
		return true;
	});
};

export const tick = function (s: Run, i: Input) {
	if (s.state !== 'fight') return;
	if (s.freeze > 0) {
		s.freeze = Math.max(0, s.freeze - dt);
		return;
	}
	s.time += dt;
	s.elapsed += dt;
	s.shake = Math.max(0, s.shake - 32 * dt);
	s.chain = Math.max(0, s.chain - dt);
	if (!s.chain) s.hits = 0;
	s.sparks = s.sparks.filter(function (v) {
		v.t += dt;
		return v.t < (v.kind === 'dash' ? 0.14 : v.kind === 'heal' ? 0.85 : 0.4);
	});
	waves(s);
	player(s, i);
	actors(s);
	support(s);
	shots(s);
	const previous = s.rays;
	s.rays = [];
	beams(s, i);
	fadeRays(s, previous, dt);
	collect(s);
	s.foes = s.foes.filter(function (f) {
		return f.hp > 0;
	});
	s.camera += (s.p.x + clamp(s.p.vx * 0.25, -95, 95) - s.camera) * dt * 6;
	if (s.p.life <= 0) s.state = 'lost';
	else if (s.boss && s.boss.hp <= 0 && !s.p.fall) {
		s.state = s.stage === 2 ? 'won' : 'clear';
		s.score += Math.round(s.p.life * 10);
	} else if (s.xp >= need(s) && !s.clash && !s.p.fall && !s.p.down) offer(s);
};

// Finish a decisive hit without rolling any more attacks or changing the result.
export const settle = function (s: Run, delta: number) {
	const p = s.p;
	if (s.state === 'lost' && p.life === 0 && !p.fall && !p.down) {
		p.vy = -220;
		p.fall = true;
	}
	if (p.fall) {
		// A high-altitude defeat still needs to land during the 0.76s outro.
		p.vy += (2890 + 5 * Math.max(0, stand - p.y - 400)) * delta;
		p.y = Math.min(stand, p.y + p.vy * delta);
		if (p.y === stand) {
			p.fall = false;
			p.down = 0.5;
			spark(s, { x: p.x, y: stand + 48 }, 'impact', 118);
			cue(s, 'crash');
		}
	}
	p.vx = p.beam = p.charge = p.burn = p.swing = p.dash = p.shield = 0;
	s.shake = Math.max(0, s.shake - 36 * delta);
	s.clash = 0;
	const previous = s.rays;
	s.rays = [];
	fadeRays(s, previous, delta);
	steer(p, null);
	s.shots = [];
	s.sparks = s.sparks.filter(function (v) {
		v.t += delta;
		return v.t < (v.kind === 'dash' ? 0.14 : 0.4);
	});
	for (const f of s.foes) f.hurt = Math.max(0, f.hurt - delta);
};
