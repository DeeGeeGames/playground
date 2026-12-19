import { Vector3, MathUtils } from 'three';
import { chapter, type Attack, type Gift } from './chronicle';
import { coast, contain, intent, newFlight, replenish, spend, STEP, stepFlight, type Intent } from './flight';
import type { Cue } from './audio';

export interface Shot {
	origin: Vector3;
	velocity: Vector3;
	age: number;
	wave: boolean;
}
type Phase = 'drift' | 'tell' | 'rush' | 'ray' | 'broken' | 'clash' | 'impact';
export type Mode = 'story' | 'rematch' | 'ascent' | 'training';
const opening: { phase: Phase; attack: Attack } = { phase: 'drift', attack: 'salvo' };
export const duel = function (stage: number, mode: Mode, gifts: Gift[], difficulty: number) {
	const max = (230 + stage * 50) * (difficulty === 0 ? 0.8 : 1);
	return {
		stage, mode, gifts, difficulty, hero: newFlight(), foe: new Vector3(0, 0, -12),
		life: 100, hp: max, max, armor: 100, second: false, fury: false,
		...opening, clock: 1.8, duration: 1.8,
		target: new Vector3(), travel: new Vector3(), shots: new Array<Shot>(),
		time: 0, turn: 0, hit: 0, safe: 0, flash: 0, cooldown: 0, combo: 0, chain: 0, lesson: 0,
		firing: false, charging: false, excess: 0, surge: 0, resist: 0, burn: 0, beamTime: 0,
		front: 0, speed: 0, rival: 0, peak: 1, clashes: 0, dodges: 0, impactWon: false,
		air: 0, rams: 0, finishers: 0, sacrificed: false, reversal: false,
		notice: '', noticeTime: 0, freeze: 0, shake: 0,
	};
};
export type Duel = ReturnType<typeof duel>;
export const trialCompleted = function (d: Duel) {
	return [d.rams >= 3, d.air >= 12, d.dodges >= 2, d.finishers >= 2, d.reversal][d.stage] ?? false;
};
type Sound = (c: Cue) => void;
export const power = function (d: Duel) {
	return Math.min(1, d.hero.energy / 18) + d.excess;
};
export const drain = function (d: Duel) {
	return (d.excess + 5.15 * d.excess ** 4) * (d.gifts.includes('still') ? 0.5 : 1);
};
const announce = function (d: Duel, text: string, time = 1.1) {
	d.notice = text;
	d.noticeTime = time;
};
const phase = function (d: Duel, state: Phase, duration: number) {
	d.phase = state;
	d.clock = d.duration = duration;
};
const shock = function (d: Duel, amount: number) {
	d.shake = Math.max(d.shake, amount);
	d.freeze = Math.max(d.freeze, amount * 0.095);
};
const pay = function (d: Duel, amount: number, sound: Sound) {
	d.life = Math.max(0, d.life - amount);
	if (!d.life && d.gifts.includes('heart') && !d.second) {
		d.second = true;
		d.life = 25;
		d.excess = 0;
		d.safe = 1.5;
		announce(d, 'Second heart');
		sound('surge');
	}
	if (d.mode === 'training') d.life = Math.max(50, d.life);
};
const hurt = function (d: Duel, damage: number, sound: Sound, locked = false) {
	const f = d.hero;
	if (!locked && d.safe) return;
	if (!locked && (f.quick || f.lateral)) {
		d.dodges++;
		d.safe = 0.45;
		replenish(f, 26);
		if (d.gifts.includes('ember')) d.life = Math.min(100, d.life + 5);
		announce(d, 'Perfect dodge  +26');
		sound('dodge');
		return;
	}
	const factor = d.difficulty === 0 ? 0.55 : d.difficulty === 2 ? 1.38 : 1;
	d.hit = 0.31;
	d.safe = 0.72;
	d.chain = d.combo = 0;
	coast(f);
	f.velocity.copy(f.position).sub(d.foe).normalize().multiplyScalar(43);
	pay(d, damage * factor, sound);
	shock(d, 0.63);
	sound('hurt');
};
const breakGuard = function (d: Duel, sound: Sound) {
	phase(d, 'broken', 2.3);
	d.armor = 0;
	announce(d, 'Guard broken');
	sound('break');
	shock(d, 0.65);
};
const damage = function (d: Duel, amount: number, pressure: number, sound: Sound) {
	if (d.mode === 'training') return;
	const broken = d.phase === 'broken';
	d.hp = Math.max(d.clashes ? 0 : 1, d.hp - amount * (broken ? d.gifts.includes('flare') ? 1.4 : 1 : 0.38));
	if (broken) return;
	d.armor = Math.max(0, d.armor - pressure);
	if (!d.armor && !(d.phase === 'tell' && d.attack === 'sun')) breakGuard(d, sound);
};

