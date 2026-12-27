import {
	ceiling,
	clamp,
	cost,
	cue,
	dashFrames,
	direction,
	distance,
	dt,
	inRay,
	nearest,
	output,
	radius,
	spark,
	stand,
	tau,
	windupFrames,
	type Dash,
	type Foe,
	type Input,
	type Point,
	type Run,
	type Shot,
} from './model';

export const damage = function (s: Run, f: Foe, power: number, impulse = 0) {
	if (f.hp <= 0) return;
	f.hp -= power;
	if (f.hurt <= 0) {
		f.hurt = 0.12;
		s.hits++;
		s.best = Math.max(s.best, s.hits);
		s.chain = 1.35;
		spark(s, f, 'hit', impulse ? 54 : 28);
	}
	if (impulse && !f.boss) {
		f.vx = (Math.sign(f.x - s.p.x) || 1) * impulse;
		f.stun = Math.max(f.stun, 0.21);
		f.tell = f.attack = 0;
		f.timer = 0.4;
	}
	if (f.hp > 0) return;
	cue(s, 'kill');
	s.kills++;
	s.score += (f.boss ? 2000 : 30 * f.level) + Math.min(50, s.hits);
	spark(s, f, 'kill', f.boss ? 200 : f.r * 1.9);
	if (!f.boss) s.drops.push({ x: f.x, y: f.y, value: f.kind === 'brute' ? 3 : 1 });
	if (s.skills.leech && s.p.life > 0 && s.kills % 10 === 0) heal(s, s.skills.leech);
};

const heal = function (s: Run, value: number) {
	if (s.p.life < s.p.max) spark(s, s.p, 'heal', value);
	s.p.life = Math.min(s.p.max, s.p.life + value);
};
export const injure = function (s: Run, at: Point, amount: number) {
	const p = s.p;
	if (p.inv > 0 || p.dash || p.fall || p.down || p.shield) return;
	p.inv = 0.87;
	p.hurt = 0.16;
	p.life = Math.max(0, p.life - Math.round(amount * (s.hard ? 1.35 : 1)));
	p.vx = (Math.sign(p.x - at.x) || 1) * 385;
	p.swing = 0;
	s.shake = 6;
	s.hits = 0;
	spark(s, p, 'blood', 70);
	cue(s, 'hurt');
};

const spend = function (s: Run, amount: number) {
	const p = s.p;
	p.energy = Math.max(0, p.energy - amount * 0.78 ** s.skills.core);
	if (p.energy > 0 || !p.powered) return;
	p.fall = true;
	p.powered = p.flight = false;
	// A break ends the previous full charge. Holding Charge through the
	// landing must be enough to reignite, even with Beam still held.
	p.lock = false;
	delete p.dash;
	p.swing = p.shield = p.beam = p.burn = p.charge = p.queue = 0;
	p.vy = -405;
	p.vx = -p.facing * 255;
	s.shake = 8;
	spark(s, p, 'break', 115);
	cue(s, 'deplete');
};

const crash = function (s: Run) {
	const p = s.p;
	if (p.down) {
		p.down = Math.max(0, p.down - dt);
		return;
	}
	p.vy += 1550 * dt;
	p.y += p.vy * dt;
	p.x += p.vx * dt;
	if (p.y < stand) return;
	p.y = stand;
	p.vx = p.vy = p.jumps = 0;
	p.life = Math.max(0, p.life - 12);
	p.fall = false;
	p.down = 0.5;
	p.inv = 1.7;
	s.shake = 11;
	s.freeze = 0.085;
	spark(s, { x: p.x, y: stand + 48 }, 'impact', 160);
	cue(s, 'crash');
};

const dashThrough = function (s: Run, dash: Dash, end: Point) {
	const p = s.p;
	const hits = p.x === end.x && p.y === end.y ? null : dash.cometHits;
	if (p.turn === p.facing) {
		s.sparks.push({
			kind: 'dash',
			x: p.x,
			y: p.y,
			size: p.facing,
			dashY: dash.direction.y,
			phase: dash.frame / (dashFrames - 1),
			...(hits ? { cometEnd: end } : {}),
			t: 0,
			seed: 0,
		});
	}
	if (s.skills.flame) {
		for (const f of s.foes) if (distance(p, f) < f.r + 68 && !f.hurt) damage(s, f, 40 * output(s), 440);
	}
	// A direct strike can land even if a bolt or Afterimage just hit this foe.
	if (!hits) return;
	const axis = direction(p, end);
	const length = distance(p, end);
	for (const f of s.foes) {
		if (f.hp <= 0 || hits.has(f.id) || !inRay(p, axis, length, f, f.r + 38)) continue;
		hits.add(f.id);
		damage(s, f, 36 * output(s), 520);
		cue(s, 'hit');
		s.shake = Math.max(s.shake, 4);
	}
};

