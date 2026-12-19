export type Kind = 'bell' | 'peg' | 'bomb' | 'split' | 'bumper' | 'relay';
export type Peg = { id: number, kind: Kind, x: number, y: number, r: number };
export type Board = {
	name: string,
	region: number,
	hint: string,
	pegs: Peg[],
	shots: number,
	thresholds: [number, number],
	rally?: true,
};

// Eleven columns, nine rows. A little bend in the grid makes the rows flutter
// like ribbons, while preserving clearance around bumpers and launch lanes.
const marks = new Map<string, Kind>([
	['o', 'peg'], ['B', 'bell'], ['*', 'bomb'], ['Y', 'split'], ['#', 'bumper'], ['+', 'relay'],
]);
const radii = { peg: 16, bell: 23, bomb: 20, split: 20, bumper: 26, relay: 20 };
type Curve = 'flat' | 'arch' | 'swell' | 'sway' | 'dip' | 'breeze';
type Plan = [name: string, hint: string, shots: number, thresholds: [number, number], curve: Curve, rows: string[]];

const plans: Plan[] = [
	// Buttercup Vale. Straight shots, Ring timing, banks and catches.
	['First Light', 'Hit every gold bell. Ring once in flight to burst nearby mail.', 7, [5500, 6800], 'arch', [
		'.o...B...o.',
		'..o.o.o.o..',
		'...o...o...',
		'..B.....B..',
		'.o..o.o..o.',
		'...o...o...',
		'..o.BoB.o..',
		'.o..o.o..o.',
		'.....o.....',
	]],
	['Double Post', 'Ring between two bells to deliver both at once.', 7, [6200, 7700], 'flat', [
		'...o...o...',
		'..BoB.BoB..',
		'...o...o...',
		'.o...o...o.',
		'o..o...o..o',
		'....ooo....',
		'...oBoBo...',
		'....ooo....',
		'.o.......o.',
	]],
	['Open Arms', 'Bank off a wall to get behind the letters.', 6, [6400, 7700], 'dip', [
		'o.........o',
		'.oo.....oo.',
		'.B.oo.oo.B.',
		'..B..o..B..',
		'.o.o...o.o.',
		'....o.o....',
		'o..o.B.o..o',
		'.o..o.o..o.',
		'..o..B..o..',
	]],
	['Milk Run', 'Land in the moving basket to earn a shot back.', 6, [6300, 7500], 'sway', [
		'..o..o..o..',
		'..B..o..B..',
		'..o..B..o..',
		'.o...o...o.',
		'.B..o.o..B.',
		'.o..B.B..o.',
		'...o...o...',
		'o.o..o..o.o',
		'.o...o...o.',
	]],
	['Lucky Clover', 'Each extra hit in a shot adds to your combo.', 6, [6300, 7600], 'flat', [
		'....oBo....',
		'...o...o...',
		'...o.B.o...',
		'.oo.o.o.oo.',
		'B..B.o.B..B',
		'.oo.o.o.oo.',
		'...o.B.o...',
		'.....o.....',
		'......o....',
	]],
	['Upstream', 'Try a shallow angle for the high bells.', 6, [6500, 7800], 'swell', [
		'.B..o..o..B',
		'..oo..o..o.',
		'.o...o..B..',
		'o..oB..o..o',
		'..o...o..o.',
		'.B..o...o..',
		'o..o..B...o',
		'..B..o...B.',
		'.o..o..o...',
	]],
	['Heart Letter', 'Save the Ring for a crowded corner.', 6, [6500, 7900], 'flat', [
		'..oB...Bo..',
		'.o..o.o..o.',
		'o....B....o',
		'B..o...o..B',
		'.o..oBo..o.',
		'..B..o..B..',
		'...o...o...',
		'....o.o....',
		'.....B.....',
	]],
	['Vale Parade', 'Each shot left at the end earns 550 points.', 6, [8000, 9500], 'arch', [
		'.o...B...o.',
		'o.B.o.o.B.o',
		'.o.o...o.o.',
		'B.o..B..o.B',
		'...o...o...',
		'.o..o.o..o.',
		'o.B..B..B.o',
		'.o..o.o..o.',
		'...B...B...',
	]],

	// Coral Keys. Bursts reach the next buoy two spaces away.
	['Pop Buoys', 'Hit a bomb to burst every target around it.', 6, [9400, 11200], 'dip', [
		'....o.o....',
		'...B.*.B...',
		'....oBo....',
		'.oo.....oo.',
		'o..o...o..o',
		'.B..o.o..B.',
		'o.*o...o*.o',
		'.o.B...B.o.',
		'..o..o..o..',
	]],
	['Fuse Line', 'A bomb can set off the next bomb in line.', 5, [9000, 10700], 'swell', [
		'..B..o..B..',
		'...o...o...',
		'.o..B.B..o.',
		'o..o...o..o',
		'.B.*.*.*.B.',
		'o..o.o.o..o',
		'.o..B.B..o.',
		'..o.....o..',
		'...B.o.B...',
	]],
	['Paper Boat', 'A Ring can set off a bomb from just outside its reach.', 6, [10500, 12500], 'flat', [
		'....B......',
		'....oo.....',
		'....o.B....',
		'....*..o...',
		'...oBooBo..',
		'....o......',
		'Booo*oooooB',
		'.o..o..*oo.',
		'..BoBoBoB..',
	]],
	['High Tide', 'Let a rebound carry your Ring over the crest.', 6, [8500, 9900], 'breeze', [
		'...o..B..o.',
		'.o..Bo....o',
		'B..o...o.B.',
		'.o.*.o..o..',
		'.o..o..*..B',
		'..Bo..o..o.',
		'o...B..o...',
		'.B.o..o..B.',
		'..o..B..o..',
	]],
	['Sand Dollar', 'Thread the center to reach the lower half.', 5, [9700, 11500], 'arch', [
		'...oB.Bo...',
		'..o..o..o..',
		'.B.o...o.B.',
		'o.*.o.o.*.o',
		'o..o.B.o..o',
		'o.B.o.o.B.o',
		'.o...*...o.',
		'..o.B.B.o..',
		'...ooBoo...',
	]],
	['Palm Islands', 'Target an island from the nearest wall.', 5, [10100, 11700], 'sway', [
		'.o.o...o.o.',
		'o.B.o.o.*.B',
		'.o.o...o.o.',
		'....oBo....',
		'...B.*.B...',
		'....oBo....',
		'.o.o...o.o.',
		'B.*.o.o.B.o',
		'.B.B...B.B.',
	]],
	['Waterfall', 'Follow the stream to build a long combo.', 7, [10200, 12000], 'swell', [
		'.oo...B..o.',
		'B..o.o..B.o',
		'.o..B..o..B',
		'..*.o.*..o.',
		'o.B.o..o...',
		'.o..*..B..o',
		'..o...o.oB.',
		'o..BoB..o..',
		'.B..o..B.o.',
	]],
	['Pearl Diver', 'Burst the outer shell to open a path below.', 6, [11700, 13500], 'dip', [
		'.B.o.B.o.B.',
		'o.o.o.o.o.o',
		'B.*..o..*.B',
		'.o.o...o.o.',
		'..o.B.B.o..',
		'.B.o...o.B.',
		'o..o.B.o..o',
		'.o..o*o..o.',
		'..B.B.B.B..',
	]],

	// Cider Ridge. Make space for a split, then wait for the spread.
	['Forked Road', 'Split into three balls. Ring once to burst around all of them.', 5, [9200, 11500], 'flat', [
		'.o.......o.',
		'B..o...o..B',
		'.o..oYo..o.',
		'..B.....B..',
		'.o..o.o..o.',
		'o..B...B..o',
		'.o..o.o..o.',
		'..B..B..B..',
		'o..o...o..o',
	]],
	['Three Mills', 'Wait for the balls to spread out before ringing.', 4, [10900, 13000], 'sway', [
		'...Bo.oB...',
		'....oYo....',
		'.o.o...o.o.',
		'B.o..B..o.B',
		'.o..o.o..o.',
		'..Y..o..Y..',
		'.o.B...B.o.',
		'B.o..B..o.B',
		'.o..o.o..o.',
	]],
	['Cider Press', 'A bomb can trigger a split and send balls upward.', 6, [11900, 14000], 'arch', [
		'.B..ooo..B.',
		'o..o.B.o..o',
		'..o..*..o..',
		'.o.B.Y.B.o.',
		'B.o..o..o.B',
		'.o..o.o..o.',
		'..B.o*o.B..',
		'.o.o...o.o.',
		'B..o.B.o..B',
	]],
	['Bushels', 'Aim through a gap for a lower split.', 5, [11300, 13700], 'breeze', [
		'.o.o...B.B.',
		'o.B.o.o...o',
		'.o.o..o.Y.o',
		'....B..o.o.',
		'.B.o..o..B.',
		'o.Y..Bo...o',
		'.o.o...B.o.',
		'B..o.*..o.B',
		'.o..B.B..o.',
	]],
	['Pinwheel', 'One ball in the basket refunds the shot.', 5, [13000, 15400], 'flat', [
		'..B..o.oB..',
		'..oo.o.Bo..',
		'..Bo.Bo....',
		'...o.Y.oooB',
		'oB..B.o..o.',
		'Booo.Y.o...',
		'....oB.oB..',
		'..oB.o.oo..',
		'..Bo.o..B..',
	]],
	['Orchard Run', 'Sweep the outer rows with a wall shot.', 5, [11700, 13500], 'swell', [
		'B...B..oo.B',
		'o..o..o..o.',
		'.o..Y..B..o',
		'B.o..o..o..',
		'..oB..o..B.',
		'o..o..Y.o..',
		'.B..*..o..o',
		'..o..o..B.o',
		'B.o.B..B..B',
	]],
	['Ripe for Rain', 'Ring after a split to reach across the whole orchard.', 4, [12600, 15700], 'dip', [
		'..B..Y..B..',
		'.o.o...o.o.',
		'o.B.o.o.B.o',
		'.*.o.B.o.*.',
		'..o.o.o.o..',
		'B..B.Y.B..B',
		'.o..o.o..o.',
		'o.B..B..B.o',
		'.o..B.B..o.',
	]],
	['Last Harvest', 'Try two splits in one shot.', 4, [16600, 19300], 'sway', [
		'.oB..o..Bo.',
		'o..Yo.oY..o',
		'B.o..B..o.B',
		'.o.o...o.o.',
		'..B.o*o.B..',
		'.B.o.Y.o.B.',
		'o.o.B.B.o.o',
		'.o..o.o..o.',
		'B..B.B.B..B',
	]],

	// Snowcap Station. Fixed bumpers open ricochets back up the board.
	['Snow Bounce', 'Each green bumper gives you one kick per shot.', 6, [7400, 8800], 'arch', [
		'.B..o.o..B.',
		'o.o..B..o.o',
		'..#..o..#..',
		'.o..o.o..o.',
		'B..B...B..B',
		'.o..o.o..o.',
		'..o#...#o..',
		'o..o.B.o..o',
		'.B..o.o..B.',
	]],
	['Snowdrift', 'Ring through a bumper to reach the far side.', 6, [8100, 9600], 'swell', [
		'..o.o...B.o',
		'.B...#oo.o.',
		'B.o.#..B..o',
		'o..#.o..o..',
		'.Bo..*..#B.',
		'..o..o.#..o',
		'o..B..#.o.B',
		'.o.oo#...B.',
		'o.B...o.o..',
	]],
	['North Star', 'Clip the edge of a bumper for a glancing shot.', 5, [8800, 10400], 'flat', [
		'.....B.....',
		'....o.o....',
		'oBB.oYo.BBo',
		'.o.#...#.o.',
		'..o..B..o..',
		'..#o...o#..',
		'.o..oBo..o.',
		'.BoB...BoB.',
		'o.........o',
	]],
	['Slalom', 'Save the Ring until the ball is past the first gate.', 5, [11600, 13400], 'sway', [
		'B..o.Y.o..B',
		'.o..o.o..o.',
		'..#B.o.B#..',
		'o..o...o..o',
		'.B..#.#..B.',
		'o..B...B..o',
		'.o..o*o..o.',
		'..#o.B.o#..',
		'.B..B.B..B.',
	]],
	['Cold Snap', 'Set off the bombs from the far wall.', 6, [10100, 11700], 'breeze', [
		'o.B......oB',
		'B#..o.Bo.#.',
		'..o..*..o.o',
		'.o..#..B..B',
		'.B.o..o..o.',
		'o.*..B..#B.',
		'..o.B..*..o',
		'B.o#..o..B.',
		'.o..B..B.o.',
	]],
	['Ice Palace', 'A high bank can light both towers.', 5, [16500, 18400], 'flat', [
		'.B...o...B.',
		'oYo..B..oYo',
		'o#o.o.o.o#o',
		'B.Bo.B.oB.B',
		'o..o.#.o..o',
		'o#.B...B.#o',
		'B.o.o*o.o.B',
		'o..#o.o#..o',
		'oB..B.B..Bo',
	]],
	['Winter Loop', 'Work around the circle to line up a long combo.', 4, [14000, 16600], 'dip', [
		'...Bo.oB...',
		'.o#..B..#o.',
		'o...o.o...o',
		'B.oo.Y.oo.B',
		'o#.Bo.oB.#o',
		'B.o..#..o.B',
		'o..B.o.B..o',
		'.B#..*..#B.',
		'...BoBoB...',
	]],
	['Aurora Local', 'Use both splits to get behind the bumpers.', 4, [13600, 15900], 'swell', [
		'B..o.B..o.B',
		'.#..o.o..#.',
		'o.BY...YB.o',
		'.o..#o#..o.',
		'B.o.B.B.o.B',
		'.#.B.*.B.#.',
		'..o.o.o.o..',
		'o.B.#.#.B.o',
		'.B.o.B.o.B.',
	]],

	// Lantern Quay. A circuit is only as hard to reach as its first link.
	['All Aglow', 'Hit a relay to burst every relay on the board.', 6, [10400, 12200], 'flat', [
		'.o...o...o.',
		'..B.o+o.B..',
		'o..o.B.o..o',
		'.o..o.o..o.',
		'.B.o...o.B.',
		'o+B..B..B+o',
		'.o..o.o..o.',
		'...B...B...',
		'..o..B..o..',
	]],
	['Night Ferry', 'Any Ring or bomb can start the relay.', 5, [13800, 15400], 'arch', [
		'..B..o..B..',
		'o..#.B.#..o',
		'.o..o*o..o.',
		'B.o..+..o.B',
		'..o.oBo.o..',
		'oB.B...B.Bo',
		'B+o.#.#.o+B',
		'.o.o.B.o.o.',
		'..B..o..B..',
	]],
	['Water Lilies', 'Look for a relay peeking out of the petals.', 4, [14800, 17000], 'sway', [
		'...o.B.o...',
		'..B.oYo.B..',
		'o..o...o..o',
		'.o..#.#..o.',
		'B.Bo.B.oB.B',
		'o+o.o.o.o+o',
		'.B.#.o.#.B.',
		'..ooB+Boo..',
		'.B..oBo..B.',
	]],
	['Bright Alley', 'Thread the alley to reach the last string of lights.', 6, [12000, 13400], 'breeze', [
		'B.o...o..B.',
		'o.+B.#..o.B',
		'.o.o..o.#..',
		'B..#..B..o.',
		'.#o..o..B+o',
		'o.B.*..#.B.',
		'.o.#..o..o.',
		'B..o.B+.B.o',
		'.B.o..o..B.',
	]],
	['Moon Bridge', 'Bank under the arch to open the lower route.', 5, [14500, 16600], 'dip', [
		'B..o.B.o..B',
		'.o#..o..#o.',
		'.Bo.oYo.oB.',
		'o.+B...B+.o',
		'B#o.oBo.o#B',
		'.o...o...o.',
		'o..B.#.B..o',
		'.B.o.+.o.B.',
		'..o.B.B.o..',
	]],
	['Festival', 'Find the link between a split and the relay.', 4, [15700, 17300], 'swell', [
		'.oBo..B.o.B',
		'B#.o.B.o.+o',
		'.oo.#.Y..B.',
		'o.B.o..o..o',
		'B..+..#o.B.',
		'.o.BY..o..B',
		'o.#.o.o.#o.',
		'.Bo..B+.B.o',
		'B..oB.oB..o',
	]],
	['Fireworks', 'Start a cascade from either shore.', 6, [16600, 19200], 'arch', [
		'o..B.o.B..o',
		'B.o.#.#.o.B',
		'o*B..Y..B*o',
		'.o..oBo..o.',
		'o.#B.o.B#.o',
		'.B..#.#..B.',
		'B+ooB.Boo+B',
		'.o..o*o..o.',
		'B..B.o.B..B',
	]],
	['Last Lantern', 'Hold the Ring until the lanterns finish bursting.', 4, [19600, 21800], 'flat', [
		'.B.o.Y.o.B.',
		'o#o.B.B.o#o',
		'B+o..o..o+B',
		'oB.#.B.#.Bo',
		'.o..o*o..o.',
		'B.oB...Bo.B',
		'.#..B+B..#.',
		'o.B#oBo#B.o',
		'.B..o.o..B.',
	]],

	// Dawn Spire. Return to familiar motifs, this time in combination.
	['Sky Stairs', 'Climb the stairs with a shot off a bumper.', 4, [14700, 16500], 'flat', [
		'B.o.o...o.B',
		'o#o..B.oY.o',
		'..Bo..o#..B',
		'.Bo#..B..o.',
		'o..oBo..#.B',
		'.#..o#B..+o',
		'Bo+..o.B..o',
		'.B.o...#Bo.',
		'o..B.B..o.B',
	]],
	['Golden Wings', 'Use a split to stretch a Ring from wing to wing.', 4, [17000, 19600], 'arch', [
		'B....o....B',
		'oBo..Y..oBo',
		'o#oBo.oBo#o',
		'.B.o.B.o.B.',
		'o.+o.o.o+.o',
		'Bo.#.Y.#.oB',
		'.B.o.B.o.B.',
		'..B.#o#.B..',
		'...o.B.o...',
	]],
	['Spiral Sun', 'Enter the spiral from the far side.', 4, [15500, 17500], 'swell', [
		'B.o.BooB..o',
		'o#..#..o.B.',
		'.Bo.oB*..oB',
		'..oB..#.B.o',
		'B.o#.Y..o..',
		'.o.B..Bo.#B',
		'o..*.#..B.o',
		'B.#o..o..B.',
		'.B.oB..Bo.o',
	]],
	['Dawn Bells', 'Ring just above a split to scatter the lower bells.', 4, [17500, 19100], 'sway', [
		'.B.B...B.B.',
		'o.o.#o#.o.o',
		'B.Y..B..Y.B',
		'.#.o...o.#.',
		'o.B.o+o.B.o',
		'.B..B.B..B.',
		'o+o#.o.#o+o',
		'Bo..o.o..oB',
		'..B.B.B.B..',
	]],
	['Paper Crown', 'Slip a shot through a gap between the crown points.', 4, [15900, 18100], 'flat', [
		'.....B.....',
		'B...oYo...B',
		'oB.o.#.o.Bo',
		'o#B.B.B.B#o',
		'.o.o...o.o.',
		'.B.*.o.*.B.',
		'.o#.B.B.#o.',
		'.B.o#o#o.B.',
		'.oBoBoBoBo.',
	]],
	['Horizon', 'A wall bank can reach the tucked-away relays.', 4, [17200, 19500], 'breeze', [
		'.o..Bo.B.oB',
		'B.#.o.Y..#o',
		'oB.o.B.o.B+',
		'.#.Bo.#.o.o',
		'o.B.o..Bo.B',
		'B+.o.#..#o.',
		'.B#..B.Y..B',
		'o..B.oB..Bo',
		'Bo..B..o.B.',
	]],
	['Sunrise Run', 'Chase the catch if your last shot falls short.', 5, [18800, 21000], 'dip', [
		'Bo.B.Y.B.oB',
		'o.#.o.o.#.o',
		'B.o.B.B.o.B',
		'.+o#.o.#o+.',
		'Bo..B*B..oB',
		'.o.B.o.B.o.',
		'o#..#Y#..#o',
		'B.oB.o.Bo.B',
		'.B..B.B..B.',
	]],
	['The Sunbell', 'One last delivery. Ring every bell at the top of the world.', 3, [21800, 23400], 'arch', [
		'..o..B..o..',
		'.B.BoYoB.B.',
		'Bo#..B..#oB',
		'o..B#o#B..o',
		'B.+o.*.o+.B',
		'o#B.oBo.B#o',
		'B..Y#o#Y..B',
		'o.B.o+o.B.o',
		'.B.B.B.B.B.',
	]],
];

