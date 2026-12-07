import { ARSENAL, CLOCK, createRandom } from './field';
import type { Point } from './field';
import type { MountKind } from './weapons';

export const SALVAGE = {
	dropChance: 0.18,
	maxKillsBetweenDrops: 8,
	pickupRadius: 6.5,
	pickupRadiusBonus: 2,
	lifetime: 24,
	firstCost: 3,
	color: 0xffe782,
} as const;

export interface SalvageCache extends Point {
	readonly expiresAt: number;
}

const weaponRangeBonus = 5;

const UPGRADES = [
	{ id: 'add-cannon', kind: 'mount', family: 'cannon', title: 'Machine gun', detail: 'Add an autofiring side mount' },
	{ id: 'add-rocket', kind: 'mount', family: 'rocket', title: 'Rocket launcher', detail: 'Add an automatic side launcher' },
	{ id: 'add-laser', kind: 'mount', family: 'laser', title: 'Laser emitter', detail: 'Add a sweeping beam mount' },
	{ id: 'add-bomb', kind: 'mount', family: 'bomb', title: 'Bomb rack', detail: 'Automatically drops bombs straight down' },
	{ id: 'cannonRate', kind: 'stat', family: 'cannon', title: 'Gun fire rate', detail: '+25% base fire rate for every gun' },
	{ id: 'cannonPower', kind: 'stat', family: 'cannon', title: 'Gun power', detail: '+50% base damage per round' },
	{ id: 'rocketRate', kind: 'stat', family: 'rocket', title: 'Rocket fire rate', detail: '+25% base launch rate per mount' },
	{ id: 'rocketRadius', kind: 'stat', family: 'rocket', title: 'Rocket blast radius', detail: '+1.25 m to every rocket blast' },
	{ id: 'rocketCount', kind: 'stat', family: 'rocket', title: 'Extra rocket', detail: '+1 rocket per launcher each volley' },
	{ id: 'laserRadius', kind: 'stat', family: 'laser', title: 'Laser width', detail: '+0.65 m to the impact radius' },
	{ id: 'laserPower', kind: 'stat', family: 'laser', title: 'Laser damage', detail: '+35% base damage per second and burn duration' },
	{ id: 'bombRate', kind: 'stat', family: 'bomb', title: 'Bomb fire rate', detail: '+25% base drop rate per rack' },
	{ id: 'bombRadius', kind: 'stat', family: 'bomb', title: 'Bomb blast radius', detail: '+1.25 m to every bomb blast' },
	{ id: 'bombCount', kind: 'stat', family: 'bomb', title: 'Extra bomb', detail: '+1 bomb per rack each volley' },
	{ id: 'weaponRange', kind: 'stat', title: 'Weapon range', detail: `+${weaponRangeBonus} m to auto-target and focus range` },
	{ id: 'pickupRadius', kind: 'stat', title: 'Salvage pickup radius', detail: `+${SALVAGE.pickupRadiusBonus} m to salvage collection range` },
] as const;

export type Upgrade = (typeof UPGRADES)[number];
export type UpgradeId = Upgrade['id'];
type UpgradeRanks = Record<Extract<Upgrade, { kind: 'stat' }>['id'], number>;

interface Salvage {
	balance: number;
	collectedAt: number;
	level: number;
	offers: readonly Upgrade[];
	ranks: UpgradeRanks;
}

export const createSalvage = function (): Salvage {
	return {
		balance: 0,
		collectedAt: -Infinity,
		level: 0,
		offers: [],
		ranks: {
			cannonRate: 0, cannonPower: 0, rocketRate: 0, rocketRadius: 0, rocketCount: 0,
			laserRadius: 0, laserPower: 0, bombRate: 0, bombRadius: 0, bombCount: 0, weaponRange: 0, pickupRadius: 0,
		},
	};
};

export const upgradeCost = function (level: number) {
	return SALVAGE.firstCost + level;
};

export const offerUpgrades = function (salvage: Salvage, mounts: readonly { kind: MountKind }[], random: () => number) {
	if (salvage.offers.length > 0 || salvage.balance < upgradeCost(salvage.level)) return;
	const available = UPGRADES.filter(function (upgrade) {
		return upgrade.kind === 'mount' || !('family' in upgrade) || mounts.some(({ kind }) => kind === upgrade.family);
	});
	const offers: Upgrade[] = [];
	for (let i = 0; i < 3; i++) {
		const [choice] = available.splice(Math.floor(random() * available.length), 1);
		if (choice) offers.push(choice);
	}
	salvage.offers = offers;
};

export const salvagePickupRadius = function (ranks: UpgradeRanks) {
	return SALVAGE.pickupRadius + ranks.pickupRadius * SALVAGE.pickupRadiusBonus;
};

export const weaponRange = function (ranks: UpgradeRanks) {
	return ARSENAL.fireRange + ranks.weaponRange * weaponRangeBonus;
};

export const machineGunCadence = function (ranks: UpgradeRanks) {
	return ARSENAL.cannon.cadenceTicks * CLOCK.step / (1 + ranks.cannonRate * 0.25);
};

export const machineGunPower = function (ranks: UpgradeRanks) {
	return 1 + ranks.cannonPower * 0.5;
};

export const rocketCadence = function (ranks: UpgradeRanks) {
	return ARSENAL.rocket.cooldown / (1 + ranks.rocketRate * 0.25);
};

export const rocketRadius = function (ranks: UpgradeRanks) {
	return ARSENAL.rocket.radius + ranks.rocketRadius * 1.25;
};

export const bombCadence = function (ranks: UpgradeRanks) {
	return ARSENAL.bomb.cooldown / (1 + ranks.bombRate * 0.25);
};

export const bombRadius = function (ranks: UpgradeRanks) {
	return ARSENAL.bomb.radius + ranks.bombRadius * 1.25;
};

export const laserRadius = function (ranks: UpgradeRanks) {
	return ARSENAL.laser.radius + ranks.laserRadius * 0.65;
};

export const laserPower = function (ranks: UpgradeRanks) {
	return 1 + ranks.laserPower * 0.35;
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