const move = function (s: Run, i: Input) {
	const p = s.p;
	if (i.fly && p.powered && !p.dash) {
		p.flight = !p.flight;
		p.vy = p.flight && p.y === stand ? -330 : p.vy * 0.5;
		cue(s, 'fly');
	}
	if (i.jump && (p.jumps < 2 || p.flight) && !p.dash) {
		if (p.flight) p.jumps = 0;
		p.flight = false;
		p.vy = -690;
		p.jumps++;
		spark(s, { x: p.x, y: p.y + 44 }, 'wind', 78);
		cue(s, 'jump');
	}
	if (i.dash && !p.dodge && p.powered) {
		const d = i.x || i.y ? direction({ x: 0, y: 0 }, i) : { x: p.facing, y: 0 };
		p.facing = Math.sign(d.x) || p.facing;
		const delay = s.skills.comet ? windupFrames : 0;
		p.dash = { direction: d, frame: -delay, cometHits: s.skills.comet ? new Set<number>() : null };
		p.dodge = 0.54;
		p.swing = 0;
		p.inv = Math.max(0.24 + delay * dt, p.inv);
		spend(s, 7);
		if (p.fall) return;
	}
	if (p.dash) {
		if (p.dash.frame < 0) {
			p.vx = p.vy = 0;
			return;
		}
		if (p.dash.frame === 0) {
			const d = p.dash.direction;
			p.vx = d.x * 1280;
			p.vy = d.y * 1280;
			if (-d.y > Math.abs(d.x)) p.flight = true;
			cue(s, 'dash');
		}
	} else {
		const drag = p.y === stand && !p.flight ? 13 : 6;
		const throttle = p.charge ? 0.16 : p.beam ? 0.48 : p.shield ? 0.7 : 1;
		const steer = !p.swing || p.swing < swingTime(p.step) * 0.46 || !p.lunge;
		if (steer && !p.hurt) p.vx += (i.x * 418 * throttle - p.vx) * dt * drag;
		else p.vx *= 0.93;
		if (p.flight) {
			p.vy += (i.y * 405 * throttle - p.vy) * dt * 6;
			if (!i.charge || p.lock || p.energy === 100 || p.swing) spend(s, 3 * dt);
			if (p.fall) return;
		} else p.vy += (p.beam || p.swing || p.charge ? 540 : 1580) * dt;
	}
	if (i.x && !p.swing && !p.dash && !p.beam) p.facing = Math.sign(i.x);
	const end = { x: p.x + p.vx * dt, y: clamp(p.y + p.vy * dt, ceiling, stand) };
	if (p.dash) dashThrough(s, p.dash, end);
	p.x = end.x;
	p.y = end.y;
	p.stride += (Math.abs(p.vx) * dt) / 165;
	if (p.y === ceiling) p.vy = Math.max(0, p.vy);
	if (p.y === stand) {
		p.jumps = 0;
		p.vy = 0;
	}
};

export const weakenShot = function (shot: Shot, strength: number) {
	// A full pulse strips as much damage as one second in the field.
	shot.power = Math.max(1, shot.power - 3 * strength);
};

const powerUp = function (s: Run, held: boolean) {
	const p = s.p;
	if (!held) p.lock = false;
	if (held && !p.lock && p.energy < 100) {
		p.charge += dt;
		p.energy = Math.min(100, p.energy + (34 + 8.5 * s.skills.core) * dt);
		if (!p.powered && p.energy >= 20) {
			p.powered = true;
			spark(s, p, 'ring', 95);
		}
	}
	if (!p.charge) return;
	const end = !held || p.energy >= 100;
	const strength = Math.min(1, p.charge * 2);
	const range = radius(s) * (end ? 1.28 : 1);
	for (const f of s.foes) {
		const dist = distance(f, p);
		if (f.boss || dist > range + f.r) continue;
		const d = direction(p, f);
		const shove = end ? 88 * strength : (100 + 180 * Math.max(0, 1 - dist / range)) * dt;
		f.x += d.x * shove;
		if (f.kind === 'ray' || f.kind === 'archer') f.y += d.y * shove;
		const weak = s.level >= f.level + 2;
		if (end && (weak || s.skills.storm)) damage(s, f, (24 + s.skills.storm * 16) * strength, 160);
		else if (weak) damage(s, f, dt * 20);
	}
	if (end) {
		for (const shot of s.shots) {
			if (shot.enemy && distance(shot, p) <= range) weakenShot(shot, strength);
		}
		if (p.charge > 0.08) {
			spark(s, p, 'ring', range);
			cue(s, 'burst');
			s.shake = 3;
		}
		p.lock = held;
		p.charge = 0;
	}
};

