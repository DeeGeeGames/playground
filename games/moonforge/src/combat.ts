import { contact } from './slashes';
import type { Cue } from './audio';
import type { Kind } from './monsters';

export type Stage = 'training' | 'woods' | 'bridge' | 'castle';
export interface Outfit {
	readonly cloth: 'red' | 'teal';
	readonly armor: 'silver' | 'gold';
}

export const names = {
	training: 'Training yard', woods: 'Whisperwood', bridge: 'Starfall Bridge', castle: 'Moonrise Keep',
};
export const road = ['woods', 'bridge', 'castle'] as const;
const waves: Record<Stage, readonly (readonly Kind[])[]> = {
	training: [['dummy']],
	woods: [['slime', 'slime'], ['wolf', 'slime'], ['wolf', 'wolf', 'slime']],
	bridge: [['witch', 'slime'], ['wolf', 'witch'], ['wolf', 'slime', 'witch']],
	castle: [['king']],
};

const stats = {
	dummy: { hp: 1, range: 58, speed: 0, wind: 1.25 },
	slime: { hp: 6, range: 38, speed: 36, wind: .82 },
	wolf: { hp: 9, range: 62, speed: 78, wind: .65 },
	witch: { hp: 7, range: 175, speed: 48, wind: 1 },
	king: { hp: 54, range: 85, speed: 54, wind: .86 },
};
const clamp = function(x: number) { return Math.min(452, Math.max(28, x)); };
const decay = function(time: number, dt: number) { return Math.max(0, time - dt); };
const distance = function(a: number, b: number) { return Math.abs(a - b); };

const createEnemy = function(kind: Kind, x: number, delay: number, eclipse: boolean) {
	const hp = stats[kind].hp + (eclipse && kind !== 'dummy' ? kind === 'king' ? 16 : 2 : 0);
	return {
		kind, x, delay, hp, max: hp, facing: 1, move: 0, wind: 0, strike: 0, stun: 0,
		hurt: 0, dead: 0, recovery: 0, turns: 0, casting: false, knock: 0, rage: false, warned: false,
	};
};
export type Enemy = ReturnType<typeof createEnemy>;
interface Orb { x: number; speed: number; source: Enemy; returned: boolean; warned: boolean }
export interface Effect {
	cue: Cue;
	x: number;
	y: number;
	text: string;
}
export interface Controls {
	move: number;
	attack: boolean;
	guard: boolean;
}

// One clock for the sword, contact, hit stop and enemy tells. Positions use the
// 480-pixel stage shared by all four scenes.
export class Battle {
	readonly stage: Stage;
	readonly outfit: Outfit;
	readonly eclipse: boolean;
	readonly maximum: number;
	readonly duration: number;
	readonly parryWindow: number;
	readonly rounds: readonly (readonly Kind[])[];
	readonly effects: Effect[] = [];
	wave = 0;
	timer = 0;
	lesson = 0;
	enemies: Enemy[] = [];
	orbs: Orb[] = [];
	x = 105;
	facing = 1;
	move = 0;
	hp: number;
	shields = 2;
	guarding = false;
	guardAge = 0;
	guardLock = 0;
	counter = 0;
	swing = 0;
	combo = 0;
	chain = 0;
	hurt = 0;
	invincible = 0;
	dead = 0;
	clear = 0;
	parries = 0;
	kills = 0;
	stop = 0;
	private refill = 0;
	private knock = 0;
	private stride = 0;
	private interlude = 0;
	private blockHeld = false;
	private raise = 0;
	private timed = false;
	private buffer = 0;

	constructor(stage: Stage, outfit: Outfit, eclipse: boolean, hearts = Infinity) {
		this.stage = stage;
		this.outfit = outfit;
		this.eclipse = eclipse && stage !== 'training';
		this.rounds = waves[stage];
		this.maximum = outfit.armor === 'silver' ? 7 : 5;
		this.hp = Math.min(this.maximum, hearts);
		this.duration = outfit.armor === 'silver' ? .46 : .36;
		this.parryWindow = outfit.cloth === 'teal' ? .37 : .26;
		this.spawn();
	}