// Reserve powers the safe beam. Sustained resistance unlocks a second wind,
// while the cost of extending it rises steeply, even after releasing focus.
const exert = function (d: Duel, input: Intent, sound: Sound, clash: boolean) {
	const pushing = input.focus && (clash || d.firing);
	if (input.burn && !d.burn && (clash || d.firing)) {
		if (clash && d.front < 0) d.sacrificed = true;
		d.excess += 0.72;
		d.burn = 0.85;
		pay(d, 12, sound);
		sound('sacrifice');
		shock(d, 0.45);
	}
	if (clash && pushing && d.speed < 0 && power(d) < d.rival && d.hero.energy >= 18 && !d.surge) {
		d.resist += STEP;
		if (d.resist > 0.68) {
			d.surge = 1.15;
			d.resist = 0;
			announce(d, 'Second wind');
			sound('surge');
			shock(d, 0.4);
		}
	} else d.resist = 0;
	if (pushing) d.excess = Math.min(2, d.excess + (d.surge ? 1.36 : 0.27) * STEP / (1 + 0.65 * d.excess));
	else if (!d.burn) d.excess = Math.max(0, d.excess - STEP * (clash ? 0.43 : 1.2));
	pay(d, drain(d) * STEP, sound);
	d.peak = Math.max(d.peak, power(d));
};
const clashStep = function (d: Duel, input: Intent, sound: Sound) {
	const elapsed = d.duration - d.clock;
	d.rival = 1.25 + d.stage * 0.061 + (d.fury ? 0.11 : 0) + (d.difficulty - 1) * 0.09;
	if (d.fury && d.front > 0.33) d.rival += 0.14;
	if (elapsed > 4.2) d.rival *= Math.max(0.35, 1 - (elapsed - 4.2) * 0.45);
	exert(d, input, sound, true);
	spend(d.hero, STEP * (7 + 2.5 * power(d)));
	if (elapsed < 0.28) return;
	d.speed += ((power(d) - d.rival) * 1.13 - d.speed) * 4.5 * STEP;
	d.front += d.speed * STEP;
	if (Math.abs(d.front) < 1 && d.clock > 0 && d.life > 0) return;
	d.impactWon = d.front > 0 && d.life > 0;
	d.front = d.impactWon ? 1 : -1;
	d.firing = false;
	d.burn = d.surge = d.excess = 0;
	phase(d, 'impact', 0.96);
	if (d.impactWon) {
		if (d.sacrificed) d.reversal = true;
		d.clashes++;
		d.hp = Math.max(0, d.hp - 64);
		announce(d, 'Breakthrough');
	} else {
		hurt(d, 27, sound, true);
		announce(d, 'Overpowered');
	}
	sound('impact');
	shock(d, 1);
};
const startClash = function (d: Duel, sound: Sound) {
	const f = d.hero;
	coast(f);
	f.velocity.setScalar(0);
	f.quick = f.lateral = 0;
	d.front = d.speed = d.resist = d.noticeTime = 0;
	d.sacrificed = false;
	d.shots.length = 0;
	d.rival = 1.25;
	phase(d, 'clash', 7);
	sound('clash');
	shock(d, 0.46);
};

