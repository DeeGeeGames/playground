import { isAttack, neutral, ready, strike, type Command, type Duel, type Move } from './fight';

// Decisions persist between observations. Reaction time and mistakes vary with rank.
export const pilot = function(rank: number) {
	let wait = 24;
	let plan = neutral;
	let observed = -1;
	const skill = Math.min(1, rank / 10);
	const commit = function(frames: number, dir = 0, move?: Move, guard = false): Command {
		wait = frames;
		plan = { dir, guard };
		return move ? { ...plan, move } : plan;
	};
	return function(d: Duel): Command {
		const { p, q } = d;
		if (d.freeze) return plan;
		const gap = q.x - p.x;
		const roll = Math.random();
		if (q.action === 'jab' && q.linked && q.frame === 9 && q.chain < 3 && roll < .4 + skill * .56) {
			return commit(9, 0, q.chain === 2 && Math.random() < .28 ? 'heavy' : 'jab');
		}
		if (!ready(q)) return neutral;
		if (isAttack(p.action) && observed !== d.ticks - p.frame) {
			const attack = strike(p.id, p.action);
			const until = attack.windup - p.frame;
			if (gap < attack.reach + attack.lunge && until > 0 && until <= 8 && p.frame >= 12 - skill * 10) {
				observed = d.ticks - p.frame;
				if (roll < .10 + skill * .57) {
					if (p.id === 1 && p.action === 'special' || q.lock > 0 && gap > 136) return commit(14, 1, 'dash');
					return commit(until + 3, 0, undefined, true);
				}
			}
		}
		if (--wait > 0) return plan;
		const delay = Math.round(24 - 17 * skill + Math.random() * 15);
		// Crown grows more aggressive below half hull. Wraith keeps the
		// blade at range, Buoy closes for throws and Mako darts in and out.
		const desperate = q.id === 5 && q.hp < q.spec.hp / 2;
		if (p.action === 'stagger' && gap < 178) return commit(delay, 0, 'heavy');
		if (q.meter === 100 && gap < 270 && roll < .7) return commit(delay, 0, 'super');
		const { reach, lunge } = strike(q.id, 'special');
		if (!q.cooldown && gap < reach + lunge && (roll < .32 || p.action === 'guard' || q.id === 4 && gap > 175 || desperate)) {
			return commit(delay, 0, 'special');
		}
		if (q.id === 4 && q.x < 492 && gap < 151 && q.cooldown < 65 && roll < .55) return commit(15, 1, 'dash');
		if (q.id === 1 && gap > 152 && !q.cooldown) return commit(9, -1);
		if (q.id === 2 && q.x < 464 && gap < 137 && roll < .25) return commit(10, 1, 'dash');
		if (gap > 176) {
			if (gap > 232 && roll < .19 + .35 * skill) return commit(10, -1, 'dash');
			return commit(8, -1);
		}
		if (p.action === 'guard' || q.id === 3 && roll < .28) return commit(delay, 0, 'heavy');
		if (desperate && gap < 145 && roll > .25) return commit(6, 0, 'jab');
		if (roll < .12) return commit(delay, 0, undefined, true);
		if (roll < .23 && q.x < 496) return commit(delay, 1);
		if (roll < .35 && gap > 142) return commit(10, -1);
		if (roll < .51 - .29 * skill) return commit(delay);
		return commit(delay, 0, gap > 146 || roll > .82 ? 'heavy' : 'jab');
	};
};