export const swingTime = function (step: number) {
	return step === 3 ? 0.43 : 0.26;
};
const strike = function (s: Run) {
	const p = s.p;
	if (!p.swing && p.queue > 0) {
		const target = nearest(s, p);
		p.step = p.combo && p.step < 3 ? p.step + 1 : 1;
		p.combo = 0.66;
		p.swing = swingTime(p.step);
		p.queue = 0;
		cue(s, 'swing');
		p.lunge = false;
		if (target && distance(p, target) < 195) {
			p.lunge = true;
			const d = direction(p, target);
			p.facing = Math.sign(d.x) || p.facing;
			p.vx = d.x * clamp((distance(p, target) - 52) * 9, 0, 710);
			p.vy = Math.min(p.vy, d.y * 380);
		}
	}
	if (!p.swing) return;
	p.swing = Math.max(0, p.swing - dt);
	const contact = swingTime(p.step) * 0.55;
	if (p.swing > contact || p.swing + dt <= contact) return;
	const finisher = p.step === 3;
	let hit = false;
	const shock = finisher && s.skills.crush;
	if (shock) spark(s, p, 'ring', 225);
	for (const f of s.foes) {
		if (f.hp <= 0 || distance(f, p) > f.r + (shock ? 225 : finisher ? 148 : 108)) continue;
		if (!finisher && (f.x - p.x) * p.facing < -f.r) continue;
		hit = true;
		damage(s, f, (finisher ? 37 : 19) * (1 + 0.35 * s.skills.crush) * output(s), finisher ? 660 : 200);
	}
	if (hit) {
		if (p.powered) p.energy = Math.min(100, p.energy + (finisher ? 8 : 4));
		s.freeze = finisher ? 0.08 : 0.045;
		s.shake = finisher ? 8 : 4;
		cue(s, finisher ? 'heavy' : 'hit');
	}
};

export const player = function (s: Run, i: Input) {
	const p = s.p;
	p.inv = Math.max(0, p.inv - dt);
	p.hurt = Math.max(0, p.hurt - dt);
	p.dodge = Math.max(0, p.dodge - dt);
	if (p.dash) {
		p.dash.frame++;
		if (p.dash.frame >= dashFrames) delete p.dash;
	}
	p.combo = Math.max(0, p.combo - dt);
	p.burn = Math.max(0, p.burn - dt);
	if (p.fall || p.down) return crash(s);
	if (i.burn && !p.burn && p.life > cost(s) && p.powered) {
		p.life -= cost(s);
		p.burn = 4;
		spark(s, p, 'burn', 180);
		cue(s, 'burn');
	}
	move(s, i);
	if (p.fall) return;
	powerUp(s, i.charge && !p.dash && !p.swing);
	const free = !p.dash && !p.charge && !p.swing;
	p.shield = free && p.powered && i.shield ? p.shield + dt : 0;
	p.beam = free && p.powered && !p.shield && i.beam ? p.beam + dt : 0;
	if (p.shield) {
		if (p.shield === dt) cue(s, 'shield');
		spend(s, dt * 17 * 0.7 ** s.skills.guard);
	} else if (p.beam) {
		if (p.beam === dt) cue(s, 'beam');
		spend(s, dt * 25);
	} else {
		p.queue = i.melee ? 0.14 : Math.max(0, p.queue - dt);
		if (p.swing || free) strike(s);
	}
};

export const disc = function (s: Run, n: number) {
	const a = s.elapsed * 5 + (n * tau) / s.skills.orbit;
	return { x: s.p.x + Math.cos(a) * 113, y: s.p.y + Math.sin(a) * 85 };
};
export const support = function (s: Run) {
	const p = s.p;
	if (p.fall || p.down) return;
	p.volley = Math.max(0, p.volley - dt);
	const target = nearest(s, p);
	if (!p.volley && target && !p.charge) {
		for (let n = 0; n <= s.skills.salvo; n++) {
			const a = Math.atan2(target.y - p.y, target.x - p.x) + (n - s.skills.salvo / 2) * 0.48;
			s.shots.push({
				x: p.x,
				y: p.y - 6,
				vx: Math.cos(a) * 660,
				vy: Math.sin(a) * 660,
				power: 11 * output(s),
				enemy: false,
				heat: !!p.burn,
				target,
				life: 1.4,
			});
		}
		p.volley = 0.56;
		cue(s, 'shot');
	}
	for (let n = 0; n < s.skills.orbit; n++) {
		const pos = disc(s, n);
		for (const f of s.foes) if (!f.hurt && distance(f, pos) < f.r + 23) damage(s, f, 14 * output(s));
	}
};