const offset = function(curve: Curve, column: number, row: number) {
	switch (curve) {
		case 'arch': return { x: 0, y: Math.round(26 - 48 * Math.cos((column - 5) * 0.38)) };
		case 'dip': return { x: 0, y: Math.round(42 * Math.cos((column - 5) * 0.38) - 15) };
		case 'swell': return { x: 0, y: Math.round(27 * Math.sin(column * 0.86)) };
		case 'sway': return { x: Math.round(23 * Math.sin(row * 0.81)), y: 0 };
		case 'breeze': return { x: Math.round(25 * Math.cos(row * 0.93)), y: 0 };
		case 'flat': return { x: 0, y: 0 };
	}
};

const layout = function(rows: string[], curve: Curve) {
	const pegs: Peg[] = [];
	for (const [row, line] of rows.entries()) {
		for (const [column, cell] of [...line].entries()) {
			const kind = marks.get(cell);
			if (!kind) continue;
			const bend = offset(curve, column, row);
			pegs.push({
				id: pegs.length, kind, r: radii[kind],
				x: 60 + 60 * column + bend.x,
				y: 202 + 59 * row + bend.y,
			});
		}
	}
	return pegs;
};

const targets = function(pegs: Peg[], shots: number): [number, number] {
	const bells = pegs.filter(p => p.kind === 'bell').length;
	const mail = pegs.filter(p => p.kind === 'peg').length;
	const special = pegs.filter(p => p.kind !== 'peg' && p.kind !== 'bell' && p.kind !== 'bumper').length;
	const base = bells * 400 + mail * 100 + special * 200;
	const round = function(n: number) { return 100 * Math.round(n / 100); };
	const cascade = special * 950;
	return [round(base + cascade * 0.7 + 100 * shots), round(base + cascade + 350 * shots)];
};

