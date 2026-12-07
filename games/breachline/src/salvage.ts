import { createRandom } from './field';
import type { Point } from './field';

export type SpecialWeapon = 'rocket' | 'bomb';

export const SALVAGE = {
	dropChance: 0.18,
	maxKillsBetweenDrops: 8,
	pickupRadius: 6.5,
	lifetime: 24,
	firstCost: 5,
	secondCost: 15,
	color: 0xffe782,
} as const;

export interface SalvageCache extends Point {
	readonly expiresAt: number;
}

export const createSalvage = function () {
	return {
		balance: 0,
		collectedAt: -Infinity,
		unlocked: { rocket: false, bomb: false },
	};
};

export const nextUnlockCost = function ({ unlocked }: ReturnType<typeof createSalvage>) {
	if (unlocked.rocket && unlocked.bomb) return undefined;
	return unlocked.rocket || unlocked.bomb ? SALVAGE.secondCost : SALVAGE.firstCost;
};

export const createSalvageRoll = function () {
	// Do not perturb the existing spawn sequence or weapon spread.
	const random = createRandom(0x4df3a61b);
	let missed = 0;
	return function () {
		const roll = random();
		if (roll < SALVAGE.dropChance || missed + 1 >= SALVAGE.maxKillsBetweenDrops) {
			missed = 0;
			return true;
		}
		missed++;
		return false;
	};
};