	private spawn() {
		const pack = this.rounds[this.wave] ?? [];
		const forward = this.x > 240 ? -1 : 1;
		const edge = forward > 0 ? 450 : 30;
		this.enemies = pack.map((kind, index) => {
			const flank = index === 1 && this.wave !== 0 && distance(this.x, 480 - edge) > 90;
			const x = kind === 'dummy' ? 286 : kind === 'king' ? 378 : flank ? 480 - edge : edge - forward * (pack.length - 1 - index) * 52;
			const enemy = createEnemy(kind, x, index * .45, this.eclipse);
			enemy.facing = Math.sign(this.x - x);
			return enemy;
		});
		if (this.stage === 'castle') this.emit('boss', 378, 115, 'The Hollow King');
	}

	private emit(cue: Cue, x: number, y = 178, text = '') {
		this.effects.push({ cue, x, y, text });
	}

	gold(enemy: Enemy) {
		if (!enemy.wind && (!enemy.strike || enemy.strike >= .18)) return false;
		const impact = (enemy.kind === 'king' ? .65 : .52) * (.18 - enemy.strike);
		const cast = enemy.casting ? Math.max(0, distance(this.x, enemy.x) - 29) / this.orbSpeed(enemy) : 0;
		const remaining = enemy.wind ? (1 - enemy.wind) * this.windTime(enemy) : 0;
		return remaining + impact + cast <= this.parryWindow;
	}

	private orbSpeed(enemy: Enemy) {
		return enemy.kind === 'king' ? 174 : 139;
	}

	orbGold(orb: Orb) {
		return !orb.returned && distance(orb.x, this.x) <= Math.abs(orb.speed) * this.parryWindow + 14;
	}

	private windTime(enemy: Enemy) {
		const base = enemy.casting ? 1 : stats[enemy.kind].wind;
		return base * (enemy.rage ? .75 : 1) * (this.eclipse ? .84 : 1);
	}

	private hit(enemy: Enemy, amount: number, counter: boolean) {
		if (enemy.dead) return;
		const dummy = enemy.kind === 'dummy';
		if (dummy && this.lesson === 1) {
			this.lesson = 2;
			enemy.recovery = .8;
		}
		if (!dummy || this.lesson === 4) enemy.hp = Math.max(0, enemy.hp - amount);
		enemy.hurt = .15;
		if (!dummy && enemy.kind !== 'king') enemy.knock = -enemy.facing * (counter ? 120 : 38);
		if (!enemy.hp) {
			enemy.dead = .001;
			enemy.wind = 0;
			enemy.strike = 0;
			this.kills++;
			this.emit('kill', enemy.x);
		} else if (counter) {
			enemy.wind = 0;
			enemy.strike = 0;
			enemy.stun = enemy.kind === 'king' ? .78 : .95;
			enemy.recovery = .22;
		}
		if (!counter) {
			this.stop = this.combo === 2 ? .078 : .045;
			this.emit('hit', enemy.x, 177, !dummy && amount >= 3 ? String(amount) : '');
		}
	}

	get parrying() {
		return this.guarding && this.timed && this.guardAge <= this.parryWindow + .025;
	}

	private defend(enemy: Enemy, orb?: Orb) {
		if (this.invincible || this.dead) return;
		const dummy = enemy.kind === 'dummy';
		const dir = orb ? -Math.sign(orb.speed) : Math.sign(enemy.x - this.x);
		this.facing = dir;
		if (this.parrying) {
			this.shields = 2;
			this.counter = .42;
			this.invincible = .36;
			this.stop = .09;
			this.parries++;
			this.guardLock = 0;
			this.emit('parry', this.x + dir * 22, 157, orb ? 'Reflected!' : 'Riposte!');
			if (dummy) this.lesson = 4;
			if (orb) {
				orb.returned = true;
				orb.speed = dir * 280;
			} else {
				this.hit(enemy, 5, true);
			}
			return;
		}
		if (this.guarding && (this.shields || dummy)) {
			this.shields = dummy ? 2 : this.shields - 1;
			this.invincible = .22;
			this.refill = 1.8;
			const block = this.shields ? 'Block' : 'Shield spent!';
			const lesson = this.timed ? 'Release first!' : 'Wait for reset!';
			this.emit('guard', this.x + dir * 22, 158, dummy && this.lesson === 3 ? lesson : block);
			if (dummy) this.lesson = 3;
			return;
		}
		this.hurt = .33;
		this.invincible = .94;
		this.knock = dummy ? 0 : -dir * 165;
		this.swing = 0;
		this.chain = 0;
		this.stop = .095;
		if (!dummy) {
			this.hp = Math.max(0, this.hp - (enemy.kind === 'king' && !orb ? 2 : 1));
		}
		const lesson = this.lesson < 3 ? 'Hold guard!' : !this.guardLock ? 'Tap on gold!' : this.timed ? 'Too early!' : 'One tap!';
		this.emit('hurt', this.x, 161, dummy ? lesson : this.guarding ? 'Guard broken' : '');
		if (!this.hp) this.dead = .001;
	}

