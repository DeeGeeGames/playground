import { cost, distance, idle, projectile, windup, type Command, type Fight, type Side } from './fight';

export const random = function(seed: number) {
	let n = seed >>> 0;
	return function() {
		n = (Math.imul(1664525, n) + 1013904223) >>> 0;
		return n / 4294967296;
	};
};

// Decisions are held for a reaction interval. No access to the player's input.
export const rival = function(side: Side, skill: number, seed: number) {
	const roll = random(seed);
	let next = 0;
	let held = idle;
	const level = Math.min(3, Math.max(0, skill));
	return function(fight: Fight): Command {
		const me = fight.pair[side];
		const target = fight.pair[side === 1 ? 0 : 1];
		if (fight.stop || fight.frame < next) return held;
		next = fight.frame + Math.round(23 - level * 5.4 + roll() * 9);
		const range = distance(me, target);
		const dx = (target.x - me.x) / (range || 1);
		const dz = (target.z - me.z) / (range || 1);
		const ranged = projectile(me.id);
		const airborne = me.id === 2 || me.id === 6 || me.id === 9;
		const sidestep = roll() > .5 ? 1 : -1;
		const circle = { x: dz * sidestep, z: -dx * sidestep, guard: false };
		const approach = { x: dx, z: dz, guard: false };
		held = approach;
		if (me.stun > 7 || (me.attack && !(me.connected && me.chain < 3))) return held;
		if (level < 1 && roll() < .34) return held = idle;
		const remaining = windup(target);
		const predictable = target.streak >= 2 && level >= .6;
		const punish = target.attack === 'slam' && !remaining && target.frame < 49;
		// An obvious repeated swing gives a keeper time to line up a parry.
		// Early in the wind-up, approach and reassess instead of guarding too soon.
		if (predictable && remaining && range < 8 && target.attack !== 'grab' && me.stamina > 10
			&& !me.recover && !me.guard && roll() < .58 + level * .13) {
			if (remaining > 9) {
				next = fight.frame + remaining - 7;
				return held;
			}
			next = fight.frame + remaining + 2;
			return held = { ...idle, guard: true };
		}
		if (punish && range < 5.7 && level >= .6) return { ...approach, action: range < 4.5 ? 'jab' : 'kick' };
		const threat = (remaining && target.attack !== 'dash' && range < (target.attack === 'ultimate' ? 12 : 6.5))
			|| fight.shots.some(function(shot) { return shot.owner !== me && Math.hypot(shot.x - me.x, shot.z - me.z) < 8; });
		if (threat && me.stamina > 15 && roll() < .11 + level * .17) {
			if (target.attack === 'grab' || (target.attack === 'slam' && remaining > 9) || roll() < .25) {
				held = circle;
				return { ...circle, action: 'dash' };
			}
			return held = { ...idle, guard: true };
		}
		if (me.charge >= 100 && range < 8 && (target.stun || !target.guard)) return { ...approach, action: 'ultimate' };
		const high = target.y > me.y + 2.6;
		if (me.charge >= cost(me) && roll() < (me.charge > 70 ? .16 : .48)) {
			if ((ranged && range > 5) || (!ranged && range < (me.id === 1 ? 5 : 11) && !high)) {
				return { ...approach, action: 'special' };
			}
		}
		if (!me.flight && me.stamina > 45 && (high || (range > 6 && roll() < (airborne ? .54 : .1)))) {
			return { ...approach, action: 'flight' };
		}
		if (me.y > target.y + 2.6 && range < 8) return { ...approach, action: 'slam' };
		if (range > 5.1) {
			if (range > 9 && me.stamina > 45 && roll() < .1 + level * .1) return { ...approach, action: 'dash' };
			if (range < 9 && roll() < .12) held = circle;
			return held;
		}
		if (target.guard && range < 4.4 && roll() < .5 + level * .15) return { ...approach, action: 'grab' };
		if (target.guard || (target.stun && target.y > 1)) return { ...approach, action: 'slam' };
		if (high || me.attack === 'jab') return { ...approach, action: 'kick' };
		if (me.attack === 'kick') return { ...approach, action: 'slam' };
		const choice = roll();
		if (choice < .08 && me.stamina > 30) return held = { ...idle, guard: true };
		if (choice < .18 && me.stamina > 30 && level > 1) return { ...circle, action: 'dash' };
		if (choice < .27 && range < 4.2) return { ...approach, action: 'grab' };
		if (choice < .42) return { ...approach, action: 'slam' };
		if (choice < .64) return { ...approach, action: 'hook' };
		return { ...approach, action: choice < .8 ? 'kick' : 'jab' };
	};
};