export const campaign = function(index: number): Board {
	const plan = plans[index];
	if (!plan) throw new RangeError('Unknown route');
	const [name, hint, shots, thresholds, curve, rows] = plan;
	const pegs = layout(rows, curve);
	return { name, region: Math.floor(index / 8), hint, pegs, shots, thresholds: [...thresholds] };
};

// Keep the silhouette of an authored stamp, then re-route its bells, specials
// and lanes. The seed and depth alone reproduce a board, even after a restart.
const variant = function(seed: number, depth: number, isDaily: boolean): Board {
	let state = (seed ^ Math.imul(depth + 1, 0x9e3779b9)) || 1;
	const pick = function(limit: number) {
		state ^= state << 13;
		state ^= state >>> 17;
		state ^= state << 5;
		return Math.floor((state >>> 0) / 4294967296 * limit);
	};
	// Warm up xorshift so neighboring dates select different silhouettes.
	pick(1);
	pick(1);
	pick(1);
	const start = isDaily ? 12 : Math.min(32, 4 + depth * 3);
	const index = start + pick(isDaily ? 36 : 16);
	const plan = plans[index];
	if (!plan) throw new RangeError('Unknown route');
	const [name, , budget, , , rows] = plan;
	const curves: Curve[] = ['arch', 'dip', 'swell', 'breeze', 'sway', 'flat'];
	const slots = layout(rows, curves[pick(curves.length)] ?? 'flat');
	const mirror = pick(2) === 0;
	const pegs = slots.map(p => ({ ...p, x: mirror ? 720 - p.x : p.x }));
	const pool = pegs.filter(p => p.kind !== 'bumper');
	const bells = pool.filter(p => p.kind === 'bell').length;
	const special = pool.filter(p => p.kind !== 'peg' && p.kind !== 'bell');
	const bag = special.map(p => p.kind);
	if (!isDaily && depth > 11) {
		for (let n = 0; n < Math.min(5, Math.floor((depth - 9) / 3)); n++) bag.push('bell');
	}
	if (bag.length === 0) bag.push(pick(2) ? 'bomb' : 'split');
	for (let i = 0; i < bells; i++) bag.push('bell');
	for (const p of pool) {
		p.kind = 'peg';
		p.r = radii.peg;
	}
	for (const kind of bag) {
		const peg = pool.splice(pick(pool.length), 1)[0];
		if (!peg) break;
		peg.kind = kind;
		peg.r = radii[kind];
	}
	const shots = isDaily ? Math.max(6, budget) : Math.max(1, 7 - Math.floor(depth / 3));
	const hint = isDaily
		? 'Today’s route is the same for every courier. Make each shot count.'
		: 'Deliver every bell to keep flying. Your score carries to the next stop.';
	return { name, region: pick(6), hint, pegs, shots, thresholds: targets(pegs, shots) };
};

export const daily = function(seed: number) { return variant(seed, 0, true); };
export const endless = function(seed: number, depth: number) { return variant(seed, depth, false); };