const shoot = function (d: Duel, sound: Sound) {
	const wave = d.attack === 'tide';
	const spread = wave ? 0 : d.stage > 0 && d.fury ? 3 : 2;
	for (let i = -spread; i <= spread; i++) {
		const origin = d.foe.clone();
		const velocity = d.target.clone().sub(origin).normalize().applyAxisAngle(new Vector3(0, 1, 0), i * 0.17);
		if (wave) origin.y = 0;
		d.shots.push({ origin, velocity: velocity.multiplyScalar(37 + d.stage * 3), age: 0, wave });
	}
	sound('volley');
};
const stepShots = function (d: Duel, sound: Sound) {
	const pos = d.hero.position;
	d.shots = d.shots.filter(function (s) {
		s.age += STEP;
		if (s.wave) {
			const radius = s.age * 35;
			if (Math.abs(Math.hypot(s.origin.x - pos.x, s.origin.z - pos.z) - radius) < 1.6 && pos.y < 2.6) {
				hurt(d, 13, sound);
				return false;
			}
			return radius < 150;
		}
		s.origin.addScaledVector(s.velocity, STEP);
		if (s.origin.distanceTo(pos) < 1.65 || (d.hero.quick && s.origin.distanceTo(d.hero.dodgeFrom) < 1.65)) {
			hurt(d, 9, sound);
			return false;
		}
		return s.age < 4 && s.origin.y > -1.2;
	});
};
const tell = function (d: Duel, attack: Attack, sound: Sound) {
	d.attack = attack;
	const tempo = 1.08 - 0.13 * d.difficulty - (d.fury ? 0.1 : 0);
	const duration = attack === 'sun' ? 2.4 : attack === 'rush' ? 0.97 : attack === 'lance' ? 1.4 : 1.15;
	phase(d, 'tell', attack === 'sun' ? duration : duration * tempo);
	d.target.copy(d.hero.position);
	sound('warning');
};
const drift = function (d: Duel, duration = 1.55) {
	phase(d, 'drift', duration * (1.2 - 0.17 * d.difficulty - (d.fury ? 0.26 : 0)));
};
const enemy = function (d: Duel, sound: Sound) {
	const { hero: f, foe, attack } = d;
	const offset = f.position.clone().sub(foe);
	const distance = offset.length();
	if (d.phase === 'drift') {
		if ((!d.fury && d.hp < d.max * 0.5) || (d.hp === 1 && !d.clashes)) {
			d.fury = true;
			d.turn = 0;
			announce(d, chapter(d.stage).name + ' awakens', 1.5);
			sound('surge');
			tell(d, 'sun', sound);
			return;
		}
		const strafe = Math.sin(d.time * 0.64 + d.stage);
		const desired = d.stage === 2 ? 12 : d.stage === 3 ? 32 : 24;
		const heading = offset.setY(0).normalize();
		const sideways = new Vector3(-heading.z, 0, heading.x);
		foe.addScaledVector(heading, MathUtils.clamp(distance - desired, -13, 18) * STEP)
			.addScaledVector(sideways, strafe * (7 + d.stage) * STEP);
		foe.x *= 1 - STEP * 0.16;
		foe.z *= 1 - STEP * 0.16;
		const height = Math.max(0, 3 + d.stage + 7 * Math.sin(d.time * 0.84));
		foe.y = MathUtils.damp(foe.y, height + f.position.y * 0.32, 2, STEP);
		contain(foe);
		if (d.clock <= 0) {
			const c = chapter(d.stage);
			const pattern = d.fury ? c.fury : c.pattern;
			tell(d, pattern[d.turn++ % pattern.length] ?? 'salvo', sound);
		}
	} else if (d.phase === 'tell') {
		if (d.clock > (attack === 'salvo' ? 0.12 : 0.35)) d.target.copy(f.position);
		if (d.clock > 0) return;
		d.travel.copy(d.target).sub(foe).normalize();
		if (attack === 'sun' && d.firing) {
			startClash(d, sound);
		} else if (attack === 'sun' || attack === 'lance') {
			phase(d, 'ray', 0.52);
			sound('fire');
		} else if (attack === 'rush') {
			phase(d, 'rush', Math.min(1.4, (distance + 6) / 68));
			sound('boost');
		} else {
			shoot(d, sound);
			drift(d, 1.18);
		}
	} else if (d.phase === 'rush') {
		foe.addScaledVector(d.travel, STEP * 68);
		contain(foe);
		if (foe.distanceTo(f.position) < 3.75 || (f.quick && foe.distanceTo(f.dodgeFrom) < 3.75)) {
			hurt(d, 16, sound);
			drift(d);
		} else if (d.clock <= 0) drift(d, d.stage === 2 ? 0.72 : 1.65);
	} else if (d.phase === 'ray') {
		const along = Math.max(0, offset.dot(d.travel));
		if (offset.addScaledVector(d.travel, -along).length() < (attack === 'sun' ? 3.4 : 2.1)) {
			hurt(d, attack === 'sun' ? 25 : 17, sound);
		}
		if (d.clock <= 0) drift(d, 1.8);
	} else if (d.phase === 'broken') {
		foe.y = Math.max(0, foe.y - STEP * 9);
		if (d.clock <= 0) {
			d.armor = 100;
			// Re-forming the seal throws the fighters apart. Repeated strikes
			// cannot hold a recovering guardian in a permanent stagger.
			f.velocity.copy(offset).normalize().multiplyScalar(75);
			f.glide = 0.45;
			foe.addScaledVector(offset.normalize(), -10);
			contain(foe);
			drift(d, 0.6);
		}
	}
};
const attacks = function (d: Duel, input: Intent, sound: Sound) {
	const f = d.hero;
	const distance = f.position.distanceTo(d.foe);
	const ram = f.boosting && distance < 5;
	const melee = input.strike && !d.cooldown && !f.windup && !f.quick;
	const wasFiring = d.firing;
	d.firing = !melee && !ram && !f.windup && !f.boosting && !f.quick && (d.hero.energy > 0 || d.excess > 0 || input.focus || input.burn) && input.beam;
	d.charging = input.focus && !input.beam && !f.boosting && !f.quick;
	if (ram || melee) {
		if (ram) {
			coast(f);
			f.velocity.setScalar(0);
		}
		d.combo = d.chain && !ram ? d.combo % 3 + 1 : 1;
		d.cooldown = d.combo === 3 ? 0.69 : 0.36;
		d.chain = 1.15;
		sound('strike');
		if (distance < 6.8) {
			if (ram) d.rams++;
			if (d.combo === 3) d.finishers++;
			const strong = ram || d.combo === 3;
			const horn = ram && d.gifts.includes('fist');
			damage(d, ram ? horn ? 36 : 18 : strong ? 15 : 7, horn ? 54 : strong ? 32 : 15, sound);
			replenish(f, ram ? 5 : 11);
			if (d.combo === 3 && d.gifts.includes('echo')) d.life = Math.min(100, d.life + 6);
			d.flash = 0.19;
			shock(d, strong ? 0.7 : 0.32);
			sound('hit');
		} else {
			d.chain = 0;
			announce(d, 'Out of reach', 0.55);
		}
	}
	exert(d, input, sound, false);
	if (d.firing) {
		if (!wasFiring) sound('fire');
		d.beamTime += STEP;
		const factor = MathUtils.clamp(1.4 - distance / 80, 0.28, 1);
		damage(d, power(d) ** 1.6 * 22 * factor * STEP, power(d) * 13 * STEP, sound);
		spend(f, STEP * (d.phase === 'tell' && d.attack === 'sun' ? 10 : 24));
	} else d.beamTime = 0;
};

