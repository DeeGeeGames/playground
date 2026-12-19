import { campaign, type Board } from './routes';

export type Rally = {
	readonly stops: readonly number[],
	readonly totals: readonly number[],
	readonly turn: number,
};

// Each round adds a new kind of chain reaction. Everyone gets the same
// untouched layout, and the first shot rotates to another player each round.
export const startRally = function(players: number): Rally {
	const pick = function(first: number) { return first + Math.floor(Math.random() * 8); };
	return { stops: [pick(8), pick(16), pick(32)], totals: Array.from({ length: players }, () => 0), turn: 0 };
};

export const round = function(match: Rally) {
	return Math.floor(match.turn / match.totals.length);
};

export const player = function(match: Rally) {
	return (match.turn + round(match)) % match.totals.length;
};

export const rallyBoard = function(match: Rally): Board {
	const index = match.stops[round(match)];
	if (index === undefined) throw new RangeError('Rally already finished');
	return {
		...campaign(index), shots: 1, rally: true,
		hint: 'One shot. Chain as many hits as you can. The basket adds 550 points.',
	};
};

export const collect = function(match: Rally, points: number): Rally {
	const totals = match.totals.map((score, i) => i === player(match) ? score + points : score);
	return { ...match, totals, turn: match.turn + 1 };
};
