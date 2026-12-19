import { createBattle, type Battle, type Mode, type Move, type Unit } from './combat';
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

export const lesson = function (b: Battle, u: Unit, mode: Mode, route: Move | undefined) {
	if (b.phase === 'physical') return 'You’re in reach. A kick can knock the instructor over. Missing risks a fall.';
	if (b.phase === 'fire') {
		if (b.progress) return 'Hold fire to cool down. Staying upright through this round secures the beacon.';
		return 'Lit guns are ready. Toggle off the hot Ion driver, check your heat forecast, then commit. Both sides fire together.';
	}
	if (u.prone) return 'Choose Walk and select your own hex to attempt to stand. You must be upright to score.';
	if (same(u, b.beacon)) return 'Hold position. The beacon takes two consecutive round endings. You can still shoot.';
	if (same(b.beacon, route ?? u)) return 'Face east toward the instructor and confirm Move. You can still change the route until then.';
	if (mode === 'jump') return 'Select G5, the amber beacon in the center. Land facing east for a clear firing arc.';
	return 'Choose Jump. Your Rook can clear the ridge and reach the beacon five hexes to the east.';
};
