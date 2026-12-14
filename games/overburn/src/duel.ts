import type { Cue } from './audio';

export const STEP = 1 / 120;
export const WINDUP = 3.8;
export const FLIGHT = 0.22;
export const BURN_COST = 12;
const HIT = 36;
export const SUSTAIN = 18;

interface Stats {
	readonly natural: number;
	readonly willpower: number;
	readonly control: number;
}

export interface Fighter {
	readonly stats: Stats;
	life: number;
	energy: number;
	excess: number;
	resistance: number;
	surge: number;
	burn: number;
}

export interface Intent {
	readonly charge: boolean;
	readonly push: boolean;
	readonly burn: boolean;
}

export interface Duel {
	readonly hero: Fighter;
	readonly rival: Fighter;
	phase: 'gather' | 'clash' | 'impact' | 'end';
	elapsed: number;
	exchange: number;
	front: number;
	velocity: number;
	struck: 'hero' | 'rival' | null;
	burnout: boolean;
	peak: number;
}

const fighter = function (stats: Stats): Fighter {
	return { stats, life: 100, energy: 15,
		excess: 0, resistance: 0, surge: 0, burn: 0 };
};

export const createDuel = function (stats: Stats = { natural: 1, willpower: 1, control: 1 }): Duel {
	return {
		hero: fighter(stats),
		rival: fighter({ natural: 1.4, willpower: 0.8, control: 0.86 }),
		phase: 'gather', elapsed: 0, exchange: 1, front: 0, velocity: 0,
		struck: null, burnout: false, peak: 0,
	};
};

// Reserves sustain natural output. Even when they're gone, life can fuel the beam.
export const output = function (f: Fighter): number {
	return f.stats.natural * Math.min(1, f.energy / SUSTAIN) + f.excess;
};

export const drain = function (f: Fighter): number {
	return (f.excess + 5.15 * f.excess ** 4) / f.stats.control;
};

const rest = function (f: Fighter) {
	f.excess = f.resistance = f.surge = f.burn = 0;
};

const exert = function (f: Fighter, action: Intent, resisted: boolean, firing: boolean) {
	f.surge = Math.max(0, f.surge - STEP);
	f.burn = Math.max(0, f.burn - STEP);
	if (action.burn) {
		f.life = Math.max(0, f.life - BURN_COST);
		f.excess += 0.72 * f.stats.control;
		f.burn = 0.85;
	}
	// Only sustained, resisted effort can trigger a second wind. It lasts through
	// the reversal, so it won't flicker as soon as the front starts moving away.
	if (resisted && action.push && !f.surge) {
		f.resistance += STEP;
		if (f.resistance >= 0.82) {
			f.surge = 1.25;
			f.resistance = 0;
		}
	} else {
		f.resistance = 0;
	}
	if (action.push) {
		const rate = (f.surge ? 1.2 : 0.2) * f.stats.willpower;
		f.excess += rate * STEP / (1 + 0.65 * f.excess);
	} else if (!f.burn) {
		f.excess = Math.max(0, f.excess - 0.36 * STEP);
	}
	f.life = Math.max(0, f.life - drain(f) * STEP);
	if (firing) {
		f.energy = Math.max(0, f.energy - STEP * (7 + 2.5 * output(f)));
	} else {
		f.energy = Math.min(100, f.energy + STEP * (action.charge && !action.push ? 32 : 2));
	}
};

const hit = function (duel: Duel, target: 'hero' | 'rival', cue: (name: Cue) => void) {
	const loser = duel[target];
	duel.struck = target;
	duel.burnout = loser.life === 0;
	loser.life = Math.max(0, loser.life - HIT);
	duel.phase = 'impact';
	duel.elapsed = 0;
	rest(duel.hero);
	rest(duel.rival);
	cue('impact');
};

export const step = function (duel: Duel, intent: Intent, cue: (name: Cue) => void) {
	if (duel.phase === 'end') return;
	duel.elapsed += STEP;
	const { hero, rival, elapsed } = duel;
	if (duel.phase === 'impact') {
		if (elapsed < 1.25) return;
		duel.elapsed = 0;
		if (!hero.life || !rival.life) {
			duel.phase = 'end';
			cue(hero.life ? 'win' : 'loss');
			return;
		}
		duel.phase = 'gather';
		duel.exchange++;
		duel.front = duel.velocity = 0;
		duel.struck = null;
		return;
	}

	const firing = duel.phase === 'clash';
	const contact = firing && elapsed >= FLIGHT;
	const struggle = contact && hero.energy >= SUSTAIN && output(hero) < output(rival) && duel.velocity < 0;
	const previousSurge = hero.surge;
	const burn = intent.burn && !hero.burn;
	if (burn) cue('sacrifice');
	exert(hero, { ...intent, burn }, struggle, firing);
	if (!previousSurge && hero.surge) cue('surge');
	duel.peak = Math.max(duel.peak, output(hero));

	// Oni pushes back after the first hit and risks a sacrifice on the last one.
	const lastStand = contact && rival.life <= HIT && rival.life >= 2 * BURN_COST && duel.front > 0.22;
	const counter = contact && rival.life < 75 && duel.front > 0.16 && rival.excess < 0.34;
	if (lastStand) cue('sacrifice');
	exert(rival, { charge: true, push: counter, burn: lastStand }, counter && duel.velocity > 0, firing);
	if (!hero.life || !rival.life) return hit(duel, hero.life ? 'rival' : 'hero', cue);

	if (!firing) {
		if (elapsed >= WINDUP) {
			duel.phase = 'clash';
			duel.elapsed = 0;
			cue('fire');
		}
		return;
	}
	if (!contact) return;
	if (elapsed - STEP < FLIGHT) cue('clash');
	// Momentum gives the player a moment to ease off before landing the hit.
	const difference = output(hero) - output(rival);
	duel.velocity += (difference * 0.93 - duel.velocity) * 4.5 * STEP;
	duel.front += duel.velocity * STEP;
	if (Math.abs(duel.front) >= 1 || (!hero.energy && !rival.energy && !hero.excess && !rival.excess)) {
		hit(duel, duel.front > 0 ? 'rival' : 'hero', cue);
	}
};