	private hero(dt: number, input: Controls) {
		this.hurt = decay(this.hurt, dt);
		this.counter = decay(this.counter, dt);
		this.invincible = decay(this.invincible, dt);
		this.guardLock = decay(this.guardLock, dt);
		this.chain = decay(this.chain, dt);
		this.buffer = input.attack ? .12 : decay(this.buffer, dt);
		if (input.guard && !this.blockHeld) {
			this.timed = !this.guardLock;
			this.guardLock = .75;
			this.guardAge = 0;
			this.raise = this.timed ? this.parryWindow + .026 : .12;
		}
		this.blockHeld = input.guard;
		this.guardAge += dt;
		this.raise = decay(this.raise, dt);
		this.guarding = (input.guard || this.raise > 0) && !this.hurt;
		if (this.guarding) {
			this.swing = 0;
			this.buffer = 0;
		} else if (this.shields < 2) {
			this.refill -= dt;
			if (this.refill <= 0) {
				this.shields++;
				this.refill = 1.8;
			}
		}
		const living = this.enemies.filter(e => !e.dead && !e.delay);
		const nearest = living.sort((a, b) => distance(this.x, a.x) - distance(this.x, b.x))[0];
		if (!this.swing) {
			if (nearest && (distance(this.x, nearest.x) < 95 || !input.move)) this.facing = Math.sign(nearest.x - this.x);
			else if (input.move) this.facing = Math.sign(input.move);
		}
		if (this.buffer && !this.hurt && !this.guarding && !this.swing) {
			this.combo = this.chain ? (this.combo + 1) % 3 : 0;
			this.swing = .001;
			this.buffer = 0;
			this.emit('swing', this.x);
		}
		const speed = this.outfit.armor === 'gold' ? 136 : 109;
		this.move = this.hurt ? 0 : input.move * (this.guarding ? .44 : this.swing ? .62 : 1);
		const before = this.x;
		const limit = this.stage === 'training' && this.lesson >= 1 ? 234 : 28;
		this.x = Math.max(limit, clamp(this.x + (this.move * speed + this.knock) * dt));
		this.knock *= Math.exp(-8 * dt);
		for (const enemy of living) {
			const gap = enemy.kind === 'king' ? 40 : 26;
			if (distance(enemy.x, this.x) < gap) {
				this.x = clamp(enemy.x + Math.sign(before - enemy.x) * gap);
			}
		}
		if (this.x === before) this.move = 0;
		if (this.move) this.stride += Math.abs(this.x - before);
		if (this.stride > 30) {
			this.emit('step', this.x, 201);
			this.stride = 0;
		}
		if (this.stage === 'training' && !this.lesson && this.x >= 234) this.lesson = 1;
		if (!this.swing) return;
		const prev = this.swing;
		this.swing += dt / this.duration;
		if (prev < contact && this.swing >= contact) {
			const damage = this.combo === 2 ? this.outfit.cloth === 'red' ? 4 : 3 : 2;
			for (const e of living) {
				const gap = (e.x - this.x) * this.facing;
				if ((e.kind !== 'dummy' || this.lesson > 0) && gap > 0 && gap <= 62 + (e.kind === 'king' ? 16 : 7)) this.hit(e, damage, false);
			}
		}
		if (this.swing >= 1) {
			this.swing = 0;
			this.chain = .43;
		}
	}