const train = function (d: Duel, sound: Sound) {
	const f = d.hero;
	if (d.lesson === 0 && f.position.y > 3) d.lesson++;
	if (d.lesson === 1 && f.quick) d.lesson++;
	if (d.lesson === 2 && d.flash) d.lesson++;
	if (d.lesson === 3 && d.combo >= 2 && d.flash) d.lesson++;
	if (d.lesson === 4 && d.beamTime > 0.55) d.lesson++;
	if (d.lesson === 5 && d.charging && f.energy >= 98) {
		d.lesson++;
		tell(d, 'sun', sound);
	}
	if (d.lesson === 6 && d.phase !== 'tell') tell(d, 'sun', sound);
	if (d.phase === 'tell' && d.clock <= 0) {
		if (d.firing) startClash(d, sound);
		else tell(d, 'sun', sound);
	}
};
export const step = function (d: Duel, controls: Intent, sound: Sound) {
	if (d.freeze > 0) {
		d.freeze -= STEP;
		return;
	}
	d.time += STEP;
	d.clock -= STEP;
	d.shake *= 0.94;
	for (const key of ['noticeTime', 'flash', 'cooldown', 'chain', 'safe', 'hit', 'surge', 'burn'] as const) {
		d[key] = Math.max(0, d[key] - STEP);
	}
	if (d.phase === 'impact') {
		if (d.clock <= 0) {
			if (d.mode === 'training' && d.impactWon) d.hp = 0;
			if (d.impactWon) breakGuard(d, sound);
			else drift(d, 2.2);
		}
		return;
	}
	if (d.phase === 'clash') return clashStep(d, controls, sound);
	const input = d.hit ? intent() : controls;
	const f = d.hero;
	stepFlight(f, input, d.foe, d.gifts, input.beam && f.energy > 0, sound);
	if (!f.grounded) d.air += STEP;
	attacks(d, input, sound);
	if (!d.life || !d.hp) return;
	if (d.mode === 'training') train(d, sound);
	else {
		enemy(d, sound);
		stepShots(d, sound);
	}
	// Preserve the look direction and keep the locked camera outside both bodies.
	const away = f.position.clone().sub(d.foe).setY(0);
	if (away.lengthSq() < 3.25 ** 2) {
		if (away.lengthSq() < 0.0001) away.set(0, 0, 1);
		away.normalize();
		f.position.set(d.foe.x + away.x * 3.25, f.position.y, d.foe.z + away.z * 3.25);
		contain(f.position);
	}
};
