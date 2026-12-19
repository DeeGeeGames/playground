import type { Weapon } from './contract';

export const routes = [
	'xy', 'xxy', 'sweepX', 'sweepY', 'driveX', 'driveY', 'xyy', 'xxyy', 'counter', 'dashY', 'airY', 'xxxy', 'inward', 'outward',
] as const;
export type Route = typeof routes[number];
export type Motion = 'lift' | 'cleave' | 'pierce' | 'wheel' | 'smash' | 'cross' | 'reap' | 'vault' | 'draw';
export type Effect = 'launch' | 'wall' | 'pull' | 'stun' | 'bounce' | 'retreat' | 'execute' | 'pierce' | 'drain' | 'deflect';
export interface Technique {
	route: Route;
	name: string;
	rank: number;
	tip: string;
	motion: Motion;
	effect: Effect;
	duration: number;
	contact: number;
	reach: number;
	damage: number; // per strike
	hits: number;
	travel: number; // signed pixels
	cost: number;
	around: boolean;
}
export const wallPositions = function(width: number) {
	const bays = width <= 1280 ? 1 : Math.ceil((width - 62) / 1020);
	return Array.from({ length: bays + 1 }, (_, i) => 31 + (width - 62) * i / bays);
};

export const routeRanks: Record<Route, number> = {
	xy: 1, xxy: 1,
	sweepX: 2, sweepY: 2,
	driveX: 3, driveY: 3, dashY: 3,
	xyy: 4, xxyy: 4, counter: 4,
	airY: 5, xxxy: 5,
	inward: 6, outward: 6,
};

// Travel and reach are in world pixels. Each hit uses its own contact
// fraction, so a long committed strike and a flurry can share one clock.
const move = function(
	route: Route, name: string, motion: Motion, effect: Effect, duration: number, contact: number,
	reach: number, travel: number, damage: number, hits: number, cost: number, around: boolean, tip: string,
): Technique {
	return { route, name, rank: routeRanks[route], motion, effect, duration, contact, reach, travel, damage, hits, cost, around, tip };
};