	private enemy(e: Enemy, dt: number) {
		e.move = 0;
		if (e.dead) {
			e.dead = Math.min(1, e.dead + dt * 1.8);
			return;
		}
		e.hurt = decay(e.hurt, dt);
		e.x = clamp(e.x + e.knock * dt);
		e.knock *= Math.exp(-10 * dt);
		if (e.delay || e.stun) {
			e.delay = decay(e.delay, dt);
			e.stun = decay(e.stun, dt);
			return;
		}
		const { range, speed } = stats[e.kind];
		const gap = distance(e.x, this.x);
		const king = e.kind === 'king';
		if (e.strike) {
			const before = e.strike;
			e.strike += dt / (king ? .65 : .52);
			if (before < .18 && e.strike >= .18) {
				if (e.casting) {
					this.orbs.push({ x: e.x + e.facing * 15, speed: e.facing * this.orbSpeed(e), source: e, returned: false, warned: e.warned });
					this.emit('shot', e.x);
				} else if (gap <= range + 10) this.defend(e);
				else this.emit('swing', e.x);
			}
			if (e.strike >= 1) {
				e.strike = 0;
				e.recovery = e.rage ? .12 : king ? .28 : .48;
			}
			return;
		}
		if (e.wind) {
			e.wind += dt / this.windTime(e);
			if (e.wind >= 1) {
				e.wind = 0;
				e.strike = .001;
			}
			return;
		}
		if (e.recovery) {
			e.recovery = decay(e.recovery, dt);
			return;
		}
		if (king && !e.rage && e.hp <= e.max / 2) {
			e.rage = true;
			e.recovery = .58;
			e.turns = 2;
			this.emit('boss', e.x, 112, 'Fury!');
			return;
		}
		e.facing = Math.sign(this.x - e.x);
		const cast = e.kind === 'witch' || (king && e.turns % 3 === 2);
		if (gap > range - 5 && !(cast && king)) {
			e.move = 1;
			const pace = speed * (this.eclipse ? 1.22 : 1) * (e.rage ? 1.36 : 1);
			const free = this.enemies.every(other => other === e || other.dead || other.delay ||
				(other.x - e.x) * e.facing < 0 || distance(other.x, e.x) >= 40);
			if (free) e.x += e.facing * pace * dt;
			else e.move = 0;
		} else if (e.kind !== 'dummy' || this.lesson >= 2) {
			e.casting = cast;
			e.warned = false;
			e.wind = .001;
			e.turns++;
		}
	}

	private projectiles(dt: number) {
		this.orbs = this.orbs.filter(orb => {
			orb.x += orb.speed * dt;
			if (!orb.warned && this.orbGold(orb)) {
				this.emit('warn', orb.x);
				orb.warned = true;
			}
			if (orb.returned) {
				const target = this.enemies.find(e => !e.dead && !e.delay && distance(orb.x, e.x) < 20);
				if (target) {
					this.hit(target, 6, true);
					this.emit('hit', target.x);
					return false;
				}
			} else if (distance(this.x, orb.x) <= 14) {
				this.defend(orb.source, orb);
				return orb.returned;
			}
			return orb.x >= 0 && orb.x <= 480;
		});
	}

	step(dt: number, input: Controls) {
		if (this.stop) {
			this.stop = decay(this.stop, dt);
			return;
		}
		this.timer += dt;
		if (this.dead) {
			this.dead += dt;
			return;
		}
		if (this.clear) {
			this.clear += dt;
			if (this.stage === 'castle' && this.clear > .45) {
				this.move = Math.min(1, distance(this.x, 240) / 9);
				if (this.move > .02) {
					this.facing = Math.sign(240 - this.x);
					this.x += this.facing * this.move * dt * 122;
				} else this.move = 0;
			}
			return;
		}
		this.hero(dt, input);
		for (const enemy of this.enemies) {
			this.enemy(enemy, dt);
			if (!enemy.warned && this.gold(enemy)) {
				this.emit('warn', enemy.x);
				enemy.warned = true;
			}
		}
		if (this.enemies.some(e => !e.dead)) this.projectiles(dt);
		if (this.enemies.every(e => e.dead)) {
			this.orbs = [];
			this.interlude += dt;
			if (this.interlude > .85) {
				if (this.wave + 1 < this.rounds.length) {
					this.wave++;
					this.spawn();
					this.interlude = 0;
				} else {
					this.clear = .001;
					this.move = this.swing = 0;
					this.guarding = false;
					this.emit('clear', this.x, 150);
				}
			}
		}
	}
}
