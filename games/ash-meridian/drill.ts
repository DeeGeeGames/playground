import { createBattle, distance, meleeOptions, moves, type Battle, type Mode, type Move, type Unit } from './combat';
import { same } from './combat-map';
import { frames } from './model';

export const drill = function () {
	return createBattle({
		seed: 1, biome: 'tundra', objective: 'capture',
		allies: [{id:'a', pilot:'Drift', portrait:0, frame:'rook', condition:100,
			gunnery:2, piloting:3, loadout:[...frames.rook.loadout]}],
		enemies: [{id:'e', pilot:'Instructor', portrait:8, frame:'mortar', condition:100,
			gunnery:5, piloting:6, loadout:[...frames.mortar.loadout]}],
	});
};

export const lesson = function (b: Battle, u: Unit, mode: Mode, route: Move | undefined, selected: readonly number[]) {
	const defender = b.units.find(other => other.side === 'enemy' && !other.dead && same(other, b.beacon));
	if (b.phase === 'physical') {
		if (defender && meleeOptions(b, u, defender).some(option => option.kind === 'push')) return 'Try a push. If you clear G5, your Rook advances onto the beacon automatically.';
		return 'You’re in reach. Check the odds. A missed kick risks a fall.';
	}
	if (b.phase === 'fire') {
		if (b.progress && !u.prone && same(u, b.beacon)) return 'Hold fire to cool down. Staying upright through this round secures the beacon.';
		if (defender && distance(u, defender) === 1) return 'Keep both arm guns idle to try a push. You must face the instructor on level ground.';
		if (selected.some(i => u.mounts[i]?.weapon === 'ion')) return 'Toggle off the Ion driver. Check next round’s aim and speed before you commit.';
		if (!selected.length) return 'Hold fire to cool down, or select a weapon. Both sides fire together.';
		return 'Check next round’s aim and speed, then commit. Both sides fire together.';
	}
	if (u.prone) return 'Choose Walk and select your own hex to attempt to stand. You must be upright to score.';
	if (same(u, b.beacon)) return 'Hold position. The beacon takes two consecutive round endings. You can still shoot.';
	if (same(b.beacon, route ?? u)) return 'Face the instructor and confirm Move. You can still change the route until then.';
	if (defender) return 'The instructor blocks G5. Get alongside on level ground and face them to try a push.';
	if (!moves(b, u, 'jump').some(m => same(m, b.beacon))) return 'G5 is out of jump range. Follow the lit hexes toward the amber beacon and try again next round.';
	if (mode === 'jump') return 'Select G5, the amber beacon in the center. Face the instructor for a clear firing arc.';
	return 'Choose Jump. Your Rook can clear the ridge and land on the amber beacon at G5.';
};
