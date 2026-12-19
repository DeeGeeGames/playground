import { distance, idle, type Command, type Fight } from './fight';

export const lessons: readonly [string, string, (f: Fight) => boolean][] = [
	['Move', 'Walk toward the rival until you’re in reach.', f => distance(...f.pair) < 4.6],
	['Jab', 'Use your left arm to land a quick punch.', f => f.pair[0].stats.jabs > 0],
	['Combo', 'Land two quick hits. Try jab into hook.', f => f.pair[0].stats.maxCombo >= 2],
	['Lift kick', 'Launch the rival with your left leg.', f => f.pair[0].stats.launches > 0],
	['Fly & slam', 'Toggle flight, rise, then slam from above.', f => f.pair[0].stats.dives > 0],
	['Throw', 'Step close and throw through the block.', f => f.pair[0].stats.throws > 0],
	['Guard', 'Hold guard. Block or parry the next swing.', f => f.pair[0].stats.guarded + f.pair[0].stats.parries > 0],
	['Signature', 'Charge supplied. Land your signature.', f => f.pair[0].stats.specials > 0],
	['Ultimate', 'Unleash your ultimate within 11 metres.', f => f.pair[0].stats.supers > 0],
];

export const training = function(fight: Fight, drill: number): Command {
	if (drill === 5) return { ...idle, guard: true };
	if (drill !== 6) return idle;
	const [a, b] = fight.pair;
	if (distance(a, b) > 4) return { ...idle, x: a.x - b.x, z: a.z - b.z };
	return fight.frame % 95 === 60 ? { ...idle, action: 'hook' } : idle;
};