export const techniques: Record<Weapon, readonly Technique[]> = {
	katana: [
		move('xy', 'Kite Rise', 'lift', 'launch', .35, .31, 145, 30, 29, 1, 0, false, 'Lift one flank for a jump chase. Your back stays open.'),
		move('xxy', 'Temple Wheel', 'wheel', 'stun', .54, .48, 180, 0, 39, 1, 0, true, 'Stun a surrounding pack. A slow windup leaves time to escape.'),
		move('sweepX', 'Low Tide', 'reap', 'drain', .34, .33, 159, 12, 17, 1, 0, false, 'Build 15 extra focus at low risk. Guards block it.'),
		move('sweepY', 'Iron Bell', 'smash', 'bounce', .52, .51, 137, 43, 44, 1, 0, false, 'Bounce a nearby foe off the floor. Short reach, late impact.'),
		move('driveX', 'Draw Steel', 'draw', 'retreat', .32, .24, 169, 0, 24, 1, 0, false, 'Cut and hop back out of danger. Gives up pressure.'),
		move('driveY', 'Ram Gate', 'pierce', 'pierce', .56, .49, 180, 114, 46, 1, 0, false, 'Break armor and keeper poise. A miss carries you deep.'),
		move('dashY', 'Flash Draw', 'draw', 'wall', .41, .28, 164, 67, 30, 1, 0, false, 'Send a foe into a post. No rebound in open space.'),
		move('xyy', 'Sky Hammer', 'smash', 'wall', .45, .32, 193, 64, 43, 1, 10, false, 'Trade the air chase for a wall bounce. Aim at a post.'),
		move('xxyy', 'Last Rites', 'cleave', 'execute', .66, .56, 182, 46, 65, 1, 15, false, 'Finish a wounded target. Slow and only covers the front.'),
		move('counter', 'Turning Leaf', 'wheel', 'deflect', .52, .32, 195, 0, 32, 2, 0, true, 'Reflect a volley on both sides. Less burst than a Briar riposte.'),
		move('airY', 'Cloud Step', 'vault', 'launch', .38, .31, 170, 42, 32, 1, 0, false, 'Lift the target again instead of cashing out with a slam.'),
		move('xxxy', 'Split Moon', 'cross', 'pierce', .68, .38, 198, 108, 38, 2, 20, false, 'Two poise-breaking cuts. Long commitment if the target moves.'),
		move('inward', 'Tide Reversal', 'reap', 'pull', .52, .43, 256, 0, 26, 1, 15, false, 'Reel a distant line into melee. Pulling a mob can trap you.'),
		move('outward', 'Pale Mirror', 'wheel', 'deflect', .75, .29, 149, 0, 18, 3, 20, true, 'Reflect shots all around. Stays in place and risks melee hits.'),
	],
	twins: [
		move('xy', 'Scissor Lift', 'cross', 'launch', .32, .34, 106, 51, 13, 2, 0, false, 'Two quick cuts lift a close target. Stay inside their reach.'),
		move('xxy', 'Ember Dance', 'wheel', 'drain', .41, .31, 118, 0, 10, 3, 0, true, 'Earn 15 extra focus in a crowd. Weak into shields.'),
		move('sweepX', 'Fox Switch', 'draw', 'retreat', .28, .24, 118, 0, 19, 1, 0, false, 'Escape after a low hit. Short and easy to block.'),
		move('sweepY', 'Hook Fangs', 'reap', 'pull', .36, .4, 157, 0, 14, 2, 0, true, 'Gather both flanks for a flurry. Enemies land close.'),
		move('driveX', 'Wasp Sting', 'pierce', 'drain', .34, .28, 116, 46, 10, 3, 0, false, 'Build hits and 15 extra focus. No guard break.'),
		move('driveY', 'Rib Splitter', 'cross', 'pierce', .46, .42, 128, 63, 19, 2, 0, false, 'Punish armor with two close cuts. Vulnerable from behind.'),
		move('dashY', 'Blink Shears', 'cross', 'stun', .29, .22, 117, 22, 24, 1, 0, true, 'Stun both sides after crossing through. Must land close.'),
		move('xyy', 'Raptor Dive', 'vault', 'bounce', .42, .32, 144, 51, 20, 2, 10, false, 'Spike the lifted foe for a floor rebound. No crowd cover.'),
		move('xxyy', 'Scarlet Fan', 'wheel', 'wall', .51, .32, 136, 0, 13, 4, 15, true, 'Scatter a pack toward posts. Splits targets in open space.'),
		move('counter', 'Red Needle', 'pierce', 'execute', .41, .25, 134, 95, 21, 3, 0, false, 'Chase a weak attacker. One direction and short blades.'),
		move('airY', 'Swallow Turn', 'wheel', 'pull', .35, .29, 154, 0, 14, 2, 0, true, 'Gather airborne targets. Gives up a diving finisher.'),
		move('xxxy', 'Blood Petals', 'cross', 'execute', .73, .29, 124, 75, 14, 6, 20, false, 'Six cuts shred low life. A whiff leaves you exposed.'),
		move('inward', 'Foxfire Rush', 'pierce', 'wall', .42, .32, 105, 202, 15, 2, 15, false, 'Rush a shooter toward a post. Can overshoot close foes.'),
		move('outward', 'Ash Spiral', 'wheel', 'deflect', .55, .32, 126, -81, 12, 4, 20, true, 'Deflect and back away. Retreat can surrender a corner.'),
	],
	glaive: [
		move('xy', 'Pole Vault', 'vault', 'launch', .48, .36, 207, 25, 38, 1, 0, false, 'Launch a line from range. Slower than a plain lift.'),
		move('xxy', 'Siege Arc', 'cleave', 'wall', .62, .5, 258, 16, 50, 1, 0, false, 'Sweep enemies toward posts. Open ground breaks pursuit.'),
		move('sweepX', 'Shepherd', 'reap', 'pull', .49, .46, 266, 0, 24, 1, 0, false, 'Hook distant enemies. Pulls them inside your long reach.'),
		move('sweepY', 'Stone Circle', 'smash', 'stun', .69, .58, 204, 0, 51, 1, 0, true, 'Stun a wide ring. Plant your feet before the pack closes.'),
		move('driveX', 'Hare Leap', 'pierce', 'retreat', .4, .33, 222, 0, 28, 1, 0, false, 'Poke and regain distance. Guards absorb the tip.'),
		move('driveY', 'Gate Spike', 'pierce', 'pierce', .67, .54, 255, 98, 61, 1, 0, false, 'Crush guard and keeper poise at range. Slow recovery.'),
		move('dashY', 'Reed Hook', 'reap', 'pull', .5, .37, 187, 12, 32, 1, 0, true, 'Collect scattered foes after a dash. Dangerous against armor.'),
		move('xyy', 'Thunder Pestle', 'smash', 'bounce', .57, .31, 225, 32, 56, 1, 10, false, 'Slam a lifted line down for a bounce. Only hits ahead.'),
		move('xxyy', 'Far Horizon', 'pierce', 'execute', .68, .41, 292, 128, 71, 1, 15, false, 'Reach a weak foe after knockback. Misses threats behind.'),
		move('counter', 'Bell Tower', 'lift', 'launch', .59, .26, 200, 0, 57, 1, 0, true, 'Lift the pack after a parry. Keepers stay grounded.'),
		move('airY', 'Cloud Break', 'smash', 'wall', .44, .33, 229, 0, 43, 1, 0, false, 'Drive airborne foes into posts. Ends a close juggle.'),
		move('xxxy', 'Harvest Moon', 'wheel', 'execute', .81, .46, 239, 0, 42, 2, 20, true, 'Finish wounded packs on both sides. Long, stationary spin.'),
		move('inward', 'River Gate', 'pierce', 'pierce', .69, .45, 263, 144, 49, 1, 15, false, 'Close a gap and break poise. Exposes your back.'),
		move('outward', 'Wind Screen', 'wheel', 'deflect', .85, .34, 210, -35, 22, 3, 20, true, 'Sweep shots away at range. Slow to regain control.'),
	],
};

export const technique = function(weapon: Weapon, move: string) {
	return techniques[weapon].find(t => t.route === move);
};
